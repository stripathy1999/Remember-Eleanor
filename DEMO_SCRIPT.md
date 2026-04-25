# MemoryQuest Demo Script (90 Seconds)

## 0:00-0:10 Hook

"My grandmother had Alzheimer's. In her last years she could only speak in fragments about her past. We built MemoryQuest so those fragments become worlds you can walk through."

## 0:10-0:25 Input

- Open `memoryquest.app`.
- Click the mic button.
- Speak:

"My school in 1993 had a library on the second floor. Mrs. Sharma was the librarian. Tall wooden shelves. It smelled like old books. There was a window she always sat near."

- Show transcript appearing in real time.

## 0:25-0:45 Generation

- Click **Build My Memory World**.
- Show loading page rotating messages.

Narration:

"Gemini just read that transcript and generated Roblox Lua code. The Execute Luau API is running it right now, no Studio open, no manual world building."

## 0:45-1:05 Game

- Join link appears; click it.
- Roblox opens to the school library world.
- Walk to Mrs. Sharma NPC and trigger interaction.

Narration:

"We're inside the library, and the layout follows the memory description. Now we can interact with Mrs. Sharma. Her response uses an ElevenLabs voice tuned for a soft, elderly, kind profile from the memory context."

## 1:05-1:20 Journal + Close

- Navigate to `/journal`.
- Show generated narrative + Cloudinary image treatment.

Narration:

"After the memory hunt, Gemini writes a first-person journal entry. Cloudinary generates the nostalgic cover treatment. MongoDB stores the session timeline, and Fetch.ai agents orchestrate this full pipeline."

"Fourteen sponsor tracks. One emotional product. Zero human steps after the mic button."

## Rehearsal Checklist

- Rehearse end-to-end at least 3 times with full team timing.
- Keep each segment under target timestamps.
- Verify backup path: direct `/join` and `/journal` URLs in case game launch is slow.
- Keep one fallback transcript pre-copied if microphone input fails.
