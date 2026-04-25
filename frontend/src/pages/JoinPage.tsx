import { Link, useParams, useSearchParams } from 'react-router-dom';

export default function JoinPage() {
  const { memoryId } = useParams();
  const [params] = useSearchParams();
  const joinUrl = params.get('url') ?? '';
  const robloxOk = params.get('robloxOk') === 'true';

  return (
    <div style={{ maxWidth: 700, margin: '60px auto', textAlign: 'center', padding: '0 24px' }}>
      <h1>Your world is ready.</h1>

      {robloxOk ? (
        <p>Your memory has been built inside Roblox. Click below to step in.</p>
      ) : (
        <p style={{ color: '#fbbf24' }}>
          The Roblox game server isn't running right now, but your memory scene and Lua code
          were generated successfully. Open Roblox Studio, paste the Lua code in the Command
          Bar, and press Enter to build the world manually.
        </p>
      )}

      <a
        href={joinUrl || '#'}
        target="_blank"
        rel="noreferrer"
        style={{
          display: 'inline-block',
          marginTop: 28,
          padding: '18px 36px',
          background: '#ff6b35',
          color: '#fff',
          borderRadius: 10,
          fontSize: 18,
          textDecoration: 'none',
        }}
      >
        Open Roblox Game
      </a>

      <div style={{ marginTop: 28, textAlign: 'left' }}>
        <h3>What was generated:</h3>
        <ul style={{ color: '#a8b0cb', lineHeight: 1.8 }}>
          <li>Scene JSON extracted from your memory transcript (via Gemma 4)</li>
          <li>Roblox Lua code to build the 3D environment</li>
          <li>Memory embedding for similar-memory search</li>
        </ul>
      </div>

      <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 24 }}>
        <Link
          to={`/journal/${memoryId ?? ''}`}
          style={{
            padding: '12px 24px',
            background: '#2dd4bf',
            color: '#0f1422',
            borderRadius: 10,
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          View My Journal
        </Link>
      </div>
    </div>
  );
}
