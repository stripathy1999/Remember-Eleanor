require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const firebase = require("./config/firebase");

const app = express();

app.use(express.json({ limit: "15mb" }));
app.use(cors());

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log("[mongo] connected"))
    .catch((err) => console.error("[mongo] error:", err?.message || err));
} else {
  console.warn("[mongo] MONGODB_URI not set; connection skipped");
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

if (cloudinary.config().cloud_name) {
  console.log("[cloudinary] cloud_name:", cloudinary.config().cloud_name);
} else {
  console.warn("[cloudinary] CLOUDINARY_CLOUD_NAME not set");
}

app.use("/memory", require("./routes/memory"));
app.use("/memory", require("./routes/vision"));
app.use("/npc", require("./routes/npc"));
app.use("/session", require("./routes/session"));
app.use("/journal", require("./routes/journal"));
app.use("/verify", require("./routes/verify"));
app.use("/caregiver", require("./routes/caregiver"));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "Remember Eleanor",
    version: "0.2.0",
    time: new Date().toISOString(),
    integrations: {
      mongodb: mongoose.connection?.readyState === 1,
      firebase: firebase.isReady(),
      cloudinary: Boolean(cloudinary.config().cloud_name),
      gemini: Boolean(process.env.GOOGLE_AI_KEY || process.env.GEMINI_API_KEY),
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
      youngEleanorVoice: Boolean(process.env.YOUNG_ELEANOR_VOICE_ID)
    }
  });
});

app.use((err, _req, res, _next) => {
  console.error("[express]", err?.message || err);
  res.status(500).json({ ok: false, error: err?.message || "internal" });
});

process.on("unhandledRejection", (reason) => {
  const msg = reason?.message || reason?.toString?.() || "unknown";
  console.error("[unhandledRejection]", String(msg).slice(0, 400));
});

process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err?.message || err);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`[server] Remember Eleanor listening on :${port}`);
});
