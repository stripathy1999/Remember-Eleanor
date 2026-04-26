require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;

const app = express();

app.use(express.json({ limit: "10mb" }));
app.use(cors());

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log("MongoDB connected"))
    .catch((err) => console.error("MongoDB error:", err));
} else {
  console.warn("MONGODB_URI not set; MongoDB connection skipped.");
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

app.use("/memory", require("./routes/memory"));
app.use("/npc", require("./routes/npc"));
app.use("/session", require("./routes/session"));
app.use("/journal", require("./routes/journal"));
app.use("/verify", require("./routes/verify"));
app.use("/caregiver", require("./routes/caregiver"));
app.use("/roblox", require("./routes/roblox"));

app.get("/health", (req, res) =>
  res.json({ ok: true, service: "MemoryDefender", time: new Date() })
);

app.use((err, _req, res, _next) => {
  console.error("express error:", err?.message || err);
  res.status(500).json({ error: err?.message || "internal" });
});

process.on("unhandledRejection", (reason) => {
  const msg = reason?.message || reason?.toString?.() || "unknown";
  console.error("unhandledRejection:", String(msg).slice(0, 300));
});

process.on("uncaughtException", (err) => {
  console.error("uncaughtException:", err?.message || err);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log("Server running on port", port);
});
