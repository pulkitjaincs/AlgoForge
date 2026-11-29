import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
} from 'recharts';

interface ChartsProps {
  velocityData: any[];
  difficultyData: any[];
  radarData: any[];
  scopeLabel?: string;
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  color: 'var(--text-main)',
  borderRadius: '8px',
  fontSize: '12px',
};

export function Charts({
  velocityData = [],
  difficultyData = [],
  radarData = [],
  scopeLabel = 'All Sources',
}: ChartsProps) {
  const hasDifficultyData = difficultyData.some((d) => (d.value || 0) > 0);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-main">
              Weekly Velocity
            </h3>
            <span className="text-[11px] font-mono text-text-muted">{scopeLabel}</span>
          </div>
          <div className="h-64">
            {velocityData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-text-muted border border-dashed border-border-subtle rounded-lg">
                No solve velocity data yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={velocityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                  <YAxis stroke="var(--text-muted)" fontSize={11} allowDecimals={false} />
                  <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="solved"
                    stroke="var(--brand-primary)"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: 'var(--brand-primary)' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-main">
              Difficulty Distribution
            </h3>
            <span className="text-[11px] font-mono text-text-muted">{scopeLabel}</span>
          </div>
          <div className="h-64 flex flex-col sm:flex-row items-center gap-4">
            {!hasDifficultyData ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-text-muted border border-dashed border-border-subtle rounded-lg">
                No solved problems recorded yet.
              </div>
            ) : (
              <>
                <div className="flex-1 w-full h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={difficultyData}
                        innerRadius={52}
                        outerRadius={76}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {difficultyData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              entry.color ||
                              (entry.name === 'Basic'
                                ? 'var(--diff-basic)'
                                : entry.name === 'Easy'
                                  ? 'var(--diff-easy)'
                                  : entry.name === 'Medium'
                                    ? 'var(--diff-medium)'
                                    : 'var(--diff-hard)')
                            }
                          />
                        ))}
                      </Pie>
                      <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex sm:flex-col flex-wrap gap-2 text-xs shrink-0">
                  {difficultyData.map((d) => (
                    <div key={d.name} className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color || 'var(--brand-primary)' }}
                      />
                      <span className="text-text-muted">{d.name}:</span>
                      <span className="font-mono font-semibold text-text-main tabular-nums">
                        {d.value || 0}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text-main">Topic Mastery</h3>
          <span className="text-[11px] font-mono text-text-muted">Local Sheet %</span>
        </div>
        <div className="h-[280px]">
          {radarData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-text-muted border border-dashed border-border-subtle rounded-lg">
              Add topics to your sheet to view mastery radar.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                <PolarGrid stroke="var(--border-subtle)" />
                <PolarAngleAxis
                  dataKey="subject"
                  stroke="var(--text-muted)"
                  tick={{ fontSize: 10 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  stroke="var(--border-subtle)"
                  tick={{ fontSize: 10 }}
                />
                <Radar
                  name="Mastery %"
                  dataKey="A"
                  stroke="var(--brand-primary)"
                  fill="var(--brand-primary)"
                  fillOpacity={0.35}
                />
                <RechartsTooltip contentStyle={TOOLTIP_STYLE} />
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </>
  );
}
