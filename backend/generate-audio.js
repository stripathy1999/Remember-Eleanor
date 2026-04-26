require("dotenv").config();
const axios = require("axios");
const cloudinary = require("cloudinary").v2;
const { Readable } = require("stream");
const fs = require("fs");
const path = require("path");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const ELEVENLABS_KEY = process.env.ELEVENLABS_API_KEY;

const VOICES = {
  ELEANOR_78: "EXAVITQu4vr4xnSDxMaL",
  YOUNG_ELEANOR_35: "XrExE9yKIg1WjnnlVkGX",
  MIA_12: "cgSgspJ2msm6clMCkdW9",
  NARRATOR: "pFZP5JQG7iQjIQuC4Bku"
};

const CLIPS = [
  {
    key: "ELEANOR_OPENING",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Oh — I remember this day. Saturday mornings were the best days. Come sit with me.",
    stability: 0.75,
    similarity: 0.8
  },
  {
    key: "ELEANOR_PUZZLE_HINT",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Look carefully at the dates, dear. Something doesn't add up.",
    stability: 0.72,
    similarity: 0.8
  },
  {
    key: "ELEANOR_LESSON_SPEECH",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "He changed one date — just one — to make it look like the library stole from him. Online they do the same thing. Before you trust a source, check when it was created versus when someone claims to have seen it.",
    stability: 0.7,
    similarity: 0.82
  },
  {
    key: "ELEANOR_TWO_PLAYERS",
    voice: VOICES.YOUNG_ELEANOR_35,
    text: "Mia... did you bring someone with you? Come sit, both of you. I want to show you something.",
    stability: 0.78,
    similarity: 0.85
  },
  {
    key: "NARRATOR_JOURNAL_INTRO",
    voice: VOICES.NARRATOR,
    text: "Memory: Oakland Public Library. October 1985.",
    stability: 0.8,
    similarity: 0.75
  },
  {
    key: "NARRATOR_JOURNAL_BODY",
    voice: VOICES.NARRATOR,
    text: "You walked back into the library on a Saturday morning, the kind where autumn light poured through the tall windows like warm honey. The brass desk lamp was still there, its green glass shade casting a pool of amber across the counter. You could smell the old paper — that particular mix of dust and binding glue that meant you were home. The children's corner had the same worn leather chair, its cushion shaped by forty-one years of readers. You ran your hand along the card catalog drawers, each one labeled in your own handwriting from decades ago. A sound came from the reading nook — a voice you almost recognized, reading aloud to invisible children. You sat down. The floor creaked in the exact same place it always did. Outside, Oakland moved on, but in here, time had been gentle. The books still stood shoulder to shoulder like old friends waiting for you to come back. And you did come back. You always do. Some memories are not places you visit. They are places that hold you, even when you forget to hold them.",
    stability: 0.82,
    similarity: 0.78
  }
];

async function generateAudio(voiceId, text, stability, similarity) {
  const response = await axios.post(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability, similarity_boost: similarity }
    },
    {
      headers: { "xi-api-key": ELEVENLABS_KEY },
      responseType: "arraybuffer",
      timeout: 30000
    }
  );
  return Buffer.from(response.data);
}

async function uploadToCloudinary(buffer, publicId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "video",
        public_id: publicId,
        folder: "memorydefender/audio",
        format: "mp3",
        transformation: [
          { audio_codec: "mp3" },
          { effect: "volume:-5" }
        ]
      },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(stream);
  });
}

async function main() {
  const manifest = {};

  for (const clip of CLIPS) {
    try {
      process.stdout.write(`[${clip.key}] Generating audio... `);
      const buffer = await generateAudio(clip.voice, clip.text, clip.stability, clip.similarity);
      process.stdout.write(`${buffer.length} bytes. Uploading to Cloudinary... `);

      const result = await uploadToCloudinary(buffer, clip.key.toLowerCase());
      manifest[clip.key] = result.secure_url;
      console.log(`DONE -> ${result.secure_url}`);
    } catch (err) {
      console.error(`FAILED: ${err?.message || err}`);
      if (err?.response?.data) {
        try { console.error(Buffer.from(err.response.data).toString("utf8").slice(0, 300)); } catch (_) {}
      }
      manifest[clip.key] = "FAILED";
    }
  }

  manifest.AMBIENT_LIBRARY = "https://incompetech.filmmusic.io/song/3463-comfortable-mystery-4";

  const manifestCode = `module.exports = ${JSON.stringify(manifest, null, 2)};\n`;
  const outPath = path.join(__dirname, "..", "ai-prompts", "audio-manifest.js");
  fs.writeFileSync(outPath, manifestCode);
  console.log("\naudio-manifest.js written to", outPath);

  const voiceConfig = `const NPC_VOICE_IDS = ${JSON.stringify({
    Eleanor78: VOICES.ELEANOR_78,
    YoungEleanor35: VOICES.YOUNG_ELEANOR_35,
    Mia12: VOICES.MIA_12,
    Narrator: VOICES.NARRATOR,
    Librarian: VOICES.YOUNG_ELEANOR_35,
    Teacher: "JBFqnCBsd6RMkjVDRZzb",
    Friend: VOICES.MIA_12
  }, null, 2)};

const NPC_PERSONALITIES = {
  YoungEleanor35:
    "confident, warm, sharp-eyed, Korean-American librarian, loved children, knew every book by heart",
  Eleanor78:
    "warm, slightly halting, deliberate pauses, 78-year-old retired librarian with early Alzheimer's",
  Mia12:
    "curious, slightly breathless, bright 12-year-old who genuinely wants to understand",
  Narrator:
    "calm, measured, unhurried, reads journal entries as if they are precious documents",
  Librarian:
    "confident, warm, sharp-eyed, loved children, knew every book by heart",
  Teacher:
    "enthusiastic, encouraging, memorable stories, slightly formal but deeply kind",
  Friend:
    "curious, energetic, always asking questions, loyal"
};

module.exports = { NPC_VOICE_IDS, NPC_PERSONALITIES };
`;

  const vcPath = path.join(__dirname, "..", "ai-prompts", "voice-config.js");
  fs.writeFileSync(vcPath, voiceConfig);
  console.log("voice-config.js updated at", vcPath);

  console.log("\n=== VOICE IDS ===");
  Object.entries(VOICES).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
  console.log("\n=== AUDIO MANIFEST ===");
  Object.entries(manifest).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
}

main().catch(console.error);
