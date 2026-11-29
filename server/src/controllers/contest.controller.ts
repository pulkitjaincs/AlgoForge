import { Request, Response } from 'express';
import * as contestService from '../services/contest.service.js';

export const getContests = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const platform = typeof query.platform === 'string' ? query.platform : undefined;
  const status = typeof query.status === 'string' ? query.status : undefined;

  const contests = await contestService.getUpcomingContests(platform, status);
  res.status(200).json({
    success: true,
    data: contests,
  });
};

export const getUserContestRatings = async (req: Request, res: Response) => {
  const ratings = await contestService.getUserContestRatings(req.user!.id);
  res.status(200).json({
    success: true,
    data: ratings,
  });
};

export const getReminders = async (req: Request, res: Response) => {
  const reminders = await contestService.getUserContestReminders(req.user!.id);
  res.status(200).json({ success: true, data: reminders });
};

export const createReminder = async (req: Request, res: Response) => {
  const reminder = await contestService.upsertContestReminder(
    req.user!.id,
    req.params.id as string,
    req.body
  );
  res.status(201).json({ success: true, data: reminder });
};

export const deleteReminder = async (req: Request, res: Response) => {
  await contestService.deleteContestReminder(req.user!.id, req.params.id as string);
  res.status(200).json({ success: true, data: { message: 'Contest reminder removed' } });
};
