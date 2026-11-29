import { useRef, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useLogout, useUser } from '../hooks/useAuth';
import { useReviewStats } from '../hooks/useReview';
import { useEventStream } from '../hooks/useEventStream';
import { AppShellContext, AppShellContextValue } from '../hooks/useAppShell';
import {
  LayoutDashboard,
  BookOpen,
  User,
  LogOut,
  CheckSquare,
  List,
  Users,
  Search,
  Trash2,
  Link as LinkIcon,
  Trophy,
  PanelLeftClose,
  PanelLeftOpen,
  Zap,
  Settings,
  MoreHorizontal,
  X,
  Minimize2,
} from 'lucide-react';
import { ThemeToggle } from '../components/shared/ThemeToggle';
import { useUIStore } from '../store/useUIStore';
import { CommandPalette } from '../components/shared/CommandPalette';
import { NotificationsDropdown } from '../components/shared/NotificationsDropdown';
import { KeyboardShortcutsDialog } from '../components/shared/KeyboardShortcutsDialog';
import { ServerWakingBanner } from '../components/shared/ServerWakingBanner';
import { JobStatusPopover } from '../components/shared/JobStatusPopover';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';

export function AppLayout() {
  const { data: user } = useUser();
  const { data: reviewStats } = useReviewStats();
  const logout = useLogout();
  const location = useLocation();
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const {
    isSidebarCollapsed,
    toggleSidebar,
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    zenMode,
    setZenMode,
  } = useUIStore();

  const [showShortcutsDialog, setShowShortcutsDialog] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  useKeyboardShortcuts(setShowShortcutsDialog);
  useEventStream(Boolean(user));

  const dueCount = reviewStats?.dueCount ?? 0;

  const navGroups = [
    {
      label: 'Daily Loop',
      items: [
        { name: 'Dashboard', path: '/app/dashboard', icon: LayoutDashboard },
        { name: 'Practice', path: '/app/practice', icon: Zap },
        { name: 'Review', path: '/app/review', icon: CheckSquare, badge: dueCount > 0 ? dueCount : undefined },
      ],
    },
    {
      label: 'Curriculum & Compete',
      items: [
        { name: 'Sheets', path: '/app/sheet', icon: List },
        { name: 'Discover', path: '/app/discover', icon: Search },
        { name: 'Contests', path: '/app/contests', icon: Trophy },
        { name: 'Groups', path: '/app/groups', icon: Users },
      ],
    },
    {
      label: 'Account & System',
      items: [
        { name: 'Integrations', path: '/app/integrations', icon: LinkIcon },
        { name: 'Settings', path: '/app/settings', icon: Settings },
        { name: 'Trash', path: '/app/trash', icon: Trash2 },
      ],
    },
  ];

  const mobileTabs = [
    { name: 'Dashboard', path: '/app/dashboard', icon: LayoutDashboard },
    { name: 'Sheets', path: '/app/sheet', icon: List },
    { name: 'Practice', path: '/app/practice', icon: Zap },
    { name: 'Review', path: '/app/review', icon: CheckSquare, badge: dueCount > 0 ? dueCount : undefined },
  ];

  const shellContextValue: AppShellContextValue = { mainScrollRef };

  return (
    <AppShellContext.Provider value={shellContextValue}>
      <div className="h-screen h-[100dvh] flex bg-bg-canvas text-text-main overflow-hidden">
        {/* Desktop Sidebar */}
        {!zenMode && (
          <aside
            className={`h-screen h-[100dvh] sticky top-0 flex-col shrink-0 border-r border-border-subtle bg-bg-surface transition-[width] duration-150 ease-out z-20 overflow-hidden select-none hidden md:flex ${
              isSidebarCollapsed ? 'w-[60px]' : 'w-56'
            }`}
          >
            {/* Brand Header */}
            <div className="h-14 shrink-0 border-b border-border-subtle flex items-center px-2.5 overflow-hidden">
              {!isSidebarCollapsed ? (
                <div className="flex items-center justify-between w-full min-w-0">
                  <Link
                    to="/app/dashboard"
                    className="flex items-center gap-2 font-bold text-base text-text-main min-w-0"
                  >
                    <div className="w-8 h-8 rounded-lg bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4 text-brand-primary" />
                    </div>
                    <span className="truncate tracking-tight font-bold">AlgoForge</span>
                  </Link>
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    className="btn-icon shrink-0"
                    title="Collapse sidebar (Ctrl+B)"
                    aria-label="Collapse sidebar"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="group relative w-9 h-9 flex items-center justify-center rounded-lg hover:bg-bg-elevated transition-colors cursor-pointer mx-auto"
                  title="Expand sidebar (Ctrl+B)"
                  aria-label="Expand sidebar"
                >
                  <BookOpen className="w-4 h-4 text-brand-primary group-hover:opacity-0 transition-opacity" />
                  <PanelLeftOpen className="w-4 h-4 text-brand-primary absolute opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
            </div>

            {/* 3-Group Sidebar Navigation */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-3 space-y-5">
              {navGroups.map((group) => (
                <div key={group.label} className="px-2">
                  {!isSidebarCollapsed ? (
                    <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      {group.label}
                    </div>
                  ) : (
                    <div className="my-1 border-t border-border-subtle mx-2" />
                  )}
                  <nav className="space-y-0.5" aria-label={group.label}>
                    {group.items.map((item) => {
                      const isActive = location.pathname.startsWith(item.path);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.name}
                          to={item.path}
                          title={isSidebarCollapsed ? item.name : undefined}
                          className={`flex items-center h-9 rounded-lg text-sm transition-colors whitespace-nowrap relative ${
                            isActive
                              ? 'bg-brand-primary/12 text-brand-primary font-semibold'
                              : 'text-text-muted hover:bg-bg-elevated hover:text-text-main font-medium'
                          }`}
                        >
                          <div className="w-10 h-9 shrink-0 flex items-center justify-center">
                            <Icon className="w-4 h-4 shrink-0" />
                          </div>
                          {!isSidebarCollapsed && (
                            <span className="truncate flex-1 pr-2">{item.name}</span>
                          )}
                          {item.badge !== undefined && (
                            <span
                              className={`${
                                isSidebarCollapsed
                                  ? 'absolute top-1 right-1 px-1 min-w-[14px] h-3.5 text-[9px]'
                                  : 'mr-2 px-1.5 py-0.5 text-[10px]'
                              } rounded-full bg-brand-primary text-white font-mono font-semibold tabular-nums flex items-center justify-center`}
                            >
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              ))}
            </div>

            {/* User Footer */}
            <div className="h-16 shrink-0 border-t border-border-subtle flex items-center px-2.5">
              {!isSidebarCollapsed ? (
                <div className="flex items-center justify-between w-full min-w-0 gap-2">
                  <Link
                    to="/app/profile"
                    className="flex items-center gap-2.5 flex-1 min-w-0 group"
                    title="View profile"
                  >
                    {user?.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name || 'User'}
                        className="w-8 h-8 rounded-full border border-border-subtle object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center font-semibold text-xs border border-brand-primary/30 shrink-0">
                        {user?.name?.charAt(0).toUpperCase() || 'U'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-text-main truncate group-hover:text-brand-primary transition-colors">
                        {user?.name || 'User'}
                      </p>
                      <p className="text-[11px] font-mono text-text-muted truncate">
                        @{user?.username || 'user'}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => logout.mutate()}
                    className="btn-danger shrink-0"
                    title="Logout"
                    aria-label="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 w-full">
                  <Link
                    to="/app/profile"
                    title={user?.name || 'Profile'}
                    className="w-8 h-8 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center font-semibold text-xs border border-brand-primary/30"
                  >
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </Link>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 h-screen h-[100dvh] overflow-hidden relative">
          {!zenMode && (
            <header className="h-14 shrink-0 bg-bg-surface/95 border-b border-border-subtle flex items-center justify-between px-4 md:px-6 z-10">
              <div className="flex items-center gap-3 min-w-0">
                <Link
                  to="/app/dashboard"
                  className="md:hidden flex items-center gap-2 font-bold text-sm text-text-main"
                >
                  <BookOpen className="w-4 h-4 text-brand-primary" />
                  <span>AlgoForge</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(true)}
                  className="flex items-center gap-2 text-xs text-text-muted bg-bg-elevated border border-border-subtle px-3 py-1.5 rounded-lg hover:border-border-strong transition-colors w-44 sm:w-64 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Search or jump...</span>
                  <kbd className="ml-auto text-[10px] font-mono bg-bg-surface border border-border-subtle px-1.5 py-0.5 rounded hidden sm:inline">
                    ⌘K
                  </kbd>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <JobStatusPopover />
                <NotificationsDropdown />
                <ThemeToggle />
              </div>
            </header>
          )}

          <ServerWakingBanner />

          {zenMode && (
            <button
              type="button"
              onClick={() => setZenMode(false)}
              className="fixed top-3 right-4 z-40 btn-secondary text-xs shadow-md"
              title="Exit Zen Focus Mode (F)"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Zen Mode
            </button>
          )}

          {/* Single Scroll Container */}
          <main
            ref={mainScrollRef}
            className="flex-1 min-h-0 overflow-y-auto bg-bg-canvas px-4 py-5 md:px-6 lg:px-8 pb-24 md:pb-8"
          >
            <div className="max-w-7xl mx-auto">
              <Outlet context={shellContextValue} />
            </div>
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        {!zenMode && (
          <nav
            className="md:hidden fixed bottom-0 left-0 right-0 bg-bg-surface border-t border-border-subtle flex justify-around items-center h-16 px-1 z-40"
            aria-label="Mobile navigation"
          >
            {mobileTabs.map((item) => {
              const isActive = location.pathname.startsWith(item.path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  className={`relative flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors ${
                    isActive ? 'text-brand-primary' : 'text-text-muted hover:text-text-main'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{item.name}</span>
                  {item.badge !== undefined && (
                    <span className="absolute top-2 right-4 px-1 min-w-[14px] h-3.5 rounded-full bg-brand-primary text-white text-[9px] font-mono flex items-center justify-center tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMobileMoreOpen(true)}
              className="flex flex-col items-center justify-center flex-1 h-full gap-1 text-text-muted hover:text-text-main cursor-pointer"
              aria-label="More navigation options"
            >
              <MoreHorizontal className="w-4 h-4" />
              <span className="text-[10px] font-medium">More</span>
            </button>
          </nav>
        )}

        {/* Mobile More Drawer */}
        {isMobileMoreOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex justify-end">
            <div
              className="absolute inset-0 bg-black/60"
              onClick={() => setIsMobileMoreOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-72 max-w-[85vw] bg-bg-surface border-l border-border-subtle h-full flex flex-col p-4 z-10 animate-fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
                <span className="text-sm font-semibold text-text-main">Navigation</span>
                <button
                  type="button"
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="btn-icon"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto py-3 space-y-4">
                {navGroups.map((group) => (
                  <div key={group.label} className="space-y-1">
                    <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname.startsWith(item.path);
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setIsMobileMoreOpen(false)}
                          className={`flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm ${
                            isActive
                              ? 'bg-brand-primary/12 text-brand-primary font-semibold'
                              : 'text-text-muted hover:bg-bg-elevated hover:text-text-main'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
                <Link
                  to="/app/profile"
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="flex items-center gap-2 text-sm text-text-main font-medium"
                >
                  <User className="w-4 h-4 text-brand-primary" />
                  <span>{user?.name || 'Profile'}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    logout.mutate();
                  }}
                  className="btn-danger flex items-center gap-1 text-xs"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </div>
          </div>
        )}

        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
        />
        <KeyboardShortcutsDialog
          isOpen={showShortcutsDialog}
          onClose={() => setShowShortcutsDialog(false)}
        />
      </div>
    </AppShellContext.Provider>
  );
}

export default AppLayout;
