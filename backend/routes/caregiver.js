const router = require("express").Router();
const User = require("../models/User");

router.post("/link", async (req, res) => {
  const { caregiverUserId, patientUserId } = req.body;
  if (!caregiverUserId || !patientUserId) {
    return res
      .status(400)
      .json({ ok: false, error: "caregiverUserId and patientUserId required" });
  }

  await User.findOneAndUpdate(
    { userId: caregiverUserId },
    { $addToSet: { caregiverFor: patientUserId } },
    { upsert: true }
  );

  return res.json({ ok: true, caregiverUserId, patientUserId });
});

module.exports = router;
