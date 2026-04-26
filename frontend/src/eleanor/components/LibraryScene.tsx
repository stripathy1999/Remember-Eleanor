import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onChildAdded, query, ref, limitToLast } from "firebase/database";
import { audioUrl } from "../cloudinary";
import { AUDIO_MANIFEST, audioPublicId, type AudioClipKey } from "../audioManifest";
import { getDb } from "../firebase";
import "./LibraryScene.css";
import type { AnalyzedScene } from "./CameraCapture";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;

type Language = "English" | "Korean" | "Spanish";
const LANGUAGES: ReadonlyArray<Language> = ["English", "Korean", "Spanish"];

// Server (backend/routes/session.js POST /session/whisper) writes:
//   { audioUrl, cloudinaryPublicId, message, sessionId, fromCaregiver, timestamp }
// We accept `text` too as a safety net for any older entries already in RTDB.
interface WhisperPayload {
  cloudinaryPublicId?: string;
  audioUrl?: string;
  message?: string;
  text?: string;
  sessionId?: string;
  timestamp?: string;
}

interface LibrarySceneProps {
  scene: AnalyzedScene;
  sessionId: string;
  patientId: string;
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

export default function LibraryScene({ scene, patientId }: LibrarySceneProps) {
  const [journalText, setJournalText] = useState("");
  const [language, setLanguage] = useState<Language>("English");
  const [resonance, setResonance] = useState<number | null>(null);
  const [whisperToast, setWhisperToast] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const openingPlayedRef = useRef(false);
  const journalStartedRef = useRef(false);

  // Eleanor's spoken memory recollection, generated per-scene by Gemini.
  // Falls back to a gentle universal line so the demo never goes empty.
  const narration = useMemo(() => {
    const fromScene = scene?.eleanor_narration;
    if (typeof fromScene === "string" && fromScene.trim().length > 0) {
      return fromScene.trim();
    }
    return "Oh — I know this place. The light is the way I remember it. There is more of me here than I sometimes realise.";
  }, [scene]);

  // /memory/transcribe + /memory/demo-seed responses use { decade, city, country,
  // locationType }. /memory/analyze-photo may pass back top-level era/location.
  // Compose a friendly header from whichever shape arrived.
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

  // Opening line in Eleanor's younger voice, then we let the journal stream.
  useEffect(() => {
    if (openingPlayedRef.current) return;
    openingPlayedRef.current = true;
    const t = setTimeout(() => {
      audioRef.current = playClip("ELEANOR_OPENING");
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  // Whisper listener — Firebase Realtime DB.
  // We use onChildAdded with limitToLast(1) so a fresh page load doesn't replay
  // the entire whisper history. The first event under limitToLast(1) is the
  // most recent existing record at subscribe time; we treat it as "history"
  // and skip playback. Every push after that fires once and only once.
  useEffect(() => {
    const db = getDb();
    if (!db) return;
    const whisperQuery = query(
      ref(db, `sessions/${patientId}/whispers`),
      limitToLast(1)
    );
    let primed = false;
    const unsub = onChildAdded(whisperQuery, (snap) => {
      if (!primed) {
        // Skip the single backfilled record so refreshing the page doesn't
        // re-play yesterday's whisper. New whispers always arrive after this.
        primed = true;
        return;
      }
      const whisper = snap.val() as WhisperPayload | null;
      if (!whisper) return;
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
      const toastText = whisper.message ?? whisper.text;
      if (toastText) {
        setWhisperToast(toastText);
        window.setTimeout(() => setWhisperToast(null), 4200);
      }
    });
    return () => unsub();
  }, [patientId]);

  // Cleanup any in-flight stream on unmount.
  useEffect(() => () => streamAbortRef.current?.abort(), []);

  const fetchResonance = useCallback(async () => {
    try {
      const hasEmbedding =
        Array.isArray(scene?.embedding) && scene.embedding.length > 0;
      // The camera flow doesn't run the full pipeline, so it never produces
      // an embedding. The backend will derive one from `transcript` when the
      // embedding is empty — which lights up the resonance count without us
      // having to spin up the full ADK pipeline on every memory.
      const transcript =
        typeof scene?.transcript === "string" ? scene.transcript : undefined;
      const res = await fetch(`${BACKEND}/memory/resonance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedding: hasEmbedding ? scene.embedding : [],
          transcript: hasEmbedding ? undefined : transcript,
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

  // Auto-start the journal stream once the opening audio has had a moment to
  // breathe. The narration card is already on screen so it carries the silence.
  useEffect(() => {
    if (journalStartedRef.current) return;
    journalStartedRef.current = true;
    const t = setTimeout(() => {
      void streamJournal("English");
      void fetchResonance();
    }, 4200);
    return () => clearTimeout(t);
  }, [streamJournal, fetchResonance]);

  const changeLanguage = useCallback(
    (lang: Language) => {
      setLanguage(lang);
      void streamJournal(lang);
    },
    [streamJournal]
  );

  return (
    <div className="elr-scene" aria-live="polite">
      <div className="elr-meta">
        <h2 className="elr-meta-era">{era}</h2>
        <p className="elr-meta-location">{location}</p>
      </div>

      <section className="elr-narration" aria-label="What Eleanor remembers">
        <div className="elr-narration-eyebrow">In Eleanor's voice</div>
        <p className="elr-narration-text">{narration}</p>
      </section>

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

      {whisperToast ? <div className="elr-whisper-toast">{whisperToast}</div> : null}
    </div>
  );
}
