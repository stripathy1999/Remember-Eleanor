import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { UploadWidget } from '../cloudinary/UploadWidget';
import type { CloudinaryUploadResult } from '../cloudinary/UploadWidget';
import { useElevenLabsSTT } from '../hooks/useElevenLabsSTT';
import { useKeystrokeCadence } from '../hooks/useKeystrokeCadence';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const ELEVENLABS_KEY = import.meta.env.VITE_ELEVENLABS_KEY as string | undefined;

export default function RecordPage() {
  const navigate = useNavigate();
  const { transcript, recording, start, stop } = useElevenLabsSTT(ELEVENLABS_KEY);
  const { onKeyDown, getEmotion } = useKeystrokeCadence();

  const [typedMemory, setTypedMemory] = useState('');
  const [photoPublicId, setPhotoPublicId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = useMemo(
    () => Boolean((transcript || typedMemory).trim()) && !submitting,
    [submitting, transcript, typedMemory]
  );

  const handleStop = useCallback(async () => {
    stop();

    const fullTranscript = `${transcript} ${typedMemory}`.trim();
    if (!fullTranscript) return;

    if (!BACKEND_URL) {
      setError('Missing VITE_BACKEND_URL environment variable.');
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const response = await axios.post(`${BACKEND_URL}/memory/transcribe`, {
        transcript: fullTranscript,
        userId: `user_${Date.now()}`,
        keystrokeEmotion: getEmotion(),
        photoPublicId,
      });

      const memoryId = response.data?.memoryId as string | undefined;
      if (!memoryId) {
        throw new Error('Backend did not return memoryId.');
      }

      navigate(`/loading/${memoryId}`);
    } catch (requestError) {
      console.error(requestError);
      setError('Unable to submit memory right now. Check backend status and try again.');
    } finally {
      setSubmitting(false);
    }
  }, [getEmotion, navigate, photoPublicId, stop, transcript, typedMemory]);

  const handleRecordButton = useCallback(async () => {
    setError('');
    if (recording) {
      await handleStop();
      return;
    }

    try {
      await start();
    } catch (startError) {
      console.error(startError);
      setError('Microphone access failed. Confirm permissions and ElevenLabs key.');
    }
  }, [handleStop, recording, start]);

  useEffect(() => {
    const onGlobalKeydown = (event: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const focusedInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      if (focusedInput) return;

      if (event.code === 'Space') {
        event.preventDefault();
        void handleRecordButton();
      }
    };

    window.addEventListener('keydown', onGlobalKeydown);
    return () => window.removeEventListener('keydown', onGlobalKeydown);
  }, [handleRecordButton]);

  return (
    <div style={{ maxWidth: 700, margin: '64px auto', padding: '0 24px' }}>
      <h1 style={{ marginBottom: 12 }}>Tell us a memory</h1>
      <p style={{ marginTop: 0, color: '#a8b0cb' }}>
        Describe a place you remember. Use voice, typing, or both.
      </p>

      <p style={{ marginTop: 10, fontSize: 12, color: '#7f89aa' }}>
        Keyboard mode: press <kbd>Space</kbd> to start or stop recording.
      </p>

      <button
        type="button"
        onClick={() => void handleRecordButton()}
        disabled={submitting}
        style={{
          fontSize: 18,
          padding: '14px 26px',
          marginTop: 16,
          border: 0,
          borderRadius: 10,
          color: '#fff',
          background: recording ? '#dc2626' : '#3b82f6',
          cursor: 'pointer',
        }}
      >
        {recording ? 'Stop Recording' : 'Start Speaking'}
      </button>

      {recording && <p style={{ color: '#f97316', marginTop: 10 }}>Recording...</p>}

      {transcript && (
        <div style={{ marginTop: 18, background: '#131925', borderRadius: 10, padding: 16 }}>
          <p style={{ margin: 0, color: '#c8d0eb', fontStyle: 'italic' }}>{transcript}</p>
        </div>
      )}

      <textarea
        placeholder="Or type your memory here..."
        value={typedMemory}
        onChange={(event) => setTypedMemory(event.target.value)}
        onKeyDown={onKeyDown}
        rows={5}
        style={{
          width: '100%',
          marginTop: 18,
          borderRadius: 10,
          border: '1px solid #2b3349',
          padding: 12,
          color: '#ecf1ff',
          background: '#0f1422',
        }}
      />

      <div style={{ marginTop: 20 }}>
        <p style={{ marginBottom: 12 }}>
          Upload an optional old photo for better reconstruction context:
        </p>
        <UploadWidget
          buttonText="Upload Memory Photo"
          onUploadSuccess={(result: CloudinaryUploadResult) => setPhotoPublicId(result.public_id)}
        />
        {photoPublicId && <p style={{ color: '#2dd4bf', marginTop: 8 }}>Photo uploaded.</p>}
      </div>

      {error && <p style={{ marginTop: 14, color: '#f87171' }}>{error}</p>}

      {!recording && canSubmit && (
        <button
          type="button"
          onClick={() => void handleStop()}
          disabled={submitting}
          style={{
            marginTop: 24,
            fontSize: 16,
            padding: '12px 24px',
            border: 0,
            borderRadius: 10,
            color: '#fff',
            background: '#fb923c',
            cursor: 'pointer',
          }}
        >
          {submitting ? 'Building your world...' : 'Build My Memory World'}
        </button>
      )}
    </div>
  );
}
