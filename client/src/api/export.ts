import { apiClient } from './client';
import { ExportFormat, ExportRequestInput } from '@algoforge/shared';

export interface RequestExportResponse {
  jobId?: string;
  exportId?: string;
  status?: string;
  message?: string;
}

const FORMAT_EXTENSIONS: Record<ExportFormat, string> = {
  json: 'json',
  csv: 'csv',
  markdown: 'md',
  anki: 'txt',
};

export const exportApi = {
  requestExport: (data: ExportRequestInput = { format: 'json', includeAttempts: true, includeNotes: true }): Promise<RequestExportResponse> =>
    apiClient.post('/export', data),

  downloadExport: async (exportId?: string, fileName?: string, format: ExportFormat = 'json'): Promise<void> => {
    const endpoint = exportId ? `/export/${encodeURIComponent(exportId)}/download` : '/export/download';
    const blob = await apiClient.get<any, Blob>(endpoint, {
      responseType: 'blob',
    });

    const resolvedBlob = blob instanceof Blob ? blob : new Blob([JSON.stringify(blob, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(resolvedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || `algoforge-export.${FORMAT_EXTENSIONS[format] || 'json'}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
