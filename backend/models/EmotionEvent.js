const mongoose = require("mongoose");

module.exports = mongoose.model(
  "EmotionEvent",
  new mongoose.Schema({
    patientId: { type: String, index: true },
    sessionId: { type: String, index: true },
    emotion: { type: String, index: true },
    confidence: Number,
    detail: String,
    alert: { type: Boolean, default: false },
    alertReason: String,
    timestamp: { type: String, index: true },
    createdAt: { type: Date, default: Date.now }
  })
);
