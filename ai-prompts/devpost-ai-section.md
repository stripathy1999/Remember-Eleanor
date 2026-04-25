## AI Pipeline Design

Our memory reconstruction pipeline uses five Gemini prompt stages plus ElevenLabs voice synthesis to turn fragmented recollections into an emotionally coherent, explorable world. The system is intentionally constrained at each step because unconstrained generation looked impressive in isolated tests but created brittle outputs during full-stack execution.

Stage 1 is scene extraction. User speech is often incomplete, nonlinear, and emotionally loaded, so the first prompt focuses on structured recovery rather than creative writing. We force strict JSON with fixed enums, nullable fields, and bounded arrays. This gave us three practical wins: backend parsing became deterministic, hallucinated entities dropped sharply, and world-building prompts received stable inputs. We also added explicit rules for contradictions ("fill silence, not contradictions"), which prevents the model from overwriting user-provided facts while still allowing culturally plausible detail expansion.

Stage 2 is Luau world generation. This is the most technically constrained prompt in the system because Roblox execution fails on small syntax or material mismatches. We specify exact BrickColor names, allowed materials, mandatory anchor naming, and strict output shape requirements. We also force lighting setup before room construction and require exactly three rooms, keeping generated worlds consistent enough for gameplay scripts that expect specific anchors and clue objects. The "no functions, no loops for furniture" rule intentionally reduces abstraction in favor of debuggability when validating generated code in Roblox Studio's Command Bar.

Stage 3 handles NPC conversation. We cap replies at three sentences to keep interactions concise, emotionally warm, and cognitively accessible for users with memory challenges. The prompt enforces in-character behavior, era-appropriate language, and subtle memory-grounded hinting without breaking immersion. This stage is designed to support gentle emotional recall rather than open-ended roleplay.

Stage 4 covers clue progression text. These prompts generate one-sentence guidance cues and a two-sentence completion moment. We intentionally ban game-language terms ("clue", "hunt", "game", "AI") so navigation hints feel like naturally resurfacing memories.

Stage 5 produces a first-person memory journal from recent session events and extracted scene context. The journal prompt enforces sensory detail, present-tense recollection, and a meaningful emotional close while preventing any mention of technology. This transforms gameplay events into a reflective artifact the user can keep.

Our biggest challenges were fragmented input handling, Lua syntax reliability, and hallucination prevention across chained prompts. Tight schema design, output constraints, and explicit refusal boundaries solved most failures.

Finally, ElevenLabs Voice Design creates four character-specific voices (Librarian, Teacher, Friend, Narrator). Voice matching is critical for emotional resonance: when tone, pace, and accent align with remembered relationships, the interaction feels less like a chatbot and more like a recovered memory.
