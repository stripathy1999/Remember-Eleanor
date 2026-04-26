/**
 * Remember Eleanor — session-loop endpoints.
 *
 *   POST /session/log              (legacy event logger; kept for compat)
 *   POST /session/emotion          Gemini Vision -> emotion -> Mongo + Firebase + alert
 *   POST /session/whisper          Hannah text -> ElevenLabs YoungEleanor -> Cloudinary -> Firebase push
 *   POST /session/capture-moment   one-sentence summary -> Mongo family_journal -> Firebase
 */
const express = require("express");
const router = express.Router();
const axios = require("axios");
const { Readable } = require("stream");
const cloudinary = require("cloudinary").v2;
const { GoogleGenAI } = require("@google/genai");
const Session = require("../models/Session");
const Memory = require("../models/Memory");
const EmotionEvent = require("../models/EmotionEvent");
const FamilyJournal = require("../models/FamilyJournal");
const { agentMomentSummariser, _internal: { stripFences } } = require("../agents/pipeline");
const { NPC_VOICE_IDS } = require("../../ai-prompts/voice-config");
const firebase = require("../config/firebase");
const { randomBytes } = require("crypto");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const VISION_MODEL = process.env.MODEL_VISION || "gemini-2.0-flash";

const EMOTION_PROMPT = `
Analyze this video frame of an elderly person using a memory therapy app.
Detect their facial expression and emotional state.

Output ONLY valid JSON, no preamble, no code fences:
{
  "emotion": "joyful|smiling|neutral|confused|tearful|distressed|engaged|not_visible",
  "confidence": 0.85,
  "detail": "one specific sentence about their face",
  "alert": false,
  "alertReason": null
}

Set alert=true if emotion is distressed, tearful, or confused. alertReason should describe
why in one short clause (e.g. "looks lost"). If emotion is not_visible, alert is false.
`;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  if (Array.isArray(response?.candidates)) {
    const parts = response.candidates[0]?.content?.parts || [];
    return parts.map((p) => p?.text || "").join("");
  }
  return "";
}

router.post("/log", async (req, res) => {
  try {
    const { userId, memoryId, eventType, data } = req.body || {};
    await Session.findOneAndUpdate(
      { userId },
      {
        memoryId,
        $push: { events: { eventType, data, timestamp: Date.now() } }
      },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("[session/log]", err?.message || err);
    res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/emotion", async (req, res) => {
  const t0 = Date.now();
  try {
    let { frameBase64, mimeType, sessionId, patientId, timestamp } = req.body || {};
    mimeType = mimeType || "image/jpeg";

    if (typeof frameBase64 === "string" && frameBase64.startsWith("data:")) {
      const commaIdx = frameBase64.indexOf(",");
      if (commaIdx > -1) {
        const header = frameBase64.slice(0, commaIdx);
        const mt = header.match(/data:([^;]+)/);
        if (mt && mt[1]) mimeType = mt[1];
        frameBase64 = frameBase64.slice(commaIdx + 1);
      }
    }

    if (!frameBase64 || typeof frameBase64 !== "string") {
      return res.status(400).json({ ok: false, error: "frameBase64 required" });
    }
    if (!sessionId || !patientId) {
      return res.status(400).json({ ok: false, error: "sessionId and patientId required" });
    }
    const ts = timestamp || new Date().toISOString();

    const response = await ai.models.generateContent({
      model: VISION_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: frameBase64 } },
            { text: EMOTION_PROMPT }
          ]
        }
      ],
      config: {
        temperature: 0.2,
        maxOutputTokens: 600,
        responseMimeType: "application/json",
        thinkingConfig: { thinkingBudget: 0 }
      }
    });

    const raw = getText(response);
    let result;
    try {
      result = JSON.parse(stripFences(raw));
    } catch (parseErr) {
      console.warn("[session/emotion] JSON parse failed:", parseErr?.message);
      result = {
        emotion: "neutral",
        confidence: 0.5,
        detail: "Unable to read expression cleanly.",
        alert: false,
        alertReason: null
      };
    }

    EmotionEvent.create({
      patientId,
      sessionId,
      emotion: result.emotion,
      confidence: result.confidence,
      detail: result.detail,
      alert: Boolean(result.alert),
      alertReason: result.alertReason || null,
      timestamp: ts
    }).catch((err) => console.error("[session/emotion] mongo write failed:", err?.message));

    const fbPush = firebase.pushTo(`sessions/${patientId}/emotions`, {
      emotion: result.emotion,
      confidence: result.confidence,
      detail: result.detail,
      sessionId,
      timestamp: ts
    });

    let alertResult = null;
    if (result.alert) {
      try {
        const recent = await EmotionEvent.find(
          { patientId, sessionId, alert: true },
          null,
          { sort: { createdAt: -1 }, limit: 2 }
        );
        const consecutive = recent.length >= 2;
        if (consecutive) {
          alertResult = await firebase.pushTo(`alerts/${patientId}`, {
            type: "distress",
            reason: result.alertReason || "Patient may need attention",
            detail: result.detail,
            sessionId,
            timestamp: ts
          });
        }
      } catch (err) {
        console.error("[session/emotion] alert check failed:", err?.message);
      }
    }

    const fb = await fbPush;

    return res.json({
      ok: true,
      ...result,
      sessionId,
      patientId,
      timestamp: ts,
      firebase: fb,
      alertPushed: Boolean(alertResult && (alertResult.ok || alertResult.skipped === false)),
      elapsedMs: Date.now() - t0
    });
  } catch (err) {
    console.error("[session/emotion]", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/whisper", async (req, res) => {
  const t0 = Date.now();
  try {
    const { sessionId, patientId, message, voiceId: voiceOverride } = req.body || {};
    const text = (message || "").trim();
    if (!text) return res.status(400).json({ ok: false, error: "message required" });
    if (!sessionId || !patientId) {
      return res.status(400).json({ ok: false, error: "sessionId and patientId required" });
    }

    const voiceId =
      voiceOverride ||
      process.env.YOUNG_ELEANOR_VOICE_ID ||
      NPC_VOICE_IDS.YoungEleanor35;

    if (!process.env.ELEVENLABS_API_KEY) {
      return res.status(500).json({ ok: false, error: "ELEVENLABS_API_KEY not configured" });
    }
    if (!voiceId || voiceId === "TBD" || voiceId === "PASTE_ELEVENLABS_VOICE_ID_HERE") {
      return res.status(500).json({ ok: false, error: "YOUNG_ELEANOR_VOICE_ID not configured" });
    }

    let audioBuffer;
    try {
      const audioRes = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.7, similarity_boost: 0.85 }
        },
        {
          headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
          responseType: "arraybuffer",
          timeout: 20000
        }
      );
      audioBuffer = Buffer.from(audioRes.data);
    } catch (err) {
      let detail = err?.message || "tts error";
      if (err?.response?.data) {
        try { detail = Buffer.from(err.response.data).toString("utf8").slice(0, 300); } catch (_) { /* ignore */ }
      }
      console.error("[session/whisper] ElevenLabs failed:", detail);
      return res.status(502).json({ ok: false, error: "ElevenLabs TTS failed", detail });
    }

    let upload;
    try {
      upload = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            resource_type: "video",
            folder: "rememberEleanor/whispers",
            format: "mp3",
            eager: [{ audio_codec: "mp3", audio_frequency: 44100 }]
          },
          (err, result) => (err ? reject(err) : resolve(result))
        );
        const readable = new Readable();
        readable.push(audioBuffer);
        readable.push(null);
        readable.pipe(stream);
      });
    } catch (err) {
      console.error("[session/whisper] Cloudinary upload failed:", err?.message || err);
      return res.status(502).json({ ok: false, error: "Cloudinary upload failed", detail: err?.message });
    }

    const audioUrl = upload?.secure_url;
    const cloudinaryPublicId = upload?.public_id;

    const fb = await firebase.pushTo(`sessions/${patientId}/whispers`, {
      audioUrl,
      cloudinaryPublicId,
      message: text,
      sessionId,
      fromCaregiver: true,
      timestamp: new Date().toISOString()
    });

    return res.json({
      ok: true,
      audioUrl,
      cloudinaryPublicId,
      bytes: audioBuffer.length,
      firebase: fb,
      elapsedMs: Date.now() - t0
    });
  } catch (err) {
    console.error("[session/whisper]", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

router.post("/capture-moment", async (req, res) => {
  const t0 = Date.now();
  try {
    const { sessionId, patientId, memoryId, memoryData, capturedBy, sharedWith } = req.body || {};
    if (!sessionId || !patientId) {
      return res.status(400).json({ ok: false, error: "sessionId and patientId required" });
    }

    let baseMemoryData = memoryData || {};
    if ((!baseMemoryData || !baseMemoryData.transcript) && memoryId) {
      try {
        const m = await Memory.findById(memoryId).lean();
        if (m) {
          baseMemoryData = {
            transcript: m.rawTranscript,
            locationType: m.sceneJson?.locationType,
            decade: m.sceneJson?.decade,
            scene: m.sceneJson
          };
        }
      } catch (_) { /* ignore */ }
    }

    // Hannah's caregiver dashboard runs in its own session (e.g. hannah_2026-04-26)
    // while Eleanor's patient session is per-mount (session_<timestamp>). Filtering
    // emotions by `sessionId` here would always come back empty. Filter by patient
    // with a 30-minute lookback so the smile count reflects the current visit.
    const lookbackMs = 30 * 60 * 1000;
    const since = new Date(Date.now() - lookbackMs);
    let recentEmotions = [];
    try {
      recentEmotions = await EmotionEvent.find(
        { patientId, createdAt: { $gte: since } },
        null,
        { sort: { createdAt: -1 }, limit: 30 }
      ).lean();
    } catch (err) {
      console.error("[session/capture-moment] mongo read failed:", err?.message);
    }

    const summary = await agentMomentSummariser(baseMemoryData, recentEmotions);
    const smileCount = recentEmotions.filter(
      (e) => e.emotion === "joyful" || e.emotion === "smiling"
    ).length;

    const shareToken = randomBytes(8).toString("hex");
    const journalEntry = {
      patientId,
      sessionId,
      memoryId: memoryId || null,
      summary,
      smileCount,
      memoryTitle: baseMemoryData.locationType || "A memory",
      memoryDecade: baseMemoryData.decade || "",
      transcript: baseMemoryData.transcript || "",
      capturedBy: capturedBy || null,
      sharedWith: Array.isArray(sharedWith) ? sharedWith : [],
      shareToken
    };

    let savedId = null;
    try {
      const saved = await FamilyJournal.create(journalEntry);
      savedId = saved._id?.toString();
    } catch (err) {
      console.error("[session/capture-moment] FamilyJournal.create failed:", err?.message);
    }

    const fb = await firebase.pushTo(`journal/${patientId}`, {
      summary,
      smileCount,
      memoryTitle: journalEntry.memoryTitle,
      memoryDecade: journalEntry.memoryDecade,
      shareToken,
      date: new Date().toISOString()
    });

    const baseShareUrl = process.env.FRONTEND_URL || `http://${process.env.VULTR_IP || "localhost:5173"}`;
    const shareLink = `${baseShareUrl.replace(/\/+$/, "")}/journal/share/${shareToken}`;

    return res.json({
      ok: true,
      summary,
      smileCount,
      journalId: savedId,
      shareToken,
      shareLink,
      firebase: fb,
      elapsedMs: Date.now() - t0
    });
  } catch (err) {
    console.error("[session/capture-moment]", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
