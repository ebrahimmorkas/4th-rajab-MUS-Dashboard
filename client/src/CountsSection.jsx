import { useMemo, useState } from 'react';
import DownloadMenu from './DownloadMenu.jsx';

const ALL = '';
const fmt = (n) => n.toLocaleString('en-IN');

/** Short column label for a count question: "Documentary", "Mahal Al Shifa", else the question itself. */
function shortLabel(q) {
  if (/do[cu]{2}mentary/i.test(q)) return 'Documentary';
  if (/mahal\s*al\s*shifa/i.test(q)) return 'Mahal Al Shifa';
  return q;
}

/** Sum and number of jamaats that gave a number, per question. */
function totals(jamaats, n) {
  return Array.from({ length: n }, (_, i) => {
    const given = jamaats.filter((m) => m.values[i] !== null);
    return { sum: given.reduce((t, m) => t + m.values[i], 0), given: given.length, blank: jamaats.length - given.length };
  });
}

/**
 * Count questions ("Kitna mumineen…"): totals across all jamiats, one jamiat, or one jamaat,
 * with a breakdown table that drills from jamiats to jamaats.
 */
export default function CountsSection({ counts }) {
  const [jamiat, setJamiat] = useState(ALL);
  const [jamaat, setJamaat] = useState(ALL);
  const qs = counts.questions;
  const n = qs.length;

  const group = counts.jamiats.find((j) => j.name === jamiat);
  const member = group?.jamaats.find((m) => m.name === jamaat);
  const scope = member ? [member] : group ? group.jamaats : counts.jamiats.flatMap((j) => j.jamaats);
  const scopeTotals = totals(scope, n);
  const scopeName = member ? `${member.name} (${group.name})` : group ? group.name : 'All jamiats';

  // Breakdown rows: jamiats, or the jamaats of the chosen jamiat.
  const rows = useMemo(() => {
    const list = group
      ? group.jamaats.map((m) => ({ name: m.name, jamaats: [m], values: m.values.map((v) => ({ sum: v ?? 0, given: v === null ? 0 : 1 })) }))
      : counts.jamiats.map((j) => ({ name: j.name, jamaats: j.jamaats, values: totals(j.jamaats, n) }));
    return list.sort((a, b) => (b.values[0]?.sum ?? 0) - (a.values[0]?.sum ?? 0) || a.name.localeCompare(b.name));
  }, [counts, group, n]);
  const max = qs.map((_, i) => Math.max(1, ...rows.map((r) => r.values[i].sum)));

  const pickJamiat = (name) => (setJamiat(name), setJamaat(ALL));

  const downloads = [
    { key: 'all', label: 'All jamiats', hint: 'Every jamaat’s numbers, plus totals per jamiat' },
    ...(group ? [{ key: group.name, label: `${group.name} only`, hint: 'The jamaats of this jamiat, plus its total' }] : []),
  ].map((d) => ({ ...d, href: `/api/admin/counts-export${d.key === 'all' ? '' : `?${new URLSearchParams({ jamiat: d.key })}`}` }));

  if (!n) return null;

  return (
    <section className="counts">
      <div className="section-head card-head">
        <h2>Mumineen counts</h2>
        <DownloadMenu title="Mumineen counts" items={downloads} className="btn gold sm" />
      </div>

      <div className="toolbar card counts-toolbar">
        <label className="field">
          <span>Jamiat</span>
          <select value={jamiat} onChange={(e) => pickJamiat(e.target.value)}>
            <option value={ALL}>All jamiats ({counts.jamiats.length})</option>
            {counts.jamiats.map((j) => (
              <option key={j.name} value={j.name}>
                {j.name} ({j.jamaats.length})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Jamaat</span>
          <select value={jamaat} onChange={(e) => setJamaat(e.target.value)} disabled={!group}>
            <option value={ALL}>{group ? `All jamaats in ${group.name}` : 'Pick a jamiat first'}</option>
            {group?.jamaats.map((m) => (
              <option key={m.name} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        {(group || member) && (
          <button className="btn ghost" onClick={() => pickJamiat(ALL)}>
            ✕ Show all jamiats
          </button>
        )}
      </div>

      <div className="count-tiles">
        {qs.map((q, i) => (
          <article key={q} className={`card count-tile c${i % 2}`}>
            <div className="count-tile-head">
              <span className={`series-dot c${i % 2}`} aria-hidden />
              <span className="count-tile-label">{shortLabel(q)}</span>
              <span className="muted small">· {scopeName}</span>
            </div>
            <div className="count-tile-num">{member && member.values[i] === null ? '–' : fmt(scopeTotals[i].sum)}</div>
            <p className="count-tile-q">{q}</p>
            <p className="muted small count-tile-foot">
              {member
                ? member.values[i] === null
                  ? 'This jamaat left it blank'
                  : 'Mumineen reported by this jamaat'
                : `From ${scopeTotals[i].given} jamaat${scopeTotals[i].given === 1 ? '' : 's'}${
                    scopeTotals[i].blank ? ` · ${scopeTotals[i].blank} left it blank` : ''
                  }`}
            </p>
          </article>
        ))}
      </div>

      {!member && (
        <div className="card counts-table">
          <div className="counts-table-head">
            <strong>{group ? `Jamaats in ${group.name}` : 'By jamiat'}</strong>
            <span className="muted small">Click a row to {group ? 'see that jamaat' : 'see its jamaats'}.</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{group ? 'Jamaat' : 'Jamiat'}</th>
                  {!group && <th className="num">Jamaats</th>}
                  {qs.map((q, i) => (
                    <th key={q} className="num" title={q}>
                      <span className={`series-dot c${i % 2}`} aria-hidden /> {shortLabel(q)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.name}
                    className="click-row"
                    tabIndex={0}
                    onClick={() => (group ? setJamaat(r.name) : pickJamiat(r.name))}
                    onKeyDown={(e) => e.key === 'Enter' && (group ? setJamaat(r.name) : pickJamiat(r.name))}
                  >
                    <td className="name">{r.name}</td>
                    {!group && <td className="num">{r.jamaats.length}</td>}
                    {r.values.map((v, i) => (
                      <td key={i} className="num">
                        <div className="bar-cell">
                          <span className="cell-bar" aria-hidden>
                            <span className={`fill c${i % 2}`} style={{ width: `${(v.sum / max[i]) * 100}%` }} />
                          </span>
                          <span className="cell-num">{v.given ? fmt(v.sum) : '–'}</span>
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  {!group && <td className="num">{scope.length}</td>}
                  {scopeTotals.map((t, i) => (
                    <td key={i} className="num">{fmt(t.sum)}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
