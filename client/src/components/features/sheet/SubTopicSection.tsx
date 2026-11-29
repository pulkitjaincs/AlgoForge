import { useState, useEffect, useMemo } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  KeyboardSensor,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  Trash2,
  Plus,
  FolderOpen,
  Pencil,
} from 'lucide-react';
import { SortableQuestionItem } from './SortableQuestionItem';
import { Modal } from '../../shared/Modal';
import { useUIStore } from '../../../store/useUIStore';
import { SubTopic, Question } from '@algoforge/shared';
import { useDeleteSubTopic } from '../../../hooks/useSubTopics';
import { useReorderQuestions } from '../../../hooks/useQuestions';

interface SubTopicSectionProps {
  subTopic: SubTopic;
  topicId: string;
  onAddQuestion: (stId: string) => void;
  onEditSubTopic: (st: SubTopic) => void;
  onEditQuestion: (stId: string, q: Question) => void;
}

export const SubTopicSection = ({
  subTopic,
  topicId,
  onAddQuestion,
  onEditSubTopic,
  onEditQuestion,
}: SubTopicSectionProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteSubTopic = useDeleteSubTopic();
  const reorderQuestions = useReorderQuestions();
  const { navigationTarget } = useUIStore();

  const questions = useMemo(() => subTopic.questions || [], [subTopic.questions]);

  useEffect(() => {
    if (navigationTarget) {
      const isTargetChild = questions.some((q) => q.id === navigationTarget);
      if (isTargetChild || subTopic.id === navigationTarget) {
        setIsOpen(true);
      }
    }
  }, [navigationTarget, subTopic.id, questions]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: subTopic.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 100ms ease',
    zIndex: isDragging ? 30 : 1,
    opacity: isDragging ? 0.75 : 1,
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleQuestionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIndex = questions.findIndex((q) => q.id === active.id);
      const newIndex = questions.findIndex((q) => q.id === over?.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        const newQuestions = [...questions];
        const [removed] = newQuestions.splice(oldIndex, 1);
        newQuestions.splice(newIndex, 0, removed);

        reorderQuestions.mutate({
          topicId,
          subTopicId: subTopic.id,
          data: { orderedIds: newQuestions.map((q) => q.id || '') },
        });
      }
    }
  };

  const solvedCount = questions.filter((q) => q.isSolved).length;
  const progress = questions.length > 0 ? (solvedCount / questions.length) * 100 : 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      id={subTopic.id}
      className="surface-elevated overflow-hidden group/subtopic"
    >
      <div className="flex items-center">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder sub-topic ${subTopic.title}`}
          className="drag-handle opacity-100 md:opacity-0 md:group-hover/subtopic:opacity-100 md:group-focus-within/subtopic:opacity-100 focus:opacity-100"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          className="flex-1 flex items-center justify-between p-2.5 pl-1 text-left hover:bg-bg-overlay/50 transition-colors min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-brand-primary/12 text-brand-primary shrink-0">
              <FolderOpen className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-text-main truncate">{subTopic.title}</h3>
              <p className="text-xs text-text-muted tabular-nums">
                {solvedCount} / {questions.length} solved
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 ml-2">
            <div className="w-20 progress-bar hidden sm:block">
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
            {isOpen ? (
              <ChevronDown className="w-4 h-4 text-text-muted" />
            ) : (
              <ChevronRight className="w-4 h-4 text-text-muted" />
            )}
          </div>
        </button>

        <div className="flex gap-0.5 pr-2.5 opacity-100 md:opacity-0 md:group-hover/subtopic:opacity-100 md:group-focus-within/subtopic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => onAddQuestion(subTopic.id)}
            className="btn-icon"
            title="Add Question"
            aria-label="Add question to sub-topic"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEditSubTopic(subTopic)}
            className="btn-icon"
            title="Edit Sub-topic"
            aria-label="Edit sub-topic"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="btn-danger"
            title="Delete Sub-topic"
            aria-label="Delete sub-topic"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="p-2.5 pt-1 border-t border-border-subtle animate-fade-in">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleQuestionDragEnd}
          >
            <SortableContext
              items={questions.map((q) => q.id || '')}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1 mt-1.5">
                {questions.map((q) => (
                  <SortableQuestionItem
                    key={q.id}
                    question={q}
                    topicId={topicId}
                    subTopicId={subTopic.id}
                    onEdit={(question) => onEditQuestion(subTopic.id, question)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          {questions.length === 0 && (
            <p className="text-xs text-text-muted py-3 text-center">No questions yet.</p>
          )}
        </div>
      )}

      <Modal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Sub-topic"
      >
        <p className="text-sm text-text-muted mb-5">
          Move <strong className="text-text-main">{subTopic.title}</strong> and its{' '}
          {questions.length} question(s) to Trash? You can restore them later.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDelete(false)}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              deleteSubTopic.mutate({ topicId, subTopicId: subTopic.id });
              setConfirmDelete(false);
            }}
            className="btn-primary-danger"
          >
            Move to Trash
          </button>
        </div>
      </Modal>
    </div>
  );
};
