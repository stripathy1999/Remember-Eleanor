# Roblox Member C Runbook

This folder contains the Rojo project and Luau scripts for MemoryQuest.

## Immediate blocker handoff to Member A (first 2 hours)

Share these in team chat as soon as you have them:

1. `ROBLOX_UNIVERSE_ID`
2. `ROBLOX_PLACE_ID`
3. `ROBLOX_API_KEY` (Open Cloud Execute Luau, `universe-luau-execution`, operation: `execute`)

Without these three values, Member A cannot run the world generation flow.

## Local setup

1. Install Roblox Studio and create the `MemoryQuest` baseplate experience.
2. In Studio, enable **Game Settings > Security > Allow HTTP Requests**.
3. Install Rojo CLI and verify:
   - `rojo --version`
4. Install the official Rojo Studio plugin.
5. In this folder run:
   - `rojo serve`
6. In Studio, connect with the Rojo plugin.

## Required file update after backend deploy

Update `src/shared/GameConfig.lua`:

- Replace `http://YOUR_VULTR_IP:3000` with the real Vultr host from Member A.

## Script map

- `default.project.json` - Rojo DataModel mapping
- `src/shared/GameConfig.lua` - backend URLs, NPC and clue constants
- `src/server/GameManager.server.lua` - clue progression + NPC/backend relay
- `src/server/NPCController.server.lua` - ProximityPrompt wiring on NPC anchors
- `src/server/SessionLogger.server.lua` - lightweight client/server event logging
- `src/client/ClientController.client.lua` - dialogue UI control, clue touch triggers, keyboard shortcuts

## Manual Studio UI build (must match names exactly)

Create `StarterGui > DialogueUI` with:

- `DialogueFrame` containing:
  - `NPCName`
  - `NPCText`
  - `PlayerInput`
  - `SendButton`
  - `CloseButton`
- `ClueFrame` containing:
  - `ClueText`
- Optional hint panel:
  - `ShortcutHint` with text: `L=Librarian · T=Teacher · F=Friend · Esc=Close`

## Notes

- `GameConfig.ENDPOINTS.get_clue` currently points to `/memory/clue`. If backend does not expose it yet, clue text falls back gracefully client-side.
- Prioritize Roblox end-to-end completion before ZETIC work.
