const router = require("express").Router();
const Session = require("../models/Session");

router.post("/log", async (req, res) => {
  try {
    const { userId, memoryId, eventType, data } = req.body;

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
    console.error("session/log error:", err?.message || err);
    res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
