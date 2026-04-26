const mongoose = require("mongoose");

module.exports = mongoose.model(
  "FamilyJournal",
  new mongoose.Schema({
    patientId: { type: String, index: true },
    sessionId: { type: String, index: true },
    memoryId: String,
    summary: String,
    smileCount: Number,
    memoryTitle: String,
    memoryDecade: String,
    transcript: String,
    sharedWith: [String],
    shareToken: { type: String, index: true, unique: true, sparse: true },
    capturedBy: String,
    createdAt: { type: Date, default: Date.now }
  })
);
