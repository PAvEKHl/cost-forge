'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { FxOverlays } from '@/components/FxOverlays';

const STORAGE_KEY = 'costforge-motion-cfg';

/** Полная конфигурация динамики — пользователь настраивает каждый эффект. */
export interface MotionCfg {
  /** Мастер-выключатель: гасит вообще всё. */
  master: boolean;
  /** Бегущая полоса-сканер. */
  scanline: boolean;
  /** Волна смещения панелей под полосой. */
  wave: boolean;
  /** Глитч логотипа (RGB-расслоение). */
  glitch: boolean;
  /** Пульсирующие индикаторы. */
  pulse: boolean;
  /** 3D-волна по пунктам левого меню. */
  nav3d: boolean;
  /** Период пробега полосы, секунд (5–30). */
  bandSec: number;
  /** Максимальное смещение панели, px (0–6). */
  amp: number;
  /** Общая интенсивность эффектов, % (0–100) — сила полосы и волны. */
  intensity: number;
  /** Зерно плёнки (эксперимент; по умолчанию выключено). */
  grain: boolean;
  /** След курсора (эксперимент). */
  trail: boolean;
  /** Мерцание рамок панелей (эксперимент). */
  shimmer: boolean;
  /** Рябь кнопок (эксперимент). */
  ripple: boolean;
  /** Цифровой дождь (эксперимент). */
  rain: boolean;
}

/** Стандартная конфигурация (используется и кнопкой сброса на странице настроек). */
export const DEFAULTS: MotionCfg = {
  master: true,
  scanline: false, // полоса-сканер по умолчанию выключена
  wave: true,
  glitch: true,
  pulse: true,
  nav3d: true,
  bandSec: 13,
  amp: 2,
  intensity: 100,
  grain: false,
  trail: false,
  shimmer: false,
  ripple: false,
  rain: true, // цифровой дождь включён по умолчанию
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function loadCfg(): MotionCfg {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<MotionCfg>;
    return {
      master: parsed.master !== false,
      scanline: parsed.scanline === true, // по умолчанию выключена; включается явно
      wave: parsed.wave !== false,
      glitch: parsed.glitch !== false,
      pulse: parsed.pulse !== false,
      nav3d: parsed.nav3d !== false,
      bandSec: clamp(Number(parsed.bandSec ?? DEFAULTS.bandSec), 5, 30),
      amp: clamp(Number(parsed.amp ?? DEFAULTS.amp), 0, 6),
      intensity: clamp(Number(parsed.intensity ?? DEFAULTS.intensity), 0, 100),
      grain: parsed.grain === true,
      trail: parsed.trail === true,
      shimmer: parsed.shimmer === true,
      ripple: parsed.ripple === true,
      rain: parsed.rain !== false, // дождь включён по умолчанию; выключается явно
    };
  } catch {
    return DEFAULTS;
  }
}

/** Классы на <html>: мастер-выключатель и точечные отключения эффектов. */
function applyClasses(cfg: MotionCfg) {
  const root = document.documentElement;
  root.classList.toggle('fx-off', !cfg.master);
  root.classList.toggle('fx-no-band', !cfg.scanline);
  root.classList.toggle('no-glitch', !cfg.glitch);
  root.classList.toggle('no-pulse', !cfg.pulse);
  root.classList.toggle('no-nav3d', !cfg.nav3d);
  root.classList.toggle('fx-shimmer', cfg.shimmer);
}

interface MotionCtx {
  cfg: MotionCfg;
  update: (patch: Partial<MotionCfg>) => void;
}

const Ctx = createContext<MotionCtx>({ cfg: DEFAULTS, update: () => {} });

/** Константы «волны смещения» (см. tick ниже). */
const BAND_HEIGHT = 120; // высота полосы (px)
const WAVE_ZONE = 60; // половина зоны влияния на панель (px)

/**
 * Управление динамикой сайта: каждый эффект настраивается отдельно,
 * скорость полосы и амплитуда волны — ползунками. Всё хранится в localStorage.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [cfg, setCfg] = useState<MotionCfg>(DEFAULTS);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const bandRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const loaded = loadCfg();
    setCfg(loaded);
    applyClasses(loaded);
  }, []);

  const update = useCallback((patch: Partial<MotionCfg>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      next.bandSec = clamp(Math.round(next.bandSec), 5, 30);
      next.amp = clamp(next.amp, 0, 6);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      applyClasses(next);
      return next;
    });
  }, []);

  const showBand = cfg.master && cfg.scanline;
  const runWave = cfg.master && cfg.wave;

  // rAF-цикл: двигает полосу и приподнимает панели под ней.
  // Перезапускается только при включении/выключении эффектов; скорость и амплитуда
  // читаются из ref — ползунки меняют поведение на лету, без рывков и телепортов.
  useEffect(() => {
    if (!showBand && !runWave) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let panels: HTMLElement[] = [];
    let lastScan = 0;
    let phase = 0; // непрерывная фаза пробега (0..1) — не зависит от смены периода
    let lastT = -1;
    let displaced = false; // есть ли панели со вставленным transform прямо сейчас

    // Next.js-роутинг: любые правки DOM (переходы, монтирование) — пересканировать панели
    const mo = new MutationObserver(() => {
      lastScan = 0;
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const { bandSec, amp, intensity } = cfgRef.current;
      // интенсивность: масштабирует силу полосы и волны (0–100%)
      const ampEff = (amp * intensity) / 100;
      const bandAlpha = intensity / 100;

      // непрерывное время: смена периода меняет СКОРОСТЬ, а не позицию полосы.
      // Фаза идёт всегда — даже при выключенной полосе невидимая волна должна двигаться.
      if (lastT < 0) lastT = t;
      const dt = Math.min(t - lastT, 100);
      lastT = t;
      phase = (phase + dt / (bandSec * 1000)) % 1;

      // пересканирование панелей: по таймеру и сразу после навигации (от MutationObserver)
      if (t - lastScan > 1500 || lastScan === 0) {
        panels = Array.from(document.querySelectorAll<HTMLElement>('main .cyber-panel')).filter((el) =>
          el.isConnected,
        );
        lastScan = t;
      }

      const vh = window.innerHeight;
      const y = -BAND_HEIGHT + phase * (vh + BAND_HEIGHT * 2);
      const opacity = Math.min(Math.min(1, phase / 0.1), Math.min(1, (1 - phase) / 0.1));

      if (showBand) {
        const band = bandRef.current;
        if (band) {
          band.style.transform = `translateY(${y.toFixed(1)}px)`;
          band.style.opacity = (opacity * bandAlpha).toFixed(2);
        }
      }

      if (runWave && ampEff > 0.05) {
        // фаза чтения
        const centers = panels.map((el) => {
          const r = el.getBoundingClientRect();
          return r.top + Math.min(r.height, vh) / 2;
        });
        // фаза записи
        panels.forEach((el, i) => {
          if (!el.isConnected) return;
          const d = Math.abs(centers[i] - y - BAND_HEIGHT / 2);
          if (d < WAVE_ZONE) {
            const k = 1 - d / WAVE_ZONE;
            el.style.transform = `translateY(${(-ampEff * k * k).toFixed(2)}px)`;
            displaced = true;
          } else if (el.style.transform) {
            el.style.transform = '';
          }
        });
      } else if (displaced) {
        // волна выключена или амплитуда 0 — убрать остаточные трансформы один раз
        panels.forEach((el) => (el.style.transform = ''));
        displaced = false;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      panels.forEach((el) => (el.style.transform = ''));
      if (bandRef.current) bandRef.current.style.transform = '';
    };
  }, [showBand, runWave]);

  const value = useMemo(
    () => ({ cfg, update }),
    [cfg, update],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {/* полоса всегда в DOM: прячется классами fx-no-band / fx-off до отрисовки, без вспышек */}
      <div className="fx-scanline" aria-hidden>
        <div ref={bandRef} className="fx-scan-band" />
      </div>
      {/* экспериментальные оверлеи: зерно, след, дождь (+ рябь кнопок слушателем) */}
      <FxOverlays
        grain={cfg.master && cfg.grain}
        trail={cfg.master && cfg.trail}
        rain={cfg.master && cfg.rain}
        ripple={cfg.master && cfg.ripple}
        intensity={cfg.intensity}
      />
    </Ctx.Provider>
  );
}

export function useMotion() {
  return useContext(Ctx);
}
