import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicsApi, TopicStats } from '../api/topics';
import { toast } from 'sonner';
import { Topic } from '@algoforge/shared';

export const useTopics = (queryStr: string = '') => {
  return useQuery<Topic[]>({
    queryKey: ['topics', queryStr],
    queryFn: () => topicsApi.getAll(queryStr),
  });
};

export const useTopicStats = () => {
  return useQuery<TopicStats>({
    queryKey: ['topicStats'],
    queryFn: () => topicsApi.getStats(),
  });
};

export const useCreateTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: topicsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success('Topic created');
    },
  });
};

export const useUpdateTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { title?: string; description?: string; status?: string };
    }) => topicsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      toast.success('Topic updated');
    },
  });
};

export const useDeleteTopic = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: topicsApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      toast.success('Topic moved to trash');
    },
  });
};

export const useReorderTopics = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: topicsApi.reorder,
    onMutate: async (data: { orderedIds: string[] }) => {
      await queryClient.cancelQueries({ queryKey: ['topics'] });
      const previousQueries = queryClient.getQueriesData<Topic[]>({ queryKey: ['topics'] });

      queryClient.setQueriesData<Topic[]>({ queryKey: ['topics'] }, (old) => {
        if (!Array.isArray(old)) return old;
        return [...old].sort(
          (a, b) => data.orderedIds.indexOf(a.id) - data.orderedIds.indexOf(b.id)
        );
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
