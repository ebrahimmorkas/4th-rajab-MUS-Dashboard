export default function LiveBadge({ syncedAt, error }) {
  return (
    <span className={`live-badge${error ? ' off' : ''}`}>
      <span className="pulse" aria-hidden />
      {error ? 'Reconnecting' : 'Live'}
      {syncedAt && <span className="live-time">· {new Date(syncedAt).toLocaleTimeString()}</span>}
    </span>
  );
}
