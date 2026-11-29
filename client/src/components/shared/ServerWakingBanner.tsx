import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { subscribeSlowServer } from '../../api/client';

export function ServerWakingBanner() {
  const [isSlow, setIsSlow] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    return subscribeSlowServer((slow) => {
      setIsSlow(slow);
      if (!slow) {
        setDismissed(false);
      }
    });
  }, []);

  if (!isSlow || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-brand-primary/10 border-b border-brand-primary/25 px-4 py-2 text-xs text-text-main flex items-center justify-between gap-3 shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Loader2 className="w-3.5 h-3.5 text-brand-primary animate-spin shrink-0" />
        <span className="truncate">
          Server is waking up from idle — your request will complete automatically.
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="btn-icon shrink-0"
        aria-label="Dismiss server waking notice"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
