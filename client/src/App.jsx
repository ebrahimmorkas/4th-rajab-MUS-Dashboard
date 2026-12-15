import { useEffect, useState } from 'react';
import TrackerPage from './TrackerPage.jsx';
import AdminPage from './AdminPage.jsx';
import FollowUpPage from './FollowUpPage.jsx';
import { FORM_URL } from './links.js';

const ROUTES = {
  '/': { label: 'Jamaat Tracker', icon: '📋' },
  '/follow-up': { label: 'Follow-up', icon: '📞' },
  '/admin': { label: 'Super Admin Dashboard', icon: '📊' },
};

function usePath() {
  const [path, setPath] = useState(() => (ROUTES[location.pathname] ? location.pathname : '/'));
  useEffect(() => {
    const onPop = () => setPath(ROUTES[location.pathname] ? location.pathname : '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = (to) => {
    if (to === path) return;
    history.pushState(null, '', to);
    setPath(to);
    window.scrollTo({ top: 0 });
  };
  return [path, navigate];
}

export default function App() {
  const [path, navigate] = usePath();

  useEffect(() => {
    document.title = `${ROUTES[path].label} · 4th Rajab MUS Follow-up`;
  }, [path]);

  return (
    <div className="app">
      <nav className="topnav">
        <div className="topnav-inner">
          <a className="brand" href="/" onClick={(e) => (e.preventDefault(), navigate('/'))}>
            <span className="brand-mark" aria-hidden>
              <svg viewBox="0 0 32 32" width="22" height="22">
                <path d="M16 6v20M6 16h20" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
              </svg>
            </span>
            <span className="brand-text">
              <strong>Umoor Sehhat</strong>
              <small>4th Rajab MUS Follow-up</small>
            </span>
          </a>
          <div className="nav-links" role="tablist">
            {Object.entries(ROUTES).map(([to, r]) => (
              <a
                key={to}
                href={to}
                role="tab"
                aria-selected={path === to}
                className={`nav-link${path === to ? ' active' : ''}`}
                onClick={(e) => (e.preventDefault(), navigate(to))}
              >
                <span aria-hidden>{r.icon}</span> {r.label}
              </a>
            ))}
          </div>
          <a className="form-link" href={FORM_URL} target="_blank" rel="noopener noreferrer" title="Open the Google Form in a new tab">
            📝 Open form <span aria-hidden>↗</span>
          </a>
        </div>
      </nav>

      {path === '/admin' ? <AdminPage /> : path === '/follow-up' ? <FollowUpPage /> : <TrackerPage />}

      <footer className="footer">Live from the Google Form · updates every 10 seconds</footer>
    </div>
  );
}
