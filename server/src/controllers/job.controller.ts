import { Request, Response } from 'express';
import { jobService } from '../services/job.service.js';

export const listJobs = async (req: Request, res: Response) => {
  const limitRaw = Number(req.query.limit);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 25;
  const jobs = await jobService.listUserJobs(req.user!.id, limit);
  res.status(200).json({ success: true, data: jobs });
};

export const retryJob = async (req: Request, res: Response) => {
  const jobId = String(req.params.id);
  const job = await jobService.retryJob(req.user!.id, jobId);
  res.status(202).json({ success: true, data: job });
};
