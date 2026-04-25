const router = require("express").Router();
const axios = require("axios");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const Memory = require("../models/Memory");
const {
  SCENE_EXTRACTION_PROMPT,
  LUA_GENERATION_PROMPT
} = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const SCENE_PROMPT = SCENE_EXTRACTION_PROMPT;
const LUA_PROMPT = LUA_GENERATION_PROMPT;

router.post("/transcribe", async (req, res) => {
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
});

router.post("/generate-world", async (req, res) => {
  const { memoryId } = req.body;
  const memory = await Memory.findById(memoryId);
  if (!memory) {
    return res.status(404).json({ error: "Memory not found" });
  }

  try {
    const sceneJson = await extractScene(memory);
    const luaCode = await generateLua(sceneJson);
    const textureUrls = generateTextureUrls(sceneJson);
    const embedding = await getEmbedding(JSON.stringify(sceneJson));
    const rResult = await executeInRoblox(luaCode);

    await Memory.findByIdAndUpdate(memoryId, {
      sceneJson,
      luaCode,
      cloudinaryAssets: textureUrls,
      embedding
    });

    res.json({
      ok: rResult.ok,
      joinUrl: `https://www.roblox.com/games/${process.env.ROBLOX_PLACE_ID || ""}`,
      memoryId,
      robloxResult: rResult
    });
  } catch (err) {
    console.error("generate-world error:", err);
    res.status(500).json({ error: err.message });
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
    model: "gemma-4-27b-it",
    contents: [{ role: "user", parts: userParts }]
  });

  return JSON.parse(getText(response).replace(/```json|```/g, "").trim());
}

async function generateLua(sceneJson) {
  const prompt = LUA_PROMPT.replace(
    "{SCENE_JSON_PLACEHOLDER}",
    JSON.stringify(sceneJson)
  );
  const response = await ai.models.generateContent({
    model: "gemma-4-27b-it",
    contents: prompt,
    config: { temperature: 0.4, maxOutputTokens: 2000 }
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
  const response = await ai.models.embedContent({
    model: "text-embedding-004",
    contents: text
  });

  if (response?.embeddings?.[0]?.values) {
    return response.embeddings[0].values;
  }
  if (response?.embedding?.values) {
    return response.embedding.values;
  }
  return [];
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

  const create = await axios.post(
    `https://apis.roblox.com/cloud/v2/universes/${universeId}/places/${placeId}/luau-execution-sessions`,
    { script: luaCode, timeout: 30 },
    {
      headers: {
        "x-api-key": process.env.ROBLOX_API_KEY,
        "Content-Type": "application/json"
      }
    }
  );

  const path = create.data.path;
  for (let i = 0; i < 15; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const status = await axios.get(`https://apis.roblox.com/cloud/v2/${path}`, {
      headers: { "x-api-key": process.env.ROBLOX_API_KEY }
    });
    if (status.data.state === "COMPLETE") return { ok: true };
    if (status.data.state === "FAILED") {
      return { ok: false, error: status.data.error || "execution failed" };
    }
  }

  return { ok: false, error: "timeout after 30s" };
}

router.get("/similar/:memoryId", async (req, res) => {
  const memory = await Memory.findById(req.params.memoryId);
  if (!memory?.embedding) return res.json({ similar: [] });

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
});

module.exports = router;
