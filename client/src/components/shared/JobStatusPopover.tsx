import { useState, useRef, useEffect } from 'react';
import { Activity, CheckCircle2, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { useJobs, useRetryJob } from '../../hooks/useJobs';
import { useUIStore } from '../../store/useUIStore';
import { formatRelativeTime } from '../../utils/date';

export function JobStatusPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { data: jobs = [], isLoading } = useJobs();
  const retryJob = useRetryJob();
  const syncState = useUIStore((s) => s.syncState);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const activeJobs = jobs.filter((j) => j.status === 'PENDING' || j.status === 'ACTIVE');
  const failedJobs = jobs.filter((j) => j.status === 'FAILED');
  const isActive = syncState.isSyncing || activeJobs.length > 0;

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`btn-icon relative flex items-center gap-1.5 px-2 py-1.5 ${
          isActive ? 'text-brand-primary bg-brand-primary/10' : ''
        }`}
        aria-label="Background jobs"
        aria-expanded={isOpen}
        title="Background jobs & sync status"
      >
        {isActive ? (
          <Loader2 className="w-4 h-4 animate-spin text-brand-primary" />
        ) : (
          <Activity className="w-4 h-4" />
        )}
        {isActive && (
          <span className="text-[11px] font-mono font-semibold tabular-nums hidden sm:inline">
            {syncState.isSyncing ? `${syncState.percent}%` : activeJobs.length}
          </span>
        )}
        {!isActive && failedJobs.length > 0 && (
          <span className="w-2 h-2 rounded-full bg-danger absolute top-1 right-1" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-bg-surface border border-border-subtle shadow-xl rounded-xl overflow-hidden z-50 animate-fade-in">
          <div className="px-4 py-3 border-b border-border-subtle bg-bg-elevated flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-main">
              Background Jobs
            </span>
            <span className="text-[11px] font-mono text-text-muted tabular-nums">
              {activeJobs.length} active
            </span>
          </div>

          {syncState.isSyncing && (
            <div className="p-3 border-b border-border-subtle bg-brand-primary/5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-text-main">Platform Sync</span>
                <span className="font-mono text-brand-primary tabular-nums">{syncState.percent}%</span>
              </div>
              <div className="progress-bar">
                <div
                  className="progress-bar-fill"
                  style={{ width: `${Math.min(100, Math.max(4, syncState.percent))}%` }}
                />
              </div>
              {syncState.message && (
                <p className="text-[11px] text-text-muted truncate">{syncState.message}</p>
              )}
            </div>
          )}

          <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle">
            {isLoading ? (
              <div className="p-4 text-xs text-text-muted text-center">Loading jobs...</div>
            ) : jobs.length === 0 ? (
              <div className="p-6 text-xs text-text-muted text-center">
                No recent background jobs.
              </div>
            ) : (
              jobs.slice(0, 8).map((job) => (
                <div key={job.id} className="p-3 flex items-start justify-between gap-2 text-xs">
                  <div className="flex items-start gap-2 min-w-0">
                    {job.status === 'COMPLETED' ? (
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                    ) : job.status === 'FAILED' ? (
                      <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    ) : (
                      <Loader2 className="w-4 h-4 text-brand-primary animate-spin shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-text-main truncate">{job.jobType}</p>
                      <p className="text-[11px] text-text-muted truncate">
                        {job.error || `${job.status} · ${formatRelativeTime(job.updatedAt)}`}
                      </p>
                    </div>
                  </div>
                  {job.status === 'FAILED' && (
                    <button
                      type="button"
                      onClick={() => retryJob.mutate(job.id)}
                      disabled={retryJob.isPending}
                      className="btn-secondary px-2 py-1 text-[11px] shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Retry
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
