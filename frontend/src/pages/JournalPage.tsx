import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { AdvancedImage } from '@cloudinary/react';
import { sepia, vignette } from '@cloudinary/url-gen/actions/effect';
import { cld } from '../cloudinary/config';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;

interface JournalResponse {
  narrative?: string;
  coverImageUrl?: string;
  coverPublicId?: string;
}

interface SimilarMemory {
  rawTranscript?: string;
}

export default function JournalPage() {
  const { memoryId } = useParams();
  const [journal, setJournal] = useState<JournalResponse | null>(null);
  const [similar, setSimilar] = useState<SimilarMemory[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!memoryId || !BACKEND_URL) return;

    axios
      .post(`${BACKEND_URL}/journal/generate`, { memoryId, userId: memoryId })
      .then((response) => setJournal(response.data ?? {}))
      .catch((requestError) => {
        console.error(requestError);
        setError('Unable to generate journal right now.');
        setJournal({});
      });

    axios
      .get(`${BACKEND_URL}/memory/similar/${memoryId}`)
      .then((response) => setSimilar(response.data?.similar ?? []))
      .catch((requestError) => {
        console.error(requestError);
      });
  }, [memoryId]);

  const directCoverUrl = journal?.coverImageUrl;
  const coverImage = useMemo(() => {
    if (directCoverUrl) return null;
    if (!cld) return null;
    const publicId = journal?.coverPublicId || 'memoryquest/covers/default';
    return cld.image(publicId).effect(sepia().level(50)).effect(vignette());
  }, [directCoverUrl, journal?.coverPublicId]);

  if (!BACKEND_URL) {
    return (
      <div style={{ textAlign: 'center', marginTop: '30vh' }}>
        Set VITE_BACKEND_URL first.
      </div>
    );
  }

  if (!journal) {
    return (
      <div style={{ textAlign: 'center', marginTop: '30vh' }}>
        Generating your journal...
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 700, margin: '60px auto', padding: '0 24px' }}>
      <h1>Your Memory Journal</h1>
      {directCoverUrl ? (
        <img
          src={directCoverUrl}
          alt="Memory journal cover"
          style={{ width: '100%', borderRadius: 12, margin: '20px 0 24px' }}
        />
      ) : coverImage ? (
        <AdvancedImage
          cldImg={coverImage}
          style={{ width: '100%', borderRadius: 12, margin: '20px 0 24px' }}
        />
      ) : (
        <p style={{ color: '#7f89aa', margin: '20px 0 24px' }}>
          Set VITE_CLOUDINARY_CLOUD_NAME to show the journal cover image.
        </p>
      )}

      <p style={{ fontSize: 17, lineHeight: 1.85, color: '#d4dbf3', fontStyle: 'italic' }}>
        {journal.narrative ?? 'No narrative returned from backend yet.'}
      </p>

      {error && <p style={{ color: '#f87171' }}>{error}</p>}

      {similar.length > 0 && (
        <div style={{ marginTop: 36 }}>
          <h3>Others remembered similar places:</h3>
          {similar.map((memory, index) => (
            <p key={`${memory.rawTranscript ?? 'memory'}-${index}`} style={{ color: '#95a1c7' }}>
              "{(memory.rawTranscript ?? '').slice(0, 90)}..."
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
