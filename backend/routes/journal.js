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
  const { memoryId, userId } = req.body;
  const [memory, session] = await Promise.all([
    Memory.findById(memoryId),
    Session.findOne({ userId })
  ]);

  const prompt = JOURNAL_PROMPT(session?.events || [], memory?.sceneJson || {});
  const response = await ai.models.generateContent({
    model: "gemma-4-27b-it",
    contents: prompt,
    config: { temperature: 0.4, maxOutputTokens: 1200 }
  });
  const narrative = getText(response);

  const coverUrl = cloudinary.url("memoryquest/covers/default", {
    transformation: [
      { effect: "art:audrey" },
      { effect: "sepia:50" },
      { effect: "vignette" }
    ]
  });

  const journal = await Journal.create({
    userId,
    memoryId,
    narrative,
    coverImageUrl: coverUrl
  });

  res.json({ narrative, coverImageUrl: coverUrl, journalId: journal._id });
});

module.exports = router;

function getText(response) {
  if (typeof response?.text === "string") return response.text;
  if (typeof response?.response?.text === "function") return response.response.text();
  return "";
}
