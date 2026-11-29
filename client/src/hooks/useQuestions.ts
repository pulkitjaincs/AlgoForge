import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionsApi } from '../api/questions';
import { toast } from 'sonner';
import {
  Question,
  Topic,
  CreateAttemptInput,
  StructuredNotes,
} from '@algoforge/shared';

export const useCreateQuestion = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      topicId,
      subTopicId,
      data,
    }: {
      topicId: string;
      subTopicId: string | null;
      data: Partial<Question>;
    }) => questionsApi.create(topicId, subTopicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success('Question added');
    },
  });
};

export const useUpdateQuestion = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ questionId, data }: { questionId: string; data: Partial<Question> }) =>
      questionsApi.update(questionId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['question', variables.questionId] });
      toast.success('Question updated');
    },
  });
};

export const useDeleteQuestion = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      topicId,
      subTopicId,
      questionId,
    }: {
      topicId: string;
      subTopicId: string | null;
      questionId: string;
    }) => questionsApi.delete(topicId, subTopicId, questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      toast.success('Question moved to trash');
    },
  });
};

export const useToggleSolved = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.toggleSolved(questionId),
    onMutate: async (questionId: string) => {
      await queryClient.cancelQueries({ queryKey: ['topics'] });
      const previousQueries = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });

      queryClient.setQueriesData<Topic[]>({ queryKey: ['topics'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((topic) => ({
          ...topic,
          questions: (topic.questions || []).map((q) =>
            q.id === questionId ? { ...q, isSolved: !q.isSolved } : q
          ),
          subTopics: (topic.subTopics || []).map((st) => ({
            ...st,
            questions: (st.questions || []).map((q) =>
              q.id === questionId ? { ...q, isSolved: !q.isSolved } : q
            ),
          })),
        }));
      });

      return { previousQueries };
    },
    onError: (_err, _variables, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: (_data, _err, questionId) => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      queryClient.invalidateQueries({ queryKey: ['practice'] });
      queryClient.invalidateQueries({ queryKey: ['question', questionId] });
    },
  });
};

export const useToggleStarred = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.toggleStarred(questionId),
    onMutate: async (questionId: string) => {
      await queryClient.cancelQueries({ queryKey: ['topics'] });
      const previousQueries = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });

      queryClient.setQueriesData<Topic[]>({ queryKey: ['topics'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((topic) => ({
          ...topic,
          questions: (topic.questions || []).map((q) =>
            q.id === questionId ? { ...q, isStarred: !q.isStarred } : q
          ),
          subTopics: (topic.subTopics || []).map((st) => ({
            ...st,
            questions: (st.questions || []).map((q) =>
              q.id === questionId ? { ...q, isStarred: !q.isStarred } : q
            ),
          })),
        }));
      });

      return { previousQueries };
    },
    onError: (_err, _variables, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: (_data, _err, questionId) => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['question', questionId] });
    },
  });
};

export const useUpdateNotes = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      questionId,
      notes,
    }: {
      questionId: string;
      notes: string | StructuredNotes;
    }) => questionsApi.updateNotes(questionId, notes),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['question', variables.questionId] });
      toast.success('Notes saved');
    },
  });
};

export const useQuestionAttempts = (questionId?: string) => {
  return useQuery({
    queryKey: ['question', questionId, 'attempts'],
    queryFn: () => questionsApi.getAttempts(questionId!),
    enabled: !!questionId,
  });
};

export const useAddAttempt = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      questionId,
      payload,
    }: {
      questionId: string;
      payload?: number | CreateAttemptInput;
    }) => questionsApi.addAttempt(questionId, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['practice'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      queryClient.invalidateQueries({ queryKey: ['question', variables.questionId] });
      queryClient.invalidateQueries({ queryKey: ['question', variables.questionId, 'attempts'] });
    },
  });
};

export const useResetProgress = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: questionsApi.resetProgress,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      toast.success('Progress reset');
    },
  });
};

export const useReorderQuestions = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      topicId,
      subTopicId,
      data,
    }: {
      topicId: string;
      subTopicId: string | null;
      data: { orderedIds: string[] };
    }) => questionsApi.reorder(topicId, subTopicId, data.orderedIds),
    onMutate: async ({ topicId, subTopicId, data }) => {
      await queryClient.cancelQueries({ queryKey: ['topics'] });
      const previousQueries = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });

      queryClient.setQueriesData<Topic[]>({ queryKey: ['topics'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((topic) => {
          if (topic.id !== topicId) return topic;
          if (!subTopicId) {
            const newQs = [...(topic.questions || [])].sort(
              (a, b) => data.orderedIds.indexOf(a.id) - data.orderedIds.indexOf(b.id)
            );
            return { ...topic, questions: newQs };
          }
          return {
            ...topic,
            subTopics: (topic.subTopics || []).map((st) => {
              if (st.id !== subTopicId) return st;
              const newQs = [...(st.questions || [])].sort(
                (a, b) => data.orderedIds.indexOf(a.id) - data.orderedIds.indexOf(b.id)
              );
              return { ...st, questions: newQs };
            }),
          };
        });
      });

      return { previousQueries };
    },
    onError: (_err, _variables, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
    },
  });
};
