# MemoryDefender

**LA Hacks 2026** · A Roblox-native reminiscence therapy experience where a grandmother's memories teach her granddaughter to navigate the digital world.

> *Eleanor's memories from the 1970s–1990s contain every lesson Mia needs to survive online in 2026. A forged catalog card is a backdated screenshot. A phone scam is a phishing email. A whispered rumor is viral misinformation.*

---

## The Idea

MemoryDefender does two things simultaneously inside Roblox:

1. **Reminiscence therapy for Eleanor** (78, early-stage Alzheimer's) — revisiting personal memories slows cognitive decline, reduces anxiety, and helps maintain identity.
2. **Digital literacy for Mia** (12, Eleanor's granddaughter) — each memory contains a puzzle based on an analog threat Eleanor faced, teaching the modern digital equivalent through lived experience.

The experience runs entirely inside Roblox — free, multi-device, no download, no age gate. Eleanor and Mia walk into Eleanor's memories together.

---

## The Story — Eleanor Park

Eleanor Park is 78 years old. She worked at the Oakland Public Library for 41 years. She came to the United States from South Korea in 1971 to study library science at UC Berkeley. She was diagnosed with early-stage Alzheimer's in 2024.

Hannah (44, Eleanor's daughter) manages the experience as caregiver. Mia (12, Eleanor's granddaughter) learns digital safety through Eleanor's stories.

---

## How It Works

### 1. Caregiver Setup (Web)
Hannah registers via World ID verification, then types a memory prompt: *"Your mother wants to revisit the Oakland Public Library children's section, 1985."*

### 2. AI Pipeline (Backend, ~6s)
Gemma 4 31B parses the prompt → structured scene JSON with room layout, hero objects, NPC dialogue, puzzle parameters, civility lesson, and journal narrative → MongoDB stores the document with 768-dimension vector embedding.

### 3. World Generation (Roblox, ~12s)
Roblox Open Cloud Execute Luau API assembles the room from Synty assets. Cube 3D `GenerationService` materializes one hero object (the brass desk lamp). Cognition MCP validates all AI-generated Lua before execution.

### 4. Eleanor & Mia Play Together
Eleanor joins, walks through her memory. Mia joins via share link. They solve the civility puzzle together — identifying a forged catalog card teaches source verification, the same skill needed to spot AI misinformation in 2026.

### 5. Memory Journal
Gemma 4 generates a first-person journal entry. ElevenLabs narrates it. The Memory Archive connects semantically similar memories via MongoDB Vector Search.

### 6. CareNetwork Dashboard
Hannah sees: memories visited, journal entries, Mia's puzzle completion, and family sharing controls.

---

## Tech Architecture

```
[CAREGIVER WEB]              [ROBLOX]
Hannah → World ID verify     Eleanor joins Memory Hub
Types memory prompt           Mia joins via share link
CareNetwork dashboard         Library puzzle + NPC narration
        │                              │
        ▼                              ▲
[VULTR BACKEND — 104.238.140.128:3000]
POST /memory/transcribe
POST /memory/generate-world ───────────┘
GET  /memory/demo-seed
GET  /memory/similar/:id
POST /journal/generate
POST /caregiver/share-memory
POST /verify/worldid
        │
   ┌────┼────────┬──────────┬────────────┐
   ▼    ▼        ▼          ▼            ▼
[Gemma 4] [MongoDB] [ElevenLabs] [Cognition MCP]
 31B      Atlas      TTS          Validates Lua
 Scene    Vector     4 voices     before push
 JSON     Search     → Cloudinary
 Puzzle              CDN audio
 Journal
```

---

## Memory Levels

| Level | Setting | Analog Threat | Digital Parallel | Skill |
|-------|---------|---------------|------------------|-------|
| **1 — The Catalog Forger** | Oakland Public Library, 1985 | Forged catalog cards with backdated acquisition dates | Backdated screenshots, edited timestamps | Source verification |
| 2 — The Phone Scam | Library back office, 1995 | Social engineering call for account credentials | Phishing emails, credential harvesting | Verify through channels you initiate |
| 3 — The Whispered Rumor | UC Berkeley, 1972 | False rumor about a student | Viral misinformation, cyberbullying | Don't amplify unverified information |

Level 1 is fully built. Level 2 is a stretch goal. Level 3 exists in the DevPost roadmap.

---

## Prize Targets

| Prize | Technology | Angle |
|-------|-----------|-------|
| **Roblox Civility** | Studio, Cube 3D, Open Cloud, ProximityPrompts, AudioService | Civility lesson woven into puzzle mechanic |
| **Google Cloud / Gemma 4** | Gemma 4 31B scene extraction + journal generation | Single pipeline call generates full experience |
| **Cognition MCP** | Lua validation before execution | Zero untested AI code reaches patients |
| **Fetch.ai Agentverse** | 6-API orchestration agent | Retry logic ensures reliable delivery |
| **ElevenLabs** | 4 Voice Design profiles | Emotional peak depends on voice quality |
| **MongoDB** | Atlas + Vector Search | Memory Archive maps Eleanor's identity |
| **Cloudinary** | Audio CDN with normalization | Reliable delivery on any device |
| **World ID** | Caregiver verification | Only verified humans assign memory prompts |

---

## Running Locally

### Backend
```bash
cd backend
cp .env.example .env  # Fill in API keys
npm install
npm run dev
# Server runs on http://localhost:3000
```

### Frontend
```bash
cd frontend
cp .env.example .env.local  # Fill in keys
npm install
npm run dev
# Dev server on http://localhost:5173
```

### Key Endpoints
- `GET /health` — service health check
- `GET /memory/demo-seed` — pre-generated Eleanor library memory (instant, no AI call)
- `POST /memory/transcribe` — store a memory transcript
- `POST /memory/generate-world` — full pipeline: Gemma 4 → Lua validation → Roblox queue
- `POST /caregiver/share-memory` — generate Roblox share link for family
- `GET /verify/caregiver/init` — World ID verification init
- `GET /caregiver/patients` — caregiver dashboard data

---

## Team Build Order

| Member | Role | Focus |
|--------|------|-------|
| **A — Sakshi** | Backend Lead | Vultr, Node.js, Gemma 4, MongoDB, Cognition MCP, Fetch.ai |
| **B** | Prompt & Voice | SCENE_EXTRACTION_PROMPT updates, ElevenLabs Voice Design |
| **C** | Roblox Developer | Roblox Studio, Luau, Cube 3D, Open Cloud integration |
| **D** | Frontend & Demo | React web app, DevPost, demo video |

Sequential build: A → B → C → D.

---

## Repository Structure

```
├── backend/          # Express API server
│   ├── routes/       # memory, npc, journal, verify, caregiver, roblox, session
│   ├── models/       # Mongoose schemas (Memory, Journal, Session, User)
│   ├── services/     # Lua validator (Cognition MCP)
│   └── utils/        # Lua builder (deterministic scene → Luau)
├── frontend/         # Vite + React + TypeScript
│   └── src/pages/    # Landing, Record, Loading, Join, Journal, CareNetwork, CaregiverVerify
├── roblox/           # Rojo project with Luau scripts
│   └── src/          # Client, Server, Shared scripts
├── ai-prompts/       # Prompt templates and voice config
└── mcp-roblox-context/  # MCP server for Roblox context
```

---

## License

All rights reserved by the project authors unless otherwise stated.
