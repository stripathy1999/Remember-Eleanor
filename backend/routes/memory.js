/**
 * Remember Eleanor — Memory routes (ADK pipeline, no Roblox).
 *
 *   POST /memory/transcribe         store a fresh memory transcript (preserved)
 *   POST /memory/generate-world     run the 4-agent ADK pipeline and persist
 *   POST /memory/resonance          MongoDB Atlas vector search count
 *   GET  /memory/similar/:id        legacy alias returning similar memories
 *   GET  /memory/demo-seed          pre-canned Eleanor library 1985 demo
 *   POST /memory/clue               nudge prompt for in-browser scene
 */
const router = require("express").Router();
const cloudinary = require("cloudinary").v2;
const axios = require("axios");
const { GoogleGenAI } = require("@google/genai");
const Memory = require("../models/Memory");
const {
  agentMemoryParser,
  agentWorldBuilder,
  agentJournalNarrator,
  agentMemoryCurator,
  runFullPipeline
} = require("../agents/pipeline");
const { CLUE_PROMPTS } = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const CLUE_MODEL = process.env.MODEL_CLUE || "gemini-2.0-flash";

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  if (Array.isArray(response?.candidates)) {
    const parts = response.candidates[0]?.content?.parts || [];
    return parts.map((p) => p?.text || "").join("");
  }
  return "";
}

router.post("/transcribe", async (req, res) => {
  try {
    const {
      transcript,
      userId,
      sessionId,
      emotionDetected,
      keystrokeEmotion,
      photoPublicId,
      photoFrameUrl,
      sceneFromVision,
      language
    } = req.body || {};

    const memory = await Memory.create({
      userId,
      sessionId,
      rawTranscript: transcript,
      emotionDetected,
      keystrokeEmotion,
      photoPublicId,
      photoFrameUrl,
      sceneJson: sceneFromVision || undefined,
      language: language || "English"
    });

    res.json({ memoryId: memory._id, ok: true });
  } catch (err) {
    console.error("[memory/transcribe]", err?.message || err);
    res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/generate-world", async (req, res) => {
  const t0 = Date.now();
  try {
    const { memoryId, language } = req.body || {};
    const memory = memoryId ? await Memory.findById(memoryId).catch(() => null) : null;
    if (!memory) {
      return res.status(404).json({ ok: false, error: "Memory not found" });
    }

    let scene = memory.sceneJson;
    if (!scene || Object.keys(scene).length === 0) {
      console.log("[generate-world] running agent 1 (memory parser)...");
      scene = await agentMemoryParser(memory.rawTranscript || "");
    }

    console.log("[generate-world] running agent 2 (world builder)...");
    const world = await agentWorldBuilder(scene);
    scene.world = world;

    console.log("[generate-world] running agent 3 (journal narrator)...");
    const journalText = await agentJournalNarrator(scene, language || memory.language || "English");

    console.log("[generate-world] running agent 4 (memory curator embedding)...");
    const embedding = await agentMemoryCurator(memory.rawTranscript || JSON.stringify(scene));

    const cognitive = scene.cognitive_engagement || null;

    Memory.findByIdAndUpdate(memoryId, {
      sceneJson: scene,
      cognitive_engagement: cognitive,
      world,
      journalText,
      embedding
    }).catch((err) => {
      console.error("[generate-world] mongo update failed:", err?.message);
    });

    const elapsedMs = Date.now() - t0;
    console.log(`[generate-world] done in ${elapsedMs}ms`);

    const baseFrontend = process.env.FRONTEND_URL || `http://localhost:5173`;
    const joinUrl = `${baseFrontend.replace(/\/+$/, "")}/scene/${memoryId}`;

    return res.json({
      ok: true,
      memoryId,
      joinUrl,
      sceneJson: scene,
      cognitive_engagement: cognitive,
      world,
      journalText,
      embeddingDims: embedding.length,
      elapsedMs
    });
  } catch (err) {
    console.error("[generate-world]", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/resonance", async (req, res) => {
  try {
    let { embedding, locationType, patientId, transcript } = req.body || {};

    if ((!embedding || !Array.isArray(embedding) || embedding.length === 0) && transcript) {
      embedding = await agentMemoryCurator(transcript);
    }

    if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
      return res.json({ ok: true, resonantCount: 0, locationType: locationType || null });
    }

    const matchStage = patientId ? { userId: { $ne: patientId } } : {};

    const result = await Memory.aggregate([
      {
        $vectorSearch: {
          index: "memory_embedding_index",
          path: "embedding",
          queryVector: embedding,
          numCandidates: 100,
          limit: 50
        }
      },
      { $match: matchStage },
      { $count: "resonantCount" }
    ]).catch((err) => {
      console.warn("[memory/resonance] vector search failed:", err?.message);
      return [];
    });

    const count = result[0]?.resonantCount || 0;
    return res.json({ ok: true, resonantCount: count, locationType: locationType || null });
  } catch (err) {
    console.error("[memory/resonance]", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.get("/similar/:memoryId", async (req, res) => {
  try {
    const memory = await Memory.findById(req.params.memoryId).catch(() => null);
    if (!memory?.embedding?.length) return res.json({ similar: [] });

    const similar = await Memory.aggregate([
      {
        $vectorSearch: {
          index: "memory_embedding_index",
          path: "embedding",
          queryVector: memory.embedding,
          numCandidates: 50,
          limit: 5
        }
      },
      {
        $project: {
          rawTranscript: 1,
          sceneJson: 1,
          score: { $meta: "vectorSearchScore" }
        }
      }
    ]).catch((err) => {
      console.warn("[memory/similar] vector search failed:", err?.message);
      return [];
    });

    return res.json({ similar });
  } catch (err) {
    console.error("[memory/similar]", err?.message || err);
    return res.json({ similar: [], error: err?.message || "internal" });
  }
});

router.post("/clue", async (req, res) => {
  const { memoryId, clueId } = req.body || {};
  const memory = memoryId ? await Memory.findById(memoryId).catch(() => null) : null;
  const scene = memory?.sceneJson || {};
  const clueKey = clueId === 3 ? "clue3" : "clue2";
  const promptFn = CLUE_PROMPTS?.[clueKey];

  const fallbacks = {
    clue2: "Something in the next room keeps tugging at me, like a song I almost remember.",
    clue3: "Down the hall, where laughter used to spill out, someone has been waiting a long time."
  };

  if (!promptFn) {
    return res.json({ ok: true, clueId, clueText: fallbacks[clueKey] });
  }

  try {
    const response = await ai.models.generateContent({
      model: CLUE_MODEL,
      contents: [{ role: "user", parts: [{ text: promptFn(scene) }] }],
      config: {
        temperature: 0.85,
        maxOutputTokens: 400,
        thinkingConfig: { thinkingBudget: 0 }
      }
    });
    const clueText = (getText(response) || fallbacks[clueKey]).trim();
    return res.json({ ok: true, clueId, clueText });
  } catch (err) {
    console.error("[memory/clue]", err.message);
    return res.json({ ok: true, clueId, clueText: fallbacks[clueKey] });
  }
});

router.get("/demo-seed", async (_req, res) => {
  const ELEANOR_DEMO = {
    memoryId: "eleanor-library-1985-demo",
    userId: "demo-eleanor",
    transcript:
      "The Oakland Public Library children's section, 1985. Saturday mornings were the best days. I was shelving returns in the children's section when I noticed a man at the catalog cabinet. He had been there for over an hour. I found four cards on the counter — he had pulled them to examine them. One was forged: The Very Hungry Caterpillar, acquisition date listed as 1967, two years before it was published. He wanted to claim the library stole the book from him. I knew right away. I always knew the dates.",
    scene: {
      locationType: "library_interior",
      decade: "1980s",
      country: "USA",
      city: "Oakland",
      emotionalTone: "nostalgic_warm",
      lightingMood: "nostalgic_golden_hour",
      lighting: "golden afternoon",
      floorMaterial: "wood planks",
      wallColor: "cream",
      ceilingHeight: "high",
      rooms: [
        { name: "Children's Section", description: "Warm afternoon light through tall windows, shelves filled with picture books." },
        { name: "Catalog Room", description: "Wooden cabinet with rows of index cards, a brass desk lamp glowing on the counter." },
        { name: "Reading Corner", description: "Low bookshelves, beanbag chairs, a worn rug with a pattern of stars." }
      ],
      heroObjects: [
        {
          description: "antique brass desk lamp with green glass shade, 1920s style",
          x: 5,
          y: 1,
          z: -8
        }
      ],
      people: [
        {
          name: "Young Eleanor",
          role: "self",
          personality: "confident, warm, sharp-eyed, Korean-American librarian in her mid-30s",
          voiceHint: "gentle",
          description: "Korean-American librarian in her mid-30s, dark hair, kind eyes, steady hands.",
          x: -5,
          y: 0,
          z: -12
        }
      ],
      objects: [
        "tall wooden bookshelf",
        "catalog card cabinet",
        "brass desk lamp",
        "reading chair",
        "globe",
        "children's picture books",
        "date stamp",
        "library cart"
      ],
      era_details: ["card catalog system", "Dewey Decimal posters", "checkout stamp pad", "No Talking sign"],
      cognitive_engagement: {
        puzzle_type: "catalog_forger",
        puzzle_context:
          "Four catalog cards are laid out at the desk; one has an acquisition date that predates the book's publication.",
        puzzle_answer_index: 2,
        eleanor_lesson_speech:
          "I was right that day. I have always trusted my instincts about dates and the order of things. I am still that woman who notices what does not fit."
      },
      world: {
        scene_description:
          "Late afternoon sun pours through the tall west-facing windows and lays itself along the wooden floor. The brass desk lamp at the catalog counter glows green and warm. The picture books on the children's shelves stand quietly, each one a small bright shape.",
        ambient_dialogue: [
          "Did you find the one you were looking for?",
          "There's another return cart back there if you need it."
        ],
        emotional_arc:
          "warm familiarity -> a sharper moment of recognition at the catalog desk -> settled, quiet pride"
      }
    },
    joinUrl: `${(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/scene/eleanor-library-1985-demo`
  };
  res.json({ ok: true, memory: ELEANOR_DEMO });
});

router.post("/run-pipeline", async (req, res) => {
  try {
    const { transcript, language } = req.body || {};
    if (!transcript) return res.status(400).json({ ok: false, error: "transcript required" });
    const result = await runFullPipeline(transcript, language || "English");
    return res.json({ ok: true, ...result, embeddingDims: result.embedding.length });
  } catch (err) {
    console.error("[memory/run-pipeline]", err?.message);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
