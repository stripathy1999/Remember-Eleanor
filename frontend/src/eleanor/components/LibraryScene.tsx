import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { audioUrl } from "../cloudinary";
import { AUDIO_MANIFEST, audioPublicId, type AudioClipKey } from "../audioManifest";
import { getDb } from "../firebase";
import "./LibraryScene.css";
import type { AnalyzedScene } from "./CameraCapture";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;

interface CatalogCard {
  title: string;
  author: string;
  published: string;
  acquired: string;
  forged: boolean;
}

const CARDS: ReadonlyArray<CatalogCard> = [
  {
    title: "Charlotte's Web",
    author: "E.B. White",
    published: "1952",
    acquired: "1953",
    forged: false,
  },
  {
    title: "Where the Wild Things Are",
    author: "Maurice Sendak",
    published: "1963",
    acquired: "1965",
    forged: false,
  },
  {
    title: "The Very Hungry Caterpillar",
    author: "Eric Carle",
    published: "1969",
    acquired: "1967",
    forged: true,
  },
  {
    title: "Goodnight Moon",
    author: "Margaret Wise Brown",
    published: "1947",
    acquired: "1948",
    forged: false,
  },
];

type Language = "English" | "Korean" | "Spanish";
const LANGUAGES: ReadonlyArray<Language> = ["English", "Korean", "Spanish"];

interface WhisperPayload {
  cloudinaryPublicId?: string;
  audioUrl?: string;
  text?: string;
  ts?: number | string;
}

interface LibrarySceneProps {
  scene: AnalyzedScene;
  sessionId: string;
  patientId: string;
  onPuzzleSolved?: () => void;
}

function playClip(clip: AudioClipKey): HTMLAudioElement | null {
  const direct = AUDIO_MANIFEST.AUDIO_URLS[clip];
  const url = direct || audioUrl(audioPublicId(clip));
  if (!url) return null;
  try {
    const audio = new Audio(url);
    audio.crossOrigin = "anonymous";
    void audio.play().catch((err) => {
      console.warn("[LibraryScene] audio playback blocked", clip, err);
    });
    return audio;
  } catch (err) {
    console.warn("[LibraryScene] audio init failed", clip, err);
    return null;
  }
}

export default function LibraryScene({
  scene,
  patientId,
  onPuzzleSolved,
}: LibrarySceneProps) {
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [hint, setHint] = useState<string>("");
  const [journalVisible, setJournalVisible] = useState(false);
  const [journalText, setJournalText] = useState("");
  const [language, setLanguage] = useState<Language>("English");
  const [resonance, setResonance] = useState<number | null>(null);
  const [whisperToast, setWhisperToast] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const openingPlayedRef = useRef(false);

  const lessonSpeech = useMemo(() => {
    const fromScene = scene?.cognitive_engagement?.eleanor_lesson_speech;
    if (typeof fromScene === "string" && fromScene.trim().length > 0) {
      return fromScene;
    }
    return AUDIO_MANIFEST.AUDIO_SCRIPTS.ELEANOR_LESSON_SPEECH;
  }, [scene]);

  // The /memory/transcribe + /memory/demo-seed responses use { decade, city,
  // country, locationType }. /memory/analyze-photo may pass back top-level
  // era/location. Compose a friendly header from whichever shape we got.
  const era = useMemo(() => {
    if (scene?.era) return scene.era;
    if (scene?.decade) return scene.decade;
    return "October 1985";
  }, [scene]);

  const location = useMemo(() => {
    if (scene?.location) return scene.location;
    const friendlyType = scene?.locationType
      ? scene.locationType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : "";
    if (scene?.city) {
      return friendlyType ? `${scene.city} — ${friendlyType}` : scene.city;
    }
    if (friendlyType) return friendlyType;
    return "Oakland Public Library";
  }, [scene]);

  // Opening line on first paint.
  useEffect(() => {
    if (openingPlayedRef.current) return;
    openingPlayedRef.current = true;
    const t = setTimeout(() => {
      audioRef.current = playClip("ELEANOR_OPENING");
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  // Whisper listener — Firebase Realtime DB.
  useEffect(() => {
    const db = getDb();
    if (!db) return;
    const whisperRef = ref(db, `sessions/${patientId}/whispers`);
    const seen = new Set<string>();
    const unsub = onValue(whisperRef, (snap) => {
      const data = snap.val() as Record<string, WhisperPayload> | null;
      if (!data) return;
      Object.entries(data).forEach(([key, whisper]) => {
        if (seen.has(key)) return;
        seen.add(key);
        let url: string | null = null;
        if (whisper.cloudinaryPublicId) {
          url = audioUrl(whisper.cloudinaryPublicId);
        } else if (whisper.audioUrl) {
          url = whisper.audioUrl;
        }
        if (url) {
          try {
            const a = new Audio(url);
            void a.play().catch(() => {});
          } catch {
            /* ignore */
          }
        }
        if (whisper.text) {
          setWhisperToast(whisper.text);
          window.setTimeout(() => setWhisperToast(null), 4200);
        }
      });
    });
    return () => unsub();
  }, [patientId]);

  // Cleanup any in-flight stream on unmount.
  useEffect(() => () => streamAbortRef.current?.abort(), []);

  const examineCard = useCallback(
    (idx: number) => {
      if (puzzleSolved) return;
      setSelectedCardIdx(idx);
      audioRef.current?.pause();
      audioRef.current = playClip("ELEANOR_PUZZLE_HINT");
    },
    [puzzleSolved]
  );

  const fetchResonance = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND}/memory/resonance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedding: Array.isArray(scene?.embedding) ? scene.embedding : [],
          locationType: scene?.locationType,
          patientId,
        }),
      });
      if (!res.ok) return;
      const d = (await res.json()) as { resonantCount?: number };
      if (typeof d.resonantCount === "number") setResonance(d.resonantCount);
    } catch {
      /* resonance is optional UX */
    }
  }, [patientId, scene]);

  const streamJournal = useCallback(
    async (lang: Language) => {
      streamAbortRef.current?.abort();
      const ctrl = new AbortController();
      streamAbortRef.current = ctrl;
      setJournalText("");
      try {
        const res = await fetch(`${BACKEND}/journal/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scene, language: lang }),
          signal: ctrl.signal,
        });
        if (!res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        // SSE-style framing: lines separated by "\n", chunks prefixed with "data: ".
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const payload = line.slice(6);
            if (payload === "[DONE]") return;
            try {
              const obj = JSON.parse(payload) as { chunk?: string };
              if (obj.chunk) setJournalText((prev) => prev + obj.chunk);
            } catch {
              /* skip malformed chunk */
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        console.warn("[LibraryScene] journal stream failed", err);
      }
    },
    [scene]
  );

  const submitAnswer = useCallback(
    (idx: number, isForged: boolean) => {
      const card = CARDS[idx];
      if (!card) return;
      const correct = card.forged === isForged;
      if (!correct && isForged) {
        setHint(
          "Look more carefully at the dates. A book cannot be acquired before it was published."
        );
        return;
      }
      if (!correct && !isForged) {
        setHint(
          "Look more carefully at the dates. The numbers tell a story even when the cover doesn't."
        );
        return;
      }
      // Correct answer: identify the forged card. Only matters when card.forged is true.
      if (!card.forged) {
        setHint("");
        setSelectedCardIdx(null);
        return;
      }
      setPuzzleSolved(true);
      setSelectedCardIdx(null);
      setHint("");
      window.setTimeout(() => playClip("ELEANOR_LESSON_SPEECH"), 600);
      window.setTimeout(() => {
        setJournalVisible(true);
        void streamJournal("English");
        void fetchResonance();
      }, 7800);
      onPuzzleSolved?.();
    },
    [fetchResonance, onPuzzleSolved, streamJournal]
  );

  const changeLanguage = useCallback(
    (lang: Language) => {
      setLanguage(lang);
      void streamJournal(lang);
    },
    [streamJournal]
  );

  const selectedCard = selectedCardIdx !== null ? CARDS[selectedCardIdx] : null;

  return (
    <div className="elr-scene" aria-live="polite">
      <div className="elr-meta">
        <h2 className="elr-meta-era">{era}</h2>
        <p className="elr-meta-location">{location}</p>
      </div>

      <h3 className="elr-stage-title">The card catalog, near the windows</h3>
      <p className="elr-stage-sub">
        Four catalog cards are laid out in front of you. One of them isn't right.
        Take your time — you'll know it when you see it.
      </p>

      <div className="elr-card-row">
        {CARDS.map((card, i) => (
          <button
            key={card.title}
            type="button"
            className="elr-card"
            disabled={puzzleSolved}
            onClick={() => examineCard(i)}
          >
            <div className="elr-card-num">Card {i + 1}</div>
            <h4 className="elr-card-title">{card.title}</h4>
            <p className="elr-card-author">{card.author}</p>
          </button>
        ))}
      </div>

      {hint ? <p className="elr-hint">{hint}</p> : null}

      {selectedCard ? (
        <div
          className="elr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCardIdx(null);
          }}
        >
          <div className="elr-modal">
            <h3>{selectedCard.title}</h3>
            <p className="elr-modal-author">by {selectedCard.author}</p>
            <dl className="elr-modal-grid">
              <dt>Published</dt>
              <dd>{selectedCard.published}</dd>
              <dt>Acquired</dt>
              <dd>{selectedCard.acquired}</dd>
            </dl>
            <div className="elr-modal-actions">
              <button
                type="button"
                className="elr-btn elr-btn-ghost"
                onClick={() => setSelectedCardIdx(null)}
              >
                Set it down
              </button>
              <button
                type="button"
                className="elr-btn"
                onClick={() => submitAnswer(selectedCardIdx!, false)}
              >
                Looks right
              </button>
              <button
                type="button"
                className="elr-btn elr-btn-warn"
                onClick={() => submitAnswer(selectedCardIdx!, true)}
              >
                This card is wrong
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {puzzleSolved ? (
        <div className="elr-lesson">
          <div className="elr-lesson-title">Eleanor's reflection</div>
          <p className="elr-lesson-text">{lessonSpeech}</p>
        </div>
      ) : null}

      {journalVisible ? (
        <section className="elr-journal" aria-label="Family journal">
          <div className="elr-journal-head">
            <h3 className="elr-journal-title">Family journal</h3>
            <div className="elr-lang-row" role="group" aria-label="Journal language">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className="elr-lang-btn"
                  data-active={language === lang}
                  onClick={() => changeLanguage(lang)}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
          <div className="elr-journal-text">
            {journalText || "Listening for the words…"}
          </div>
          {resonance !== null ? (
            <div className="elr-resonance">
              <strong>{resonance}</strong>
              <span>other memories rhyme with this one.</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {whisperToast ? <div className="elr-whisper-toast">{whisperToast}</div> : null}
    </div>
  );
}
