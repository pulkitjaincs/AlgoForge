import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { roomsApi, StudyRoom } from '../api/rooms';
import { CreateRoomInput } from '@algoforge/shared';
import { toast } from 'sonner';

export const useRoomDetail = (roomId?: string) => {
  return useQuery<StudyRoom>({
    queryKey: ['rooms', roomId],
    queryFn: () => roomsApi.getRoom(roomId!),
    enabled: !!roomId,
  });
};

export const useCreateRoom = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateRoomInput) => roomsApi.createRoom(data),
    onSuccess: (room) => {
      queryClient.setQueryData(['rooms', room.id], room);
      toast.success('Study room created');
    },
  });
};

export const useJoinRoom = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => roomsApi.joinRoom(code),
    onSuccess: (room) => {
      queryClient.setQueryData(['rooms', room.id], room);
      toast.success(`Joined room "${room.title}"`);
    },
  });
};

export const useStartRoom = (roomId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => roomsApi.startRoom(roomId),
    onSuccess: (room) => {
      queryClient.setQueryData(['rooms', roomId], room);
      toast.success('Mock sprint started!');
    },
  });
};

export const useMarkRoomSolved = (roomId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => roomsApi.markSolved(roomId, questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms', roomId] });
      toast.success('Solve recorded in room');
    },
  });
};
