import { useEffect, useState } from 'react';

/** Appears only if the realtime connection stays down for more than a moment. */
export function ConnectionBanner({ connected }: { connected: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (connected) {
      setShow(false);
      return;
    }
    const id = window.setTimeout(() => setShow(true), 1500);
    return () => window.clearTimeout(id);
  }, [connected]);

  if (!show) return null;
  return (
    <div className="conn-banner" role="status">
      <span className="spinner" aria-hidden /> Reconnecting… your moves will sync as soon as you are back online.
    </div>
  );
}
