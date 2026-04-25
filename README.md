# MemoryQuest

**LA Hacks 2025** · Full concept + technical architecture

> *Describe someone you miss in one sentence. We put their voice in a world you can walk through.*

MemoryQuest is a game that rebuilds places you loved and people you miss—from a single sentence—so you can walk through them again, talk to them again, and remember what life felt like.

---

## The problem

Memory fades. The people and places that shaped us become ghosts.

Adults with early memory loss, dementia, ADHD, or even just the relentless pace of a busy life slowly lose access to **autobiographical memory**—the school hallway that smelled like chalk, the grandmother’s kitchen, the best friend’s laugh. Photos feel static. Journaling can feel clinical. There is little that lets you truly **go back**.

> *“I remember there was a big library with wooden shelves, and my teacher used to sit near the window. I haven’t thought about it in 20 years.”*

---

## Who it’s for

Memory loss and fragmentation are widespread:

- Early Alzheimer’s patients losing episodic memory  
- Adults with ADHD who struggle to access emotional continuity from childhood  
- Elderly users who live in fragments of a past they can’t reach  
- Immigrants and diaspora communities cut off from physical places that no longer exist  
- Anyone who simply moved on too fast  

---

## What’s missing today

Existing tools—photo albums, journaling apps, therapy exercises—are mostly **passive**. You observe the memory.

MemoryQuest lets you **inhabit** it: walk the space, hear a voice that evokes someone you knew, and follow clues that mirror how nostalgia actually works—one trigger pulling the next.

---

## The experience (step by step)

### 1. You describe a memory in plain language

You type or speak freely—often a single sentence is enough (for example: a school in a given year, a librarian’s name, a hall where annual day happened). No rigid forms.

- **Google Gemini** — extracts scene entities (people, places, objects, era, tone)  
- **MongoDB** — stores the raw fragment and structured scene data  

### 2. We build your world inside Roblox

The backend turns the description into an explorable 3D place: hallways, library, stage, and so on. Visuals lean **impressionistic**—slightly dreamlike—because that matches how memory feels.

- **Gemini** — scene JSON schema  
- **Roblox Open Cloud** — place generation from that schema  
- **Cloudinary** — era-specific textures (e.g. worn linoleum, chalk-dusted boards)  

You get a join link to the generated experience.

### 3. Scavenger hunt — clues anchored to your story

You spawn in the world; the first clue points you toward something emotionally meaningful (“the person who always knew where every book was…”). Following clues **forces exploration**—like real nostalgia, one detail unlocks the next.

- **Luau (Roblox)** — hunt logic, triggers, interactions  
- **Gemini** — clue generation tied to your memory fragment  

### 4. You talk to people—they respond in character

NPCs use **memory-aware dialogue** (Gemini, streaming where possible) and **synthesized voice** (ElevenLabs). If you described how someone sounded or acted, voice design can aim to match that. Dialogue and audio are proxied so keys stay off the client.

- **Gemini** — contextual NPC dialogue  
- **ElevenLabs** — live TTS / voice design  
- **Roblox** — interaction UI, `AudioService` for playback  
- **Vultr** — API proxy between Roblox and external services  

### 5. Deeper exploration and micro-memories

The hunt is structured so major areas get visited. Objects can be interactive; optional prompts invite you to add a detail (“Do you remember anything about this room?”). Additions can be logged to enrich the session and archive.

### 6. Session end — your Memory Journal

When the run completes, the system aggregates rooms visited, NPC exchanges, interactions, and your additions. **Gemini** writes a first-person narrative journal entry; **Cloudinary** can produce a soft cover image. The entry is saved to your profile so repeated sessions become a **living personal archive**.

---

## Sponsor stack (what each layer owns)

| Partner | Role |
|--------|------|
| **ElevenLabs** | Voice of people you miss—Voice Design for custom profiles, streaming TTS into Roblox |
| **Google Cloud + Gemini** | Extraction, clues, NPC dialogue, journal narrative; Speech-to-Text for voice input; Cloud Run for low-latency API hosting |
| **Roblox** | 3D world, Open Cloud for programmatic places, Luau for gameplay, HttpService to backend |
| **Cloudinary** | Era textures, nostalgic filters, journal cover art, CDN URLs into Roblox |
| **MongoDB** | Flexible documents for unique “memory worlds”—users, memories, sessions, journals |
| **Vultr** | Node.js/Express orchestration, API proxy (keys never in Roblox client), managed DB option |

---

## Technical pipeline (end-to-end)

### Step 1 — Input

User text or voice → Speech-to-Text when needed → POST to backend → **Gemini** returns structured JSON (location type, decade, people, objects, tone). Document saved in **`memories`** collection.

### Step 2 — Scene build

- **Cloudinary** generates multiple era-specific textures; URLs stored on the memory doc.  
- **Roblox Open Cloud** receives scene JSON + asset URLs → rooms, decals, NPC placement.  
- **ElevenLabs Voice Design** per named person → voice profile IDs stored on NPC records.  

### Step 3 — Live play

Player joins the place. NPC chat triggers **HttpService** to the backend with NPC id, history, and memory context. **Gemini** streams reply; full text goes to **ElevenLabs** with that NPC’s voice; audio returns to **AudioService**. Room visits, chats, interactions, and optional user additions append to **`sessions`**.

### Step 4 — Journal

Session end → aggregate events from MongoDB → **Gemini** writes ~250 words first person → **Cloudinary** cover image → persist in **`journals`** and surface in a web archive viewer.

---

## MongoDB model (high level)

- **`users`** — profile, preferences, index into memory history  
- **`memories`** — raw input, Gemini scene JSON, Cloudinary URLs  
- **`sessions`** — timestamped gameplay events (rooms, NPCs, objects, additions)  
- **`journals`** — narrative text, cover asset, links back to memories  

---

## Why it matters (beyond a hackathon)

Rough scale referenced in the concept deck:

- **~55M** people worldwide living with dementia, many with autobiographical memory challenges  
- **~366M** adults with ADHD, with fragmented access to childhood emotional memory  
- Few products combine **voice-first memory input** with **immersive 3D playable recall** in this way  

---

## 36-hour build plan (summary)

| Phase | Hours | Focus |
|-------|-------|--------|
| Core backend | 0–10 | Vultr Node server, MongoDB schema, Gemini extraction, Speech-to-Text, Roblox Open Cloud auth, ElevenLabs smoke test |
| Game pipeline | 10–24 | Cloudinary textures, place gen from JSON, Luau NPC + HttpService, streaming dialogue, audio in Roblox, 3-clue hunt, session logging |
| Polish + demo | 24–36 | Journal + web UI, nostalgic filters, DevPost + 90s video; fallback: one hand-built Roblox scene if Open Cloud lags |

---

## Demo pitch (90 seconds)

Speak a school memory → Roblox world loads from that input → walk to the library → talk to the NPC → they answer with a matched voice → show the generated **Memory Journal**. Six integrations, one emotional beat.

---

## Repository

This repo hosts project documentation and will grow with implementation. Concept and architecture are from the **MemoryQuest** LA Hacks deck.

**Integrations:** ElevenLabs · Google Cloud (Gemini, Speech-to-Text, Cloud Run) · Roblox · Cloudinary · MongoDB · Vultr

## Frontend Deliverables (Member D)

The frontend app now lives in `frontend` and is scaffolded with Cloudinary's required starter kit (`create-cloudinary-react`).

- Run locally:
  - `cd frontend`
  - `npm install`
  - `npm run dev`
- Required env values are listed in `frontend/.env.example`.
- Core pages implemented:
  - Memory input and keyboard mode: `frontend/src/pages/RecordPage.tsx`
  - Generation loading: `frontend/src/pages/LoadingPage.tsx`
  - Join handoff: `frontend/src/pages/JoinPage.tsx`
  - Journal page with Cloudinary `AdvancedImage`: `frontend/src/pages/JournalPage.tsx`
  - Caregiver World ID verification flow: `frontend/src/pages/CaregiverVerifyPage.tsx`
  - Arista-aligned CareNetwork dashboard: `frontend/src/pages/CareNetworkPage.tsx`

### Deployment placeholders

- Vercel URL: `TBD`
- GoDaddy domain: `memoryquest.app` (or fallback)

---

## License

Specify a license when code is added. Until then, all rights reserved by the project authors unless otherwise stated.
