import { Request, Response } from 'express';
import * as integrationService from '../services/integration.service.js';
import { AppError } from '../utils/AppError.js';

export const getIntegrations = async (req: Request, res: Response) => {
  const integrations = await integrationService.getIntegrations(req.user!.id);
  res.status(200).json({ success: true, data: integrations });
};

export const linkIntegration = async (req: Request, res: Response) => {
  const { platform, username, accessToken } = req.body;
  const result = await integrationService.linkIntegration(req.user!.id, platform, username, accessToken);
  const { _warning, accessToken: _stripped, ...data } = result as any;
  res.status(201).json({
    success: true,
    data: {
      ...data,
      warning: _warning || null,
    },
  });
};

export const unlinkIntegration = async (req: Request, res: Response) => {
  const { platform } = req.params;
  await integrationService.unlinkIntegration(req.user!.id, platform as string);
  res.status(200).json({ success: true, data: { message: `Unlinked ${platform}` } });
};

export const syncIntegrations = async (req: Request, res: Response) => {
  const result = await integrationService.syncAllIntegrations(req.user!.id);
  res.status(202).json({ success: true, data: result });
};

export const streamSyncIntegrations = async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let isAborted = false;
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 15000);

  req.on('close', () => {
    isAborted = true;
    clearInterval(heartbeat);
  });

  try {
    const result = await integrationService.syncUserPlatformsDirect(req.user!.id, (update) => {
      if (!isAborted && !res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'progress', ...update })}\n\n`);
      }
    });

    if (!isAborted && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'complete', percent: 100, ...result })}\n\n`);
      res.end();
    }
  } catch (err: unknown) {
    const safeMessage = err instanceof AppError ? err.message : 'Platform synchronization failed';
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: safeMessage })}\n\n`);
      res.end();
    }
  } finally {
    clearInterval(heartbeat);
  }
};

export const getHeatmap = async (req: Request, res: Response) => {
  const data = await integrationService.getAggregatedHeatmap(req.user!.id);
  res.status(200).json({ success: true, data });
};
