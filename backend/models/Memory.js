const mongoose = require("mongoose");

const cognitiveEngagementSchema = new mongoose.Schema(
  {
    puzzle_type: String,
    puzzle_context: String,
    puzzle_answer_index: Number,
    eleanor_lesson_speech: String
  },
  { _id: false }
);

const worldSchema = new mongoose.Schema(
  {
    scene_description: String,
    ambient_dialogue: [String],
    emotional_arc: String
  },
  { _id: false }
);

module.exports = mongoose.model(
  "Memory",
  new mongoose.Schema({
    userId: { type: String, index: true },
    sessionId: { type: String, index: true },
    rawTranscript: String,
    photoPublicId: String,
    photoFrameUrl: String,
    sceneJson: Object,
    cognitive_engagement: cognitiveEngagementSchema,
    world: worldSchema,
    journalText: String,
    cloudinaryAssets: [String],
    embedding: [Number],
    emotionDetected: String,
    keystrokeEmotion: String,
    language: { type: String, default: "English" },
    createdAt: { type: Date, default: Date.now }
  })
);
