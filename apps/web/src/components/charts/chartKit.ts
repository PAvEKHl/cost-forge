'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** useLayoutEffect без предупреждения на сервере (SSR Next.js). */
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Реальный размер контейнера (ResizeObserver): графики рисуются в пикселях контейнера,
 * а не растягиваются через viewBox — текст осей не искажается, ось X прижата к низу карточки.
 * Пока размер не измерен (SSR / первый кадр) возвращается 0×0 — вызывающий код берёт запасной размер.
 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h }));
    };
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return [ref, size] as const;
}

/** Ширина левого поля под подписи оси Y: по самой длинной подписи (моноширинный 10px ≈ 6.2px/символ). */
export function axisPad(labels: string[], min = 52): number {
  const longest = labels.reduce((m, l) => Math.max(m, l.length), 0);
  return Math.max(min, Math.ceil(longest * 6.2) + 16);
}
