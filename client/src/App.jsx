import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnswersModal from './AnswersModal.jsx';

const REFRESH_MS = 10_000; // poll interval while the page is visible
const HIGHLIGHT_MS = 60_000; // how long a newly arrived jamaat stays highlighted
const ALL = '__all__';

const jamaatKey = (jamiatName, jamaatName) => `${jamiatName}|${jamaatName}`.toLowerCase();

export default function App() {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [jamiat, setJamiat] = useState(() => localStorage.getItem('jamiat') || ALL);
  const [query, setQuery] = useState('');
  const [fresh, setFresh] = useState(() => new Map()); // key -> time it first appeared
  const [, tick] = useState(0);
  const seen = useRef(null);
  const [open, setOpen] = useState(null); // { jamiat, jamaat } whose answers are shown
  const closeModal = useCallback(() => setOpen(null), []);

  const load = useCallback(async (manual = false) => {
    if (manual) setLoading(true);
    try {
      const res = await fetch('/api/submissions', { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);

      // Highlight jamaats that were not there on the previous load (not on the very first load).
      const keys = body.data.jamiats.flatMap((j) => j.jamaats.map((m) => jamaatKey(j.name, m.name)));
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

      setPayload(body);
      setError(body.stale ? `Showing last saved data: ${body.error}` : '');
    } catch (err) {
      setError(err.message);
    } finally {
      if (manual) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS);
    // Browsers pause timers in background tabs, so reload as soon as the tab is looked at again.
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [load]);

  // Re-render every few seconds so "updated Xs ago" and highlights stay current.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5_000);
    return () => clearInterval(id);
  }, []);

  const isFresh = (jamiatName, jamaatName) => {
    const t = fresh.get(jamaatKey(jamiatName, jamaatName));
    return t && Date.now() - t < HIGHLIGHT_MS;
  };

  useEffect(() => localStorage.setItem('jamiat', jamiat), [jamiat]);

  const jamiats = payload?.data?.jamiats ?? [];
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jamiats
      .filter((j) => jamiat === ALL || j.name === jamiat)
      .map((j) => ({ ...j, jamaats: q ? j.jamaats.filter((m) => m.name.toLowerCase().includes(q)) : j.jamaats }))
      .filter((j) => j.jamaats.length || !q);
  }, [jamiats, jamiat, query]);

  const shownCount = visible.reduce((n, j) => n + j.jamaats.length, 0);

  return (
    <div className="page">
      <header>
        <h1>4th Rajab MUS Follow-up</h1>
        <p className="sub">Jamaats that have already submitted the form. No need to call these. Click a jamaat to see its answers.</p>
      </header>

      <section className="toolbar">
        <label>
          Jamiat
          <select value={jamiat} onChange={(e) => setJamiat(e.target.value)}>
            <option value={ALL}>All jamiats</option>
            {jamiats.map((j) => (
              <option key={j.name} value={j.name}>
                {j.name} ({j.jamaats.length})
              </option>
            ))}
          </select>
        </label>
        <label className="grow">
          Search jamaat
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a jamaat name" />
        </label>
        <button onClick={() => load(true)} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
        <a
          className="button secondary"
          href={`/api/export${jamiat === ALL ? '' : `?jamiat=${encodeURIComponent(jamiat)}`}`}
          download
          title={jamiat === ALL ? 'All responses' : `Responses from ${jamiat}`}
        >
          ⬇ Download Excel
        </a>
      </section>

      {payload && (
        <p className="meta">
          <strong>{shownCount}</strong> jamaat{shownCount === 1 ? '' : 's'} submitted
          {jamiat === ALL && <> across <strong>{jamiats.length}</strong> jamiats</>}
          {' · '}<span className="live"><span className="dot" aria-hidden />Live</span> · updated{' '}
          {new Date(payload.syncedAt).toLocaleTimeString()}
        </p>
      )}

      {error && <div className="error">{error}</div>}
      {!payload && !error && <p className="meta">Loading…</p>}

      {payload && visible.length === 0 && (
        <p className="empty">{query ? 'No jamaat matches that search.' : 'No submissions yet.'}</p>
      )}

      <main className="grid">
        {visible.map((j) => (
          <section key={j.name} className="card">
            <h2>
              {j.name} <span className="count">{j.jamaats.length}</span>
            </h2>
            <ul>
              {j.jamaats.map((m) => (
                <li key={m.name} className={isFresh(j.name, m.name) ? 'new' : undefined}>
                  <span className="tick" aria-hidden>✓</span>
                  <button className="name link" onClick={() => setOpen({ jamiat: j.name, jamaat: m.name })}>
                    {m.name}
                  </button>
                  {isFresh(j.name, m.name) && <span className="new-tag">NEW</span>}
                  {m.count > 1 && <span className="badge" title="Submitted more than once">×{m.count}</span>}
                  {m.submittedAt && <span className="when">{m.submittedAt}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>

      {open && <AnswersModal jamiat={open.jamiat} jamaat={open.jamaat} onClose={closeModal} />}
    </div>
  );
}
