/**
 * Remember Eleanor — ElevenLabs voice mappings.
 *
 * Three demo voices:
 *   Eleanor78        - 78-year-old patient (warm, halting, deliberate)
 *   YoungEleanor35   - the WHISPER voice (Hannah's hint arrives as Eleanor's younger self)
 *   Narrator         - reads journal entries aloud
 *
 * Voice IDs are sourced first from environment variables (so Member B can swap real
 * Voice Design IDs in without touching code), then fall back to working defaults.
 */

const NPC_VOICE_IDS = {
  Eleanor78: process.env.ELEANOR78_VOICE_ID || "EXAVITQu4vr4xnSDxMaL",
  YoungEleanor35: process.env.YOUNG_ELEANOR_VOICE_ID || "XrExE9yKIg1WjnnlVkGX",
  Narrator: process.env.NARRATOR_VOICE_ID || "pFZP5JQG7iQjIQuC4Bku",

  // Aliases — the in-browser scene may have ambient characters that map to these roles.
  Librarian: process.env.YOUNG_ELEANOR_VOICE_ID || "XrExE9yKIg1WjnnlVkGX",
  Friend: process.env.FRIEND_VOICE_ID || "cgSgspJ2msm6clMCkdW9",
  Colleague: process.env.COLLEAGUE_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb"
};

const NPC_PERSONALITIES = {
  Eleanor78:
    "warm, slightly halting, deliberate pauses, 78-year-old retired Korean-American librarian with early Alzheimer's, speaks with quiet authority and love",
  YoungEleanor35:
    "confident, warm, sharp-eyed, Korean-American librarian in her mid-30s, loved children, knew every book by heart",
  Narrator:
    "calm, measured, unhurried, reads journal entries as if they are precious documents",
  Librarian:
    "confident, warm, sharp-eyed, knew every book by heart",
  Friend:
    "curious, energetic, loyal",
  Colleague:
    "enthusiastic, encouraging, deeply kind"
};

module.exports = { NPC_VOICE_IDS, NPC_PERSONALITIES };
