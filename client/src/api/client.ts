import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _csrfRetry?: boolean;
  _gatewayRetries?: number;
  _slowTimer?: ReturnType<typeof setTimeout>;
  skipErrorToast?: boolean;
}

export const apiClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  timeout: 15000,
});

// Cold-start / slow-request observer (triggers ServerWakingBanner after >2.5s)
type SlowListener = (isSlow: boolean) => void;
const slowListeners = new Set<SlowListener>();
let activeSlowRequests = 0;

export function subscribeSlowServer(listener: SlowListener): () => void {
  slowListeners.add(listener);
  return () => {
    slowListeners.delete(listener);
  };
}

function notifySlowListeners() {
  const isSlow = activeSlowRequests > 0;
  slowListeners.forEach((fn) => fn(isSlow));
}

function markRequestStart(config: RetriableRequestConfig) {
  config._slowTimer = setTimeout(() => {
    activeSlowRequests += 1;
    notifySlowListeners();
    (config as any)._countedSlow = true;
  }, 2500);
}

function markRequestEnd(config?: RetriableRequestConfig) {
  if (!config) return;
  if (config._slowTimer) {
    clearTimeout(config._slowTimer);
    config._slowTimer = undefined;
  }
  if ((config as any)._countedSlow) {
    (config as any)._countedSlow = false;
    activeSlowRequests = Math.max(0, activeSlowRequests - 1);
    notifySlowListeners();
  }
}

// Single-flight CSRF lock
let csrfToken: string | null = null;
let csrfPromise: Promise<string | null> | null = null;

export function resetCsrfToken() {
  csrfToken = null;
  csrfPromise = null;
}

const fetchCsrfToken = async (): Promise<string | null> => {
  if (csrfToken) return csrfToken;
  if (!csrfPromise) {
    csrfPromise = axios
      .get('/api/v1/csrf-token', { withCredentials: true, timeout: 15000 })
      .then((res) => {
        const token = res.data?.token || res.data?.data?.token || null;
        csrfToken = token;
        return token;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
};

// Single-flight 401 refresh mutex
let refreshPromise: Promise<void> | null = null;

const refreshSession = async (): Promise<void> => {
  if (!refreshPromise) {
    refreshPromise = axios
      .post('/api/v1/auth/refresh', {}, { withCredentials: true, timeout: 15000 })
      .then(() => {
        resetCsrfToken();
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

export function extractApiError(err: any, fallback = 'Something went wrong'): string {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function notifyApiError(err: any, fallback = 'Something went wrong'): void {
  if (err?.__toastShown) return;
  toast.error(extractApiError(err, fallback));
  if (err && typeof err === 'object') {
    err.__toastShown = true;
  }
}

const PUBLIC_PATHS = ['/', '/login', '/register', '/discover'];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname) || pathname.startsWith('/u/');
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

apiClient.interceptors.request.use(async (config) => {
  const reqConfig = config as RetriableRequestConfig;
  markRequestStart(reqConfig);

  const method = (reqConfig.method || 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method)) {
    const token = await fetchCsrfToken();
    if (token) {
      reqConfig.headers['x-csrf-token'] = token;
    }
  }
  return reqConfig;
});

apiClient.interceptors.response.use(
  (response) => {
    markRequestEnd(response.config as RetriableRequestConfig);
    if (
      response.data &&
      typeof response.data === 'object' &&
      'success' in response.data &&
      response.data.success !== undefined
    ) {
      return response.data.data;
    }
    return response.data;
  },
  async (error: AxiosError<any>) => {
    const originalRequest = error.config as RetriableRequestConfig | undefined;
    markRequestEnd(originalRequest);

    const status = error.response?.status;
    const url = originalRequest?.url || '';

    // 1. Silent jittered retry (max 2) on 502/503/504 GETs
    if (
      originalRequest &&
      (originalRequest.method || 'get').toLowerCase() === 'get' &&
      (status === 502 || status === 503 || status === 504)
    ) {
      const retries = originalRequest._gatewayRetries || 0;
      if (retries < 2) {
        originalRequest._gatewayRetries = retries + 1;
        const delayMs = 600 * Math.pow(2, retries) + Math.floor(Math.random() * 250);
        await sleep(delayMs);
        return apiClient(originalRequest);
      }
    }

    // 2. Single-retry CSRF reset on 403 EBADCSRFTOKEN
    const errorCode = error.response?.data?.code;
    const errorMsg = String(error.response?.data?.error || error.response?.data?.message || '');
    if (
      originalRequest &&
      status === 403 &&
      !originalRequest._csrfRetry &&
      (errorCode === 'EBADCSRFTOKEN' || errorMsg.toLowerCase().includes('csrf'))
    ) {
      originalRequest._csrfRetry = true;
      resetCsrfToken();
      const freshToken = await fetchCsrfToken();
      if (freshToken) {
        originalRequest.headers['x-csrf-token'] = freshToken;
      }
      return apiClient(originalRequest);
    }

    // 3. Single-flight refresh mutex on 401
    if (
      originalRequest &&
      status === 401 &&
      !originalRequest._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/register') &&
      !url.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        await refreshSession();
        return apiClient(originalRequest);
      } catch (refreshError) {
        resetCsrfToken();
        if (!isPublicRoute(window.location.pathname) && !url.includes('/auth/me')) {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
    }

    // 4. Standardized error notification without duplicate toasts
    if (!originalRequest?.skipErrorToast && status !== 401) {
      if (error.response) {
        toast.error(extractApiError(error));
        (error as any).__toastShown = true;
      } else if (error.code === 'ECONNABORTED') {
        toast.error('Request timed out. Server may be waking up.');
        (error as any).__toastShown = true;
      } else {
        toast.error('Network error or server is unreachable');
        (error as any).__toastShown = true;
      }
    }

    return Promise.reject(error);
  }
);
