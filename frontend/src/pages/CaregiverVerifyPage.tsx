import { useEffect, useState } from 'react';
import { IDKitRequestWidget, orbLegacy, type IDKitResult, type RpContext } from '@worldcoin/idkit';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const WORLD_ID_APP_ID = import.meta.env.VITE_WORLD_ID_APP_ID as `app_${string}` | undefined;

async function fetchRpContext(): Promise<RpContext> {
  if (BACKEND_URL) {
    try {
      const { data } = await axios.get(`${BACKEND_URL}/verify/caregiver/init`);
      if (data?.rp_context) return data.rp_context as RpContext;
    } catch (error) {
      console.warn('Backend rp_context unavailable, using local placeholder.', error);
    }
  }

  const now = Math.floor(Date.now() / 1000);
  return {
    rp_id: 'rp_memoryquest_placeholder',
    nonce: `nonce_${now}_${Math.random().toString(36).slice(2, 10)}`,
    created_at: now,
    expires_at: now + 600,
    signature: 'backend-signed-rp-context-required',
  };
}

export default function CaregiverVerifyPage() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [rpContext, setRpContext] = useState<RpContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  useEffect(() => {
    if (!open || rpContext) return;
    setLoadingContext(true);
    fetchRpContext()
      .then(setRpContext)
      .finally(() => setLoadingContext(false));
  }, [open, rpContext]);

  const verify = () => {
    if (!WORLD_ID_APP_ID) {
      setVerifyError('Missing VITE_WORLD_ID_APP_ID in frontend .env');
      return;
    }
    if (!BACKEND_URL) {
      setVerifyError('Missing VITE_BACKEND_URL in frontend .env');
      return;
    }
    setVerifyError('');
    setRpContext(null);
    setOpen(true);
  };

  return (
    <div style={{ maxWidth: 500, margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
      <h1>Caregiver Access</h1>
      <p>Patient memory data is sensitive. Verify caregiver identity with World ID.</p>
      <p style={{ marginTop: 12, color: '#95a1c7', fontSize: 13 }}>
        Scan the QR code with the World App on your phone to complete verification.
        <br />
        For testing, use the{' '}
        <a
          href="https://simulator.worldcoin.org/"
          target="_blank"
          rel="noreferrer"
          style={{ color: '#60a5fa' }}
        >
          World ID Simulator
        </a>
        .
      </p>
      <button
        type="button"
        onClick={verify}
        disabled={loadingContext}
        style={{
          marginTop: 26,
          fontSize: 16,
          padding: '14px 30px',
          border: 0,
          borderRadius: 10,
          background: '#2563eb',
          color: '#fff',
          cursor: loadingContext ? 'wait' : 'pointer',
          opacity: loadingContext ? 0.7 : 1,
        }}
      >
        {loadingContext ? 'Preparing verification...' : 'Verify with World ID'}
      </button>

      {verifyError && <p style={{ color: '#f87171', marginTop: 14 }}>{verifyError}</p>}

      {WORLD_ID_APP_ID && BACKEND_URL && rpContext && (
        <IDKitRequestWidget
          open={open}
          onOpenChange={setOpen}
          app_id={WORLD_ID_APP_ID}
          action="memoryquest-caregiver-access"
          rp_context={rpContext}
          allow_legacy_proofs
          environment="staging"
          preset={orbLegacy({ signal: 'caregiver-signup' })}
          onSuccess={() => {
            navigate('/caregiver-dashboard');
          }}
          handleVerify={async (result: IDKitResult) => {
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
              throw new Error('Backend caregiver verification failed');
            }

            const data = await response.json();
            if (!data?.verified) {
              throw new Error('World ID proof rejected by backend');
            }
          }}
          onError={(errorCode) => {
            console.error('World ID flow failed', errorCode);
            setVerifyError(`World ID error: ${String(errorCode)}`);
          }}
        />
      )}
    </div>
  );
}
