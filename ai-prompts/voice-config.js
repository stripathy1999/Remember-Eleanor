// Replace placeholders with real Voice IDs from ElevenLabs Voice Design.
const NPC_VOICE_IDS = {
  Librarian: "PASTE_ELEVENLABS_VOICE_ID_HERE",
  Teacher: "PASTE_ELEVENLABS_VOICE_ID_HERE",
  Friend: "PASTE_ELEVENLABS_VOICE_ID_HERE",
  Narrator: "PASTE_ELEVENLABS_VOICE_ID_HERE"
};

const NPC_PERSONALITIES = {
  Librarian:
    "warm, gentle, loved books, always had reading glasses, knew every student's name",
  Teacher:
    "enthusiastic, encouraging, memorable stories, slightly formal but deeply kind",
  Friend: "funny, loyal, energetic, always laughing, remembered everything about everyone",
  Narrator: "calm, reflective, tender, reassuring, and emotionally grounded"
};

module.exports = { NPC_VOICE_IDS, NPC_PERSONALITIES };
