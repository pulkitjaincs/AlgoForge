import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { QuestionItem } from './QuestionItem';
import { Question } from '@algoforge/shared';

interface SortableQuestionItemProps {
  question: Question;
  topicId: string;
  subTopicId: string | null;
  onEdit: (q: Question) => void;
}

export const SortableQuestionItem = React.memo(
  ({ question, topicId, subTopicId, onEdit }: SortableQuestionItemProps) => {
    const itemId = question.id || '';
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
      useSortable({ id: itemId });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition: transition || 'transform 100ms ease',
      zIndex: isDragging ? 40 : 1,
      opacity: isDragging ? 0.75 : 1,
    };

    const handleEdit = React.useCallback(() => {
      onEdit(question);
    }, [onEdit, question]);

    return (
      <div ref={setNodeRef} style={style} className="flex items-center group/question">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${question.title}`}
          className="drag-handle opacity-100 md:opacity-0 md:group-hover/question:opacity-100 md:group-focus-within/question:opacity-100 focus:opacity-100"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        <div className="flex-1 min-w-0">
          <QuestionItem
            question={question}
            topicId={topicId}
            subTopicId={subTopicId}
            onEdit={handleEdit}
          />
        </div>
      </div>
    );
  }
);
