import React, { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  BookOpen,
  Search,
  Copy,
  Download,
  Star,
  Share2,
  Trash2,
  Eye,
  ExternalLink,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  usePublicSheets,
  useMySheets,
  usePublishSheet,
  useCloneSheet,
  useDeleteSheet,
  useSheetDetails,
} from '../hooks/useSheets';
import { useUser } from '../hooks/useAuth';
import { extractApiError } from '../api/client';
import { Modal } from '../components/shared/Modal';

function getDifficultyCounts(topics: any[] = []) {
  const counts = { Basic: 0, Easy: 0, Medium: 0, Hard: 0 };
  for (const t of topics) {
    for (const q of t.questions || []) {
      const d = q.difficulty || 'Medium';
      if (d in counts) counts[d as keyof typeof counts] += 1;
    }
    for (const st of t.subTopics || t.subtopics || []) {
      for (const q of st.questions || []) {
        const d = q.difficulty || 'Medium';
        if (d in counts) counts[d as keyof typeof counts] += 1;
      }
    }
  }
  return counts;
}

export default function DiscoverSheetsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: user } = useUser();

  const [activeTab, setActiveTab] = useState<'public' | 'mine'>('public');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const publicSheetsQuery = usePublicSheets({
    q: debouncedQuery || undefined,
    tag: tagFilter.trim() || undefined,
    page,
    limit: 12,
  });
  const mySheetsQuery = useMySheets();

  const publishSheet = usePublishSheet();
  const cloneSheet = useCloneSheet();
  const deleteSheet = useDeleteSheet();

  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [publishData, setPublishData] = useState({
    title: '',
    description: '',
    isPublic: true,
  });
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const [previewSheetId, setPreviewSheetId] = useState<string | null>(
    searchParams.get('sheet') || null
  );
  const previewQuery = useSheetDetails(previewSheetId || undefined);
  const previewSheet = previewQuery.data;

  const [previewSearch, setPreviewSearch] = useState('');
  const [selectedTopicIndexes, setSelectedTopicIndexes] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (previewSheet && Array.isArray(previewSheet.topics)) {
      setSelectedTopicIndexes(previewSheet.topics.map((_: any, idx: number) => idx));
      setPreviewSearch('');
    }
  }, [previewSheet]);

  const publicSheets = publicSheetsQuery.data?.sheets || [];
  const pagination = publicSheetsQuery.data?.pagination || {
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
  };
  const mySheets = mySheetsQuery.data || [];

  const displayedSheets = activeTab === 'public' ? publicSheets : mySheets;
  const activeQuery = activeTab === 'public' ? publicSheetsQuery : mySheetsQuery;

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    publishSheet.mutate(publishData, {
      onSuccess: () => {
        setIsPublishModalOpen(false);
        setPublishData({ title: '', description: '', isPublic: true });
      },
    });
  };

  const handleClone = (sheetId: string, topicIndexes?: number[]) => {
    if (!user) {
      toast.info('Sign in to clone sheets into your workspace');
      navigate('/login');
      return;
    }
    cloneSheet.mutate(
      topicIndexes ? { id: sheetId, selectedTopicIndexes: topicIndexes } : sheetId,
      {
        onSuccess: () => setPreviewSheetId(null),
      }
    );
  };

  const handleShare = (sheetId: string) => {
    const url = `${window.location.origin}/discover?sheet=${sheetId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(sheetId);
    toast.success('Sheet link copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredPreviewTopics = useMemo(() => {
    if (!previewSheet || !Array.isArray(previewSheet.topics)) return [];
    const q = previewSearch.trim().toLowerCase();
    return previewSheet.topics
      .map((topic: any, idx: number) => ({ topic, idx }))
      .filter(({ topic }: { topic: any }) => {
        if (!q) return true;
        if (String(topic.title || '').toLowerCase().includes(q)) return true;
        const directMatch = (topic.questions || []).some((item: any) =>
          String(item.title || '').toLowerCase().includes(q)
        );
        const subMatch = (topic.subTopics || topic.subtopics || []).some(
          (st: any) =>
            String(st.title || '').toLowerCase().includes(q) ||
            (st.questions || []).some((item: any) =>
              String(item.title || '').toLowerCase().includes(q)
            )
        );
        return directMatch || subMatch;
      });
  }, [previewSheet, previewSearch]);

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>Discover Sheets — AlgoForge</title>
      </Helmet>

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Discover Sheets
          </h1>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            Preview community DSA curriculums, selectively clone specific topics into your sheet, or publish a snapshot of your workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!user) {
              navigate('/login');
              return;
            }
            setIsPublishModalOpen(true);
          }}
          className="btn-primary text-xs shrink-0"
        >
          <Share2 className="w-3.5 h-3.5" />
          Publish Your Sheet
        </button>
      </div>

      {/* Tabs + Search/Tag Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {user && (
          <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-0.5 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('public')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'public'
                  ? 'bg-brand-primary text-white'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              Public Marketplace
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'mine'
                  ? 'bg-brand-primary text-white'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              My Published Sheets ({mySheets.length})
            </button>
          </div>
        )}

        {activeTab === 'public' && (
          <div className="flex flex-wrap items-center gap-2.5 flex-1 md:justify-end">
            <div className="relative flex-1 md:max-w-xs">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                className="input-field pl-9 py-1.5 text-xs"
                placeholder="Search sheets..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <input
              type="text"
              className="input-field py-1.5 text-xs w-36"
              placeholder="Filter tag..."
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* Grid */}
      {activeQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="surface-card p-5 h-56 animate-pulse" />
          ))}
        </div>
      ) : activeQuery.isError ? (
        <div className="surface-card p-6 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">Failed to load sheets</p>
              <p className="text-xs text-text-muted">
                {extractApiError(activeQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => activeQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      ) : displayedSheets.length === 0 ? (
        <div className="surface-card text-center py-14 px-6 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6 text-brand-primary" />
          </div>
          <h3 className="text-base font-bold text-text-main">
            {activeTab === 'mine' ? 'No published sheets yet' : 'No sheets found'}
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            {activeTab === 'mine'
              ? 'Publish a snapshot of your sheet workspace to share with the community.'
              : 'Try adjusting your search or tag filter.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {displayedSheets.map((sheet: any) => {
              const isAuthor =
                user &&
                (sheet.authorId === user.id ||
                  (sheet.author?.username && sheet.author.username === user.username));
              const topicsArr = Array.isArray(sheet.topics) ? sheet.topics : [];
              const topicsCount = topicsArr.length;
              const diffCounts = getDifficultyCounts(topicsArr);
              const questionsCount =
                diffCounts.Basic + diffCounts.Easy + diffCounts.Medium + diffCounts.Hard;

              return (
                <div
                  key={sheet.id}
                  className="surface-card card-hover p-5 flex flex-col h-full"
                >
                  <div className="flex justify-between items-start mb-3.5">
                    <div className="w-10 h-10 rounded-lg bg-brand-primary/12 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleShare(sheet.id)}
                        className="btn-icon"
                        title="Copy share link"
                        aria-label={`Copy share link for ${sheet.title}`}
                      >
                        {copiedId === sheet.id ? (
                          <Check className="w-3.5 h-3.5 text-success" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isAuthor && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: sheet.id, title: sheet.title })}
                          className="btn-danger"
                          title="Delete published sheet"
                          aria-label={`Delete ${sheet.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted bg-bg-elevated px-2 py-0.5 rounded-md border border-border-subtle tabular-nums">
                        <Download className="w-3 h-3" />
                        {sheet.cloneCount ?? 0}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-text-main mb-1 line-clamp-1">
                    {sheet.title}
                  </h3>
                  <p className="text-xs text-text-muted mb-3 flex-1 line-clamp-2">
                    {sheet.description || 'No description provided.'}
                  </p>

                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between text-[11px] font-mono text-text-muted tabular-nums">
                      <span>{topicsCount} topics</span>
                      <span>{questionsCount} problems</span>
                    </div>
                    {questionsCount > 0 && (
                      <div className="h-1.5 rounded-full overflow-hidden bg-bg-elevated flex">
                        {diffCounts.Basic > 0 && (
                          <div
                            style={{
                              width: `${(diffCounts.Basic / questionsCount) * 100}%`,
                              backgroundColor: 'var(--diff-basic)',
                            }}
                            title={`Basic: ${diffCounts.Basic}`}
                          />
                        )}
                        {diffCounts.Easy > 0 && (
                          <div
                            style={{
                              width: `${(diffCounts.Easy / questionsCount) * 100}%`,
                              backgroundColor: 'var(--diff-easy)',
                            }}
                            title={`Easy: ${diffCounts.Easy}`}
                          />
                        )}
                        {diffCounts.Medium > 0 && (
                          <div
                            style={{
                              width: `${(diffCounts.Medium / questionsCount) * 100}%`,
                              backgroundColor: 'var(--diff-medium)',
                            }}
                            title={`Medium: ${diffCounts.Medium}`}
                          />
                        )}
                        {diffCounts.Hard > 0 && (
                          <div
                            style={{
                              width: `${(diffCounts.Hard / questionsCount) * 100}%`,
                              backgroundColor: 'var(--diff-hard)',
                            }}
                            title={`Hard: ${diffCounts.Hard}`}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border-subtle gap-2">
                    {sheet.author?.username ? (
                      <Link
                        to={`/u/${encodeURIComponent(sheet.author.username)}`}
                        className="flex items-center gap-2 hover:text-brand-primary transition-colors min-w-0"
                      >
                        <AuthorBadge author={sheet.author} />
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <AuthorBadge author={sheet.author} />
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewSheetId(sheet.id)}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClone(sheet.id)}
                        disabled={cloneSheet.isPending}
                        className="btn-primary py-1.5 px-2.5 text-xs"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Clone
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {activeTab === 'public' && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-mono text-text-muted tabular-nums">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary py-1.5 px-3 text-xs"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Publish Sheet Modal */}
      <Modal
        isOpen={isPublishModalOpen}
        onClose={() => setIsPublishModalOpen(false)}
        title="Publish Your Sheet"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div className="p-3.5 bg-brand-primary/10 border border-brand-primary/25 rounded-lg space-y-1">
            <h4 className="text-xs font-semibold text-brand-primary flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5" />
              Snapshot Publishing
            </h4>
            <p className="text-xs text-text-muted leading-relaxed">
              Captures all active topics and questions in your workspace so others can preview and clone them.
            </p>
          </div>
          <div>
            <label htmlFor="pub-title" className="input-label">
              Title
            </label>
            <input
              id="pub-title"
              type="text"
              required
              className="input-field"
              placeholder="e.g. Top 100 Interview Patterns"
              value={publishData.title}
              onChange={(e) => setPublishData({ ...publishData, title: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="pub-desc" className="input-label">
              Description
            </label>
            <textarea
              id="pub-desc"
              className="input-field min-h-[90px] resize-none"
              placeholder="Target audience, pace, or study notes..."
              value={publishData.description}
              onChange={(e) =>
                setPublishData({ ...publishData, description: e.target.value })
              }
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-text-main cursor-pointer">
            <input
              type="checkbox"
              checked={publishData.isPublic}
              onChange={(e) =>
                setPublishData({ ...publishData, isPublic: e.target.checked })
              }
            />
            List publicly in Discover Marketplace
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsPublishModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishSheet.isPending}
              className="btn-primary"
            >
              {publishSheet.isPending ? 'Publishing...' : 'Publish Sheet'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Published Sheet"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Permanently delete <strong className="text-text-main">{deleteTarget.title}</strong> from the marketplace? Users who already cloned it keep their copies.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSheet.isPending}
                onClick={() => {
                  deleteSheet.mutate(deleteTarget.id, {
                    onSuccess: () => setDeleteTarget(null),
                  });
                }}
                className="btn-primary-danger"
              >
                Delete Sheet
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Selective Topic Clone Preview Drawer */}
      {previewSheetId && (
        <div className="fixed inset-0 z-[95] flex justify-end">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setPreviewSheetId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={previewSheet?.title || 'Sheet Preview'}
            className="relative w-full max-w-2xl bg-bg-surface border-l border-border-subtle h-full flex flex-col shadow-2xl z-10 animate-fade-in"
          >
            <div className="p-5 border-b border-border-subtle flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-wider text-brand-primary">
                  Sheet Preview &amp; Selective Clone
                </p>
                <h2 className="text-lg font-bold text-text-main truncate">
                  {previewSheet?.title || 'Loading...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSheetId(null)}
                className="btn-icon"
                aria-label="Close preview drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewQuery.isLoading ? (
              <div className="flex-1 flex items-center justify-center text-xs text-text-muted">
                Loading curriculum snapshot...
              </div>
            ) : !previewSheet ? (
              <div className="flex-1 flex items-center justify-center text-xs text-text-muted">
                Sheet not found or private.
              </div>
            ) : (
              <>
                <div className="p-4 border-b border-border-subtle space-y-3 bg-bg-elevated/50">
                  {previewSheet.description && (
                    <p className="text-xs text-text-muted">{previewSheet.description}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-text-muted">
                      Author:{' '}
                      <strong className="text-text-main">
                        {previewSheet.author?.name || 'Community'}
                      </strong>
                      {previewSheet.author?.username && ` (@${previewSheet.author.username})`}
                    </span>
                    <span className="font-mono text-text-muted tabular-nums">
                      {previewSheet.cloneCount ?? 0} clones
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        className="input-field pl-8 py-1.5 text-xs"
                        placeholder="Search topics or problems inside sheet..."
                        value={previewSearch}
                        onChange={(e) => setPreviewSearch(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTopicIndexes(
                          (previewSheet.topics || []).map((_: any, i: number) => i)
                        )
                      }
                      className="btn-ghost text-xs py-1 px-2"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTopicIndexes([])}
                      className="btn-ghost text-xs py-1 px-2"
                    >
                      None
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {filteredPreviewTopics.map(({ topic, idx }: { topic: any; idx: number }) => {
                    const checked = selectedTopicIndexes.includes(idx);
                    const subTopics = topic.subTopics || topic.subtopics || [];
                    const directQs = topic.questions || [];
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle space-y-2.5"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedTopicIndexes((prev) =>
                                checked ? prev.filter((i) => i !== idx) : [...prev, idx]
                              )
                            }
                          />
                          <span className="text-sm font-semibold text-text-main">
                            {topic.title}
                          </span>
                        </label>

                        {subTopics.map((sub: any, sIdx: number) => (
                          <div
                            key={sIdx}
                            className="pl-3 border-l-2 border-brand-primary/30 space-y-1"
                          >
                            <div className="text-xs font-semibold text-text-muted">
                              {sub.title}
                            </div>
                            {(sub.questions || []).map((q: any, qIdx: number) => (
                              <PreviewQuestionRow key={qIdx} q={q} />
                            ))}
                          </div>
                        ))}

                        {directQs.length > 0 && (
                          <div className="pl-3 border-l-2 border-border-subtle space-y-1">
                            {directQs.map((q: any, qIdx: number) => (
                              <PreviewQuestionRow key={qIdx} q={q} />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 border-t border-border-subtle flex items-center justify-between gap-3 bg-bg-surface">
                  <span className="text-xs font-mono text-text-muted tabular-nums">
                    {selectedTopicIndexes.length} of {(previewSheet.topics || []).length} topics selected
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewSheetId(null)}
                      className="btn-secondary text-xs"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={cloneSheet.isPending || selectedTopicIndexes.length === 0}
                      onClick={() =>
                        handleClone(
                          previewSheet.id,
                          selectedTopicIndexes.length === (previewSheet.topics || []).length
                            ? undefined
                            : selectedTopicIndexes
                        )
                      }
                      className="btn-primary text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Clone Selected Topics
                    </button>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function AuthorBadge({ author }: { author?: { name?: string; username?: string; avatarUrl?: string } }) {
  return (
    <>
      {author?.avatarUrl ? (
        <img
          src={author.avatarUrl}
          alt={author.name || 'Author'}
          loading="lazy"
          className="w-6 h-6 rounded-full border border-border-subtle object-cover shrink-0"
        />
      ) : (
        <div className="w-6 h-6 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center text-[10px] font-bold shrink-0">
          {(author?.name || 'A').charAt(0).toUpperCase()}
        </div>
      )}
      <span className="text-xs font-medium text-text-main truncate">
        {author?.name || 'Community'}
      </span>
    </>
  );
}

function PreviewQuestionRow({ q }: { q: any }) {
  return (
    <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-bg-surface text-xs">
      <span className="text-text-main truncate">{q.title}</span>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[10px] font-mono text-text-muted">{q.difficulty || 'Medium'}</span>
        {q.problemUrl && q.problemUrl !== '#' && (
          <a
            href={q.problemUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-muted hover:text-brand-primary"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
