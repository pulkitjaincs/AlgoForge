import { useState, useCallback, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import confetti from 'canvas-confetti';
import {
  Zap,
  ExternalLink,
  AlertCircle,
  Eye,
  EyeOff,
  Calendar,
  BookOpen,
} from 'lucide-react';
import { Question } from '@algoforge/shared';
import { useReviewQueue, useReviewStats, useReviewForecast } from '../hooks/useReview';
import { useAddAttempt } from '../hooks/useQuestions';
import { extractApiError } from '../api/client';
import { getPlatformConfig } from '../utils/platforms';
import { formatUtcDateLabel } from '../utils/date';

function previewSm2Interval(
  question: Partial<Question>,
  confidence: number,
  hintsUsed = 0
): string {
  const prevEf = question.easeFactor ?? 2.5;
  const prevReps = question.repetitions ?? 0;
  const prevInterval = question.intervalDays ?? 0;
  const baseQ = confidence <= 1 ? 0 : confidence === 2 ? 2 : confidence;
  const q = Math.max(0, Math.min(5, baseQ - Math.min(2, Math.max(0, hintsUsed))));

  if (q < 3) {
    return confidence <= 1 ? '<1d' : '1d';
  }
  let days = 1;
  if (prevReps === 0) {
    days = confidence === 5 ? 3 : 1;
  } else if (prevReps === 1) {
    days = 6;
  } else {
    days = Math.max(1, Math.round(prevInterval * prevEf));
  }
  return `${days}d`;
}

function getDifficultyBadgeClass(difficulty?: string): string {
  switch (difficulty) {
    case 'Basic':
      return 'badge-basic';
    case 'Easy':
      return 'badge-easy';
    case 'Hard':
      return 'badge-hard';
    default:
      return 'badge-medium';
  }
}

export default function ReviewPage() {
  const queueQuery = useReviewQueue();
  const statsQuery = useReviewStats();
  const forecastQuery = useReviewForecast(14);
  const addAttempt = useAddAttempt();

  const [ratedIds, setRatedIds] = useState<string[]>([]);
  const [isRevealed, setIsRevealed] = useState(false);

  const queue: any[] = useMemo(() => queueQuery.data || [], [queueQuery.data]);

  // Drive active card from the head of live unrated queue (eliminates queue-skip bug!)
  const remainingQueue = useMemo(
    () => queue.filter((q) => !ratedIds.includes(q.id)),
    [queue, ratedIds]
  );

  const currentQuestion = remainingQueue[0];
  const initialTotal = Math.max(queue.length, remainingQueue.length + ratedIds.length);
  const completedCount = ratedIds.length;

  const submitAttempt = useCallback(
    (confidenceScore: number) => {
      if (!currentQuestion || addAttempt.isPending) return;
      const targetId = currentQuestion.id;
      const willCompleteQueue = remainingQueue.length <= 1;

      addAttempt.mutate(
        {
          questionId: targetId,
          payload: {
            confidence: confidenceScore,
            isRevision: true,
          },
        },
        {
          onSuccess: () => {
            setRatedIds((prev) => (prev.includes(targetId) ? prev : [...prev, targetId]));
            setIsRevealed(false);
            if (willCompleteQueue) {
              confetti({
                particleCount: 90,
                spread: 70,
                origin: { y: 0.6 },
              });
            }
          },
        }
      );
    },
    [currentQuestion, remainingQueue.length, addAttempt]
  );

  // Space to reveal notes/ratings; 1-5 to rate when revealed (ignore inputs/modifiers)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Space' && currentQuestion) {
        e.preventDefault();
        setIsRevealed((prev) => !prev);
        return;
      }

      if (isRevealed && currentQuestion) {
        const key = parseInt(e.key, 10);
        if (key >= 1 && key <= 5) {
          e.preventDefault();
          submitAttempt(key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQuestion, isRevealed, submitAttempt]);

  if (queueQuery.isLoading || statsQuery.isLoading) {
    return (
      <div className="py-20 text-center space-y-3 text-text-muted">
        <Helmet>
          <title>Review Queue — AlgoForge</title>
        </Helmet>
        <div className="w-8 h-8 border-2 border-brand-primary/25 border-t-brand-primary rounded-full animate-spin mx-auto" />
        <p className="text-xs font-mono uppercase tracking-wider">Loading Review Queue...</p>
      </div>
    );
  }

  if (queueQuery.isError) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <Helmet>
          <title>Review Queue — AlgoForge</title>
        </Helmet>
        <div className="surface-card p-6 border-danger/30 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-text-main">
                Failed to load review queue
              </h2>
              <p className="text-xs text-text-muted mt-1">
                {extractApiError(queueQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => queueQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const stats = statsQuery.data;
  const dueToday = stats?.dueToday ?? stats?.dueCount ?? remainingQueue.length;
  const forecast = forecastQuery.data || [];
  const maxForecast = Math.max(
    1,
    ...forecast.map((d: any) => Number(d.count ?? d.dueCount ?? 0))
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <Helmet>
        <title>Review Queue — AlgoForge</title>
      </Helmet>

      {/* Header & SM-2 Stats */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-border-subtle">
        <div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Spaced Repetition Review
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Press <kbd className="px-1.5 py-0.5 rounded bg-bg-elevated border border-border-subtle font-mono">Space</kbd> to reveal notes &amp; recall buttons, then <kbd className="px-1.5 py-0.5 rounded bg-bg-elevated border border-border-subtle font-mono">1–5</kbd> to schedule.
          </p>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <div className="px-3 py-1.5 rounded-lg bg-bg-surface border border-border-subtle text-xs">
            <span className="text-text-muted">Due: </span>
            <strong className="font-mono text-text-main">{dueToday}</strong>
          </div>
          {stats?.retentionRate !== undefined && (
            <div className="px-3 py-1.5 rounded-lg bg-bg-surface border border-border-subtle text-xs">
              <span className="text-text-muted">Retention: </span>
              <strong className="font-mono text-success">{stats.retentionRate}%</strong>
            </div>
          )}
          {stats?.lapsesCount !== undefined && (
            <div className="px-3 py-1.5 rounded-lg bg-bg-surface border border-border-subtle text-xs">
              <span className="text-text-muted">Lapses: </span>
              <strong className="font-mono text-warning">{stats.lapsesCount}</strong>
            </div>
          )}
        </div>
      </header>

      {/* Active Card or All Caught Up */}
      {!currentQuestion ? (
        <div className="surface-card p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-xl bg-success/15 border border-success/25 flex items-center justify-center">
            <Zap className="w-7 h-7 text-success" />
          </div>
          <h2 className="text-2xl font-bold text-text-main">All Caught Up</h2>
          <p className="text-sm text-text-muted max-w-md mx-auto">
            No due reviews remain right now. Check the 14-day forecast below or jump into fresh practice.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/app/practice" className="btn-primary text-xs">
              Open Practice Studio
            </Link>
            <Link to="/app/sheet" className="btn-secondary text-xs">
              Browse Sheet
            </Link>
          </div>
        </div>
      ) : (
        <div className="surface-card p-6 md:p-8 relative overflow-hidden space-y-6">
          <div className="absolute top-0 left-0 w-full h-1 bg-bg-elevated">
            <div
              className="h-full bg-brand-primary transition-all duration-300"
              style={{
                width: `${initialTotal > 0 ? Math.min(100, (completedCount / initialTotal) * 100) : 0}%`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge ${getDifficultyBadgeClass(currentQuestion.difficulty)}`}>
                  {currentQuestion.difficulty || 'Medium'}
                </span>
                <span className="badge bg-bg-elevated border border-border-subtle text-text-muted font-mono">
                  {getPlatformConfig(currentQuestion.platform).name}
                </span>
                {currentQuestion.topic?.title && (
                  <span className="badge bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                    {currentQuestion.topic.title}
                  </span>
                )}
                <span className="text-xs font-mono text-text-muted tabular-nums ml-auto sm:ml-0">
                  Remaining: {remainingQueue.length}
                </span>
              </div>

              <h2 className="text-2xl font-bold text-text-main">{currentQuestion.title}</h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/app/practice/${currentQuestion.id}`}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Studio
              </Link>
              {currentQuestion.problemUrl && currentQuestion.problemUrl !== '#' && (
                <a
                  href={currentQuestion.problemUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-xs py-1.5 px-3"
                >
                  Open Problem
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>

          {/* Notes Reveal Area */}
          <div className="border-y border-border-subtle py-6 space-y-5">
            {!isRevealed ? (
              <div className="text-center space-y-4 py-4">
                <p className="text-sm text-text-muted max-w-md mx-auto">
                  Recall the optimal invariant, edge cases, and Big-O complexity before revealing your notes.
                </p>
                <button
                  type="button"
                  onClick={() => setIsRevealed(true)}
                  className="btn-primary px-6 py-2.5"
                >
                  <Eye className="w-4 h-4" />
                  Reveal Notes &amp; Rate Recall (Space)
                </button>
              </div>
            ) : (
              <div className="space-y-6 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                    Saved Notes &amp; Takeaways
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsRevealed(false)}
                    className="btn-ghost text-xs py-1 px-2"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    Hide
                  </button>
                </div>

                <div className="p-4 rounded-lg bg-bg-elevated border border-border-subtle font-mono text-xs text-text-main whitespace-pre-wrap leading-relaxed">
                  {currentQuestion.notes?.trim()
                    ? currentQuestion.notes
                    : 'No saved notes for this problem yet.'}
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-text-main text-center">
                    Rate your recall (keys 1–5)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { s: 1, l: 'Again' },
                      { s: 2, l: 'Hard' },
                      { s: 3, l: 'Good' },
                      { s: 4, l: 'Easy' },
                      { s: 5, l: 'Trivial' },
                    ].map(({ s, l }) => {
                      const nextLabel = previewSm2Interval(currentQuestion, s, 0);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => submitAttempt(s)}
                          disabled={addAttempt.isPending}
                          className="p-3 rounded-lg border border-border-subtle bg-bg-elevated hover:border-brand-primary hover:bg-brand-primary/10 transition-colors flex flex-col items-center justify-center group cursor-pointer disabled:opacity-50"
                        >
                          <span className="text-lg font-bold font-mono text-text-main group-hover:text-brand-primary tabular-nums">
                            {s}
                          </span>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                            {l}
                          </span>
                          <span className="text-[11px] font-mono text-brand-primary mt-0.5 tabular-nums">
                            {nextLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 14-Day SM-2 Review Workload Forecast */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-primary" />
            14-Day Review Workload Forecast
          </h3>
          {stats?.upcoming7d !== undefined && (
            <span className="text-xs font-mono text-text-muted tabular-nums">
              Next 7d: {stats.upcoming7d} scheduled
            </span>
          )}
        </div>

        {forecastQuery.isLoading ? (
          <div className="h-24 rounded-lg bg-bg-elevated animate-pulse" />
        ) : forecast.length === 0 ? (
          <p className="text-xs text-text-muted">No upcoming scheduled reviews.</p>
        ) : (
          <div className="grid grid-cols-14 gap-1.5 items-end h-28 pt-4">
            {forecast.map((day: any, idx: number) => {
              const count = Number(day.count ?? day.dueCount ?? 0);
              const pct = count > 0 ? Math.max(12, Math.round((count / maxForecast) * 100)) : 4;
              return (
                <div
                  key={day.date || idx}
                  className="flex flex-col items-center gap-1.5 h-full justify-end group"
                  title={`${formatUtcDateLabel(day.date)}: ${count} due`}
                >
                  <span className="text-[10px] font-mono text-text-muted tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
                    {count}
                  </span>
                  <div
                    className={`w-full rounded-t transition-colors ${
                      count > 0 ? 'bg-brand-primary/80 group-hover:bg-brand-primary' : 'bg-bg-elevated'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[9px] font-mono text-text-muted tabular-nums">
                    {String(day.date || '').slice(8, 10)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
