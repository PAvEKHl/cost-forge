import { API } from './config';

interface ErrorPayload {
  source: 'web' | 'window';
  message: string;
  stack?: string;
  path?: string;
  meta?: Record<string, unknown>;
}

/** Fire-and-forget отправка ошибки в БД (POST /api/errors). Никогда не бросает и не логирует сам себя. */
export function logError(payload: ErrorPayload): void {
  try {
    void fetch(`${API}/api/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // игнорируем — логирование не должно ломать UI
  }
}

/** Глобальные перехватчики ошибок окна (устанавливается один раз на клиенте). */
export function installGlobalErrorLogging(): void {
  if (typeof window === 'undefined' || (window as unknown as { __cfErrHooks?: boolean }).__cfErrHooks) return;
  (window as unknown as { __cfErrHooks?: boolean }).__cfErrHooks = true;

  window.addEventListener('error', (e) => {
    logError({
      source: 'window',
      message: e.message || 'Unknown error',
      stack: e.error?.stack?.slice(0, 2000),
      path: window.location.pathname,
    });
  });

  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason as { message?: string; stack?: string } | undefined;
    logError({
      source: 'window',
      message: reason?.message || String(e.reason ?? 'Unhandled rejection'),
      stack: reason?.stack?.slice(0, 2000),
      path: window.location.pathname,
    });
  });
}
