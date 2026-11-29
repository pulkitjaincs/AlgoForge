import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Sparkles,
  RotateCcw,
  Plus,
  BookOpen,
  CheckCircle2,
  Target,
  Zap,
  RefreshCcw,
  Search,
  UploadCloud,
  Download,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Map as MapIcon,
} from 'lucide-react';
import { Topic, SubTopic, Question } from '@algoforge/shared';
import { useAppShell } from '../hooks/useAppShell';
import { useUIStore } from '../store/useUIStore';
import { extractApiError } from '../api/client';
import {
  useTopics,
  useCreateTopic,
  useUpdateTopic,
  useDeleteTopic,
  useReorderTopics,
  useTopicStats,
} from '../hooks/useTopics';
import {
  useCreateSubTopic,
  useUpdateSubTopic,
  useDeleteSubTopic,
  useReorderSubTopics,
} from '../hooks/useSubTopics';
import {
  useCreateQuestion,
  useUpdateQuestion,
  useReorderQuestions,
  useResetProgress,
} from '../hooks/useQuestions';
import { useRequestExport } from '../hooks/useExport';
import { useActiveStudyPath, useRebalanceStudyPath } from '../hooks/useAI';
import { Modal } from '../components/shared/Modal';
import { AddQuestionModal } from '../components/shared/AddQuestionModal';
import { SheetAgentDrawer } from '../components/features/sheet/SheetAgentDrawer';
import { CSVImportModal } from '../components/features/sheet/CSVImportModal';
import { FilterBar } from '../components/features/sheet/FilterBar';
import { QuestionItem } from '../components/features/sheet/QuestionItem';

type FlatRow =
  | { type: 'topic'; key: string; topic: Topic; topicIndex: number }
  | {
      type: 'subtopic';
      key: string;
      topic: Topic;
      subTopic: SubTopic;
      subIndex: number;
    }
  | {
      type: 'question';
      key: string;
      topicId: string;
      subTopicId: string | null;
      question: Question;
      siblings: Question[];
      qIndex: number;
    }
  | { type: 'empty-topic'; key: string; topic: Topic }
  | { type: 'empty-subtopic'; key: string; topicId: string; subTopic: SubTopic };

export default function SheetPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { mainScrollRef } = useAppShell();
  const { setCommandPaletteOpen, navigationTarget, setNavigationTarget, density } = useUIStore();

  const filterParams = useMemo(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    return next.toString();
  }, [searchParams]);

  const focusId = searchParams.get('focus') || navigationTarget;

  const {
    data: topics = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useTopics(filterParams);
  const { data: statsData } = useTopicStats();
  const { data: activeStudyPath } = useActiveStudyPath();
  const rebalanceStudyPath = useRebalanceStudyPath();

  const createTopic = useCreateTopic();
  const updateTopic = useUpdateTopic();
  const deleteTopic = useDeleteTopic();
  const reorderTopics = useReorderTopics();

  const createSubTopic = useCreateSubTopic();
  const updateSubTopic = useUpdateSubTopic();
  const deleteSubTopic = useDeleteSubTopic();
  const reorderSubTopics = useReorderSubTopics();

  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();
  const reorderQuestions = useReorderQuestions();
  const resetProgress = useResetProgress();
  const requestExport = useRequestExport();

  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [expandedSubTopics, setExpandedSubTopics] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showStudyPathPanel, setShowStudyPathPanel] = useState(false);

  const [isAddTopicOpen, setIsAddTopicOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDescription, setNewTopicDescription] = useState('');

  const [editTopicModal, setEditTopicModal] = useState<{
    id: string;
    title: string;
    description: string;
  } | null>(null);
  const [deleteTopicTarget, setDeleteTopicTarget] = useState<Topic | null>(null);

  const [editSubTopicModal, setEditSubTopicModal] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleteSubTopicTarget, setDeleteSubTopicTarget] = useState<{
    topicId: string;
    subTopic: SubTopic;
  } | null>(null);

  const [questionModal, setQuestionModal] = useState<{
    isOpen: boolean;
    topicId: string;
    subTopicId: string | null;
    mode: 'add' | 'edit';
    initialData: Question | null;
  }>({ isOpen: false, topicId: '', subTopicId: null, mode: 'add', initialData: null });

  const hasActiveFilters = Boolean(filterParams);

  // Auto-expand first topic or matching filtered/focused branches
  useEffect(() => {
    if (topics.length === 0) return;

    setExpandedTopics((prev) => {
      const next = { ...prev };
      let changed = false;

      if (hasActiveFilters) {
        topics.forEach((t) => {
          if (next[t.id] !== true) {
            next[t.id] = true;
            changed = true;
          }
        });
      } else if (Object.keys(next).length === 0) {
        topics.slice(0, 2).forEach((t) => {
          next[t.id] = true;
          changed = true;
        });
      }

      if (focusId) {
        topics.forEach((t) => {
          const inDirect = (t.questions || []).some((q) => q.id === focusId);
          const matchingSub = (t.subTopics || []).find(
            (st) => st.id === focusId || (st.questions || []).some((q) => q.id === focusId)
          );
          if (t.id === focusId || inDirect || matchingSub) {
            if (!next[t.id]) {
              next[t.id] = true;
              changed = true;
            }
            if (matchingSub) {
              setExpandedSubTopics((subPrev) =>
                subPrev[matchingSub.id] ? subPrev : { ...subPrev, [matchingSub.id]: true }
              );
            }
          }
        });
      }

      return changed ? next : prev;
    });

    if (hasActiveFilters) {
      setExpandedSubTopics((prev) => {
        const next = { ...prev };
        let changed = false;
        topics.forEach((t) => {
          (t.subTopics || []).forEach((st) => {
            if (!next[st.id]) {
              next[st.id] = true;
              changed = true;
            }
          });
        });
        return changed ? next : prev;
      });
    }
  }, [topics, hasActiveFilters, focusId]);

  const flatRows = useMemo<FlatRow[]>(() => {
    const rows: FlatRow[] = [];
    topics.forEach((topic, topicIndex) => {
      rows.push({
        type: 'topic',
        key: `topic:${topic.id}`,
        topic,
        topicIndex,
      });

      if (!expandedTopics[topic.id]) return;

      const subTopics = topic.subTopics || [];
      const directQuestions = topic.questions || [];

      subTopics.forEach((subTopic, subIndex) => {
        rows.push({
          type: 'subtopic',
          key: `sub:${subTopic.id}`,
          topic,
          subTopic,
          subIndex,
        });

        if (expandedSubTopics[subTopic.id]) {
          const stQuestions = subTopic.questions || [];
          if (stQuestions.length === 0) {
            rows.push({
              type: 'empty-subtopic',
              key: `empty-sub:${subTopic.id}`,
              topicId: topic.id,
              subTopic,
            });
          } else {
            stQuestions.forEach((question, qIndex) => {
              rows.push({
                type: 'question',
                key: `q:${question.id}`,
                topicId: topic.id,
                subTopicId: subTopic.id,
                question,
                siblings: stQuestions,
                qIndex,
              });
            });
          }
        }
      });

      directQuestions.forEach((question, qIndex) => {
        rows.push({
          type: 'question',
          key: `q:${question.id}`,
          topicId: topic.id,
          subTopicId: null,
          question,
          siblings: directQuestions,
          qIndex,
        });
      });

      if (subTopics.length === 0 && directQuestions.length === 0) {
        rows.push({
          type: 'empty-topic',
          key: `empty-topic:${topic.id}`,
          topic,
        });
      }
    });
    return rows;
  }, [topics, expandedTopics, expandedSubTopics]);

  const virtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => mainScrollRef.current,
    getItemKey: (index) => flatRows[index]?.key ?? index,
    estimateSize: (index) => {
      const row = flatRows[index];
      if (!row) return 60;
      if (row.type === 'topic') return 88;
      if (row.type === 'subtopic') return 60;
      if (row.type === 'question') return density === 'compact' ? 54 : 66;
      return 52;
    },
    overscan: 8,
  });

  // Scroll to ?focus=<id> or CommandPalette target inside virtualized list
  useEffect(() => {
    if (!focusId || flatRows.length === 0) return;

    const targetIndex = flatRows.findIndex((row) => {
      if (row.type === 'topic') return row.topic.id === focusId;
      if (row.type === 'subtopic') return row.subTopic.id === focusId;
      if (row.type === 'question') return row.question.id === focusId;
      return false;
    });

    if (targetIndex !== -1) {
      virtualizer.scrollToIndex(targetIndex, { align: 'center' });
      setHighlightedId(focusId);
      if (navigationTarget === focusId) {
        setNavigationTarget(null);
      }
      if (searchParams.has('focus')) {
        const next = new URLSearchParams(searchParams);
        next.delete('focus');
        setSearchParams(next, { replace: true });
      }
      const timer = setTimeout(() => setHighlightedId(null), 2200);
      return () => clearTimeout(timer);
    }
  }, [
    focusId,
    flatRows,
    virtualizer,
    navigationTarget,
    setNavigationTarget,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const handleAddTopicModal = () => setIsAddTopicOpen(true);
    const handleAddQuestionModal = () => {
      if (topics.length > 0) {
        setQuestionModal({
          isOpen: true,
          topicId: topics[0].id,
          subTopicId: null,
          mode: 'add',
          initialData: null,
        });
      } else {
        setIsAddTopicOpen(true);
      }
    };
    const handleOpenAgent = () => setIsAgentOpen(true);

    window.addEventListener('open-add-topic-modal', handleAddTopicModal);
    window.addEventListener('open-add-question-modal', handleAddQuestionModal);
    window.addEventListener('open-sheet-agent-drawer', handleOpenAgent);
    return () => {
      window.removeEventListener('open-add-topic-modal', handleAddTopicModal);
      window.removeEventListener('open-add-question-modal', handleAddQuestionModal);
      window.removeEventListener('open-sheet-agent-drawer', handleOpenAgent);
    };
  }, [topics]);

  const stats = statsData || { total: 0, solved: 0, progress: 0 };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) return;
    createTopic.mutate(
      { title: newTopicTitle.trim(), description: newTopicDescription.trim() || undefined },
      {
        onSuccess: (created) => {
          setNewTopicTitle('');
          setNewTopicDescription('');
          setIsAddTopicOpen(false);
          if (created?.id) {
            setExpandedTopics((prev) => ({ ...prev, [created.id]: true }));
          }
        },
      }
    );
  };

  const moveTopic = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= topics.length) return;
    const next = [...topics];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    reorderTopics.mutate({ orderedIds: next.map((t) => t.id) });
  };

  const moveSubTopic = (topic: Topic, index: number, delta: -1 | 1) => {
    const list = topic.subTopics || [];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    reorderSubTopics.mutate({
      topicId: topic.id,
      data: { orderedIds: next.map((s) => s.id) },
    });
  };

  const moveQuestion = (
    topicId: string,
    subTopicId: string | null,
    siblings: Question[],
    index: number,
    delta: -1 | 1
  ) => {
    const target = index + delta;
    if (target < 0 || target >= siblings.length) return;
    const next = [...siblings];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    reorderQuestions.mutate({
      topicId,
      subTopicId,
      data: { orderedIds: next.map((q) => q.id) },
    });
  };

  const handleQuestionSubmit = (data: Partial<Question>) => {
    if (questionModal.mode === 'add') {
      createQuestion.mutate({
        topicId: questionModal.topicId,
        subTopicId: questionModal.subTopicId,
        data,
      });
    } else if (questionModal.initialData) {
      updateQuestion.mutate({
        questionId: questionModal.initialData.id,
        data,
      });
    }
    setQuestionModal((prev) => ({ ...prev, isOpen: false }));
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <Helmet>
        <title>DSA Sheet — AlgoForge</title>
      </Helmet>

      {/* Header & Action Toolbar */}
      <header className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-brand-primary/12 border border-brand-primary/25 text-brand-primary">
                <BookOpen className="w-4 h-4" />
              </div>
              <h1 className="text-2xl font-bold text-text-main tracking-tight">
                Sheet Workbench
              </h1>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Hierarchical DSA curriculum with SM-2 intervals, pattern tags, and inline notes
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="btn-secondary text-xs py-1.5 px-3"
              title="Search Sheet (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Jump</span>
            </button>

            <button
              type="button"
              onClick={() => refetch()}
              className="btn-secondary text-xs py-1.5 px-2.5"
              title="Refresh sheet"
              aria-label="Refresh sheet"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowStudyPathPanel((prev) => !prev)}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <MapIcon className="w-3.5 h-3.5 text-brand-ai" />
              <span>Roadmap</span>
            </button>

            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={() =>
                requestExport.mutate({
                  format: 'json',
                  includeAttempts: true,
                  includeNotes: true,
                })
              }
              disabled={requestExport.isPending}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => setIsResetModalOpen(true)}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAgentOpen(true)}
              className="btn-ai text-xs py-1.5 px-3"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Copilot</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddTopicOpen(true)}
              className="btn-primary text-xs py-1.5 px-3"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Topic</span>
            </button>
          </div>
        </div>

        {/* Stats Progress Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
          <div className="surface-card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-primary/12 text-brand-primary">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xl font-bold text-text-main">{topics.length}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Topics
              </p>
            </div>
          </div>
          <div className="surface-card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-bg-elevated text-text-main">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xl font-bold text-text-main">{stats.total}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Total Questions
              </p>
            </div>
          </div>
          <div className="surface-card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-success/12 text-success">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xl font-bold text-text-main">{stats.solved}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Solved
              </p>
            </div>
          </div>
          <div className="surface-card p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-warning/12 text-warning">
              <Zap className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xl font-bold text-text-main">{stats.progress}%</p>
              <div className="progress-bar mt-1">
                <div className="progress-bar-fill" style={{ width: `${stats.progress}%` }} />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Collapsible StudyPath Panel */}
      {showStudyPathPanel && (
        <div className="surface-card p-4 border-brand-ai/30 space-y-3 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapIcon className="w-4 h-4 text-brand-ai" />
              <h2 className="text-sm font-semibold text-text-main">
                {activeStudyPath ? activeStudyPath.title : 'Active Study Roadmap'}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {activeStudyPath && (
                <button
                  type="button"
                  onClick={() => rebalanceStudyPath.mutate(activeStudyPath.id)}
                  disabled={rebalanceStudyPath.isPending}
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  Rebalance
                </button>
              )}
              <Link to="/app/dashboard" className="text-xs font-medium text-brand-primary hover:underline">
                Manage on Dashboard
              </Link>
            </div>
          </div>
          {activeStudyPath ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(activeStudyPath.milestones || []).map((m, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-bg-elevated border border-border-subtle">
                  <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
                    <span>Week {m.week}</span>
                    <span className="tabular-nums">{m.targetSolved} target</span>
                  </div>
                  <p className="text-xs font-semibold text-text-main mt-0.5">{m.title}</p>
                  <p className="text-[11px] text-text-muted truncate mt-0.5">
                    {(m.focusTopics || []).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted">
              No active study roadmap yet. Generate one from your Dashboard to align sheet milestones with your target interview date.
            </p>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <FilterBar />

      {/* Virtualized Flattened Sheet Tree */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card p-4 h-16 animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="surface-card p-6 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">Failed to load DSA sheet</p>
              <p className="text-xs text-text-muted">
                {extractApiError(error, 'Could not fetch topics from server.')}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => refetch()} className="btn-secondary text-xs">
            Retry
          </button>
        </div>
      ) : topics.length === 0 ? (
        <div className="surface-card text-center py-14 px-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6 text-brand-primary" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-text-main">
              {hasActiveFilters ? 'No matching problems' : 'No Topics Yet'}
            </h3>
            <p className="text-xs text-text-muted mt-1 max-w-md mx-auto">
              {hasActiveFilters
                ? 'Try clearing or adjusting your active difficulty, platform, or pattern filters.'
                : 'Create your first topic, clone a community sheet from Discover, or import via CSV.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={() => setIsAddTopicOpen(true)} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" />
              Create Topic
            </button>
            <button type="button" onClick={() => setIsAgentOpen(true)} className="btn-ai text-xs">
              <Sparkles className="w-3.5 h-3.5" />
              Generate with AI Copilot
            </button>
            <Link to="/app/discover" className="btn-secondary text-xs">
              Browse Discover
            </Link>
          </div>
        </div>
      ) : (
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const row = flatRows[virtualRow.index];
            if (!row) return null;

            return (
              <div
                key={row.key}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {row.type === 'topic' && (
                  <TopicRow
                    topic={row.topic}
                    isOpen={Boolean(expandedTopics[row.topic.id])}
                    isHighlighted={highlightedId === row.topic.id}
                    canMoveUp={row.topicIndex > 0}
                    canMoveDown={row.topicIndex < topics.length - 1}
                    onToggle={() =>
                      setExpandedTopics((prev) => ({
                        ...prev,
                        [row.topic.id]: !prev[row.topic.id],
                      }))
                    }
                    onMoveUp={() => moveTopic(row.topicIndex, -1)}
                    onMoveDown={() => moveTopic(row.topicIndex, 1)}
                    onAddSubTopic={() => {
                      setExpandedTopics((prev) => ({ ...prev, [row.topic.id]: true }));
                      createSubTopic.mutate({
                        topicId: row.topic.id,
                        data: { title: 'New Sub-Topic' },
                      });
                    }}
                    onAddQuestion={() => {
                      setExpandedTopics((prev) => ({ ...prev, [row.topic.id]: true }));
                      setQuestionModal({
                        isOpen: true,
                        topicId: row.topic.id,
                        subTopicId: null,
                        mode: 'add',
                        initialData: null,
                      });
                    }}
                    onEdit={() =>
                      setEditTopicModal({
                        id: row.topic.id,
                        title: row.topic.title,
                        description: row.topic.description || '',
                      })
                    }
                    onDelete={() => setDeleteTopicTarget(row.topic)}
                  />
                )}

                {row.type === 'subtopic' && (
                  <SubTopicRow
                    subTopic={row.subTopic}
                    isOpen={Boolean(expandedSubTopics[row.subTopic.id])}
                    isHighlighted={highlightedId === row.subTopic.id}
                    canMoveUp={row.subIndex > 0}
                    canMoveDown={row.subIndex < (row.topic.subTopics?.length || 0) - 1}
                    onToggle={() =>
                      setExpandedSubTopics((prev) => ({
                        ...prev,
                        [row.subTopic.id]: !prev[row.subTopic.id],
                      }))
                    }
                    onMoveUp={() => moveSubTopic(row.topic, row.subIndex, -1)}
                    onMoveDown={() => moveSubTopic(row.topic, row.subIndex, 1)}
                    onAddQuestion={() => {
                      setExpandedSubTopics((prev) => ({ ...prev, [row.subTopic.id]: true }));
                      setQuestionModal({
                        isOpen: true,
                        topicId: row.topic.id,
                        subTopicId: row.subTopic.id,
                        mode: 'add',
                        initialData: null,
                      });
                    }}
                    onEdit={() =>
                      setEditSubTopicModal({
                        id: row.subTopic.id,
                        title: row.subTopic.title,
                      })
                    }
                    onDelete={() =>
                      setDeleteSubTopicTarget({
                        topicId: row.topic.id,
                        subTopic: row.subTopic,
                      })
                    }
                  />
                )}

                {row.type === 'question' && (
                  <div
                    className={`pb-1.5 ${row.subTopicId ? 'pl-8 md:pl-10' : 'pl-3 md:pl-5'} ${
                      highlightedId === row.question.id ? 'animate-glow rounded-lg' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5 group/qrow">
                      <div className="flex flex-col shrink-0 opacity-100 md:opacity-0 md:group-hover/qrow:opacity-100 md:group-focus-within/qrow:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() =>
                            moveQuestion(
                              row.topicId,
                              row.subTopicId,
                              row.siblings,
                              row.qIndex,
                              -1
                            )
                          }
                          disabled={row.qIndex === 0}
                          aria-label={`Move ${row.question.title} up`}
                          className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            moveQuestion(
                              row.topicId,
                              row.subTopicId,
                              row.siblings,
                              row.qIndex,
                              1
                            )
                          }
                          disabled={row.qIndex >= row.siblings.length - 1}
                          aria-label={`Move ${row.question.title} down`}
                          className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <QuestionItem
                          question={row.question}
                          topicId={row.topicId}
                          subTopicId={row.subTopicId}
                          onEdit={() =>
                            setQuestionModal({
                              isOpen: true,
                              topicId: row.topicId,
                              subTopicId: row.subTopicId,
                              mode: 'edit',
                              initialData: row.question,
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}

                {row.type === 'empty-topic' && (
                  <div className="pl-5 pb-3">
                    <p className="text-xs text-text-muted py-3 px-4 rounded-lg border border-dashed border-border-subtle text-center">
                      No problems in {row.topic.title} yet. Use + to add a question or sub-topic.
                    </p>
                  </div>
                )}

                {row.type === 'empty-subtopic' && (
                  <div className="pl-10 pb-2">
                    <p className="text-xs text-text-muted py-2.5 px-3 rounded-lg border border-dashed border-border-subtle text-center">
                      No questions in {row.subTopic.title} yet.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Topic Modal */}
      <Modal
        isOpen={isAddTopicOpen}
        onClose={() => setIsAddTopicOpen(false)}
        title="Add New Topic"
      >
        <form onSubmit={handleAddTopic} className="space-y-4">
          <div>
            <label htmlFor="new-topic-title" className="input-label">
              Topic Title *
            </label>
            <input
              id="new-topic-title"
              autoFocus
              type="text"
              placeholder="e.g. Dynamic Programming"
              className="input-field"
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="new-topic-desc" className="input-label">
              Description
            </label>
            <textarea
              id="new-topic-desc"
              placeholder="Briefly describe what this topic covers..."
              className="input-field min-h-[90px] resize-none"
              value={newTopicDescription}
              onChange={(e) => setNewTopicDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddTopicOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={createTopic.isPending} className="btn-primary">
              {createTopic.isPending ? 'Creating...' : 'Create Topic'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Topic Modal */}
      <Modal
        isOpen={Boolean(editTopicModal)}
        onClose={() => setEditTopicModal(null)}
        title="Edit Topic"
      >
        {editTopicModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateTopic.mutate(
                {
                  id: editTopicModal.id,
                  data: {
                    title: editTopicModal.title.trim(),
                    description: editTopicModal.description.trim(),
                  },
                },
                { onSuccess: () => setEditTopicModal(null) }
              );
            }}
            className="space-y-4"
          >
            <div>
              <label className="input-label">Title</label>
              <input
                type="text"
                required
                className="input-field"
                value={editTopicModal.title}
                onChange={(e) =>
                  setEditTopicModal({ ...editTopicModal, title: e.target.value })
                }
              />
            </div>
            <div>
              <label className="input-label">Description</label>
              <textarea
                className="input-field min-h-[90px] resize-none"
                value={editTopicModal.description}
                onChange={(e) =>
                  setEditTopicModal({ ...editTopicModal, description: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTopicModal(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={updateTopic.isPending} className="btn-primary">
                Save Topic
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Topic Confirm Modal */}
      <Modal
        isOpen={Boolean(deleteTopicTarget)}
        onClose={() => setDeleteTopicTarget(null)}
        title="Move Topic to Trash"
      >
        {deleteTopicTarget && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Move <strong className="text-text-main">{deleteTopicTarget.title}</strong> and its nested questions to Trash? You can restore them anytime from Trash.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTopicTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTopic.mutate(deleteTopicTarget.id, {
                    onSuccess: () => setDeleteTopicTarget(null),
                  });
                }}
                disabled={deleteTopic.isPending}
                className="btn-primary-danger"
              >
                Move to Trash
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit SubTopic Modal */}
      <Modal
        isOpen={Boolean(editSubTopicModal)}
        onClose={() => setEditSubTopicModal(null)}
        title="Edit Sub-Topic"
      >
        {editSubTopicModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSubTopic.mutate(
                {
                  subTopicId: editSubTopicModal.id,
                  data: { title: editSubTopicModal.title.trim() },
                },
                { onSuccess: () => setEditSubTopicModal(null) }
              );
            }}
            className="space-y-4"
          >
            <div>
              <label className="input-label">Sub-Topic Title</label>
              <input
                type="text"
                required
                className="input-field"
                value={editSubTopicModal.title}
                onChange={(e) =>
                  setEditSubTopicModal({ ...editSubTopicModal, title: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditSubTopicModal(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={updateSubTopic.isPending} className="btn-primary">
                Save Sub-Topic
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete SubTopic Confirm Modal */}
      <Modal
        isOpen={Boolean(deleteSubTopicTarget)}
        onClose={() => setDeleteSubTopicTarget(null)}
        title="Move Sub-Topic to Trash"
      >
        {deleteSubTopicTarget && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Move <strong className="text-text-main">{deleteSubTopicTarget.subTopic.title}</strong> to Trash?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteSubTopicTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSubTopic.mutate(
                    {
                      topicId: deleteSubTopicTarget.topicId,
                      subTopicId: deleteSubTopicTarget.subTopic.id,
                    },
                    { onSuccess: () => setDeleteSubTopicTarget(null) }
                  );
                }}
                disabled={deleteSubTopic.isPending}
                className="btn-primary-danger"
              >
                Move to Trash
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reset Progress Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="Reset Sheet Progress"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Keep all your topics, sub-topics, questions, and notes, while unmarking every &ldquo;Solved&rdquo; checkbox and clearing review progress.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsResetModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resetProgress.isPending}
              onClick={() => {
                resetProgress.mutate(undefined, {
                  onSuccess: () => setIsResetModalOpen(false),
                });
              }}
              className="btn-primary-danger"
            >
              {resetProgress.isPending ? 'Resetting...' : 'Reset Progress Only'}
            </button>
          </div>
        </div>
      </Modal>

      <AddQuestionModal
        isOpen={questionModal.isOpen}
        onClose={() => setQuestionModal((prev) => ({ ...prev, isOpen: false }))}
        mode={questionModal.mode}
        initialData={questionModal.initialData}
        onSubmit={handleQuestionSubmit}
      />

      <SheetAgentDrawer isOpen={isAgentOpen} onClose={() => setIsAgentOpen(false)} />
      <CSVImportModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
    </div>
  );
}

function TopicRow({
  topic,
  isOpen,
  isHighlighted,
  canMoveUp,
  canMoveDown,
  onToggle,
  onMoveUp,
  onMoveDown,
  onAddSubTopic,
  onAddQuestion,
  onEdit,
  onDelete,
}: {
  topic: Topic;
  isOpen: boolean;
  isHighlighted: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddSubTopic: () => void;
  onAddQuestion: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const subTopics = topic.subTopics || [];
  const directQs = topic.questions || [];
  const total =
    directQs.length + subTopics.reduce((acc, st) => acc + (st.questions?.length || 0), 0);
  const solved =
    directQs.filter((q) => q.isSolved).length +
    subTopics.reduce(
      (acc, st) => acc + (st.questions?.filter((q) => q.isSolved).length || 0),
      0
    );
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

  return (
    <div className="pb-3">
      <div
        id={topic.id}
        className={`surface-card card-hover flex items-center group/topic ${
          isHighlighted ? 'animate-glow border-brand-primary' : ''
        }`}
      >
        <div className="flex flex-col pl-2 shrink-0 opacity-100 md:opacity-40 md:group-hover/topic:opacity-100 md:group-focus-within/topic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!canMoveUp}
            aria-label={`Move topic ${topic.title} up`}
            className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!canMoveDown}
            aria-label={`Move topic ${topic.title} down`}
            className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex-1 flex items-center justify-between p-3.5 pl-2 text-left min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-brand-primary/12 border border-brand-primary/20 text-brand-primary shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-text-main truncate">
                {topic.title}
              </h2>
              <p className="text-xs text-text-muted tabular-nums">
                {solved} / {total} solved
                {subTopics.length > 0 && ` · ${subTopics.length} sub-topics`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 ml-2">
            <div className="hidden md:flex items-center gap-2.5">
              <div className="w-24 progress-bar">
                <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="text-xs font-mono font-semibold text-text-muted w-9 text-right tabular-nums">
                {pct}%
              </span>
            </div>
            {isOpen ? (
              <ChevronDown className="w-4 h-4 text-text-muted" />
            ) : (
              <ChevronRight className="w-4 h-4 text-text-muted" />
            )}
          </div>
        </button>

        <div className="flex items-center gap-0.5 pr-2.5 opacity-100 md:opacity-0 md:group-hover/topic:opacity-100 md:group-focus-within/topic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={onAddSubTopic}
            className="btn-icon"
            title="Add Sub-Topic"
            aria-label={`Add sub-topic to ${topic.title}`}
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onAddQuestion}
            className="btn-icon"
            title="Add Question"
            aria-label={`Add question to ${topic.title}`}
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="btn-icon"
            title="Edit Topic"
            aria-label={`Edit ${topic.title}`}
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="btn-danger"
            title="Delete Topic"
            aria-label={`Delete ${topic.title}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function SubTopicRow({
  subTopic,
  isOpen,
  isHighlighted,
  canMoveUp,
  canMoveDown,
  onToggle,
  onMoveUp,
  onMoveDown,
  onAddQuestion,
  onEdit,
  onDelete,
}: {
  subTopic: SubTopic;
  isOpen: boolean;
  isHighlighted: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddQuestion: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const qs = subTopic.questions || [];
  const solved = qs.filter((q) => q.isSolved).length;
  const pct = qs.length > 0 ? Math.round((solved / qs.length) * 100) : 0;

  return (
    <div className="pl-3 md:pl-5 pb-1.5">
      <div
        id={subTopic.id}
        className={`surface-elevated flex items-center group/subtopic ${
          isHighlighted ? 'animate-glow border-brand-primary' : ''
        }`}
      >
        <div className="flex flex-col pl-1.5 shrink-0 opacity-100 md:opacity-0 md:group-hover/subtopic:opacity-100 md:group-focus-within/subtopic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!canMoveUp}
            aria-label={`Move sub-topic ${subTopic.title} up`}
            className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!canMoveDown}
            aria-label={`Move sub-topic ${subTopic.title} down`}
            className="p-0.5 text-text-muted hover:text-text-main disabled:opacity-25 cursor-pointer"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex-1 flex items-center justify-between p-2.5 pl-1.5 text-left min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-brand-primary/12 text-brand-primary shrink-0">
              <FolderOpen className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-text-main truncate">{subTopic.title}</h3>
              <p className="text-[11px] text-text-muted tabular-nums">
                {solved} / {qs.length} solved
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-2">
            <div className="w-20 progress-bar hidden sm:block">
              <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            {isOpen ? (
              <ChevronDown className="w-4 h-4 text-text-muted" />
            ) : (
              <ChevronRight className="w-4 h-4 text-text-muted" />
            )}
          </div>
        </button>

        <div className="flex items-center gap-0.5 pr-2 opacity-100 md:opacity-0 md:group-hover/subtopic:opacity-100 md:group-focus-within/subtopic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={onAddQuestion}
            className="btn-icon"
            title="Add Question"
            aria-label={`Add question to ${subTopic.title}`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="btn-icon"
            title="Edit Sub-Topic"
            aria-label={`Edit ${subTopic.title}`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="btn-danger"
            title="Delete Sub-Topic"
            aria-label={`Delete ${subTopic.title}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
