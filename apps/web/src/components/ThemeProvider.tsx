'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, Theme, ThemeColors } from '@/lib/api';

interface ThemeCtx {
  themes: Theme[];
  active: Theme | null;
  setActive: (id: number) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<ThemeCtx>({ themes: [], active: null, setActive: () => {}, reload: async () => {} });

const STORAGE_KEY = 'costforge-theme-id';

function applyColors(colors: ThemeColors | null) {
  if (!colors) return;
  const root = document.documentElement;
  (Object.entries(colors) as Array<[string, string]>).forEach(([k, v]) => {
    root.style.setProperty(`--${k}`, v);
  });
  // светлые темы: относительная яркость фона > 50% — глушим неоновые свечения и тёмные FX
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(colors.bg);
  let light = false;
  if (m) {
    const lin = [1, 2, 3].map((i) => {
      const c = parseInt(m[i], 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    light = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] > 0.5;
  }
  root.dataset.themeMode = light ? 'light' : 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themes, setThemes] = useState<Theme[]>([]);
  const [active, setActiveState] = useState<Theme | null>(null);

  const reload = useCallback(async () => {
    const list = await api.get<Theme[]>('/themes');
    setThemes(list);
    const storedId = Number(localStorage.getItem(STORAGE_KEY));
    // тема по умолчанию — SLATE LIGHT (для новых посетителей); сохранённый выбор приоритетнее
    const next =
      list.find((t) => t.id === storedId) ??
      list.find((t) => t.name === 'SLATE LIGHT') ??
      list.find((t) => t.isBuiltin) ??
      list[0] ??
      null;
    setActiveState(next);
    applyColors(next?.colors ?? null);
  }, []);

  useEffect(() => {
    reload().catch(() => undefined);
  }, [reload]);

  const setActive = useCallback(
    (id: number) => {
      const t = themes.find((x) => x.id === id) ?? null;
      setActiveState(t);
      applyColors(t?.colors ?? null);
      localStorage.setItem(STORAGE_KEY, String(id));
    },
    [themes],
  );

  const value = useMemo(() => ({ themes, active, setActive, reload }), [themes, active, setActive, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  return useContext(Ctx);
}
