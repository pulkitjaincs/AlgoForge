import { Request, Response } from 'express';
import * as roomService from '../services/room.service.js';

export const createRoom = async (req: Request, res: Response) => {
  const room = await roomService.createRoom(req.user!.id, req.body);
  res.status(201).json({ success: true, data: room });
};

export const joinRoom = async (req: Request, res: Response) => {
  const code = (req.params.code as string) || (req.body.inviteCode as string);
  const room = await roomService.joinRoom(req.user!.id, code);
  res.status(200).json({ success: true, data: room });
};

export const getRoom = async (req: Request, res: Response) => {
  const room = await roomService.getRoom(req.user!.id, req.params.id as string);
  res.status(200).json({ success: true, data: room });
};

export const startRoom = async (req: Request, res: Response) => {
  const room = await roomService.startRoom(req.user!.id, req.params.id as string);
  res.status(200).json({ success: true, data: room });
};

export const solveInRoom = async (req: Request, res: Response) => {
  const room = await roomService.solveInRoom(
    req.user!.id,
    req.params.id as string,
    req.body.questionId
  );
  res.status(200).json({ success: true, data: room });
};
