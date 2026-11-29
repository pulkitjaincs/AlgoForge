import { useMutation, useQueryClient } from '@tanstack/react-query';
import { exportApi } from '../api/export';
import { ExportFormat, ExportRequestInput } from '@algoforge/shared';
import { toast } from 'sonner';

export const useRequestExport = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data?: ExportRequestInput | void) =>
      exportApi.requestExport(data || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast.success("Export queued — you'll get a live download prompt when ready");
    },
  });
};

export const useDownloadExport = () => {
  return useMutation({
    mutationFn: ({
      exportId,
      fileName,
      format,
    }: {
      exportId?: string;
      fileName?: string;
      format?: ExportFormat;
    }) => exportApi.downloadExport(exportId, fileName, format),
  });
};
