import { Request, Response } from 'express';
import { getGlobalProgressStats } from '../services/stats.service.js';
import { AppError } from '../utils/AppError.js';

export const getStats = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }
  const stats = await getGlobalProgressStats(req.user.id);
  res.json({ success: true, data: stats });
};
