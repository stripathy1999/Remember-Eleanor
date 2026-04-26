require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const VULTR = "http://104.238.140.128:3000";

const CLIPS = [
  {
    key: "ELEANOR_OPENING",
    npcName: "Librarian",
    message: "Say exactly this, word for word: Oh — I remember this day. Saturday mornings were the best days. Come sit with me."
  },
  {
    key: "ELEANOR_PUZZLE_HINT",
    npcName: "Librarian",
    message: "Say exactly this, word for word: Look carefully at the dates, dear. Something doesn't add up."
  },
  {
    key: "ELEANOR_LESSON_SPEECH",
    npcName: "Librarian",
    message: "Say exactly: He changed one date — just one — to make it look like the library stole from him. Online they do the same thing. Before you trust a source, check when it was created versus when someone claims to have seen it."
  },
  {
    key: "ELEANOR_TWO_PLAYERS",
    npcName: "Librarian",
    message: "Say exactly: Mia... did you bring someone with you? Come sit, both of you. I want to show you something."
  },
  {
    key: "NARRATOR_JOURNAL_INTRO",
    npcName: "Librarian",
    message: "Say exactly: Memory: Oakland Public Library. October 1985."
  },
  {
    key: "NARRATOR_JOURNAL_BODY",
    npcName: "Librarian",
    message: "Say exactly: You walked back into the library on a Saturday morning. The brass desk lamp was still there, its green glass shade casting amber light. You could smell the old paper. The children's corner had the same worn leather chair. Some memories are places that hold you, even when you forget to hold them."
  }
];

async function main() {
  const manifest = {};

  for (const clip of CLIPS) {
    try {
      process.stdout.write(`[${clip.key}] Calling Vultr NPC... `);

      const res = await axios.post(`${VULTR}/npc/chat`, {
        npcName: clip.npcName,
        message: clip.message,
        userId: "audio-gen-" + Date.now(),
        skip_tts: false
      }, { timeout: 60000 });

      const url = res.data.audioUrl || "";
      if (url) {
        manifest[clip.key] = url;
        console.log(`DONE -> ${url}`);
      } else {
        manifest[clip.key] = "";
        console.log(`No audio URL (ttsError: ${res.data.ttsError || "none"})`);
      }

      await new Promise(r => setTimeout(r, 2000));
    } catch (err) {
      console.error(`FAILED: ${err?.message}`);
      manifest[clip.key] = "";
    }
  }

  manifest.AMBIENT_LIBRARY = "https://incompetech.filmmusic.io/song/3463-comfortable-mystery-4";

  const entries = Object.entries(manifest)
    .map(([k, v]) => `  ${k}: "${v}"`)
    .join(",\n");

  const code = `module.exports = {\n${entries}\n};\n`;
  const outPath = path.join(__dirname, "..", "ai-prompts", "audio-manifest.js");
  fs.writeFileSync(outPath, code);
  console.log("\naudio-manifest.js written");

  const ok = Object.values(manifest).filter(v => v && v.startsWith("http")).length;
  console.log(`${ok}/${Object.keys(manifest).length} clips generated`);
}

main().catch(console.error);
