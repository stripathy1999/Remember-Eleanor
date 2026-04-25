const mongoose = require("mongoose");

module.exports = mongoose.model(
  "Memory",
  new mongoose.Schema({
    userId: String,
    rawTranscript: String,
    photoPublicId: String,
    sceneJson: Object,
    luaCode: String,
    cloudinaryAssets: [String],
    embedding: [Number],
    emotionDetected: String,
    keystrokeEmotion: String,
    createdAt: { type: Date, default: Date.now }
  })
);
