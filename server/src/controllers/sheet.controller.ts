import { Request, Response } from 'express';
import * as sheetService from '../services/sheet.service.js';

export const publishSheet = async (req: Request, res: Response) => {
  const sheet = await sheetService.publishSheet(req.user!.id, req.body);
  res.status(201).json({ success: true, data: sheet });
};

export const getPublicSheets = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const page = Math.max(1, parseInt(query.page as string, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit as string, 10) || 20));
  const q = typeof query.q === 'string' ? query.q : undefined;
  const tag = typeof query.tag === 'string' ? query.tag : undefined;

  const result = await sheetService.getPublicSheets(page, limit, { q, tag });
  res.status(200).json({
    success: true,
    data: {
      sheets: result.data,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
      },
    },
  });
};

export const getSheetById = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const sheet = await sheetService.getSheetById(id, req.user?.id);
  res.status(200).json({ success: true, data: sheet });
};

export const cloneSheet = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const selectedTopicIndexes = Array.isArray(req.body?.selectedTopicIndexes)
    ? req.body.selectedTopicIndexes
    : undefined;
  const result = await sheetService.cloneSheet(req.user!.id, id, selectedTopicIndexes);
  res.status(202).json({ success: true, data: result });
};

export const deleteSheet = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const result = await sheetService.deleteSheet(req.user!.id, id);
  res.status(200).json({ success: true, data: result });
};

export const getMySheets = async (req: Request, res: Response) => {
  const sheets = await sheetService.getMySheets(req.user!.id);
  res.status(200).json({ success: true, data: sheets });
};

export const previewImport = async (req: Request, res: Response) => {
  const preview = await sheetService.previewImport(req.user!.id, req.body);
  res.status(200).json({ success: true, data: preview });
};
