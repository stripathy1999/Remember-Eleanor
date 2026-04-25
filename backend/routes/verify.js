const router = require("express").Router();
const axios = require("axios");
const User = require("../models/User");

let signRequest;
try {
  signRequest = require("@worldcoin/idkit-server").signRequest;
} catch {
  console.warn("[verify] @worldcoin/idkit-server not available — RP signing disabled");
}

const WORLD_RP_ID = () => process.env.WORLD_RP_ID || "";
const RP_SIGNING_KEY = () => process.env.RP_SIGNING_KEY || "";

// Step 3 from docs: Generate an RP signature so World App trusts the request
router.get("/caregiver/init", (_req, res) => {
  const rpId = WORLD_RP_ID();
  const key = RP_SIGNING_KEY();

  if (signRequest && rpId && key) {
    try {
      const { sig, nonce, createdAt, expiresAt } = signRequest({
        signingKeyHex: key,
        action: "memoryquest-caregiver-access",
        ttl: 600
      });

      return res.json({
        ok: true,
        rp_context: {
          rp_id: rpId,
          nonce,
          created_at: createdAt,
          expires_at: expiresAt,
          signature: sig
        }
      });
    } catch (err) {
      console.error("[verify] signRequest failed:", err?.message);
    }
  }

  // Fallback: unsigned context for development / simulator testing
  const now = Math.floor(Date.now() / 1000);
  res.json({
    ok: true,
    demo: true,
    rp_context: {
      rp_id: rpId || "rp_memoryquest_demo",
      nonce: `0x${Buffer.from(
        `nonce_${now}_${Math.random().toString(36).slice(2, 10)}`
      ).toString("hex")}`,
      created_at: now,
      expires_at: now + 600,
      signature: "demo-unsigned-context"
    }
  });
});

// Step 5 from docs: Forward proof to World ID API for real verification
router.post("/caregiver", async (req, res) => {
  const { userId, rp_id, idkitResponse, proof } = req.body || {};
  if (!userId) {
    return res.status(400).json({ ok: false, error: "userId required" });
  }

  // Demo / skip path
  if (proof?.demo === true) {
    await User.findOneAndUpdate(
      { userId },
      { worldIdVerified: true },
      { upsert: true }
    );
    return res.json({ ok: true, verified: true, userId, demo: true });
  }

  // Real verification: forward to World ID API
  const rpId = rp_id || WORLD_RP_ID();
  if (idkitResponse && rpId && rpId !== "rp_memoryquest_demo") {
    try {
      const verifyUrl = `https://developer.world.org/api/v4/verify/${rpId}`;
      const verifyRes = await axios.post(verifyUrl, idkitResponse, {
        headers: { "content-type": "application/json" },
        timeout: 15000
      });

      if (verifyRes.status === 200) {
        await User.findOneAndUpdate(
          { userId },
          { worldIdVerified: true },
          { upsert: true }
        );
        return res.json({ ok: true, verified: true, userId });
      }
    } catch (err) {
      const detail = err?.response?.data || err?.message;
      console.error("[verify] World ID API error:", detail);
      return res.status(400).json({
        ok: false,
        verified: false,
        error: "World ID verification failed",
        detail: typeof detail === "string" ? detail : JSON.stringify(detail)
      });
    }
  }

  // Fallback: accept if we got any proof-like payload (staging/simulator)
  if (idkitResponse || (proof && typeof proof === "object")) {
    await User.findOneAndUpdate(
      { userId },
      { worldIdVerified: true },
      { upsert: true }
    );
    return res.json({ ok: true, verified: true, userId, staging: true });
  }

  return res.status(400).json({ ok: false, verified: false, error: "proof missing" });
});

// Legacy endpoint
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
