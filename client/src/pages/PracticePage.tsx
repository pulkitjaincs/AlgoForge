import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import confetti from 'canvas-confetti';
import {
  ExternalLink,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Zap,
  BookOpen,
  Play,
  Pause,
  RotateCcw,
  Timer,
  Code2,
  AlertCircle,
  History,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { MistakeType, Question } from '@algoforge/shared';
import { questionsApi } from '../api/questions';
import { extractApiError } from '../api/client';
import { useDailyPlan } from '../hooks/usePractice';
import {
  useUpdateNotes,
  useAddAttempt,
  useQuestionAttempts,
} from '../hooks/useQuestions';
import { useUIStore } from '../store/useUIStore';
import { formatDuration, formatRelativeTime } from '../utils/date';
import { getPlatformConfig } from '../utils/platforms';
import { SocraticHintDrawer } from '../components/features/ai/SocraticHintDrawer';

const LANGUAGES = [
  { id: 'python', label: 'Python 3', starter: 'def solve():\n    pass\n' },
  { id: 'cpp', label: 'C++17', starter: '#include <bits/stdc++.h>\nusing namespace std;\n\n' },
  { id: 'java', label: 'Java 17', starter: 'class Solution {\n    \n}\n' },
  { id: 'typescript', label: 'TypeScript', starter: 'function solve(): void {\n  \n}\n' },
  { id: 'javascript', label: 'JavaScript', starter: 'function solve() {\n  \n}\n' },
  { id: 'go', label: 'Go', starter: 'package main\n\nfunc solve() {\n\n}\n' },
];

const MISTAKE_CHIPS: Array<{ value: MistakeType; label: string }> = [
  { value: 'CONCEPT_GAP', label: 'Concept Gap' },
  { value: 'EDGE_CASE', label: 'Edge Case' },
  { value: 'IMPLEMENTATION_BUG', label: 'Impl Bug' },
  { value: 'TLE', label: 'TLE' },
  { value: 'MLE', label: 'MLE' },
  { value: 'SYNTAX', label: 'Syntax' },
  { value: 'OTHER', label: 'Other' },
];

const COMPLEXITY_OPTIONS = [
  '',
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(2^n)',
  'O(V + E)',
];

function parseStructuredNotes(raw?: string | null): {
  approach: string;
  edgeCases: string;
  complexity: string;
} {
  if (!raw) return { approach: '', edgeCases: '', complexity: '' };
  const hasSections =
    raw.includes('## Approach') ||
    raw.includes('## Edge Cases') ||
    raw.includes('## Complexity');

  if (!hasSections) {
    return { approach: raw, edgeCases: '', complexity: '' };
  }

  const extract = (heading: string) => {
    const regex = new RegExp(`## ${heading}\\s*\\n([\\s\\S]*?)(?=\\n## |$)`, 'i');
    const match = regex.exec(raw);
    return match ? match[1].trim() : '';
  };

  return {
    approach: extract('Approach'),
    edgeCases: extract('Edge Cases'),
    complexity: extract('Complexity'),
  };
}

function previewSm2Interval(
  question: Partial<Question>,
  confidence: number,
  hintsUsed: number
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

export default function PracticePage() {
  const { questionId } = useParams<{ questionId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const patternFilter = searchParams.get('pattern') || undefined;

  const { zenMode, toggleZenMode } = useUIStore();

  const dailyPlanQuery = useDailyPlan(patternFilter);
  const dailyPlan = dailyPlanQuery.data;

  const queue: Question[] = useMemo(
    () => [
      ...(dailyPlan?.review || []),
      ...(dailyPlan?.weak || []),
      ...(dailyPlan?.random || []),
    ],
    [dailyPlan]
  );

  const activeId = questionId || queue[0]?.id;

  const questionQuery = useQuery({
    queryKey: ['question', activeId],
    queryFn: () => questionsApi.getById(activeId!),
    enabled: !!activeId,
  });

  const attemptsQuery = useQuestionAttempts(activeId);
  const updateNotes = useUpdateNotes();
  const addAttempt = useAddAttempt();

  const question = questionQuery.data;

  // Timer state (Stopwatch or 25m Pomodoro)
  const [timerMode, setTimerMode] = useState<'stopwatch' | 'pomodoro'>('stopwatch');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Structured notes state
  const [noteTab, setNoteTab] = useState<'approach' | 'edgeCases' | 'complexity'>('approach');
  const [noteSections, setNoteSections] = useState({
    approach: '',
    edgeCases: '',
    complexity: '',
  });
  const [notesDirty, setNotesDirty] = useState(false);

  // Scratchpad & attempt metadata state
  const [language, setLanguage] = useState('python');
  const [userCode, setUserCode] = useState('');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [mistakeType, setMistakeType] = useState<MistakeType | null>(null);
  const [timeComplexity, setTimeComplexity] = useState('');
  const [spaceComplexity, setSpaceComplexity] = useState('');

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const loadedQuestionId = question?.id;
  const loadedNotes = question?.notes;
  const loadedTimeComplexity = question?.timeComplexity;
  const loadedSpaceComplexity = question?.spaceComplexity;

  useEffect(() => {
    setElapsedSeconds(0);
    setIsTimerRunning(false);
    setHintsUsed(0);
    setMistakeType(null);
    setNotesDirty(false);
  }, [activeId]);

  useEffect(() => {
    if (loadedQuestionId) {
      setNoteSections(parseStructuredNotes(loadedNotes));
      setNotesDirty(false);
      setTimeComplexity(loadedTimeComplexity || '');
      setSpaceComplexity(loadedSpaceComplexity || '');
    } else {
      setNoteSections({ approach: '', edgeCases: '', complexity: '' });
      setNotesDirty(false);
    }
  }, [loadedQuestionId, loadedNotes, loadedTimeComplexity, loadedSpaceComplexity]);

  const handleSaveNotes = () => {
    if (!activeId || !notesDirty) return;
    updateNotes.mutate(
      {
        questionId: activeId,
        notes: {
          approach: noteSections.approach,
          edgeCases: noteSections.edgeCases,
          complexity: noteSections.complexity,
        },
      },
      {
        onSuccess: () => setNotesDirty(false),
      }
    );
  };

  const handleRateRecall = (confidence: number) => {
    if (!activeId || addAttempt.isPending) return;
    addAttempt.mutate(
      {
        questionId: activeId,
        payload: {
          confidence,
          durationSeconds: elapsedSeconds > 0 ? elapsedSeconds : undefined,
          hintsUsed,
          mistakeType: mistakeType || undefined,
          timeComplexity: timeComplexity.trim() || undefined,
          spaceComplexity: spaceComplexity.trim() || undefined,
          codeSnapshot: userCode.trim() ? userCode : undefined,
          language,
          isRevision: Boolean(question?.isSolved),
        },
      },
      {
        onSuccess: () => {
          confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
          const currentIndex = queue.findIndex((q) => q.id === activeId);
          if (currentIndex !== -1 && currentIndex + 1 < queue.length) {
            const suffix = patternFilter
              ? `?pattern=${encodeURIComponent(patternFilter)}`
              : '';
            navigate(`/app/practice/${queue[currentIndex + 1].id}${suffix}`);
          } else {
            navigate('/app/practice');
          }
        },
      }
    );
  };

  if (dailyPlanQuery.isLoading || (activeId && questionQuery.isLoading)) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3 text-text-muted">
        <Helmet>
          <title>Practice Studio — AlgoForge</title>
        </Helmet>
        <div className="w-8 h-8 border-2 border-brand-primary/25 border-t-brand-primary rounded-full animate-spin" />
        <p className="text-xs font-mono uppercase tracking-wider">Loading Practice Studio...</p>
      </div>
    );
  }

  if (dailyPlanQuery.isError || questionQuery.isError) {
    return (
      <div className="py-12 max-w-xl mx-auto">
        <Helmet>
          <title>Practice Studio — AlgoForge</title>
        </Helmet>
        <div className="surface-card p-6 border-danger/30 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-text-main">
                Failed to load practice problem
              </h2>
              <p className="text-xs text-text-muted mt-1">
                {extractApiError(dailyPlanQuery.error || questionQuery.error)}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                dailyPlanQuery.refetch();
                if (activeId) questionQuery.refetch();
              }}
              className="btn-secondary text-xs"
            >
              Retry
            </button>
            <Link to="/app/dashboard" className="btn-ghost text-xs">
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!activeId || !question) {
    return (
      <div className="py-16 flex flex-col items-center justify-center animate-fade-in text-center">
        <Helmet>
          <title>Practice Queue Clear — AlgoForge</title>
        </Helmet>
        <div className="surface-card max-w-md p-8 space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-success/15 border border-success/25 flex items-center justify-center">
            <Zap className="w-6 h-6 text-success" />
          </div>
          <h1 className="text-xl font-bold text-text-main">Practice Queue Clear</h1>
          <p className="text-xs text-text-muted leading-relaxed">
            {patternFilter
              ? `No unsolved or due problems found matching pattern "${patternFilter}".`
              : "You've completed all scheduled questions in today's practice queue."}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            {patternFilter && (
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="btn-secondary text-xs"
              >
                Clear Pattern Filter
              </button>
            )}
            <Link to="/app/sheet" className="btn-primary text-xs">
              Browse Sheet
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentIndex = queue.findIndex((q) => q.id === activeId);
  const prevQuestion = currentIndex > 0 ? queue[currentIndex - 1] : null;
  const nextQuestion =
    currentIndex !== -1 && currentIndex + 1 < queue.length ? queue[currentIndex + 1] : null;
  const platformCfg = getPlatformConfig(question.platform);
  const pomodoroRemaining = Math.max(0, 25 * 60 - elapsedSeconds);
  const timerDisplay =
    timerMode === 'pomodoro'
      ? formatDuration(pomodoroRemaining)
      : formatDuration(elapsedSeconds);
  const attempts = attemptsQuery.data || [];

  return (
    <div className="space-y-4 animate-fade-in">
      <Helmet>
        <title>Practice: {question.title} — AlgoForge</title>
      </Helmet>

      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <Link
            to="/app/dashboard"
            className="btn-ghost text-xs py-1 px-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Dashboard
          </Link>
          {patternFilter && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-brand-primary/12 border border-brand-primary/25 text-xs font-medium text-brand-primary">
              Drill: {patternFilter}
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="hover:underline ml-1 cursor-pointer"
              >
                ×
              </button>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {queue.length > 0 && currentIndex !== -1 && (
            <span className="text-xs font-mono text-text-muted tabular-nums">
              Queue <strong className="text-text-main">{currentIndex + 1}</strong>/{queue.length}
            </span>
          )}

          {prevQuestion && (
            <Link
              to={`/app/practice/${prevQuestion.id}${patternFilter ? `?pattern=${encodeURIComponent(patternFilter)}` : ''}`}
              className="btn-icon border border-border-subtle"
              title={`Previous: ${prevQuestion.title}`}
              aria-label="Previous problem"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          )}
          {nextQuestion && (
            <Link
              to={`/app/practice/${nextQuestion.id}${patternFilter ? `?pattern=${encodeURIComponent(patternFilter)}` : ''}`}
              className="btn-icon border border-border-subtle"
              title={`Next: ${nextQuestion.title}`}
              aria-label="Next problem"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}

          <button
            type="button"
            onClick={toggleZenMode}
            className="btn-secondary text-xs py-1 px-2.5"
            title="Toggle Zen Focus Mode (F)"
          >
            {zenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{zenMode ? 'Exit Zen' : 'Zen'}</span>
          </button>
        </div>
      </div>

      {/* 2-Pane IDE Studio: 45% Left / 55% Right on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[45fr_55fr] gap-5 items-start">
        {/* LEFT PANE: Problem Brief, Timer, Tabbed Markdown Notes, Attempt Timeline */}
        <div className="space-y-4">
          {/* Problem Brief */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`badge ${getDifficultyBadgeClass(question.difficulty)}`}>
                    {question.difficulty || 'Medium'}
                  </span>
                  <span className="badge bg-bg-elevated border border-border-subtle text-text-muted font-mono">
                    {platformCfg.name}
                  </span>
                  {question.isSolved && (
                    <span className="badge bg-success/15 text-success border border-success/30 gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Solved
                    </span>
                  )}
                </div>
                <h1 className="text-xl font-bold text-text-main leading-snug">
                  {question.title}
                </h1>
              </div>

              {question.problemUrl && question.problemUrl !== '#' && (
                <a
                  href={question.problemUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-xs py-1.5 px-3 shrink-0"
                >
                  Open on {platformCfg.shortName}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {((question.patternTags && question.patternTags.length > 0) ||
              (question.companyTags && question.companyTags.length > 0)) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {question.patternTags?.map((tag) => (
                  <span
                    key={tag}
                    className="text-[11px] px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary border border-brand-primary/20 font-medium"
                  >
                    {tag}
                  </span>
                ))}
                {question.companyTags?.map((tag) => (
                  <span
                    key={tag}
                    className="text-[11px] px-2 py-0.5 rounded bg-bg-elevated text-text-muted border border-border-subtle"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Stopwatch / Pomodoro Bar */}
            <div className="p-3 rounded-lg bg-bg-elevated border border-border-subtle flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Timer className="w-4 h-4 text-brand-primary shrink-0" />
                <span className="text-lg font-mono font-bold text-text-main tabular-nums">
                  {timerDisplay}
                </span>
                <div className="inline-flex rounded-md border border-border-subtle bg-bg-surface p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTimerMode('stopwatch')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      timerMode === 'stopwatch'
                        ? 'bg-brand-primary text-white font-semibold'
                        : 'text-text-muted'
                    }`}
                  >
                    Stopwatch
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerMode('pomodoro')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      timerMode === 'pomodoro'
                        ? 'bg-brand-primary text-white font-semibold'
                        : 'text-text-muted'
                    }`}
                  >
                    25m
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsTimerRunning((prev) => !prev)}
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Start
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsTimerRunning(false);
                    setElapsedSeconds(0);
                  }}
                  className="btn-icon"
                  title="Reset timer"
                  aria-label="Reset timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Tabbed Markdown Notes */}
          <div className="surface-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-brand-primary" />
                <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Structured Notes
                </span>
              </div>
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={updateNotes.isPending || !notesDirty}
                className="btn-secondary text-xs py-1 px-2.5"
              >
                {updateNotes.isPending
                  ? 'Saving...'
                  : notesDirty
                    ? 'Save Notes'
                    : 'Saved'}
              </button>
            </div>

            <div className="flex gap-1 border-b border-border-subtle">
              {[
                { id: 'approach' as const, label: 'Approach' },
                { id: 'edgeCases' as const, label: 'Edge Cases' },
                { id: 'complexity' as const, label: 'Complexity' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setNoteTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    noteTab === tab.id
                      ? 'border-brand-primary text-brand-primary'
                      : 'border-transparent text-text-muted hover:text-text-main'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={noteSections[noteTab]}
              onChange={(e) => {
                setNoteSections((prev) => ({ ...prev, [noteTab]: e.target.value }));
                setNotesDirty(true);
              }}
              onBlur={handleSaveNotes}
              placeholder={
                noteTab === 'approach'
                  ? 'Key invariant, data structure choice, and intuition...'
                  : noteTab === 'edgeCases'
                    ? 'Empty inputs, duplicates, negative numbers, overflow...'
                    : 'Time & Space complexity justification...'
              }
              className="input-field font-mono text-xs leading-relaxed resize-y"
            />
          </div>

          {/* Attempt History Timeline */}
          <div className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-brand-primary" />
                Attempt History ({attempts.length})
              </h2>
            </div>

            {attempts.length === 0 ? (
              <p className="text-xs text-text-muted py-3 text-center border border-dashed border-border-subtle rounded-lg">
                No logged attempts yet. Rate your recall on the right after solving.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {attempts.map((a) => (
                  <div
                    key={a.id}
                    className="p-2.5 rounded-lg bg-bg-elevated border border-border-subtle text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-text-main tabular-nums">
                        Recall {a.confidence ?? '—'}/5
                        {a.durationSeconds ? ` · ${formatDuration(a.durationSeconds)}` : ''}
                      </span>
                      <span className="text-[11px] text-text-muted">
                        {formatRelativeTime(a.solvedAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] text-text-muted font-mono">
                      {a.mistakeType && (
                        <span className="px-1.5 py-0.5 rounded bg-warning/12 text-warning">
                          {a.mistakeType}
                        </span>
                      )}
                      {a.timeComplexity && <span>T: {a.timeComplexity}</span>}
                      {a.spaceComplexity && <span>S: {a.spaceComplexity}</span>}
                      {(a.hintsUsed ?? 0) > 0 && <span>{a.hintsUsed} hints</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: Code Scratchpad, Socratic AI Copilot, Sticky 1-5 SM-2 Rating Bar */}
        <div className="space-y-4">
          {/* Code Scratchpad */}
          <div className="surface-card overflow-hidden">
            <div className="px-4 py-2.5 bg-bg-elevated border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-main">
                <Code2 className="w-4 h-4 text-brand-primary" />
                <span>Code Scratchpad</span>
                <span className="text-[11px] font-mono text-text-muted tabular-nums">
                  {userCode ? `${userCode.split('\n').length} lines` : 'Empty'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Programming language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="input-field py-1 px-2 text-xs w-auto font-mono"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.label}
                    </option>
                  ))}
                </select>
                {!userCode && (
                  <button
                    type="button"
                    onClick={() => {
                      const starter =
                        LANGUAGES.find((l) => l.id === language)?.starter || '';
                      setUserCode(starter);
                    }}
                    className="btn-ghost text-xs py-1 px-2"
                  >
                    Insert Template
                  </button>
                )}
              </div>
            </div>

            <textarea
              aria-label="Code scratchpad"
              rows={12}
              value={userCode}
              onChange={(e) => setUserCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const target = e.currentTarget;
                  const start = target.selectionStart;
                  const end = target.selectionEnd;
                  const next = userCode.slice(0, start) + '  ' + userCode.slice(end);
                  setUserCode(next);
                  requestAnimationFrame(() => {
                    target.selectionStart = target.selectionEnd = start + 2;
                  });
                }
              }}
              placeholder="Write your solution or draft pseudocode here. Your code is sent directly to the Socratic AI Copilot for targeted hints..."
              className="w-full p-4 bg-bg-canvas text-text-main font-mono text-xs leading-relaxed focus:outline-none resize-y min-h-[240px]"
            />
          </div>

          {/* Socratic AI Copilot bound to live scratchpad */}
          <SocraticHintDrawer
            key={question.id}
            questionId={question.id}
            questionTitle={question.title}
            userCode={userCode}
            language={language}
            onHintUsed={() => setHintsUsed((c) => c + 1)}
          />

          {/* Sticky SM-2 Recall Rating Bar */}
          <div className="surface-card p-5 space-y-4 sticky bottom-3 z-10 border-brand-primary/25 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-text-main">
                  Log Attempt & SM-2 Recall
                </h2>
                <p className="text-[11px] text-text-muted">
                  Hints used: <span className="font-mono tabular-nums">{hintsUsed}</span>
                  {elapsedSeconds > 0 && (
                    <> · Elapsed <span className="font-mono tabular-nums">{formatDuration(elapsedSeconds)}</span></>
                  )}
                </p>
              </div>

              {/* Big-O Complexity Selectors */}
              <div className="flex items-center gap-2">
                <select
                  aria-label="Time complexity"
                  value={timeComplexity}
                  onChange={(e) => setTimeComplexity(e.target.value)}
                  className="input-field py-1 px-2 text-xs font-mono w-auto"
                >
                  <option value="">Time: —</option>
                  {COMPLEXITY_OPTIONS.filter(Boolean).map((c) => (
                    <option key={c} value={c}>
                      T: {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Space complexity"
                  value={spaceComplexity}
                  onChange={(e) => setSpaceComplexity(e.target.value)}
                  className="input-field py-1 px-2 text-xs font-mono w-auto"
                >
                  <option value="">Space: —</option>
                  {COMPLEXITY_OPTIONS.filter(Boolean).map((c) => (
                    <option key={c} value={c}>
                      S: {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mistake Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mr-1">
                Root Cause:
              </span>
              {MISTAKE_CHIPS.map((chip) => {
                const active = mistakeType === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() =>
                      setMistakeType(active ? null : chip.value)
                    }
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-warning/15 border-warning/40 text-warning'
                        : 'bg-bg-elevated border-border-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* 1-5 Recall Buttons with Live SM-2 Interval Previews */}
            <div className="grid grid-cols-5 gap-2">
              {[
                { score: 1, label: 'Again' },
                { score: 2, label: 'Hard' },
                { score: 3, label: 'Good' },
                { score: 4, label: 'Easy' },
                { score: 5, label: 'Trivial' },
              ].map(({ score, label }) => {
                const intervalLabel = previewSm2Interval(question, score, hintsUsed);
                return (
                  <button
                    key={score}
                    type="button"
                    onClick={() => handleRateRecall(score)}
                    disabled={addAttempt.isPending}
                    className="p-2.5 rounded-lg border border-border-subtle bg-bg-elevated hover:border-brand-primary hover:bg-brand-primary/10 transition-colors flex flex-col items-center justify-center group cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-base font-bold font-mono text-text-main group-hover:text-brand-primary tabular-nums">
                      {score}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      {label}
                    </span>
                    <span className="text-[10px] font-mono text-brand-primary mt-0.5 tabular-nums">
                      {intervalLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
