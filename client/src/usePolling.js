import { useCallback, useEffect, useState } from 'react';

const REFRESH_MS = 10_000;

/** Fetches `url` now, every 10s while the page is visible, and whenever the tab regains focus. */
export function usePolling(url) {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setLoading(true);
      try {
        const res = await fetch(url, { cache: 'no-store' });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        setPayload(body);
        setError(body.stale ? `Showing last saved data: ${body.error}` : '');
      } catch (err) {
        setError(err.message);
      } finally {
        if (manual) setLoading(false);
      }
    },
    [url]
  );

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [load]);

  return { payload, error, loading, reload: () => load(true) };
}
