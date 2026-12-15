import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnswersModal from './AnswersModal.jsx';
import StatTile from './StatTile.jsx';
import LiveBadge from './LiveBadge.jsx';
import { usePolling } from './usePolling.js';
import { FORM_URL } from './links.js';

const ALL = '__all__';
const count = (groups) => groups.reduce((n, j) => n + j.jamaats.length, 0);
const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const initials = (s) => s.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '•';

const TABS = {
  notFilled: { label: 'Not filled yet', icon: '📭', empty: 'Every jamaat has filled the form.' },
  noImages: { label: 'Filled, no pictures', icon: '🖼️', empty: 'Every jamaat that filled the form has uploaded pictures.' },
};

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };
  return (
    <button className="btn ghost sm copy-btn" onClick={copy} title="Copy these names">
      {done ? '✓ Copied' : '⧉ Copy'}
    </button>
  );
}

const LAYOUTS = {
  perJamiat: { label: 'One sheet per jamiat', hint: 'A sheet for each jamiat with its jamaats, plus a summary' },
  single: { label: 'One sheet', hint: 'All in one sheet with Jamiat and Jamaat columns' },
};

/** Excel download of the open list, either one sheet per jamiat or a single sheet. */
function DownloadMenu({ list, jamiat }) {
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current?.open && !ref.current.contains(e.target) && (ref.current.open = false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const href = (layout) =>
    `/api/followup-export?${new URLSearchParams({ list, layout, ...(jamiat && { jamiat }) })}`;
  return (
    <details className="menu" ref={ref}>
      <summary className="btn gold">⬇ Download Excel ▾</summary>
      <div className="menu-panel card">
        <div className="menu-title">
          {TABS[list].label} · {jamiat || 'All jamiats'}
        </div>
        {Object.entries(LAYOUTS).map(([k, l]) => (
          <a key={k} className="menu-item" href={href(k)} download onClick={() => (ref.current.open = false)}>
            <strong>{l.label}</strong>
            <span>{l.hint}</span>
          </a>
        ))}
      </div>
    </details>
  );
}

export default function FollowUpPage() {
  const { payload, error, loading, reload } = usePolling('/api/followup');
  const [tab, setTab] = useState(() => (localStorage.getItem('followupTab') in TABS ? localStorage.getItem('followupTab') : 'notFilled'));
  const [jamiat, setJamiat] = useState(() => localStorage.getItem('jamiat') || ALL);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const closeModal = useCallback(() => setOpen(null), []);

  const pickTab = (t) => (setTab(t), localStorage.setItem('followupTab', t));
  const pickJamiat = (j) => (setJamiat(j), localStorage.setItem('jamiat', j));

  const groups = payload?.[tab] ?? [];
  const jamiatNames = useMemo(
    () => [...new Set([...(payload?.notFilled ?? []), ...(payload?.noImages ?? [])].map((j) => j.name))].sort((a, b) => a.localeCompare(b)),
    [payload]
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .filter((j) => jamiat === ALL || j.name === jamiat)
      .map((j) => ({ ...j, jamaats: q ? j.jamaats.filter((m) => m.toLowerCase().includes(q)) : j.jamaats }))
      .filter((j) => j.jamaats.length);
  }, [groups, jamiat, query]);

  const p = payload;
  const notFilled = p ? count(p.notFilled) : 0;
  const noImages = p ? count(p.noImages) : 0;
  const allNo = p ? count(p.allNo) : 0;
  const shownAllNo = (p?.allNo ?? []).filter((j) => jamiat === ALL || j.name === jamiat);

  return (
    <>
      <header className="hero followup">
        <div className="hero-inner">
          <div className="hero-top">
            <div>
              <div className="eyebrow light">Who to call</div>
              <h1>Follow-up</h1>
              <p>
                Jamaats that still need a call: those that haven't filled the form, and those that filled it but
                uploaded no pictures.
              </p>
              <a className="btn gold hero-cta" href={FORM_URL} target="_blank" rel="noopener noreferrer">
                📝 Open the form ↗
              </a>
            </div>
            <LiveBadge syncedAt={p?.syncedAt} error={error} />
          </div>
          <div className="stats">
            <StatTile icon="📭" label="Not filled yet" value={p ? notFilled : '–'} hint={p && `of ${p.totalJamaats} jamaats`} accent="orange" />
            <StatTile icon="🖼️" label="Filled, no pictures" value={p ? noImages : '–'} accent="gold" />
            <StatTile icon="✅" label="Filled the form" value={p ? p.filled : '–'} hint={p && `${pct(p.filled, p.totalJamaats)}% done`} accent="teal" />
            <StatTile icon="🕌" label="Jamaats in the form" value={p ? p.totalJamaats : '–'} accent="violet" />
          </div>
        </div>
      </header>

      <main className="container">
        <section className="toolbar card">
          <div className="field">
            <span>List</span>
            <div className="seg-tabs" role="tablist">
              {Object.entries(TABS).map(([k, t]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={`seg-tab${tab === k ? ' active' : ''}`} onClick={() => pickTab(k)}>
                  <span aria-hidden>{t.icon}</span> {t.label}
                  <span className="seg-count">{p ? (k === 'notFilled' ? notFilled : noImages) : '–'}</span>
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Jamiat</span>
            <select value={jamiat} onChange={(e) => pickJamiat(e.target.value)}>
              <option value={ALL}>All jamiats</option>
              {jamiatNames.map((name) => {
                const n = groups.find((j) => j.name === name)?.jamaats.length ?? 0;
                return (
                  <option key={name} value={name}>
                    {name} ({n})
                  </option>
                );
              })}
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
            <DownloadMenu list={tab} jamiat={jamiat === ALL ? '' : jamiat} />
            <button className="btn ghost" onClick={reload} disabled={loading} title="Refresh now">
              <span className={loading ? 'spin' : ''} aria-hidden>↻</span> Refresh
            </button>
          </div>
        </section>

        <p className="muted small list-note">
          {tab === 'notFilled'
            ? 'Every jamaat listed in the form that has no submission yet.'
            : `Filled the form but left every picture question empty. Click a jamaat to see its answers.${
                allNo ? ` ${allNo} jamaat${allNo === 1 ? '' : 's'} that answered No to every Yes/No question are left out (listed at the bottom).` : ''
              }`}
        </p>

        {error && <div className="alert">{error}</div>}
        {!p && !error && (
          <div className="grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card skeleton-card" />
            ))}
          </div>
        )}
        {p && visible.length === 0 && (
          <div className="empty card">
            <div className="empty-icon">{query ? '🔎' : '🎉'}</div>
            {query ? 'No jamaat matches that search.' : jamiat === ALL ? TABS[tab].empty : `Nothing pending in ${jamiat}.`}
          </div>
        )}

        <div className="grid">
          {visible.map((j) => (
            <section key={j.name} className={`card jamiat-card ${tab}`}>
              <header className="jamiat-head">
                <h2>{j.name}</h2>
                <span className="head-actions">
                  <CopyButton text={`${j.name} – ${TABS[tab].label}\n${j.jamaats.map((m, i) => `${i + 1}. ${m}`).join('\n')}`} />
                  <span className="count-pill">{j.jamaats.length}</span>
                </span>
              </header>
              <ul className="jamaat-list">
                {j.jamaats.map((m) =>
                  tab === 'noImages' ? (
                    <li key={m}>
                      <button className="jamaat-row" onClick={() => setOpen({ jamiat: j.name, jamaat: m })}>
                        <span className="avatar" aria-hidden>{initials(m)}</span>
                        <span className="jamaat-main">
                          <span className="jamaat-name">{m}</span>
                        </span>
                        <span className="chev" aria-hidden>›</span>
                      </button>
                    </li>
                  ) : (
                    <li key={m}>
                      <div className="jamaat-row static">
                        <span className="avatar" aria-hidden>{initials(m)}</span>
                        <span className="jamaat-main">
                          <span className="jamaat-name">{m}</span>
                        </span>
                      </div>
                    </li>
                  )
                )}
              </ul>
            </section>
          ))}
        </div>

        {tab === 'noImages' && shownAllNo.length > 0 && (
          <details className="card table-view all-no">
            <summary>
              Left out: answered No to every Yes/No question and uploaded no pictures ({count(shownAllNo)})
            </summary>
            {shownAllNo.map((j) => (
              <div key={j.name} className="all-no-group">
                <strong>{j.name}</strong>
                <div className="chips">
                  {j.jamaats.map((m) => (
                    <button key={m} className="chip no" onClick={() => setOpen({ jamiat: j.name, jamaat: m })}>
                      {m} <span aria-hidden>›</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </details>
        )}
      </main>

      {open && <AnswersModal jamiat={open.jamiat} jamaat={open.jamaat} onClose={closeModal} />}
    </>
  );
}
