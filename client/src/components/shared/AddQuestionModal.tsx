import React, { useState, useEffect } from 'react';
import { Modal } from './Modal';
import { LinkIcon, Youtube, Building2, Globe, Star, Check, Tag, Clock } from 'lucide-react';
import { Question } from '@algoforge/shared';

interface AddQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    data: Partial<Question> & { companyTags: string[]; patternTags?: string[] }
  ) => void;
  initialData?: any;
  mode?: 'add' | 'edit';
}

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

function normalizePlatformForForm(raw?: string | null): string {
  if (!raw) return 'leetcode';
  const lower = raw.toLowerCase();
  if (lower === 'geeksforgeeks') return 'gfg';
  return lower;
}

export const AddQuestionModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  mode = 'add',
}: AddQuestionModalProps) => {
  const [formData, setFormData] = useState({
    title: '',
    problemUrl: '',
    difficulty: 'Medium',
    platform: 'leetcode',
    resource: '',
    companyTags: '',
    patternTags: '',
    timeComplexity: '',
    spaceComplexity: '',
    isStarred: false,
    notes: '',
  });

  useEffect(() => {
    if (!isOpen) return;

    if (initialData && mode === 'edit') {
      const qObj = initialData.questionId || initialData;
      setFormData({
        title: initialData.title || qObj.title || '',
        problemUrl: qObj.problemUrl || '',
        difficulty: qObj.difficulty || 'Medium',
        platform: normalizePlatformForForm(qObj.platform),
        resource: qObj.resource || '',
        companyTags: Array.isArray(qObj.companyTags) ? qObj.companyTags.join(', ') : '',
        patternTags: Array.isArray(qObj.patternTags) ? qObj.patternTags.join(', ') : '',
        timeComplexity: qObj.timeComplexity || '',
        spaceComplexity: qObj.spaceComplexity || '',
        isStarred: Boolean(initialData.isStarred),
        notes: initialData.notes || '',
      });
    } else {
      setFormData({
        title: '',
        problemUrl: '',
        difficulty: 'Medium',
        platform: 'leetcode',
        resource: '',
        companyTags: '',
        patternTags: '',
        timeComplexity: '',
        spaceComplexity: '',
        isStarred: false,
        notes: '',
      });
    }
  }, [isOpen, initialData, mode]);

  const normalizeOptionalUrl = (val: string): string => {
    const trimmed = val.trim();
    if (!trimmed || trimmed === '#') return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return trimmed;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = formData.title.trim();
    if (!trimmedTitle) return;

    const companyTags = formData.companyTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const patternTags = formData.patternTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    onSubmit({
      title: trimmedTitle,
      difficulty: formData.difficulty,
      platform: formData.platform,
      problemUrl: normalizeOptionalUrl(formData.problemUrl),
      resource: normalizeOptionalUrl(formData.resource),
      companyTags,
      patternTags,
      timeComplexity: formData.timeComplexity.trim() || undefined,
      spaceComplexity: formData.spaceComplexity.trim() || undefined,
      isStarred: formData.isStarred,
      notes: formData.notes.trim(),
    });

    onClose();
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'Edit Question' : 'Add New Question'}
      maxWidthClass="md:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
        <div>
          <label className="input-label">Question Title *</label>
          <input
            autoFocus
            type="text"
            name="title"
            placeholder="e.g. Two Sum"
            className="input-field"
            value={formData.title}
            onChange={handleChange}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="input-label">Platform</label>
            <div className="relative">
              <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
              <select
                name="platform"
                className="input-field pl-9"
                value={formData.platform}
                onChange={handleChange}
              >
                {PLATFORM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="input-label">Difficulty</label>
            <select
              name="difficulty"
              className="input-field"
              value={formData.difficulty}
              onChange={handleChange}
            >
              <option value="Basic">Basic</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
        </div>

        <div>
          <label className="input-label">Problem URL</label>
          <div className="relative">
            <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              inputMode="url"
              name="problemUrl"
              placeholder="leetcode.com/problems/two-sum"
              className="input-field pl-9"
              value={formData.problemUrl}
              onChange={handleChange}
            />
          </div>
        </div>

        <div>
          <label className="input-label">Resource (Video / Editorial)</label>
          <div className="relative">
            <Youtube className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              inputMode="url"
              name="resource"
              placeholder="youtube.com/watch?v=..."
              className="input-field pl-9"
              value={formData.resource}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="input-label">Time Complexity</label>
            <div className="relative">
              <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input
                type="text"
                name="timeComplexity"
                placeholder="O(N log N)"
                className="input-field pl-8 font-mono"
                value={formData.timeComplexity}
                onChange={handleChange}
              />
            </div>
          </div>
          <div>
            <label className="input-label">Space Complexity</label>
            <input
              type="text"
              name="spaceComplexity"
              placeholder="O(N)"
              className="input-field font-mono"
              value={formData.spaceComplexity}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="input-label">Pattern Tags</label>
            <div className="relative">
              <Tag className="absolute left-3 top-2.5 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input
                type="text"
                name="patternTags"
                placeholder="Two Pointers, Sliding Window"
                className="input-field pl-8"
                value={formData.patternTags}
                onChange={handleChange}
              />
            </div>
          </div>
          <div>
            <label className="input-label">Company Tags</label>
            <div className="relative">
              <Building2 className="absolute left-3 top-2.5 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input
                type="text"
                name="companyTags"
                placeholder="Amazon, Google"
                className="input-field pl-8"
                value={formData.companyTags}
                onChange={handleChange}
              />
            </div>
          </div>
        </div>

        <div>
          <label className="input-label">Private Notes</label>
          <textarea
            name="notes"
            placeholder="Key invariant, edge cases, or pitfalls..."
            className="input-field min-h-[84px] resize-y"
            value={formData.notes}
            onChange={handleChange}
          />
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={formData.isStarred}
          onClick={() => setFormData((p) => ({ ...p, isStarred: !p.isStarred }))}
          className="w-full flex items-center gap-3 p-3.5 rounded-lg bg-bg-elevated border border-border-subtle hover:border-border-strong transition-colors text-left cursor-pointer"
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              formData.isStarred
                ? 'bg-warning/15 text-warning'
                : 'bg-bg-surface text-text-muted border border-border-subtle'
            }`}
          >
            <Star className={`w-4 h-4 ${formData.isStarred ? 'fill-current' : ''}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold text-text-main">Star this question</h4>
            <p className="text-xs text-text-muted">Highlight for quick revision later.</p>
          </div>
          <div
            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
              formData.isStarred
                ? 'bg-warning border-warning text-white'
                : 'border-border-strong bg-bg-surface'
            }`}
          >
            {formData.isStarred && <Check className="w-3.5 h-3.5" />}
          </div>
        </button>

        <div className="pt-2 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn-primary">
            {mode === 'edit' ? 'Save Changes' : 'Add Question'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
