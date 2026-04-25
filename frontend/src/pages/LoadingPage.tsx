import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const MESSAGES = [
  'Reading your memory...',
  'Building the scene...',
  'Placing the people you knew...',
  'Turning on the lights...',
  'Almost ready...',
];

export default function LoadingPage() {
  const { memoryId } = useParams();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!memoryId) {
      setError('Missing memory id.');
      return;
    }
    if (!BACKEND_URL) {
      setError('Missing VITE_BACKEND_URL environment variable.');
      return;
    }

    const interval = setInterval(() => {
      setIndex((previous) => (previous + 1) % MESSAGES.length);
    }, 2400);

    axios
      .post(`${BACKEND_URL}/memory/generate-world`, { memoryId })
      .then(({ data }) => {
        const joinUrl = encodeURIComponent(data?.joinUrl ?? '');
        navigate(`/join/${memoryId}?url=${joinUrl}`);
      })
      .catch((requestError) => {
        console.error(requestError);
        setError('World generation failed. Please try your memory submission again.');
      })
      .finally(() => {
        clearInterval(interval);
      });

    return () => clearInterval(interval);
  }, [memoryId, navigate]);

  return (
    <div style={{ textAlign: 'center', marginTop: '30vh', padding: '0 24px' }}>
      <div style={{ fontSize: 48 }}>⌛</div>
      <h2 style={{ marginTop: 20 }}>{MESSAGES[index]}</h2>
      {error && <p style={{ color: '#f87171' }}>{error}</p>}
    </div>
  );
}
