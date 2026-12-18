import { useCallback, useState } from 'react';
import Modal from './Modal.jsx';
import AnswersModal from './AnswersModal.jsx';
import StatTile from './StatTile.jsx';
import YesNoChart from './YesNoChart.jsx';
import LiveBadge from './LiveBadge.jsx';
import DownloadMenu from './DownloadMenu.jsx';
import CountsSection from './CountsSection.jsx';
import { usePolling } from './usePolling.js';

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const LABEL = { yes: 'Yes', no: 'No' };

/** Yes/No split bar: two segments with a 2px gap, labelled with counts (never colour alone). */
function SplitBar({ yes, no, onPick }) {
  const total = yes + no;
  return (
    <div className="split" role="img" aria-label={`Yes ${yes}, No ${no}`}>
      {yes > 0 && (
        <button
          className="seg yes"
          style={{ flexGrow: yes }}
          onClick={() => onPick('yes')}
          title={`Yes: ${yes} jamaats (${pct(yes, total)}%)`}
        />
      )}
      {no > 0 && (
        <button
          className="seg no"
          style={{ flexGrow: no }}
          onClick={() => onPick('no')}
          title={`No: ${no} jamaats (${pct(no, total)}%)`}
        />
      )}
    </div>
  );
}

const YES_NO_DOWNLOADS = [
  { key: 'yes', label: 'Only Yes', hint: 'Jamiat and Jamaat of every jamaat that answered Yes' },
  { key: 'no', label: 'Only No', hint: 'Jamiat and Jamaat of every jamaat that answered No' },
  { key: 'all', label: 'Yes and No', hint: 'Jamiat, Jamaat and Answer for both' },
];

function YesNoDownload({ index, q }) {
  const items = YES_NO_DOWNLOADS.map((d) => ({
    ...d,
    href: `/api/admin/yesno-export?${new URLSearchParams({ question: q.question, answer: d.key })}`,
  }));
  return <DownloadMenu title={`Q${index + 1} answers`} items={items} label="⬇ Excel ▾" className="btn ghost sm" />;
}

const ALL_HINTS = {
  yes: 'One sheet per question with the jamaats that answered Yes, plus a summary',
  no: 'One sheet per question with the jamaats that answered No, plus a summary',
  all: 'A summary, every jamaat’s answers side by side, and one sheet per question',
};

/** Every Yes/No question in one Excel file. */
function AllYesNoDownload() {
  const items = YES_NO_DOWNLOADS.map((d) => ({
    ...d,
    hint: ALL_HINTS[d.key],
    href: `/api/admin/yesno-export?${new URLSearchParams({ answer: d.key })}`,
  }));
  return <DownloadMenu title="All questions in one file" items={items} label="⬇ All questions ▾" className="btn gold sm" />;
}

function QuestionCard({ index, q, onPick }) {
  const total = q.yes.count + q.no.count;
  return (
    <article className="card q-card">
      <div className="q-head">
        <span className="q-num">Q{index + 1}</span>
        <h2 className="q-text">{q.question}</h2>
        <YesNoDownload index={index} q={q} />
      </div>
      <SplitBar yes={q.yes.count} no={q.no.count} onPick={onPick} />
      <div className="q-counts">
        {['yes', 'no'].map((k) => (
          <button key={k} className={`count-btn ${k}`} onClick={() => onPick(k)} disabled={!q[k].count}>
            <span className="count-label">
              <span className={`dot ${k}`} aria-hidden /> {LABEL[k]}
            </span>
            <span className="count-num">{q[k].count}</span>
            <span className="count-sub">
              {pct(q[k].count, total)}% · {q[k].jamiats.length} jamiat{q[k].jamiats.length === 1 ? '' : 's'}
            </span>
            <span className="count-cta">View jamiats →</span>
          </button>
        ))}
      </div>
      {(q.unanswered > 0 || q.other > 0) && (
        <p className="q-foot">
          {q.unanswered > 0 && `${q.unanswered} jamaat${q.unanswered === 1 ? '' : 's'} left this blank`}
          {q.unanswered > 0 && q.other > 0 && ' · '}
          {q.other > 0 && `${q.other} gave another answer`}
        </p>
      )}
    </article>
  );
}

/** Drill-down: answer → jamiats → jamaats → full answers. */
function DrillDown({ q, answer, onClose }) {
  const [jamiat, setJamiat] = useState(null);
  const [jamaat, setJamaat] = useState(null);
  const group = q[answer];
  const closeAnswers = useCallback(() => setJamaat(null), []);
  const selected = jamiat && group.jamiats.find((j) => j.name === jamiat);

  return (
    <>
      <Modal
        eyebrow={
          <>
            <span className={`yn-pill ${answer}`}>Answered {LABEL[answer]}</span>
            {selected && <span className="crumb"> · {selected.name}</span>}
          </>
        }
        title={selected ? `${selected.jamaats.length} jamaat${selected.jamaats.length === 1 ? '' : 's'} in ${selected.name}` : `${group.count} jamaats across ${group.jamiats.length} jamiats`}
        subtitle={q.question}
        onClose={onClose}
        onBack={selected ? () => setJamiat(null) : undefined}
        wide
      >
        {!selected && (
          <ul className="drill-list">
            {group.jamiats.map((j) => (
              <li key={j.name}>
                <button className="drill-row" onClick={() => setJamiat(j.name)}>
                  <span className="drill-name">{j.name}</span>
                  <span className="drill-bar" aria-hidden>
                    <span className={`fill ${answer}`} style={{ width: `${(j.jamaats.length / group.jamiats[0].jamaats.length) * 100}%` }} />
                  </span>
                  <span className="count-pill">{j.jamaats.length}</span>
                  <span className="chev" aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {selected && (
          <>
            <p className="muted small">Click a jamaat to see all its answers.</p>
            <div className="chips">
              {selected.jamaats.map((m) => (
                <button key={m} className={`chip ${answer}`} onClick={() => setJamaat(m)}>
                  {m} <span aria-hidden>›</span>
                </button>
              ))}
            </div>
          </>
        )}
      </Modal>
      {jamaat && <AnswersModal jamiat={selected.name} jamaat={jamaat} onClose={closeAnswers} />}
    </>
  );
}

export default function AdminPage() {
  const { payload, error, loading, reload } = usePolling('/api/admin/yesno');
  const [pick, setPick] = useState(null); // { qi, answer }
  const close = useCallback(() => setPick(null), []);
  const qs = payload?.questions ?? [];
  const totals = qs.reduce((t, q) => ({ yes: t.yes + q.yes.count, no: t.no + q.no.count }), { yes: 0, no: 0 });

  return (
    <>
      <header className="hero admin">
        <div className="hero-inner">
          <div className="hero-top">
            <div>
              <div className="eyebrow light">Overview</div>
              <h1>Super Admin Dashboard</h1>
              <p>Yes / No answers across all jamaats. Click a number to see which jamiats and jamaats gave that answer.</p>
            </div>
            <LiveBadge syncedAt={payload?.syncedAt} error={error} />
          </div>
          <div className="stats">
            <StatTile icon="🕌" label="Jamaats responded" value={payload ? payload.totalJamaats : '–'} />
            <StatTile icon="❓" label="Yes / No questions" value={payload ? qs.length : '–'} accent="violet" />
            <StatTile icon="👍" label="Yes answers" value={payload ? totals.yes : '–'} hint={payload && `${pct(totals.yes, totals.yes + totals.no)}% of all`} accent="teal" />
            <StatTile icon="✋" label="No answers" value={payload ? totals.no : '–'} hint={payload && `${pct(totals.no, totals.yes + totals.no)}% of all`} accent="orange" />
          </div>
        </div>
      </header>

      <main className="container">
        {payload?.counts && <CountsSection counts={payload.counts} />}

        <div className="section-head">
          <h2>Yes / No questions</h2>
          <div className="legend">
            <span><span className="dot yes" /> Yes</span>
            <span><span className="dot no" /> No</span>
            {qs.length > 0 && <AllYesNoDownload />}
            <button className="btn ghost sm" onClick={reload} disabled={loading}>
              <span className={loading ? 'spin' : ''} aria-hidden>↻</span> Refresh
            </button>
          </div>
        </div>
        <p className="muted small">Each jamaat is counted once, using its latest submission.</p>

        {error && <div className="alert">{error}</div>}
        {!payload && !error && (
          <div className="q-grid">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card skeleton-card" />
            ))}
          </div>
        )}
        {payload && !qs.length && <div className="empty card">No Yes/No questions found in the form yet.</div>}

        {payload && qs.length > 0 && <YesNoChart questions={qs} onPick={(qi, answer) => setPick({ qi, answer })} />}

        <div className="q-grid">
          {qs.map((q, i) => (
            <QuestionCard key={q.question} index={i} q={q} onPick={(answer) => setPick({ qi: i, answer })} />
          ))}
        </div>

        {payload && qs.length > 0 && (
          <details className="card table-view">
            <summary>Table view</summary>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Question</th>
                  <th>Yes</th>
                  <th>No</th>
                  <th>Blank</th>
                </tr>
              </thead>
              <tbody>
                {qs.map((q, i) => (
                  <tr key={q.question}>
                    <td>Q{i + 1}</td>
                    <td>{q.question}</td>
                    <td className="num">{q.yes.count}</td>
                    <td className="num">{q.no.count}</td>
                    <td className="num">{q.unanswered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </main>

      {pick && qs[pick.qi] && <DrillDown q={qs[pick.qi]} answer={pick.answer} onClose={close} />}
    </>
  );
}
