import { useEffect, useState } from 'react';
import { IDKitRequestWidget, orbLegacy, type IDKitResult } from '@worldcoin/idkit';
import type { ComponentProps } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const WORLD_ID_APP_ID = import.meta.env.VITE_WORLD_ID_APP_ID as `app_${string}` | undefined;

type RpContext = ComponentProps<typeof IDKitRequestWidget>['rp_context'];

/**
 * The relying-party context object must be signed by the backend (Member A).
 * In production this comes from `GET /verify/caregiver/init`. For local demo
 * we generate a placeholder per click — World ID will reject it, which is
 * expected until the backend route is live.
 */
async function fetchRpContext(): Promise<RpContext> {
  if (BACKEND_URL) {
    try {
      const { data } = await axios.get(`${BACKEND_URL}/verify/caregiver/init`);
      if (data?.rp_context) return data.rp_context as RpContext;
    } catch (error) {
      console.warn('Backend rp_context endpoint not available, using local placeholder.', error);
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

  useEffect(() => {
    if (!open || rpContext) return;
    setLoadingContext(true);
    fetchRpContext()
      .then(setRpContext)
      .finally(() => setLoadingContext(false));
  }, [open, rpContext]);

  const verify = () => {
    if (!WORLD_ID_APP_ID) {
      alert('Missing VITE_WORLD_ID_APP_ID configuration.');
      return;
    }
    if (!BACKEND_URL) {
      alert('Missing VITE_BACKEND_URL configuration.');
      return;
    }
    setRpContext(null);
    setOpen(true);
  };

  return (
    <div style={{ maxWidth: 500, margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
      <h1>Caregiver Access</h1>
      <p>Patient memory data is sensitive. Verify caregiver identity with World ID.</p>
      <p style={{ marginTop: 12, color: '#95a1c7', fontSize: 13 }}>
        Open this page in the World App on your phone to complete Orb-level verification.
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

      {WORLD_ID_APP_ID && BACKEND_URL && rpContext && (
        <IDKitRequestWidget
          open={open}
          onOpenChange={setOpen}
          app_id={WORLD_ID_APP_ID}
          action="memoryquest-caregiver-access"
          rp_context={rpContext}
          allow_legacy_proofs
          preset={orbLegacy({ signal: 'caregiver-signup' })}
          onSuccess={() => {
            navigate('/caregiver-dashboard');
          }}
          handleVerify={async (result: IDKitResult) => {
            const response = await fetch(`${BACKEND_URL}/verify/caregiver`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                proof: result,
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
          }}
        />
      )}
    </div>
  );
}
