const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

let initialized = false;
let initError = null;

function init() {
  if (initialized || initError) return;

  const dbUrl = process.env.FIREBASE_DATABASE_URL;
  const credPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

  if (!dbUrl || !credPath) {
    initError = new Error(
      "Firebase not configured (FIREBASE_DATABASE_URL or FIREBASE_SERVICE_ACCOUNT_PATH missing). Pushes will be no-ops."
    );
    console.warn("[firebase]", initError.message);
    return;
  }

  const absolutePath = path.isAbsolute(credPath)
    ? credPath
    : path.resolve(process.cwd(), credPath);

  if (!fs.existsSync(absolutePath)) {
    initError = new Error(
      `Firebase service-account JSON not found at ${absolutePath}. Pushes will be no-ops.`
    );
    console.warn("[firebase]", initError.message);
    return;
  }

  try {
    const serviceAccount = JSON.parse(fs.readFileSync(absolutePath, "utf8"));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: dbUrl
    });
    initialized = true;
    console.log("[firebase] connected:", dbUrl);
  } catch (err) {
    initError = err;
    console.warn("[firebase] init failed:", err?.message || err);
  }
}

init();

function isReady() {
  return initialized;
}

async function pushTo(refPath, payload) {
  if (!initialized) {
    if (process.env.FIREBASE_DEBUG === "1") {
      console.log("[firebase:noop]", refPath, JSON.stringify(payload).slice(0, 120));
    }
    return { skipped: true, reason: initError?.message || "not initialized" };
  }
  try {
    const ref = admin.database().ref(refPath);
    const newRef = await ref.push(payload);
    return { ok: true, key: newRef.key };
  } catch (err) {
    console.error("[firebase] push failed:", refPath, err?.message);
    return { ok: false, error: err?.message };
  }
}

async function setAt(refPath, payload) {
  if (!initialized) {
    return { skipped: true, reason: initError?.message || "not initialized" };
  }
  try {
    await admin.database().ref(refPath).set(payload);
    return { ok: true };
  } catch (err) {
    console.error("[firebase] set failed:", refPath, err?.message);
    return { ok: false, error: err?.message };
  }
}

async function readOnce(refPath) {
  if (!initialized) {
    return { skipped: true, value: null };
  }
  try {
    const snap = await admin.database().ref(refPath).once("value");
    return { ok: true, value: snap.val() };
  } catch (err) {
    return { ok: false, error: err?.message, value: null };
  }
}

module.exports = { admin, isReady, pushTo, setAt, readOnce };
