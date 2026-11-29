import React, { useMemo, useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Filter,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Target,
  Map as MapIcon,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { usersApi } from '../api/users';
import { extractApiError } from '../api/client';
import { useUser } from '../hooks/useAuth';
import {
  useAnalyticsSummary,
  useTopicMastery,
  useWeakAreas,
  useVelocity,
  useAnalyticsHeatmap,
  useDiagnostics,
  useReadiness,
  useStreaks,
} from '../hooks/useAnalytics';
import { useIntegrations, useIntegrationHeatmap } from '../hooks/useIntegrations';
import { useDailyPlan } from '../hooks/usePractice';
import { useTopicStats } from '../hooks/useTopics';
import { useReviewStats } from '../hooks/useReview';
import {
  useActiveStudyPath,
  useGenerateStudyPath,
  useRebalanceStudyPath,
} from '../hooks/useAI';
import {
  computeUtcStreaks,
  parseUtcDateKey,
  todayUtcDateKey,
  addUtcDays,
  toUtcDateKey,
} from '../utils/date';
import { HeroStatsBar } from '../components/features/dashboard/HeroStatsBar';
import { ActivityHeatmap } from '../components/features/dashboard/ActivityHeatmap';
import { PlatformCards } from '../components/features/dashboard/PlatformCards';
import { Charts } from '../components/features/dashboard/Charts';
import { FocusPlan } from '../components/features/dashboard/FocusPlan';
import { AICoachCard } from '../components/features/ai/AICoachCard';
import { Modal } from '../components/shared/Modal';

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const { data: integrations, isLoading: isIntegrationsLoading } = useIntegrations();
  const { data: topicStats } = useTopicStats();
  const { data: reviewStats } = useReviewStats();
  const { data: streaks } = useStreaks();

  const availablePlatforms = useMemo(() => {
    const list = ['local'];
    integrations?.forEach((i) => {
      if (!list.includes(i.platform) && i.platform !== 'github') {
        list.push(i.platform);
      }
    });
    return list;
  }, [integrations]);

  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['local']);
  const [hasAutoSelected, setHasAutoSelected] = useState(false);

  useEffect(() => {
    if (integrations && !hasAutoSelected && availablePlatforms.length > 1) {
      setSelectedPlatforms(availablePlatforms);
      setHasAutoSelected(true);
    }
  }, [integrations, availablePlatforms, hasAutoSelected]);

  const summaryQuery = useAnalyticsSummary(selectedPlatforms);
  const masteryQuery = useTopicMastery();
  const weakAreasQuery = useWeakAreas();
  const velocityQuery = useVelocity('weekly', selectedPlatforms);
  const heatmapQuery = useAnalyticsHeatmap();
  const integrationHeatmapQuery = useIntegrationHeatmap();
  const dailyPlanQuery = useDailyPlan();
  const diagnosticsQuery = useDiagnostics();
  const readinessQuery = useReadiness();
  const studyPathQuery = useActiveStudyPath();
  const generateStudyPath = useGenerateStudyPath();
  const rebalanceStudyPath = useRebalanceStudyPath();

  const [heatmapRange, setHeatmapRange] = useState(user?.defaultHeatmapRange || '1year');
  const [isPathModalOpen, setIsPathModalOpen] = useState(false);
  const [pathForm, setPathForm] = useState({
    targetRole: 'SDE-2 Backend / Systems',
    weeklyHours: 12,
    targetDate: '',
  });

  useEffect(() => {
    if (user?.defaultHeatmapRange) {
      setHeatmapRange(user.defaultHeatmapRange);
    }
  }, [user?.defaultHeatmapRange]);

  const updateRangeMutation = useMutation({
    mutationFn: (range: string) => usersApi.updateProfile({ defaultHeatmapRange: range }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
    },
  });

  const handleRangeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setHeatmapRange(val);
    updateRangeMutation.mutate(val);
  };

  // Strict Platform vs Sheet isolation (AGENTS.md Rule 5)
  const aggregateStats = useMemo(() => {
    let totalSolved = 0;
    let githubContributions = 0;

    integrations?.forEach((int) => {
      if (int.platform === 'github') {
        githubContributions += int.contributions || 0;
      } else {
        totalSolved += int.solvedCount || 0;
      }
    });

    return {
      totalSolved,
      githubContributions,
      sheetSolved: topicStats?.solved,
      sheetTotal: topicStats?.total,
    };
  }, [integrations, topicStats]);

  const combinedHeatmap = useMemo(() => {
    const map = new Map<string, { count: number; platforms: Record<string, number> }>();

    heatmapQuery.data?.forEach((h: { date: string; count: number }) => {
      const key = toUtcDateKey(h.date);
      if (!key) return;
      const existing = map.get(key) || { count: 0, platforms: {} };
      existing.count += h.count;
      existing.platforms.local = (existing.platforms.local || 0) + h.count;
      map.set(key, existing);
    });

    integrationHeatmapQuery.data?.forEach(
      (h: { date: string; count: number; platforms?: Record<string, number> }) => {
        const key = toUtcDateKey(h.date);
        if (!key) return;
        const existing = map.get(key) || { count: 0, platforms: {} };
        existing.count += h.count;
        if (h.platforms) {
          Object.entries(h.platforms).forEach(([p, c]) => {
            existing.platforms[p] = (existing.platforms[p] || 0) + Number(c || 0);
          });
        }
        map.set(key, existing);
      }
    );

    return Array.from(map.entries()).map(([date, val]) => ({
      date,
      count: val.count,
      platforms: val.platforms,
    }));
  }, [heatmapQuery.data, integrationHeatmapQuery.data]);

  const heatmapYears = useMemo(() => {
    const years = new Set<number>();
    combinedHeatmap.forEach((h) => {
      const yr = Number(h.date.slice(0, 4));
      if (Number.isFinite(yr) && yr > 1970) years.add(yr);
    });
    years.add(new Date().getUTCFullYear());
    return Array.from(years).sort((a, b) => b - a);
  }, [combinedHeatmap]);

  const computedStreaks = useMemo(() => {
    const utcStreaks = computeUtcStreaks(combinedHeatmap);
    return {
      currentStreak: Math.max(utcStreaks.currentStreak, streaks?.solveStreak ?? 0),
      maxStreak: utcStreaks.maxStreak,
      revisionStreak: streaks?.revisionStreak,
    };
  }, [combinedHeatmap, streaks]);

  const { startDate, endDate, daysDiff } = useMemo(() => {
    const todayKey = todayUtcDateKey();
    let startKey = addUtcDays(todayKey, -365);
    let endKey = todayKey;

    if (heatmapRange === '6months') {
      startKey = addUtcDays(todayKey, -183);
    } else if (heatmapRange === '1year') {
      startKey = addUtcDays(todayKey, -365);
    } else {
      const year = parseInt(heatmapRange, 10);
      if (Number.isFinite(year) && year >= 2000 && year <= 2100) {
        startKey = `${year}-01-01`;
        endKey = `${year}-12-31`;
      }
    }

    const start = parseUtcDateKey(startKey);
    const end = parseUtcDateKey(endKey);
    const diff = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
    return { startDate: start, endDate: end, daysDiff: diff };
  }, [heatmapRange]);

  const scopeLabel = useMemo(() => {
    if (selectedPlatforms.length === availablePlatforms.length && availablePlatforms.length > 1) {
      return 'All Sources';
    }
    return selectedPlatforms
      .map((p) => (p === 'local' ? 'AlgoForge' : p))
      .join(' + ');
  }, [selectedPlatforms, availablePlatforms]);

  const isBrandNewUser =
    !summaryQuery.isLoading &&
    !summaryQuery.isError &&
    !isIntegrationsLoading &&
    summaryQuery.data?.totalQuestions === 0 &&
    (!integrations || integrations.length === 0);

  if (isBrandNewUser) {
    return (
      <div className="py-12 flex flex-col items-center justify-center animate-fade-in">
        <Helmet>
          <title>Dashboard — AlgoForge</title>
        </Helmet>
        <div className="surface-card max-w-lg w-full p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto bg-brand-primary/12 border border-brand-primary/25 rounded-xl flex items-center justify-center">
            <Plus className="w-7 h-7 text-brand-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-text-main">Welcome to AlgoForge!</h1>
            <p className="text-sm text-text-muted leading-relaxed">
              Add topics to your DSA sheet or link LeetCode, Codeforces, and GitHub to activate telemetry, SM-2 scheduling, and AI study coaching.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/app/sheet" className="btn-primary w-full sm:w-auto px-6 py-2.5">
              Open Sheet Workbench
            </Link>
            <Link to="/app/integrations" className="btn-secondary w-full sm:w-auto px-6 py-2.5">
              Link Platforms
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const summary = summaryQuery.data;
  const difficultyData = summary
    ? [
        { name: 'Basic', value: summary.solvedByDifficulty?.Basic || 0, color: 'var(--diff-basic)' },
        { name: 'Easy', value: summary.solvedByDifficulty?.Easy || 0, color: 'var(--diff-easy)' },
        { name: 'Medium', value: summary.solvedByDifficulty?.Medium || 0, color: 'var(--diff-medium)' },
        { name: 'Hard', value: summary.solvedByDifficulty?.Hard || 0, color: 'var(--diff-hard)' },
      ]
    : [];

  const radarData = (masteryQuery.data || []).map((t: any) => ({
    subject: t.title,
    A: t.percentage,
    fullMark: 100,
  }));

  const lineData = (velocityQuery.data || []).map((v: any) => ({
    name: v.period,
    solved: v.count,
  }));

  const githubUsername = integrations?.find((i) => i.platform === 'github')?.username;
  const dueReviewsCount = reviewStats?.dueToday ?? reviewStats?.dueCount ?? 0;

  const readiness = readinessQuery.data as any;
  const readinessScore = readiness?.score ?? 0;
  const readinessLevel = readiness?.level || readiness?.tier || 'Building Momentum';
  const readinessBreakdown = readiness?.breakdown || {};

  const diagnosticsList = diagnosticsQuery.data || [];
  const studyPath = studyPathQuery.data;

  const handleCreatePath = (e: React.FormEvent) => {
    e.preventDefault();
    generateStudyPath.mutate(
      {
        targetRole: pathForm.targetRole.trim(),
        weeklyHours: Number(pathForm.weeklyHours) || 10,
        targetDate: pathForm.targetDate || undefined,
      },
      {
        onSuccess: () => setIsPathModalOpen(false),
      }
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>Dashboard — AlgoForge</title>
      </Helmet>

      {/* Header & Source Filter Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Analytics Dashboard
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Telemetry across your local sheet and linked competitive coding accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 bg-bg-surface border border-border-subtle px-2.5 py-1.5 rounded-lg">
            <Filter className="w-3.5 h-3.5 text-brand-primary mr-1 shrink-0" />
            <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mr-1">
              Sources:
            </span>
            {availablePlatforms.map((platform) => {
              const active = selectedPlatforms.includes(platform);
              return (
                <button
                  key={platform}
                  type="button"
                  onClick={() => {
                    if (active) {
                      if (selectedPlatforms.length > 1) {
                        setSelectedPlatforms(selectedPlatforms.filter((p) => p !== platform));
                      }
                    } else {
                      setSelectedPlatforms([...selectedPlatforms, platform]);
                    }
                  }}
                  className={`text-xs px-2.5 py-1 rounded-md capitalize font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand-primary text-white'
                      : 'bg-bg-elevated text-text-muted hover:text-text-main'
                  }`}
                >
                  {platform === 'local' ? 'AlgoForge' : platform}
                </button>
              );
            })}
          </div>

          <Link to="/app/integrations" className="btn-secondary text-xs py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" />
            Link Platform
          </Link>
        </div>
      </div>

      {/* Hero KPI Bar */}
      <HeroStatsBar
        aggregateStats={aggregateStats}
        computedStreaks={computedStreaks}
        dueReviewsCount={dueReviewsCount}
        githubUsername={githubUsername}
      />

      {/* Asymmetric 2:1 Bento Row: AI Coach + Readiness & Weak-Spot Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <AICoachCard />

          {/* Active Study Path Summary */}
          <div className="surface-card p-5 border-brand-ai/25">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <MapIcon className="w-4 h-4 text-brand-ai" />
                <h3 className="text-sm font-semibold text-text-main">
                  Adaptive Study Roadmap
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {studyPath && (
                  <button
                    type="button"
                    onClick={() => rebalanceStudyPath.mutate(studyPath.id)}
                    disabled={rebalanceStudyPath.isPending}
                    className="btn-secondary text-xs py-1 px-2.5"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${rebalanceStudyPath.isPending ? 'animate-spin' : ''}`}
                    />
                    Rebalance
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPathModalOpen(true)}
                  className="btn-ai text-xs py-1 px-2.5"
                >
                  <Sparkles className="w-3 h-3" />
                  {studyPath ? 'New Roadmap' : 'Generate Roadmap'}
                </button>
              </div>
            </div>

            {studyPathQuery.isLoading ? (
              <div className="h-20 rounded-lg bg-bg-elevated animate-pulse" />
            ) : studyPathQuery.isError ? (
              <p className="text-xs text-danger">
                {extractApiError(studyPathQuery.error, 'Could not load active study path.')}
              </p>
            ) : studyPath ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                  <span className="font-semibold text-text-main">{studyPath.title}</span>
                  <span className="font-mono tabular-nums">
                    {studyPath.targetRole} · {studyPath.weeklyHours}h/week
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(studyPath.milestones || []).slice(0, 3).map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-bg-elevated border border-border-subtle space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
                        <span>Week {m.week}</span>
                        <span className="tabular-nums">{m.targetSolved} target</span>
                      </div>
                      <p className="text-xs font-semibold text-text-main truncate">{m.title}</p>
                      <p className="text-[11px] text-text-muted truncate">
                        {(m.focusTopics || []).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-muted">
                No active multi-week roadmap yet. Generate a tailored plan based on your target role and weekly hours.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Readiness Score + Weak-Spot Matrix */}
        <div className="space-y-6">
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-primary" />
                Interview Readiness
              </h3>
              {readiness && (
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-brand-primary/12 text-brand-primary">
                  {readinessLevel}
                </span>
              )}
            </div>

            {readinessQuery.isLoading ? (
              <div className="h-32 rounded-lg bg-bg-elevated animate-pulse" />
            ) : readinessQuery.isError ? (
              <WidgetError
                message={extractApiError(readinessQuery.error, 'Readiness unavailable')}
                onRetry={() => readinessQuery.refetch()}
              />
            ) : (
              <>
                <div className="flex items-baseline justify-between">
                  <div className="text-3xl font-bold font-mono text-text-main tabular-nums">
                    {readinessScore}
                    <span className="text-sm text-text-muted font-normal"> / 100</span>
                  </div>
                  {readiness?.daysRemaining !== null && readiness?.daysRemaining !== undefined && (
                    <span className="text-xs font-mono text-text-muted tabular-nums">
                      {readiness.daysRemaining}d left
                    </span>
                  )}
                </div>

                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${readinessScore}%` }} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  {[
                    {
                      label: 'Mastery',
                      val: readinessBreakdown.masteryScore ?? readinessBreakdown.hardReadiness ?? 0,
                    },
                    {
                      label: 'Retention',
                      val: readinessBreakdown.retentionScore ?? readinessBreakdown.retention ?? 0,
                    },
                    {
                      label: 'Consistency',
                      val: readinessBreakdown.consistencyScore ?? readinessBreakdown.consistency ?? 0,
                    },
                    {
                      label: 'Coverage',
                      val: readinessBreakdown.coverageScore ?? readinessBreakdown.coverage ?? 0,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-2 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between"
                    >
                      <span className="text-text-muted">{item.label}</span>
                      <span className="font-mono font-semibold text-text-main">{item.val}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
                <Target className="w-4 h-4 text-warning" />
                Weak-Spot Matrix
              </h3>
              <Link to="/app/practice" className="text-xs font-medium text-brand-primary hover:underline">
                Practice All
              </Link>
            </div>

            {diagnosticsQuery.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-bg-elevated animate-pulse" />
                ))}
              </div>
            ) : diagnosticsQuery.isError ? (
              <WidgetError
                message={extractApiError(diagnosticsQuery.error, 'Diagnostics unavailable')}
                onRetry={() => diagnosticsQuery.refetch()}
              />
            ) : diagnosticsList.length === 0 ? (
              <p className="text-xs text-text-muted p-4 text-center border border-dashed border-border-subtle rounded-lg">
                Tag problems with patterns or log attempts to surface weak-spot diagnostics.
              </p>
            ) : (
              <div className="space-y-2">
                {diagnosticsList.slice(0, 5).map((d: any) => {
                  const total = d.total ?? d.attempts ?? 0;
                  return (
                    <div
                      key={d.pattern}
                      className="p-2.5 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text-main truncate">{d.pattern}</p>
                        <p className="text-[11px] font-mono text-text-muted tabular-nums">
                          {d.solved}/{total} solved · {d.accuracy}% acc
                        </p>
                      </div>
                      <Link
                        to={`/app/practice?pattern=${encodeURIComponent(d.pattern)}`}
                        className="btn-secondary text-[11px] py-1 px-2.5 shrink-0"
                      >
                        Drill
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width UTC Activity Heatmap */}
      {heatmapQuery.isLoading && integrationHeatmapQuery.isLoading ? (
        <div className="surface-card p-5 h-44 animate-pulse" />
      ) : (
        <ActivityHeatmap
          heatmapRange={heatmapRange}
          heatmapYears={heatmapYears}
          handleRangeChange={handleRangeChange}
          combinedHeatmap={combinedHeatmap}
          startDate={startDate}
          endDate={endDate}
          daysDiff={daysDiff}
        />
      )}

      {/* Platform Quick Cards */}
      <PlatformCards integrations={integrations || []} />

      {/* Charts Section with per-widget error/loading */}
      {summaryQuery.isError || velocityQuery.isError || masteryQuery.isError ? (
        <div className="surface-card p-5 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">
                Some telemetry charts failed to load
              </p>
              <p className="text-xs text-text-muted">
                {extractApiError(summaryQuery.error || velocityQuery.error || masteryQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              summaryQuery.refetch();
              velocityQuery.refetch();
              masteryQuery.refetch();
            }}
            className="btn-secondary text-xs shrink-0"
          >
            Retry Charts
          </button>
        </div>
      ) : summaryQuery.isLoading || velocityQuery.isLoading || masteryQuery.isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card h-72 animate-pulse" />
          <div className="surface-card h-72 animate-pulse" />
        </div>
      ) : (
        <Charts
          velocityData={lineData}
          difficultyData={difficultyData}
          radarData={radarData}
          scopeLabel={scopeLabel}
        />
      )}

      {/* Focus Plan & Topic Mastery List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FocusPlan
          weakAreas={weakAreasQuery.data || []}
          dailyPlan={dailyPlanQuery.data || { review: [], weak: [], random: [] }}
        />

        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-main">Topic Mastery Breakdown</h3>
            <Link to="/app/sheet" className="text-xs font-medium text-brand-primary hover:underline">
              Open Sheet
            </Link>
          </div>
          {masteryQuery.isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-9 rounded-lg bg-bg-elevated animate-pulse" />
              ))}
            </div>
          ) : (masteryQuery.data || []).length === 0 ? (
            <p className="text-xs text-text-muted p-4 text-center border border-dashed border-border-subtle rounded-lg">
              No topics added yet. Create topics on the Sheet page to see mastery progress.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {(masteryQuery.data || []).map((t: any) => (
                <Link
                  key={t.topicId}
                  to={`/app/sheet?focus=${encodeURIComponent(t.topicId)}`}
                  className="block p-2.5 rounded-lg bg-bg-elevated border border-border-subtle hover:border-border-strong transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-text-main truncate pr-2">{t.title}</span>
                    <span className="font-mono text-text-muted tabular-nums shrink-0">
                      {t.solved}/{t.total} ({t.percentage}%)
                    </span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-bar-fill" style={{ width: `${t.percentage}%` }} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Generate Study Path Modal */}
      <Modal
        isOpen={isPathModalOpen}
        onClose={() => setIsPathModalOpen(false)}
        title="Generate Adaptive Study Roadmap"
      >
        <form onSubmit={handleCreatePath} className="space-y-4">
          <div>
            <label htmlFor="path-role" className="input-label">
              Target Role
            </label>
            <input
              id="path-role"
              type="text"
              required
              className="input-field"
              value={pathForm.targetRole}
              onChange={(e) => setPathForm({ ...pathForm, targetRole: e.target.value })}
              placeholder="e.g. Google L4 SWE"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="path-hours" className="input-label">
                Weekly Hours
              </label>
              <input
                id="path-hours"
                type="number"
                min={1}
                max={80}
                required
                className="input-field font-mono"
                value={pathForm.weeklyHours}
                onChange={(e) =>
                  setPathForm({ ...pathForm, weeklyHours: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label htmlFor="path-date" className="input-label">
                Target Date (Optional)
              </label>
              <input
                id="path-date"
                type="date"
                className="input-field font-mono"
                value={pathForm.targetDate}
                onChange={(e) => setPathForm({ ...pathForm, targetDate: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsPathModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={generateStudyPath.isPending}
              className="btn-ai"
            >
              {generateStudyPath.isPending ? 'Generating...' : 'Generate Roadmap'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function WidgetError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 flex items-center justify-between gap-2 text-xs">
      <span className="text-danger truncate">{message}</span>
      <button type="button" onClick={onRetry} className="btn-secondary py-1 px-2 text-[11px] shrink-0">
        Retry
      </button>
    </div>
  );
}
