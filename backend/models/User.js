const mongoose = require("mongoose");

module.exports = mongoose.model(
  "User",
  new mongoose.Schema({
    userId: { type: String, unique: true },
    worldIdVerified: Boolean,
    caregiverFor: [String],
    memories: [String],
    createdAt: { type: Date, default: Date.now }
  })
);
