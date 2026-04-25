const router = require("express").Router();
const axios = require("axios");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const Memory = require("../models/Memory");
const {
  SCENE_EXTRACTION_PROMPT,
  LUA_GENERATION_PROMPT,
  CLUE_PROMPTS
} = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const SCENE_PROMPT = SCENE_EXTRACTION_PROMPT;
const LUA_PROMPT = LUA_GENERATION_PROMPT;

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
  try {
    const { memoryId } = req.body;
    const memory = memoryId ? await Memory.findById(memoryId).catch(() => null) : null;
    if (!memory) {
      return res.status(404).json({ error: "Memory not found" });
    }

    const sceneJson = await extractScene(memory);
    const luaCode = await generateLua(sceneJson);
    const textureUrls = generateTextureUrls(sceneJson);

    const placeId = process.env.ROBLOX_PLACE_ID || "default";
    const embedding = await getEmbedding(JSON.stringify(sceneJson));

    const axios = require("axios");
    const queueUrl = `http://localhost:${process.env.PORT || 3000}/roblox/queue-lua`;
    let rResult = { ok: false, error: "queue failed" };
    try {
      await axios.post(queueUrl, { placeId, luaCode, memoryId });
      rResult = { ok: true, method: "poll-queue" };
    } catch (err) {
      console.error("queue-lua failed:", err?.message);
    }

    await Memory.findByIdAndUpdate(memoryId, {
      sceneJson,
      luaCode,
      cloudinaryAssets: textureUrls,
      embedding
    }).catch((err) => {
      console.error("generate-world: Memory.update failed:", err?.message || err);
    });

    return res.json({
      ok: true,
      joinUrl: `https://www.roblox.com/games/${process.env.ROBLOX_PLACE_ID || ""}`,
      memoryId,
      luaCode,
      sceneJson,
      robloxResult: rResult
    });
  } catch (err) {
    console.error("generate-world error:", err?.message || err);
    return res.status(500).json({ error: err?.message || "internal" });
  }
});

async function extractScene(memory) {
  let userParts = [
    {
      text: `${SCENE_PROMPT}\n\nTranscript: "${memory.rawTranscript || ""}"`
    }
  ];

  if (memory.photoPublicId) {
    const url = cloudinary.url(memory.photoPublicId, { secure: true });
    const imgBuf = await axios.get(url, { responseType: "arraybuffer" });
    userParts = [
      {
        inlineData: {
          mimeType: "image/jpeg",
          data: Buffer.from(imgBuf.data).toString("base64")
        }
      },
      {
        text:
          `${SCENE_PROMPT}\n\nTranscript: "${memory.rawTranscript || ""}"` +
          "\n\nAlso extract visual details from the uploaded photo and merge them into the JSON."
      }
    ];
  }

  const response = await ai.models.generateContent({
    model: "gemma-4-31b-it",
    contents: [{ role: "user", parts: userParts }],
    config: {
      temperature: 0.4,
      maxOutputTokens: 2000
    }
  });

  return JSON.parse(getText(response).replace(/```json|```/g, "").trim());
}

async function generateLua(sceneJson) {
  const prompt = LUA_PROMPT.replace(
    "{SCENE_JSON_PLACEHOLDER}",
    JSON.stringify(sceneJson)
  );
  const response = await ai.models.generateContent({
    model: "gemma-4-31b-it",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      temperature: 0.4,
      maxOutputTokens: 2000
    }
  });
  return getText(response).replace(/```lua|```/g, "").trim();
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
  // Pinned to 768 dimensions to match the Atlas vector index that was created
  // for text-embedding-004. gemini-embedding-2-preview defaults to 3072 dims.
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

async function executeInRoblox(luaCode) {
  const universeId = process.env.ROBLOX_UNIVERSE_ID;
  const placeId = process.env.ROBLOX_PLACE_ID;

  if (!universeId || !placeId || !process.env.ROBLOX_API_KEY) {
    return { ok: false, error: "Missing Roblox Open Cloud env vars" };
  }

  const headers = {
    "x-api-key": process.env.ROBLOX_API_KEY,
    "Content-Type": "application/json"
  };

  // Open Cloud renamed the resource: it is now `luau-execution-session-tasks`,
  // not `luau-execution-sessions`. Scope required: universe.place.luau-execution-session:write
  const createUrl = `https://apis.roblox.com/cloud/v2/universes/${universeId}/places/${placeId}/luau-execution-session-tasks`;

  let create;
  try {
    create = await axios.post(
      createUrl,
      { script: luaCode, timeout: "30s" },
      { headers, timeout: 15000 }
    );
  } catch (err) {
    const status = err?.response?.status;
    const detail =
      err?.response?.data?.message ||
      err?.response?.data?.errors?.[0]?.message ||
      err?.message ||
      "unknown roblox error";
    return { ok: false, error: `roblox create ${status || ""}: ${detail}` };
  }

  const path = create.data?.path;
  if (!path) return { ok: false, error: "roblox: no task path returned" };

  for (let i = 0; i < 5; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    let status;
    try {
      status = await axios.get(`https://apis.roblox.com/cloud/v2/${path}`, {
        headers,
        timeout: 10000
      });
    } catch (err) {
      const code = err?.response?.status;
      const detail = err?.response?.data?.message || err?.message;
      return { ok: false, error: `roblox poll ${code || ""}: ${detail}` };
    }
    const state = status.data?.state;
    if (state === "COMPLETE") return { ok: true, taskPath: path };
    if (state === "FAILED" || state === "CANCELLED") {
      return {
        ok: false,
        error: status.data?.error?.message || `execution ${state.toLowerCase()}`
      };
    }
  }

  return { ok: false, error: "timeout after 10s" };
}

// Roblox calls this when the player advances to the next clue.
// Uses Member B's CLUE_PROMPTS via Gemma 4 small variant for fast, cheap clue text.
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
      model: "gemma-4-26b-a4b-it",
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
