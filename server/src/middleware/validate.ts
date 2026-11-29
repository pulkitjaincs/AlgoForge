import { Request, Response, NextFunction } from 'express';

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
  [key: string]: unknown;
}

export const validate = (schema: { parse: (val: unknown) => ValidatedRequestData }) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.parse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (parsed.body !== undefined) {
      req.body = parsed.body;
    }
    if (parsed.params && typeof parsed.params === 'object') {
      Object.assign(req.params, parsed.params);
    }

    // Express 5 req.query is a read-only getter; expose validated values on res.locals.validated
    res.locals.validated = parsed;
    next();
  };
};
