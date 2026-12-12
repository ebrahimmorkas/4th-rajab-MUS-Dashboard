import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';

const URL_RE = /(https?:\/\/[^\s,]+)/g;
const IS_URL = /^https?:\/\//;

// Renders an answer, turning any links (e.g. uploaded photos on Google Drive) into buttons.
function Answer({ text }) {
  const parts = text.split(URL_RE);
  if (parts.length === 1) {
    const yn = text.trim().toLowerCase();
    if (yn === 'yes' || yn === 'no') return <span className={`yn-pill ${yn}`}>{text.trim()}</span>;
    return <span className="answer-text">{text}</span>;
  }
  let n = 0;
  return (
    <span className="answer-text files">
      {parts.map((p, i) => {
        if (IS_URL.test(p)) {
          return (
            <a key={i} href={p} target="_blank" rel="noreferrer" className="file-link">
              📎 {p.includes('drive.google.com') ? `File ${++n}` : 'Link'}
            </a>
          );
        }
        const t = p.replace(/^[\s,]+|[\s,]+$/g, '');
        return t ? <span key={i}>{t} </span> : null;
      })}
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

  const subs = state.data?.submissions ?? [];

  return (
    <Modal
      eyebrow={jamiat}
      title={jamaat}
      subtitle={subs.length > 1 ? `Submitted ${subs.length} times` : 'Form answers'}
      onClose={onClose}
      wide
    >
      {state.loading && <div className="skeleton-list">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}</div>}
      {state.error && <div className="alert">{state.error}</div>}
      {state.data && !subs.length && <p className="muted">No answers found for this jamaat.</p>}
      {subs.map((s, i) => (
        <section key={i} className="submission">
          {subs.length > 1 && (
            <h3 className="submission-title">
              <span>Submission {i + 1}</span>
              {s.timestamp && <small>{s.timestamp}</small>}
            </h3>
          )}
          <div className="qa-list">
            {s.answers.map((a) => (
              <div key={a.question} className="qa">
                <div className="q">{a.question}</div>
                <div className="a">
                  <Answer text={a.answer} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}
