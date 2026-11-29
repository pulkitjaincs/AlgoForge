import { Request, Response } from 'express';
import * as reviewService from '../services/review.service.js';

export const getQueue = async (req: Request, res: Response) => {
  const queue = await reviewService.getReviewQueue(req.user!.id);
  res.status(200).json({ success: true, data: queue });
};

export const getStats = async (req: Request, res: Response) => {
  const stats = await reviewService.getReviewStats(req.user!.id);
  res.status(200).json({ success: true, data: stats });
};

export const getForecast = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const parsedDays = query.days ? parseInt(String(query.days), 10) : 14;
  const days = Number.isNaN(parsedDays) ? 14 : parsedDays;
  const forecast = await reviewService.getReviewForecast(req.user!.id, days);
  res.status(200).json({ success: true, data: forecast });
};
