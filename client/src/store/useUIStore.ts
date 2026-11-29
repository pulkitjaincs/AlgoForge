import { create } from 'zustand';

export type DensityMode = 'compact' | 'comfortable';

export interface SyncProgressState {
  isSyncing: boolean;
  percent: number;
  message: string;
  isComplete: boolean;
  error: string | null;
  jobId: string | null;
}

export interface UIState {
  navigationTarget: string | null;
  isCommandPaletteOpen: boolean;
  isSidebarCollapsed: boolean;
  density: DensityMode;
  zenMode: boolean;
  syncState: SyncProgressState;
  setNavigationTarget: (id: string | null) => void;
  setCommandPaletteOpen: (isOpen: boolean) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setDensity: (density: DensityMode) => void;
  toggleDensity: () => void;
  setZenMode: (zen: boolean) => void;
  toggleZenMode: () => void;
  setSyncState: (
    updater:
      | Partial<SyncProgressState>
      | ((prev: SyncProgressState) => SyncProgressState)
  ) => void;
}

const getInitialBool = (key: string, fallback = false): boolean => {
  if (typeof window === 'undefined') return fallback;
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return fallback;
  }
};

const getInitialDensity = (): DensityMode => {
  if (typeof window === 'undefined') return 'comfortable';
  try {
    const val = localStorage.getItem('algoforge_density');
    return val === 'compact' || val === 'comfortable' ? val : 'comfortable';
  } catch {
    return 'comfortable';
  }
};

const INITIAL_SYNC_STATE: SyncProgressState = {
  isSyncing: false,
  percent: 0,
  message: '',
  isComplete: false,
  error: null,
  jobId: null,
};

export const useUIStore = create<UIState>()((set) => ({
  navigationTarget: null,
  isCommandPaletteOpen: false,
  isSidebarCollapsed: getInitialBool('algoforge_sidebar_collapsed', false),
  density: getInitialDensity(),
  zenMode: false,
  syncState: INITIAL_SYNC_STATE,

  setNavigationTarget: (id: string | null) => set({ navigationTarget: id }),
  setCommandPaletteOpen: (isOpen: boolean) => set({ isCommandPaletteOpen: isOpen }),

  toggleSidebar: () =>
    set((state) => {
      const next = !state.isSidebarCollapsed;
      try {
        localStorage.setItem('algoforge_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return { isSidebarCollapsed: next };
    }),

  setSidebarCollapsed: (collapsed: boolean) => {
    try {
      localStorage.setItem('algoforge_sidebar_collapsed', String(collapsed));
    } catch {
      // ignore storage errors
    }
    set({ isSidebarCollapsed: collapsed });
  },

  setDensity: (density: DensityMode) => {
    try {
      localStorage.setItem('algoforge_density', density);
    } catch {
      // ignore storage errors
    }
    set({ density });
  },

  toggleDensity: () =>
    set((state) => {
      const next: DensityMode = state.density === 'compact' ? 'comfortable' : 'compact';
      try {
        localStorage.setItem('algoforge_density', next);
      } catch {
        // ignore storage errors
      }
      return { density: next };
    }),

  setZenMode: (zen: boolean) => set({ zenMode: zen }),
  toggleZenMode: () => set((state) => ({ zenMode: !state.zenMode })),

  setSyncState: (updater) =>
    set((state) => ({
      syncState:
        typeof updater === 'function'
          ? updater(state.syncState)
          : { ...state.syncState, ...updater },
    })),
}));
