import { Request, Response } from 'express';
import * as practiceService from '../services/practice.service.js';

export const getDailyPlan = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const pattern = typeof query.pattern === 'string' ? query.pattern : undefined;
  const plan = await practiceService.getDailyPlan(req.user!.id, pattern);
  res.status(200).json({ success: true, data: plan });
};
