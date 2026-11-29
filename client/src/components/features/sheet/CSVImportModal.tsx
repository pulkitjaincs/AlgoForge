import React, { useState, useEffect } from 'react';
import { useSheetAgentApply, useImportPreview } from '../../../hooks/useSheets';
import { ImportPreviewResult } from '../../../api/sheets';
import { SheetActionDiff, GeneratedTopic, QuestionPlatform } from '@algoforge/shared';
import { Modal } from '../../shared/Modal';
import { UploadCloud, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface CSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Full RFC-4180 CSV parser supporting quoted fields containing commas, escaped quotes (""), and embedded newlines.
 */
function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function detectPlatformFromUrl(url: string): QuestionPlatform {
  const lower = url.toLowerCase();
  if (lower.includes('codeforces')) return 'codeforces';
  if (lower.includes('geeksforgeeks') || lower.includes('gfg')) return 'gfg';
  if (lower.includes('atcoder')) return 'atcoder';
  if (lower.includes('codechef')) return 'codechef';
  if (lower.includes('hackerrank')) return 'hackerrank';
  if (lower.includes('interviewbit')) return 'interviewbit';
  if (lower.includes('codestudio') || lower.includes('naukri') || lower.includes('codingninjas')) {
    return 'codestudio';
  }
  if (lower.includes('leetcode')) return 'leetcode';
  return url ? 'other' : 'leetcode';
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '#') return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(trimmed)) return `https://${trimmed}`;
  return '';
}

export function CSVImportModal({ isOpen, onClose }: CSVImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [parsedTopics, setParsedTopics] = useState<GeneratedTopic[]>([]);
  const [previewResult, setPreviewResult] = useState<ImportPreviewResult | null>(null);
  const [conflictStrategy, setConflictStrategy] = useState<'skip' | 'merge' | 'replace'>('skip');
  const [destination, setDestination] = useState<'workspace' | 'sheet' | 'replace'>('workspace');
  const [sheetTitle, setSheetTitle] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  const applyMutation = useSheetAgentApply();
  const previewMutation = useImportPreview();

  // Reset modal state on close
  useEffect(() => {
    if (!isOpen) {
      setRawText('');
      setParsedTopics([]);
      setPreviewResult(null);
      setConflictStrategy('skip');
      setDestination('workspace');
      setSheetTitle('');
      setIsPublic(true);
    }
  }, [isOpen]);

  const runPreview = (topics: GeneratedTopic[], strategy: 'skip' | 'merge' | 'replace') => {
    previewMutation.mutate(
      { topics, conflictStrategy: strategy },
      {
        onSuccess: (res) => {
          setPreviewResult(res);
        },
        onError: () => {
          setPreviewResult(null);
        },
      }
    );
  };

  const parseCSV = (content: string) => {
    const rows = parseCsvRows(content.trim());
    if (rows.length <= 1) {
      toast.error('CSV file has no data rows');
      return;
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const topicIdx = headers.findIndex((h) => h.includes('topic') && !h.includes('sub'));
    const subtopicIdx = headers.findIndex(
      (h) => h.includes('subtopic') || h.includes('sub_topic') || h.includes('sub-topic')
    );
    const titleIdx = headers.findIndex(
      (h) => h.includes('title') || h.includes('problem') || h.includes('question')
    );
    const diffIdx = headers.findIndex((h) => h.includes('diff'));
    const urlIdx = headers.findIndex((h) => h.includes('url') || h.includes('link'));

    if (titleIdx === -1) {
      toast.error('Could not find a "Title" or "Problem" column in CSV');
      return;
    }

    const topicMap = new Map<string, Map<string, any[]>>();

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const topicName =
        topicIdx !== -1 && row[topicIdx] ? row[topicIdx].trim() : 'General Practice';
      const subtopicName =
        subtopicIdx !== -1 && row[subtopicIdx] ? row[subtopicIdx].trim() : 'Core Problems';
      const title = (row[titleIdx] || '').trim();
      if (!title) continue;

      let difficulty: 'Basic' | 'Easy' | 'Medium' | 'Hard' = 'Medium';
      if (diffIdx !== -1 && row[diffIdx]) {
        const d = row[diffIdx].toLowerCase();
        if (d.includes('basic')) difficulty = 'Basic';
        else if (d.includes('easy')) difficulty = 'Easy';
        else if (d.includes('hard')) difficulty = 'Hard';
      }

      const normalizedUrl = urlIdx !== -1 && row[urlIdx] ? normalizeUrl(row[urlIdx]) : '';
      const platform = detectPlatformFromUrl(normalizedUrl);

      if (!topicMap.has(topicName)) {
        topicMap.set(topicName, new Map());
      }
      const subMap = topicMap.get(topicName)!;
      if (!subMap.has(subtopicName)) {
        subMap.set(subtopicName, []);
      }

      subMap.get(subtopicName)!.push({
        title,
        difficulty,
        problemUrl: normalizedUrl || '#',
        platform,
        companyTags: [],
      });
    }

    const result: GeneratedTopic[] = [];
    topicMap.forEach((subMap, topicTitle) => {
      const subtopics: any[] = [];
      subMap.forEach((questions, subTitle) => {
        subtopics.push({ title: subTitle, questions });
      });
      result.push({
        title: topicTitle,
        description: `Imported from CSV (${subtopics.reduce(
          (acc, s) => acc + s.questions.length,
          0
        )} questions)`,
        subtopics,
      });
    });

    if (result.length === 0) {
      toast.error('No valid problems parsed from CSV');
      return;
    }

    setParsedTopics(result);
    runPreview(result, conflictStrategy);
  };

  const parseJsonTopics = (text: string) => {
    const json = JSON.parse(text);
    const rawList = Array.isArray(json) ? json : json.topics || [];
    const normalized: GeneratedTopic[] = rawList.map((t: any) => {
      const subList = (t.subtopics || t.subTopics || []).map((st: any) => ({
        title: st.title || 'Core Problems',
        questions: (st.questions || []).map((q: any) => {
          const url = normalizeUrl(q.problemUrl || q.url || '');
          return {
            title: q.title || 'Untitled Problem',
            difficulty: q.difficulty || 'Medium',
            problemUrl: url || '#',
            platform: q.platform || detectPlatformFromUrl(url),
            companyTags: Array.isArray(q.companyTags) ? q.companyTags : [],
            patternTags: Array.isArray(q.patternTags) ? q.patternTags : undefined,
            notes: q.notes,
          };
        }),
      }));
      return {
        title: t.title || 'Untitled Topic',
        description: t.description || '',
        subtopics: subList,
      };
    });

    if (normalized.length === 0) {
      toast.error('No topics found in JSON');
      return;
    }

    setParsedTopics(normalized);
    runPreview(normalized, conflictStrategy);
  };

  const parsePastedContent = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        parseJsonTopics(trimmed);
        return;
      } catch {
        toast.error('Invalid JSON syntax');
        return;
      }
    }

    parseCSV(trimmed);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = (event.target?.result as string) || '';
      setRawText(text);
      if (file.name.endsWith('.json')) {
        try {
          parseJsonTopics(text);
        } catch {
          toast.error('Invalid JSON file');
        }
      } else {
        parsePastedContent(text);
      }
    };
    reader.readAsText(file);
  };

  const handleStrategyChange = (strategy: 'skip' | 'merge' | 'replace') => {
    setConflictStrategy(strategy);
    if (parsedTopics.length > 0) {
      runPreview(parsedTopics, strategy);
    }
  };

  const handleCommit = () => {
    const topicsToApply =
      previewResult?.topics && previewResult.topics.length > 0
        ? previewResult.topics
        : parsedTopics;
    if (topicsToApply.length === 0) return;

    const diff: SheetActionDiff = {
      summary: `Imported ${topicsToApply.length} topics (${conflictStrategy} conflicts)`,
      addedTopics: topicsToApply,
      removedQuestionIds: [],
      reorderedTopicIds: [],
    };

    applyMutation.mutate(
      {
        diff,
        destination,
        sheetTitle:
          destination === 'sheet'
            ? sheetTitle.trim() || 'Imported Community Sheet'
            : undefined,
        isPublic,
      },
      {
        onSuccess: () => {
          onClose();
        },
      }
    );
  };

  const totalQuestions = parsedTopics.reduce(
    (acc, t) => acc + t.subtopics.reduce((s, sub) => s + sub.questions.length, 0),
    0
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Sheet (CSV or JSON)"
      maxWidthClass="md:max-w-xl"
    >
      <div className="space-y-4">
        {parsedTopics.length === 0 ? (
          <>
            <div className="border border-dashed border-border-strong hover:border-brand-primary transition-colors rounded-xl p-6 text-center bg-bg-elevated">
              <UploadCloud className="w-8 h-8 text-brand-primary mx-auto mb-2" />
              <div className="text-sm font-semibold text-text-main">
                Upload CSV or JSON curriculum
              </div>
              <p className="text-xs text-text-muted mt-1">
                Headers:{' '}
                <code className="text-brand-primary">Topic, Subtopic, Title, Difficulty, URL</code>
              </p>
              <label className="mt-3.5 inline-block btn-secondary text-xs cursor-pointer">
                Browse File
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-2">
              <label className="input-label">Or Paste CSV / JSON</label>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  'Topic,Subtopic,Title,Difficulty,URL\nArrays,Two Pointers,"Two Sum, Variant",Easy,https://leetcode.com/problems/two-sum/'
                }
                rows={5}
                className="input-field text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => parsePastedContent(rawText)}
                disabled={!rawText.trim()}
                className="w-full btn-secondary text-xs"
              >
                Parse & Preview Deduplication
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4 animate-fade-in">
            <div className="p-3.5 rounded-lg bg-success/10 border border-success/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-success font-semibold text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  {parsedTopics.length} Topics · {totalQuestions} Problems Parsed
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setParsedTopics([]);
                  setPreviewResult(null);
                }}
                className="text-xs text-text-muted hover:text-text-main underline cursor-pointer"
              >
                Change File
              </button>
            </div>

            {/* Dedup Dry-Run Summary */}
            {previewMutation.isPending ? (
              <div className="p-3 rounded-lg bg-bg-elevated border border-border-subtle text-xs text-text-muted flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
                Checking workspace for duplicate problems...
              </div>
            ) : previewResult ? (
              <div className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-text-main flex items-center gap-1.5">
                    {previewResult.summary.duplicateCount > 0 && (
                      <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                    )}
                    Deduplication Dry-Run
                  </span>
                  <span className="font-mono text-text-muted tabular-nums">
                    {previewResult.summary.newCount} new ·{' '}
                    {previewResult.summary.duplicateCount} duplicates
                  </span>
                </div>

                {previewResult.summary.duplicateCount > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block">
                      Conflict Resolution
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['skip', 'merge', 'replace'] as const).map((strategy) => (
                        <button
                          key={strategy}
                          type="button"
                          onClick={() => handleStrategyChange(strategy)}
                          className={`px-2.5 py-1.5 rounded-md border text-xs font-medium capitalize cursor-pointer ${
                            conflictStrategy === strategy
                              ? 'bg-brand-primary/15 border-brand-primary text-brand-primary'
                              : 'bg-bg-surface border-border-subtle text-text-muted hover:text-text-main'
                          }`}
                        >
                          {strategy}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* Destination Selector */}
            <div className="space-y-2">
              <label className="input-label">Destination</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDestination('workspace')}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    destination === 'workspace'
                      ? 'bg-brand-primary/12 border-brand-primary text-text-main'
                      : 'bg-bg-elevated border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  <div className="font-semibold text-xs mb-0.5">Append Workspace</div>
                  <div className="text-[11px] text-text-muted">Add to current sheet</div>
                </button>

                <button
                  type="button"
                  onClick={() => setDestination('sheet')}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    destination === 'sheet'
                      ? 'bg-brand-primary/12 border-brand-primary text-text-main'
                      : 'bg-bg-elevated border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  <div className="font-semibold text-xs mb-0.5">New Public Sheet</div>
                  <div className="text-[11px] text-text-muted">Publish to Discover</div>
                </button>

                <button
                  type="button"
                  onClick={() => setDestination('replace')}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    destination === 'replace'
                      ? 'bg-danger/12 border-danger text-text-main'
                      : 'bg-bg-elevated border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  <div className="font-semibold text-xs text-danger mb-0.5">Fresh Start</div>
                  <div className="text-[11px] text-text-muted">Replace workspace</div>
                </button>
              </div>

              {destination === 'sheet' && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={sheetTitle}
                    onChange={(e) => setSheetTitle(e.target.value)}
                    placeholder="Sheet Title (e.g. Blind 75 Full CSV)"
                    className="input-field text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs text-text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="rounded border-border-subtle"
                    />
                    <span>List publicly in Discover Sheets</span>
                  </label>
                </div>
              )}
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 p-2.5 rounded-lg bg-bg-elevated border border-border-subtle">
              {parsedTopics.map((topic, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center text-xs py-1 px-2 rounded bg-bg-surface"
                >
                  <span className="font-medium text-text-main truncate">{topic.title}</span>
                  <span className="font-mono text-text-muted tabular-nums shrink-0 ml-2">
                    {topic.subtopics.reduce((acc, s) => acc + s.questions.length, 0)} q
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommit}
                disabled={applyMutation.isPending}
                className="btn-primary text-xs"
              >
                {applyMutation.isPending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirm Import
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
