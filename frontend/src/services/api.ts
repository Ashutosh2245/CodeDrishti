import { useAuthStore } from '../store/authStore';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let refreshPromise: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          useAuthStore.getState().clearSession();
          return null;
        }
        const json = await res.json();
        if (json.success && json.data?.accessToken && json.data?.user) {
          useAuthStore.getState().setSession(json.data.user, json.data.accessToken);
          return json.data.accessToken as string;
        }
        useAuthStore.getState().clearSession();
        return null;
      } catch {
        useAuthStore.getState().clearSession();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true
): Promise<T> {
  const token = useAuthStore.getState().accessToken;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOnAuth && !path.startsWith('/auth/')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiRequest<T>(path, options, false);
    }
  }

  const json = await res.json().catch(() => ({
    success: false,
    error: { code: 'INVALID_RESPONSE', message: `HTTP ${res.status}` },
  }));

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      res.status,
      json.error?.code || 'REQUEST_FAILED',
      json.error?.message || `Request failed with status ${res.status}`,
      json.error?.details
    );
  }

  return json.data as T;
}

export async function streamTutorSSE(
  payload: Record<string, unknown>,
  onEvent: (evt: { type: string; conversationId?: string; delta?: string; tokensUsed?: number }) => void
): Promise<void> {
  const token = useAuthStore.getState().accessToken;
  const res = await fetch(`${API_BASE}/ai/chat`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    const errJson = await res.json().catch(() => null);
    throw new ApiClientError(
      res.status,
      errJson?.error?.code || 'STREAM_ERROR',
      errJson?.error?.message || `Chat stream failed (${res.status})`
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';
    for (const block of lines) {
      const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
      if (dataLine) {
        const parsed = JSON.parse(dataLine.slice(6));
        onEvent(parsed);
      }
    }
  }
}

export function getExportPdfUrl(submissionId: string): string {
  return `${API_BASE}/history/${submissionId}/export/pdf`;
}
