/**
 * Remember Eleanor — Journal narrator endpoints.
 *
 *   POST /journal/generate   one-shot 4-sentence first-person journal entry
 *   POST /journal/stream     Server-Sent Events stream of the same entry, word-by-word
 *   GET  /journal/share/:token   public read of a captured family-journal moment
 */
const router = require("express").Router();
const cloudinary = require("cloudinary").v2;
const Journal = require("../models/Journal");
const Memory = require("../models/Memory");
const Session = require("../models/Session");
const FamilyJournal = require("../models/FamilyJournal");
const {
  agentJournalNarrator,
  agentJournalNarratorStream
} = require("../agents/pipeline");

router.post("/generate", async (req, res) => {
  try {
    const { memoryId, userId, language } = req.body || {};
    const [memory, session] = await Promise.all([
      memoryId ? Memory.findById(memoryId).catch(() => null) : Promise.resolve(null),
      userId ? Session.findOne({ userId }).catch(() => null) : Promise.resolve(null)
    ]);

    const scene = memory?.sceneJson || {};
    if ((session?.events || []).length) {
      scene._recentEvents = session.events.slice(-15);
    }

    const narrative = await agentJournalNarrator(scene, language || "English");

    const coverUrl = cloudinary.config().cloud_name
      ? cloudinary.url("rememberEleanor/covers/default", {
          transformation: [{ effect: "art:audrey" }, { effect: "sepia:50" }, { effect: "vignette" }]
        })
      : "";

    let journalId = null;
    try {
      const journal = await Journal.create({
        userId,
        memoryId,
        narrative,
        coverImageUrl: coverUrl
      });
      journalId = journal._id;
    } catch (err) {
      console.error("[journal/generate] save failed:", err?.message || err);
    }

    return res.json({ narrative, coverImageUrl: coverUrl, journalId });
  } catch (err) {
    console.error("[journal/generate] error:", err?.message || err);
    return res.status(500).json({ error: err?.message || "internal" });
  }
});

router.post("/stream", async (req, res) => {
  try {
    const { memoryId, scene: sceneFromBody, language } = req.body || {};

    let scene = sceneFromBody;
    if (!scene && memoryId) {
      const m = await Memory.findById(memoryId).catch(() => null);
      scene = m?.sceneJson || {};
    }
    scene = scene || {};

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    const sendEvent = (data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      for await (const chunk of agentJournalNarratorStream(scene, language || "English")) {
        sendEvent({ chunk });
      }
      sendEvent({ done: true });
      res.write("data: [DONE]\n\n");
    } catch (err) {
      console.error("[journal/stream] mid-stream error:", err?.message);
      sendEvent({ error: err?.message || "stream error" });
    } finally {
      res.end();
    }
  } catch (err) {
    console.error("[journal/stream]", err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: err?.message || "internal" });
    } else {
      res.end();
    }
  }
});

router.get("/share/:token", async (req, res) => {
  try {
    const entry = await FamilyJournal.findOne({ shareToken: req.params.token }).lean();
    if (!entry) return res.status(404).json({ ok: false, error: "not found" });
    return res.json({
      ok: true,
      entry: {
        summary: entry.summary,
        smileCount: entry.smileCount,
        memoryTitle: entry.memoryTitle,
        memoryDecade: entry.memoryDecade,
        date: entry.createdAt
      }
    });
  } catch (err) {
    console.error("[journal/share]", err?.message);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
