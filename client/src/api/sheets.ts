import { apiClient } from './client';
import {
  SheetAgentPlanInput,
  SheetActionDiff,
  SheetAgentApplyInput,
  ImportPreviewInput,
  PublishSheetInput,
} from '@algoforge/shared';

export interface SheetPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PublicSheetsResponse {
  sheets: any[];
  pagination: SheetPagination;
}

export interface GetPublicSheetsParams {
  q?: string;
  tag?: string;
  page?: number;
  limit?: number;
}

export interface ImportPreviewResult {
  summary: {
    totalIncoming: number;
    newCount: number;
    duplicateCount: number;
  };
  duplicates: Array<{
    title: string;
    topic: string;
    existingQuestionId?: string;
  }>;
  topics: any[];
}

export const sheetsApi = {
  getPublicSheets: (params?: GetPublicSheetsParams): Promise<PublicSheetsResponse> =>
    apiClient.get('/sheets', { params }),
  getSheetById: (id: string): Promise<any> => apiClient.get(`/sheets/${id}`),
  publishSheet: (data: PublishSheetInput): Promise<any> =>
    apiClient.post('/sheets/publish', data),
  cloneSheet: (id: string, selectedTopicIndexes?: number[]): Promise<any> =>
    apiClient.post(`/sheets/${id}/clone`, selectedTopicIndexes ? { selectedTopicIndexes } : {}),
  deleteSheet: (id: string): Promise<any> => apiClient.delete(`/sheets/${id}`),
  getMySheets: (): Promise<any[]> => apiClient.get('/sheets/my-sheets'),
  planSheetAction: (data: SheetAgentPlanInput): Promise<SheetActionDiff> =>
    apiClient.post('/sheets/agent/plan', data),
  applySheetAction: (data: SheetAgentApplyInput): Promise<any> =>
    apiClient.post('/sheets/agent/apply', data),
  importPreview: (data: ImportPreviewInput): Promise<ImportPreviewResult> =>
    apiClient.post('/sheets/import/preview', data),
};
