const router = require("express").Router();
const Journal = require("../models/Journal");
const Memory = require("../models/Memory");
const Session = require("../models/Session");
const { GoogleGenAI } = require("@google/genai");
const cloudinary = require("cloudinary").v2;
const { JOURNAL_PROMPT } = require("../../ai-prompts/prompts");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY || ""
});

router.post("/generate", async (req, res) => {
  try {
    const { memoryId, userId } = req.body;
    const [memory, session] = await Promise.all([
      memoryId ? Memory.findById(memoryId).catch(() => null) : Promise.resolve(null),
      userId ? Session.findOne({ userId }).catch(() => null) : Promise.resolve(null)
    ]);

    const prompt = JOURNAL_PROMPT(session?.events || [], memory?.sceneJson || {});

    let narrative;
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: { temperature: 0.4, maxOutputTokens: 1200 }
      });
      narrative = getText(response);
    } catch (err) {
      console.error("journal/generate: Gemini call failed:", err?.message || err);
      narrative =
        "You walked back into a place that always smelled faintly of paper and chalk. " +
        "The light was warm, low, golden. Familiar voices rose and fell, like a song you used to know. " +
        "Some things you forget. Some things wait quietly for you to remember.";
    }

    const coverUrl = cloudinary.url("memoryquest/covers/default", {
      transformation: [
        { effect: "art:audrey" },
        { effect: "sepia:50" },
        { effect: "vignette" }
      ]
    });

    let journalId = null;
    try {
      const journal = await Journal.create({
        userId,
        memoryId,
        narrative,
        coverImageUrl: coverUrl
      });
      journalId = journal._id;
    } catch (err) {
      console.error("journal/generate: Journal.create failed:", err?.message || err);
    }

    return res.json({ narrative, coverImageUrl: coverUrl, journalId });
  } catch (err) {
    console.error("journal/generate: unexpected error:", err?.message || err);
    return res.status(500).json({ error: err?.message || "internal" });
  }
});

module.exports = router;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  return "";
}
