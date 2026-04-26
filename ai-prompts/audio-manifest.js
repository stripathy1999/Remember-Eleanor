// Audio manifest for MemoryDefender
// All audio clips served via Cloudinary CDN for Roblox AudioService
// Regenerate with: node backend/generate-audio.js
//
// If ElevenLabs is blocked on local network, run from Vultr:
//   ssh root@104.238.140.128 "cd /var/app/backend && node generate-audio.js"

module.exports = {
  ELEANOR_OPENING: "",
  ELEANOR_PUZZLE_HINT: "",
  ELEANOR_LESSON_SPEECH: "",
  ELEANOR_TWO_PLAYERS: "",
  NARRATOR_JOURNAL_INTRO: "",
  NARRATOR_JOURNAL_BODY: "",
  AMBIENT_LIBRARY: "https://incompetech.filmmusic.io/song/3463-comfortable-mystery-4",

  CLIP_TEXTS: {
    ELEANOR_OPENING: "Oh — I remember this day. Saturday mornings were the best days. Come sit with me.",
    ELEANOR_PUZZLE_HINT: "Look carefully at the dates, dear. Something doesn't add up.",
    ELEANOR_LESSON_SPEECH: "He changed one date — just one — to make it look like the library stole from him. Online they do the same thing. Before you trust a source, check when it was created versus when someone claims to have seen it.",
    ELEANOR_TWO_PLAYERS: "Mia... did you bring someone with you? Come sit, both of you. I want to show you something.",
    NARRATOR_JOURNAL_INTRO: "Memory: Oakland Public Library. October 1985.",
    NARRATOR_JOURNAL_BODY: "You walked back into the library on a Saturday morning, the kind where autumn light poured through the tall windows like warm honey. The brass desk lamp was still there, its green glass shade casting a pool of amber across the counter. You could smell the old paper — that particular mix of dust and binding glue that meant you were home. The children's corner had the same worn leather chair, its cushion shaped by forty-one years of readers. You ran your hand along the card catalog drawers, each one labeled in your own handwriting from decades ago. A sound came from the reading nook — a voice you almost recognized, reading aloud to invisible children. You sat down. The floor creaked in the exact same place it always did. Outside, Oakland moved on, but in here, time had been gentle. The books still stood shoulder to shoulder like old friends waiting for you to come back. And you did come back. You always do. Some memories are not places you visit. They are places that hold you, even when you forget to hold them."
  }
};
