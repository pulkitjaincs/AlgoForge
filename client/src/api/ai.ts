import { apiClient } from './client';
import {
  AICoachPlan,
  SocraticHintInput,
  SocraticHintResponse,
  GenerateStudyPathInput,
} from '@algoforge/shared';

export interface StudyPathMilestone {
  week: number;
  title: string;
  focusTopics: string[];
  targetSolved: number;
  completed?: boolean;
}

export interface StudyPath {
  id: string;
  title: string;
  targetRole: string;
  targetDate?: string | null;
  weeklyHours: number;
  milestones: StudyPathMilestone[];
  status: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' | string;
  createdAt: string;
  updatedAt: string;
}

export const aiApi = {
  getCoachPlan: (force = false): Promise<AICoachPlan> =>
    apiClient.get(`/ai/coach${force ? '?force=true' : ''}`),
  getHint: (data: SocraticHintInput): Promise<SocraticHintResponse> =>
    apiClient.post('/ai/hint', data),
  generateStudyPath: (data: GenerateStudyPathInput): Promise<StudyPath> =>
    apiClient.post('/ai/paths/generate', data),
  getActiveStudyPath: (): Promise<StudyPath | null> =>
    apiClient.get('/ai/paths/active'),
  rebalanceStudyPath: (id: string): Promise<StudyPath> =>
    apiClient.post(`/ai/paths/${id}/rebalance`),
};
