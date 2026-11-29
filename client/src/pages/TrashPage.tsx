import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  Trash2,
  RefreshCcw,
  FileText,
  Layers,
  Target,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  useTrash,
  useRestoreTrash,
  useDeleteTrash,
  useEmptyTrash,
  useRestoreAllTrash,
} from '../hooks/useTrash';
import { extractApiError } from '../api/client';
import { Modal } from '../components/shared/Modal';

export default function TrashPage() {
  const trashQuery = useTrash();
  const restoreTrash = useRestoreTrash();
  const deleteTrash = useDeleteTrash();
  const emptyTrash = useEmptyTrash();
  const restoreAll = useRestoreAllTrash();

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    type: string;
    title: string;
  } | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [confirmRestoreAllOpen, setConfirmRestoreAllOpen] = useState(false);

  const trashItems = trashQuery.data || [];

  const getIcon = (rawType: string) => {
    const type = (rawType || '').toLowerCase();
    switch (type) {
      case 'topic':
        return <Layers className="w-4 h-4 text-brand-primary" />;
      case 'subtopic':
        return <FileText className="w-4 h-4 text-brand-ai" />;
      case 'question':
        return <Target className="w-4 h-4 text-warning" />;
      default:
        return <FileText className="w-4 h-4 text-text-muted" />;
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <Helmet>
        <title>Trash — AlgoForge</title>
      </Helmet>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">Trash</h1>
          <p className="text-xs text-text-muted mt-0.5">
            Restore soft-deleted topics, sub-topics, and questions or purge them permanently.
          </p>
        </div>

        {trashItems.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmRestoreAllOpen(true)}
              disabled={restoreAll.isPending}
              className="btn-secondary text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore All
            </button>
            <button
              type="button"
              onClick={() => setConfirmEmptyOpen(true)}
              disabled={emptyTrash.isPending}
              className="btn-secondary-danger text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Trash
            </button>
          </div>
        )}
      </div>

      {trashQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-4 h-16 animate-pulse" />
          ))}
        </div>
      ) : trashQuery.isError ? (
        <div className="surface-card p-6 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">Failed to load trash</p>
              <p className="text-xs text-text-muted">
                {extractApiError(trashQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => trashQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      ) : trashItems.length === 0 ? (
        <div className="surface-card text-center py-14 px-6 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-bg-elevated border border-border-subtle flex items-center justify-center mx-auto">
            <Trash2 className="w-6 h-6 text-text-muted" />
          </div>
          <h2 className="text-base font-bold text-text-main">Trash is empty</h2>
          <p className="text-xs text-text-muted">
            Deleted topics, sub-topics, and questions appear here until purged.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {trashItems.map((item) => (
            <div
              key={`${item.type}-${item.id}`}
              className="surface-card p-4 flex items-center justify-between gap-4 hover:border-border-strong transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="p-2 rounded-lg bg-bg-elevated border border-border-subtle shrink-0">
                  {getIcon(item.type)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-text-main truncate">
                    {item.title}
                  </h3>
                  <p className="text-[11px] font-mono text-text-muted mt-0.5 capitalize">
                    {item.type} · Deleted {new Date(item.deletedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => restoreTrash.mutate({ id: item.id, type: item.type })}
                  disabled={restoreTrash.isPending}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  <RefreshCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDeleteTarget({
                      id: item.id,
                      type: item.type,
                      title: item.title,
                    })
                  }
                  disabled={deleteTrash.isPending}
                  className="btn-secondary-danger p-2"
                  aria-label={`Permanently delete ${item.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Permanent Delete Single Item Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Permanent Deletion"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Permanently delete <strong className="text-text-main">{deleteTarget.title}</strong>? This action cannot be undone.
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
                disabled={deleteTrash.isPending}
                onClick={() => {
                  deleteTrash.mutate(
                    { id: deleteTarget.id, type: deleteTarget.type },
                    { onSuccess: () => setDeleteTarget(null) }
                  );
                }}
                className="btn-primary-danger"
              >
                {deleteTrash.isPending ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Empty Trash Modal */}
      <Modal
        isOpen={confirmEmptyOpen}
        onClose={() => setConfirmEmptyOpen(false)}
        title="Empty Trash"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Permanently purge all <strong className="text-text-main">{trashItems.length}</strong> items in Trash? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={emptyTrash.isPending}
              onClick={() => {
                emptyTrash.mutate(undefined, {
                  onSuccess: () => setConfirmEmptyOpen(false),
                });
              }}
              className="btn-primary-danger"
            >
              {emptyTrash.isPending ? 'Emptying...' : 'Empty Trash'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Restore All Modal */}
      <Modal
        isOpen={confirmRestoreAllOpen}
        onClose={() => setConfirmRestoreAllOpen(false)}
        title="Restore All Items"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Restore all <strong className="text-text-main">{trashItems.length}</strong> deleted items back into your Sheet workspace?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRestoreAllOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={restoreAll.isPending}
              onClick={() => {
                restoreAll.mutate(undefined, {
                  onSuccess: () => setConfirmRestoreAllOpen(false),
                });
              }}
              className="btn-primary"
            >
              {restoreAll.isPending ? 'Restoring...' : 'Restore All'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
