# Roblox Member C Runbook

This folder contains the Rojo project and Luau scripts for MemoryQuest.

## What's in this folder

```
roblox/
├── default.project.json                 # Rojo DataModel mapping
├── src/
│   ├── shared/GameConfig.lua            # Backend URL + NPC and clue constants
│   ├── server/
│   │   ├── GameManager.server.lua       # Clue progression + NPC/backend relay
│   │   ├── NPCController.server.lua     # ProximityPrompt wiring on NPC anchors
│   │   └── SessionLogger.server.lua     # Client/server event logging
│   └── client/
│       └── ClientController.client.lua  # Dialogue UI, clue triggers, shortcuts
```

## Quickstart — what you need to actually run this

You need **all four** of these or the game cannot run end-to-end:

### 1. Roblox Studio + a published place

- Install Roblox Studio: <https://create.roblox.com> > **Start Creating** > download.
- Sign in, create a new **Baseplate** experience named `MemoryQuest`.
- File > **Save to Roblox As** > save it (this gives it a published Place ID).
- **Home > Game Settings > Security > Allow HTTP Requests = ON.**
  Without this, every backend call from Roblox returns a permission error.

### 2. Universe ID, Place ID, Open Cloud API key (share with Member A)

In <https://create.roblox.com>:

- **My Creations > MemoryQuest > Edit** — copy `UNIVERSE_ID` and `PLACE_ID` from the URL:
  `…/creations/experiences/UNIVERSE_ID/places/PLACE_ID/…`
- **Open Cloud > API Keys > Create API Key**:
  - Name: `MemoryQuestExecuteLuau`
  - Access Permissions: `universe-luau-execution`
  - Experience: `MemoryQuest`
  - Operation: `execute`
  - IP Allowlist: `0.0.0.0/0` for hackathon (tighten later)
  - Copy the key once — it is shown only one time.

Paste all three to Member A so they can fill `.env`:

```
ROBLOX_UNIVERSE_ID=...
ROBLOX_PLACE_ID=...
ROBLOX_API_KEY=...
```

### 3. Rojo CLI + Studio plugin

- Download CLI: <https://github.com/rojo-rbx/rojo/releases> (pick the binary for your OS).
  - Windows: drop `rojo.exe` somewhere on `PATH`, verify with `rojo --version`.
- In Studio: **Plugins > Plugin Manager > search "Rojo" > install** (LPGhatguy, official).

Run from this folder:

```
cd roblox
rojo serve
```

In Studio, open the Rojo plugin, click **Connect**, accept. Editing any `.lua`
file under `src/` will sync into Studio within ~1 second.

### 4. Backend reachable from Roblox

- Member A must have the backend running and reachable from the public internet
  (Roblox servers can't hit `localhost`).
- Update `src/shared/GameConfig.lua`:

  ```lua
  Config.BACKEND_URL = "http://YOUR_VULTR_IP:3000"
  ```

- Ngrok works for testing if Vultr isn't ready: `ngrok http 3000` and use the
  https URL.

### 5. Build the DialogueUI in Studio (manual, names must match exactly)

The client script aborts with a console warning if any of these are missing.

- `StarterGui > DialogueUI` (ScreenGui)
  - `DialogueFrame` (Frame, Visible=false)
    - `NPCName` (TextLabel)
    - `NPCText` (TextLabel)
    - `PlayerInput` (TextBox, ClearTextOnFocus=false)
    - `SendButton` (TextButton)
    - `CloseButton` (TextButton)
  - `ClueFrame` (Frame, Visible=false)
    - `ClueText` (TextLabel)
  - Optional: `ShortcutHint` panel with text
    `L=Librarian · T=Teacher · F=Friend · Esc=Close`

Sizes/positions are cosmetic — only the names matter to the script.

## End-to-end smoke test

1. `npm start` in `backend/` (Member A) — `GET /health` returns `{ ok: true }`.
2. `rojo serve` in `roblox/` and connect plugin.
3. `BACKEND_URL` in `GameConfig.lua` points at the public host.
4. In Studio: **Test > Play**.
5. After ~4s the opening clue should appear.
6. Press `L`, `T`, or `F` (keyboard shortcut) — dialogue frame should open and
   the NPC should reply within ~2s. Backend log should show a `POST /npc/chat`.
7. Once Member A's Execute Luau call has spawned `LibrarianSpot`, `NoticeBoard`,
   etc. in the workspace, walking onto a clue part should advance the hunt.

## Bugs fixed during the audit

| # | Where | Bug | Fix |
| - | ----- | --- | --- |
| 1 | `backend/routes/memory.js` | `POST /memory/clue` did not exist; client got a 404 on every clue advance. | Added a stub route returning either Gemini-stored clue text or a sensible fallback. |
| 2 | `ClientController.client.lua` | Top-level `task.wait(4)` blocked all `Connect()` setup, so for the first 4s after spawn no input or touch fired. | Moved opening clue into `task.delay`. |
| 3 | `ClientController.client.lua` | `WaitForChild` calls had no timeout — a missing UI element silently hung the script. | Wrapped in `waitWithWarning` with a 10s timeout. |
| 4 | `ClientController.client.lua` | Clue dedupe disconnected the touch handler on first hit; if the server rejected an out-of-order touch, the player could never re-trigger. | Replaced with a 1.5s per-clue throttle; server remains source of truth. |
| 5 | `ClientController.client.lua` + `NPCController.server.lua` | NPC anchors and clue parts are spawned by Member A's Execute Luau call AFTER scripts run; one-shot lookup returned `nil`. | Added `Workspace.DescendantAdded` so wiring happens whenever the parts appear. |
| 6 | `ClientController.client.lua` | `Sound.SoundId = <Cloudinary HTTPS URL>` errors at runtime; it only accepts `rbxassetid://`. | Wrapped in `pcall` + warn so playback failure no longer crashes dialogue. **Voice playback in Studio still requires Member A to upload audio to Roblox or use the new `AudioPlayer` API — this is unblocked from the script side.** |
| 7 | `GameManager.server.lua` + `SessionLogger.server.lua` | Silent `pcall` swallowed every HTTP error. | Now warns with the failing URL so Studio Output points at the real cause. |

## Known limitations to flag to the team

- **NPC voice in Roblox**: Cloudinary MP3 URLs cannot play through `Sound`.
  Either Member A uploads each generated clip to Roblox (returns
  `rbxassetid://...`), or we switch to `AudioPlayer` (newer API, requires
  experience permissions). Until then dialogue text works, audio is silent.
- **HTTP from Studio Play**: works only after Game Settings > **Allow HTTP
  Requests** is on.
- **`localhost` won't work** — the backend must be reachable on a public host.

## Git commit checkpoints (Member C)

| Hour | Message | Files |
| ---- | ------- | ----- |
| 1 | `feat: Rojo project scaffold + default.project.json` | `default.project.json`, empty `src/` |
| 4 | `feat: GameConfig + Lua scripts skeleton` | `src/shared/GameConfig.lua`, `src/server/*.lua`, `src/client/*.lua` |
| 8 | `feat: Lua scripts complete + bug fixes from audit` | `src/**` |
| 12 | `feat: DialogueUI built, BACKEND_URL set, smoke tested` | `src/shared/GameConfig.lua` |
| 24 | `feat: end-to-end confirmed (Execute Luau builds world, NPCs speak, clues fire)` | `roblox/README.md` |
| 28 | `feat: 90s demo video link added` | `roblox/README.md` |
