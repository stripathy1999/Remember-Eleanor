// Premade ElevenLabs voices verified against this account's API key (smoke-tested).
// Swap any entry for a custom Voice Design ID later by replacing the value below.
//   Librarian -> Sarah   (Mature, Reassuring, Confident)
//   Teacher   -> George  (Warm, Captivating Storyteller)
//   Friend    -> Jessica (Playful, Bright, Warm)
//   Narrator  -> River   (Relaxed, Neutral, Informative)
const NPC_VOICE_IDS = {
  Librarian: "EXAVITQu4vr4xnSDxMaL",
  Teacher: "JBFqnCBsd6RMkjVDRZzb",
  Friend: "cgSgspJ2msm6clMCkdW9",
  Narrator: "SAz9YHcvj6GT2YYXdXww"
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
