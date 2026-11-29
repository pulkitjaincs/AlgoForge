import { getPlatformConfig, getPlatformLabel } from '../../../utils/platforms';

interface PlatformCardsProps {
  integrations: any[];
}

export function PlatformCards({ integrations }: PlatformCardsProps) {
  if (!integrations || integrations.length === 0) return null;

  return (
    <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
      {integrations
        .filter((i) => i.platform !== 'github')
        .map((integration) => {
          const config = getPlatformConfig(integration.platform);
          const rankInfo = getPlatformLabel(
            integration.platform,
            integration.rating,
            integration.tier
          );

          return (
            <a
              key={integration.platform}
              href={`${config.url}${integration.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="surface-card p-4 min-w-[260px] shrink-0 snap-start relative overflow-hidden group hover:border-border-strong transition-colors block"
            >
              <div
                className="absolute top-0 left-0 w-1 h-full"
                style={{ backgroundColor: rankInfo?.color || config.color }}
              />
              <div className="flex items-center justify-between gap-2 mb-3.5 pl-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-2 rounded-lg ${config.bg} shrink-0`}>{config.icon}</div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-text-main group-hover:text-brand-primary transition-colors truncate">
                      {config.name}
                    </h4>
                    <p className="text-[11px] font-mono text-text-muted truncate">
                      @{integration.username}
                    </p>
                  </div>
                </div>
                {rankInfo && (
                  <span
                    className="px-2 py-0.5 bg-bg-elevated border border-border-subtle rounded text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap"
                    style={{ color: rankInfo.color }}
                  >
                    {rankInfo.label}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 pl-2 tabular-nums">
                <div>
                  <p className="text-lg font-bold text-text-main">{integration.solvedCount}</p>
                  <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                    Solved
                  </p>
                </div>
                <div>
                  <p className="text-lg font-bold text-text-main">
                    {integration.rating || '—'}
                  </p>
                  <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                    Rating
                  </p>
                </div>
                <div>
                  <p className="text-lg font-bold text-text-main">
                    {integration.maxRating > 0 ? integration.maxRating : '—'}
                  </p>
                  <p className="text-[10px] text-text-muted uppercase tracking-wider font-semibold">
                    Peak
                  </p>
                </div>
              </div>
            </a>
          );
        })}
    </div>
  );
}
