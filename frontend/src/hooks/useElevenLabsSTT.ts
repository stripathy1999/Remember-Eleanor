import { useState, useRef, useCallback } from 'react';

export function useElevenLabsSTT(apiKey: string | undefined) {
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    chunks.current = [];
    recorder.ondataavailable = (e) => chunks.current.push(e.data);
    recorder.start();
    mediaRecorder.current = recorder;
    setRecording(true);
  }, []);

  const stop = useCallback(() => {
    if (!mediaRecorder.current) return;

    mediaRecorder.current.onstop = async () => {
      const blob = new Blob(chunks.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('file', blob, 'recording.webm');
      formData.append('model_id', 'scribe_v1');

      try {
        const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
          method: 'POST',
          headers: { 'xi-api-key': apiKey ?? '' },
          body: formData,
        });
        const data = await res.json();
        setTranscript(data.text ?? '');
      } catch (err) {
        console.error('STT error:', err);
      }
    };

    mediaRecorder.current.stop();
    setRecording(false);
  }, [apiKey]);

  const reset = useCallback(() => setTranscript(''), []);

  return { transcript, recording, start, stop, reset };
}
