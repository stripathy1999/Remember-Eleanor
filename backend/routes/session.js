const router = require("express").Router();
const Session = require("../models/Session");

router.post("/log", async (req, res) => {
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
});

module.exports = router;
