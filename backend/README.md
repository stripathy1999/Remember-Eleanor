# Remember Eleanor — Backend (`feature/backend-api`)

Real-time, camera-powered, multi-agent reminiscence therapy for Alzheimer's patients.
Express on Vultr, port 3000. Built entirely on Google Cloud (Gemini 2.0 Flash Vision +
Gemma 4 31B + Gemini 2.0 Flash + Gemini Embedding 2 Preview), with Firebase Realtime DB
as the bridge between Eleanor's session and Hannah's caregiver dashboard, MongoDB Atlas
Vector Search for the Memory Resonance feature, ElevenLabs for voices, Cloudinary for
audio CDN, World ID for caregiver verification.

## Architecture

```
                Eleanor's browser                        Hannah's dashboard
                ────────────────                         ──────────────────
camera frame ──▶ POST /memory/analyze-photo                  ▲
                       │                                     │
                       ▼                                     │
   Gemini 2.0 Flash Vision  ──▶ scene JSON + transcript      │
                       │                                     │
                       ▼                                     │
   Agent 1  Memory Parser    Gemma 4 31B                     │
   Agent 2  World Builder    Gemini 2.0 Flash                │
   Agent 3  Journal Narrator Gemini 2.0 Flash (+ stream SSE) │
   Agent 4  Memory Curator   Gemini Embedding 2 Preview      │
                       │                                     │
                       ▼                                     │
                MongoDB Atlas (memories, vector index)       │
                       │                                     │
   every 4s frame ──▶ POST /session/emotion ───▶ Firebase RTDB
   Hannah types  ──▶ POST /session/whisper ───▶ ElevenLabs ─▶ Cloudinary ─▶ Firebase
   "save moment" ──▶ POST /session/capture-moment ─▶ Mongo family_journal + Firebase
```

## Endpoints

| Method | Path | What it does |
| --- | --- | --- |
| GET  | `/health` | Returns `service: "Remember Eleanor"` and integration health |
| POST | `/memory/transcribe` | Store a fresh memory transcript (text/voice path) |
| POST | `/memory/analyze-photo` | **Gemini 2.0 Flash Vision.** Photo base64 → scene JSON + first-person transcript |
| POST | `/memory/generate-world` | Runs all 4 ADK agents end-to-end and persists |
| POST | `/memory/resonance` | MongoDB Atlas Vector Search count of resonant memories |
| GET  | `/memory/similar/:id` | Legacy alias returning similar memories |
| GET  | `/memory/demo-seed` | Pre-canned Eleanor library 1985 scene (no Mia, no civility_lesson) |
| POST | `/memory/clue` | Single warm nudge sentence for the in-browser scene |
| POST | `/memory/run-pipeline` | Convenience: runFullPipeline against a raw transcript |
| POST | `/session/log` | Legacy event logger |
| POST | `/session/emotion` | Frame → Vision → MongoDB + Firebase emotion stream + alert escalation |
| POST | `/session/whisper` | Hannah text → ElevenLabs YoungEleanor voice → Cloudinary mp3 → Firebase push |
| POST | `/session/capture-moment` | Gemini one-sentence summary → MongoDB family_journal + Firebase |
| POST | `/journal/generate` | One-shot 4-sentence first-person journal entry |
| POST | `/journal/stream` | Server-Sent Events stream of the same entry, word-by-word |
| GET  | `/journal/share/:token` | Public read of a captured family-journal entry |
| POST | `/npc/chat` | Ambient in-scene character voice (TTS via ElevenLabs + Cloudinary) |
| POST | `/npc/tts` | Raw text + voiceId → mp3 URL on Cloudinary |
| GET  | `/verify/caregiver/init` | World ID RP signing context (caregiver verification) |
| POST | `/verify/caregiver` | Forwards proof to World ID API, marks user verified |
| POST | `/caregiver/link` | Link caregiver to patient |
| GET  | `/caregiver/patients` | Dashboard data: memory count + last emotion + journal count |
| POST | `/caregiver/assign-prompt` | Append a memory prompt to a patient session |
| POST | `/caregiver/share-memory` | Produce a public share link for a captured moment |
| GET  | `/caregiver/journal/:patientId` | List family-journal entries for a patient |

## What's NOT here (intentional)

- `routes/roblox.js` — deleted
- `utils/luaBuilder.js` — deleted
- `services/luaValidator.js` — deleted (Cognition MCP integration moves to a content validator)
- `agent_digital_educator` — does not exist; pipeline is exactly 4 agents
- `civility_lesson` schema — removed; the patient flow has no lesson, just memory recall
- `cognitive_engagement` / `puzzle_type` / `puzzle_answer_index` / `eleanor_lesson_speech` — removed; replaced by a single `scene.eleanor_narration` string (3 sentences, first-person spoken recollection)
- `Mia12` voice — removed; voices are `Eleanor78`, `YoungEleanor35`, `Narrator`

## Env vars

Copy `.env.example` to `.env` and fill in. Required for full functionality:
`MONGODB_URI`, `GOOGLE_AI_KEY`, `ELEVENLABS_API_KEY`, `YOUNG_ELEANOR_VOICE_ID`,
`CLOUDINARY_*`, `FIREBASE_DATABASE_URL`, `FIREBASE_SERVICE_ACCOUNT_PATH`. The server
boots and degrades gracefully if Firebase is missing — pushes become no-ops.

## Local dev

```bash
npm install
npm start                    # listens on PORT (default 3000)

# In another terminal
npm run test:agents          # 4-agent smoke (no HTTP server needed)
npm run test:e2e             # 13-step full pipeline test against http://localhost:3000
BASE_URL=http://104.238.140.128:3000 npm run test:e2e   # against Vultr
```

## Deploy (Vultr + pm2)

```bash
ssh root@104.238.140.128
cd /var/app/backend
git fetch origin && git checkout feature/backend-api && git pull
bash deploy.sh
```

`deploy.sh` runs `npm ci --omit=dev`, restarts the `memoryquest` pm2 process, and curls
`/health` from inside the box and from the public IP.

## Firebase setup (one-time, ~5 min)

See [`FIREBASE_SETUP.md`](./FIREBASE_SETUP.md).
