export interface ExternalRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
}

export class ExternalHttpError extends Error {
  public readonly host: string;
  public readonly status: number;
  public readonly retryAfterMs?: number;

  constructor(host: string, status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'ExternalHttpError';
    this.host = host;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const parseRetryAfterMs = (header: string | null): number | undefined => {
  if (!header) return undefined;
  const seconds = Number(header);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 30_000);
  }
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? Math.min(delta, 30_000) : 0;
  }
  return undefined;
};

/**
 * Shared HTTP client for upstream platform APIs with strict timeouts and bounded jittered retries.
 */
export class ExternalHttpClient {
  async fetchRaw(url: string, options: ExternalRequestOptions = {}): Promise<Response> {
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname;
    const timeoutMs = options.timeoutMs ?? 10_000;
    const maxRetries = options.retries ?? 2;

    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          method: options.method || 'GET',
          headers: options.headers,
          body: options.body,
          signal: controller.signal,
        });

        if (response.ok) {
          return response;
        }

        const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
        const isRetryableStatus = response.status === 429 || response.status >= 500;
        const err = new ExternalHttpError(host, response.status, `HTTP ${response.status} from ${host}`, retryAfterMs);
        lastError = err;

        if (!isRetryableStatus || attempt === maxRetries) {
          throw err;
        }

        const backoff = retryAfterMs ?? Math.min(8000, 400 * 2 ** attempt) * (0.5 + Math.random() * 0.5);
        await sleep(backoff);
      } catch (err) {
        if (err instanceof ExternalHttpError) {
          if (err.status >= 400 && err.status < 500 && err.status !== 429) {
            throw err;
          }
          if (attempt === maxRetries) throw err;
        } else {
          lastError = err;
          if (attempt === maxRetries) throw err;
          const backoff = Math.min(8000, 400 * 2 ** attempt) * (0.5 + Math.random() * 0.5);
          await sleep(backoff);
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw lastError;
  }

  async fetchJson<T = unknown>(url: string, options: ExternalRequestOptions = {}): Promise<T> {
    const response = await this.fetchRaw(url, options);
    return (await response.json()) as T;
  }

  async fetchText(url: string, options: ExternalRequestOptions = {}): Promise<string> {
    const response = await this.fetchRaw(url, options);
    return await response.text();
  }
}

export const externalHttpClient = new ExternalHttpClient();
