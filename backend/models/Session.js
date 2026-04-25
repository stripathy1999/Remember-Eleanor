const mongoose = require("mongoose");

module.exports = mongoose.model(
  "Session",
  new mongoose.Schema({
    userId: String,
    memoryId: String,
    events: [{ eventType: String, data: Object, timestamp: Number }],
    createdAt: { type: Date, default: Date.now }
  })
);
