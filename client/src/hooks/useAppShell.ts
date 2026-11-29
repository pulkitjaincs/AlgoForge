import React, { createContext, useContext } from 'react';

export interface AppShellContextValue {
  mainScrollRef: React.RefObject<HTMLElement | null>;
}

export const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used inside AppLayout');
  }
  return ctx;
}
