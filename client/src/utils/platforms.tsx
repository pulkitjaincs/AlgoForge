import React from 'react';
import {
  SiLeetcode,
  SiCodeforces,
  SiCodechef,
  SiGeeksforgeeks,
  SiHackerrank,
} from 'react-icons/si';
import { Activity, Github, Code2, Terminal, Globe } from 'lucide-react';

export interface PlatformVisualConfig {
  name: string;
  shortName: string;
  icon: React.ReactNode;
  color: string;
  bg: string;
  url: string;
}

export const PLATFORM_CONFIG: Record<string, PlatformVisualConfig> = {
  leetcode: {
    name: 'LeetCode',
    shortName: 'LC',
    icon: <SiLeetcode className="w-4 h-4 text-[#FFA116]" />,
    color: '#FFA116',
    bg: 'bg-[#FFA116]/12',
    url: 'https://leetcode.com/u/',
  },
  codeforces: {
    name: 'Codeforces',
    shortName: 'CF',
    icon: <SiCodeforces className="w-4 h-4 text-[#1F8ACB]" />,
    color: '#1F8ACB',
    bg: 'bg-[#1F8ACB]/12',
    url: 'https://codeforces.com/profile/',
  },
  codechef: {
    name: 'CodeChef',
    shortName: 'CC',
    icon: <SiCodechef className="w-4 h-4 text-[#C27838] dark:text-[#E5A96D]" />,
    color: '#D97706',
    bg: 'bg-amber-500/12',
    url: 'https://www.codechef.com/users/',
  },
  gfg: {
    name: 'GeeksforGeeks',
    shortName: 'GFG',
    icon: <SiGeeksforgeeks className="w-4 h-4 text-[#10B981] dark:text-[#34D399]" />,
    color: '#10B981',
    bg: 'bg-emerald-500/12',
    url: 'https://www.geeksforgeeks.org/user/',
  },
  geeksforgeeks: {
    name: 'GeeksforGeeks',
    shortName: 'GFG',
    icon: <SiGeeksforgeeks className="w-4 h-4 text-[#10B981] dark:text-[#34D399]" />,
    color: '#10B981',
    bg: 'bg-emerald-500/12',
    url: 'https://www.geeksforgeeks.org/user/',
  },
  atcoder: {
    name: 'AtCoder',
    shortName: 'AC',
    icon: <Activity className="w-4 h-4 text-rose-500 dark:text-rose-400" />,
    color: '#F43F5E',
    bg: 'bg-rose-500/12',
    url: 'https://atcoder.jp/users/',
  },
  github: {
    name: 'GitHub',
    shortName: 'GH',
    icon: <Github className="w-4 h-4 text-text-main" />,
    color: 'var(--text-main)',
    bg: 'bg-text-main/10',
    url: 'https://github.com/',
  },
  codestudio: {
    name: 'Code360',
    shortName: 'CS',
    icon: <Code2 className="w-4 h-4 text-orange-500 dark:text-orange-400" />,
    color: '#F97316',
    bg: 'bg-orange-500/12',
    url: 'https://www.naukri.com/code360/profile/',
  },
  ninjas: {
    name: 'Coding Ninjas',
    shortName: 'CN',
    icon: <Code2 className="w-4 h-4 text-orange-500 dark:text-orange-400" />,
    color: '#F97316',
    bg: 'bg-orange-500/12',
    url: 'https://www.naukri.com/code360/profile/',
  },
  hackerrank: {
    name: 'HackerRank',
    shortName: 'HR',
    icon: <SiHackerrank className="w-4 h-4 text-[#00EA64] dark:text-[#2EC866]" />,
    color: '#10B981',
    bg: 'bg-emerald-500/12',
    url: 'https://www.hackerrank.com/profile/',
  },
  interviewbit: {
    name: 'InterviewBit',
    shortName: 'IB',
    icon: <Terminal className="w-4 h-4 text-sky-500 dark:text-sky-400" />,
    color: '#0EA5E9',
    bg: 'bg-sky-500/12',
    url: 'https://www.interviewbit.com/profile/',
  },
  other: {
    name: 'Other',
    shortName: 'WEB',
    icon: <Globe className="w-4 h-4 text-text-muted" />,
    color: '#94A3B8',
    bg: 'bg-bg-elevated',
    url: '#',
  },
};

export function getPlatformConfig(platform?: string | null): PlatformVisualConfig {
  const key = (platform || 'other').toLowerCase().trim();
  return PLATFORM_CONFIG[key] || PLATFORM_CONFIG.other;
}

export const getPlatformLabel = (platform: string, rating: number, tier?: string) => {
  if (platform === 'leetcode' && tier) {
    return { label: tier, color: tier.toLowerCase() === 'guardian' ? '#ef4444' : '#10b981' };
  }
  if (!rating || rating <= 0) return null;
  switch (platform) {
    case 'codeforces':
      if (rating < 1200) return { label: 'Newbie', color: '#94a3b8' };
      if (rating < 1400) return { label: 'Pupil', color: '#22c55e' };
      if (rating < 1600) return { label: 'Specialist', color: '#06b6d4' };
      if (rating < 1900) return { label: 'Expert', color: '#3b82f6' };
      if (rating < 2100) return { label: 'Candidate Master', color: '#c084fc' };
      if (rating < 2300) return { label: 'Master', color: '#f59e0b' };
      if (rating < 2400) return { label: 'Int. Master', color: '#f97316' };
      if (rating < 2600) return { label: 'Grandmaster', color: '#ef4444' };
      if (rating < 3000) return { label: 'Int. Grandmaster', color: '#ef4444' };
      return { label: 'Legendary GM', color: '#dc2626' };
    case 'codechef':
      if (rating < 1400) return { label: '1★', color: '#94a3b8' };
      if (rating < 1600) return { label: '2★', color: '#22c55e' };
      if (rating < 1800) return { label: '3★', color: '#3b82f6' };
      if (rating < 2000) return { label: '4★', color: '#a855f7' };
      if (rating < 2200) return { label: '5★', color: '#eab308' };
      if (rating < 2500) return { label: '6★', color: '#f97316' };
      return { label: '7★', color: '#ef4444' };
    case 'leetcode':
      if (rating >= 2150) return { label: 'Guardian', color: '#ef4444' };
      if (rating >= 1850) return { label: 'Knight', color: '#10b981' };
      return null;
    default:
      return null;
  }
};
