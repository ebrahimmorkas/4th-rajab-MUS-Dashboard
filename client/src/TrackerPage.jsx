import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnswersModal from './AnswersModal.jsx';
import StatTile from './StatTile.jsx';
import LiveBadge from './LiveBadge.jsx';
import { usePolling } from './usePolling.js';

const HIGHLIGHT_MS = 60_000;
const ALL = '__all__';
const jamaatKey = (a, b) => `${a}|${b}`.toLowerCase();
const initials = (s) => s.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '•';

export default function TrackerPage() {
  const { payload, error, loading, reload } = usePolling('/api/submissions');
  const [jamiat, setJamiat] = useState(() => localStorage.getItem('jamiat') || ALL);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const [fresh, setFresh] = useState(() => new Map());
  const [, tick] = useState(0);
  const seen = useRef(null);
  const closeModal = useCallback(() => setOpen(null), []);

  useEffect(() => localStorage.setItem('jamiat', jamiat), [jamiat]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5_000);
    return () => clearInterval(id);
  }, []);

  // Highlight jamaats that appeared since the previous load.
  useEffect(() => {
    if (!payload) return;
    const keys = payload.data.jamiats.flatMap((j) => j.jamaats.map((m) => jamaatKey(j.name, m.name)));
    if (seen.current) {
      const added = keys.filter((k) => !seen.current.has(k));
      if (added.length) {
        setFresh((prev) => {
          const next = new Map(prev);
          added.forEach((k) => next.set(k, Date.now()));
          return next;
        });
      }
    }
    seen.current = new Set(keys);
  }, [payload]);

  const isFresh = (a, b) => {
    const t = fresh.get(jamaatKey(a, b));
    return t && Date.now() - t < HIGHLIGHT_MS;
  };

  const jamiats = payload?.data?.jamiats ?? [];
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jamiats
      .filter((j) => jamiat === ALL || j.name === jamiat)
      .map((j) => ({ ...j, jamaats: q ? j.jamaats.filter((m) => m.name.toLowerCase().includes(q)) : j.jamaats }))
      .filter((j) => j.jamaats.length || !q);
  }, [jamiats, jamiat, query]);
  const shownCount = visible.reduce((n, j) => n + j.jamaats.length, 0);
  const d = payload?.data;
  const exportHref = `/api/export${jamiat === ALL ? '' : `?jamiat=${encodeURIComponent(jamiat)}`}`;

  return (
    <>
      <header className="hero">
        <div className="hero-inner">
          <div className="hero-top">
            <div>
              <div className="eyebrow light">Form submissions</div>
              <h1>Jamaat Tracker</h1>
              <p>
                Jamaats that have already filled the form, by jamiat. No need to call them.
                <br className="hide-sm" /> Click a jamaat to see its answers.
              </p>
            </div>
            <LiveBadge syncedAt={payload?.syncedAt} error={error} />
          </div>
          <div className="stats">
            <StatTile icon="✅" label="Jamaats submitted" value={d ? d.totalJamaats : '–'} />
            <StatTile icon="🏛️" label="Jamiats responding" value={d ? d.jamiats.length : '–'} accent="teal" />
            <StatTile icon="📝" label="Total responses" value={d ? d.totalResponses : '–'} accent="gold" />
            <StatTile
              icon="🔍"
              label={jamiat === ALL ? 'Showing all jamiats' : `In ${jamiat}`}
              value={payload ? shownCount : '–'}
              accent="violet"
            />
          </div>
        </div>
      </header>

      <main className="container">
        <section className="toolbar card">
          <label className="field">
            <span>Jamiat</span>
            <select value={jamiat} onChange={(e) => setJamiat(e.target.value)}>
              <option value={ALL}>All jamiats</option>
              {jamiats.map((j) => (
                <option key={j.name} value={j.name}>
                  {j.name} ({j.jamaats.length})
                </option>
              ))}
            </select>
          </label>
          <label className="field grow">
            <span>Search jamaat</span>
            <div className="search">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a jamaat name…" />
            </div>
          </label>
          <div className="toolbar-actions">
            <button className="btn ghost" onClick={reload} disabled={loading} title="Refresh now">
              <span className={loading ? 'spin' : ''} aria-hidden>↻</span> Refresh
            </button>
            <a className="btn gold" href={exportHref} download title={jamiat === ALL ? 'All responses' : `Responses from ${jamiat}`}>
              ⬇ Download Excel
            </a>
          </div>
        </section>

        {error && <div className="alert">{error}</div>}
        {!payload && !error && (
          <div className="grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card skeleton-card" />
            ))}
          </div>
        )}
        {payload && visible.length === 0 && (
          <div className="empty card">
            <div className="empty-icon">🔎</div>
            {query ? 'No jamaat matches that search.' : 'No submissions yet.'}
          </div>
        )}

        <div className="grid">
          {visible.map((j) => (
            <section key={j.name} className="card jamiat-card">
              <header className="jamiat-head">
                <h2>{j.name}</h2>
                <span className="count-pill">{j.jamaats.length}</span>
              </header>
              <ul className="jamaat-list">
                {j.jamaats.map((m) => (
                  <li key={m.name} className={isFresh(j.name, m.name) ? 'is-new' : undefined}>
                    <button className="jamaat-row" onClick={() => setOpen({ jamiat: j.name, jamaat: m.name })}>
                      <span className="avatar" aria-hidden>{initials(m.name)}</span>
                      <span className="jamaat-main">
                        <span className="jamaat-name">
                          {m.name}
                          {isFresh(j.name, m.name) && <span className="tag new">NEW</span>}
                          {m.count > 1 && <span className="tag">×{m.count}</span>}
                        </span>
                        {m.submittedAt && <span className="jamaat-time">{m.submittedAt}</span>}
                      </span>
                      <span className="chev" aria-hidden>›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>

      {open && <AnswersModal jamiat={open.jamiat} jamaat={open.jamaat} onClose={closeModal} />}
    </>
  );
}
