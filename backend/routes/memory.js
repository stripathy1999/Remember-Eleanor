const router = require("express").Router();
const axios = require("axios");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const Memory = require("../models/Memory");
const { buildLuaFromScene } = require("../utils/luaBuilder");
const { validateLua } = require("../services/luaValidator");
const {
  SCENE_EXTRACTION_PROMPT,
  CLUE_PROMPTS
} = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const SCENE_MODEL = "gemma-4-31b-it";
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

    const baseLua = buildLuaFromScene(sceneJson);
    const heroLua = buildHeroObjectsLua(sceneJson);
    const luaCode = baseLua + "\n" + heroLua;
    console.log("[generate-world] Lua built (template + hero) — %d chars", luaCode.length);

    const validation = await validateLua(luaCode);
    console.log("[generate-world] Lua validation:", validation.valid ? "passed" : "FAILED", validation.source || "");
    if (!validation.valid) {
      return res.status(400).json({ ok: false, error: "Lua validation failed", details: validation.errors });
    }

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
      civility_lesson: sceneJson.civility_lesson || null,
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
      civility_lesson: sceneJson.civility_lesson || null,
      robloxResult: queueResult
    });
  } catch (err) {
    console.error("generate-world error:", err?.message || err);
    return res.status(500).json({ error: err?.message || "internal" });
  }
});

function buildHeroObjectsLua(scene) {
  const heroObjects = scene.heroObjects || [];
  if (heroObjects.length === 0) return "";

  const lines = [
    "-- Cube 3D hero objects (GenerationService)",
    'local GenService = game:GetService("GenerationService")'
  ];

  for (let i = 0; i < heroObjects.length; i++) {
    const obj = heroObjects[i];
    const desc = (obj.description || "object").replace(/"/g, '\\"');
    const x = obj.x || 0;
    const y = obj.y || 1;
    const z = obj.z || 0;
    const fallback = (obj.fallbackSynty || "Part").replace(/"/g, '\\"');

    lines.push(`
local success${i}, mesh${i} = pcall(function()
  return GenService:GenerateMeshAsync("${desc}")
end)
if success${i} and mesh${i} then
  mesh${i}.Position = Vector3.new(${x}, ${y}, ${z})
  mesh${i}.Anchored = true
  mesh${i}.Parent = workspace.MemoryQuest_Scene
  print("[MemoryDefender] Cube 3D hero object ${i} generated: ${desc}")
else
  local fb${i} = Instance.new("Part")
  fb${i}.Name = "${fallback}"
  fb${i}.Size = Vector3.new(2, 3, 2)
  fb${i}.Position = Vector3.new(${x}, ${y}, ${z})
  fb${i}.Anchored = true
  fb${i}.Material = Enum.Material.SmoothPlastic
  fb${i}.BrickColor = BrickColor.new("Cool yellow")
  fb${i}.Parent = workspace.MemoryQuest_Scene
  print("[MemoryDefender] Cube 3D fallback for hero object ${i}: ${fallback}")
end`);
  }

  lines.push("");
  lines.push("-- Signal world is ready");
  lines.push('if game.ReplicatedStorage:FindFirstChild("WorldReady") then');
  lines.push('  game.ReplicatedStorage.WorldReady:FireAllClients()');
  lines.push("end");

  return lines.join("\n");
}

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

router.get("/demo-seed", async (_req, res) => {
  const ELEANOR_DEMO = {
    memoryId: "eleanor-library-1985-demo",
    userId: "demo-user",
    transcript: "The Oakland Public Library children's section, 1985. Saturday mornings were the best days. I was shelving returns in the children's section when I noticed a man at the catalog cabinet. He had been there for over an hour. I found four cards on the counter — he had pulled them to examine them. One was forged: The Very Hungry Caterpillar, acquisition date listed as 1967, two years before it was published. He wanted to claim the library stole the book from him.",
    scene: {
      locationType: "library_interior",
      decade: "1980s",
      country: "USA",
      city: "Oakland",
      emotionalTone: "nostalgic_warm",
      lightingMood: "nostalgic_golden_hour",
      syntyScaffold: "DungeonInteriors_LibraryRoom",
      rooms: [
        { name: "Children's Section", description: "Warm afternoon light through tall windows, shelves filled with picture books" },
        { name: "Catalog Room", description: "Wooden cabinet with rows of index cards, a brass desk lamp glowing on the counter" },
        { name: "Reading Corner", description: "Low bookshelves, beanbag chairs, a worn rug with a pattern of stars" }
      ],
      heroObjects: [
        {
          description: "antique brass desk lamp with green glass shade, 1920s style",
          fallbackSynty: "Prop_Lamp_01",
          x: 5, y: 1, z: -8
        }
      ],
      people: [
        {
          npcAnchorName: "YoungEleanorAnchor",
          name: "Young Eleanor",
          role: "librarian",
          description: "Young woman, mid-30s, Korean-American librarian",
          personality: "confident, warm, sharp-eyed, loved children, knew every book by heart",
          voiceHint: "gentle",
          x: -5, y: 0, z: -12
        }
      ],
      objects: ["tall wooden bookshelf", "catalog card cabinet", "brass desk lamp", "reading chair", "globe", "children's picture books", "date stamp", "library cart"],
      lighting: "golden afternoon",
      floorMaterial: "wood planks",
      wallColor: "cream",
      ceilingHeight: "high",
      era_details: ["card catalog system", "Dewey Decimal posters", "checkout stamp pad", "No Talking sign"],
      clueLocations: ["Catalog Room"],
      civility_lesson: {
        analog_threat: "A man forged library catalog cards to falsely claim ownership of rare books by backdating acquisition records.",
        digital_parallel: "Online fraudsters backdate screenshots and edit timestamps to establish false credibility or ownership.",
        skill_taught: "verification",
        puzzle_type: "catalog_forger",
        puzzle_answer_index: 2,
        eleanor_lesson_speech: "He changed one date — just one — to make it look like the library stole from him. Online they do the same thing. Before you trust a source check when it was created versus when someone claims to have seen it. Dates do not lie unless someone changes them."
      }
    },
    joinUrl: `https://www.roblox.com/games/${process.env.ROBLOX_PLACE_ID || "10059997580"}`
  };
  res.json({ ok: true, memory: ELEANOR_DEMO });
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
