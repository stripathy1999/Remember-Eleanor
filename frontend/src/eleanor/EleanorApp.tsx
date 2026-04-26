import { useCallback, useState } from "react";
import CameraCapture, { type AnalyzedScene } from "./components/CameraCapture";
import EmotionMonitor from "./components/EmotionMonitor";
import LibraryScene from "./components/LibraryScene";
import "./EleanorApp.css";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;
const PATIENT_ID =
  (import.meta.env.VITE_DEMO_PATIENT_ID as string | undefined) || "eleanor-park-demo";

type Step = "intro" | "camera" | "session" | "loading";

interface DemoSeedResponse {
  ok?: boolean;
  memory?: { scene?: AnalyzedScene };
}

// /memory/transcribe persists the raw transcript + scene the camera produced.
// We don't block the UI on it — the response just gives us an ID we could
// later feed to /memory/generate-world for the full ADK pipeline.
interface TranscribeResponse {
  ok?: boolean;
  memoryId?: string;
}

export default function EleanorApp() {
  const [step, setStep] = useState<Step>("intro");
  const [scene, setScene] = useState<AnalyzedScene | null>(null);
  const [error, setError] = useState<string | null>(null);
  // useState lazy initialiser is allowed to call impure functions like Date.now().
  // It runs exactly once per mount and survives re-renders.
  const [sessionId] = useState<string>(() => `session_${Date.now()}`);

  const handleSceneGenerated = useCallback(async (sceneData: AnalyzedScene) => {
    setError(null);
    // Show the scene immediately — analyze-photo already gave us the full
    // payload Eleanor needs (eleanor_narration, locationType, decade, etc.).
    setScene(sceneData);
    setStep("session");
    // Persist the raw transcript + scene as a Memory in the background so the
    // family journal + resonance index has it. Failures are non-fatal: the
    // demo keeps working even if Mongo is down.
    if (sceneData.transcript) {
      try {
        await fetch(`${BACKEND}/memory/transcribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: sceneData.transcript,
            sceneFromVision: sceneData,
            userId: PATIENT_ID,
            sessionId,
          }),
        }).then((r) => r.json() as Promise<TranscribeResponse>);
      } catch (err) {
        console.warn("[EleanorApp] /memory/transcribe persistence failed", err);
      }
    }
  }, [sessionId]);

  const handleDemoMode = useCallback(async () => {
    setError(null);
    setStep("loading");
    try {
      const res = await fetch(`${BACKEND}/memory/demo-seed`);
      if (!res.ok) throw new Error(`demo-seed returned ${res.status}`);
      const data = (await res.json()) as DemoSeedResponse;
      const seedScene = data.memory?.scene;
      if (!seedScene) throw new Error("demo-seed response missing memory.scene");
      setScene(seedScene);
      setStep("session");
    } catch (err) {
      console.warn("[EleanorApp] demo-seed failed", err);
      setError(
        err instanceof Error
          ? `The demo memory could not load: ${err.message}`
          : "The demo memory could not load."
      );
      setStep("intro");
    }
  }, []);

  const restart = useCallback(() => {
    setScene(null);
    setError(null);
    setStep("intro");
  }, []);

  return (
    <div className="elr-app">
      {step === "session" ? (
        <EmotionMonitor sessionId={sessionId} patientId={PATIENT_ID} />
      ) : null}

      {step === "intro" ? (
        <section className="elr-intro">
          <h1 className="elr-intro-title">
            Remember <em>Eleanor</em>
          </h1>
          <p className="elr-intro-lede">
            Reminiscence therapy for families touched by Alzheimer's. Hold a
            photograph up to your camera. We'll take you back.
          </p>
          <div className="elr-intro-actions">
            <button type="button" className="elr-cta" onClick={() => setStep("camera")}>
              Use your camera
            </button>
            <button
              type="button"
              className="elr-cta elr-cta-ghost"
              onClick={() => void handleDemoMode()}
            >
              Watch Eleanor's demo
            </button>
          </div>
          {error ? <p className="elr-intro-error">{error}</p> : null}
          <blockquote className="elr-intro-quote">
            "Eleanor Park is 78. She has Alzheimer's. She cannot always find the
            words. But she can show you a photograph."
          </blockquote>
        </section>
      ) : null}

      {step === "camera" ? (
        <section className="elr-page">
          <CameraCapture onSceneGenerated={(s) => void handleSceneGenerated(s)} />
          <div className="elr-row-center">
            <button type="button" className="elr-skip" onClick={() => void handleDemoMode()}>
              Skip to Eleanor's demo instead
            </button>
            <button type="button" className="elr-skip" onClick={restart}>
              Back to start
            </button>
          </div>
        </section>
      ) : null}

      {step === "loading" ? (
        <section className="elr-page">
          <div className="elr-loading">Walking back into the library…</div>
        </section>
      ) : null}

      {step === "session" && scene ? (
        <section className="elr-page">
          <LibraryScene scene={scene} sessionId={sessionId} patientId={PATIENT_ID} />
          <div className="elr-row-center">
            <button type="button" className="elr-skip" onClick={restart}>
              End this visit
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
