import { useEffect, useState } from 'react';

const URL_RE = /(https?:\/\/[^\s,]+)/g;
const IS_URL = /^https?:\/\//;

// Renders an answer, turning any links (e.g. uploaded photos on Google Drive) into clickable links.
function Answer({ text }) {
  const parts = text.split(URL_RE);
  if (parts.length === 1) return <span className="answer-text">{text}</span>;
  let n = 0;
  return (
    <span className="answer-text">
      {parts.map((p, i) =>
        IS_URL.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="file-link">
            {p.includes('drive.google.com') ? `File ${++n}` : p}
          </a>
        ) : (
          p.replace(/^[\s,]+|[\s,]+$/g, '') && <span key={i}>{p.replace(/^[\s,]+|[\s,]+$/g, '')} </span>
        )
      )}
    </span>
  );
}

export default function AnswersModal({ jamiat, jamaat, onClose }) {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({ jamiat, jamaat });
    fetch(`/api/responses?${qs}`, { cache: 'no-store' })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        if (!cancelled) setState({ data: body });
      })
      .catch((err) => !cancelled && setState({ error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [jamiat, jamaat]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const subs = state.data?.submissions ?? [];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`Answers from ${jamaat}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>{jamaat}</h2>
            <p className="sub">{jamiat}{subs.length > 1 && ` · submitted ${subs.length} times`}</p>
          </div>
          <button className="close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">
          {state.loading && <p className="meta">Loading answers…</p>}
          {state.error && <div className="error">{state.error}</div>}
          {state.data && !subs.length && <p className="meta">No answers found for this jamaat.</p>}
          {subs.map((s, i) => (
            <section key={i} className="submission">
              {subs.length > 1 && <h3>Submission {i + 1}{s.timestamp && ` · ${s.timestamp}`}</h3>}
              <dl>
                {s.answers.map((a) => (
                  <div key={a.question} className="qa">
                    <dt>{a.question}</dt>
                    <dd><Answer text={a.answer} /></dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
