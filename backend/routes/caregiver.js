const router = require("express").Router();
const User = require("../models/User");
const Memory = require("../models/Memory");
const Session = require("../models/Session");

router.post("/link", async (req, res) => {
  const { caregiverUserId, patientUserId } = req.body;
  if (!caregiverUserId || !patientUserId) {
    return res
      .status(400)
      .json({ ok: false, error: "caregiverUserId and patientUserId required" });
  }

  await User.findOneAndUpdate(
    { userId: caregiverUserId },
    { $addToSet: { caregiverFor: patientUserId } },
    { upsert: true }
  );

  return res.json({ ok: true, caregiverUserId, patientUserId });
});

// Demo-grade dashboard data: returns linked patients with a memory count and
// the most recent session emotion signal so the CareNetworkPage renders.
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
      const [memories, session] = await Promise.all([
        Memory.find({ userId }, { _id: 1 }),
        Session.findOne({ userId }).sort({ createdAt: -1 })
      ]);
      const lastEvent = session?.events?.[session.events.length - 1];
      const lastEmotion =
        lastEvent?.data?.emotion ||
        lastEvent?.data?.keystrokeEmotion ||
        "unknown";
      return {
        userId,
        memories: memories.map((m) => m._id.toString()),
        lastEmotion
      };
    })
  );

  return res.json(records);
});

// Routes a caregiver-assigned memory prompt to a patient by appending it to
// their session log; the patient's client can poll session events later.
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
  const { memoryId, caregiverId } = req.body || {};
  if (!memoryId) {
    return res.status(400).json({ ok: false, error: "memoryId required" });
  }

  const shareLink = `https://www.roblox.com/games/${process.env.ROBLOX_PLACE_ID || "10059997580"}?memoryId=${memoryId}`;

  try {
    const mongoose = require("mongoose");
    if (mongoose.connection.readyState === 1) {
      const db = mongoose.connection.db;
      await db.collection("shares").insertOne({
        memoryId,
        caregiverId: caregiverId || null,
        shareLink,
        createdAt: new Date()
      });
    }
  } catch (err) {
    console.warn("[share-memory] DB insert failed (non-fatal):", err?.message);
  }

  return res.json({ ok: true, shareLink });
});

module.exports = router;
