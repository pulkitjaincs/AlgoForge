import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiApi, StudyPath } from '../api/ai';
import { useUser } from './useAuth';
import {
  AICoachPlan,
  SocraticHintInput,
  SocraticHintResponse,
  GenerateStudyPathInput,
} from '@algoforge/shared';
import { toast } from 'sonner';

export function getCoachCooldownKey(userId?: string | null): string {
  return `ai_coach_last_refresh:${userId || 'anon'}`;
}

export const useAICoachPlan = () => {
  return useQuery<AICoachPlan>({
    queryKey: ['ai', 'coach'],
    queryFn: () => aiApi.getCoachPlan(false),
    staleTime: 60 * 60 * 1000,
  });
};

export const useRefreshAICoachPlan = () => {
  const queryClient = useQueryClient();
  const { data: user } = useUser();

  return useMutation({
    mutationFn: () => aiApi.getCoachPlan(true),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai', 'coach'], data);
      try {
        localStorage.setItem(getCoachCooldownKey(user?.id), Date.now().toString());
      } catch {
        // ignore storage errors
      }
      toast.success('AI Coach study plan updated');
    },
  });
};

export const useSocraticHint = () => {
  return useMutation<SocraticHintResponse, Error, SocraticHintInput>({
    mutationFn: (data: SocraticHintInput) => aiApi.getHint(data),
  });
};

export const useActiveStudyPath = () => {
  return useQuery<StudyPath | null>({
    queryKey: ['ai', 'study-path', 'active'],
    queryFn: aiApi.getActiveStudyPath,
  });
};

export const useGenerateStudyPath = () => {
  const queryClient = useQueryClient();
  return useMutation<StudyPath, Error, GenerateStudyPathInput>({
    mutationFn: (data: GenerateStudyPathInput) => aiApi.generateStudyPath(data),
    onSuccess: (path) => {
      queryClient.setQueryData(['ai', 'study-path', 'active'], path);
      toast.success('Adaptive study roadmap generated');
    },
  });
};

export const useRebalanceStudyPath = () => {
  const queryClient = useQueryClient();
  return useMutation<StudyPath, Error, string>({
    mutationFn: (id: string) => aiApi.rebalanceStudyPath(id),
    onSuccess: (path) => {
      queryClient.setQueryData(['ai', 'study-path', 'active'], path);
      toast.success('Study roadmap rebalanced');
    },
  });
};
