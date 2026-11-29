import { useState, useEffect } from 'react';
import {
  useAICoachPlan,
  useRefreshAICoachPlan,
  getCoachCooldownKey,
} from '../../../hooks/useAI';
import { useUser } from '../../../hooks/useAuth';
import {
  Sparkles,
  Trophy,
  Target,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export function AICoachCard() {
  const { data: user } = useUser();
  const { data: coach, isLoading, isError, refetch } = useAICoachPlan();
  const refreshMutation = useRefreshAICoachPlan();
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  const cooldownKey = getCoachCooldownKey(user?.id);

  useEffect(() => {
    const updateCooldown = () => {
      const last = Number(localStorage.getItem(cooldownKey) || 0);
      const elapsed = Math.floor((Date.now() - last) / 1000);
      const remaining = Math.max(0, 3600 - elapsed);
      setCooldownSeconds(remaining);
    };

    updateCooldown();
    const interval = setInterval(updateCooldown, 1000);
    return () => clearInterval(interval);
  }, [cooldownKey, refreshMutation.isSuccess]);

  if (isLoading) {
    return (
      <div className="surface-card p-6 border-brand-ai/25 animate-pulse flex flex-col justify-between min-h-[200px]">
        <div className="space-y-3">
          <div className="h-4 w-36 bg-brand-ai/20 rounded" />
          <div className="h-5 w-3/4 bg-bg-elevated rounded" />
          <div className="h-4 w-1/2 bg-bg-elevated rounded" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="surface-card p-5 border-danger/30 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <AlertCircle className="w-5 h-5 text-danger shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text-main">
              AI Study Coach temporarily unavailable
            </p>
            <p className="text-xs text-text-muted">
              Could not load your daily study recommendations.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => refetch()} className="btn-secondary text-xs shrink-0">
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!coach) return null;

  const isCooldownActive = cooldownSeconds > 0;
  const cooldownMinutes = Math.ceil(cooldownSeconds / 60);

  return (
    <div className="surface-card p-5 md:p-6 border-brand-ai/30 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-brand-ai/15 border border-brand-ai/30 text-brand-ai shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-ai">
                AI Study Coach
              </span>
              {coach.contestAlert && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-danger/15 text-danger border border-danger/30 tabular-nums">
                  Contest in {coach.contestAlert.hoursUntil}h
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-main mt-0.5 truncate">
              {coach.headline}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-mono font-medium px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-border-subtle text-text-muted tabular-nums">
            <Clock className="w-3.5 h-3.5 text-brand-ai" />
            <span>{coach.targetMinutes}m</span>
          </div>
          <button
            type="button"
            onClick={() => refreshMutation.mutate()}
            disabled={refreshMutation.isPending || isCooldownActive}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isCooldownActive
                ? 'bg-bg-elevated text-text-muted border border-border-subtle cursor-not-allowed opacity-70'
                : 'bg-brand-ai/12 text-brand-ai border border-brand-ai/30 hover:bg-brand-ai/20'
            }`}
            title={
              isCooldownActive
                ? `Manual refresh locked for ${cooldownMinutes}m`
                : 'Generate fresh AI Coach plan'
            }
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
            <span className="tabular-nums">
              {refreshMutation.isPending
                ? 'Refreshing...'
                : isCooldownActive
                  ? `${cooldownMinutes}m`
                  : 'Refresh'}
            </span>
          </button>
        </div>
      </div>

      <p className="text-sm text-text-muted leading-relaxed">{coach.analysis}</p>

      {coach.contestAlert && (
        <div className="p-3 rounded-lg bg-warning/10 border border-warning/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-warning shrink-0" />
            <div className="text-xs text-text-main truncate">
              <span className="font-semibold text-warning">
                {coach.contestAlert.platform.toUpperCase()}:
              </span>{' '}
              {coach.contestAlert.title}
            </div>
          </div>
          <Link to="/app/contests" className="text-xs font-medium text-warning hover:underline shrink-0">
            View Calendar →
          </Link>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
          <Target className="w-3.5 h-3.5 text-brand-ai" />
          Tactical Recommendations
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {coach.recommendations.map((rec, i) => {
            const targetPath = rec.questionId
              ? `/app/practice/${rec.questionId}`
              : '/app/practice';

            return (
              <Link
                key={i}
                to={targetPath}
                className="p-3 rounded-lg bg-bg-elevated border border-border-subtle hover:border-brand-ai/50 transition-colors flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-semibold text-text-main group-hover:text-brand-ai transition-colors truncate">
                    {rec.title}
                  </span>
                  {rec.difficulty && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-bg-surface text-text-muted border border-border-subtle shrink-0">
                      {rec.difficulty}
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted line-clamp-2">{rec.reason}</p>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-3 border-t border-border-subtle">
        <span className="text-xs text-text-muted">{coach.motivationalTip}</span>
        <Link to="/app/practice" className="btn-ai text-xs shrink-0">
          Launch Practice Session
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
