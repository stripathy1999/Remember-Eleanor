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

// Returns a relying-party context object that the IDKit widget needs to start
// World ID verification. This is a demo-grade unsigned context so the React
// flow doesn't 404; production will sign with a backend key.
router.get("/caregiver/init", (_req, res) => {
  const now = Math.floor(Date.now() / 1000);
  res.json({
    ok: true,
    rp_context: {
      rp_id: process.env.WORLD_ID_RP_ID || "rp_memoryquest_demo",
      nonce: `nonce_${now}_${Math.random().toString(36).slice(2, 10)}`,
      created_at: now,
      expires_at: now + 600,
      signature: "demo-unsigned-context"
    }
  });
});

// Receives a World ID proof from the frontend and marks the caregiver verified.
// Demo-grade: trusts the proof shape rather than verifying with the World ID
// developer portal. Replace with real verification before production.
router.post("/caregiver", async (req, res) => {
  const { userId, proof } = req.body || {};
  if (!userId) return res.status(400).json({ ok: false, error: "userId required" });

  const looksValid = proof && typeof proof === "object";
  if (!looksValid) {
    return res.status(400).json({ ok: false, verified: false, error: "proof missing" });
  }

  await User.findOneAndUpdate(
    { userId },
    { worldIdVerified: true },
    { upsert: true }
  );

  return res.json({ ok: true, verified: true, userId });
});

module.exports = router;
