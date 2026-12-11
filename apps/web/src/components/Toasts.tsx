'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export interface Toast {
  id: number;
  type: 'ok' | 'err';
  msg: string;
}

interface ToastCtx {
  push: (msg: string, type?: 'ok' | 'err') => void;
}

const Ctx = createContext<ToastCtx>({ push: () => {} });
let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const push = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    const id = nextId++;
    setToasts((prev) => [...prev.slice(-4), { id, type, msg }]);
    const timer = setTimeout(() => {
      timers.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
    timers.current.set(id, timer);
  }, []);

  // снимаем таймеры при размонтировании провайдера (аккуратность, не утечка)
  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed bottom-40 right-4 md:bottom-20 md:right-4 z-[100] space-y-2 max-w-[calc(100vw-2rem)] sm:max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="cyber-panel px-4 py-2.5 font-mono text-xs flex items-center gap-2"
            style={{
              borderColor: t.type === 'ok' ? 'var(--neon)' : 'var(--danger)',
              boxShadow: `0 0 18px -6px ${t.type === 'ok' ? 'var(--neon)' : 'var(--danger)'}`,
            }}
          >
            <span className="shrink-0" style={{ color: t.type === 'ok' ? 'var(--acid)' : 'var(--danger)' }}>
              {t.type === 'ok' ? '✔' : '⚠'}
            </span>
            <span className="min-w-0 break-words">{t.msg}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx).push;
}
