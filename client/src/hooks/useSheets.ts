import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  sheetsApi,
  GetPublicSheetsParams,
  PublicSheetsResponse,
  ImportPreviewResult,
} from '../api/sheets';
import {
  SheetAgentPlanInput,
  SheetAgentApplyInput,
  ImportPreviewInput,
  PublishSheetInput,
} from '@algoforge/shared';
import { toast } from 'sonner';

export const usePublicSheets = (params?: GetPublicSheetsParams) => {
  return useQuery<PublicSheetsResponse>({
    queryKey: ['sheets', 'public', params || {}],
    queryFn: async () => {
      const res: any = await sheetsApi.getPublicSheets(params);
      if (Array.isArray(res)) {
        return {
          sheets: res,
          pagination: { total: res.length, page: 1, limit: res.length || 20, totalPages: 1 },
        };
      }
      return {
        sheets: res?.sheets || [],
        pagination: res?.pagination || {
          total: res?.sheets?.length || 0,
          page: params?.page || 1,
          limit: params?.limit || 12,
          totalPages: 1,
        },
      };
    },
  });
};

export const useMySheets = () => {
  return useQuery<any[]>({
    queryKey: ['sheets', 'my'],
    queryFn: () => sheetsApi.getMySheets(),
  });
};

export const useSheetDetails = (sheetId?: string) => {
  return useQuery({
    queryKey: ['sheets', sheetId],
    queryFn: () => (sheetId ? sheetsApi.getSheetById(sheetId) : null),
    enabled: !!sheetId,
  });
};

export const usePublishSheet = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: PublishSheetInput) => sheetsApi.publishSheet(data),
    onSuccess: () => {
      toast.success('Sheet published to community!');
      queryClient.invalidateQueries({ queryKey: ['sheets', 'public'] });
      queryClient.invalidateQueries({ queryKey: ['sheets', 'my'] });
    },
  });
};

export type CloneSheetVariables =
  | string
  | { id: string; selectedTopicIndexes?: number[] };

export const useCloneSheet = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (arg: CloneSheetVariables) =>
      typeof arg === 'string'
        ? sheetsApi.cloneSheet(arg)
        : sheetsApi.cloneSheet(arg.id, arg.selectedTopicIndexes),
    onSuccess: (data: any) => {
      if (data?.jobId) {
        toast.success(data?.message || 'Cloning sheet in background...');
        queryClient.invalidateQueries({ queryKey: ['jobs'] });
      } else {
        toast.success(data?.message || 'Sheet cloned to your workspace!');
        queryClient.invalidateQueries({ queryKey: ['topics'] });
        queryClient.invalidateQueries({ queryKey: ['topicStats'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      }
      queryClient.invalidateQueries({ queryKey: ['sheets', 'public'] });
    },
  });
};

export const useDeleteSheet = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sheetId: string) => sheetsApi.deleteSheet(sheetId),
    onSuccess: () => {
      toast.success('Sheet deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['sheets', 'public'] });
      queryClient.invalidateQueries({ queryKey: ['sheets', 'my'] });
    },
  });
};

export const useSheetAgentPlan = () => {
  return useMutation({
    mutationFn: (data: SheetAgentPlanInput) => sheetsApi.planSheetAction(data),
  });
};

export const useSheetAgentApply = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SheetAgentApplyInput) => sheetsApi.applySheetAction(data),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Sheet changes applied successfully!');
      queryClient.invalidateQueries({ queryKey: ['topics'] });
      queryClient.invalidateQueries({ queryKey: ['topicStats'] });
      queryClient.invalidateQueries({ queryKey: ['sheets', 'public'] });
      queryClient.invalidateQueries({ queryKey: ['sheets', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['review'] });
    },
  });
};

export const useImportPreview = () => {
  return useMutation<ImportPreviewResult, Error, ImportPreviewInput>({
    mutationFn: (data: ImportPreviewInput) => sheetsApi.importPreview(data),
  });
};
