import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Hash,
  FolderOpen,
  BookOpen,
  CornerDownLeft,
  LayoutDashboard,
  List,
  Zap,
  CheckSquare,
  Trophy,
  Users,
  Link as LinkIcon,
  Settings,
  Trash2,
  User,
  RefreshCw,
  Plus,
  Sparkles,
  Maximize2,
  SlidersHorizontal,
  Play,
} from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useTopics } from '../../hooks/useTopics';
import { useSyncIntegrations } from '../../hooks/useIntegrations';
import { Topic, SubTopic, Question } from '@algoforge/shared';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

type CommandItem =
  | {
      kind: 'entity';
      type: 'topic' | 'subtopic' | 'question';
      id: string;
      title: string;
      subtitle: string;
      isSolved?: boolean;
    }
  | {
      kind: 'route';
      id: string;
      title: string;
      subtitle: string;
      path: string;
      icon: typeof LayoutDashboard;
    }
  | {
      kind: 'action';
      id: string;
      title: string;
      subtitle: string;
      icon: typeof RefreshCw;
      run: () => void;
    };

const ROUTE_ITEMS: Array<Omit<Extract<CommandItem, { kind: 'route' }>, 'kind'>> = [
  { id: 'route-dashboard', title: 'Dashboard', subtitle: 'Analytics & AI Coach', path: '/app/dashboard', icon: LayoutDashboard },
  { id: 'route-sheet', title: 'Sheets Workbench', subtitle: 'DSA Curriculum & Tracking', path: '/app/sheet', icon: List },
  { id: 'route-practice', title: 'Practice Studio', subtitle: 'Focused problem solving', path: '/app/practice', icon: Zap },
  { id: 'route-review', title: 'Spaced Repetition Review', subtitle: 'SM-2 due queue', path: '/app/review', icon: CheckSquare },
  { id: 'route-contests', title: 'Contests', subtitle: 'Calendar & Ratings', path: '/app/contests', icon: Trophy },
  { id: 'route-discover', title: 'Discover Sheets', subtitle: 'Community marketplace', path: '/app/discover', icon: Search },
  { id: 'route-groups', title: 'Study Groups & Rooms', subtitle: 'Leaderboards & mock sprints', path: '/app/groups', icon: Users },
  { id: 'route-integrations', title: 'Integrations', subtitle: 'LeetCode, Codeforces, GitHub', path: '/app/integrations', icon: LinkIcon },
  { id: 'route-settings', title: 'Settings', subtitle: 'Preferences, account & export', path: '/app/settings', icon: Settings },
  { id: 'route-trash', title: 'Trash', subtitle: 'Restore deleted items', path: '/app/trash', icon: Trash2 },
  { id: 'route-profile', title: 'Profile', subtitle: 'Public portfolio & bio', path: '/app/profile', icon: User },
];

export const CommandPalette = ({ isOpen, onClose }: CommandPaletteProps) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { data: topics = [] } = useTopics();
  const setNavigationTarget = useUIStore((state) => state.setNavigationTarget);
  const toggleZenMode = useUIStore((state) => state.toggleZenMode);
  const toggleDensity = useUIStore((state) => state.toggleDensity);
  const density = useUIStore((state) => state.density);
  const { startSync } = useSyncIntegrations();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const actionItems = useMemo<CommandItem[]>(
    () => [
      {
        kind: 'action',
        id: 'action-sync',
        title: 'Sync Platforms',
        subtitle: 'Queue background sync across linked profiles',
        icon: RefreshCw,
        run: () => startSync(),
      },
      {
        kind: 'action',
        id: 'action-new-topic',
        title: 'New Topic',
        subtitle: 'Create a topic on Sheet Workbench',
        icon: Plus,
        run: () => {
          navigate('/app/sheet');
          setTimeout(() => window.dispatchEvent(new CustomEvent('open-add-topic-modal')), 120);
        },
      },
      {
        kind: 'action',
        id: 'action-ai-copilot',
        title: 'Open AI Sheet Copilot',
        subtitle: 'Plan curriculum edits or prune solved problems',
        icon: Sparkles,
        run: () => {
          navigate('/app/sheet');
          setTimeout(() => window.dispatchEvent(new CustomEvent('open-sheet-agent-drawer')), 120);
        },
      },
      {
        kind: 'action',
        id: 'action-zen',
        title: 'Toggle Zen Mode',
        subtitle: 'Hide navigation chrome for focused practice',
        icon: Maximize2,
        run: () => toggleZenMode(),
      },
      {
        kind: 'action',
        id: 'action-density',
        title: `Switch Row Density (current: ${density})`,
        subtitle: 'Toggle Compact / Comfortable table spacing',
        icon: SlidersHorizontal,
        run: () => toggleDensity(),
      },
    ],
    [startSync, navigate, toggleZenMode, toggleDensity, density]
  );

  const entityItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];
    topics.forEach((topic: Topic) => {
      items.push({
        kind: 'entity',
        type: 'topic',
        id: topic.id,
        title: topic.title,
        subtitle: 'Topic',
      });

      topic.subTopics?.forEach((st: SubTopic) => {
        items.push({
          kind: 'entity',
          type: 'subtopic',
          id: st.id,
          title: st.title,
          subtitle: `Sub-topic · ${topic.title}`,
        });

        st.questions?.forEach((q: Question) => {
          items.push({
            kind: 'entity',
            type: 'question',
            id: q.id,
            title: q.title,
            subtitle: `${st.title} · ${q.difficulty || 'Medium'}`,
            isSolved: q.isSolved,
          });
        });
      });

      topic.questions?.forEach((q: Question) => {
        items.push({
          kind: 'entity',
          type: 'question',
          id: q.id,
          title: q.title,
          subtitle: `${topic.title} · ${q.difficulty || 'Medium'}`,
          isSolved: q.isSolved,
        });
      });
    });
    return items;
  }, [topics]);

  const routeItems = useMemo<CommandItem[]>(
    () => ROUTE_ITEMS.map((r) => ({ kind: 'route', ...r })),
    []
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...actionItems, ...routeItems.slice(0, 6)];
    }

    const matches = (item: CommandItem) =>
      item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);

    return [
      ...entityItems.filter(matches).slice(0, 8),
      ...actionItems.filter(matches),
      ...routeItems.filter(matches),
    ].slice(0, 12);
  }, [query, entityItems, actionItems, routeItems]);

  const handleSelect = useCallback(
    (item: CommandItem, openInPractice = false) => {
      if (item.kind === 'route') {
        navigate(item.path);
        onClose();
        return;
      }

      if (item.kind === 'action') {
        item.run();
        onClose();
        return;
      }

      if (item.type === 'question' && openInPractice) {
        navigate(`/app/practice/${item.id}`);
        onClose();
        return;
      }

      setNavigationTarget(item.id);
      navigate(`/app/sheet?focus=${encodeURIComponent(item.id)}`);

      setTimeout(() => {
        const element = document.getElementById(item.id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          element.classList.add('animate-glow');
          setTimeout(() => {
            element.classList.remove('animate-glow');
          }, 1600);
        }
      }, 150);

      onClose();
    },
    [navigate, setNavigationTarget, onClose]
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(visibleItems.length, 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(
          (prev) => (prev - 1 + visibleItems.length) % Math.max(visibleItems.length, 1)
        );
      } else if (e.key === 'Enter' && visibleItems[selectedIndex]) {
        e.preventDefault();
        handleSelect(visibleItems[selectedIndex], e.shiftKey);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, visibleItems, selectedIndex, onClose, handleSelect]);

  if (!isOpen) return null;

  const modalRoot = document.getElementById('modal-root') || document.body;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="absolute inset-0 bg-black/65" onClick={onClose} aria-hidden="true" />

      <div className="relative w-full max-w-xl mx-4 bg-bg-surface border border-border-strong rounded-xl overflow-hidden shadow-2xl animate-scale-in">
        <div className="flex items-center px-4 py-3 border-b border-border-subtle">
          <Search className="w-4 h-4 text-text-muted mr-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            className="flex-1 bg-transparent border-none outline-none text-sm text-text-main placeholder:text-text-muted"
            placeholder="Search problems, topics, pages, or commands..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <kbd className="px-1.5 py-0.5 bg-bg-elevated border border-border-subtle rounded text-[10px] text-text-muted font-mono">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {visibleItems.length > 0 ? (
            <div className="space-y-0.5">
              {visibleItems.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const IconComponent =
                  item.kind === 'entity'
                    ? item.type === 'topic'
                      ? BookOpen
                      : item.type === 'subtopic'
                        ? FolderOpen
                        : Hash
                    : item.icon;

                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-brand-primary text-white'
                        : 'hover:bg-bg-elevated text-text-main'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelect(item)}
                      className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <IconComponent
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? 'text-white'
                            : item.kind === 'action'
                              ? 'text-brand-ai'
                              : 'text-text-muted'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            isSelected
                              ? 'text-white'
                              : item.kind === 'entity' && item.isSolved
                                ? 'text-text-muted line-through'
                                : 'text-text-main'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p
                          className={`text-[11px] truncate ${
                            isSelected ? 'text-white/80' : 'text-text-muted'
                          }`}
                        >
                          {item.subtitle}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {item.kind === 'entity' && item.type === 'question' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelect(item, true);
                          }}
                          title="Open in Practice Studio (Shift+Enter)"
                          className={`px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                            isSelected
                              ? 'bg-white/20 text-white hover:bg-white/30'
                              : 'bg-bg-elevated text-text-muted hover:text-brand-primary border border-border-subtle'
                          }`}
                        >
                          <Play className="w-2.5 h-2.5" />
                          Practice
                        </button>
                      )}
                      {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-white/80" />}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-text-muted text-sm">
              No matching problems, routes, or actions found.
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-bg-elevated border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 bg-bg-surface border border-border-subtle rounded font-mono text-[10px]">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 bg-bg-surface border border-border-subtle rounded font-mono text-[10px]">
                ↵
              </kbd>
              Open
            </span>
            <span className="hidden sm:flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 bg-bg-surface border border-border-subtle rounded font-mono text-[10px]">
                ⇧↵
              </kbd>
              Practice
            </span>
          </div>
          <span className="font-mono text-[10px] tabular-nums">
            {entityItems.filter((i) => i.kind === 'entity' && i.type === 'question').length} problems
          </span>
        </div>
      </div>
    </div>,
    modalRoot
  );
};
