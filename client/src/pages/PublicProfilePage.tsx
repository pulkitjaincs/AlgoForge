import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import {
  Calendar,
  User,
  ArrowLeft,
  Target,
  Zap,
  Activity,
  Github,
  Copy,
  Check,
  BookOpen,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePublicProfile } from '../hooks/usePublicProfile';
import { usersApi } from '../api/users';
import { getPlatformConfig, getPlatformLabel } from '../utils/platforms';
import {
  computeUtcStreaks,
  parseUtcDateKey,
  todayUtcDateKey,
  addUtcDays,
  toUtcDateKey,
  formatUtcDateLabel,
} from '../utils/date';
import { ThemeToggle } from '../components/shared/ThemeToggle';

function RatingSparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const width = 120;
  const height = 28;
  const coords = points
    .map((val, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((val - min) / span) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      aria-label="Rating history sparkline"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function PublicProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { data: profile, isLoading, error } = usePublicProfile(username || '');
  const [copiedBadge, setCopiedBadge] = useState(false);

  const aggregateStats = useMemo(() => {
    let platformSolved = 0;
    let githubContributions = 0;

    profile?.integrations?.forEach((int) => {
      if (int.platform === 'github') {
        githubContributions += int.contributions || 0;
      } else {
        platformSolved += int.solvedCount || 0;
      }
    });

    const apiPlatformSolved =
      profile?.stats?.platformSolved ?? profile?.stats?.solvedQuestions;
    const totalSolved =
      typeof apiPlatformSolved === 'number' ? apiPlatformSolved : platformSolved;

    return {
      totalSolved,
      localSolved: profile?.stats?.localSolved ?? profile?.stats?.sheetSolved,
      githubContributions,
    };
  }, [profile]);

  const combinedHeatmap = useMemo(() => {
    if (!profile) return [];
    const map = new Map<string, { count: number; platforms: Record<string, number> }>();

    profile.heatmap?.forEach((h) => {
      const key = toUtcDateKey(h.date);
      if (!key) return;
      const existing = map.get(key) || { count: 0, platforms: {} };
      existing.count += h.count;
      existing.platforms.local = (existing.platforms.local || 0) + h.count;
      map.set(key, existing);
    });

    profile.integrations?.forEach((int) => {
      let data = int.activityData;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          data = [];
        }
      }
      if (Array.isArray(data)) {
        data.forEach((h: { date: string; count: number }) => {
          const key = toUtcDateKey(h.date);
          if (!key) return;
          const existing = map.get(key) || { count: 0, platforms: {} };
          existing.count += h.count;
          existing.platforms[int.platform] =
            (existing.platforms[int.platform] || 0) + h.count;
          map.set(key, existing);
        });
      }
    });

    return Array.from(map.entries()).map(([date, val]) => ({
      date,
      count: val.count,
      platforms: val.platforms,
    }));
  }, [profile]);

  const computedStreaks = useMemo(
    () => computeUtcStreaks(combinedHeatmap),
    [combinedHeatmap]
  );

  const { startDate, endDate, daysDiff } = useMemo(() => {
    const todayKey = todayUtcDateKey();
    let startKey = addUtcDays(todayKey, -365);
    let endKey = todayKey;
    const range = profile?.defaultHeatmapRange || '1year';

    if (range === '6months') {
      startKey = addUtcDays(todayKey, -183);
    } else if (range !== '1year') {
      const year = parseInt(range, 10);
      if (Number.isFinite(year) && year >= 2000 && year <= 2100) {
        startKey = `${year}-01-01`;
        endKey = `${year}-12-31`;
      }
    }

    const start = parseUtcDateKey(startKey);
    const end = parseUtcDateKey(endKey);
    const diff = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
    return { startDate: start, endDate: end, daysDiff: diff };
  }, [profile?.defaultHeatmapRange]);

  const ratingByPlatform = useMemo(() => {
    const map = new Map<string, number[]>();
    (profile?.ratingHistory || []).forEach((item) => {
      const arr = map.get(item.platform) || [];
      arr.push(item.rating);
      map.set(item.platform, arr);
    });
    return map;
  }, [profile?.ratingHistory]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-canvas flex flex-col items-center justify-center space-y-3 text-text-muted">
        <Helmet>
          <title>Loading Profile — AlgoForge</title>
        </Helmet>
        <div className="w-8 h-8 border-2 border-brand-primary/25 border-t-brand-primary rounded-full animate-spin" />
        <p className="text-xs font-mono uppercase tracking-wider">Loading profile...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-bg-canvas flex flex-col items-center justify-center p-6 text-center animate-fade-in">
        <Helmet>
          <title>Profile Not Found — AlgoForge</title>
        </Helmet>
        <div className="absolute top-5 right-6">
          <ThemeToggle />
        </div>
        <div className="surface-card p-8 max-w-md w-full space-y-4">
          <div className="w-14 h-14 bg-danger/12 text-danger rounded-xl flex items-center justify-center mx-auto border border-danger/25">
            <User className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-text-main">Profile Not Found</h1>
          <p className="text-xs text-text-muted">
            This user profile does not exist or is set to private.
          </p>
          <Link to="/" className="btn-primary text-xs inline-flex">
            <ArrowLeft className="w-3.5 h-3.5" />
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  const githubUsername = profile.integrations?.find((i) => i.platform === 'github')?.username;
  const badgeMarkdown = profile.username
    ? `![AlgoForge Stats](${window.location.origin}${usersApi.getCardSvgUrl(profile.username)})`
    : '';

  return (
    <div className="min-h-screen bg-bg-canvas text-text-main p-4 md:p-8 lg:p-10 animate-fade-in">
      <Helmet>
        <title>
          {profile.name} (@{profile.username}) — AlgoForge
        </title>
      </Helmet>

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-text-muted hover:text-text-main transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to AlgoForge
          </Link>

          <div className="flex items-center gap-2">
            {badgeMarkdown && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(badgeMarkdown);
                  setCopiedBadge(true);
                  toast.success('GitHub README SVG markdown copied');
                  setTimeout(() => setCopiedBadge(false), 2000);
                }}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                {copiedBadge ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copy README Badge
              </button>
            )}
            <ThemeToggle />
          </div>
        </div>

        {/* Profile Header Card */}
        <div className="surface-card p-6 md:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              loading="lazy"
              className="w-24 h-24 rounded-full border border-border-subtle object-cover bg-bg-elevated shrink-0"
            />
          ) : (
            <div className="w-24 h-24 rounded-full border border-brand-primary/30 bg-brand-primary/12 text-brand-primary flex items-center justify-center text-4xl font-bold shrink-0">
              {profile.name?.charAt(0)?.toUpperCase() || '?'}
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <h1 className="text-2xl font-bold text-text-main">{profile.name}</h1>
              <span className="text-xs font-mono font-semibold text-brand-primary bg-brand-primary/10 px-2 py-0.5 rounded border border-brand-primary/25">
                @{profile.username}
              </span>
            </div>
            {profile.headline && (
              <p className="text-sm font-medium text-text-main">{profile.headline}</p>
            )}
            <p className="text-xs text-text-muted leading-relaxed max-w-2xl">
              {profile.bio || 'Focused on algorithmic problem solving and interview mastery.'}
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-text-muted bg-bg-elevated px-2.5 py-1 rounded-md border border-border-subtle">
                <Calendar className="w-3.5 h-3.5" />
                Joined{' '}
                {new Date(profile.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Hero KPIs (Strict Platform vs Sheet Isolation per AGENTS.md Rule 5) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 tabular-nums">
          <div className="surface-card p-4 flex items-center gap-3">
            <div className="p-2.5 bg-brand-primary/12 rounded-lg border border-brand-primary/20 shrink-0">
              <Target className="text-brand-primary w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-text-main">
                {aggregateStats.totalSolved}
              </p>
              <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
                {aggregateStats.localSolved !== undefined
                  ? `Platform Solved · ${aggregateStats.localSolved} Sheet`
                  : 'Platform Solved'}
              </p>
            </div>
          </div>

          <div className="surface-card p-4 flex items-center gap-3">
            <div className="p-2.5 bg-warning/12 rounded-lg border border-warning/20 shrink-0">
              <Zap className="text-warning w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-text-main">
                {computedStreaks.currentStreak}
              </p>
              <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                Current Streak
              </p>
            </div>
          </div>

          <div className="surface-card p-4 flex items-center gap-3">
            <div className="p-2.5 bg-success/12 rounded-lg border border-success/20 shrink-0">
              <Activity className="text-success w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-text-main">
                {computedStreaks.maxStreak}
              </p>
              <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                Max Streak
              </p>
            </div>
          </div>

          {githubUsername ? (
            <a
              href={`https://github.com/${githubUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              className="surface-card card-hover p-4 flex items-center gap-3"
            >
              <div className="p-2.5 bg-bg-elevated rounded-lg border border-border-subtle shrink-0">
                <Github className="text-text-main w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-bold text-text-main">
                  {aggregateStats.githubContributions}
                </p>
                <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold truncate">
                  GitHub (@{githubUsername})
                </p>
              </div>
            </a>
          ) : (
            <div className="surface-card p-4 flex items-center gap-3">
              <div className="p-2.5 bg-bg-elevated rounded-lg border border-border-subtle shrink-0">
                <Github className="text-text-main w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-bold text-text-main">
                  {aggregateStats.githubContributions}
                </p>
                <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                  GitHub
                </p>
              </div>
            </div>
          )}
        </div>

        {/* UTC-Safe Activity Heatmap */}
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-text-main flex items-center gap-2">
              <Activity className="w-4 h-4 text-brand-primary" />
              Activity Heatmap
            </h2>
            <span className="text-xs font-mono text-text-muted bg-bg-elevated px-2.5 py-1 rounded-md border border-border-subtle">
              {profile.defaultHeatmapRange === '6months'
                ? 'Past 6 Months'
                : profile.defaultHeatmapRange === '1year'
                  ? 'Past 1 Year'
                  : `Year ${profile.defaultHeatmapRange}`}
            </span>
          </div>

          <div className="w-full text-xs overflow-x-auto bg-bg-elevated/60 p-4 rounded-lg border border-border-subtle">
            <div style={{ width: `${Math.max(300, Math.ceil(daysDiff / 7) * 15 + 40)}px` }}>
              <CalendarHeatmap
                startDate={startDate}
                endDate={endDate}
                values={combinedHeatmap}
                classForValue={(value) => {
                  if (!value || value.count === 0) return 'color-empty';
                  return `color-scale-${Math.min(value.count, 4)}`;
                }}
                titleForValue={(value) => {
                  if (!value || value.count === 0) return 'No activity';
                  let text = `${value.count} total on ${formatUtcDateLabel(String(value.date))}`;
                  if (value.platforms) {
                    const breakdown = Object.entries(value.platforms)
                      .map(
                        ([p, c]) =>
                          `${c} ${p === 'github' ? 'commits' : 'submissions'} on ${p}`
                      )
                      .join('\n');
                    if (breakdown) text += `\n\n${breakdown}`;
                  }
                  return text;
                }}
              />
            </div>
          </div>
        </div>

        {/* Platform Cards + Rating Sparklines */}
        {profile.integrations && profile.integrations.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {profile.integrations
              .filter((i) => i.platform !== 'github')
              .map((integration) => {
                const cfg = getPlatformConfig(integration.platform);
                const rankInfo = getPlatformLabel(
                  integration.platform,
                  integration.rating,
                  integration.tier || undefined
                );
                const sparkPoints = ratingByPlatform.get(integration.platform) || [];

                return (
                  <a
                    key={integration.platform}
                    href={`${cfg.url}${integration.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="surface-card card-hover p-4 relative overflow-hidden space-y-3 block"
                  >
                    <div
                      className="absolute top-0 left-0 w-1 h-full"
                      style={{ backgroundColor: rankInfo?.color || cfg.color }}
                    />
                    <div className="flex items-center justify-between gap-2 pl-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`p-2 rounded-lg ${cfg.bg}`}>{cfg.icon}</div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-text-main truncate">
                            {cfg.name}
                          </h3>
                          <p className="text-[11px] font-mono text-text-muted truncate">
                            @{integration.username}
                          </p>
                        </div>
                      </div>
                      {rankInfo && (
                        <span
                          className="px-2 py-0.5 rounded bg-bg-elevated border border-border-subtle text-[10px] font-semibold uppercase"
                          style={{ color: rankInfo.color }}
                        >
                          {rankInfo.label}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 pl-2 tabular-nums">
                      <div>
                        <p className="text-base font-bold font-mono text-text-main">
                          {integration.solvedCount}
                        </p>
                        <p className="text-[10px] text-text-muted uppercase font-semibold">
                          Solved
                        </p>
                      </div>
                      <div>
                        <p className="text-base font-bold font-mono text-text-main">
                          {integration.rating || '—'}
                        </p>
                        <p className="text-[10px] text-text-muted uppercase font-semibold">
                          Rating
                        </p>
                      </div>
                      <div>
                        <p className="text-base font-bold font-mono text-text-main">
                          {integration.maxRating > 0 ? integration.maxRating : '—'}
                        </p>
                        <p className="text-[10px] text-text-muted uppercase font-semibold">
                          Peak
                        </p>
                      </div>
                    </div>

                    {sparkPoints.length >= 2 && (
                      <div className="pt-2 pl-2 border-t border-border-subtle flex items-center justify-between">
                        <span className="text-[10px] font-mono text-text-muted flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" />
                          Trend
                        </span>
                        <RatingSparkline
                          points={sparkPoints}
                          color={rankInfo?.color || cfg.color}
                        />
                      </div>
                    )}
                  </a>
                );
              })}
          </div>
        )}

        {/* Pinned Sheets & Topic Mastery */}
        {(profile.pinnedSheets?.length || profile.topicMastery?.length) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {profile.pinnedSheets && profile.pinnedSheets.length > 0 && (
              <div className="surface-card p-5 space-y-3">
                <h2 className="text-sm font-semibold text-text-main flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-brand-primary" />
                  Pinned Public Sheets
                </h2>
                <div className="space-y-2">
                  {profile.pinnedSheets.map((s) => (
                    <Link
                      key={s.id}
                      to={`/discover?sheet=${encodeURIComponent(s.id)}`}
                      className="block p-3 rounded-lg bg-bg-elevated border border-border-subtle hover:border-border-strong transition-colors"
                    >
                      <p className="text-xs font-semibold text-text-main">{s.title}</p>
                      {s.description && (
                        <p className="text-[11px] text-text-muted line-clamp-1 mt-0.5">
                          {s.description}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {profile.topicMastery && profile.topicMastery.length > 0 && (
              <div className="surface-card p-5 space-y-3">
                <h2 className="text-sm font-semibold text-text-main">
                  Local Sheet Topic Mastery
                </h2>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1 tabular-nums">
                  {profile.topicMastery.slice(0, 8).map((t: any, idx: number) => {
                    const pct = t.percentage ?? t.mastery ?? 0;
                    const label = t.title ?? t.topic ?? 'Topic';
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-text-main font-medium truncate pr-2">
                            {label}
                          </span>
                          <span className="font-mono text-text-muted shrink-0">
                            {t.solved}/{t.total} ({pct}%)
                          </span>
                        </div>
                        <div className="progress-bar">
                          <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
