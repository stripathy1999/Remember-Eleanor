/**
 * Agent-only smoke test — exercises the 4 ADK agents without needing the HTTP server.
 *   node test-agents.js
 */
require("dotenv").config();
const {
  agentMemoryParser,
  agentWorldBuilder,
  agentJournalNarrator,
  agentMemoryCurator,
  runFullPipeline,
  MODELS
} = require("./agents/pipeline");

(async () => {
  console.log("Models:", JSON.stringify(MODELS, null, 2));
  const transcript =
    "The Oakland Public Library children's section, 1985. Saturday morning. " +
    "Brass desk lamp on the catalog counter. I caught a forger that day — he " +
    "had backdated a card by two years. I knew right away.";

  console.log("\n[Agent 1] Memory Parser ...");
  const scene = await agentMemoryParser(transcript);
  console.log("locationType:", scene.locationType);
  console.log("decade:", scene.decade);
  console.log("cognitive_engagement.puzzle_type:", scene.cognitive_engagement?.puzzle_type);
  console.log("eleanor_lesson_speech:", scene.cognitive_engagement?.eleanor_lesson_speech);

  console.log("\n[Agent 2] World Builder ...");
  const world = await agentWorldBuilder(scene);
  console.log("scene_description:", world.scene_description);

  console.log("\n[Agent 3] Journal Narrator ...");
  const journal = await agentJournalNarrator(scene, "English");
  console.log("journal:", journal);
  const sentences = (journal.match(/[.!?]+/g) || []).length;
  console.log(`(approx ${sentences} sentences)`);

  console.log("\n[Agent 4] Memory Curator (embedding) ...");
  const embedding = await agentMemoryCurator(transcript);
  console.log(`embedding length: ${embedding.length}`);

  console.log("\n[Pipeline] runFullPipeline ...");
  const full = await runFullPipeline(transcript, "English");
  console.log("pipeline produced:", {
    sceneKeys: Object.keys(full.scene || {}),
    journalLen: full.journal.length,
    embeddingLen: full.embedding.length
  });

  // Korean run (multilingual highlight)
  if (process.env.SMOKE_KOREAN === "1") {
    console.log("\n[Korean] Journal Narrator ...");
    const ko = await agentJournalNarrator(scene, "Korean");
    console.log(ko);
  }
  console.log("\nDone.");
})().catch((err) => {
  console.error("agents smoke test crashed:", err?.stack || err?.message);
  process.exit(1);
});
