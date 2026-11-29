import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useUIStore } from '../store/useUIStore';

export const useKeyboardShortcuts = (setShowShortcutsDialog: (show: boolean) => void) => {
  const {
    toggleSidebar,
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    toggleZenMode,
  } = useUIStore();
  const location = useLocation();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isInputFocused =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      const hasModifier = e.ctrlKey || e.metaKey || e.altKey;

      // Ctrl/Cmd + B: Toggle sidebar
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'b') {
        if (!isInputFocused) {
          e.preventDefault();
          toggleSidebar();
        }
        return;
      }

      // Ctrl/Cmd + K: Command palette
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!isCommandPaletteOpen);
        return;
      }

      // Never trigger single-key shortcuts inside inputs or with modifier keys (e.g. Ctrl+T, Ctrl+N)
      if (isInputFocused || hasModifier) return;

      // Shift + ? : Show shortcuts dialog
      if (e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setShowShortcutsDialog(true);
        return;
      }

      // F: Toggle Zen Focus Mode on Practice or Review
      if (
        e.key.toLowerCase() === 'f' &&
        (location.pathname.startsWith('/app/practice') ||
          location.pathname.startsWith('/app/review'))
      ) {
        e.preventDefault();
        toggleZenMode();
        return;
      }

      // N: Add Question (only on sheet page)
      if (e.key.toLowerCase() === 'n' && location.pathname === '/app/sheet') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-add-question-modal'));
        return;
      }

      // T: Add Topic (only on sheet page)
      if (e.key.toLowerCase() === 't' && location.pathname === '/app/sheet') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-add-topic-modal'));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    toggleSidebar,
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    toggleZenMode,
    location.pathname,
    setShowShortcutsDialog,
  ]);
};
