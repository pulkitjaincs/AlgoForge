import { useState, useMemo, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetAgentPlan, useSheetAgentApply } from '../../../hooks/useSheets';
import { SheetActionDiff, Topic } from '@algoforge/shared';
import { Modal } from '../../shared/Modal';
import {
  Sparkles,
  X,
  CheckCircle2,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

interface SheetAgentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_CHIPS = [
  'Amazon SDE-1 Top 25',
  'Google Graph & DP Mastery',
  'Prune Solved Questions',
  'Striver SDE Sheet Essentials',
  'Blind 75 Focus',
];

export function SheetAgentDrawer({ isOpen, onClose }: SheetAgentDrawerProps) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [targetCount, setTargetCount] = useState<number>(20);
  const [topicFocus, setTopicFocus] = useState('All Topics');
  const [difficulty, setDifficulty] = useState('Any');
  const [diff, setDiff] = useState<SheetActionDiff | null>(null);

  const [destination, setDestination] = useState<'workspace' | 'sheet' | 'replace'>('workspace');
  const [sheetTitle, setSheetTitle] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});

  const planMutation = useSheetAgentPlan();
  const applyMutation = useSheetAgentApply();

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmReplaceOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, confirmReplaceOpen, onClose]);

  const questionTitleById = useMemo(() => {
    const map = new Map<string, string>();
    if (!diff) return map;
    const cached = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });
    for (const [, list] of cached) {
      if (!Array.isArray(list)) continue;
      for (const topic of list) {
        for (const q of topic.questions || []) {
          if (q.id) map.set(q.id, q.title);
        }
        for (const st of topic.subTopics || []) {
          for (const q of st.questions || []) {
            if (q.id) map.set(q.id, q.title);
          }
        }
      }
    }
    return map;
  }, [queryClient, diff]);

  if (!isOpen) return null;

  const handlePlan = () => {
    if (!prompt.trim()) return;
    planMutation.mutate(
      {
        prompt: prompt.trim(),
        targetCount,
        topicFocus: topicFocus !== 'All Topics' ? topicFocus : undefined,
        difficulty: difficulty !== 'Any' ? difficulty : undefined,
      },
      {
        onSuccess: (data: SheetActionDiff) => {
          setDiff(data);
          const initialExpanded: Record<string, boolean> = {};
          data.addedTopics.forEach((_t, idx) => {
            initialExpanded[`topic-${idx}`] = true;
          });
          setExpandedTopics(initialExpanded);
        },
      }
    );
  };

  const toggleTopic = (id: string) => {
    setExpandedTopics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const executeApply = () => {
    if (!diff) return;
    applyMutation.mutate(
      {
        diff,
        destination,
        sheetTitle:
          destination === 'sheet'
            ? sheetTitle.trim() || `Curated: ${prompt.slice(0, 40)}`
            : undefined,
        isPublic,
      },
      {
        onSuccess: () => {
          setDiff(null);
          setPrompt('');
          setConfirmReplaceOpen(false);
          onClose();
        },
      }
    );
  };

  const handleApplyClick = () => {
    if (!diff) return;
    if (destination === 'replace') {
      setConfirmReplaceOpen(true);
      return;
    }
    executeApply();
  };

  const totalQuestionsInDiff = diff
    ? diff.addedTopics.reduce(
        (acc, t) =>
          acc +
          (t.questions?.length || 0) +
          t.subtopics.reduce((sAcc, st) => sAcc + st.questions.length, 0),
        0
      )
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/60 flex justify-end animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="AI Sheet Copilot"
    >
      <div className="w-full max-w-2xl bg-bg-canvas border-l border-border-subtle flex flex-col h-full shadow-2xl">
        {/* Header */}
        <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-bg-surface">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-brand-ai/15 border border-brand-ai/30 text-brand-ai shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-text-main">AI Sheet Copilot</h2>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-brand-ai/12 text-brand-ai border border-brand-ai/25">
                  Dry-Run Diff
                </span>
              </div>
              <p className="text-xs text-text-muted truncate">
                Natural-language curriculum engineering with atomic diff confirmation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-icon"
            aria-label="Close AI Sheet Copilot"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="space-y-2.5">
            <label className="input-label">Goal or Target Job Description</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. 'Build a 20-problem sheet for Amazon SDE-1 focusing on DP and Trees', or 'Prune all solved questions'."
              rows={3}
              className="input-field text-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setPrompt(chip)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-bg-surface border border-border-subtle text-text-muted hover:text-brand-ai hover:border-brand-ai/40 transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-bg-surface border border-border-subtle">
            <div>
              <label className="input-label">Problems ({targetCount})</label>
              <select
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="input-field text-xs py-1.5"
              >
                <option value={10}>10 Problems</option>
                <option value={20}>20 Problems</option>
                <option value={35}>35 Problems</option>
                <option value={50}>50 Problems</option>
                <option value={75}>75 Problems</option>
              </select>
            </div>

            <div>
              <label className="input-label">Topic Focus</label>
              <select
                value={topicFocus}
                onChange={(e) => setTopicFocus(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                <option value="All Topics">All Core Topics</option>
                <option value="Dynamic Programming & Graphs">DP & Graphs</option>
                <option value="Trees & Binary Search">Trees & BST</option>
                <option value="Arrays & Two Pointers">Arrays & Sliding Window</option>
                <option value="Linked Lists & Stacks">Lists & Stacks</option>
              </select>
            </div>

            <div>
              <label className="input-label">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="input-field text-xs py-1.5"
              >
                <option value="Any">Mixed / Realistic</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePlan}
            disabled={planMutation.isPending || !prompt.trim()}
            className="w-full btn-ai py-2.5"
          >
            {planMutation.isPending ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Planning Curriculum Diff...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Plan (Dry Run)
              </>
            )}
          </button>

          {diff && (
            <div className="space-y-4 pt-4 border-t border-border-subtle animate-fade-in">
              <div className="p-4 rounded-xl bg-brand-ai/10 border border-brand-ai/30">
                <div className="flex items-center gap-2 text-brand-ai font-semibold text-sm mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Action Plan Ready</span>
                </div>
                <p className="text-xs text-text-main leading-relaxed">{diff.summary}</p>
                <div className="flex items-center gap-3 mt-2.5 text-[11px] font-mono tabular-nums">
                  <span className="font-semibold text-success">
                    +{totalQuestionsInDiff} added
                  </span>
                  {diff.removedQuestionIds.length > 0 && (
                    <span className="font-semibold text-danger">
                      -{diff.removedQuestionIds.length} removed
                    </span>
                  )}
                  <span className="text-text-muted">{diff.addedTopics.length} topics</span>
                </div>
              </div>

              {/* Removed questions preview */}
              {diff.removedQuestionIds.length > 0 && (
                <div className="p-3.5 rounded-xl bg-danger/8 border border-danger/25 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-danger">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Questions Marked for Removal ({diff.removedQuestionIds.length})</span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {diff.removedQuestionIds.map((qId) => (
                      <div
                        key={qId}
                        className="text-xs px-2.5 py-1.5 rounded bg-bg-surface border border-danger/20 flex items-center justify-between gap-2"
                      >
                        <span className="text-text-main truncate">
                          {questionTitleById.get(qId) || qId}
                        </span>
                        <span className="text-[10px] font-mono text-danger shrink-0">
                          remove
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Destination selector */}
              <div className="space-y-2.5">
                <label className="input-label">Choose Destination</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDestination('workspace')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      destination === 'workspace'
                        ? 'bg-brand-primary/12 border-brand-primary text-text-main'
                        : 'bg-bg-surface border-border-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    <div className="font-semibold text-xs mb-0.5">Append Workspace</div>
                    <div className="text-[11px] text-text-muted">Add to current sheet</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDestination('sheet')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      destination === 'sheet'
                        ? 'bg-brand-primary/12 border-brand-primary text-text-main'
                        : 'bg-bg-surface border-border-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    <div className="font-semibold text-xs mb-0.5">New Public Sheet</div>
                    <div className="text-[11px] text-text-muted">Publish to Discover</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDestination('replace')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      destination === 'replace'
                        ? 'bg-danger/12 border-danger text-text-main'
                        : 'bg-bg-surface border-border-subtle text-text-muted hover:text-text-main'
                    }`}
                  >
                    <div className="font-semibold text-xs text-danger mb-0.5">Fresh Start</div>
                    <div className="text-[11px] text-text-muted">Replace workspace</div>
                  </button>
                </div>

                {destination === 'sheet' && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={sheetTitle}
                      onChange={(e) => setSheetTitle(e.target.value)}
                      placeholder="Sheet Title (e.g. Amazon SDE-1 Curated)"
                      className="input-field text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs text-text-muted cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPublic}
                        onChange={(e) => setIsPublic(e.target.checked)}
                        className="rounded border-border-subtle"
                      />
                      <span>List publicly in Discover Sheets</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Topics Tree Preview */}
              {diff.addedTopics.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-text-main uppercase tracking-wider">
                      Topics & Questions
                    </span>
                    <span className="font-mono text-text-muted tabular-nums">
                      {totalQuestionsInDiff} total
                    </span>
                  </div>

                  <div className="space-y-2">
                    {diff.addedTopics.map((topic, tIdx) => {
                      const topicKey = `topic-${tIdx}`;
                      const isExpanded = !!expandedTopics[topicKey];
                      const topicCount =
                        (topic.questions?.length || 0) +
                        topic.subtopics.reduce((acc, s) => acc + s.questions.length, 0);

                      return (
                        <div
                          key={tIdx}
                          className="rounded-lg border border-border-subtle bg-bg-surface overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => toggleTopic(topicKey)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-bg-elevated transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2 font-semibold text-xs text-text-main">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-brand-ai" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-text-muted" />
                              )}
                              <span>{topic.title}</span>
                            </div>
                            <span className="text-xs font-mono text-text-muted tabular-nums">
                              {topicCount} problems
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="px-3.5 pb-3 space-y-2.5 border-t border-border-subtle pt-2.5">
                              {topic.subtopics.map((sub, sIdx) => (
                                <div key={sIdx} className="space-y-1.5">
                                  <div className="text-[11px] font-semibold text-text-muted uppercase tracking-wider pl-2 border-l-2 border-brand-ai/50">
                                    {sub.title}
                                  </div>
                                  <div className="space-y-1 pl-2">
                                    {sub.questions.map((q, qIdx) => (
                                      <div
                                        key={qIdx}
                                        className="flex items-center justify-between gap-2 p-2 rounded bg-bg-elevated border border-border-subtle text-xs"
                                      >
                                        <span className="font-medium text-text-main truncate">
                                          {q.title}
                                        </span>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span
                                            className={`badge ${
                                              q.difficulty === 'Basic'
                                                ? 'badge-basic'
                                                : q.difficulty === 'Easy'
                                                  ? 'badge-easy'
                                                  : q.difficulty === 'Hard'
                                                    ? 'badge-hard'
                                                    : 'badge-medium'
                                            }`}
                                          >
                                            {q.difficulty}
                                          </span>
                                          {q.problemUrl && q.problemUrl !== '#' && (
                                            <a
                                              href={q.problemUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-text-muted hover:text-brand-primary"
                                            >
                                              <ExternalLink className="w-3.5 h-3.5" />
                                            </a>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {diff && (
          <div className="p-4 border-t border-border-subtle bg-bg-surface flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDiff(null)}
              className="btn-secondary text-xs"
            >
              Reset Diff
            </button>
            <button
              type="button"
              onClick={handleApplyClick}
              disabled={applyMutation.isPending}
              className={
                destination === 'replace'
                  ? 'btn-primary-danger text-xs'
                  : 'btn-ai text-xs'
              }
            >
              {applyMutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Applying...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {destination === 'replace'
                    ? 'Replace Workspace'
                    : 'Confirm & Apply Changes'}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <Modal
        isOpen={confirmReplaceOpen}
        onClose={() => setConfirmReplaceOpen(false)}
        title="Confirm Workspace Replacement"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 flex items-start gap-2.5 text-xs text-danger">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Fresh Start</strong> will archive your current workspace topics and
              replace them with {diff?.addedTopics.length || 0} new topic(s) (
              {totalQuestionsInDiff} problems).
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReplaceOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={executeApply}
              disabled={applyMutation.isPending}
              className="btn-primary-danger"
            >
              {applyMutation.isPending ? 'Replacing...' : 'Yes, Replace Workspace'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
