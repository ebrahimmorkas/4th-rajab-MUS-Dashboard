export default function StatTile({ icon, label, value, hint, accent = 'emerald' }) {
  return (
    <div className={`stat-tile ${accent}`}>
      <div className="stat-icon" aria-hidden>
        {icon}
      </div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );
}
