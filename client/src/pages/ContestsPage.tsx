import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Trophy,
  Calendar,
  Clock,
  ExternalLink,
  Search,
  Flame,
  Radio,
  Sparkles,
  CalendarPlus,
  Bell,
  BellOff,
  Download,
  AlertCircle,
} from 'lucide-react';
import {
  useContests,
  useUserContestRatings,
  useAddContestReminder,
  useRemoveContestReminder,
} from '../hooks/useContests';
import { Contest } from '../api/contests';
import { extractApiError } from '../api/client';
import { getPlatformConfig } from '../utils/platforms';

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours} hr${hours > 1 ? 's' : ''}`;
  return `${minutes} min`;
}

function formatGoogleCalendarUrl(contest: Contest): string {
  const startDate = new Date(contest.startTime);
  const endDate = new Date(startDate.getTime() + contest.durationSeconds * 1000);
  const formatGCalDate = (d: Date) => d.toISOString().replace(/-|:|\.\d+/g, '');
  const datesParam = `${formatGCalDate(startDate)}/${formatGCalDate(endDate)}`;
  const details = `AlgoForge Contest Tracker: ${contest.title} (${contest.platform})\n${contest.url}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
    contest.title
  )}&dates=${datesParam}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(contest.url)}`;
}

function downloadContestIcs(contest: Contest) {
  const start = new Date(contest.startTime);
  const end = new Date(start.getTime() + contest.durationSeconds * 1000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AlgoForge//Contest Tracker//EN',
    'BEGIN:VEVENT',
    `UID:${contest.id}@algoforge`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${contest.title} (${contest.platform})`,
    `URL:${contest.url}`,
    `DESCRIPTION:Contest Link: ${contest.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${contest.platform}-${contest.id}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function ContestsPage() {
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [now, setNow] = useState<number>(() => Date.now());

  // Independent spotlight query (unaffected by list filter)
  const spotlightContestsQuery = useContests('all', 'all');
  const listContestsQuery = useContests(selectedPlatform, selectedStatus);
  const { data: userRatings = [] } = useUserContestRatings();
  const addReminder = useAddContestReminder();
  const removeReminder = useRemoveContestReminder();

  const contestRatings = useMemo(
    () => userRatings.filter((r) => r.platform !== 'github'),
    [userRatings]
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const spotlightContest = useMemo(() => {
    const all = spotlightContestsQuery.data || [];
    const live = all.find((c) => c.status === 'LIVE');
    if (live) return live;
    return all.find(
      (c) => c.status === 'UPCOMING' && new Date(c.startTime).getTime() > now
    );
  }, [spotlightContestsQuery.data, now]);

  const countdown = useMemo(() => {
    if (!spotlightContest) return null;
    const startMs = new Date(spotlightContest.startTime).getTime();
    const diff = Math.max(0, startMs - now);

    return {
      days: Math.floor(diff / 86_400_000),
      hours: Math.floor((diff % 86_400_000) / 3_600_000),
      minutes: Math.floor((diff % 3_600_000) / 60_000),
      seconds: Math.floor((diff % 60_000) / 1000),
      isLive: spotlightContest.status === 'LIVE',
    };
  }, [spotlightContest, now]);

  const filteredContests = useMemo(() => {
    const contests = listContestsQuery.data || [];
    if (!searchQuery.trim()) return contests;
    const q = searchQuery.toLowerCase();
    return contests.filter(
      (c) =>
        c.title.toLowerCase().includes(q) || c.platform.toLowerCase().includes(q)
    );
  }, [listContestsQuery.data, searchQuery]);

  const handleToggleReminder = (contest: Contest) => {
    if (contest.hasReminder) {
      removeReminder.mutate(contest.id);
    } else {
      addReminder.mutate({
        contestId: contest.id,
        data: {
          platform: contest.platform,
          title: contest.title,
          startTime: new Date(contest.startTime).toISOString(),
          leadMinutes: [1440, 60],
        },
      });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>Contests — AlgoForge</title>
      </Helmet>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-brand-primary font-semibold text-xs uppercase tracking-wider mb-1">
            <Trophy className="w-4 h-4" />
            <span>Competitive Programming</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Contest Tracker
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Live &amp; upcoming competitions across LeetCode, Codeforces, CodeChef, and AtCoder in your local timezone.
          </p>
        </div>
      </div>

      {/* Independent Live/Upcoming Spotlight */}
      {spotlightContest && countdown && (
        <div className="surface-card p-6 border-brand-primary/30 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              {countdown.isLive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-danger/15 text-danger border border-danger/30">
                  <Radio className="w-3.5 h-3.5" />
                  LIVE NOW
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-primary/12 text-brand-primary border border-brand-primary/25">
                  <Sparkles className="w-3.5 h-3.5" />
                  NEXT COMPETITION
                </span>
              )}
              {(() => {
                const cfg = getPlatformConfig(spotlightContest.platform);
                return (
                  <span
                    className={`badge ${cfg.bg} border border-border-subtle text-text-main gap-1.5`}
                  >
                    {cfg.icon}
                    {cfg.name}
                  </span>
                );
              })()}
            </div>

            <h2 className="text-xl md:text-2xl font-bold text-text-main">
              {spotlightContest.title}
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted tabular-nums">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-brand-primary" />
                {new Date(spotlightContest.startTime).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand-primary" />
                {new Date(spotlightContest.startTime).toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZoneName: 'short',
                })}
              </span>
              <span className="flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-warning" />
                {formatDuration(spotlightContest.durationSeconds)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            {!countdown.isLive ? (
              <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                {[
                  { label: 'DAYS', val: countdown.days },
                  { label: 'HRS', val: countdown.hours },
                  { label: 'MIN', val: countdown.minutes },
                  { label: 'SEC', val: countdown.seconds },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="bg-bg-elevated border border-border-subtle px-3 py-2 rounded-lg min-w-[58px]"
                  >
                    <div className="text-xl font-mono font-bold text-text-main">
                      {String(item.val).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] font-semibold text-text-muted">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-4 py-3 rounded-lg bg-danger/10 border border-danger/25 text-danger text-xs font-semibold text-center">
                Competition in progress
              </div>
            )}

            <div className="flex sm:flex-col gap-2">
              <a
                href={spotlightContest.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary text-xs py-2 px-4 flex-1"
              >
                Enter Contest
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => downloadContestIcs(spotlightContest)}
                className="btn-secondary text-xs py-1.5 px-3 flex-1"
              >
                <Download className="w-3.5 h-3.5" />
                Export .ics
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Linked Contest Standings */}
      {contestRatings.length > 0 && (
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
              <Trophy className="w-4 h-4 text-brand-primary" />
              Linked Contest Ratings
            </h3>
            <Link
              to="/app/integrations"
              className="text-xs text-brand-primary hover:underline flex items-center gap-1"
            >
              Manage Integrations
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            {contestRatings.map((r) => {
              const cfg = getPlatformConfig(r.platform);
              return (
                <div
                  key={r.platform}
                  className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      {cfg.icon}
                      <span className="text-xs font-semibold text-text-main">
                        {cfg.name}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-text-muted truncate">
                      @{r.username}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold font-mono text-text-main">
                      {r.rating || '—'}
                    </p>
                    <p className="text-[10px] text-text-muted">
                      Peak {r.maxRating || r.rating || '—'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-bg-surface border border-border-subtle rounded-lg">
          {[
            { id: 'all', name: 'All Platforms' },
            { id: 'leetcode', name: 'LeetCode' },
            { id: 'codeforces', name: 'Codeforces' },
            { id: 'codechef', name: 'CodeChef' },
            { id: 'atcoder', name: 'AtCoder' },
          ].map((tab) => {
            const active = selectedPlatform === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedPlatform(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-primary text-white'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {tab.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search contest title..."
              className="input-field pl-9 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center p-1 bg-bg-surface border border-border-subtle rounded-lg">
            {[
              { id: 'all', name: 'All' },
              { id: 'LIVE', name: 'Live' },
              { id: 'UPCOMING', name: 'Upcoming' },
              { id: 'COMPLETED', name: 'Completed' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStatus(st.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  selectedStatus === st.id
                    ? 'bg-bg-elevated text-text-main font-semibold'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {st.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contest List */}
      {listContestsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="surface-card p-5 h-48 animate-pulse" />
          ))}
        </div>
      ) : listContestsQuery.isError ? (
        <div className="surface-card p-6 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">
                Failed to load contests
              </p>
              <p className="text-xs text-text-muted">
                {extractApiError(listContestsQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => listContestsQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      ) : filteredContests.length === 0 ? (
        <div className="surface-card p-12 text-center space-y-2">
          <Calendar className="w-8 h-8 text-text-muted mx-auto" />
          <h3 className="text-base font-semibold text-text-main">No contests found</h3>
          <p className="text-xs text-text-muted">
            Adjust your platform, status, or search filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredContests.map((contest) => {
            const cfg = getPlatformConfig(contest.platform);
            const startDate = new Date(contest.startTime);
            const isLive = contest.status === 'LIVE';
            const diffMs = startDate.getTime() - now;
            const isCompleted =
              contest.status === 'COMPLETED' || (!isLive && diffMs + contest.durationSeconds * 1000 <= 0);
            const startsInDays = Math.ceil(diffMs / 86_400_000);

            let statusLabel = 'Completed';
            if (isLive) statusLabel = 'LIVE';
            else if (!isCompleted) {
              if (diffMs <= 0) statusLabel = 'Starting';
              else if (startsInDays > 1) statusLabel = `In ${startsInDays} days`;
              else if (startsInDays === 1) statusLabel = 'Tomorrow';
              else statusLabel = 'Starts today';
            }

            return (
              <div
                key={contest.id}
                className="surface-card card-hover p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`badge ${cfg.bg} border border-border-subtle text-text-main gap-1.5`}
                    >
                      {cfg.icon}
                      {cfg.name}
                    </span>

                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger/15 text-danger border border-danger/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-danger" />
                        LIVE
                      </span>
                    ) : (
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          isCompleted ? 'text-text-muted' : 'text-brand-primary font-medium'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-text-main line-clamp-2">
                    {contest.title}
                  </h3>

                  <div className="space-y-1.5 text-xs text-text-muted tabular-nums">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {startDate.toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {startDate.toLocaleTimeString(undefined, {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZoneName: 'short',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Flame className="w-3.5 h-3.5 text-warning shrink-0" />
                      <span>Duration: {formatDuration(contest.durationSeconds)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-border-subtle flex items-center gap-2">
                  <a
                    href={contest.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary flex-1 py-1.5 text-xs"
                  >
                    <span>
                      {isLive ? 'Join Contest' : isCompleted ? 'View Archive' : 'Register'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => handleToggleReminder(contest)}
                      disabled={addReminder.isPending || removeReminder.isPending}
                      className={`btn-icon border border-border-subtle ${
                        contest.hasReminder
                          ? 'text-brand-primary bg-brand-primary/12 border-brand-primary/30'
                          : ''
                      }`}
                      title={
                        contest.hasReminder ? 'Remove 24h/1h reminder' : 'Enable 24h/1h reminder'
                      }
                      aria-label={
                        contest.hasReminder ? 'Remove reminder' : 'Enable reminder'
                      }
                    >
                      {contest.hasReminder ? (
                        <BellOff className="w-4 h-4" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  <a
                    href={formatGoogleCalendarUrl(contest)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-icon border border-border-subtle"
                    title="Add to Google Calendar"
                    aria-label="Add to Google Calendar"
                  >
                    <CalendarPlus className="w-4 h-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => downloadContestIcs(contest)}
                    className="btn-icon border border-border-subtle"
                    title="Download .ics calendar invite"
                    aria-label="Download .ics calendar invite"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
