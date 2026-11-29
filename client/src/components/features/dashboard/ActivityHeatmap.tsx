import React from 'react';
import CalendarHeatmap from 'react-calendar-heatmap';
import { Activity } from 'lucide-react';
import { formatUtcDateLabel } from '../../../utils/date';
import 'react-calendar-heatmap/dist/styles.css';

interface ActivityHeatmapProps {
  heatmapRange: string;
  heatmapYears: number[];
  handleRangeChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  combinedHeatmap: any[];
  startDate: Date;
  endDate: Date;
  daysDiff: number;
}

export function ActivityHeatmap({
  heatmapRange,
  heatmapYears,
  handleRangeChange,
  combinedHeatmap,
  startDate,
  endDate,
  daysDiff,
}: ActivityHeatmapProps) {
  const totalSubmissions = combinedHeatmap.reduce((acc, d) => acc + (d.count || 0), 0);

  return (
    <div className="surface-card p-5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text-main flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-primary" />
            Cross-Platform Activity
          </h3>
          <p className="text-xs text-text-muted mt-0.5 tabular-nums">
            {totalSubmissions} active submissions across UTC calendar days
          </p>
        </div>
        <select
          value={heatmapRange}
          onChange={handleRangeChange}
          aria-label="Heatmap time range"
          className="input-field w-auto py-1.5 px-3 text-xs"
        >
          <option value="6months">Past 6 Months</option>
          <option value="1year">Past 1 Year</option>
          {heatmapYears.map((y) => (
            <option key={y} value={y.toString()}>
              Year {y}
            </option>
          ))}
        </select>
      </div>

      <div className="w-full text-xs overflow-x-auto bg-bg-elevated/60 p-4 rounded-lg border border-border-subtle">
        <div style={{ width: `${Math.max(320, Math.ceil(daysDiff / 7) * 15 + 40)}px` }}>
          <CalendarHeatmap
            startDate={startDate}
            endDate={endDate}
            values={combinedHeatmap}
            classForValue={(value) => {
              if (!value || value.count === 0) return 'color-empty';
              return `color-scale-${Math.min(value.count, 4)}`;
            }}
            titleForValue={(value) => {
              if (!value || value.count === 0) return 'No activity';
              let text = `${value.count} total on ${formatUtcDateLabel(String(value.date))}`;
              if (value.platforms) {
                const breakdown = Object.entries(value.platforms)
                  .map(([p, c]) => `${c} ${p === 'github' ? 'commits' : 'submissions'} on ${p}`)
                  .join('\n');
                if (breakdown) text += `\n\n${breakdown}`;
              }
              return text;
            }}
          />
        </div>
      </div>
    </div>
  );
}
