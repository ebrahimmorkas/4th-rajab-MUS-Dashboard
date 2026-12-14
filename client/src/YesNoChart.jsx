import { useRef, useState } from 'react';

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const LABEL = { yes: 'Yes', no: 'No' };

// Round the axis maximum up to a "nice" number so gridlines land on round values.
function niceScale(max, ticks = 4) {
  if (max <= 0) return { top: 1, step: 1 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  return { top: Math.ceil(max / step) * step, step };
}

/** Grouped column chart: one group per Yes/No question, a Yes and a No bar in each. */
export default function YesNoChart({ questions, onPick }) {
  const [tip, setTip] = useState(null); // { qi, k, x, y }
  const plotRef = useRef(null);
  const max = Math.max(...questions.flatMap((q) => [q.yes.count, q.no.count]), 0);
  const { top, step } = niceScale(max);
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);

  const show = (e, qi, k) => {
    const box = plotRef.current.getBoundingClientRect();
    const bar = e.currentTarget.getBoundingClientRect();
    setTip({ qi, k, x: bar.left + bar.width / 2 - box.left, y: bar.top - box.top });
  };

  const tq = tip && questions[tip.qi];
  const tTotal = tq ? tq.yes.count + tq.no.count : 0;

  return (
    <section className="card chart-card">
      <div className="chart-head">
        <div>
          <h2>All Yes / No questions</h2>
          <p className="muted small">Number of jamaats per answer. Hover a bar for details, click it to see the jamiats.</p>
        </div>
        <div className="legend">
          <span><span className="dot yes" /> Yes</span>
          <span><span className="dot no" /> No</span>
        </div>
      </div>

      <div className="chart">
        <div className="y-axis" aria-hidden>
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>
          ))}
        </div>
        <div className="plot-wrap">
          <div className="plot" ref={plotRef} onMouseLeave={() => setTip(null)}>
            {ticks.map((t) => (
              <div key={t} className={`gridline${t === 0 ? ' base' : ''}`} style={{ bottom: `${(t / top) * 100}%` }} />
            ))}
            {questions.map((q, qi) => (
              <div key={q.question} className="group">
                {['yes', 'no'].map((k) => (
                  <div key={k} className="bar-slot">
                    <button
                      className={`bar ${k}${tip && (tip.qi !== qi || tip.k !== k) ? ' dim' : ''}`}
                      style={{ height: `${(q[k].count / top) * 100}%` }}
                      onMouseEnter={(e) => show(e, qi, k)}
                      onFocus={(e) => show(e, qi, k)}
                      onBlur={() => setTip(null)}
                      onClick={() => q[k].count && onPick(qi, k)}
                      aria-label={`Q${qi + 1} ${LABEL[k]}: ${q[k].count} jamaats`}
                    >
                      <span className="bar-value">{q[k].count}</span>
                    </button>
                  </div>
                ))}
              </div>
            ))}
            {tq && (
              <div className="chart-tip" style={{ left: tip.x, top: tip.y }}>
                <div className="tip-q">
                  <strong>Q{tip.qi + 1}</strong> {tq.question}
                </div>
                <div className="tip-row">
                  <span className={`dot ${tip.k}`} /> {LABEL[tip.k]}
                  <strong>{tq[tip.k].count}</strong>
                  <span className="muted">({pct(tq[tip.k].count, tTotal)}%)</span>
                </div>
                <div className="tip-sub">
                  {tq[tip.k].jamiats.length} jamiats · click to view
                </div>
              </div>
            )}
          </div>
          <div className="x-axis">
            {questions.map((q, qi) => (
              <div key={q.question} className="x-label" title={q.question}>
                <span className="q-num sm">Q{qi + 1}</span>
                <span className="x-text">{q.question}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
