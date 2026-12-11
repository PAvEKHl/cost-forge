'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';

const SKIP_KEY = 'costforge-no-delete-confirm';

interface ConfirmState {
  message: string;
  resolve: (v: boolean) => void;
  /** false — чекбокс «Больше не показывать» скрыт (для непоправимых операций). */
  allowDontAsk: boolean;
}

interface ConfirmCtx {
  confirm: (message: string, opts?: { allowDontAsk?: boolean }) => Promise<boolean>;
}

const Ctx = createContext<ConfirmCtx>({ confirm: async () => false });

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ConfirmState | null>(null);
  const [dontAsk, setDontAsk] = useState(false);
  const { t } = useI18n();
  const skipRef = useRef(false);

  // читаем флаг один раз на клиенте
  if (typeof window !== 'undefined' && skipRef.current === false && skipRef.current !== null) {
    skipRef.current = localStorage.getItem(SKIP_KEY) === '1';
  }

  const confirm = useCallback(
    (message: string, opts?: { allowDontAsk?: boolean }) => {
      if (skipRef.current) return Promise.resolve(true);
      setDontAsk(false);
      return new Promise<boolean>((resolve) =>
        setState({ message, resolve, allowDontAsk: opts?.allowDontAsk !== false }),
      );
    },
    [],
  );

  const finish = (v: boolean) => {
    if (v && dontAsk) {
      localStorage.setItem(SKIP_KEY, '1');
      skipRef.current = true;
    }
    state?.resolve(v);
    setState(null);
  };

  const value = useMemo(() => ({ confirm }), [confirm]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {state && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div data-tour-layer className="cyber-panel cyber-panel-glow p-5 w-full max-w-sm bg-panel">
            <div className="cyber-title mb-2 !text-danger">// {t('cf.title')}</div>
            <p className="font-mono text-sm mb-4 break-words">{state.message}</p>
            {state.allowDontAsk && (
              <label className="flex items-center gap-2 font-mono text-xs text-muted mb-4 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="accent-[var(--neon)] w-3.5 h-3.5"
                  checked={dontAsk}
                  onChange={(e) => setDontAsk(e.target.checked)}
                />
                {t('cf.dontAsk')}
              </label>
            )}
            <div className="flex gap-2 justify-end">
              <button className="cyber-btn !border-line !text-muted" onClick={() => finish(false)}>
                {t('common.cancel')}
              </button>
              <button
                className="cyber-btn-solid !border-danger !text-danger bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
                onClick={() => finish(true)}
              >
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useConfirm() {
  return useContext(Ctx).confirm;
}
