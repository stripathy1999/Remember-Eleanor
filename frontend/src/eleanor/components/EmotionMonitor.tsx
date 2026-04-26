import { useEffect, useRef } from "react";

const BACKEND = import.meta.env.VITE_BACKEND_URL as string;
const ENABLED = (import.meta.env.VITE_EMOTION_ENABLED as string | undefined) === "1";
const INTERVAL_MS = Number(
  (import.meta.env.VITE_EMOTION_INTERVAL_MS as string | undefined) ?? "10000"
);

interface EmotionMonitorProps {
  sessionId: string;
  patientId: string;
}

/**
 * Hidden front-camera feed that samples a frame every VITE_EMOTION_INTERVAL_MS
 * and posts it to /session/emotion. Off by default — flip VITE_EMOTION_ENABLED=1
 * (or wire a caregiver-side toggle later) to start it. Fails silently if the
 * camera is denied; the rest of Eleanor's session keeps working.
 */
export default function EmotionMonitor({ sessionId, patientId }: EmotionMonitorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ENABLED) return;
    let cancelled = false;
    let stream: MediaStream | null = null;

    const captureFrame = async () => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0);
      const base64 = canvas.toDataURL("image/jpeg", 0.5).split(",")[1] ?? "";
      try {
        await fetch(`${BACKEND}/session/emotion`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frameBase64: base64,
            sessionId,
            patientId,
            timestamp: new Date().toISOString(),
          }),
        });
      } catch {
        // Non-fatal: emotion telemetry is a soft signal.
      }
    };

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        // Give the camera a moment to expose / focus before the first frame.
        startTimerRef.current = setTimeout(() => {
          intervalRef.current = setInterval(captureFrame, INTERVAL_MS);
        }, 3000);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn("[EmotionMonitor] camera unavailable, skipping", err);
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (startTimerRef.current) clearTimeout(startTimerRef.current);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [sessionId, patientId]);

  if (!ENABLED) return null;

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      style={{
        position: "fixed",
        bottom: 0,
        right: 0,
        width: 1,
        height: 1,
        opacity: 0,
        pointerEvents: "none",
      }}
    />
  );
}
