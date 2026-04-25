const mongoose = require("mongoose");

module.exports = mongoose.model(
  "Journal",
  new mongoose.Schema({
    userId: String,
    memoryId: String,
    narrative: String,
    coverImageUrl: String,
    solanaMintSignature: String,
    createdAt: { type: Date, default: Date.now }
  })
);
