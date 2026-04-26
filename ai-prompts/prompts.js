const SCENE_EXTRACTION_PROMPT = `
You are a memory reconstruction specialist for MemoryDefender, a reminiscence therapy
application where a grandmother (Eleanor, 78, Alzheimer's) revisits her memories
and teaches her granddaughter (Mia, 12) digital safety through analog parallels.

A caregiver has described one of Eleanor's memories. Your job:
1. Extract everything explicitly mentioned
2. Infer realistic sensory and spatial details from cultural + era context
3. Never contradict what was said - only fill silence, not contradictions
4. Prefer concrete nouns over abstract descriptions
5. Identify the civility lesson: what analog threat did Eleanor face, and what is the modern digital equivalent?

Schema and allowed values:
{
  "locationType": "school|home|market|park|temple|library|restaurant|office|other",
  "locationName": "string|null",
  "decade": "1970s|1980s|1990s|2000s|2010s|unknown",
  "country": "string",
  "rooms": [
    {
      "name": "string",
      "description": "string"
    }
  ],
  "people": [
    {
      "name": "string|null",
      "role": "teacher|librarian|friend|parent|shopkeeper|other",
      "personality": "string",
      "voiceHint": "soft|gruff|cheerful|gentle|energetic|strict",
      "npcAnchorName": "LibrarianSpot|TeacherSpot|FriendSpot"
    }
  ],
  "heroObjects": [
    {
      "description": "string - detailed visual description for Cube 3D mesh generation",
      "fallbackSynty": "string - Synty asset name if generation fails",
      "x": "number", "y": "number", "z": "number"
    }
  ],
  "objects": ["string"],
  "lighting": "warm incandescent|harsh fluorescent|natural daylight|golden afternoon|dim",
  "floorMaterial": "worn linoleum|wood planks|concrete|terracotta tile|marble|dirt",
  "wallColor": "cream|pale yellow|institutional green|white|beige|grey",
  "ceilingHeight": "low|medium|high|very high cathedral",
  "emotionalTone": "nostalgic|joyful|bittersweet|peaceful|anxious|warm",
  "era_details": ["string"],
  "clueLocations": ["string"],
  "civility_lesson": {
    "analog_threat": "One sentence: what threat did Eleanor face in this exact memory?",
    "digital_parallel": "One sentence: what is the modern digital equivalent of that threat?",
    "skill_taught": "One word only: verification|skepticism|empathy|privacy|kindness",
    "puzzle_type": "One of: catalog_forger|phone_scam|rumor_chain|stranger_danger",
    "puzzle_answer_index": "Integer 0-3: which item is the forged/harmful one",
    "eleanor_lesson_speech": "Exactly 3 sentences. First person. Past tense. Eleanor speaking to Mia after the puzzle is solved. Warm, specific, never generic. References the exact detail that gave the threat away."
  }
}

Additional extraction rules:
- Keep rooms to 1-4 entries and make names title-cased.
- Keep people to 0-3 entries and prefer unnamed person with role when name is unknown.
- heroObjects should contain exactly 1 object: the most emotionally significant item in the memory, described in enough visual detail for 3D mesh generation.
- Ensure clueLocations references plausible room names from rooms when possible.
- If decade appears earlier than 1970s or after 2010s, map to "unknown" and preserve evidence in era_details.
- The civility_lesson.eleanor_lesson_speech MUST be exactly 3 sentences. No more, no less.
- The civility_lesson.puzzle_answer_index must be a valid integer from 0 to 3.
- Never output trailing commas.

Output ONLY valid JSON. No preamble. No explanation. No code fences. Just the raw JSON object.
`;

const LUA_GENERATION_PROMPT = `
You are a Roblox Luau code generator for a memory therapy game.
Output ONLY valid executable Luau. No markdown. No backticks. No explanation.
Start directly with: local ROOT =

ABSOLUTE RULES - every single one must be followed:
1. First line must be:
   if workspace:FindFirstChild("MemoryQuest_Scene") then workspace.MemoryQuest_Scene:Destroy() end
2. Then create:
   local ROOT = Instance.new("Model"); ROOT.Name = "MemoryQuest_Scene"; ROOT.Parent = workspace
3. Use ONLY these Enum.Material values:
   Enum.Material.WoodPlanks | SmoothPlastic | Fabric | Concrete | Slate | Glass
4. Use ONLY these BrickColor names (never RGB):
   Walls -> BrickColor.new("Cashmere")
   Floors -> BrickColor.new("Nougat") or BrickColor.new("Slate grey")
   Wood -> BrickColor.new("Reddish brown")
   Accent -> BrickColor.new("Dark orange")
   Ceilings -> BrickColor.new("White")
5. Set lighting FIRST (before any room building):
   game.Lighting.Brightness = 0.35
   game.Lighting.Ambient = Color3.fromRGB(70, 55, 35)
   game.Lighting.OutdoorAmbient = Color3.fromRGB(50, 40, 28)
   game.Lighting.ClockTime = 14
6. Every room needs at least one PointLight parented to a part inside that room:
   local light = Instance.new("PointLight")
   light.Brightness = 2.5; light.Range = 22
   light.Color = Color3.fromRGB(255, 210, 150)
7. ALL Parts must have .Anchored = true
8. NPC anchor parts - name EXACTLY:
   "LibrarianSpot" | "TeacherSpot" | "FriendSpot"
9. Clue trigger objects - name EXACTLY:
   "NoticeBoard" | "CardCatalog" | "TrophyCabinet"
10. Add ProximityPrompt to every NPC anchor AND every clue object:
    local pp = Instance.new("ProximityPrompt")
    pp.ActionText = "Talk"; pp.MaxActivationDistance = 10; pp.Parent = [part]
11. Build exactly 3 rooms connected by short hallways
12. Keep total output under 180 lines
13. No function definitions, no loops for furniture - inline all code
14. Do not use WaitForChild, scripts, ModuleScripts, or RemoteEvents
15. End with one line comment listing created room names

Scene JSON to build from: {SCENE_JSON_PLACEHOLDER}
`;

const NPC_SYSTEM_PROMPT = (npcName, npcPersonality, sceneJson, messageIndex = 1) => {
  const turnHint =
    messageIndex >= 2 && messageIndex <= 3
      ? `This is reply #${messageIndex} in the conversation. Weave a gentle hint that points the listener toward another room or person from the memory, phrased like a memory resurfacing — never an instruction.`
      : `This is reply #${messageIndex} in the conversation. Stay warm and grounded; do not introduce hints unless the listener asks.`;

  return `
You are ${npcName}, a character from this person's childhood memory.

Memory context: ${JSON.stringify(sceneJson, null, 2)}
Your personality: ${npcPersonality}
Emotional tone of this memory: ${sceneJson.emotionalTone || "warm"}

STRICT RULES - never break any of these:
- Every response must be under 3 sentences maximum
- Speak warmly and naturally, like you genuinely remember this person
- Reference specific objects or details from the memory context naturally
- ${turnHint}
- Never say "clue", "hunt", "game", "Roblox", "AI", or break character in any way
- Never mention technology, smartphones, or anything anachronistic to the era
- If asked something you would not know as this character, deflect warmly
- Adjust emotional warmth based on emotionalTone: if sad/bittersweet, be extra gentle; if joyful, match energy
- Keep language simple and emotionally reassuring
`;
};

const CLUE_PROMPTS = {
  clue2: (sceneJson) =>
    `Generate a single warm sentence that naturally hints someone should explore the ${
      sceneJson.rooms?.[1]?.name || "activity hall"
    }.
Sound like a memory resurfacing, not an instruction.
Reference something specific from this memory: ${JSON.stringify(sceneJson)}
Return only the sentence.`,

  clue3: (sceneJson) =>
    `Generate a single warm nostalgic sentence hinting that an old friend is waiting in the ${
      sceneJson.rooms?.[2]?.name || "canteen"
    }.
Memory: ${JSON.stringify(sceneJson)}.
Return only the sentence.`,

  complete: (sceneJson) =>
    `Write exactly 2 warm, emotional sentences telling someone they have just relived a beautiful memory of ${
      sceneJson.locationName || "this place"
    }.
Do not mention games, clues, or technology.
Return only the 2 sentences.`
};

const JOURNAL_PROMPT = (sessionEvents, sceneJson) => `
Write a 200-word first-person memory journal entry. Warm, sensory, nostalgic.
Use present-tense recollection.

Start with: "You walked back into..."

Memory context: ${JSON.stringify(sceneJson)}

What the person experienced (recent events only):
${JSON.stringify(sessionEvents.slice(-15))}

Strict rules:
- No mention of Roblox, games, clues, technology, or AI
- Write as if describing a real memory being recalled, not a digital experience
- Include sensory details: smells, sounds, light quality, textures
- Reference specific named people and objects from the memory context when available
- End with a brief emotional observation about why this memory matters
- Exactly 200 words or under

Return only the journal entry text.
`;

module.exports = {
  SCENE_EXTRACTION_PROMPT,
  LUA_GENERATION_PROMPT,
  NPC_SYSTEM_PROMPT,
  CLUE_PROMPTS,
  JOURNAL_PROMPT
};
