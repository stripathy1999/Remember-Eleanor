const router = require("express").Router();
const axios = require("axios");
const { Readable } = require("stream");
const cloudinary = require("cloudinary").v2;
const { GoogleGenAI } = require("@google/genai");
const Memory = require("../models/Memory");
const Session = require("../models/Session");
const { NPC_SYSTEM_PROMPT } = require("../../ai-prompts/prompts");
const { NPC_VOICE_IDS, NPC_PERSONALITIES } = require("../../ai-prompts/voice-config");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

router.post("/chat", async (req, res) => {
  const { npcName, npcPersonality, playerMessage, memoryId, userId } = req.body;

  await Session.findOneAndUpdate(
    { userId },
    {
      $push: {
        events: {
          eventType: "npc_talked",
          data: { npc: npcName, message: playerMessage },
          timestamp: Date.now()
        }
      }
    },
    { upsert: true }
  );

  const memory = await Memory.findById(memoryId);
  const scene = memory?.sceneJson || {};

  const personality = npcPersonality || NPC_PERSONALITIES[npcName] || "warm and kind";
  const sysPrompt = NPC_SYSTEM_PROMPT(npcName, personality, scene);
  const response = await ai.models.generateContent({
    model: "gemma-4-26b-a4b-it",
    contents: [{ role: "user", parts: [{ text: playerMessage }] }],
    config: {
      systemInstruction: sysPrompt,
      maxOutputTokens: 120,
      temperature: 0.85
    }
  });
  const reply = getText(response);

  const voiceId = NPC_VOICE_IDS[npcName] || NPC_VOICE_IDS.Librarian;

  if (
    !process.env.ELEVENLABS_API_KEY ||
    !voiceId ||
    voiceId === "TBD" ||
    voiceId === "PASTE_ELEVENLABS_VOICE_ID_HERE"
  ) {
    return res.json({ reply, audioUrl: "" });
  }

  const audioRes = await axios.post(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      text: reply,
      model_id: "eleven_monolingual_v1",
      voice_settings: { stability: 0.72, similarity_boost: 0.8 }
    },
    {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
      responseType: "arraybuffer"
    }
  );

  const audioUrl = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "video", folder: "memoryquest/audio", format: "mp3" },
      (err, uploadResult) => (err ? reject(err) : resolve(uploadResult.secure_url))
    );
    const readable = new Readable();
    readable.push(Buffer.from(audioRes.data));
    readable.push(null);
    readable.pipe(stream);
  });

  return res.json({ reply, audioUrl });
});

module.exports = router;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  return "";
}
