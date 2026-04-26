// MemoryDefender ElevenLabs voice mappings
// Eleanor 78   → Sarah   (Mature, Reassuring, Confident)
// Young Eleanor → Matilda (Knowledgeable, Professional)
// Mia 12       → Jessica (Playful, Bright, Warm)
// Narrator     → Lily    (Velvety Actress, British)
//
// Legacy Librarian/Teacher/Friend keys kept for backward compatibility
// with existing NPC chat routes.

const NPC_VOICE_IDS = {
  Eleanor78: "EXAVITQu4vr4xnSDxMaL",
  YoungEleanor35: "XrExE9yKIg1WjnnlVkGX",
  Mia12: "cgSgspJ2msm6clMCkdW9",
  Narrator: "pFZP5JQG7iQjIQuC4Bku",
  Librarian: "XrExE9yKIg1WjnnlVkGX",
  Teacher: "JBFqnCBsd6RMkjVDRZzb",
  Friend: "cgSgspJ2msm6clMCkdW9"
};

const NPC_PERSONALITIES = {
  YoungEleanor35:
    "confident, warm, sharp-eyed, Korean-American librarian in her mid-30s, loved children, knew every book by heart",
  Eleanor78:
    "warm, slightly halting, deliberate pauses, 78-year-old retired librarian with early Alzheimer's, speaks with authority and love",
  Mia12:
    "curious, slightly breathless, bright 12-year-old who genuinely wants to understand, asks questions naturally",
  Narrator:
    "calm, measured, unhurried, reads journal entries as if they are precious documents",
  Librarian:
    "confident, warm, sharp-eyed, loved children, knew every book by heart",
  Teacher:
    "enthusiastic, encouraging, memorable stories, slightly formal but deeply kind",
  Friend:
    "curious, energetic, always asking questions, loyal"
};

module.exports = { NPC_VOICE_IDS, NPC_PERSONALITIES };
