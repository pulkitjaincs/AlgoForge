import { apiClient } from './client';
import { CreateRoomInput } from '@algoforge/shared';

export interface StudyRoomParticipant {
  id: string;
  userId: string;
  username?: string | null;
  name: string;
  solvedCount: number;
  solvedQuestionIds?: string[];
  joinedAt: string;
}

export interface StudyRoom {
  id: string;
  groupId?: string | null;
  hostId: string;
  title: string;
  inviteCode: string;
  durationMinutes: number;
  status: 'WAITING' | 'ACTIVE' | 'COMPLETED' | string;
  startsAt?: string | null;
  endsAt?: string | null;
  questionIds: string[];
  questions?: Array<{ id: string; title: string; difficulty?: string; problemUrl?: string }>;
  participants: StudyRoomParticipant[];
}

export const roomsApi = {
  createRoom: (data: CreateRoomInput): Promise<StudyRoom> => apiClient.post('/rooms', data),
  joinRoom: (code: string): Promise<StudyRoom> =>
    apiClient.post(`/rooms/${encodeURIComponent(code)}/join`, { inviteCode: code }),
  getRoom: (id: string): Promise<StudyRoom> => apiClient.get(`/rooms/${encodeURIComponent(id)}`),
  startRoom: (id: string): Promise<StudyRoom> => apiClient.post(`/rooms/${encodeURIComponent(id)}/start`),
  markSolved: (id: string, questionId: string): Promise<any> =>
    apiClient.post(`/rooms/${encodeURIComponent(id)}/solve`, { questionId }),
};
