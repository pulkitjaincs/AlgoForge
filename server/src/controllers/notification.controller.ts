import { Request, Response } from 'express';
import { notificationService } from '../services/notification.service.js';

export const getNotifications = async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const data = await notificationService.getUserNotifications(userId);
  res.status(200).json({ success: true, data });
};

export const markAsRead = async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const { notificationIds } = req.body;

  if (!notificationIds || !Array.isArray(notificationIds) || notificationIds.length === 0) {
    res.status(400).json({ success: false, error: 'notificationIds array is required' });
    return;
  }

  await notificationService.markAsRead(userId, notificationIds);
  res.status(200).json({ success: true, data: { message: 'Notifications marked as read' } });
};

export const markAllAsRead = async (req: Request, res: Response) => {
  const userId = req.user!.id;
  await notificationService.markAllAsRead(userId);
  res.status(200).json({ success: true, data: { message: 'All notifications marked as read' } });
};
