import { useEffect, useRef } from 'react';

/**
 * Dropdown of Excel downloads.
 * items: [{ key, label, hint, href }]
 */
export default function DownloadMenu({ title, items, label = '⬇ Download Excel ▾', className = 'btn gold' }) {
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current?.open && !ref.current.contains(e.target) && (ref.current.open = false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return (
    <details className="menu" ref={ref}>
      <summary className={className}>{label}</summary>
      <div className="menu-panel card">
        {title && <div className="menu-title">{title}</div>}
        {items.map((it) => (
          <a key={it.key} className="menu-item" href={it.href} download onClick={() => (ref.current.open = false)}>
            <strong>{it.label}</strong>
            {it.hint && <span>{it.hint}</span>}
          </a>
        ))}
      </div>
    </details>
  );
}
