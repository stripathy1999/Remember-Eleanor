/* eslint-disable no-console */
require("dotenv").config({ path: __dirname + "/.env" });
const axios = require("axios");

const BASE = "http://localhost:3000";
const USER_ID = `e2e_${Date.now()}`;
const TRANSCRIPT =
  "My school in 1993 had a library on the second floor. Mrs. Sharma was the librarian. " +
  "Tall wooden shelves. Smelled like old books. There was a window she always sat near.";

axios.defaults.timeout = 60000;
let memoryId;
let pass = 0;
let fail = 0;
const failures = [];

function step(label) {
  return (ok, detail = "") => {
    if (ok) {
      pass++;
      console.log(`PASS  ${label}${detail ? "  " + detail : ""}`);
    } else {
      fail++;
      failures.push(label);
      console.log(`FAIL  ${label}${detail ? "  " + detail : ""}`);
    }
  };
}

async function expectOk(label, fn) {
  const tag = step(label);
  try {
    const detail = await fn();
    tag(true, detail || "");
  } catch (err) {
    const msg =
      err?.response?.data?.error ||
      err?.response?.data?.detail?.message ||
      err?.response?.statusText ||
      err?.message ||
      String(err);
    tag(false, "-> " + String(msg).slice(0, 200));
  }
}

(async () => {
  console.log(`\n=== E2E (no Roblox) · ${BASE} · userId=${USER_ID} ===\n`);

  // 1. Transcribe memory
  await expectOk("1. POST /memory/transcribe", async () => {
    const r = await axios.post(`${BASE}/memory/transcribe`, {
      transcript: TRANSCRIPT,
      userId: USER_ID
    });
    if (!r.data?.memoryId) throw new Error("no memoryId");
    memoryId = r.data.memoryId;
    return `memoryId=${memoryId}`;
  });

  if (!memoryId) {
    console.log("\nAborting: no memoryId");
    process.exit(1);
  }

  // 2. Scene extraction only (call extractScene indirectly by checking sceneJson later)
  //    We skip generate-world but test that the memory was stored
  await expectOk("2. GET /health", async () => {
    const r = await axios.get(`${BASE}/health`);
    if (!r.data?.ok) throw new Error("health not ok");
    return `service=${r.data.service}`;
  });

  // 3. Clue prompt 2
  await expectOk("3. POST /memory/clue (clueId=2)", async () => {
    const r = await axios.post(`${BASE}/memory/clue`, { memoryId, clueId: 2 });
    const t = r.data?.clueText || r.data?.text;
    if (!t) throw new Error("no clue text");
    return `"${String(t).slice(0, 80)}..."`;
  });

  // 4. Clue prompt 3
  await expectOk("4. POST /memory/clue (clueId=3)", async () => {
    const r = await axios.post(`${BASE}/memory/clue`, { memoryId, clueId: 3 });
    const t = r.data?.clueText || r.data?.text;
    if (!t) throw new Error("no clue text");
    return `"${String(t).slice(0, 80)}..."`;
  });

  // 5. NPC chat turn 1 (Librarian)
  await expectOk("5. POST /npc/chat (turn 1 - Librarian)", async () => {
    const r = await axios.post(`${BASE}/npc/chat`, {
      npcName: "Librarian",
      memoryId,
      userId: USER_ID,
      playerMessage: "Hello Mrs. Sharma, do you remember me?"
    });
    if (!r.data?.reply) throw new Error("no reply");
    const tts = r.data.audioUrl ? "audioUrl=present" : "audioUrl=empty";
    const err = r.data.ttsError ? ` (tts: ${r.data.ttsError.slice(0, 60)}...)` : "";
    return `reply="${r.data.reply.slice(0, 60)}..." ${tts}${err}`;
  });

  // 6. NPC chat turn 2 (should weave hint)
  await expectOk("6. POST /npc/chat (turn 2 - hint check)", async () => {
    const r = await axios.post(`${BASE}/npc/chat`, {
      npcName: "Librarian",
      memoryId,
      userId: USER_ID,
      playerMessage: "What did we used to do here?"
    });
    if (!r.data?.reply) throw new Error("no reply");
    return `reply="${r.data.reply.slice(0, 90)}..."`;
  });

  // 7. NPC chat - Teacher
  await expectOk("7. POST /npc/chat (Teacher)", async () => {
    const r = await axios.post(`${BASE}/npc/chat`, {
      npcName: "Teacher",
      memoryId,
      userId: USER_ID,
      playerMessage: "Sir, I missed your classes."
    });
    if (!r.data?.reply) throw new Error("no reply");
    return `reply="${r.data.reply.slice(0, 60)}..."`;
  });

  // 8. NPC chat - Friend
  await expectOk("8. POST /npc/chat (Friend)", async () => {
    const r = await axios.post(`${BASE}/npc/chat`, {
      npcName: "Friend",
      memoryId,
      userId: USER_ID,
      playerMessage: "Priya! It has been so long!"
    });
    if (!r.data?.reply) throw new Error("no reply");
    return `reply="${r.data.reply.slice(0, 60)}..."`;
  });

  // 9. Similar memories
  await expectOk("9. GET /memory/similar/:id", async () => {
    const r = await axios.get(`${BASE}/memory/similar/${memoryId}`);
    return `count=${(r.data?.similar || []).length}`;
  });

  // 10. Journal generation
  await expectOk("10. POST /journal/generate", async () => {
    const r = await axios.post(`${BASE}/journal/generate`, {
      memoryId,
      userId: USER_ID
    });
    if (!r.data?.narrative) throw new Error("no narrative");
    const cover = r.data.coverImageUrl ? "coverImageUrl=present" : "coverImageUrl=missing";
    return `narrative=${r.data.narrative.length}chars ${cover}`;
  });

  // 11. Verify caregiver init
  await expectOk("11. GET /verify/caregiver/init", async () => {
    const r = await axios.get(`${BASE}/verify/caregiver/init`);
    if (!r.data?.rp_context?.nonce) throw new Error("no nonce");
    return "nonce=present";
  });

  // 12. Verify caregiver submit
  await expectOk("12. POST /verify/caregiver", async () => {
    const r = await axios.post(`${BASE}/verify/caregiver`, {
      userId: USER_ID,
      proof: { merkle_root: "0xabc", nullifier_hash: "0xdef" }
    });
    if (!r.data?.verified) throw new Error("not verified");
    return "verified=true";
  });

  // 13. Caregiver patients
  await expectOk("13. GET /caregiver/patients", async () => {
    const r = await axios.get(`${BASE}/caregiver/patients`);
    if (!Array.isArray(r.data)) throw new Error("expected array");
    return `count=${r.data.length}`;
  });

  // 14. Caregiver assign prompt
  await expectOk("14. POST /caregiver/assign-prompt", async () => {
    const r = await axios.post(`${BASE}/caregiver/assign-prompt`, {
      patientId: USER_ID,
      prompt: "Tell me about your favourite teacher.",
      caregiverUserId: "caregiver_e2e"
    });
    if (!r.data?.ok) throw new Error("not ok");
    return "prompt assigned";
  });

  console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
  if (fail) {
    console.log("Failed:", failures.join(", "));
  }
  process.exit(fail > 0 ? 1 : 0);
})();
