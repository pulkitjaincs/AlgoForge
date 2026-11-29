import { Link } from 'react-router-dom';
import { Zap, ArrowRight } from 'lucide-react';

interface FocusPlanProps {
  weakAreas: any[];
  dailyPlan: {
    review: any[];
    weak: any[];
    random: any[];
  };
}

export function FocusPlan({ weakAreas = [], dailyPlan }: FocusPlanProps) {
  const queue = [
    ...(dailyPlan?.review || []),
    ...(dailyPlan?.weak || []),
    ...(dailyPlan?.random || []),
  ].slice(0, 5);

  return (
    <div className="surface-card p-5 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
          <Zap className="w-4 h-4 text-brand-primary" />
          Focus & Practice Plan
        </h3>
        <Link to="/app/practice" className="text-xs font-medium text-brand-primary hover:underline">
          Open Studio
        </Link>
      </div>

      <div className="flex-1 space-y-5">
        {weakAreas.length > 0 && (
          <div>
            <h4 className="text-[10px] font-semibold text-text-muted mb-2 uppercase tracking-wider">
              Top Priority Topics
            </h4>
            <div className="flex flex-wrap gap-2">
              {weakAreas.slice(0, 3).map((w: any) => (
                <Link
                  key={w.topicId}
                  to={`/app/sheet?focus=${encodeURIComponent(w.topicId)}`}
                  className="px-2.5 py-1 bg-warning/10 border border-warning/25 rounded-md text-xs text-warning font-medium tabular-nums hover:bg-warning/15 transition-colors"
                >
                  {w.title} ({w.percentage}%)
                </Link>
              ))}
            </div>
          </div>
        )}

        <div>
          <h4 className="text-[10px] font-semibold text-text-muted mb-2 uppercase tracking-wider">
            Today's Queue
          </h4>
          <div className="space-y-1.5">
            {queue.map((q: any) => (
              <Link
                key={q.id}
                to={`/app/practice/${q.id}`}
                className="flex items-center justify-between p-2.5 bg-bg-elevated border border-border-subtle rounded-lg hover:border-border-strong transition-colors group"
              >
                <span className="text-xs font-medium text-text-main group-hover:text-brand-primary transition-colors truncate pr-2">
                  {q.title}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-text-muted group-hover:text-brand-primary shrink-0 transition-colors" />
              </Link>
            ))}
            {queue.length === 0 && (
              <p className="text-text-muted text-xs p-4 text-center border border-dashed border-border-subtle rounded-lg">
                No questions in queue. Add topics on Sheets to build a daily queue.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
