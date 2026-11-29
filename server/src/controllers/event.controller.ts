import { Request, Response } from 'express';
import { eventService } from '../services/event.service.js';

export const streamEvents = async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const headerLastId = req.headers['last-event-id'];
  const queryLastId = typeof req.query?.lastEventId === 'string' ? req.query.lastEventId : undefined;
  const lastEventId = typeof headerLastId === 'string' ? headerLastId : queryLastId;

  await eventService.subscribeUser(userId, lastEventId, res, req);
};
