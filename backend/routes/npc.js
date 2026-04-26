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
  try {
    const { npcName, npcPersonality, playerMessage, message, memoryId, userId } = req.body;
    const userMsg = playerMessage || message || "";

    await Session.findOneAndUpdate(
      { userId },
      {
        $push: {
          events: {
            eventType: "npc_talked",
            data: { npc: npcName, message: userMsg },
            timestamp: Date.now()
          }
        }
      },
      { upsert: true }
    );

    const [memory, session] = await Promise.all([
      memoryId ? Memory.findById(memoryId).catch(() => null) : Promise.resolve(null),
      Session.findOne({ userId })
    ]);
    const scene = memory?.sceneJson || {};

    const turnsWithThisNpc = (session?.events || []).filter(
      (e) => e.eventType === "npc_talked" && e?.data?.npc === npcName
    ).length;
    const messageIndex = Math.max(1, turnsWithThisNpc);

    const personality = npcPersonality || NPC_PERSONALITIES[npcName] || "warm and kind";
    const sysPrompt = NPC_SYSTEM_PROMPT(npcName, personality, scene, messageIndex);

    let reply;
    try {
      const response = await ai.models.generateContent({
        model: "gemma-4-26b-a4b-it",
        contents: [{ role: "user", parts: [{ text: userMsg }] }],
        config: {
          systemInstruction: sysPrompt,
          maxOutputTokens: 120,
          temperature: 0.85
        }
      });
      reply = getText(response);
    } catch (err) {
      console.error("npc/chat: Gemma call failed:", err?.message || err);
      reply = "I'm here. Tell me what you remember.";
    }

    const ANCHOR_TO_ROLE = {
      LibrarianSpot: "Librarian",
      TeacherSpot: "Teacher",
      FriendSpot: "Friend"
    };
    const voiceRole = ANCHOR_TO_ROLE[npcName] || npcName;
    const voiceId = NPC_VOICE_IDS[voiceRole] || NPC_VOICE_IDS[npcName] || NPC_VOICE_IDS.Librarian;

    const skipTts = req.body.skip_tts === true;
    if (
      skipTts ||
      !process.env.ELEVENLABS_API_KEY ||
      !voiceId ||
      voiceId === "TBD" ||
      voiceId === "PASTE_ELEVENLABS_VOICE_ID_HERE"
    ) {
      return res.json({ reply, audioUrl: "" });
    }

    let audioBuffer;
    try {
      const audioRes = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          text: reply,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.72, similarity_boost: 0.8 }
        },
        {
          headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
          responseType: "arraybuffer",
          timeout: 15000
        }
      );
      audioBuffer = Buffer.from(audioRes.data);
    } catch (err) {
      let detail = err?.message || "tts error";
      if (err?.response?.data) {
        try {
          detail = Buffer.from(err.response.data).toString("utf8").slice(0, 200);
        } catch (_) {
          /* ignore */
        }
      }
      console.error("npc/chat: ElevenLabs TTS failed:", detail);
      return res.json({ reply, audioUrl: "", ttsError: detail });
    }

    let audioUrl = "";
    try {
      audioUrl = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { resource_type: "video", folder: "memoryquest/audio", format: "mp3" },
          (err, uploadResult) => (err ? reject(err) : resolve(uploadResult.secure_url))
        );
        const readable = new Readable();
        readable.push(audioBuffer);
        readable.push(null);
        readable.pipe(stream);
      });
    } catch (err) {
      console.error("npc/chat: Cloudinary upload failed:", err?.message || err);
    }

    return res.json({ reply, audioUrl });
  } catch (err) {
    console.error("npc/chat: unexpected error:", err?.message || err);
    return res
      .status(500)
      .json({ reply: "I'm here.", audioUrl: "", error: err?.message || "internal" });
  }
});

router.post("/tts", async (req, res) => {
  const { text, voiceId, label } = req.body || {};
  if (!text || !voiceId) {
    return res.status(400).json({ ok: false, error: "text and voiceId required" });
  }

  if (
    !process.env.ELEVENLABS_API_KEY ||
    process.env.ELEVENLABS_API_KEY === "PASTE_ELEVENLABS_VOICE_ID_HERE"
  ) {
    return res.status(400).json({ ok: false, error: "ELEVENLABS_API_KEY not configured" });
  }

  try {
    const audioRes = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.75, similarity_boost: 0.82 }
      },
      {
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
        responseType: "arraybuffer",
        timeout: 30000
      }
    );

    const audioBuffer = Buffer.from(audioRes.data);
    const audioUrl = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: "video",
          folder: "memorydefender/audio",
          public_id: (label || "clip_" + Date.now()).toLowerCase().replace(/[^a-z0-9_]/g, "_"),
          format: "mp3"
        },
        (err, uploadResult) => (err ? reject(err) : resolve(uploadResult.secure_url))
      );
      const readable = new Readable();
      readable.push(audioBuffer);
      readable.push(null);
      readable.pipe(stream);
    });

    return res.json({ ok: true, audioUrl, label, bytes: audioBuffer.length });
  } catch (err) {
    let detail = err?.message || "tts error";
    if (err?.response?.data) {
      try { detail = Buffer.from(err.response.data).toString("utf8").slice(0, 300); } catch (_) {}
    }
    return res.status(500).json({ ok: false, error: detail });
  }
});

module.exports = router;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  return "";
}
