import { Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import CaregiverVerifyPage from './pages/CaregiverVerifyPage';
import CareNetworkPage from './pages/CareNetworkPage';
import JoinPage from './pages/JoinPage';
import JournalPage from './pages/JournalPage';
import LandingPage from './pages/LandingPage';
import LoadingPage from './pages/LoadingPage';
import RecordPage from './pages/RecordPage';

function App() {
  return (
    <div className="app-shell">
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/record" element={<RecordPage />} />
        <Route path="/loading/:memoryId" element={<LoadingPage />} />
        <Route path="/join/:memoryId" element={<JoinPage />} />
        <Route path="/journal/:memoryId" element={<JournalPage />} />
        <Route path="/caregiver-verify" element={<CaregiverVerifyPage />} />
        <Route path="/caregiver-dashboard" element={<CareNetworkPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default App;
