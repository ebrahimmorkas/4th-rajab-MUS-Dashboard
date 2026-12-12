import { useCallback, useEffect, useMemo, useState } from 'react';

const REFRESH_MS = 60_000;
const ALL = '__all__';

export default function App() {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [jamiat, setJamiat] = useState(() => localStorage.getItem('jamiat') || ALL);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/submissions');
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setPayload(body);
      setError(body.stale ? `Showing last saved data: ${body.error}` : '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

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
        <p className="sub">Jamaats that have already submitted the form. No need to call these.</p>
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
        <button onClick={load} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </section>

      {payload && (
        <p className="meta">
          <strong>{shownCount}</strong> jamaat{shownCount === 1 ? '' : 's'} submitted
          {jamiat === ALL && <> across <strong>{jamiats.length}</strong> jamiats</>}
          {' · '}Updated {new Date(payload.syncedAt).toLocaleTimeString()} · refreshes every minute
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
                <li key={m.name}>
                  <span className="tick" aria-hidden>✓</span>
                  <span className="name">{m.name}</span>
                  {m.count > 1 && <span className="badge" title="Submitted more than once">×{m.count}</span>}
                  {m.submittedAt && <span className="when">{m.submittedAt}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
