import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ExternalLink,
  Check,
  Trash2,
  Pencil,
  Star,
  StickyNote,
  Building2,
  Play,
  Clock,
} from 'lucide-react';
import {
  useUpdateNotes,
  useDeleteQuestion,
  useToggleSolved,
  useToggleStarred,
  useAddAttempt,
} from '../../../hooks/useQuestions';
import { getPlatformConfig } from '../../../utils/platforms';
import { useUIStore } from '../../../store/useUIStore';

interface QuestionItemProps {
  question: any;
  topicId: string;
  subTopicId: string | null;
  onEdit: () => void;
}

export const QuestionItem = React.memo(
  ({ question, topicId, subTopicId, onEdit }: QuestionItemProps) => {
    const deleteQuestion = useDeleteQuestion();
    const toggleSolved = useToggleSolved();
    const toggleStarred = useToggleStarred();
    const updateNotes = useUpdateNotes();
    const addAttempt = useAddAttempt();
    const density = useUIStore((s) => s.density);

    const qId = question.id || '';
    const qObj = question.questionId || question;
    const initialNotes =
      typeof question.notes === 'string'
        ? question.notes
        : question.notes
          ? JSON.stringify(question.notes)
          : '';

    const [isNotesOpen, setIsNotesOpen] = useState(false);
    const [noteText, setNoteText] = useState(initialNotes);
    const lastSavedNoteRef = useRef(initialNotes);
    const [showConfidence, setShowConfidence] = useState(false);

    useEffect(() => {
      setNoteText(initialNotes);
      lastSavedNoteRef.current = initialNotes;
    }, [initialNotes]);

    const saveNotesIfDirty = () => {
      if (noteText !== lastSavedNoteRef.current) {
        lastSavedNoteRef.current = noteText;
        updateNotes.mutate({ questionId: qId, notes: noteText });
      }
    };

    const handleSolveToggle = () => {
      if (!question.isSolved) {
        setShowConfidence((prev) => !prev);
      } else {
        toggleSolved.mutate(qId);
      }
    };

    const submitAttempt = (confidenceScore: number) => {
      addAttempt.mutate({ questionId: qId, payload: { confidence: confidenceScore } });
      setShowConfidence(false);
    };

    const difficultyMap: Record<string, string> = {
      Basic: 'badge-basic',
      Easy: 'badge-easy',
      Medium: 'badge-medium',
      Hard: 'badge-hard',
    };
    const difficultyClass = difficultyMap[qObj.difficulty] || 'badge-medium';

    const companies: string[] = Array.isArray(qObj.companyTags) ? qObj.companyTags : [];
    const patterns: string[] = Array.isArray(qObj.patternTags) ? qObj.patternTags : [];
    const platformConfig = getPlatformConfig(qObj.platform);

    const handleNotesToggle = () => {
      if (isNotesOpen) {
        saveNotesIfDirty();
      }
      setIsNotesOpen((prev) => !prev);
    };

    const paddingClass = density === 'compact' ? 'px-2.5 py-1.5' : 'px-3.5 py-2.5';

    return (
      <div
        id={qId}
        className={`surface-elevated ${paddingClass} hover:border-border-strong transition-colors group/item`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleSolveToggle}
              aria-label={question.isSolved ? 'Mark as unsolved' : 'Mark as solved'}
              aria-pressed={Boolean(question.isSolved)}
              className={`checkbox-solved shrink-0 ${question.isSolved ? 'checked' : ''}`}
            >
              {question.isSolved && <Check className="w-3 h-3 text-white" />}
            </button>

            <button
              type="button"
              onClick={() => toggleStarred.mutate(qId)}
              aria-label={question.isStarred ? 'Unstar question' : 'Star question'}
              aria-pressed={Boolean(question.isStarred)}
              className={`shrink-0 transition-colors cursor-pointer ${
                question.isStarred ? 'text-warning' : 'text-text-muted hover:text-warning'
              }`}
            >
              <Star className={`w-4 h-4 ${question.isStarred ? 'fill-current' : ''}`} />
            </button>

            <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
              <span
                className={`text-sm font-medium truncate ${
                  question.isSolved ? 'text-text-muted line-through' : 'text-text-main'
                }`}
              >
                {question.title}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-border-subtle bg-bg-surface text-text-muted shrink-0`}
                title={platformConfig.name}
              >
                {platformConfig.shortName}
              </span>
              {qObj.timeComplexity && (
                <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-surface border border-border-subtle text-text-muted">
                  <Clock className="w-2.5 h-2.5" />
                  {qObj.timeComplexity}
                </span>
              )}
              {patterns.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="hidden md:inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary border border-brand-primary/20"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`badge ${difficultyClass} hidden sm:inline-flex`}>
              {qObj.difficulty || 'Medium'}
            </span>

            <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/item:opacity-100 md:group-focus-within/item:opacity-100 transition-opacity">
              <Link
                to={`/app/practice/${qId}`}
                className="btn-icon text-brand-primary"
                title="Open in Practice Studio"
                aria-label="Practice problem"
              >
                <Play className="w-3.5 h-3.5" />
              </Link>
              {qObj.problemUrl && qObj.problemUrl !== '#' && (
                <a
                  href={qObj.problemUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-icon"
                  title="Open External Problem"
                  aria-label="Open external problem"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={handleNotesToggle}
                className={`btn-icon ${
                  isNotesOpen || initialNotes ? 'text-brand-primary bg-brand-primary/10' : ''
                }`}
                title="Notes"
                aria-label="Toggle notes"
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onEdit}
                className="btn-icon"
                title="Edit"
                aria-label="Edit question"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  deleteQuestion.mutate({ topicId, subTopicId, questionId: qId })
                }
                className="btn-danger"
                title="Delete"
                aria-label="Delete question"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {isNotesOpen && (
          <div className="mt-2.5 pt-2.5 border-t border-border-subtle animate-fade-in">
            <textarea
              autoFocus
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add your private notes, approach, or edge cases..."
              className="input-field min-h-[76px] text-xs py-2"
              onBlur={saveNotesIfDirty}
            />
            <div className="flex justify-between items-center mt-1.5">
              <span className="text-[10px] text-text-muted">Saves automatically on blur</span>
              <button
                type="button"
                onClick={saveNotesIfDirty}
                disabled={updateNotes.isPending}
                className="btn-secondary text-[11px] py-1 px-2.5"
              >
                Save Note
              </button>
            </div>
          </div>
        )}

        {companies.length > 0 && (
          <div className="flex items-center gap-1.5 mt-1.5 ml-8 flex-wrap">
            <Building2 className="w-3 h-3 text-text-muted shrink-0" />
            {companies.slice(0, 5).map((company, idx) => (
              <span
                key={idx}
                className="text-[10px] text-text-muted px-1.5 py-0.5 bg-bg-surface border border-border-subtle rounded"
              >
                {company}
              </span>
            ))}
            {companies.length > 5 && (
              <span className="text-[10px] text-text-muted">+{companies.length - 5}</span>
            )}
          </div>
        )}

        {showConfidence && (
          <div className="mt-2 ml-8 flex items-center justify-end gap-2 bg-bg-surface border border-border-subtle p-2 rounded-lg">
            <span className="text-xs font-medium text-text-main">Rate recall (1–5):</span>
            {[1, 2, 3, 4, 5].map((score) => (
              <button
                key={score}
                type="button"
                onClick={() => submitAttempt(score)}
                className="w-6 h-6 rounded bg-bg-elevated border border-border-subtle hover:bg-brand-primary hover:text-white hover:border-brand-primary flex items-center justify-center text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                {score}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                toggleSolved.mutate(qId);
                setShowConfidence(false);
              }}
              className="ml-1 text-[11px] text-brand-primary hover:underline cursor-pointer"
            >
              Quick Solve
            </button>
            <button
              type="button"
              onClick={() => setShowConfidence(false)}
              className="ml-1 text-[11px] text-text-muted hover:text-text-main cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  }
);
