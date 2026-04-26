/**
 * Remember Eleanor — Gemini 2.0 Flash Vision endpoint.
 *
 * Eleanor holds an old photograph up to her camera. The browser captures a frame and
 * POSTs it here. Gemini Vision extracts a structured scene + a first-person transcript
 * "as if Eleanor were describing it." That feeds the Gemma 4 MemoryParser agent.
 */
const router = require("express").Router();
const { GoogleGenAI } = require("@google/genai");
const { _internal: { stripFences } } = require("../agents/pipeline");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

const VISION_MODEL = process.env.MODEL_VISION || "gemini-2.0-flash";

const VISION_PROMPT = `
You are analyzing an old photograph that an Alzheimer's patient is holding up to her
laptop camera as part of a reminiscence therapy session.

The patient is Eleanor Park, 78, Korean-American, retired Oakland Public Library librarian.
Be warm, specific, and extract every meaningful detail you can see. There is no puzzle and
no lesson — the patient simply sees the scene, hears her own younger voice softly recall it,
and watches the journal write itself.

Output ONLY valid JSON, no preamble, no code fences:
{
  "locationType": "library_interior|home_kitchen|school|garden|street|temple|park|office|other",
  "decade": "1950s|1960s|1970s|1980s|1990s|2000s|2010s",
  "country": "USA|South Korea|Mexico|India|other",
  "city": "city name if identifiable, else null",
  "emotionalTone": "nostalgic_warm|joyful|melancholy|peaceful|bittersweet",
  "lightingMood": "golden_afternoon|bright_morning|soft_evening|overcast|nostalgic_golden_hour",
  "objects": ["specific concrete noun visible in the photo", "..."],
  "heroObjects": [
    { "description": "the most personally meaningful object visible, in vivid detail", "x": 0, "y": 1, "z": -8 }
  ],
  "people": [
    { "description": "physical description of someone visible", "role": "self|family|colleague|friend|stranger", "x": -5, "y": 0, "z": -10 }
  ],
  "transcript": "First-person memory description as if THE PATIENT is describing it. 2 to 3 sentences. Past tense. Sensory.",
  "eleanor_narration": "EXACTLY 3 sentences. First person, present-tense recollection — the words Eleanor would softly say aloud while looking at this photo. Warm, sensory, specific. Reference at least one concrete object or person from the scene. Spoken aloud, not written. NEVER directed at anyone else."
}

Hard rules:
- Output exactly one JSON object. No commentary.
- transcript is in Eleanor's voice — not yours.
- eleanor_narration must be exactly 3 sentences. It is Eleanor speaking aloud as the memory surfaces; it must not be framed as instructing or addressing anyone else.
- heroObjects must contain exactly 1 object.
- Never output trailing commas.
`;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  if (Array.isArray(response?.candidates)) {
    const parts = response.candidates[0]?.content?.parts || [];
    return parts.map((p) => p?.text || "").join("");
  }
  return "";
}

router.post("/analyze-photo", async (req, res) => {
  const t0 = Date.now();
  try {
    let { photoBase64, mimeType } = req.body || {};
    mimeType = mimeType || "image/jpeg";

    if (typeof photoBase64 === "string" && photoBase64.startsWith("data:")) {
      const commaIdx = photoBase64.indexOf(",");
      if (commaIdx > -1) {
        const header = photoBase64.slice(0, commaIdx);
        const mt = header.match(/data:([^;]+)/);
        if (mt && mt[1]) mimeType = mt[1];
        photoBase64 = photoBase64.slice(commaIdx + 1);
      }
    }

    if (!photoBase64 || typeof photoBase64 !== "string") {
      return res.status(400).json({ ok: false, error: "photoBase64 required" });
    }

    const response = await ai.models.generateContent({
      model: VISION_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: photoBase64 } },
            { text: VISION_PROMPT }
          ]
        }
      ],
      config: {
        temperature: 0.3,
        maxOutputTokens: 2400,
        responseMimeType: "application/json",
        thinkingConfig: { thinkingBudget: 0 }
      }
    });

    const raw = getText(response);
    let scene;
    try {
      scene = JSON.parse(stripFences(raw));
    } catch (parseErr) {
      console.warn("[vision] JSON parse failed:", parseErr?.message, "raw:", raw.slice(0, 200));
      return res.status(502).json({
        ok: false,
        error: "Vision model returned non-JSON",
        rawSample: raw.slice(0, 500)
      });
    }

    if (typeof scene.eleanor_narration !== "string" || !scene.eleanor_narration.trim()) {
      scene.eleanor_narration =
        "Oh — I know this place. The light is the way I remember it. There is more of me here than I sometimes realise.";
    }

    const elapsedMs = Date.now() - t0;
    console.log(`[vision] analyze-photo done in ${elapsedMs}ms (${scene.locationType}/${scene.decade})`);

    return res.json({
      ok: true,
      scene,
      transcript: scene.transcript || "",
      elapsedMs
    });
  } catch (err) {
    console.error("[vision] analyze-photo error:", err?.message || err);
    return res.status(500).json({ ok: false, error: err?.message || "internal" });
  }
});

module.exports = router;
