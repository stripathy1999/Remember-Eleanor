const router = require("express").Router();

const luaQueue = new Map();

router.post("/queue-lua", (req, res) => {
  const { placeId, luaCode, memoryId } = req.body;
  if (!luaCode) return res.status(400).json({ ok: false, error: "luaCode required" });

  const key = placeId || "default";
  luaQueue.set(key, { luaCode, memoryId, queuedAt: Date.now() });
  res.json({ ok: true, placeId: key });
});

router.get("/poll-lua/:placeId", (req, res) => {
  const key = req.params.placeId || "default";
  const entry = luaQueue.get(key);

  if (!entry) {
    return res.json({ ok: true, hasCode: false });
  }

  luaQueue.delete(key);
  res.json({
    ok: true,
    hasCode: true,
    luaCode: entry.luaCode,
    memoryId: entry.memoryId,
    queuedAt: entry.queuedAt
  });
});

module.exports = router;
