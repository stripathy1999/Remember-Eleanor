/**
 * End-to-end smoke test — fires every backend endpoint with the *exact* payload
 * the frontend (CameraCapture / EleanorApp / LibraryScene / CaregiverDashboard)
 * sends. Run this against the live Vultr backend before pushing to main.
 *
 *   node test-frontend-shapes.js                 # default Vultr
 *   BACKEND=http://localhost:3000 node test-frontend-shapes.js
 */
const BACKEND = process.env.BACKEND || "http://104.238.140.128:3000";
const PATIENT = "eleanor-park-demo";
const SESSION_ELEANOR = `session_${Date.now()}`;
const SESSION_HANNAH = `hannah_${new Date().toISOString().slice(0, 10)}`;

const results = [];
function record(label, ok, detail) {
  const tag = ok ? "PASS" : "FAIL";
  console.log(`[${tag}] ${label} — ${detail}`);
  results.push({ label, ok, detail });
}

async function jget(path) {
  const r = await fetch(`${BACKEND}${path}`);
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function jpost(path, payload) {
  const r = await fetch(`${BACKEND}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

(async () => {
  // 1) /health — server is alive and integrations green
  try {
    const { status, body } = await jget("/health");
    const ok =
      status === 200 &&
      body?.ok &&
      body?.service === "Remember Eleanor" &&
      body?.integrations?.mongodb &&
      body?.integrations?.firebase &&
      body?.integrations?.cloudinary &&
      body?.integrations?.gemini &&
      body?.integrations?.elevenlabs &&
      body?.integrations?.youngEleanorVoice;
    record("GET /health", ok, ok ? "all 6 integrations green" : JSON.stringify(body));
  } catch (e) { record("GET /health", false, e.message); }

  // 2) /memory/demo-seed — Eleanor's "Watch Eleanor's demo" button
  let demoScene = null;
  try {
    const { status, body } = await jget("/memory/demo-seed");
    demoScene = body?.memory?.scene;
    const ok =
      status === 200 &&
      body?.ok &&
      demoScene?.locationType &&
      typeof demoScene?.eleanor_narration === "string" &&
      demoScene.eleanor_narration.length > 20;
    record(
      "GET /memory/demo-seed",
      ok,
      ok
        ? `scene=${demoScene.locationType}/${demoScene.decade}, narration=${demoScene.eleanor_narration.length}c`
        : JSON.stringify(body).slice(0, 200)
    );
  } catch (e) { record("GET /memory/demo-seed", false, e.message); }

  // 3) /memory/transcribe — EleanorApp persists the camera scene
  let memoryId = null;
  try {
    const { status, body } = await jpost("/memory/transcribe", {
      transcript: "I'm holding the photograph from my last day at the library. The brass lamp is glowing.",
      sceneFromVision: demoScene,
      userId: PATIENT,
      sessionId: SESSION_ELEANOR,
    });
    memoryId = body?.memoryId;
    const ok = status === 200 && body?.ok === true && Boolean(memoryId);
    record("POST /memory/transcribe", ok, ok ? `memoryId=${memoryId}` : JSON.stringify(body).slice(0, 200));
  } catch (e) { record("POST /memory/transcribe", false, e.message); }

  // 4) /memory/resonance — LibraryScene resonance with transcript fallback
  try {
    const { status, body } = await jpost("/memory/resonance", {
      embedding: [],
      transcript: "Saturday afternoons at the Oakland Public Library, the brass desk lamp.",
      locationType: "library_interior",
      patientId: PATIENT,
    });
    const ok = status === 200 && body?.ok === true && typeof body?.resonantCount === "number";
    record("POST /memory/resonance (transcript fallback)", ok, ok ? `count=${body.resonantCount}` : JSON.stringify(body).slice(0, 200));
  } catch (e) { record("POST /memory/resonance (transcript fallback)", false, e.message); }

  // 5) /journal/stream — LibraryScene SSE stream with scene
  try {
    const r = await fetch(`${BACKEND}/journal/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scene: demoScene, language: "English" }),
    });
    if (!r.body) throw new Error("no body");
    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let chunkCount = 0;
    let assembled = "";
    let sawDone = false;
    const t0 = Date.now();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payload = line.slice(6);
        if (payload === "[DONE]") { sawDone = true; continue; }
        try {
          const obj = JSON.parse(payload);
          if (obj.chunk) { chunkCount++; assembled += obj.chunk; }
        } catch { /* skip */ }
      }
      if (sawDone || Date.now() - t0 > 30000) break;
    }
    const ok = chunkCount > 0 && assembled.length > 40;
    record(
      "POST /journal/stream (SSE)",
      ok,
      ok ? `${chunkCount} chunks, ${assembled.length} chars, sawDone=${sawDone}` : `chunks=${chunkCount}, len=${assembled.length}`
    );
  } catch (e) { record("POST /journal/stream (SSE)", false, e.message); }

  // 6) /session/whisper — CaregiverDashboard whisper button (HOT path: TTS + Cloudinary + Firebase)
  let whisperOk = false;
  try {
    const { status, body } = await jpost("/session/whisper", {
      sessionId: SESSION_HANNAH,
      patientId: PATIENT,
      message: "Look carefully at the dates, dear. Something here doesn't add up.",
    });
    whisperOk =
      status === 200 &&
      body?.ok === true &&
      typeof body?.audioUrl === "string" &&
      body.audioUrl.includes("res.cloudinary.com") &&
      typeof body?.cloudinaryPublicId === "string";
    record(
      "POST /session/whisper",
      whisperOk,
      whisperOk ? `cloudinary=${body.cloudinaryPublicId}, fbKey=${body.firebase?.key}` : JSON.stringify(body).slice(0, 200)
    );
  } catch (e) { record("POST /session/whisper", false, e.message); }

  // 7) /session/capture-moment — CaregiverDashboard capture button
  try {
    const { status, body } = await jpost("/session/capture-moment", {
      sessionId: SESSION_HANNAH,
      patientId: PATIENT,
      memoryData: {
        transcript: "Oakland Public Library, October 1985 — the catalog forger memory.",
        locationType: "library_interior",
        decade: "1980s",
      },
    });
    const ok =
      status === 200 &&
      body?.ok === true &&
      typeof body?.summary === "string" &&
      body.summary.length > 10 &&
      typeof body?.shareToken === "string";
    record(
      "POST /session/capture-moment",
      ok,
      ok ? `smiles=${body.smileCount}, shareToken=${body.shareToken}, summary=${body.summary.length}c` : JSON.stringify(body).slice(0, 200)
    );
  } catch (e) { record("POST /session/capture-moment", false, e.message); }

  // 8) /session/emotion — EmotionMonitor 1x1 black PNG payload (smoke; Vision will likely classify not_visible)
  try {
    // 1x1 black PNG
    const tinyJpegBase64 = "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEB/8AAEQgAAQABAwEiAAIRAQMRAf/EABQAAQAAAAAAAAAAAAAAAAAAAAr/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AAA//9k=";
    const { status, body } = await jpost("/session/emotion", {
      frameBase64: tinyJpegBase64,
      mimeType: "image/jpeg",
      sessionId: SESSION_ELEANOR,
      patientId: PATIENT,
      timestamp: new Date().toISOString(),
    });
    const ok =
      status === 200 &&
      body?.ok === true &&
      typeof body?.emotion === "string";
    record(
      "POST /session/emotion (tiny image)",
      ok,
      ok ? `emotion=${body.emotion}, conf=${body.confidence}, alertPushed=${body.alertPushed}` : JSON.stringify(body).slice(0, 200)
    );
  } catch (e) { record("POST /session/emotion (tiny image)", false, e.message); }

  console.log("\n=== summary ===");
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`${passed} passed, ${failed} failed (${results.length} total)`);
  process.exit(failed > 0 ? 1 : 0);
})();
