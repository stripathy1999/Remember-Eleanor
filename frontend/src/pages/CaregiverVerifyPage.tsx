import { Component, useEffect, useState, useCallback, type ReactNode } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const WORLD_ID_APP_ID = import.meta.env.VITE_WORLD_ID_APP_ID as string | undefined;

class WidgetErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function WorldIdWidget({ onVerified }: { onVerified: () => void }) {
  const [Widget, setWidget] = useState<any>(null);
  const [orbPreset, setOrbPreset] = useState<any>(null);
  const [rpContext, setRpContext] = useState<any>(null);
  const [open, setOpen] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    import('@worldcoin/idkit')
      .then((mod) => {
        setWidget(() => mod.IDKitRequestWidget);
        if (mod.orbLegacy) setOrbPreset(() => mod.orbLegacy);
      })
      .catch((err) => {
        console.error('Failed to load World ID widget:', err);
        setLoadError(
          'World ID widget could not load. Use "Demo: Skip Verification" below, or try in a Chromium browser.'
        );
      });
  }, []);

  useEffect(() => {
    if (!BACKEND_URL) return;
    axios
      .get(`${BACKEND_URL}/verify/caregiver/init`)
      .then(({ data }) => setRpContext(data?.rp_context))
      .catch((err) => {
        console.error('Failed to fetch RP context:', err);
        setLoadError('Could not reach backend for verification. Use Demo skip below.');
      });
  }, []);

  const handleVerify = useCallback(
    async (result: any) => {
      if (!BACKEND_URL || !rpContext) return;
      const response = await fetch(`${BACKEND_URL}/verify/caregiver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rp_id: rpContext.rp_id,
          idkitResponse: result,
          userId: `caregiver_${Date.now()}`,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || 'Backend verification failed');
      }

      const data = await response.json();
      if (!data?.verified) throw new Error('Proof rejected');
    },
    [rpContext]
  );

  if (loadError) {
    return <p style={{ color: '#fbbf24', marginTop: 16 }}>{loadError}</p>;
  }

  if (!Widget || !rpContext) {
    return <p style={{ color: '#a8b0cb', marginTop: 16 }}>Loading World ID...</p>;
  }

  return (
    <Widget
      open={open}
      onOpenChange={setOpen}
      app_id={WORLD_ID_APP_ID}
      action="memoryquest-caregiver-access"
      rp_context={rpContext}
      allow_legacy_proofs
      environment="staging"
      {...(orbPreset ? { preset: orbPreset({ signal: 'caregiver-signup' }) } : {})}
      handleVerify={handleVerify}
      onSuccess={onVerified}
      onError={(e: any) => console.error('World ID error:', e)}
    />
  );
}

export default function CaregiverVerifyPage() {
  const navigate = useNavigate();
  const [showWidget, setShowWidget] = useState(false);
  const [demoVerified, setDemoVerified] = useState(false);

  const handleDemoVerify = async () => {
    if (!BACKEND_URL) return;
    try {
      await axios.post(`${BACKEND_URL}/verify/caregiver`, {
        userId: `caregiver_${Date.now()}`,
        proof: { demo: true },
      });
      setDemoVerified(true);
      setTimeout(() => navigate('/caregiver-dashboard'), 1500);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ maxWidth: 500, margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Caregiver Access</h1>
      <p style={{ color: '#94a3b8', lineHeight: 1.6 }}>
        Patient memory data is sensitive. Verify caregiver identity with World ID — an anonymous
        proof-of-human credential that protects privacy.
      </p>

      {!demoVerified ? (
        <>
          <button
            type="button"
            onClick={() => setShowWidget(true)}
            style={{
              marginTop: 26,
              fontSize: 16,
              padding: '14px 30px',
              border: 0,
              borderRadius: 10,
              background: '#2563eb',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            Verify with World ID
          </button>

          <p style={{ marginTop: 20, color: '#64748b', fontSize: 13 }}>
            For testing, use the{' '}
            <a
              href="https://simulator.worldcoin.org/"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#60a5fa' }}
            >
              World ID Simulator
            </a>{' '}
            (set environment to staging)
          </p>

          <button
            type="button"
            onClick={handleDemoVerify}
            style={{
              marginTop: 16,
              fontSize: 14,
              padding: '10px 22px',
              border: '1px solid #334155',
              borderRadius: 10,
              background: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
            }}
          >
            Demo: Skip Verification
          </button>

          {showWidget && (
            <WidgetErrorBoundary
              fallback={
                <p style={{ color: '#fbbf24', marginTop: 16 }}>
                  World ID widget requires WASM support. Use "Demo: Skip Verification" for testing.
                </p>
              }
            >
              <WorldIdWidget onVerified={() => navigate('/caregiver-dashboard')} />
            </WidgetErrorBoundary>
          )}
        </>
      ) : (
        <div style={{ marginTop: 30 }}>
          <p style={{ color: '#2dd4bf', fontSize: 18 }}>Verified. Redirecting to dashboard...</p>
        </div>
      )}
    </div>
  );
}
