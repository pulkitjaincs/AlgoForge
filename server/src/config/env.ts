import crypto from 'crypto';
import { z } from 'zod';

const DEV_CSRF_FALLBACK = 'algoforge-dev-only-csrf-secret-key-min-32-chars';

const rawEnvSchema = z.object({
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid connection string'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CSRF_SECRET: z.string().min(32, 'CSRF_SECRET must be at least 32 characters').optional(),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().optional(),
  REDIS_URL: z.string().url().optional(),
  SENTRY_DSN: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional().transform((val) => (val ? val.split('#')[0].trim() : undefined)),
  INTERNAL_CRON_SECRET: z.string().optional(),
  ENABLE_INLINE_WORKER: z.enum(['true', 'false']).optional(),
  CLIST_API_KEY: z.string().optional(),
  CLIST_USERNAME: z.string().optional(),
});

const envSchema = rawEnvSchema.superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production' && data.CSRF_SECRET && data.CSRF_SECRET === data.JWT_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CSRF_SECRET'],
      message: 'CSRF_SECRET must be distinct from JWT_SECRET in production',
    });
  }
}).transform((data) => ({
  ...data,
  CSRF_SECRET:
    data.CSRF_SECRET ??
    (data.NODE_ENV === 'production'
      ? crypto.createHmac('sha256', data.JWT_SECRET).update('algoforge-csrf-v1').digest('hex')
      : DEV_CSRF_FALLBACK),
  ENABLE_INLINE_WORKER: data.ENABLE_INLINE_WORKER ?? (data.NODE_ENV === 'development' ? 'true' : 'false'),
}));

export const env = envSchema.parse(process.env);
export type Env = z.infer<typeof envSchema>;
