'use client';

import { useEffect, useRef } from 'react';

/** Глобальное событие «данные изменились» (AI-ассистент добавил/удалил траты и т.п.). */
export const DATA_CHANGED_EVENT = 'costforge:data-changed';

export interface DataChangedDetail {
  source: string;
  added?: number;
  deleted?: number;
}

export function emitDataChanged(detail: DataChangedDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<DataChangedDetail>(DATA_CHANGED_EVENT, { detail }));
}

/** Подписка страницы на событие: колбэк всегда актуальный (через ref), переподписки нет. */
export function useDataChanged(cb: (detail: DataChangedDetail) => void): void {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    const handler = (e: Event) => ref.current((e as CustomEvent<DataChangedDetail>).detail ?? { source: 'unknown' });
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, []);
}
