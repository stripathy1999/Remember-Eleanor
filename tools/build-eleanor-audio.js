#!/usr/bin/env node
/**
 * Remember Eleanor — Member B audio pipeline.
 *
 * For each clip in ai-prompts/audio-manifest.js → AUDIO_SCRIPTS:
 *   1. Synthesize MP3 via ElevenLabs using the right voice ID.
 *   2. Upload to Cloudinary with a deterministic public_id (overwrite=true)
 *      so re-runs don't litter the account with random_ids.
 *   3. Patch ai-prompts/audio-manifest.js:
 *        - VOICE_IDS.* (from CLI flags or env)
 *        - AUDIO_URLS.* (the secure_url Cloudinary returns)
 *
 * Required env (or .env at backend/.env):
 *   ELEVENLABS_API_KEY
 *   CLOUDINARY_CLOUD_NAME
 *   CLOUDINARY_API_KEY
 *   CLOUDINARY_API_SECRET
 *
 * Voice IDs may be passed via env (preferred):
 *   ELEANOR78_VOICE_ID
 *   YOUNG_ELEANOR_VOICE_ID
 *   NARRATOR_VOICE_ID
 * or via CLI flags:
 *   --eleanor78=<id> --young=<id> --narrator=<id>
 *
 * Optional flags:
 *   --dry          Print plan, do not call ElevenLabs/Cloudinary.
 *   --only=<KEY>   Generate just one clip (e.g. --only=ELEANOR_OPENING).
 *   --no-cache     Skip the local mp3 cache in tools/audio-cache/.
 *
 * Usage:
 *   node tools/build-eleanor-audio.js --eleanor78=xi_a --young=xi_b --narrator=xi_c
 */

const fs = require("fs");
const path = require("path");
const axios = require("axios");
const cloudinary = require("cloudinary").v2;

require("dotenv").config({ path: path.join(__dirname, "..", "backend", ".env") });

const MANIFEST_PATH = path.join(__dirname, "..", "ai-prompts", "audio-manifest.js");
const FRONTEND_MANIFEST_PATH = path.join(
  __dirname,
  "..",
  "frontend",
  "src",
  "eleanor",
  "audioManifest.ts"
);
const CACHE_DIR = path.join(__dirname, "audio-cache");

const args = parseArgs(process.argv.slice(2));
const VOICE_IDS = {
  ELEANOR_78: args.eleanor78 || process.env.ELEANOR78_VOICE_ID || "",
  YOUNG_ELEANOR_35: args.young || process.env.YOUNG_ELEANOR_VOICE_ID || "",
  NARRATOR: args.narrator || process.env.NARRATOR_VOICE_ID || ""
};

const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVEN_MODEL = process.env.ELEVENLABS_TTS_MODEL || "eleven_multilingual_v2";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) out[m[1]] = m[2] === undefined ? true : m[2];
  }
  return out;
}

function logStep(n, msg) {
  console.log(`\n[${n}] ${msg}`);
}

async function ttsToBuffer(text, voiceId) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;
  const res = await axios.post(
    url,
    {
      text,
      model_id: ELEVEN_MODEL,
      voice_settings: { stability: 0.7, similarity_boost: 0.85 }
    },
    {
      headers: {
        "xi-api-key": ELEVEN_KEY,
        "Content-Type": "application/json",
        Accept: "audio/mpeg"
      },
      responseType: "arraybuffer",
      timeout: 60_000
    }
  );
  return Buffer.from(res.data);
}

async function uploadToCloudinary(buffer, publicId) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          resource_type: "video",
          public_id: publicId,
          overwrite: true,
          invalidate: true,
          format: "mp3"
        },
        (err, result) => (err ? reject(err) : resolve(result))
      )
      .end(buffer);
  });
}

function patchManifestFile(filePath, updates, label) {
  if (!fs.existsSync(filePath)) {
    console.warn(`  ! ${label} not found at ${filePath} — skipping`);
    return;
  }
  let src = fs.readFileSync(filePath, "utf8");
  let touched = 0;
  for (const [section, kv] of Object.entries(updates)) {
    // Anchor on `<section>: {` (the data-block header) to skip past TypeScript
    // type aliases like `AUDIO_URLS: Record<AudioClipKey, string>;` and inline
    // shapes like `VOICE_IDS: { ELEANOR_78: string; ... }` that live in the
    // `AudioManifest` interface earlier in the file. We carve out each
    // balanced `{...}` block in turn and skip blocks that don't contain a
    // quoted-string value (those are type aliases, not real data).
    const headerRe = new RegExp(`\\b${section}\\b\\s*:\\s*\\{`, "g");
    const blocks = [];
    let m;
    while ((m = headerRe.exec(src)) !== null) {
      const openBraceIdx = m.index + m[0].length - 1;
      let depth = 1;
      let i = openBraceIdx + 1;
      while (i < src.length && depth > 0) {
        const ch = src[i];
        if (ch === "{") depth += 1;
        else if (ch === "}") depth -= 1;
        i += 1;
      }
      if (depth === 0) {
        blocks.push({ start: openBraceIdx + 1, end: i - 1 });
      }
    }

    // Pick the first block that actually contains `key: "value"` shape — that's
    // the data literal, not a type signature.
    const dataBlock = blocks.find(({ start, end }) => /:\s*"/.test(src.slice(start, end)));
    if (!dataBlock) {
      console.warn(`  ! [${label}] could not locate '${section}: {…"…"…}' data block — skipping`);
      continue;
    }
    const before = src.slice(0, dataBlock.start);
    let body = src.slice(dataBlock.start, dataBlock.end);
    const after = src.slice(dataBlock.end);

    for (const [key, val] of Object.entries(kv)) {
      const safeVal = typeof val === "string" ? val.replace(/"/g, '\\"') : val;
      const keyRe = new RegExp(`(\\b${key}\\b\\s*:\\s*)"([^"]*)"`);
      if (keyRe.test(body)) {
        body = body.replace(keyRe, (_m, head) => `${head}"${safeVal}"`);
        touched += 1;
      } else {
        console.warn(`  ! [${label}] could not find ${section}.${key} — skipping`);
      }
    }
    src = before + body + after;
  }
  fs.writeFileSync(filePath, src);
  console.log(`  ${label}: patched ${touched} field(s) (${path.relative(process.cwd(), filePath)})`);
}

function patchManifest(updates) {
  patchManifestFile(MANIFEST_PATH, updates, "node");
  patchManifestFile(FRONTEND_MANIFEST_PATH, updates, "frontend");
}

async function run() {
  const manifest = require(MANIFEST_PATH);
  const clips = Object.keys(manifest.AUDIO_SCRIPTS);

  console.log("Remember Eleanor — Member B audio pipeline");
  console.log("------------------------------------------");
  console.log(`manifest:   ${MANIFEST_PATH}`);
  console.log(`elevenlabs: ${ELEVEN_KEY ? "key present" : "MISSING"}`);
  console.log(`cloudinary: ${process.env.CLOUDINARY_CLOUD_NAME || "MISSING"}`);
  console.log(`voice IDs:`);
  for (const [k, v] of Object.entries(VOICE_IDS)) {
    console.log(`  ${k.padEnd(18)} ${v || "(missing)"}`);
  }

  const onlyKey = args.only;
  const targets = onlyKey ? clips.filter((k) => k === onlyKey) : clips;

  if (args.dry) {
    console.log("\nDRY RUN — would generate:");
    for (const k of targets) {
      console.log(
        `  ${k.padEnd(22)} → voice=${manifest.AUDIO_VOICE_MAP[k]}  publicId=${manifest.AUDIO_PUBLIC_IDS[k]}`
      );
    }
    return;
  }

  if (!ELEVEN_KEY) throw new Error("ELEVENLABS_API_KEY missing");
  if (!process.env.CLOUDINARY_CLOUD_NAME) throw new Error("CLOUDINARY_CLOUD_NAME missing");
  for (const k of targets) {
    const voiceKey = manifest.AUDIO_VOICE_MAP[k];
    if (!VOICE_IDS[voiceKey]) {
      throw new Error(
        `Voice ID for ${voiceKey} is empty (needed by clip ${k}). Pass --${voiceKey === "YOUNG_ELEANOR_35" ? "young" : voiceKey === "ELEANOR_78" ? "eleanor78" : "narrator"}=<id> or set the matching env var.`
      );
    }
  }

  if (!args["no-cache"]) fs.mkdirSync(CACHE_DIR, { recursive: true });

  const audioUrlUpdates = {};
  for (let i = 0; i < targets.length; i++) {
    const key = targets[i];
    const text = manifest.AUDIO_SCRIPTS[key];
    const voiceKey = manifest.AUDIO_VOICE_MAP[key];
    const voiceId = VOICE_IDS[voiceKey];
    const publicId = manifest.AUDIO_PUBLIC_IDS[key];

    logStep(
      `${i + 1}/${targets.length}`,
      `${key} — voice=${voiceKey} (${voiceId.slice(0, 6)}…) — "${text}"`
    );

    let buffer;
    const cachePath = path.join(CACHE_DIR, `${key}.mp3`);
    if (!args["no-cache"] && fs.existsSync(cachePath) && args.reuse) {
      buffer = fs.readFileSync(cachePath);
      console.log(`     reused cache: ${cachePath} (${buffer.length} bytes)`);
    } else {
      const t0 = Date.now();
      buffer = await ttsToBuffer(text, voiceId);
      console.log(`     elevenlabs   : ${buffer.length} bytes in ${Date.now() - t0}ms`);
      if (!args["no-cache"]) fs.writeFileSync(cachePath, buffer);
    }

    const t1 = Date.now();
    const up = await uploadToCloudinary(buffer, publicId);
    console.log(`     cloudinary   : ${up.secure_url}`);
    console.log(`     bytes=${up.bytes}  duration=${up.duration ?? "?"}s  in ${Date.now() - t1}ms`);

    audioUrlUpdates[key] = up.secure_url;
  }

  console.log("\n[manifest] writing AUDIO_URLS + VOICE_IDS into ai-prompts/audio-manifest.js");
  patchManifest({
    AUDIO_URLS: audioUrlUpdates,
    VOICE_IDS: VOICE_IDS
  });

  console.log("\nDone. Verify with:");
  console.log("  node -e \"console.log(require('./ai-prompts/audio-manifest'))\"");
  console.log("  open  ai-prompts/audio-manifest.js");
}

run().catch((err) => {
  const det = err.response
    ? `${err.response.status} ${JSON.stringify(err.response.data).slice(0, 300)}`
    : err.message;
  console.error("\nFAILED:", det);
  process.exit(1);
});
