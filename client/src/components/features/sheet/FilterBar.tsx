import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useUIStore } from '../../../store/useUIStore';
import { AlignJustify, Rows3, X } from 'lucide-react';

const PLATFORM_OPTIONS = [
  { value: 'leetcode', label: 'LeetCode' },
  { value: 'gfg', label: 'GeeksforGeeks' },
  { value: 'codeforces', label: 'Codeforces' },
  { value: 'atcoder', label: 'AtCoder' },
  { value: 'codechef', label: 'CodeChef' },
  { value: 'codestudio', label: 'CodeStudio / Code360' },
  { value: 'hackerrank', label: 'HackerRank' },
  { value: 'interviewbit', label: 'InterviewBit' },
  { value: 'ninjas', label: 'Coding Ninjas' },
  { value: 'other', label: 'Other' },
];

const QUICK_PATTERNS = [
  'Two Pointers',
  'Sliding Window',
  'Binary Search',
  'DP',
  'Graph',
  'Trees',
];

export const FilterBar = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { density, setDensity } = useUIStore();

  const [difficulty, setDifficulty] = useState(searchParams.get('difficulty') || '');
  const [platform, setPlatform] = useState(searchParams.get('platform') || '');
  const [status, setStatus] = useState(searchParams.get('isSolved') || '');
  const [starred, setStarred] = useState(searchParams.get('isStarred') || '');
  const [pattern, setPattern] = useState(searchParams.get('pattern') || '');

  useEffect(() => {
    setDifficulty(searchParams.get('difficulty') || '');
    setPlatform(searchParams.get('platform') || '');
    setStatus(searchParams.get('isSolved') || '');
    setStarred(searchParams.get('isStarred') || '');
    setPattern(searchParams.get('pattern') || '');
  }, [searchParams]);

  const updateFilters = (key: string, value: string) => {
    const newParams = new URLSearchParams(searchParams);
    if (value) {
      newParams.set(key, value);
    } else {
      newParams.delete(key);
    }
    setSearchParams(newParams);
  };

  const clearAll = () => {
    const newParams = new URLSearchParams(searchParams);
    ['difficulty', 'platform', 'isSolved', 'isStarred', 'pattern'].forEach((k) =>
      newParams.delete(k)
    );
    setSearchParams(newParams);
  };

  const hasFilters = Boolean(difficulty || platform || status || starred || pattern);

  return (
    <div className="surface-card p-3.5 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1 min-w-[110px]">
          <label className="text-[10px] text-text-muted font-semibold uppercase tracking-wider">
            Difficulty
          </label>
          <select
            className="input-field py-1.5 px-2.5 text-xs"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              updateFilters('difficulty', e.target.value);
            }}
          >
            <option value="">All</option>
            <option value="Basic">Basic</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-[10px] text-text-muted font-semibold uppercase tracking-wider">
            Platform
          </label>
          <select
            className="input-field py-1.5 px-2.5 text-xs"
            value={platform}
            onChange={(e) => {
              setPlatform(e.target.value);
              updateFilters('platform', e.target.value);
            }}
          >
            <option value="">All Platforms</option>
            {PLATFORM_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[110px]">
          <label className="text-[10px] text-text-muted font-semibold uppercase tracking-wider">
            Status
          </label>
          <select
            className="input-field py-1.5 px-2.5 text-xs"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              updateFilters('isSolved', e.target.value);
            }}
          >
            <option value="">All</option>
            <option value="true">Solved</option>
            <option value="false">Unsolved</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[120px]">
          <label className="text-[10px] text-text-muted font-semibold uppercase tracking-wider">
            Starred
          </label>
          <select
            className="input-field py-1.5 px-2.5 text-xs"
            value={starred}
            onChange={(e) => {
              setStarred(e.target.value);
              updateFilters('isStarred', e.target.value);
            }}
          >
            <option value="">All</option>
            <option value="true">Starred Only</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 flex-1 min-w-[160px]">
          <label className="text-[10px] text-text-muted font-semibold uppercase tracking-wider">
            Pattern
          </label>
          <input
            type="text"
            placeholder="Filter by pattern..."
            value={pattern}
            onChange={(e) => {
              setPattern(e.target.value);
              updateFilters('pattern', e.target.value.trim());
            }}
            className="input-field py-1.5 px-2.5 text-xs"
          />
        </div>

        {/* Density Toggle & Reset */}
        <div className="flex items-center gap-2 ml-auto">
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="btn-ghost text-xs text-danger hover:text-danger px-2 py-1.5"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
          <div
            className="inline-flex rounded-lg border border-border-subtle bg-bg-elevated p-0.5"
            role="group"
            aria-label="Row density"
          >
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                density === 'compact'
                  ? 'bg-bg-surface text-text-main shadow-xs'
                  : 'text-text-muted hover:text-text-main'
              }`}
              title="Compact row density"
            >
              <AlignJustify className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compact</span>
            </button>
            <button
              type="button"
              onClick={() => setDensity('comfortable')}
              className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                density === 'comfortable'
                  ? 'bg-bg-surface text-text-main shadow-xs'
                  : 'text-text-muted hover:text-text-main'
              }`}
              title="Comfortable row density"
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Comfortable</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pattern Quick Chips */}
      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border-subtle/70">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mr-1">
          Patterns:
        </span>
        {QUICK_PATTERNS.map((chip) => {
          const active = pattern.toLowerCase() === chip.toLowerCase();
          return (
            <button
              key={chip}
              type="button"
              onClick={() => {
                const next = active ? '' : chip;
                setPattern(next);
                updateFilters('pattern', next);
              }}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-primary/15 border-brand-primary/40 text-brand-primary'
                  : 'bg-bg-elevated border-border-subtle text-text-muted hover:text-text-main'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>
    </div>
  );
};
