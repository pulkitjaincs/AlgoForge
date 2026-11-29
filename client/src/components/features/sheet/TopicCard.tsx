import React, { useState, useEffect, useMemo } from 'react';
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
  BookOpen,
  GripVertical,
  Trash2,
  Plus,
  FolderOpen,
  Pencil,
} from 'lucide-react';
import { SortableQuestionItem } from './SortableQuestionItem';
import { SubTopicSection } from './SubTopicSection';
import { useUIStore } from '../../../store/useUIStore';
import { AddQuestionModal } from '../../shared/AddQuestionModal';
import { Modal } from '../../shared/Modal';
import { Topic, SubTopic, Question } from '@algoforge/shared';
import { useDeleteTopic, useUpdateTopic } from '../../../hooks/useTopics';
import {
  useCreateSubTopic,
  useUpdateSubTopic,
  useReorderSubTopics,
} from '../../../hooks/useSubTopics';
import {
  useCreateQuestion,
  useUpdateQuestion,
  useReorderQuestions,
} from '../../../hooks/useQuestions';

interface TopicCardProps {
  topic: Topic;
  defaultOpen?: boolean;
}

export const TopicCard = React.memo(({ topic, defaultOpen = false }: TopicCardProps) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { navigationTarget } = useUIStore();

  const deleteTopic = useDeleteTopic();
  const updateTopic = useUpdateTopic();
  const createSubTopic = useCreateSubTopic();
  const updateSubTopic = useUpdateSubTopic();
  const reorderSubTopics = useReorderSubTopics();

  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();
  const reorderQuestions = useReorderQuestions();

  const subTopics = useMemo(() => topic.subTopics || [], [topic.subTopics]);
  const questions = useMemo(() => topic.questions || [], [topic.questions]);

  useEffect(() => {
    if (navigationTarget) {
      const isTargetChild =
        questions.some((q) => q.id === navigationTarget) ||
        subTopics.some(
          (st) =>
            st.id === navigationTarget ||
            st.questions?.some((q) => q.id === navigationTarget)
        );
      if (isTargetChild || topic.id === navigationTarget) {
        setIsOpen(true);
      }
    }
  }, [navigationTarget, topic.id, questions, subTopics]);

  useEffect(() => {
    const handleAddQuestion = () => {
      setIsOpen(true);
      setQuestionModal({
        isOpen: true,
        subTopicId: null,
        mode: 'add',
        initialData: null,
      });
    };
    window.addEventListener(`open-add-question-modal-${topic.id}`, handleAddQuestion);
    return () =>
      window.removeEventListener(`open-add-question-modal-${topic.id}`, handleAddQuestion);
  }, [topic.id]);

  const [questionModal, setQuestionModal] = useState<{
    isOpen: boolean;
    subTopicId: string | null;
    mode: 'add' | 'edit';
    initialData: any;
  }>({ isOpen: false, subTopicId: null, mode: 'add', initialData: null });

  const [subTopicModal, setSubTopicModal] = useState<{
    isOpen: boolean;
    subTopic: SubTopic | null;
  }>({ isOpen: false, subTopic: null });

  const [topicModal, setTopicModal] = useState({
    isOpen: false,
    title: topic.title,
    description: topic.description || '',
  });

  useEffect(() => {
    setTopicModal((prev) => ({
      ...prev,
      title: topic.title,
      description: topic.description || '',
    }));
  }, [topic.title, topic.description]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: topic.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 100ms ease',
    zIndex: isDragging ? 50 : 1,
    opacity: isDragging ? 0.85 : 1,
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleSubTopicDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIndex = subTopics.findIndex((st) => st.id === active.id);
      const newIndex = subTopics.findIndex((st) => st.id === over?.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        const newSubTopics = [...subTopics];
        const [removed] = newSubTopics.splice(oldIndex, 1);
        newSubTopics.splice(newIndex, 0, removed);

        reorderSubTopics.mutate({
          topicId: topic.id,
          data: { orderedIds: newSubTopics.map((st) => st.id) },
        });
      }
    }
  };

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
          topicId: topic.id,
          subTopicId: null,
          data: { orderedIds: newQuestions.map((q) => q.id || '') },
        });
      }
    }
  };

  const handleQuestionSubmit = (data: Partial<Question>) => {
    if (questionModal.mode === 'add') {
      createQuestion.mutate({
        topicId: topic.id,
        subTopicId: questionModal.subTopicId,
        data,
      });
    } else {
      const qId = questionModal.initialData?.id || '';
      updateQuestion.mutate({ questionId: qId, data });
    }
    setQuestionModal((prev) => ({ ...prev, isOpen: false }));
  };

  const handleSubTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (subTopicModal.subTopic) {
      updateSubTopic.mutate({
        subTopicId: subTopicModal.subTopic.id,
        data: { title: subTopicModal.subTopic.title },
      });
    }
    setSubTopicModal((prev) => ({ ...prev, isOpen: false }));
  };

  const handleTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateTopic.mutate({
      id: topic.id,
      data: { title: topicModal.title, description: topicModal.description },
    });
    setTopicModal((prev) => ({ ...prev, isOpen: false }));
  };

  const totalQuestions =
    questions.length +
    subTopics.reduce((acc, st) => acc + (st.questions?.length || 0), 0);
  const solvedQuestions =
    questions.filter((q) => q.isSolved).length +
    subTopics.reduce(
      (acc, st) => acc + (st.questions?.filter((q) => q.isSolved).length || 0),
      0
    );
  const progress = totalQuestions > 0 ? (solvedQuestions / totalQuestions) * 100 : 0;

  const handleOpenAddQuestion = React.useCallback((stId: string | null) => {
    setQuestionModal({
      isOpen: true,
      subTopicId: stId,
      mode: 'add',
      initialData: null,
    });
  }, []);

  const handleOpenEditQuestion = React.useCallback((stId: string | null, qObj: any) => {
    setQuestionModal({
      isOpen: true,
      subTopicId: stId,
      mode: 'edit',
      initialData: qObj,
    });
  }, []);

  const handleOpenEditSubTopic = React.useCallback((stObj: SubTopic) => {
    setSubTopicModal({ isOpen: true, subTopic: stObj });
  }, []);

  const handleOpenEditTopicQuestion = React.useCallback(
    (qObj: any) => {
      handleOpenEditQuestion(null, qObj);
    },
    [handleOpenEditQuestion]
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      id={topic.id}
      className="surface-card card-hover group/topic"
    >
      <div className="flex items-center">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder topic ${topic.title}`}
          className="drag-handle opacity-100 md:opacity-40 md:group-hover/topic:opacity-100 md:group-focus-within/topic:opacity-100 ml-1.5"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          className="flex-1 flex items-center justify-between p-3.5 pl-1.5 text-left min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-brand-primary/12 border border-brand-primary/20 text-brand-primary shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text-main truncate">
                {topic.title}
              </h2>
              <p className="text-xs text-text-muted tabular-nums">
                {solvedQuestions} / {totalQuestions} solved
                {subTopics.length > 0 && ` · ${subTopics.length} sub-topics`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 ml-3">
            <div className="hidden md:flex items-center gap-2.5">
              <div className="w-28 progress-bar">
                <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs font-mono font-semibold text-text-muted w-10 text-right tabular-nums">
                {Math.round(progress)}%
              </span>
            </div>
            <div
              className={`p-1 transition-transform duration-150 ${
                isOpen ? 'rotate-180' : ''
              }`}
            >
              <ChevronDown className="w-4 h-4 text-text-muted" />
            </div>
          </div>
        </button>

        <div className="flex gap-0.5 pr-3 opacity-100 md:opacity-0 md:group-hover/topic:opacity-100 md:group-focus-within/topic:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() =>
              createSubTopic.mutate({
                topicId: topic.id,
                data: { title: 'New Sub-Topic' },
              })
            }
            className="btn-icon"
            title="Add Sub-Topic"
            aria-label="Add sub-topic"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setQuestionModal({
                isOpen: true,
                subTopicId: null,
                mode: 'add',
                initialData: null,
              })
            }
            className="btn-icon"
            title="Add Question"
            aria-label="Add question to topic"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setTopicModal({ ...topicModal, isOpen: true })}
            className="btn-icon"
            title="Edit Topic"
            aria-label="Edit topic"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="btn-danger"
            title="Delete Topic"
            aria-label="Delete topic"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-3.5 pb-3.5 space-y-2.5 border-t border-border-subtle pt-3 animate-fade-in">
          {subTopics.length > 0 && (
            <div className="space-y-2">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleSubTopicDragEnd}
              >
                <SortableContext
                  items={subTopics.map((st) => st.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {subTopics.map((st) => (
                    <SubTopicSection
                      key={st.id}
                      subTopic={st}
                      topicId={topic.id}
                      onAddQuestion={handleOpenAddQuestion}
                      onEditSubTopic={handleOpenEditSubTopic}
                      onEditQuestion={handleOpenEditQuestion}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
          )}

          {questions.length > 0 && (
            <div className="space-y-1 pt-1">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleQuestionDragEnd}
              >
                <SortableContext
                  items={questions.map((q) => q.id || '')}
                  strategy={verticalListSortingStrategy}
                >
                  {questions.map((q) => (
                    <SortableQuestionItem
                      key={q.id}
                      question={q}
                      topicId={topic.id}
                      subTopicId={null}
                      onEdit={handleOpenEditTopicQuestion}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
          )}

          {subTopics.length === 0 && questions.length === 0 && (
            <p className="text-xs text-text-muted py-4 text-center">
              No problems in this topic yet. Use + to add one.
            </p>
          )}
        </div>
      )}

      <AddQuestionModal
        isOpen={questionModal.isOpen}
        onClose={() => setQuestionModal((prev) => ({ ...prev, isOpen: false }))}
        mode={questionModal.mode}
        initialData={questionModal.initialData}
        onSubmit={handleQuestionSubmit}
      />

      <Modal
        isOpen={subTopicModal.isOpen}
        onClose={() => setSubTopicModal((prev) => ({ ...prev, isOpen: false }))}
        title="Edit Sub-topic"
      >
        <form onSubmit={handleSubTopicSubmit} className="space-y-4">
          <div>
            <label className="input-label">Sub-topic Title</label>
            <input
              autoFocus
              type="text"
              className="input-field"
              value={subTopicModal.subTopic?.title || ''}
              onChange={(e) => {
                if (subTopicModal.subTopic) {
                  setSubTopicModal({
                    ...subTopicModal,
                    subTopic: {
                      ...subTopicModal.subTopic,
                      title: e.target.value,
                    },
                  });
                }
              }}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubTopicModal((prev) => ({ ...prev, isOpen: false }))}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={topicModal.isOpen}
        onClose={() => setTopicModal((prev) => ({ ...prev, isOpen: false }))}
        title="Edit Topic"
      >
        <form onSubmit={handleTopicSubmit} className="space-y-4">
          <div>
            <label className="input-label">Topic Title</label>
            <input
              autoFocus
              type="text"
              className="input-field"
              value={topicModal.title}
              onChange={(e) =>
                setTopicModal({ ...topicModal, title: e.target.value })
              }
              required
            />
          </div>
          <div>
            <label className="input-label">Description</label>
            <textarea
              className="input-field min-h-[90px] resize-y"
              value={topicModal.description}
              onChange={(e) =>
                setTopicModal({ ...topicModal, description: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTopicModal((prev) => ({ ...prev, isOpen: false }))}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Topic"
      >
        <p className="text-sm text-text-muted mb-5">
          Move <strong className="text-text-main">{topic.title}</strong> ({totalQuestions}{' '}
          question(s)) to Trash? You can restore it later from Trash.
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
              deleteTopic.mutate(topic.id);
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
});
