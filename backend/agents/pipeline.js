/**
 * Remember Eleanor — Google ADK 4-agent pipeline (Node translation).
 *
 *   Agent 1  MemoryParser     Gemma 4 31B (open-source = HIPAA story)
 *   Agent 2  WorldBuilder     Gemini 2.0 Flash
 *   Agent 3  JournalNarrator  Gemini 2.0 Flash (sync + streaming)
 *   Agent 4  MemoryCurator    Gemini Embedding 2 Preview (768-dim)
 *
 *   + agentMomentSummariser   Gemini 2.0 Flash (one warm sentence for family journal)
 *   + runFullPipeline         orchestrator
 *
 * Eleanor's lesson speech is about *her own* identity and capability — never about
 * teaching anyone else. The previous Roblox / digital-literacy / child-bridging frame
 * is intentionally gone from this codebase.
 */
const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const MODEL_MEMORY_PARSER = process.env.MODEL_MEMORY_PARSER || "gemma-4-31b-it";
const MODEL_WORLD_BUILDER = process.env.MODEL_WORLD_BUILDER || "gemini-2.0-flash";
const MODEL_JOURNAL = process.env.MODEL_JOURNAL || "gemini-2.0-flash";
const MODEL_MOMENT = process.env.MODEL_MOMENT || "gemini-2.0-flash";
const MODEL_EMBEDDING = process.env.MODEL_EMBEDDING || "gemini-embedding-2-preview";

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  if (Array.isArray(response?.candidates)) {
    const parts = response.candidates[0]?.content?.parts || [];
    return parts.map((p) => p?.text || "").join("");
  }
  return "";
}

function stripFences(raw) {
  if (!raw) return "";
  let t = raw.trim();
  if (t.startsWith("```")) {
    t = t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  }
  const firstBrace = t.indexOf("{");
  const lastBrace = t.lastIndexOf("}");
  if (firstBrace > 0 && lastBrace > firstBrace) {
    t = t.slice(firstBrace, lastBrace + 1);
  }
  return t;
}

function parseJsonSafe(raw, fallback) {
  try {
    return JSON.parse(stripFences(raw));
  } catch (err) {
    console.warn("[pipeline] JSON parse failed:", err?.message);
    return fallback;
  }
}

function extractRetryDelayMs(message) {
  const m1 = String(message || "").match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  if (m1) return Math.ceil(parseFloat(m1[1]) * 1000);
  const m2 = String(message || "").match(/Please retry in (\d+(?:\.\d+)?)s/);
  if (m2) return Math.ceil(parseFloat(m2[1]) * 1000);
  return null;
}

async function callWithRetry(fn, label, attempts = 4) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || "");
      const isRateLimit = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
      const isTransient =
        msg.includes("502") ||
        msg.includes("503") ||
        msg.includes("504") ||
        msg.includes("fetch failed") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET") ||
        msg.includes("ETIMEDOUT");

      if ((isRateLimit || isTransient) && i < attempts - 1) {
        const apiDelay = extractRetryDelayMs(msg);
        const wait = apiDelay
          ? apiDelay + 500
          : isRateLimit
          ? 22000
          : (i + 1) * 1500;
        console.warn(
          `[pipeline:${label}] attempt ${i + 1} failed (${isRateLimit ? "429" : "transient"}); retrying in ${wait}ms`
        );
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PIPELINE_INTER_AGENT_DELAY_MS = parseInt(
  process.env.PIPELINE_INTER_AGENT_DELAY_MS || "1500",
  10
);

const PARSER_FALLBACK = {
  locationType: "other",
  decade: "unknown",
  emotionalTone: "nostalgic_warm",
  lightingMood: "soft_evening",
  objects: ["a familiar thing"],
  heroObjects: [{ description: "a personal object that mattered", x: 0, y: 1, z: -8 }],
  people: [{ description: "the patient herself, quietly remembering", role: "self", x: -5, y: 0, z: -10 }],
  cognitive_engagement: {
    puzzle_type: "none",
    puzzle_context: "Quiet recall, no interactive puzzle in this scene.",
    puzzle_answer_index: 0,
    eleanor_lesson_speech:
      "I still recognise the feel of this place. I always trusted what my hands and eyes told me, and I still do. There is more of me here than I sometimes realise."
  }
};

const MEMORY_PARSER_PROMPT = (transcript) => `
You are a memory therapy AI. Parse this Alzheimer's patient's memory into
structured scene data for browser-based reminiscence therapy.

The patient is Eleanor Park, 78, Korean-American, retired Oakland Public Library librarian
diagnosed with early-stage Alzheimer's in 2024. The memory is HER OWN. There is no child
present. There is no digital-literacy lesson. The cognitive engagement is for HER, to give
her a moment of agency and identity reinforcement — never to teach anyone else.

Memory transcript: """${transcript}"""

Output ONLY valid JSON, no preamble, no code fences:
{
  "locationType": "library_interior|home_kitchen|school|garden|street|temple|park|office|other",
  "decade": "1950s|1960s|1970s|1980s|1990s|2000s|2010s|unknown",
  "country": "USA|South Korea|Mexico|India|other",
  "city": "city name if identifiable, else null",
  "emotionalTone": "nostalgic_warm|joyful|melancholy|peaceful|bittersweet|anxious",
  "lightingMood": "golden_afternoon|bright_morning|soft_evening|overcast|nostalgic_golden_hour",
  "objects": ["specific concrete noun", "..."],
  "heroObjects": [
    { "description": "the most personally meaningful object, in vivid visual detail", "x": 0, "y": 1, "z": -8 }
  ],
  "people": [
    { "description": "physical description", "role": "self|family|colleague|friend|stranger", "x": -5, "y": 0, "z": -10 }
  ],
  "rooms": [
    { "name": "Title-Cased Room Name", "description": "1-sentence sensory description" }
  ],
  "cognitive_engagement": {
    "puzzle_type": "catalog_forger|recipe_order|family_photo_id|none",
    "puzzle_context": "One sentence: what scenario from THIS memory engages the patient's own past competence",
    "puzzle_answer_index": 2,
    "eleanor_lesson_speech": "EXACTLY 3 sentences. First person. Past tense. Eleanor speaking about HERSELF after the moment of recognition. About being capable, being right, trusting her instincts. NEVER about teaching another person."
  }
}

Hard rules:
- Eleanor was Korean-American, librarian, Oakland CA. If the transcript fits, prefer those signals.
- heroObjects must contain exactly 1 object.
- rooms: 1-4 entries, title-cased.
- people: 0-3 entries; the patient (role:"self") may be one of them but is not required if the memory is empty of people.
- cognitive_engagement.eleanor_lesson_speech must be EXACTLY 3 sentences. It is Eleanor speaking about herself. It must not be framed as teaching, showing, or instructing another person.
- Never output trailing commas. Never add commentary before or after the JSON.
`;

function isGemmaModel(name) {
  return /^gemma/i.test(name || "");
}

function buildJsonConfig(extra = {}, model = "") {
  const base = {
    temperature: 0.3,
    maxOutputTokens: 2400,
    ...extra
  };
  if (!isGemmaModel(model)) {
    base.responseMimeType = "application/json";
    base.thinkingConfig = { thinkingBudget: 0 };
  }
  return base;
}

function buildTextConfig(extra = {}, model = "") {
  const base = {
    temperature: 0.55,
    maxOutputTokens: 1800,
    ...extra
  };
  if (!isGemmaModel(model)) {
    base.thinkingConfig = { thinkingBudget: 0 };
  }
  return base;
}

async function agentMemoryParser(transcript) {
  const t = (transcript || "").trim();
  if (!t) return { ...PARSER_FALLBACK };

  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model: MODEL_MEMORY_PARSER,
        contents: [{ role: "user", parts: [{ text: MEMORY_PARSER_PROMPT(t) }] }],
        config: buildJsonConfig({ temperature: 0.3 }, MODEL_MEMORY_PARSER)
      }),
    "memoryParser"
  );

  const scene = parseJsonSafe(getText(response), { ...PARSER_FALLBACK });

  if (!scene.cognitive_engagement) {
    scene.cognitive_engagement = { ...PARSER_FALLBACK.cognitive_engagement };
  }
  return scene;
}

const WORLD_BUILDER_PROMPT = (scene) => `
Given this memory scene from a 78-year-old Alzheimer's patient, generate the illustrated
world details for an in-browser reminiscence therapy experience.

Scene:
${JSON.stringify(scene, null, 2)}

Output ONLY valid JSON:
{
  "scene_description": "Warm, sensory illustration brief in 3 sentences. Specific to this scene.",
  "ambient_dialogue": [
    "Short ambient line spoken by someone in the memory (1 sentence, in-character, no anachronisms)",
    "Another ambient line"
  ],
  "emotional_arc": "Opening tone -> middle tone -> closing tone description in 1 sentence."
}

Hard rules:
- Never mention "patient", "AI", "game", "Roblox", "puzzle", "session", or anything anachronistic.
- Ambient dialogue is overheard, not directed at the patient.
- Stay grounded in the era and emotionalTone of the scene.
`;

async function agentWorldBuilder(scene) {
  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model: MODEL_WORLD_BUILDER,
        contents: [{ role: "user", parts: [{ text: WORLD_BUILDER_PROMPT(scene) }] }],
        config: buildJsonConfig({ temperature: 0.6, maxOutputTokens: 1400 }, MODEL_WORLD_BUILDER)
      }),
    "worldBuilder"
  );

  const fallback = {
    scene_description: "Soft afternoon light moves across familiar surfaces. Voices rise and fall the way they used to. Something here remembers you back.",
    ambient_dialogue: ["Did you find the one you were looking for?", "It's quiet today, isn't it."],
    emotional_arc: "gentle warmth -> a sharper moment of recognition -> settled peace"
  };

  return parseJsonSafe(getText(response), fallback);
}

const JOURNAL_PROMPT = (scene, language) => {
  const langInstr =
    language && language !== "English"
      ? `Write the journal entry in ${language}. Use cultural adaptation, not literal translation. Keep Eleanor's voice intact.`
      : "Write in English.";
  return `
Write Eleanor Park's personal journal entry about this memory.

Scene:
${JSON.stringify(scene, null, 2)}

Voice: First person, past tense. Eleanor is 78, Korean-American, former Oakland Public
Library librarian, warm and specific. Sensory details. Quiet authority.

Hard rules:
- EXACTLY 4 sentences. No more, no fewer. Count them before you respond.
- DO NOT begin with a date, dateline, or location header (e.g. "October 17th, 1987." or "Oakland, 1985.") — the first sentence must immediately enter the scene.
- No preamble, no closing salutation.
- Never mention "Roblox", "AI", "app", "session", "puzzle", or anything anachronistic.
- Reference at least one specific object or person from the scene.
- ${langInstr}

Return only the journal text.`;
};

async function agentJournalNarrator(scene, language = "English") {
  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model: MODEL_JOURNAL,
        contents: [{ role: "user", parts: [{ text: JOURNAL_PROMPT(scene, language) }] }],
        config: buildTextConfig({ temperature: 0.55, maxOutputTokens: 1200 }, MODEL_JOURNAL)
      }),
    "journalNarrator"
  );
  const text = (getText(response) || "").trim();
  return text || "I walked back into a place I have known by heart. The light was the same, and so was the quiet. Something here was waiting for me. I have not forgotten everything.";
}

async function* agentJournalNarratorStream(scene, language = "English") {
  const stream = await callWithRetry(
    () =>
      ai.models.generateContentStream({
        model: MODEL_JOURNAL,
        contents: [{ role: "user", parts: [{ text: JOURNAL_PROMPT(scene, language) }] }],
        config: buildTextConfig({ temperature: 0.55, maxOutputTokens: 1200 }, MODEL_JOURNAL)
      }),
    "journalNarratorStream"
  );

  for await (const chunk of stream) {
    const text = getText(chunk);
    if (text) yield text;
  }
}

async function agentMemoryCurator(text) {
  if (!text) return [];
  try {
    const response = await callWithRetry(
      () =>
        ai.models.embedContent({
          model: MODEL_EMBEDDING,
          contents: text,
          config: { outputDimensionality: 768, taskType: "RETRIEVAL_DOCUMENT" }
        }),
      "memoryCurator",
      3
    );
    if (response?.embeddings?.[0]?.values) return response.embeddings[0].values;
    if (response?.embedding?.values) return response.embedding.values;
    if (Array.isArray(response?.embeddings) && response.embeddings[0]?.values) {
      return response.embeddings[0].values;
    }
    return [];
  } catch (err) {
    console.error("[memoryCurator] embed failed:", err?.message || err);
    return [];
  }
}

async function agentMomentSummariser(memoryData = {}, emotionEvents = []) {
  const smiles = emotionEvents.filter(
    (e) => e?.emotion === "joyful" || e?.emotion === "smiling"
  );
  const smileDetails = smiles
    .map((e) => e?.detail)
    .filter(Boolean)
    .slice(0, 4)
    .join(" | ");

  const transcript = memoryData.transcript || memoryData.rawTranscript || "";
  const locationType = memoryData.locationType || memoryData.scene?.locationType || "a memory";
  const decade = memoryData.decade || memoryData.scene?.decade || "";

  const prompt = `
Eleanor Park (78, early-stage Alzheimer's) just finished a reminiscence therapy session in
her browser.

Memory: ${transcript || `${locationType}, ${decade}`}
Smile count: ${smiles.length}
Specific smile observations: ${smileDetails || "(none recorded)"}

Write ONE sentence for the family journal that her daughter Hannah will share with the
rest of the family.

Hard rules:
- Warm, specific, past tense. Max 30 words.
- If a smile observation is available, mention what made her smile.
- Never use the words "patient", "AI", "session", "app", "Alzheimer's".
- Never preamble with "Today" or "This evening". Start with "Mom" or "Eleanor".
- Return only the sentence — no quotes, no brackets, no list markers.
`;

  try {
    const response = await callWithRetry(
      () =>
        ai.models.generateContent({
          model: MODEL_MOMENT,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: buildTextConfig({ temperature: 0.55, maxOutputTokens: 600 }, MODEL_MOMENT)
        }),
      "momentSummariser"
    );
    return (getText(response) || "Mom found something she had been looking for, and you could see it on her face.").trim().replace(/^["']|["']$/g, "");
  } catch (err) {
    console.error("[momentSummariser] failed:", err?.message);
    return "Mom found something she had been looking for, and you could see it on her face.";
  }
}

async function runFullPipeline(transcript, language = "English") {
  console.log(`[pipeline] start: "${(transcript || "").slice(0, 60)}..."`);

  const scene = await agentMemoryParser(transcript);
  console.log(`[pipeline] agent 1 scene parsed: ${scene.locationType} / ${scene.decade}`);
  await sleep(PIPELINE_INTER_AGENT_DELAY_MS);

  const world = await agentWorldBuilder(scene);
  scene.world = world;
  console.log(`[pipeline] agent 2 world built`);
  await sleep(PIPELINE_INTER_AGENT_DELAY_MS);

  const journal = await agentJournalNarrator(scene, language);
  console.log(`[pipeline] agent 3 journal written (${journal.length} chars)`);
  await sleep(PIPELINE_INTER_AGENT_DELAY_MS);

  const embedding = await agentMemoryCurator(transcript);
  console.log(`[pipeline] agent 4 embedding: ${embedding.length} dims`);

  return { scene, journal, embedding };
}

module.exports = {
  agentMemoryParser,
  agentWorldBuilder,
  agentJournalNarrator,
  agentJournalNarratorStream,
  agentMemoryCurator,
  agentMomentSummariser,
  runFullPipeline,
  MODELS: {
    MEMORY_PARSER: MODEL_MEMORY_PARSER,
    WORLD_BUILDER: MODEL_WORLD_BUILDER,
    JOURNAL: MODEL_JOURNAL,
    MOMENT: MODEL_MOMENT,
    EMBEDDING: MODEL_EMBEDDING
  },
  _internal: { stripFences, parseJsonSafe, getText }
};
