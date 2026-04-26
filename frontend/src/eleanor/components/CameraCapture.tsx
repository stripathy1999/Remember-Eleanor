import { useCallback, useEffect, useRef, useState } from "react";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;

export interface AnalyzedScene {
  // /memory/analyze-photo composes some of these; /memory/demo-seed +
  // /memory/transcribe compose the others. Components should treat each as
  // optional and prefer whichever is populated.
  era?: string;
  location?: string;
  decade?: string;
  city?: string;
  country?: string;
  locationType?: string;
  emotionalTone?: string;
  lighting?: string;
  characters?: string[];
  people?: Array<{ name?: string; role?: string; description?: string }>;
  artifacts?: string[];
  objects?: string[];
  era_details?: string[];
  embedding?: number[];
  // 3-sentence first-person recollection produced by Gemini Vision /
  // MemoryParser. Replaces the old cognitive_engagement / eleanor_lesson_speech
  // / puzzle schema.
  eleanor_narration?: string;
  transcript?: string;
  [k: string]: unknown;
}

type CameraMode = "idle" | "camera" | "analyzing" | "done" | "error";

interface CameraCaptureProps {
  onSceneGenerated: (scene: AnalyzedScene) => void;
}

export default function CameraCapture({ onSceneGenerated }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState<CameraMode>("idle");
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => stopStream, [stopStream]);

  const startCamera = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Your browser does not expose a camera API. Try Chrome or Safari and reload."
      );
      setMode("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setMode("camera");
    } catch (err) {
      console.warn("[CameraCapture] getUserMedia failed", err);
      setError(
        "Camera access was blocked. Click the camera icon in the address bar, allow it for this site, then try again."
      );
      setMode("error");
    }
  }, []);

  const capture = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) {
      setError("The camera hasn't warmed up yet — give it a second and try again.");
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Could not draw to canvas. Reload and try again.");
      return;
    }
    ctx.drawImage(video, 0, 0);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setPreview(dataUrl);
    setMode("analyzing");
    stopStream();

    const base64 = dataUrl.split(",")[1] ?? "";
    try {
      const res = await fetch(`${BACKEND}/memory/analyze-photo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoBase64: base64, mimeType: "image/jpeg" }),
      });
      const data = (await res.json()) as { ok?: boolean; scene?: AnalyzedScene; error?: string };
      if (!res.ok || !data.ok || !data.scene) {
        throw new Error(data.error ?? `analyze-photo returned ${res.status}`);
      }
      setMode("done");
      onSceneGenerated(data.scene);
    } catch (err) {
      console.warn("[CameraCapture] analyze-photo failed", err);
      setError(
        err instanceof Error
          ? `Gemini Vision could not read this photo: ${err.message}`
          : "Something went wrong analysing the photo."
      );
      setMode("error");
    }
  }, [onSceneGenerated, stopStream]);

  const reset = useCallback(() => {
    setPreview(null);
    setError(null);
    setMode("idle");
  }, []);

  return (
    <div style={s.wrap}>
      <h2 style={s.heading}>Eleanor's Memory Camera</h2>
      <p style={s.sub}>
        Hold an old photograph up to your camera, then click Capture. We'll bring the room back.
      </p>

      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ ...s.video, display: mode === "camera" ? "block" : "none" }}
      />
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {preview && mode !== "camera" ? (
        <img src={preview} style={s.preview} alt="Captured photograph" />
      ) : null}

      {mode === "idle" ? (
        <button type="button" onClick={startCamera} style={s.btnPrimary}>
          Open the camera
        </button>
      ) : null}

      {mode === "camera" ? (
        <button type="button" onClick={capture} style={s.btnCapture}>
          Capture this memory
        </button>
      ) : null}

      {mode === "analyzing" ? (
        <div style={s.analyzing}>Gemini is reading your memory…</div>
      ) : null}

      {mode === "error" && error ? (
        <div style={s.errorBox}>
          <p style={s.errorText}>{error}</p>
          <button type="button" onClick={reset} style={s.btnSecondary}>
            Try again
          </button>
        </div>
      ) : null}

      {mode === "done" ? (
        <div style={s.analyzing}>Memory loaded. Walking you in…</div>
      ) : null}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrap: { textAlign: "center", padding: "32px 16px" },
  heading: {
    fontFamily: "'Playfair Display', Georgia, serif",
    fontSize: 32,
    color: "#2d1b0e",
    marginBottom: 12,
  },
  sub: { color: "#5c3d2e", fontSize: 16, marginBottom: 28 },
  video: {
    width: "100%",
    maxWidth: 600,
    borderRadius: 12,
    border: "3px solid #c9a84c",
    margin: "0 auto 20px",
  },
  preview: {
    width: 280,
    borderRadius: 8,
    margin: "0 auto 20px",
    display: "block",
    border: "2px solid #c9a84c",
    opacity: 0.85,
  },
  btnPrimary: {
    background: "#2d1b0e",
    color: "#f5f0e8",
    border: "none",
    padding: "16px 32px",
    borderRadius: 8,
    fontSize: 18,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  btnCapture: {
    background: "#8b3a2a",
    color: "white",
    border: "none",
    padding: "16px 32px",
    borderRadius: 8,
    fontSize: 18,
    cursor: "pointer",
    display: "block",
    margin: "20px auto 0",
    fontFamily: "inherit",
  },
  btnSecondary: {
    background: "transparent",
    color: "#2d1b0e",
    border: "2px solid #2d1b0e",
    padding: "12px 24px",
    borderRadius: 8,
    fontSize: 16,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  analyzing: {
    color: "#8b6f3a",
    fontSize: 18,
    fontStyle: "italic",
    marginTop: 20,
  },
  errorBox: {
    maxWidth: 520,
    margin: "20px auto 0",
    padding: 20,
    background: "#f8e8d8",
    border: "1px solid #c9a84c",
    borderRadius: 8,
    textAlign: "center",
  },
  errorText: { color: "#5c3d2e", fontSize: 15, marginBottom: 16 },
};
