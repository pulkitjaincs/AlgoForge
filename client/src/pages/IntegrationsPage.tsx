import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  RefreshCw,
  Link as LinkIcon,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { IntegrationPlatform } from '@algoforge/shared';
import {
  useIntegrations,
  useLinkIntegration,
  useUnlinkIntegration,
  useSyncIntegrations,
} from '../hooks/useIntegrations';
import { extractApiError } from '../api/client';
import { getPlatformConfig } from '../utils/platforms';
import { formatDuration, formatRelativeTime } from '../utils/date';
import { Modal } from '../components/shared/Modal';

const PLATFORMS: Array<{
  id: IntegrationPlatform;
  placeholder: string;
  desc: string;
  requiresToken?: boolean;
}> = [
  {
    id: 'leetcode',
    placeholder: 'e.g. neetcoder',
    desc: 'Sync solved count, difficulty split, and contest rating',
  },
  {
    id: 'codeforces',
    placeholder: 'e.g. tourist',
    desc: 'Sync accepted problems, rating curve, and activity',
  },
  {
    id: 'codechef',
    placeholder: 'e.g. genghis_khan',
    desc: 'Sync stars, rating, and solved count',
  },
  {
    id: 'gfg',
    placeholder: 'e.g. john_doe',
    desc: 'Sync GeeksforGeeks coding score and solved problems',
  },
  {
    id: 'atcoder',
    placeholder: 'e.g. tourist',
    desc: 'Sync AtCoder rating and contest history',
  },
  {
    id: 'github',
    placeholder: 'e.g. torvalds',
    desc: 'Sync yearly contributions and commit calendar',
  },
];

export default function IntegrationsPage() {
  const integrationsQuery = useIntegrations();
  const linkMutation = useLinkIntegration();
  const unlinkMutation = useUnlinkIntegration();
  const { syncState, startSync, isPending: isSyncing, nextAllowedSyncAt } =
    useSyncIntegrations();

  const [inputs, setInputs] = useState<Record<string, { username: string; token?: string }>>({});
  const [pendingPlatform, setPendingPlatform] = useState<string | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<IntegrationPlatform | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    const update = () => {
      if (!nextAllowedSyncAt) {
        setCooldownSeconds(0);
        return;
      }
      const rem = Math.max(
        0,
        Math.ceil((new Date(nextAllowedSyncAt).getTime() - Date.now()) / 1000)
      );
      setCooldownSeconds(rem);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextAllowedSyncAt]);

  const integrations = integrationsQuery.data || [];

  const handleInputChange = (
    platformId: string,
    field: 'username' | 'token',
    value: string
  ) => {
    setInputs((prev) => ({
      ...prev,
      [platformId]: {
        ...prev[platformId],
        [field]: value,
      },
    }));
  };

  const handleLink = (platformId: IntegrationPlatform) => {
    const data = inputs[platformId];
    if (!data?.username?.trim()) return;
    setPendingPlatform(platformId);
    linkMutation.mutate(
      {
        platform: platformId,
        username: data.username.trim(),
        accessToken: data.token?.trim() || undefined,
      },
      {
        onSettled: () => setPendingPlatform(null),
      }
    );
  };

  const handleConfirmUnlink = () => {
    if (!unlinkTarget) return;
    const target = unlinkTarget;
    setPendingPlatform(target);
    unlinkMutation.mutate(target, {
      onSuccess: () => setUnlinkTarget(null),
      onSettled: () => setPendingPlatform(null),
    });
  };

  if (integrationsQuery.isLoading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Helmet>
          <title>Integrations — AlgoForge</title>
        </Helmet>
        <div className="h-10 w-64 rounded-lg bg-bg-surface animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="surface-card h-64 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (integrationsQuery.isError) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <Helmet>
          <title>Integrations — AlgoForge</title>
        </Helmet>
        <div className="surface-card p-6 border-danger/30 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-text-main">
                Failed to load integrations
              </h2>
              <p className="text-xs text-text-muted mt-1">
                {extractApiError(integrationsQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => integrationsQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isCooldown = cooldownSeconds > 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>Integrations — AlgoForge</title>
      </Helmet>

      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Platform Integrations
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Connect coding profiles to sync solved counts, contest ratings, and heatmaps via background jobs.
          </p>
        </div>

        <button
          type="button"
          onClick={startSync}
          disabled={isSyncing || isCooldown || integrations.length === 0}
          className="btn-primary text-xs shrink-0 tabular-nums"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing
            ? 'Syncing...'
            : isCooldown
              ? `Cooldown (${formatDuration(cooldownSeconds)})`
              : 'Sync All'}
        </button>
      </div>

      {/* Real-Time SSE Progress Banner */}
      {(syncState.isSyncing || syncState.isComplete || syncState.error) && (
        <div
          className={`surface-card p-4 space-y-2.5 animate-fade-in ${
            syncState.error
              ? 'border-danger/35'
              : syncState.isComplete
                ? 'border-success/35'
                : 'border-brand-primary/35'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {syncState.error ? (
                <AlertCircle className="w-4 h-4 text-danger shrink-0" />
              ) : syncState.isComplete ? (
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
              ) : (
                <RefreshCw className="w-4 h-4 text-brand-primary animate-spin shrink-0" />
              )}
              <span className="text-xs font-semibold text-text-main truncate">
                {syncState.error ||
                  syncState.message ||
                  (syncState.isComplete
                    ? 'All platforms synchronized!'
                    : 'Syncing platforms...')}
              </span>
            </div>
            {!syncState.error && (
              <span className="text-xs font-mono font-bold text-brand-primary tabular-nums shrink-0">
                {syncState.percent}%
              </span>
            )}
          </div>
          {!syncState.error && (
            <div className="progress-bar">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  syncState.isComplete ? 'bg-success' : 'bg-brand-primary'
                }`}
                style={{ width: `${syncState.percent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Platform Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {PLATFORMS.map((platform) => {
          const cfg = getPlatformConfig(platform.id);
          const integration = integrations.find((i) => i.platform === platform.id);
          const inputData = inputs[platform.id] || { username: '', token: '' };
          const cardBusy = pendingPlatform === platform.id;

          return (
            <div
              key={platform.id}
              className="surface-card p-5 flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg ${cfg.bg} border border-border-subtle flex items-center justify-center shrink-0`}
                  >
                    {cfg.icon}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-text-main">{cfg.name}</h2>
                    <p className="text-xs text-text-muted line-clamp-1">{platform.desc}</p>
                  </div>
                </div>

                {integration && (
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {integration.circuitState === 'OPEN' ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-warning/15 text-warning border border-warning/30">
                        <ShieldAlert className="w-3 h-3" />
                        Degraded
                      </span>
                    ) : integration.syncStatus === 'ERROR' ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-danger/15 text-danger border border-danger/30">
                        Error
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-success/15 text-success border border-success/30">
                        Connected
                      </span>
                    )}
                  </div>
                )}
              </div>

              {integration ? (
                <div className="space-y-4 flex-1 flex flex-col">
                  <div className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle space-y-3 flex-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted">Handle</span>
                      <a
                        href={`${cfg.url}${integration.username}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono font-semibold text-brand-primary hover:underline"
                      >
                        @{integration.username}
                      </a>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                      {integration.platform !== 'github' ? (
                        <>
                          <div className="p-2.5 rounded-md bg-bg-surface border border-border-subtle text-center">
                            <div className="text-lg font-bold font-mono text-text-main">
                              {integration.solvedCount}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                              Solved
                            </div>
                          </div>
                          <div className="p-2.5 rounded-md bg-bg-surface border border-border-subtle text-center">
                            <div className="text-lg font-bold font-mono text-text-main">
                              {integration.rating || '—'}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                              Rating
                            </div>
                          </div>
                          <div className="col-span-2 p-2.5 rounded-md bg-bg-surface border border-border-subtle text-center">
                            <div className="text-base font-bold font-mono text-text-main">
                              {integration.maxRating > 0 ? integration.maxRating : '—'}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                              Peak Rating
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="col-span-2 p-3 rounded-md bg-bg-surface border border-border-subtle text-center">
                          <div className="text-xl font-bold font-mono text-text-main">
                            {integration.contributions}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                            Yearly Contributions
                          </div>
                        </div>
                      )}
                    </div>

                    {integration.lastSyncError && (
                      <p className="text-[11px] text-warning bg-warning/10 border border-warning/25 rounded p-2">
                        {integration.lastSyncError}
                      </p>
                    )}

                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-text-muted pt-1 border-t border-border-subtle">
                      <Clock className="w-3 h-3" />
                      <span>
                        Last synced:{' '}
                        {integration.lastSyncedAt
                          ? formatRelativeTime(integration.lastSyncedAt)
                          : 'Never'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUnlinkTarget(platform.id)}
                    disabled={cardBusy}
                    className="btn-secondary-danger w-full text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {cardBusy ? 'Unlinking...' : `Unlink ${cfg.name}`}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLink(platform.id);
                  }}
                  className="space-y-3 flex-1 flex flex-col justify-between"
                >
                  <div>
                    <label
                      htmlFor={`handle-${platform.id}`}
                      className="input-label"
                    >
                      Username / Handle
                    </label>
                    <input
                      id={`handle-${platform.id}`}
                      type="text"
                      value={inputData.username}
                      onChange={(e) =>
                        handleInputChange(platform.id, 'username', e.target.value)
                      }
                      placeholder={platform.placeholder}
                      className="input-field font-mono text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={cardBusy || !inputData.username.trim()}
                    className="btn-primary w-full text-xs"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    {cardBusy ? 'Linking...' : `Link ${cfg.name}`}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {/* Unlink Confirmation Modal */}
      <Modal
        isOpen={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        title="Unlink Platform"
      >
        {unlinkTarget && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              Unlink your{' '}
              <strong className="text-text-main">
                {getPlatformConfig(unlinkTarget).name}
              </strong>{' '}
              account? Cached external stats for this platform will be removed from your profile and dashboard.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlinkTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unlinkMutation.isPending}
                onClick={handleConfirmUnlink}
                className="btn-primary-danger"
              >
                {unlinkMutation.isPending ? 'Unlinking...' : 'Unlink Platform'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
