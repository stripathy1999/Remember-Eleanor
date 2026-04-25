import { useEffect, useState } from 'react';
import axios from 'axios';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL as string | undefined;

interface PatientRecord {
  userId: string;
  memories?: unknown[];
  lastEmotion?: string;
}

export default function CareNetworkPage() {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [prompt, setPrompt] = useState('');

  useEffect(() => {
    if (!BACKEND_URL) return;
    axios
      .get(`${BACKEND_URL}/caregiver/patients`)
      .then((response) => setPatients(response.data ?? []))
      .catch((error) => console.error(error));
  }, []);

  const assignPrompt = async (patientId: string) => {
    if (!BACKEND_URL || !prompt.trim()) return;
    await axios.post(`${BACKEND_URL}/caregiver/assign-prompt`, {
      patientId,
      prompt,
    });
    alert(`Prompt sent to patient ${patientId}`);
  };

  return (
    <div style={{ maxWidth: 920, margin: '60px auto', padding: '0 24px' }}>
      <h1>Care Network</h1>
      <p>Route memory prompts to patients, receive journals, and track emotional engagement.</p>

      {patients.map((patient) => (
        <div
          key={patient.userId}
          style={{
            marginTop: 16,
            border: '1px solid #2a3145',
            borderRadius: 10,
            padding: 18,
            background: '#101627',
          }}
        >
          <h3 style={{ marginTop: 0 }}>Patient ID: {patient.userId}</h3>
          <p>
            Memories: {patient.memories?.length ?? 0} | Last emotion: {patient.lastEmotion ?? 'unknown'}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Assign a memory prompt..."
              style={{
                flex: 1,
                borderRadius: 8,
                border: '1px solid #3a4362',
                background: '#0d1322',
                color: '#ecf1ff',
                padding: '8px 10px',
              }}
            />
            <button
              type="button"
              onClick={() => void assignPrompt(patient.userId)}
              style={{
                border: 0,
                borderRadius: 8,
                background: '#f97316',
                color: '#fff',
                padding: '8px 14px',
                cursor: 'pointer',
              }}
            >
              Send Prompt
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
