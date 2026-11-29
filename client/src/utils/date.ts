const MS_PER_DAY = 86_400_000;

/**
 * Convert a Date or ISO/YYYY-MM-DD string into a UTC calendar date key (`YYYY-MM-DD`).
 */
export function toUtcDateKey(input: Date | string): string {
  if (typeof input === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(input.trim());
    if (match) return match[1];
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parse a `YYYY-MM-DD` string into a Date anchored at 00:00:00 UTC.
 */
export function parseUtcDateKey(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function todayUtcDateKey(): string {
  return toUtcDateKey(new Date());
}

export function addUtcDays(dateStr: string, days: number): string {
  const base = parseUtcDateKey(dateStr);
  return toUtcDateKey(new Date(base.getTime() + days * MS_PER_DAY));
}

export function diffUtcDays(startDateStr: string, endDateStr: string): number {
  const start = parseUtcDateKey(startDateStr).getTime();
  const end = parseUtcDateKey(endDateStr).getTime();
  return Math.round((end - start) / MS_PER_DAY);
}

/**
 * Compute continuous current streak and longest streak strictly in UTC calendar days.
 */
export function computeUtcStreaks(
  heatmap: Array<{ date: string; count: number }>
): { currentStreak: number; maxStreak: number } {
  const activeDates = new Set<string>();
  for (const item of heatmap) {
    if ((item.count || 0) > 0 && item.date) {
      const key = toUtcDateKey(item.date);
      if (key) activeDates.add(key);
    }
  }

  if (activeDates.size === 0) {
    return { currentStreak: 0, maxStreak: 0 };
  }

  const sorted = Array.from(activeDates).sort();
  let maxStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (diffUtcDays(sorted[i - 1], sorted[i]) === 1) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else {
      run = 1;
    }
  }

  const today = todayUtcDateKey();
  const yesterday = addUtcDays(today, -1);
  let cursor = activeDates.has(today) ? today : activeDates.has(yesterday) ? yesterday : '';
  let currentStreak = 0;

  while (cursor && activeDates.has(cursor)) {
    currentStreak += 1;
    cursor = addUtcDays(cursor, -1);
  }

  return { currentStreak, maxStreak };
}

export function formatUtcDateLabel(dateStr: string): string {
  const d = parseUtcDateKey(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRelativeTime(input?: Date | string | null): string {
  if (!input) return 'Never';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return 'Never';

  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 2592000) return `${Math.floor(diffSec / 86400)}d ago`;
  return d.toLocaleDateString();
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
