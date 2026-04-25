const router = require("express").Router();
const User = require("../models/User");

// Placeholder endpoint for World ID / identity verification integration.
router.post("/worldid", async (req, res) => {
  const { userId, verified } = req.body;
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  await User.findOneAndUpdate(
    { userId },
    { worldIdVerified: Boolean(verified) },
    { upsert: true }
  );

  return res.json({ ok: true, userId, worldIdVerified: Boolean(verified) });
});

module.exports = router;
