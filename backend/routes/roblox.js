const router = require("express").Router();
const { buildLuaFromScene } = require("../utils/luaBuilder");

const luaQueue = new Map();

router.post("/queue-lua", (req, res) => {
  const { placeId, luaCode, memoryId } = req.body;
  if (!luaCode) return res.status(400).json({ ok: false, error: "luaCode required" });

  const key = placeId || "default";
  luaQueue.set(key, { luaCode, memoryId, queuedAt: Date.now() });
  console.log("[queue-lua] Queued %d chars for key '%s'", luaCode.length, key);
  res.json({ ok: true, placeId: key });
});

router.get("/poll-lua/:placeId", (req, res) => {
  const key = req.params.placeId || "default";
  const entry = luaQueue.get(key);

  if (!entry) {
    return res.json({ ok: true, hasCode: false });
  }

  luaQueue.delete(key);
  console.log("[poll-lua] Delivering %d chars to '%s'", entry.luaCode.length, key);
  res.json({
    ok: true,
    hasCode: true,
    luaCode: entry.luaCode,
    memoryId: entry.memoryId,
    queuedAt: entry.queuedAt
  });
});

// Instant test — queues a hardcoded world so you can verify Roblox pipeline
// Usage: curl http://localhost:3000/roblox/test-world
router.get("/test-world", (req, res) => {
  const testScene = {
    locationType: "school",
    locationName: "Grandmas Old School",
    decade: "1990s",
    country: "India",
    rooms: [
      { name: "Library", description: "Tall wooden shelves filled with dusty books" },
      { name: "Classroom", description: "Rows of desks facing a green chalkboard" },
      { name: "Canteen", description: "Long tables with steel plates and the smell of dal" }
    ],
    people: [
      { name: "Mrs. Sharma", role: "librarian", personality: "quiet, helpful, always remembers your name", npcAnchorName: "LibrarianSpot" },
      { name: "Mr. Gupta", role: "teacher", personality: "strict but fair, chalk-dusted hands", npcAnchorName: "TeacherSpot" },
      { name: "Ravi", role: "friend", personality: "always laughing, shared lunch", npcAnchorName: "FriendSpot" }
    ],
    objects: ["wooden bookshelf", "old desk", "chalkboard", "ceiling fan", "water cooler", "steel lunch tray", "trophy shelf", "clock"],
    lighting: "warm incandescent",
    floorMaterial: "terracotta tile",
    wallColor: "cream",
    ceilingHeight: "high",
    emotionalTone: "nostalgic",
    era_details: ["hand-written notices", "yellowed paper"],
    clueLocations: ["Library", "Classroom"]
  };

  const luaCode = buildLuaFromScene(testScene);
  luaQueue.set("default", { luaCode, memoryId: "test", queuedAt: Date.now() });

  console.log("[test-world] Queued test world: %d chars", luaCode.length);
  res.json({ ok: true, chars: luaCode.length, message: "Test world queued — LuaPoller will pick it up in ~5 seconds" });
});

module.exports = router;
