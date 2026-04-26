/**
 * Remember Eleanor — Caregiver routes (Hannah's side).
 *
 *   POST /caregiver/link             link a caregiver to a patient userId
 *   GET  /caregiver/patients         dashboard data (memory count + last emotion)
 *   POST /caregiver/assign-prompt    push a memory prompt into a patient session
 *   POST /caregiver/share-memory     produce a public share link for a captured moment
 *   GET  /caregiver/journal/:patientId  list family-journal entries for a patient
 */
const router = require("express").Router();
const { randomBytes } = require("crypto");
const User = require("../models/User");
const Memory = require("../models/Memory");
const Session = require("../models/Session");
const FamilyJournal = require("../models/FamilyJournal");
const EmotionEvent = require("../models/EmotionEvent");

router.post("/link", async (req, res) => {
  const { caregiverUserId, patientUserId } = req.body || {};
  if (!caregiverUserId || !patientUserId) {
    return res.status(400).json({ ok: false, error: "caregiverUserId and patientUserId required" });
  }
  await User.findOneAndUpdate(
    { userId: caregiverUserId },
    { $addToSet: { caregiverFor: patientUserId } },
    { upsert: true }
  );
  return res.json({ ok: true, caregiverUserId, patientUserId });
});

router.get("/patients", async (req, res) => {
  const caregiverUserId = req.query.caregiverUserId;

  let patientIds = [];
  if (caregiverUserId) {
    const caregiver = await User.findOne({ userId: caregiverUserId });
    patientIds = caregiver?.caregiverFor || [];
  } else {
    const recentMemories = await Memory.find({}, { userId: 1 })
      .sort({ createdAt: -1 })
      .limit(10);
    patientIds = [...new Set(recentMemories.map((m) => m.userId).filter(Boolean))];
  }

  const records = await Promise.all(
    patientIds.map(async (userId) => {
      const [memories, lastEmotion, journalCount] = await Promise.all([
        Memory.find({ userId }, { _id: 1 }),
        EmotionEvent.findOne({ patientId: userId }, null, { sort: { createdAt: -1 } }),
        FamilyJournal.countDocuments({ patientId: userId })
      ]);
      return {
        userId,
        memories: memories.map((m) => m._id.toString()),
        lastEmotion: lastEmotion?.emotion || "unknown",
        lastEmotionDetail: lastEmotion?.detail || null,
        lastEmotionAt: lastEmotion?.timestamp || null,
        journalCount
      };
    })
  );

  return res.json(records);
});

router.post("/assign-prompt", async (req, res) => {
  const { patientId, prompt, caregiverUserId } = req.body || {};
  if (!patientId || !prompt) {
    return res.status(400).json({ ok: false, error: "patientId and prompt required" });
  }

  await Session.findOneAndUpdate(
    { userId: patientId },
    {
      $push: {
        events: {
          eventType: "caregiver_prompt",
          data: { prompt, caregiverUserId: caregiverUserId || null },
          timestamp: Date.now()
        }
      }
    },
    { upsert: true }
  );

  return res.json({ ok: true, patientId, prompt });
});

router.post("/share-memory", async (req, res) => {
  const { memoryId, journalId, caregiverId, sharedWith } = req.body || {};
  if (!memoryId && !journalId) {
    return res.status(400).json({ ok: false, error: "memoryId or journalId required" });
  }

  let entry = null;
  if (journalId) {
    entry = await FamilyJournal.findById(journalId).catch(() => null);
  }
  if (!entry && memoryId) {
    entry = await FamilyJournal.findOne({ memoryId }).catch(() => null);
  }

  if (!entry) {
    return res.status(404).json({ ok: false, error: "no captured moment found for this memory" });
  }

  if (!entry.shareToken) {
    entry.shareToken = randomBytes(8).toString("hex");
  }
  if (Array.isArray(sharedWith) && sharedWith.length) {
    entry.sharedWith = Array.from(new Set([...(entry.sharedWith || []), ...sharedWith]));
  }
  if (caregiverId && !entry.capturedBy) {
    entry.capturedBy = caregiverId;
  }
  await entry.save();

  const baseFrontend = process.env.FRONTEND_URL || `http://localhost:5173`;
  const shareLink = `${baseFrontend.replace(/\/+$/, "")}/journal/share/${entry.shareToken}`;
  return res.json({ ok: true, shareLink, shareToken: entry.shareToken, journalId: entry._id });
});

router.get("/journal/:patientId", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || "20", 10), 100);
    const entries = await FamilyJournal.find({ patientId: req.params.patientId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({
      ok: true,
      patientId: req.params.patientId,
      entries: entries.map((e) => ({
        journalId: e._id,
        summary: e.summary,
        smileCount: e.smileCount,
        memoryTitle: e.memoryTitle,
        memoryDecade: e.memoryDecade,
        shareToken: e.shareToken,
        date: e.createdAt
      }))
    });
  } catch (err) {
    console.error("[caregiver/journal]", err?.message);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
