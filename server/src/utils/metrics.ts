import { Request, Response, NextFunction } from 'express';

const DURATION_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];

const escapeLabel = (val: string): string =>
  val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');

const formatLabels = (labels: Record<string, string | number>): string => {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  return `{${entries.map(([k, v]) => `${k}="${escapeLabel(String(v))}"`).join(',')}}`;
};

const httpRequestsTotal = new Map<string, number>();
const httpDurationBuckets = new Map<string, number[]>();
const httpDurationSum = new Map<string, number>();
const httpDurationCount = new Map<string, number>();
const externalApiErrorsTotal = new Map<string, number>();
const jobsProcessedTotal = new Map<string, number>();

let cacheHitsTotal = 0;
let cacheMissesTotal = 0;

export const metrics = {
  recordHttpRequest(method: string, route: string, status: number, durationMs: number): void {
    const labelKey = formatLabels({ method, route, status });
    httpRequestsTotal.set(labelKey, (httpRequestsTotal.get(labelKey) || 0) + 1);

    let buckets = httpDurationBuckets.get(labelKey);
    if (!buckets) {
      buckets = new Array(DURATION_BUCKETS.length).fill(0);
      httpDurationBuckets.set(labelKey, buckets);
    }
    for (let i = 0; i < DURATION_BUCKETS.length; i++) {
      if (durationMs <= DURATION_BUCKETS[i]) {
        buckets[i] += 1;
      }
    }
    httpDurationSum.set(labelKey, (httpDurationSum.get(labelKey) || 0) + durationMs);
    httpDurationCount.set(labelKey, (httpDurationCount.get(labelKey) || 0) + 1);
  },

  recordCacheHit(): void {
    cacheHitsTotal += 1;
  },

  recordCacheMiss(): void {
    cacheMissesTotal += 1;
  },

  recordExternalApiError(host: string): void {
    const key = formatLabels({ host });
    externalApiErrorsTotal.set(key, (externalApiErrorsTotal.get(key) || 0) + 1);
  },

  recordJobProcessed(queue: string, job: string, status: 'completed' | 'failed'): void {
    const key = formatLabels({ queue, job, status });
    jobsProcessedTotal.set(key, (jobsProcessedTotal.get(key) || 0) + 1);
  },

  reset(): void {
    httpRequestsTotal.clear();
    httpDurationBuckets.clear();
    httpDurationSum.clear();
    httpDurationCount.clear();
    externalApiErrorsTotal.clear();
    jobsProcessedTotal.clear();
    cacheHitsTotal = 0;
    cacheMissesTotal = 0;
  },
};

export const metricsMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const path = req.path || '';
  if (path === '/api/v1/health/live' || path === '/api/v1/health/metrics') {
    next();
    return;
  }

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsedNs = process.hrtime.bigint() - start;
    const durationMs = Number(elapsedNs) / 1_000_000;
    const routePath = req.route?.path
      ? `${req.baseUrl || ''}${typeof req.route.path === 'string' ? req.route.path : ''}`
      : req.baseUrl || path || 'unmatched';
    metrics.recordHttpRequest(req.method, routePath, res.statusCode, durationMs);
  });
  next();
};

export const renderMetrics = (): string => {
  const lines: string[] = [];

  lines.push('# HELP http_requests_total Total number of HTTP requests');
  lines.push('# TYPE http_requests_total counter');
  for (const [labels, count] of httpRequestsTotal.entries()) {
    lines.push(`http_requests_total${labels} ${count}`);
  }

  lines.push('# HELP http_request_duration_ms HTTP request duration in milliseconds');
  lines.push('# TYPE http_request_duration_ms histogram');
  for (const [labels, buckets] of httpDurationBuckets.entries()) {
    const inner = labels.slice(1, -1);
    const prefix = inner ? `${inner},` : '';
    for (let i = 0; i < DURATION_BUCKETS.length; i++) {
      lines.push(`http_request_duration_ms_bucket{${prefix}le="${DURATION_BUCKETS[i]}"} ${buckets[i]}`);
    }
    const totalCount = httpDurationCount.get(labels) || 0;
    const totalSum = httpDurationSum.get(labels) || 0;
    lines.push(`http_request_duration_ms_bucket{${prefix}le="+Inf"} ${totalCount}`);
    lines.push(`http_request_duration_ms_sum${labels} ${totalSum.toFixed(3)}`);
    lines.push(`http_request_duration_ms_count${labels} ${totalCount}`);
  }

  lines.push('# HELP cache_hits_total Total number of cache hits');
  lines.push('# TYPE cache_hits_total counter');
  lines.push(`cache_hits_total ${cacheHitsTotal}`);

  lines.push('# HELP cache_misses_total Total number of cache misses');
  lines.push('# TYPE cache_misses_total counter');
  lines.push(`cache_misses_total ${cacheMissesTotal}`);

  lines.push('# HELP external_api_errors_total Total number of external API errors');
  lines.push('# TYPE external_api_errors_total counter');
  for (const [labels, count] of externalApiErrorsTotal.entries()) {
    lines.push(`external_api_errors_total${labels} ${count}`);
  }

  lines.push('# HELP jobs_processed_total Total number of BullMQ jobs processed');
  lines.push('# TYPE jobs_processed_total counter');
  for (const [labels, count] of jobsProcessedTotal.entries()) {
    lines.push(`jobs_processed_total${labels} ${count}`);
  }

  return `${lines.join('\n')}\n`;
};
