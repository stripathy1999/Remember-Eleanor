import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref, type Database } from "firebase/database";
import { getDb, isFirebaseReady } from "./firebase";
import "./CaregiverDashboard.css";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;
const PATIENT_ID =
  (import.meta.env.VITE_DEMO_PATIENT_ID as string | undefined) || "eleanor-park-demo";

type Emotion =
  | "joyful"
  | "smiling"
  | "neutral"
  | "confused"
  | "tearful"
  | "distressed"
  | "engaged"
  | "not_visible";

const EMOJI: Record<Emotion, string> = {
  joyful: "😊",
  smiling: "🙂",
  neutral: "😐",
  confused: "😕",
  tearful: "😢",
  distressed: "😰",
  engaged: "🤔",
  not_visible: "👁️",
};

const POSITIVE: ReadonlySet<Emotion> = new Set<Emotion>(["joyful", "smiling"]);

interface FbEmotion {
  emotion: Emotion;
  confidence?: number;
  detail?: string;
  sessionId?: string;
  timestamp: string;
}

interface FbAlert {
  type?: string;
  reason?: string;
  detail?: string;
  sessionId?: string;
  timestamp: string;
}

interface FbJournal {
  summary: string;
  smileCount?: number;
  memoryTitle?: string;
  memoryDecade?: string;
  shareToken?: string;
  date: string;
}

function emojiFor(e: string | undefined): string {
  if (!e) return "⏳";
  return EMOJI[e as Emotion] ?? "·";
}

function asSortedArray<T extends { timestamp?: string; date?: string }>(
  raw: Record<string, T> | null
): T[] {
  if (!raw) return [];
  return Object.values(raw)
    .filter((x) => x && (typeof x.timestamp === "string" || typeof x.date === "string"))
    .sort((a, b) => {
      const aT = Date.parse(a.timestamp ?? a.date ?? "");
      const bT = Date.parse(b.timestamp ?? b.date ?? "");
      return aT - bT;
    });
}

export default function CaregiverDashboard() {
  // Bind one Hannah session to the calendar day so a refresh during the demo
  // doesn't fragment the audit trail. Patient sessions are still per-mount
  // (they pass their own sessionId on every emotion/whisper write).
  const [sessionId] = useState<string>(
    () => `hannah_${new Date().toISOString().slice(0, 10)}`
  );

  const [firebaseReady] = useState<boolean>(() => isFirebaseReady());
  const [emotions, setEmotions] = useState<FbEmotion[]>([]);
  const [alerts, setAlerts] = useState<FbAlert[]>([]);
  const [journal, setJournal] = useState<FbJournal[]>([]);
  const [whisper, setWhisper] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const [whisperFlash, setWhisperFlash] = useState<string | null>(null);
  const [moment, setMoment] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dbRef = useRef<Database | null>(null);

  // Subscribe to Firebase nodes for this patient. Unsubs cleanly on unmount.
  useEffect(() => {
    if (!firebaseReady) return;
    const db = getDb();
    if (!db) return;
    dbRef.current = db;

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onValue(ref(db, `sessions/${PATIENT_ID}/emotions`), (snap) => {
        const data = snap.val() as Record<string, FbEmotion> | null;
        const arr = asSortedArray(data) as FbEmotion[];
        setEmotions(arr.slice(-20));
      })
    );

    unsubs.push(
      onValue(ref(db, `alerts/${PATIENT_ID}`), (snap) => {
        const data = snap.val() as Record<string, FbAlert> | null;
        const arr = asSortedArray(data) as FbAlert[];
        setAlerts(arr.slice(-10));
      })
    );

    unsubs.push(
      onValue(ref(db, `journal/${PATIENT_ID}`), (snap) => {
        const data = snap.val() as Record<string, FbJournal> | null;
        const arr = asSortedArray(data) as FbJournal[];
        setJournal(arr.slice(-10).reverse());
      })
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseReady]);

  // 5s ticker so the "live alert" window is reactive without re-subscribing.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    []
  );

  const sendWhisper = useCallback(async () => {
    const text = whisper.trim();
    if (!text || sending) return;
    setSending(true);
    setWhisperFlash(null);
    try {
      const res = await fetch(`${BACKEND}/session/whisper`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          patientId: PATIENT_ID,
          message: text,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `whisper failed (${res.status})`);
      }
      setWhisper("");
      setWhisperFlash("✓ Whisper sent — Eleanor will hear it in her younger voice");
    } catch (err) {
      setWhisperFlash(
        err instanceof Error ? `Could not send: ${err.message}` : "Could not send whisper"
      );
    } finally {
      setSending(false);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setWhisperFlash(null), 4000);
    }
  }, [whisper, sending, sessionId]);

  const captureMoment = useCallback(async () => {
    setMoment("Capturing…");
    try {
      const res = await fetch(`${BACKEND}/session/capture-moment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          patientId: PATIENT_ID,
          memoryData: {
            transcript: "Oakland Public Library, October 1985 — the catalog forger memory.",
            locationType: "library_interior",
            decade: "1980s",
          },
        }),
      });
      const data = (await res.json()) as { ok?: boolean; shareLink?: string; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `capture-moment failed (${res.status})`);
      }
      setMoment(
        data.shareLink ? `Saved. Family link: ${data.shareLink}` : "Saved to family journal."
      );
    } catch (err) {
      setMoment(err instanceof Error ? `Save failed: ${err.message}` : "Save failed.");
    } finally {
      window.setTimeout(() => setMoment(null), 6000);
    }
  }, [sessionId]);

  const latest = emotions[emotions.length - 1] ?? null;
  const smileCount = useMemo(
    () => emotions.filter((e) => POSITIVE.has(e.emotion)).length,
    [emotions]
  );

  // An alert is "live" if it landed in the last 60s.
  const liveAlert = useMemo(() => {
    if (!alerts.length) return null;
    const last = alerts[alerts.length - 1];
    if (!last) return null;
    const age = now - Date.parse(last.timestamp);
    return age < 60_000 ? last : null;
  }, [alerts, now]);

  const onWhisperKey = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !sending) {
        e.preventDefault();
        void sendWhisper();
      }
    },
    [sendWhisper, sending]
  );

  return (
    <div className="hannah-page">
      <div className="hannah-header">
        <div>
          <div className="hannah-eyebrow">CARENETWORK · LIVE</div>
          <div className="hannah-title">Hannah watching Eleanor</div>
          <div className="hannah-sub">{PATIENT_ID}</div>
        </div>
        <div className="hannah-status">
          <span
            className="hannah-dot"
            data-state={liveAlert ? "alert" : firebaseReady ? "ok" : "offline"}
            aria-hidden
          />
          <span className="hannah-status-label">
            {liveAlert ? "needs attention" : firebaseReady ? "live" : "offline"}
          </span>
        </div>
      </div>

      {!firebaseReady ? (
        <div className="hannah-card hannah-card-warn">
          <strong>Firebase not configured.</strong> The dashboard will populate once
          Member B drops the service-account JSON and database URL into the manifest. Whisper
          and capture-moment buttons still hit the backend; they just won't echo through Realtime
          DB until then.
        </div>
      ) : null}

      <div className="hannah-card hannah-emo">
        <div className="hannah-emo-emoji">{emojiFor(latest?.emotion)}</div>
        <div className="hannah-emo-detail">
          {latest?.detail || "Waiting for the session to begin…"}
        </div>
        {latest?.timestamp ? (
          <div className="hannah-emo-time">
            {new Date(latest.timestamp).toLocaleTimeString()} ·{" "}
            {Math.round((latest.confidence ?? 0) * 100)}% confidence
          </div>
        ) : null}
      </div>

      {liveAlert ? (
        <div className="hannah-alert" role="alert">
          <span className="hannah-alert-icon">⚠</span>
          <div>
            <div className="hannah-alert-reason">
              {liveAlert.reason || "Eleanor may need attention"}
            </div>
            {liveAlert.detail ? (
              <div className="hannah-alert-detail">{liveAlert.detail}</div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="hannah-stats">
        <div className="hannah-stat">
          <div className="hannah-stat-num">{smileCount}</div>
          <div className="hannah-stat-label">Smiles this session</div>
        </div>
        <div className="hannah-stat">
          <div className="hannah-stat-num">{emotions.length}</div>
          <div className="hannah-stat-label">Moments captured</div>
        </div>
      </div>

      <div className="hannah-card">
        <div className="hannah-section-title">Emotional journey</div>
        <div className="hannah-emoji-row">
          {emotions.length === 0 ? (
            <span className="hannah-muted">Session not started.</span>
          ) : (
            emotions.map((e, i) => (
              <span
                key={`${e.timestamp}-${i}`}
                className="hannah-emoji-chip"
                title={`${e.detail ?? e.emotion} — ${new Date(e.timestamp).toLocaleTimeString()}`}
              >
                {emojiFor(e.emotion)}
              </span>
            ))
          )}
        </div>
      </div>

      <div className="hannah-card hannah-whisper">
        <div className="hannah-section-title">
          Whisper to Mom
          <span className="hannah-section-note">
            She'll hear it in Eleanor's younger voice
          </span>
        </div>
        <div className="hannah-whisper-row">
          <input
            type="text"
            className="hannah-input"
            value={whisper}
            onChange={(e) => setWhisper(e.target.value)}
            onKeyDown={onWhisperKey}
            placeholder="Type a gentle hint…"
            disabled={sending}
            maxLength={240}
          />
          <button
            type="button"
            className="hannah-btn"
            onClick={() => void sendWhisper()}
            disabled={sending || whisper.trim().length === 0}
          >
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
        {whisperFlash ? <div className="hannah-flash">{whisperFlash}</div> : null}
      </div>

      <button type="button" className="hannah-capture" onClick={() => void captureMoment()}>
        Save this moment to family journal
      </button>
      {moment ? <div className="hannah-flash hannah-flash-quiet">{moment}</div> : null}

      {journal.length > 0 ? (
        <div className="hannah-card hannah-journal">
          <div className="hannah-section-title">Family journal</div>
          {journal.map((entry, i) => (
            <article className="hannah-entry" key={`${entry.shareToken ?? entry.date}-${i}`}>
              <header className="hannah-entry-meta">
                <span>{new Date(entry.date).toLocaleDateString()}</span>
                <span>·</span>
                <span>{entry.smileCount ?? 0} 😊</span>
                {entry.memoryTitle ? (
                  <>
                    <span>·</span>
                    <span className="hannah-entry-title">{entry.memoryTitle}</span>
                  </>
                ) : null}
              </header>
              <p className="hannah-entry-text">{entry.summary}</p>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
