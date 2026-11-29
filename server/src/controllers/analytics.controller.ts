import { Request, Response } from 'express';
import * as analyticsService from '../services/analytics.service.js';

export const getSummary = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const platformsStr = query.platforms as string | undefined;
  const platforms = platformsStr ? platformsStr.split(',').filter(Boolean) : ['local'];
  const data = await analyticsService.getSummary(req.user!.id, platforms);
  res.status(200).json({ success: true, data });
};

export const getHeatmap = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const parsedYear = query.year ? parseInt(String(query.year), 10) : undefined;
  const year = parsedYear && !Number.isNaN(parsedYear) ? parsedYear : undefined;
  const data = await analyticsService.getHeatmap(req.user!.id, year);
  res.status(200).json({ success: true, data });
};

export const getTopicMastery = async (req: Request, res: Response) => {
  const data = await analyticsService.getTopicMastery(req.user!.id);
  res.status(200).json({ success: true, data });
};

export const getWeakAreas = async (req: Request, res: Response) => {
  const data = await analyticsService.getWeakAreas(req.user!.id);
  res.status(200).json({ success: true, data });
};

export const getVelocity = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const period = (query.period as string) || 'weekly';
  const platformsStr = query.platforms as string | undefined;
  const platforms = platformsStr ? platformsStr.split(',').filter(Boolean) : ['local'];
  const data = await analyticsService.getVelocity(req.user!.id, period, platforms);
  res.status(200).json({ success: true, data });
};

export const getDiagnostics = async (req: Request, res: Response) => {
  const data = await analyticsService.getDiagnostics(req.user!.id);
  res.status(200).json({ success: true, data });
};

export const getReadiness = async (req: Request, res: Response) => {
  const data = await analyticsService.getReadiness(req.user!.id);
  res.status(200).json({ success: true, data });
};

export const getStreaks = async (req: Request, res: Response) => {
  const data = await analyticsService.getStreaks(req.user!.id);
  res.status(200).json({ success: true, data });
};
