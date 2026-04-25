# MemoryQuest Backend API

Backend service for MemoryQuest world generation, NPC chat, session logging, and journal generation.

## Quick Start

1. Copy `.env.example` to `.env` and fill values.
2. Install dependencies:
   - `npm install`
3. Start API:
   - `npm start`

Health check: `GET /health`

## Environment Variables

- `PORT`
- `MONGODB_URI`
- `GOOGLE_AI_KEY` (preferred for Gemma 4 via AI Studio)
- `GEMINI_API_KEY`
- `ELEVENLABS_API_KEY`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `ROBLOX_API_KEY`
- `ROBLOX_UNIVERSE_ID`
- `ROBLOX_PLACE_ID`
- `VULTR_IP`

## Routes

### `GET /health`
Returns basic service metadata.

### Memory

- `POST /memory/transcribe`
  - Body: `{ transcript, userId, emotionDetected?, keystrokeEmotion?, photoPublicId? }`
  - Response: `{ memoryId, ok }`

- `POST /memory/generate-world`
  - Body: `{ memoryId }`
  - Response: `{ ok, joinUrl, memoryId, robloxResult }`

- `GET /memory/similar/:memoryId`
  - Response: `{ similar: [...] }`

- `POST /memory/clue`
  - Body: `{ memoryId, clueId }`
  - Response: `{ ok, clueId, clueText }`
  - Used by the Roblox `GameManager` clue chain. Falls back to defaults if no Gemini clues are stored on the memory.

### NPC

- `POST /npc/chat`
  - Body: `{ npcName, npcPersonality, playerMessage, memoryId, userId }`
  - Response: `{ reply, audioUrl }`

### Session

- `POST /session/log`
  - Body: `{ userId, memoryId?, eventType, data }`
  - Response: `{ ok: true }`

### Journal

- `POST /journal/generate`
  - Body: `{ memoryId, userId }`
  - Response: `{ narrative, coverImageUrl, journalId }`

### Verify

- `POST /verify/worldid`
  - Body: `{ userId, verified }`
  - Response: `{ ok, userId, worldIdVerified }`

### Caregiver

- `POST /caregiver/link`
  - Body: `{ caregiverUserId, patientUserId }`
  - Response: `{ ok, caregiverUserId, patientUserId }`

## Fetch.ai Agent

File: `agents/orchestrator.py`

Run locally:

```bash
python3 -m pip install -r agents/requirements.txt
python3 agents/orchestrator.py
```

For production on Vultr:

```bash
pm2 start agents/orchestrator.py --interpreter python3 --name mq-agent
```
