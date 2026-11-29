import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  toUtcDateKey,
  addUtcDays,
  diffUtcDays,
  computeUtcStreaks,
  formatUtcDateLabel,
} from '../utils/date';

describe('utils/date UTC calendar and streak math', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('normalizes ISO timestamps and YYYY-MM-DD strings without local timezone shift', () => {
    expect(toUtcDateKey('2026-03-15')).toBe('2026-03-15');
    expect(toUtcDateKey('2026-03-15T23:59:59.000Z')).toBe('2026-03-15');
    expect(toUtcDateKey(new Date('2026-01-01T00:30:00Z'))).toBe('2026-01-01');
  });

  it('adds and diffs UTC calendar days accurately across month/year boundaries', () => {
    expect(addUtcDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addUtcDays('2024-02-28', 1)).toBe('2024-02-29'); // leap year
    expect(addUtcDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(diffUtcDays('2026-01-01', '2026-01-05')).toBe(4);
  });

  it('computes continuous current and max streaks anchored on UTC today/yesterday', () => {
    vi.setSystemTime(new Date('2026-05-10T02:00:00Z'));

    const heatmap = [
      { date: '2026-05-01', count: 1 },
      { date: '2026-05-02', count: 2 },
      { date: '2026-05-03', count: 1 },
      { date: '2026-05-04', count: 3 },
      // gap
      { date: '2026-05-08', count: 2 },
      { date: '2026-05-09', count: 1 }, // yesterday UTC
    ];

    expect(computeUtcStreaks(heatmap)).toEqual({
      currentStreak: 2,
      maxStreak: 4,
    });
  });

  it('resets currentStreak to 0 when last activity is older than yesterday UTC', () => {
    vi.setSystemTime(new Date('2026-05-10T23:00:00Z'));

    const heatmap = [
      { date: '2026-05-06', count: 2 },
      { date: '2026-05-07', count: 1 },
      { date: '2026-05-08', count: 1 },
    ];

    expect(computeUtcStreaks(heatmap)).toEqual({
      currentStreak: 0,
      maxStreak: 3,
    });
  });

  it('formats UTC date labels deterministically', () => {
    expect(formatUtcDateLabel('2026-05-10')).toBe('May 10, 2026');
  });
});
