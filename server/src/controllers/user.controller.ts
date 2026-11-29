import { Request, Response } from 'express';
import * as userService from '../services/user.service.js';

export const updateProfile = async (req: Request, res: Response) => {
  const user = await userService.updateProfile(req.user!.id, req.body);
  res.status(200).json({ success: true, data: user });
};

export const updateEmail = async (req: Request, res: Response) => {
  const user = await userService.updateEmail(req.user!.id, req.body);
  res.status(200).json({ success: true, data: user });
};

export const updatePassword = async (req: Request, res: Response) => {
  await userService.updatePassword(req.user!.id, req.body);
  res.status(200).json({ success: true, data: { message: 'Password updated successfully' } });
};

export const updatePreferences = async (req: Request, res: Response) => {
  const user = await userService.updatePreferences(req.user!.id, req.body);
  res.status(200).json({ success: true, data: user });
};

export const checkUsername = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as { username?: string } | undefined) ?? req.query;
  const username = query.username as string;
  if (!username) {
    res.status(400).json({ success: false, error: 'Username is required' });
    return;
  }
  const result = await userService.checkUsername(username);
  res.status(200).json({ success: true, data: result });
};

export const getPublicProfile = async (req: Request, res: Response) => {
  const username = req.params.username as string;
  const profile = await userService.getPublicProfile(username);
  res.status(200).json({ success: true, data: profile });
};

export const getPublicProfileCard = async (req: Request, res: Response) => {
  const username = req.params.username as string;
  const svg = await userService.getPublicProfileCardSvg(username);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.status(200).send(svg);
};
