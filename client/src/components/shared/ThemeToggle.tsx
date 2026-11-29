import { useState, useEffect } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';

export function ThemeToggle() {
  const [theme, setTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('theme') || 'system';
    } catch {
      return 'system';
    }
  });

  useEffect(() => {
    const root = window.document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = (currentTheme: string) => {
      const updateDOM = () => {
        root.classList.remove('light', 'dark');
        if (currentTheme === 'system') {
          root.classList.add(mediaQuery.matches ? 'dark' : 'light');
        } else {
          root.classList.add(currentTheme);
        }
        try {
          localStorage.setItem('theme', currentTheme);
        } catch {
          // ignore
        }
      };

      const doc = document as unknown as { startViewTransition?: (cb: () => void) => void };
      if (!doc.startViewTransition) {
        updateDOM();
        return;
      }
      doc.startViewTransition(() => updateDOM());
    };

    applyTheme(theme);

    const handleChange = () => {
      if (theme === 'system') applyTheme('system');
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme]);

  const cycleTheme = () => {
    setTheme((prev) => {
      if (prev === 'light') return 'dark';
      if (prev === 'dark') return 'system';
      return 'light';
    });
  };

  const getIcon = () => {
    if (theme === 'light') return <Sun className="w-4 h-4" />;
    if (theme === 'dark') return <Moon className="w-4 h-4" />;
    return <Monitor className="w-4 h-4" />;
  };

  const getLabel = () => {
    if (theme === 'light') return 'Light';
    if (theme === 'dark') return 'Dark';
    return 'System';
  };

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className="btn-secondary px-2.5 py-1.5 text-xs"
      title={`Theme: ${getLabel()}. Click to switch.`}
      aria-label={`Switch theme (current: ${getLabel()})`}
    >
      {getIcon()}
      <span className="font-medium hidden sm:inline min-w-[42px] text-left">{getLabel()}</span>
    </button>
  );
}
