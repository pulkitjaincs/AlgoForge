import { Terminal } from 'lucide-react';

interface LoadingSpinnerProps {
  fullScreen?: boolean;
  label?: string;
}

export const LoadingSpinner = ({
  fullScreen = false,
  label = 'Loading workspace...',
}: LoadingSpinnerProps) => {
  const containerClass = fullScreen
    ? 'flex h-screen bg-bg-canvas items-center justify-center'
    : 'flex py-12 items-center justify-center';

  return (
    <div className={containerClass} role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <div className="p-3 bg-bg-surface border border-border-subtle rounded-xl">
          <Terminal className="w-6 h-6 text-brand-primary animate-pulse" />
        </div>
        <p className="text-text-muted font-mono tracking-wide uppercase text-xs">
          {label}
        </p>
      </div>
    </div>
  );
};
