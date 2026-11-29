import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trashApi, TrashItem } from '../api/trash';
import { toast } from 'sonner';

export const useTrash = () => {
  return useQuery<TrashItem[]>({
    queryKey: ['trash'],
    queryFn: trashApi.getTrash,
  });
};

export const useRestoreTrash = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, type }: { id: string; type: string }) => trashApi.restore(id, type),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      toast.success('Item restored');
    },
  });
};

export const useDeleteTrash = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, type }: { id: string; type: string }) =>
      trashApi.permanentDelete(id, type),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      toast.success('Item permanently deleted');
    },
  });
};

export const useEmptyTrash = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: trashApi.emptyTrash,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      toast.success('Trash emptied');
    },
  });
};

export const useRestoreAllTrash = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: trashApi.restoreAll,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
      toast.success('All items restored');
    },
  });
};
