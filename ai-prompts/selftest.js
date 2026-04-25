/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");

const prompts = require("./prompts");
const voice = require("./voice-config");

const failures = [];
function check(name, condition, detail) {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    console.log(`FAIL  ${name}${detail ? " - " + detail : ""}`);
    failures.push(name);
  }
}

const sampleScene = {
  locationType: "school",
  locationName: "St. Mary's High School",
  decade: "1990s",
  country: "India",
  rooms: [
    { name: "Library", description: "tall wooden shelves" },
    { name: "ActivityHall", description: "stage and chairs" },
    { name: "Canteen", description: "tea counter" }
  ],
  people: [
    {
      name: "Mrs. Sharma",
      role: "librarian",
      personality: "warm",
      voiceHint: "soft",
      npcAnchorName: "LibrarianSpot"
    }
  ],
  objects: ["card catalog", "ceiling fan"],
  lighting: "warm incandescent",
  floorMaterial: "worn linoleum",
  wallColor: "cream",
  ceilingHeight: "high",
  emotionalTone: "nostalgic",
  era_details: ["chalk smell"],
  clueLocations: ["Library", "ActivityHall", "Canteen"]
};

check(
  "prompts.js exports SCENE_EXTRACTION_PROMPT",
  typeof prompts.SCENE_EXTRACTION_PROMPT === "string" &&
    prompts.SCENE_EXTRACTION_PROMPT.length > 200
);
check(
  "prompts.js exports LUA_GENERATION_PROMPT with placeholder",
  typeof prompts.LUA_GENERATION_PROMPT === "string" &&
    prompts.LUA_GENERATION_PROMPT.includes("{SCENE_JSON_PLACEHOLDER}")
);
check(
  "LUA prompt placeholder substitution works",
  prompts.LUA_GENERATION_PROMPT.replace(
    "{SCENE_JSON_PLACEHOLDER}",
    JSON.stringify(sampleScene)
  ).includes('"locationName":"St. Mary\'s High School"')
);

check(
  "NPC_SYSTEM_PROMPT is a 3-arg function returning string",
  typeof prompts.NPC_SYSTEM_PROMPT === "function" &&
    typeof prompts.NPC_SYSTEM_PROMPT("Mrs. Sharma", "warm", sampleScene) ===
      "string"
);
const npcOut = prompts.NPC_SYSTEM_PROMPT("Mrs. Sharma", "warm", sampleScene);
check("NPC prompt mentions 3 sentence cap", /3 sentences/i.test(npcOut));
check("NPC prompt forbids meta words", /clue/i.test(npcOut) && /Roblox/i.test(npcOut));

check(
  "NPC_SYSTEM_PROMPT does not crash on empty sceneJson",
  typeof prompts.NPC_SYSTEM_PROMPT("Friend", "kind", {}) === "string"
);

check(
  "CLUE_PROMPTS has clue2/clue3/complete",
  prompts.CLUE_PROMPTS &&
    typeof prompts.CLUE_PROMPTS.clue2 === "function" &&
    typeof prompts.CLUE_PROMPTS.clue3 === "function" &&
    typeof prompts.CLUE_PROMPTS.complete === "function"
);
check(
  "CLUE_PROMPTS.clue2 references second room",
  prompts.CLUE_PROMPTS.clue2(sampleScene).includes("ActivityHall")
);
check(
  "CLUE_PROMPTS.clue3 references third room",
  prompts.CLUE_PROMPTS.clue3(sampleScene).includes("Canteen")
);
check(
  "CLUE_PROMPTS handle missing rooms safely",
  typeof prompts.CLUE_PROMPTS.clue2({}) === "string" &&
    typeof prompts.CLUE_PROMPTS.clue3({}) === "string" &&
    typeof prompts.CLUE_PROMPTS.complete({}) === "string"
);

check(
  "JOURNAL_PROMPT works with events array",
  typeof prompts.JOURNAL_PROMPT(
    [{ eventType: "npc_talked", data: { npc: "Mrs. Sharma" } }],
    sampleScene
  ) === "string"
);
check(
  "JOURNAL_PROMPT handles empty events safely",
  typeof prompts.JOURNAL_PROMPT([], {}) === "string"
);

check(
  "voice-config exports 4 NPC voice IDs",
  voice.NPC_VOICE_IDS &&
    ["Librarian", "Teacher", "Friend", "Narrator"].every(
      (k) => typeof voice.NPC_VOICE_IDS[k] === "string"
    )
);
check(
  "voice-config exports NPC_PERSONALITIES",
  voice.NPC_PERSONALITIES &&
    typeof voice.NPC_PERSONALITIES.Librarian === "string"
);

const transcripts = JSON.parse(
  fs.readFileSync(path.join(__dirname, "test-transcripts.json"), "utf8")
);
check(
  "test-transcripts.json contains 5 entries",
  Array.isArray(transcripts) && transcripts.length === 5
);

const demoText = fs
  .readFileSync(path.join(__dirname, "demo-transcript.txt"), "utf8")
  .trim();
const demoWordCount = demoText.split(/\s+/).length;
check(
  "demo-transcript.txt is a 30-second pitch (40-110 words)",
  demoWordCount >= 40 && demoWordCount <= 110,
  `actual ${demoWordCount} words`
);

const devpost = fs
  .readFileSync(path.join(__dirname, "devpost-ai-section.md"), "utf8")
  .trim();
const devpostWords = devpost.split(/\s+/).length;
check(
  "devpost-ai-section.md is roughly 400 words (300-500)",
  devpostWords >= 300 && devpostWords <= 500,
  `actual ${devpostWords} words`
);

console.log("\nbackend wiring sanity check");
process.env.GOOGLE_AI_KEY = process.env.GOOGLE_AI_KEY || "test_dummy";
try {
  require("../backend/routes/memory");
  require("../backend/routes/npc");
  require("../backend/routes/journal");
  console.log("PASS  backend routes load with prompt imports");
} catch (e) {
  console.log("FAIL  backend routes load with prompt imports -", e.message);
  failures.push("backend wiring");
}

if (failures.length === 0) {
  console.log("\nAll Member B deliverables OK.");
  process.exit(0);
} else {
  console.log(`\n${failures.length} failure(s):`, failures.join(", "));
  process.exit(1);
}
