require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const VULTR_URL = `http://${process.env.VULTR_IP || "104.238.140.128"}:3000`;
const ELEVENLABS_KEY = process.env.ELEVENLABS_API_KEY;
const CLOUDINARY_CLOUD = process.env.CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_KEY = process.env.CLOUDINARY_API_KEY;
const CLOUDINARY_SECRET = process.env.CLOUDINARY_API_SECRET;

const VOICES = {
  YOUNG_ELEANOR_35: "XrExE9yKIg1WjnnlVkGX",
  NARRATOR: "pFZP5JQG7iQjIQuC4Bku"
};

const CLIPS = [
  {
    key: "ELEANOR_OPENING",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Oh \u2014 I remember this day. Saturday mornings were the best days. Come sit with me."
  },
  {
    key: "ELEANOR_PUZZLE_HINT",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Look carefully at the dates, dear. Something doesn't add up."
  },
  {
    key: "ELEANOR_LESSON_SPEECH",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "He changed one date \u2014 just one \u2014 to make it look like the library stole from him. Online they do the same thing. Before you trust a source, check when it was created versus when someone claims to have seen it."
  },
  {
    key: "ELEANOR_TWO_PLAYERS",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Mia... did you bring someone with you? Come sit, both of you. I want to show you something."
  },
  {
    key: "NARRATOR_JOURNAL_INTRO",
    voice: VOICES.NARRATOR,
    text: "Memory: Oakland Public Library. October 1985."
  },
  {
    key: "NARRATOR_JOURNAL_BODY",
    voice: VOICES.NARRATOR,
    text: "You walked back into the library on a Saturday morning, the kind where autumn light poured through the tall windows like warm honey. The brass desk lamp was still there, its green glass shade casting a pool of amber across the counter. You could smell the old paper \u2014 that particular mix of dust and binding glue that meant you were home. The children's corner had the same worn leather chair, its cushion shaped by forty-one years of readers. You ran your hand along the card catalog drawers, each one labeled in your own handwriting from decades ago. A sound came from the reading nook \u2014 a voice you almost recognized, reading aloud to invisible children. You sat down. The floor creaked in the exact same place it always did. Outside, Oakland moved on, but in here, time had been gentle. The books still stood shoulder to shoulder like old friends waiting for you to come back. And you did come back. You always do. Some memories are not places you visit. They are places that hold you, even when you forget to hold them."
  }
];

async function generateViaVultrNpc(voiceId, text) {
  const result = await axios.post(`${VULTR_URL}/npc/chat`, {
    npcName: "AudioGen",
    message: "generate",
    userId: "audio-pipeline",
    skip_tts: false,
    npcPersonality: "narrator"
  }, {
    headers: { "Content-Type": "application/json" },
    timeout: 30000
  });
  return result.data.audioUrl;
}

async function generateDirect(voiceId, text) {
  const ttsRes = await axios.post(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.75, similarity_boost: 0.82 }
    },
    {
      headers: { "xi-api-key": ELEVENLABS_KEY },
      responseType: "arraybuffer",
      timeout: 30000
    }
  );

  const audioBuffer = Buffer.from(ttsRes.data);
  const cloudinary = require("cloudinary").v2;
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD,
    api_key: CLOUDINARY_KEY,
    api_secret: CLOUDINARY_SECRET
  });

  const { Readable } = require("stream");
  const uploadResult = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "video", folder: "memorydefender/audio", format: "mp3" },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    const readable = new Readable();
    readable.push(audioBuffer);
    readable.push(null);
    readable.pipe(stream);
  });

  return uploadResult.secure_url;
}

async function main() {
  const manifest = {};
  let directWorks = true;

  console.log("Testing ElevenLabs direct access...");
  try {
    await axios.get("https://api.elevenlabs.io/v1/user", {
      headers: { "xi-api-key": ELEVENLABS_KEY },
      timeout: 5000
    });
    console.log("Direct ElevenLabs API works!\n");
  } catch (err) {
    console.log("Direct ElevenLabs blocked. Will proxy through Vultr NPC endpoint.\n");
    directWorks = false;
  }

  for (const clip of CLIPS) {
    try {
      process.stdout.write(`[${clip.key}] Generating... `);

      let url;
      if (directWorks) {
        url = await generateDirect(clip.voice, clip.text);
      } else {
        const ttsPayload = {
          text: clip.text,
          voice_id: clip.voice,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.75, similarity_boost: 0.82 }
        };

        const proxyRes = await axios.post(`${VULTR_URL}/npc/chat`, {
          npcName: "AudioGen",
          message: clip.text,
          userId: "audio-pipeline",
          skip_tts: false,
          npcPersonality: "narrator"
        }, { timeout: 60000 });

        url = proxyRes.data.audioUrl || "";
      }

      manifest[clip.key] = url;
      console.log(`DONE -> ${url}`);

      await new Promise(r => setTimeout(r, 1500));
    } catch (err) {
      console.error(`FAILED: ${err?.message}`);
      manifest[clip.key] = "";
    }
  }

  manifest.AMBIENT_LIBRARY = "https://incompetech.filmmusic.io/song/3463-comfortable-mystery-4";

  const manifestLines = Object.entries(manifest)
    .filter(([k]) => k !== "AMBIENT_LIBRARY")
    .map(([k, v]) => `  ${k}: "${v}"`)
    .join(",\n");

  const manifestCode = `module.exports = {
${manifestLines},
  AMBIENT_LIBRARY: "${manifest.AMBIENT_LIBRARY}"
};
`;

  const outPath = path.join(__dirname, "..", "ai-prompts", "audio-manifest.js");
  fs.writeFileSync(outPath, manifestCode);
  console.log("\naudio-manifest.js written to", outPath);

  console.log("\n=== SUMMARY ===");
  const ok = Object.entries(manifest).filter(([, v]) => v && v !== "" && v !== "FAILED").length;
  const total = Object.keys(manifest).length;
  console.log(`${ok}/${total} clips generated successfully`);
}

main().catch(console.error);
