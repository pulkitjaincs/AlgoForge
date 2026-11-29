import { Request, Response } from 'express';
import * as groupService from '../services/group.service.js';
import type { LeaderboardWindow, LeaderboardSource } from '../repositories/group.repository.js';

export const createGroup = async (req: Request, res: Response) => {
  const group = await groupService.createGroup(req.user!.id, req.body);
  res.status(201).json({ success: true, data: group });
};

export const joinGroup = async (req: Request, res: Response) => {
  const group = await groupService.joinGroup(req.user!.id, req.body);
  res.status(200).json({ success: true, data: group });
};

export const getGroup = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const group = await groupService.getGroup(req.user!.id, id);
  res.status(200).json({ success: true, data: group });
};

export const getMyGroups = async (req: Request, res: Response) => {
  const groups = await groupService.getMyGroups(req.user!.id);
  res.status(200).json({ success: true, data: groups });
};

export const leaveGroup = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  await groupService.leaveGroup(req.user!.id, id);
  res.status(200).json({ success: true, data: { message: 'Successfully left the group' } });
};

export const getLeaderboard = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const rawWindow = String(query.window || '7d');
  const window: LeaderboardWindow =
    rawWindow === '30d' || rawWindow === 'all' ? rawWindow : '7d';
  const rawSource = String(query.source || 'combined');
  const source: LeaderboardSource = rawSource === 'local' ? 'local' : 'combined';

  const leaderboard = await groupService.getLeaderboard(req.user!.id, id, window, source);
  res.status(200).json({ success: true, data: leaderboard });
};

export const getFeed = async (req: Request, res: Response) => {
  const feed = await groupService.getFeed(req.user!.id, req.params.id as string);
  res.status(200).json({ success: true, data: feed });
};

export const createChallenge = async (req: Request, res: Response) => {
  const challenge = await groupService.createChallenge(req.user!.id, req.params.id as string, req.body);
  res.status(201).json({ success: true, data: challenge });
};
