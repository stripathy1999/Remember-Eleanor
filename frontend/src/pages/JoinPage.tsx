import { Link, useParams } from 'react-router-dom';

export default function JoinPage() {
  const { memoryId } = useParams();
  const query = new URLSearchParams(window.location.search);
  const joinUrl = decodeURIComponent(query.get('url') ?? '');

  return (
    <div style={{ maxWidth: 620, margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
      <h1>Your world is ready.</h1>
      <p>Click below to step back into your memory.</p>

      <a
        href={joinUrl || '#'}
        target="_blank"
        rel="noreferrer"
        style={{
          display: 'block',
          marginTop: 28,
          padding: '18px 36px',
          background: '#ff6b35',
          color: '#fff',
          borderRadius: 10,
          fontSize: 18,
          textDecoration: 'none',
        }}
      >
        Enter Memory World
      </a>

      <p style={{ marginTop: 18, color: '#98a1bf' }}>
        After exploring, return for your memory journal.
      </p>

      <Link to={`/journal/${memoryId ?? ''}`} style={{ color: '#2dd4bf' }}>
        View My Journal
      </Link>
    </div>
  );
}
