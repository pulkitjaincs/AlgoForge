import { useState } from 'react';
import { useSocraticHint } from '../../../hooks/useAI';
import { SocraticHintResponse } from '@algoforge/shared';
import {
  Sparkles,
  HelpCircle,
  AlertTriangle,
  ShieldCheck,
  Send,
  Loader2,
  Code2,
} from 'lucide-react';

interface SocraticHintDrawerProps {
  questionId: string;
  questionTitle: string;
  userCode?: string;
  language?: string;
  defaultOpen?: boolean;
  onHintUsed?: (level: 1 | 2 | 3) => void;
}

export function SocraticHintDrawer({
  questionId,
  questionTitle,
  userCode: externalCode,
  language,
  defaultOpen = false,
  onHintUsed,
}: SocraticHintDrawerProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [selectedLevel, setSelectedLevel] = useState<1 | 2 | 3>(1);
  const [localCode, setLocalCode] = useState('');
  const [approach, setApproach] = useState('');
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [history, setHistory] = useState<SocraticHintResponse[]>([]);

  const hintMutation = useSocraticHint();
  const effectiveCode = (externalCode ?? localCode).trim();

  const handleFetchHint = (level: 1 | 2 | 3) => {
    setSelectedLevel(level);
    hintMutation.mutate(
      {
        questionId,
        level,
        hintLevel: level,
        userCode: effectiveCode || undefined,
        currentApproach: approach.trim() || undefined,
        language: language || undefined,
        sessionId,
      },
      {
        onSuccess: (res) => {
          if (res.sessionId) setSessionId(res.sessionId);
          setHistory((prev) => [...prev, res]);
          onHintUsed?.(level);
        },
      }
    );
  };

  return (
    <div className="surface-card border-brand-ai/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full p-4 bg-brand-ai/8 flex items-center justify-between text-left border-b border-border-subtle cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-brand-ai/15 text-brand-ai shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-text-main truncate">
              Socratic AI Copilot · {questionTitle}
            </h4>
            <p className="text-xs text-text-muted">
              Tiered guidance grounded in your live approach & code
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-brand-ai px-2.5 py-1 rounded-md bg-brand-ai/12 border border-brand-ai/25 shrink-0">
          {isOpen ? 'Close' : 'Open'}
        </span>
      </button>

      {isOpen && (
        <div className="p-4 space-y-4 animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { level: 1 as const, name: '1. Concept & Invariant', icon: HelpCircle },
              { level: 2 as const, name: '2. Big-O & Edge Cases', icon: AlertTriangle },
              { level: 3 as const, name: '3. Counter Example', icon: ShieldCheck },
            ].map(({ level, name, icon: Icon }) => (
              <button
                key={level}
                type="button"
                onClick={() => handleFetchHint(level)}
                disabled={hintMutation.isPending}
                className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  selectedLevel === level && history.length > 0
                    ? 'border-brand-ai bg-brand-ai/12 text-brand-ai'
                    : 'border-border-subtle bg-bg-elevated text-text-muted hover:text-text-main hover:border-border-strong'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{name}</span>
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="input-label">Your Approach / Stuck Point (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Trying sliding window but shrink condition misses negatives..."
                value={approach}
                onChange={(e) => setApproach(e.target.value)}
                className="input-field text-xs"
              />
            </div>

            {externalCode === undefined ? (
              <div>
                <label className="input-label flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5" />
                  Code Snippet (Optional)
                </label>
                <textarea
                  rows={4}
                  placeholder="Paste your draft code for targeted Socratic feedback..."
                  value={localCode}
                  onChange={(e) => setLocalCode(e.target.value)}
                  className="input-field font-mono text-xs resize-y"
                />
              </div>
            ) : (
              <div className="text-[11px] font-mono text-text-muted flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-brand-ai" />
                <span>
                  {effectiveCode
                    ? `Scratchpad code attached (${effectiveCode.split('\n').length} lines${language ? ` · ${language}` : ''})`
                    : 'Write code in scratchpad to attach automatically'}
                </span>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => handleFetchHint(selectedLevel)}
              disabled={hintMutation.isPending}
              className="btn-ai text-xs"
            >
              {hintMutation.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Reasoning Hint...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Generate Level {selectedLevel} Hint
                </>
              )}
            </button>
          </div>

          {history.length > 0 && (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {history.map((hint, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-bg-elevated border border-brand-ai/30 space-y-2.5 animate-fade-in"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-brand-ai/15 text-brand-ai border border-brand-ai/30">
                      Level {hint.hintLevel}: {hint.levelName.replace(/_/g, ' ')}
                    </span>
                    {hint.complexityTarget && (
                      <span className="text-xs font-mono font-semibold text-text-muted">
                        Target: {hint.complexityTarget}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-text-main leading-relaxed">{hint.guidance}</p>

                  {hint.counterExample && (
                    <div className="p-2.5 rounded-md bg-bg-surface border border-border-subtle space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-warning">
                        Counter Example
                      </span>
                      <div className="text-xs font-mono text-text-main break-all">
                        {hint.counterExample}
                      </div>
                    </div>
                  )}

                  <div className="p-2.5 rounded-md bg-brand-ai/8 border border-brand-ai/20 text-xs font-medium text-brand-ai">
                    {hint.thoughtPrompt}
                  </div>
                </div>
              ))}
            </div>
          )}

          {hintMutation.isError && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/25 text-danger text-xs">
              Failed to generate hint. Please retry.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
