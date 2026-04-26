const mongoose = require("mongoose");

const civilityLessonSchema = new mongoose.Schema({
  analog_threat: String,
  digital_parallel: String,
  skill_taught: String,
  puzzle_type: String,
  puzzle_answer_index: Number,
  eleanor_lesson_speech: String
}, { _id: false });

module.exports = mongoose.model(
  "Memory",
  new mongoose.Schema({
    userId: String,
    rawTranscript: String,
    photoPublicId: String,
    sceneJson: Object,
    civility_lesson: civilityLessonSchema,
    luaCode: String,
    cloudinaryAssets: [String],
    embedding: [Number],
    emotionDetected: String,
    keystrokeEmotion: String,
    createdAt: { type: Date, default: Date.now }
  })
);
