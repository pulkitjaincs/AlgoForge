import React from 'react';
import { Target, Zap, Activity, Github, CheckSquare } from 'lucide-react';

interface HeroStatsBarProps {
  aggregateStats: {
    totalSolved: number;
    githubContributions: number;
    sheetSolved?: number;
    sheetTotal?: number;
  };
  computedStreaks: {
    currentStreak: number;
    maxStreak: number;
    revisionStreak?: number;
  };
  dueReviewsCount?: number;
  githubUsername?: string;
}

export function HeroStatsBar({
  aggregateStats,
  computedStreaks,
  dueReviewsCount,
  githubUsername,
}: HeroStatsBarProps) {
  const CardWrapper = githubUsername ? 'a' : 'div';
  const cardProps = githubUsername
    ? {
        href: `https://github.com/${githubUsername}`,
        target: '_blank',
        rel: 'noopener noreferrer',
      }
    : {};

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div className="surface-card p-4 flex items-center gap-3.5">
        <div className="p-2.5 bg-brand-primary/12 rounded-lg border border-brand-primary/20 shrink-0">
          <Target className="text-brand-primary w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold text-text-main tabular-nums">
            {aggregateStats.totalSolved}
          </p>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
            {aggregateStats.sheetSolved !== undefined
              ? `Platform Solved · ${aggregateStats.sheetSolved} Sheet`
              : 'Platform Solved'}
          </p>
        </div>
      </div>

      <div className="surface-card p-4 flex items-center gap-3.5">
        <div className="p-2.5 bg-warning/12 rounded-lg border border-warning/20 shrink-0">
          <Zap className="text-warning w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold text-text-main tabular-nums">
            {computedStreaks.currentStreak}
            {computedStreaks.revisionStreak !== undefined && (
              <span className="text-xs font-mono text-text-muted ml-1.5">
                / {computedStreaks.revisionStreak} rev
              </span>
            )}
          </p>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
            Solve Streak (Max {computedStreaks.maxStreak}d)
          </p>
        </div>
      </div>

      {dueReviewsCount !== undefined ? (
        <div className="surface-card p-4 flex items-center gap-3.5">
          <div className="p-2.5 bg-success/12 rounded-lg border border-success/20 shrink-0">
            <CheckSquare className="text-success w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold text-text-main tabular-nums">{dueReviewsCount}</p>
            <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
              Due SM-2 Reviews
            </p>
          </div>
        </div>
      ) : (
        <div className="surface-card p-4 flex items-center gap-3.5">
          <div className="p-2.5 bg-success/12 rounded-lg border border-success/20 shrink-0">
            <Activity className="text-success w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold text-text-main tabular-nums">
              {computedStreaks.maxStreak}
            </p>
            <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
              Max Streak
            </p>
          </div>
        </div>
      )}

      <CardWrapper
        {...(cardProps as React.AnchorHTMLAttributes<HTMLAnchorElement> &
          React.HTMLAttributes<HTMLDivElement>)}
        className={`surface-card p-4 flex items-center gap-3.5 ${
          githubUsername ? 'hover:border-border-strong cursor-pointer transition-colors' : ''
        }`}
      >
        <div className="p-2.5 bg-bg-elevated rounded-lg border border-border-subtle shrink-0">
          <Github className="text-text-main w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold text-text-main tabular-nums">
            {aggregateStats.githubContributions}
          </p>
          <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
            {githubUsername ? `GitHub (@${githubUsername})` : 'GitHub Contributions'}
          </p>
        </div>
      </CardWrapper>
    </div>
  );
}
