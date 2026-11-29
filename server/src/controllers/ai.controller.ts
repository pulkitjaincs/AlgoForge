import { Request, Response } from 'express';
import * as aiService from '../services/ai.service.js';

export const getCoachPlan = async (req: Request, res: Response) => {
  const query = (res.locals.validated?.query as Record<string, unknown> | undefined) ?? req.query;
  const forceRefresh = query.force === 'true';
  const plan = await aiService.getAICoachPlan(req.user!.id, forceRefresh);
  res.status(200).json({ success: true, data: plan });
};

export const getHint = async (req: Request, res: Response) => {
  const { questionId, hintLevel, userCode, currentApproach, language, sessionId } = req.body;
  const hint = await aiService.getSocraticHint(
    req.user!.id,
    questionId,
    hintLevel,
    userCode,
    currentApproach,
    language,
    sessionId
  );
  res.status(200).json({ success: true, data: hint });
};

export const generateStudyPath = async (req: Request, res: Response) => {
  const path = await aiService.generateStudyPath(req.user!.id, req.body);
  res.status(201).json({ success: true, data: path });
};

export const getActiveStudyPath = async (req: Request, res: Response) => {
  const path = await aiService.getActiveStudyPath(req.user!.id);
  res.status(200).json({ success: true, data: path });
};

export const rebalanceStudyPath = async (req: Request, res: Response) => {
  const path = await aiService.rebalanceStudyPath(req.user!.id, req.params.id as string);
  res.status(200).json({ success: true, data: path });
};
