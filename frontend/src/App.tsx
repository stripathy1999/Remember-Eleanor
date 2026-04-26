import { lazy, Suspense } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import './App.css';
import CaregiverVerifyPage from './pages/CaregiverVerifyPage';
import CareNetworkPage from './pages/CareNetworkPage';
import JoinPage from './pages/JoinPage';
import JournalPage from './pages/JournalPage';
import LandingPage from './pages/LandingPage';
import LoadingPage from './pages/LoadingPage';
import RecordPage from './pages/RecordPage';

// Member C — patient-facing Eleanor flow on its own route, lazy-loaded so it
// only ships its component tree + firebase chunk to visitors who actually use it.
const EleanorApp = lazy(() => import('./eleanor/EleanorApp'));
// Member D — Hannah's caregiver companion. Separate chunk; same /eleanor namespace.
const CaregiverDashboard = lazy(() => import('./eleanor/CaregiverDashboard'));

const navLinkStyle = ({ isActive }: { isActive: boolean }) => ({
  color: isActive ? '#fb923c' : '#c8d0eb',
  marginRight: 18,
  textDecoration: 'none',
  fontWeight: isActive ? 600 : 400,
});

function App() {
  return (
    <div className="app-shell">
      <header
        style={{
          padding: '18px 28px',
          borderBottom: '1px solid #1c2233',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <NavLink to="/" style={{ color: '#ecf1ff', textDecoration: 'none', fontWeight: 700 }}>
          Remember Eleanor
        </NavLink>
        <nav>
          <NavLink to="/eleanor" style={navLinkStyle} end>
            Eleanor
          </NavLink>
          <NavLink to="/eleanor/caregiver" style={navLinkStyle}>
            Hannah
          </NavLink>
          <NavLink to="/record" style={navLinkStyle}>
            Record
          </NavLink>
          <NavLink to="/caregiver-verify" style={navLinkStyle}>
            Caregiver
          </NavLink>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/eleanor"
          element={
            <Suspense
              fallback={
                <div style={{ padding: 80, textAlign: 'center', color: '#5c3d2e' }}>
                  Walking into the library…
                </div>
              }
            >
              <EleanorApp />
            </Suspense>
          }
        />
        <Route
          path="/eleanor/caregiver"
          element={
            <Suspense
              fallback={
                <div style={{ padding: 80, textAlign: 'center', color: '#5c3d2e' }}>
                  Bringing up Hannah's dashboard…
                </div>
              }
            >
              <CaregiverDashboard />
            </Suspense>
          }
        />
        {/* Legacy /?caregiver=true URL → Hannah dashboard, kept for the
            spec example so demo links land somewhere sensible. */}
        <Route
          path="/caregiver"
          element={<Navigate to="/eleanor/caregiver" replace />}
        />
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
