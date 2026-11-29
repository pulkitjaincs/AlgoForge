import { useMutation, useQueryClient } from '@tanstack/react-query';
import { subtopicsApi } from '../api/subtopics';
import { toast } from 'sonner';
import { Topic } from '@algoforge/shared';

export const useCreateSubTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, data }: { topicId: string; data: { title: string } }) =>
      subtopicsApi.create(topicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      toast.success('Sub-topic created');
    },
  });
};

export const useUpdateSubTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ subTopicId, data }: { subTopicId: string; data: { title: string } }) =>
      subtopicsApi.update(subTopicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      toast.success('Sub-topic updated');
    },
  });
};

export const useDeleteSubTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, subTopicId }: { topicId: string; subTopicId: string }) =>
      subtopicsApi.delete(topicId, subTopicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      toast.success('Sub-topic moved to trash');
    },
  });
};

export const useReorderSubTopics = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, data }: { topicId: string; data: { orderedIds: string[] } }) =>
      subtopicsApi.reorder(topicId, data),
    onMutate: async ({ topicId, data }) => {
      await queryClient.cancelQueries({ queryKey: ['topics'] });
      const previousQueries = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });

      queryClient.setQueriesData<Topic[]>({ queryKey: ['topics'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((topic) => {
          if (topic.id !== topicId || !Array.isArray(topic.subTopics)) return topic;
          const newSubTopics = [...topic.subTopics].sort(
            (a, b) => data.orderedIds.indexOf(a.id) - data.orderedIds.indexOf(b.id)
          );
          return { ...topic, subTopics: newSubTopics };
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
