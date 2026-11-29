import { apiClient } from './client';
import {
  Question,
  QuestionAttempt,
  CreateAttemptInput,
  StructuredNotes,
} from '@algoforge/shared';

export const questionsApi = {
  getById: (questionId: string): Promise<Question> =>
    apiClient.get(`/questions/${questionId}`),
  create: (
    topicId: string,
    subTopicId: string | null,
    data: Partial<Question>
  ): Promise<Question> => {
    const url = subTopicId
      ? `/topics/${topicId}/subtopics/${subTopicId}/questions`
      : `/topics/${topicId}/questions`;
    return apiClient.post(url, data);
  },
  update: (questionId: string, data: Partial<Question>): Promise<Question> =>
    apiClient.put(`/questions/${questionId}`, data),
  delete: (_topicId: string, _subTopicId: string | null, questionId: string): Promise<void> =>
    apiClient.delete(`/questions/${questionId}`),
  toggleSolved: (questionId: string): Promise<Question> =>
    apiClient.patch(`/questions/${questionId}/solved`),
  toggleStarred: (questionId: string): Promise<Question> =>
    apiClient.patch(`/questions/${questionId}/star`),
  updateNotes: (
    questionId: string,
    notes: string | StructuredNotes
  ): Promise<Question> => {
    if (typeof notes === 'string') {
      return apiClient.put(`/questions/${questionId}/notes`, { notes });
    }
    return apiClient.put(`/questions/${questionId}/notes`, {
      notes,
      approach: notes.approach,
      edgeCases: notes.edgeCases,
      complexity: notes.complexity,
    });
  },
  getAttempts: (questionId: string): Promise<QuestionAttempt[]> =>
    apiClient.get(`/questions/${questionId}/attempts`),
  addAttempt: (
    questionId: string,
    confidenceOrPayload?: number | CreateAttemptInput
  ): Promise<Question> => {
    const payload =
      typeof confidenceOrPayload === 'number' || confidenceOrPayload === undefined
        ? { confidence: confidenceOrPayload }
        : confidenceOrPayload;
    return apiClient.post(`/questions/${questionId}/attempts`, payload);
  },
  reorder: (
    topicId: string,
    subTopicId: string | null,
    questionIds: string[]
  ): Promise<void> => {
    const url = subTopicId
      ? `/topics/${topicId}/subtopics/${subTopicId}/questions/reorder`
      : `/topics/${topicId}/questions/reorder`;
    return apiClient.put(url, { orderedIds: questionIds });
  },
  resetProgress: (): Promise<void> => apiClient.post('/topics/reset-progress'),
};
