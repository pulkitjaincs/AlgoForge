import { Request, Response, NextFunction } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const sanitizeString = (val: string): string => val.replace(/\0/g, '');

// Strips prototype pollution attempts, null bytes, and risky $ operators from request payloads
const sanitizeValue = (val: unknown): unknown => {
  if (typeof val === 'string') return sanitizeString(val);
  if (typeof val !== 'object' || val === null) return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);

  const cleaned: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (key.startsWith('$') || FORBIDDEN_KEYS.has(key)) continue;
    cleaned[key] = sanitizeValue((val as Record<string, unknown>)[key]);
  }
  return cleaned;
};

const sanitizeObjectInPlace = (obj: Record<string, unknown>): void => {
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || FORBIDDEN_KEYS.has(key)) {
      delete obj[key];
      continue;
    }
    obj[key] = sanitizeValue(obj[key]);
  }
};

export const sanitize = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params as Record<string, unknown>);
  }

  // Express 5 req.query is a getter on Request prototype; override via defineProperty on req instance if needed
  const query = req.query;
  if (query && typeof query === 'object' && Object.keys(query).length > 0) {
    const sanitizedQuery = sanitizeValue(query);
    Object.defineProperty(req, 'query', {
      value: sanitizedQuery,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }

  next();
};
