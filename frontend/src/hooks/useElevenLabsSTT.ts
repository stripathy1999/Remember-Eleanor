import { useCallback, useRef, useState } from 'react';

interface ElevenLabsMessage {
  text?: string;
}

export function useElevenLabsSTT(apiKey?: string) {
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const stop = useCallback(() => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;

    wsRef.current?.close();
    wsRef.current = null;

    setRecording(false);
  }, []);

  const start = useCallback(async () => {
    if (!apiKey) {
      throw new Error('Missing VITE_ELEVENLABS_KEY in environment.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const socket = new WebSocket(
      `wss://api.elevenlabs.io/v1/speech-to-text/stream?xi-api-key=${apiKey}`
    );

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as ElevenLabsMessage;
        if (data.text?.trim()) {
          setTranscript((previous) => `${previous} ${data.text}`.trim());
        }
      } catch (error) {
        console.error('Unable to parse ElevenLabs STT message', error);
      }
    };

    socket.onerror = (event) => {
      console.error('ElevenLabs STT socket error', event);
    };

    socket.onclose = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
    };

    const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    recorder.ondataavailable = (event) => {
      if (socket.readyState === WebSocket.OPEN && event.data.size > 0) {
        socket.send(event.data);
      }
    };

    recorder.start(250);
    wsRef.current = socket;
    mediaRecorderRef.current = recorder;
    setRecording(true);
  }, [apiKey]);

  const reset = useCallback(() => {
    setTranscript('');
  }, []);

  return { transcript, recording, start, stop, reset };
}
