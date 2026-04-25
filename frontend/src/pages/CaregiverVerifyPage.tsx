import { useState } from 'react';
import { IDKitRequestWidget, orbLegacy, type IDKitResult } from '@worldcoin/idkit';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;
const WORLD_ID_APP_ID = import.meta.env.VITE_WORLD_ID_APP_ID as `app_${string}` | undefined;

const rpContext = {
  rp_id: 'rp_memoryquest_placeholder',
  nonce: `nonce_${Date.now()}`,
  created_at: Math.floor(Date.now() / 1000),
  expires_at: Math.floor(Date.now() / 1000) + 600,
  signature: 'backend-signed-rp-context-required',
};

export default function CaregiverVerifyPage() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const verify = () => {
    if (!WORLD_ID_APP_ID) {
      alert('Missing VITE_WORLD_ID_APP_ID configuration.');
      return;
    }
    if (!BACKEND_URL) {
      alert('Missing VITE_BACKEND_URL configuration.');
      return;
    }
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

      {WORLD_ID_APP_ID && BACKEND_URL && (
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
