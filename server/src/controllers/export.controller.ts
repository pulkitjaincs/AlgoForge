import { Request, Response } from 'express';
import * as exportService from '../services/export.service.js';

export const requestExport = async (req: Request, res: Response) => {
  const result = await exportService.requestExport(req.user!.id, req.body);
  res.status(202).json({ success: true, data: result });
};

export const listExports = async (req: Request, res: Response) => {
  const exports = await exportService.listExports(req.user!.id);
  res.status(200).json({ success: true, data: exports });
};

export const downloadExport = async (req: Request, res: Response) => {
  const { buffer, fileName, contentType } = await exportService.downloadLatestExport(req.user!.id);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Type', contentType);
  res.status(200).send(buffer);
};

export const downloadExportById = async (req: Request, res: Response) => {
  const { buffer, fileName, contentType } = await exportService.downloadExportById(
    req.user!.id,
    req.params.id as string
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Type', contentType);
  res.status(200).send(buffer);
};
