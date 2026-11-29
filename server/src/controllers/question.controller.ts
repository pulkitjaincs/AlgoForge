import { Request, Response } from 'express';
import * as questionService from '../services/question.service.js';

export const create = async (req: Request, res: Response) => {
  const { topicId, subTopicId } = req.params;
  const parsedSubTopicId = !subTopicId || (subTopicId as string) === 'null' ? null : (subTopicId as string);
  const question = await questionService.createQuestion(
    req.user!.id,
    topicId as string,
    parsedSubTopicId,
    req.body
  );
  res.status(201).json({ success: true, data: question });
};

export const getById = async (req: Request, res: Response) => {
  const question = await questionService.getQuestionById(req.user!.id, req.params.questionId as string);
  res.status(200).json({ success: true, data: question });
};

export const update = async (req: Request, res: Response) => {
  const question = await questionService.updateQuestion(
    req.user!.id,
    req.params.questionId as string,
    req.body
  );
  res.status(200).json({ success: true, data: question });
};

export const updateNotes = async (req: Request, res: Response) => {
  const question = await questionService.updateQuestionNotes(
    req.user!.id,
    req.params.questionId as string,
    req.body
  );
  res.status(200).json({ success: true, data: question });
};

export const toggleSolved = async (req: Request, res: Response) => {
  const question = await questionService.toggleSolved(req.user!.id, req.params.questionId as string);
  res.status(200).json({ success: true, data: question });
};

export const toggleStarred = async (req: Request, res: Response) => {
  const question = await questionService.toggleStarred(req.user!.id, req.params.questionId as string);
  res.status(200).json({ success: true, data: question });
};

export const remove = async (req: Request, res: Response) => {
  await questionService.deleteQuestion(req.user!.id, req.params.questionId as string);
  res.status(200).json({ success: true, data: {} });
};

export const addAttempt = async (req: Request, res: Response) => {
  const question = await questionService.addAttempt(
    req.user!.id,
    req.params.questionId as string,
    req.body
  );
  res.status(201).json({ success: true, data: question });
};

export const getAttempts = async (req: Request, res: Response) => {
  const attempts = await questionService.getQuestionAttempts(req.user!.id, req.params.questionId as string);
  res.status(200).json({ success: true, data: attempts });
};

export const reorder = async (req: Request, res: Response) => {
  await questionService.reorderQuestions(req.user!.id, req.body.orderedIds);
  res.status(200).json({ success: true, data: { message: 'Questions reordered' } });
};
