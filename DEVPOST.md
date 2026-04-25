# MemoryQuest DevPost Draft

## Tagline

Describe someone you miss. We rebuild their world in Roblox, and they speak to you in a voice that sounds like theirs.

## Inspiration

MemoryQuest starts from a personal problem: families watching memories fragment in real time, especially with Alzheimer's and age-related recall decline. Most tools preserve artifacts (photos, notes, recordings), but not the feeling of being inside a remembered place.

We built MemoryQuest to turn memory fragments into explorable worlds. A short spoken memory becomes a playable Roblox experience, where the user can walk familiar spaces, interact with meaningful characters, and keep a generated journal for caregivers and family.

## What It Does

1. **Voice or text capture (ElevenLabs + keyboard mode):** The user speaks or types a memory. Live speech-to-text appears while they talk, and keyboard cadence tracks emotional typing patterns for contextual metadata.
2. **Scene extraction (Google Gemini):** The backend converts that memory into a structured scene with location, era, objects, and people.
3. **World generation (Roblox Execute Luau pipeline):** The scene data is transformed into Lua and executed to construct a Roblox environment with zero manual Studio edits.
4. **Media context (Cloudinary React Starter Kit):** Users can upload optional memory photos via the Cloudinary upload widget, and journal pages render nostalgic visuals with Cloudinary transformations.
5. **Voice interaction (ElevenLabs):** NPC voice output is generated from memory context so interactions feel emotionally grounded.
6. **Memory Journal (Gemini + MongoDB + Cloudinary):** After exploration, a narrative journal is generated and stored, with cover imagery transformed via Cloudinary.
7. **Caregiver trust layer (World ID):** Caregiver access flow is verified to reduce bot/scraper access to sensitive memory records.
8. **CareNetwork dashboard (Arista challenge fit):** Care teams assign prompts, review memory sessions, and track emotional trends over time.

## How We Built It

- **Frontend:** Cloudinary React AI Starter Kit scaffold (`create-cloudinary-react`) with React + Vite + TypeScript, keyboard controls, and multi-page flow.
- **Backend:** Express services on Vultr coordinating transcription, memory extraction, world generation jobs, and caregiver APIs.
- **AI orchestration:** Gemini extraction/generation pipeline, plus Fetch.ai uAgents for step orchestration and task routing.
- **Data:** MongoDB collections for users, memories, sessions, caregiver prompts, and generated journals.
- **Game runtime:** Roblox world generation + Luau gameplay hooks for scavenger objectives and NPC interactions.

## Sponsor Mapping

| Sponsor | Feature Used in MemoryQuest |
| --- | --- |
| Cloudinary | React AI Starter Kit scaffold, UploadWidget uploads, AdvancedImage journal cover transforms |
| ElevenLabs | Live speech-to-text ingestion and memory-voice output pipeline |
| World | Caregiver identity verification flow for sensitive memory access |
| Arista | CareNetwork dashboard for routing prompts and outcomes between caregivers/patients |
| GoDaddy Registry | Team domain registration for hackathon deployment |
| Google Cloud / Gemini | Memory extraction, scene generation, NPC/journal text generation |
| Roblox | Runtime world generation and explorable game experience |
| MongoDB | Memory/session/journal persistence across users and caregivers |
| Vultr | Hosted backend APIs and integration gateway |
| Fetch.ai | Multi-step agent orchestration across backend tasks |
| Sponsor 11 (TBD) | Exact integration detail to be finalized before submission |
| Sponsor 12 (TBD) | Exact integration detail to be finalized before submission |
| Sponsor 13 (TBD) | Exact integration detail to be finalized before submission |
| Sponsor 14 (TBD) | Exact integration detail to be finalized before submission |

## Challenges We Ran Into

- Execute Luau job polling and recovery when generation steps timed out.
- Keeping Gemini Lua output constrained to safe, deterministic scene templates.
- Matching ElevenLabs audio output formats to Roblox playback constraints.
- Preserving emotional tone while staying robust to short or noisy memory input.

## Accomplishments

- End-to-end memory-to-world pipeline running from one input flow.
- Cloudinary starter integration completed as project scaffold (not bolted on later).
- Caregiver access and care dashboard path implemented for trust + continuity.
- Demo flow designed for a reliable 90-second story arc.

## What We Learned

- Emotion-first UX requires fast feedback loops (live transcript, clear loading states, confident CTA flow).
- Sponsor integrations are strongest when they map to a user need, not just a feature checklist.
- Typed frontends and explicit endpoint contracts matter in short hackathon cycles.

## What's Next

- Add longitudinal caregiver analytics and trend visualizations.
- Improve world generation fidelity with user-provided references and era presets.
- Support family-shared journals with consent controls.
- Expand multilingual memory capture and voice playback.
