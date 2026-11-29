import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  BookOpen,
  Target,
  Zap,
  Users,
  BarChart3,
  GripVertical,
  LayoutDashboard,
  Sparkles,
  Check,
  Terminal,
  Compass,
  Clock,
  ArrowRight,
  Code2,
} from 'lucide-react';
import { useUser } from '../hooks/useAuth';

type ShowcaseTab = 'workbench' | 'copilot' | 'telemetry';

export default function LandingPage() {
  const { data: user } = useUser();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('workbench');
  const prewarmedRef = useRef(false);

  const prewarmServer = () => {
    if (prewarmedRef.current) return;
    prewarmedRef.current = true;
    fetch('/api/v1/health/live', { method: 'GET', credentials: 'include' }).catch(() => {
      // Non-blocking warm-up ping
    });
  };

  return (
    <div className="relative">
      <Helmet>
        <title>AlgoForge — Precision DSA Preparation Studio</title>
      </Helmet>

      {/* Hero Section */}
      <section className="pt-14 pb-20 px-6 relative z-10 max-w-7xl mx-auto">
        <div className="max-w-3xl mx-auto text-center space-y-6 animate-fade-in">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/25 text-brand-primary text-xs font-mono font-semibold">
            <Terminal className="w-3.5 h-3.5" />
            <span>PRECISION EDITORIAL DSA STUDIO</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold text-text-main tracking-tight leading-[1.08]">
            Forge your path to{' '}
            <span className="text-brand-primary">algorithmic mastery</span>
          </h1>

          <p className="text-base sm:text-lg text-text-muted max-w-2xl mx-auto leading-relaxed">
            Organize hierarchical problem sheets, schedule SM-2 spaced repetition, inspect cross-platform ratings, and debug with a Socratic AI copilot.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {user ? (
              <Link
                to="/app/dashboard"
                onMouseEnter={prewarmServer}
                onFocus={prewarmServer}
                className="btn-primary text-sm px-6 py-3 w-full sm:w-auto"
              >
                <LayoutDashboard className="w-4 h-4" />
                Go to Dashboard
              </Link>
            ) : (
              <Link
                to="/register"
                onMouseEnter={prewarmServer}
                onFocus={prewarmServer}
                className="btn-primary text-sm px-6 py-3 w-full sm:w-auto"
              >
                Start Forging Free
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
            <Link
              to="/discover"
              onMouseEnter={prewarmServer}
              onFocus={prewarmServer}
              className="btn-secondary text-sm px-6 py-3 w-full sm:w-auto"
            >
              <Compass className="w-4 h-4" />
              Explore Sheets
            </Link>
          </div>
        </div>

        {/* Interactive 3-Tab Product Showcase */}
        <div className="mt-14 mx-auto w-full max-w-5xl surface-card overflow-hidden shadow-xl">
          <div className="bg-bg-elevated border-b border-border-subtle px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-danger/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-warning/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-success/80" />
              <span className="ml-2 text-xs font-mono text-text-muted">
                algoforge.studio
              </span>
            </div>

            <div
              className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-0.5 self-start sm:self-auto"
              role="tablist"
              aria-label="Product showcase"
            >
              {[
                { id: 'workbench' as const, label: 'Sheet Workbench' },
                { id: 'copilot' as const, label: 'Socratic Copilot' },
                { id: 'telemetry' as const, label: 'Cross-Platform Telemetry' },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? tab.id === 'copilot'
                          ? 'bg-brand-ai/15 text-brand-ai'
                          : 'bg-brand-primary/15 text-brand-primary'
                        : 'text-text-muted hover:text-text-main'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 sm:p-7 bg-bg-canvas min-h-[290px]">
            {activeTab === 'workbench' && (
              <div className="space-y-4 animate-fade-in text-left">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-brand-primary">
                      Hierarchical Sheet
                    </p>
                    <h3 className="text-base font-bold text-text-main">
                      Dynamic Programming & Graphs
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-text-muted">
                    <span>38 / 50 solved</span>
                    <span className="px-2 py-0.5 rounded bg-brand-primary/12 text-brand-primary font-semibold">
                      76%
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {[
                    {
                      title: 'Longest Increasing Subsequence',
                      diff: 'Medium',
                      diffClass: 'badge-medium',
                      pattern: 'Binary Search + DP',
                      complexity: 'O(n log n)',
                      solved: true,
                    },
                    {
                      title: 'Course Schedule II',
                      diff: 'Medium',
                      diffClass: 'badge-medium',
                      pattern: 'Topological Sort',
                      complexity: 'O(V + E)',
                      solved: true,
                    },
                    {
                      title: 'Word Ladder II',
                      diff: 'Hard',
                      diffClass: 'badge-hard',
                      pattern: 'BFS + Backtracking',
                      complexity: 'O(N · L²)',
                      solved: false,
                    },
                  ].map((row) => (
                    <div
                      key={row.title}
                      className="surface-card px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            row.solved
                              ? 'bg-success border-success text-white'
                              : 'border-border-strong bg-bg-surface'
                          }`}
                        >
                          {row.solved && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-sm font-medium truncate ${
                            row.solved ? 'line-through text-text-muted' : 'text-text-main'
                          }`}
                        >
                          {row.title}
                        </span>
                        <span className="hidden md:inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                          {row.pattern}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-elevated border border-border-subtle text-text-muted">
                          <Clock className="w-2.5 h-2.5" />
                          {row.complexity}
                        </span>
                        <span className={`badge ${row.diffClass}`}>{row.diff}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'copilot' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in text-left">
                <div className="surface-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono text-text-muted">
                    <span className="flex items-center gap-1.5 text-text-main font-semibold">
                      <Code2 className="w-3.5 h-3.5 text-brand-primary" />
                      Scratchpad (Python)
                    </span>
                    <span>14 lines</span>
                  </div>
                  <pre className="p-3 rounded-lg bg-bg-elevated border border-border-subtle text-xs font-mono text-text-main overflow-x-auto leading-relaxed">
{`def minWindow(s, t):
  need = Counter(t)
  l = 0
  for r, ch in enumerate(s):
    if need[ch] > 0: missing -= 1
    # TODO: when should l shrink?`}
                  </pre>
                </div>

                <div className="surface-card p-4 border-brand-ai/35 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-ai flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Level 2 · Invariant & Edge Cases
                    </span>
                    <span className="text-[11px] font-mono text-text-muted">Target: O(|s|+|t|)</span>
                  </div>
                  <p className="text-xs text-text-main leading-relaxed">
                    Your window expands until <code className="font-mono">missing == 0</code>, so the shrink loop can safely advance <code className="font-mono">l</code> while keeping validity intact.
                  </p>
                  <div className="p-2.5 rounded-lg bg-brand-ai/10 border border-brand-ai/25 text-xs font-medium text-brand-ai">
                    Thought prompt: What happens to duplicate characters in <code className="font-mono">need[s[l]]</code> when <code className="font-mono">l</code> moves past a character not in <code className="font-mono">t</code>?
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'telemetry' && (
              <div className="space-y-4 animate-fade-in text-left">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  {[
                    { label: 'Platform Solved', value: '642', sub: 'LC · CF · GFG' },
                    { label: 'Sheet Solved', value: '184', sub: '72% mastery' },
                    { label: 'Dual Streak', value: '19d / 11d', sub: 'Solve · Revision' },
                    { label: 'Readiness Score', value: '84 / 100', sub: 'Peak Form' },
                  ].map((stat) => (
                    <div key={stat.label} className="surface-card p-3.5">
                      <p className="text-xl font-bold text-text-main">{stat.value}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mt-0.5">
                        {stat.label}
                      </p>
                      <p className="text-[11px] font-mono text-brand-primary mt-1">{stat.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-text-main">
                      14-Day SM-2 Retention Forecast
                    </p>
                    <p className="text-xs text-text-muted">
                      Live SSE background sync keeps platform ratings & review queues up to date.
                    </p>
                  </div>
                  <div className="flex items-end gap-1.5 h-12">
                    {[4, 7, 3, 9, 5, 6, 2, 8, 4, 3, 5, 2, 4, 3].map((h, idx) => (
                      <div
                        key={idx}
                        className="w-2.5 rounded-t bg-brand-primary/80"
                        style={{ height: `${h * 4 + 8}px` }}
                        title={`Day +${idx}: ${h} due`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="py-16 bg-bg-surface border-y border-border-subtle">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-text-main mb-3">
              Built for deliberate interview prep
            </h2>
            <p className="text-sm text-text-muted">
              Every surface eliminates noise so you spend your energy solving, reflecting, and retaining patterns.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <FeatureCard
              icon={<GripVertical className="w-5 h-5 text-brand-primary" />}
              title="Virtualized Hierarchical Sheets"
              desc="Organize topics, subtopics, and questions with drag-and-drop ordering, pattern tags, and instant Ctrl+K jump."
            />
            <FeatureCard
              icon={<Zap className="w-5 h-5 text-warning" />}
              title="SM-2 Spaced Repetition"
              desc="Adaptive ease factors, lapse tracking, hint penalties, and 14-day workload forecasts keep solved patterns fresh."
            />
            <FeatureCard
              icon={<Sparkles className="w-5 h-5 text-brand-ai" />}
              title="Socratic AI Studio"
              desc="Two-pane practice workspace with scratchpad code wired directly to multi-turn hints and adaptive study roadmaps."
            />
            <FeatureCard
              icon={<BarChart3 className="w-5 h-5 text-success" />}
              title="Cross-Platform Telemetry"
              desc="Sync LeetCode, Codeforces, CodeChef, GFG, AtCoder, and GitHub via background jobs and live SSE updates."
            />
            <FeatureCard
              icon={<Target className="w-5 h-5 text-brand-primary" />}
              title="Weak-Spot Diagnostics"
              desc="Identify decaying algorithmic patterns, compute interview readiness, and launch targeted 3-problem drills."
            />
            <FeatureCard
              icon={<Users className="w-5 h-5 text-brand-ai" />}
              title="Study Groups & Mock Sprints"
              desc="Compete on weighted multi-platform leaderboards, weekly challenges, and real-time WebSocket study rooms."
            />
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 px-6 text-center max-w-3xl mx-auto space-y-5">
        <h2 className="text-3xl font-bold text-text-main">
          Ready to build lasting algorithmic recall?
        </h2>
        <p className="text-sm sm:text-base text-text-muted">
          Clone community sheets or start your own curriculum in seconds.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {user ? (
            <Link
              to="/app/dashboard"
              onMouseEnter={prewarmServer}
              onFocus={prewarmServer}
              className="btn-primary px-6 py-3"
            >
              Open Workspace
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <Link
              to="/register"
              onMouseEnter={prewarmServer}
              onFocus={prewarmServer}
              className="btn-primary px-6 py-3"
            >
              Create Free Account
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
          <Link to="/discover" className="btn-secondary px-6 py-3">
            <BookOpen className="w-4 h-4" />
            Browse Public Sheets
          </Link>
        </div>
      </section>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="surface-card card-hover p-5">
      <div className="w-10 h-10 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-center mb-3.5">
        {icon}
      </div>
      <h3 className="text-base font-bold text-text-main mb-1.5">{title}</h3>
      <p className="text-xs text-text-muted leading-relaxed">{desc}</p>
    </div>
  );
}
