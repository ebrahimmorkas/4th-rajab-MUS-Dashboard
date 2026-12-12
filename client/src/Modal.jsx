import { useEffect, useRef } from 'react';

/** Accessible popup shell: closes on Esc, on the ✕ button and on a click outside. */
export default function Modal({ title, subtitle, eyebrow, onClose, onBack, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    // With stacked popups, Esc closes only the top one.
    const onKey = (e) => {
      const all = document.querySelectorAll('.overlay');
      if (e.key === 'Escape' && all[all.length - 1] === ref.current) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div ref={ref} className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label="Back">
              ←
            </button>
          )}
          <div className="modal-titles">
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
