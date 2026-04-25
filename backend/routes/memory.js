const router = require("express").Router();
const axios = require("axios");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const Memory = require("../models/Memory");
const { buildLuaFromScene } = require("../utils/luaBuilder");
const {
  SCENE_EXTRACTION_PROMPT,
  CLUE_PROMPTS
} = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

// gemini-2.0-flash for speed-critical scene extraction (~3s vs ~60s)
// Gemma 4 is still used for NPC chat (npc.js) and clue generation below
const SCENE_MODEL = "gemini-2.0-flash";
const CLUE_MODEL = "gemma-4-26b-a4b-it";

router.post("/transcribe", async (req, res) => {
  try {
    const { transcript, userId, emotionDetected, keystrokeEmotion, photoPublicId } =
      req.body;
    const memory = await Memory.create({
      userId,
      rawTranscript: transcript,
      emotionDetected,
      keystrokeEmotion,
      photoPublicId
    });
    res.json({ memoryId: memory._id, ok: true });
  } catch (err) {
    console.error("transcribe error:", err?.message || err);
    res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/generate-world", async (req, res) => {
  const t0 = Date.now();
  try {
    const { memoryId } = req.body;
    const memory = memoryId ? await Memory.findById(memoryId).catch(() => null) : null;
    if (!memory) {
      return res.status(404).json({ error: "Memory not found" });
    }

    console.log("[generate-world] Starting scene extraction...");
    const sceneJson = await extractScene(memory);
    console.log("[generate-world] Scene extracted in", Date.now() - t0, "ms");

    // Template-based Lua — instant, no AI call needed
    const luaCode = buildLuaFromScene(sceneJson);
    console.log("[generate-world] Lua built (template) — %d chars", luaCode.length);

    // Run embedding + queue + DB update in parallel
    const placeId = "default";
    const queueUrl = `http://localhost:${process.env.PORT || 3000}/roblox/queue-lua`;

    const [embedding, queueResult] = await Promise.all([
      getEmbedding(JSON.stringify(sceneJson)),
      axios
        .post(queueUrl, { placeId, luaCode, memoryId })
        .then(() => ({ ok: true, method: "poll-queue" }))
        .catch((err) => {
          console.error("queue-lua failed:", err?.message);
          return { ok: false, error: "queue failed" };
        })
    ]);

    const textureUrls = generateTextureUrls(sceneJson);

    // Fire-and-forget DB update — don't block the response
    Memory.findByIdAndUpdate(memoryId, {
      sceneJson,
      luaCode,
      cloudinaryAssets: textureUrls,
      embedding
    }).catch((err) => {
      console.error("generate-world: Memory.update failed:", err?.message || err);
    });

    console.log("[generate-world] Done in", Date.now() - t0, "ms");

    return res.json({
      ok: true,
      joinUrl: `https://www.roblox.com/games/${process.env.ROBLOX_PLACE_ID || ""}`,
      memoryId,
      luaCode,
      sceneJson,
      robloxResult: queueResult
    });
  } catch (err) {
    console.error("generate-world error:", err?.message || err);
    return res.status(500).json({ error: err?.message || "internal" });
  }
});

async function extractScene(memory) {
  let userParts = [
    {
      text: `${SCENE_EXTRACTION_PROMPT}\n\nTranscript: "${memory.rawTranscript || ""}"`
    }
  ];

  if (memory.photoPublicId) {
    try {
      const url = cloudinary.url(memory.photoPublicId, { secure: true });
      const imgBuf = await axios.get(url, { responseType: "arraybuffer", timeout: 8000 });
      userParts = [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: Buffer.from(imgBuf.data).toString("base64")
          }
        },
        {
          text:
            `${SCENE_EXTRACTION_PROMPT}\n\nTranscript: "${memory.rawTranscript || ""}"` +
            "\n\nAlso extract visual details from the uploaded photo and merge them into the JSON."
        }
      ];
    } catch (imgErr) {
      console.warn("Photo fetch failed, proceeding text-only:", imgErr?.message);
    }
  }

  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await ai.models.generateContent({
        model: SCENE_MODEL,
        contents: [{ role: "user", parts: userParts }],
        config: {
          temperature: 0.3,
          maxOutputTokens: 1200
        }
      });
      break;
    } catch (err) {
      const is502 = String(err?.message || "").includes("502");
      const isFetch = String(err?.message || "").includes("fetch failed");
      if ((is502 || isFetch) && attempt < 2) {
        console.warn(`[extractScene] Attempt ${attempt + 1} failed (${err?.message}), retrying in ${(attempt + 1) * 2}s...`);
        await new Promise((r) => setTimeout(r, (attempt + 1) * 2000));
        continue;
      }
      throw err;
    }
  }

  try {
    return JSON.parse(getText(response).replace(/```json|```/g, "").trim());
  } catch (parseErr) {
    console.warn("Scene JSON parse failed, using fallback:", parseErr?.message);
    return {
      locationType: "home",
      locationName: "A familiar place",
      decade: "unknown",
      country: "unknown",
      rooms: [
        { name: "Living Room", description: "A warm, familiar room" },
        { name: "Kitchen", description: "Where meals were shared" },
        { name: "Garden", description: "A peaceful outdoor space" }
      ],
      people: [
        { role: "friend", personality: "warm and caring", npcAnchorName: "FriendSpot" }
      ],
      objects: ["old chair", "photo frame", "bookshelf", "radio"],
      lighting: "warm incandescent",
      floorMaterial: "wood planks",
      wallColor: "cream",
      ceilingHeight: "medium",
      emotionalTone: "nostalgic",
      era_details: [],
      clueLocations: []
    };
  }
}

function generateTextureUrls(_sceneJson) {
  const baseImages = [
    "memoryquest/base/room1",
    "memoryquest/base/room2",
    "memoryquest/base/room3"
  ];
  return baseImages.map((img) =>
    cloudinary.url(img, {
      transformation: [
        { effect: "art:audrey" },
        { effect: "sepia:45" },
        { effect: "vignette" }
      ]
    })
  );
}

async function getEmbedding(text) {
  try {
    const response = await ai.models.embedContent({
      model: "gemini-embedding-2-preview",
      contents: text,
      config: { outputDimensionality: 768 }
    });

    if (response?.embeddings?.[0]?.values) return response.embeddings[0].values;
    if (response?.embedding?.values) return response.embedding.values;
    return [];
  } catch (err) {
    console.error("getEmbedding failed:", err?.message || err);
    return [];
  }
}

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  return "";
}

router.post("/clue", async (req, res) => {
  const { memoryId, clueId } = req.body;
  const memory = memoryId ? await Memory.findById(memoryId).catch(() => null) : null;
  const scene = memory?.sceneJson || {};
  const clueKey = clueId === 3 ? "clue3" : "clue2";
  const promptFn = CLUE_PROMPTS?.[clueKey];

  const fallbacks = {
    clue2: "Something in the next room keeps tugging at you, like a song you almost remember.",
    clue3: "Down the hall, where laughter used to spill out, someone has been waiting a long time."
  };

  if (!promptFn) {
    return res.json({ ok: true, clueId, clueText: fallbacks[clueKey] });
  }

  try {
    const response = await ai.models.generateContent({
      model: CLUE_MODEL,
      contents: promptFn(scene),
      config: { temperature: 0.85, maxOutputTokens: 80 }
    });
    const clueText = (getText(response) || fallbacks[clueKey]).trim();
    return res.json({ ok: true, clueId, clueText });
  } catch (err) {
    console.error("clue generation error:", err.message);
    return res.json({ ok: true, clueId, clueText: fallbacks[clueKey] });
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
    ]);

    return res.json({ similar });
  } catch (err) {
    console.error("similar error:", err?.message || err);
    return res.json({ similar: [], error: err?.message || "internal" });
  }
});

module.exports = router;
