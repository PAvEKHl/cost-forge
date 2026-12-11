'use client';

import { useEffect, useRef } from 'react';

/** Читает неоновый цвет из CSS-переменной (реагирует на смену темы). */
function neonColor(): string {
  if (typeof window === 'undefined') return '#00f0ff';
  const v = getComputedStyle(document.documentElement).getPropertyValue('--neon').trim();
  return v || '#00f0ff';
}

/** Зерно плёнки: низкочастотный шумовой канвас поверх интерфейса (blend overlay). */
function GrainCanvas({ alpha }: { alpha: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const alphaRef = useRef(alpha);
  alphaRef.current = alpha;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let stop = false;
    let last = 0;

    const resize = () => {
      c.width = Math.ceil(window.innerWidth / 5);
      c.height = Math.ceil(window.innerHeight / 5);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (t: number) => {
      if (stop) return;
      requestAnimationFrame(draw);
      if (t - last < 120) return; // ~8 кадров/с — зерно «плёнки»
      last = t;
      const w = c.width;
      const h = c.height;
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };
    requestAnimationFrame(draw);

    return () => {
      stop = true;
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, c.width, c.height);
    };
  }, []);

  return <canvas ref={ref} className="fx-grain-canvas" style={{ opacity: alpha }} aria-hidden />;
}

/** Неоновый шлейф за курсором: затухающие сегменты на канвасе. */
function TrailCanvas({ alpha }: { alpha: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const alphaRef = useRef(alpha);
  alphaRef.current = alpha;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let stop = false;
    const color = neonColor();
    const pts: Array<{ x: number; y: number }> = [];

    const resize = () => {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e: MouseEvent) => {
      pts.push({ x: e.clientX, y: e.clientY });
      if (pts.length > 40) pts.shift();
    };
    window.addEventListener('mousemove', onMove);

    const draw = () => {
      if (stop) return;
      requestAnimationFrame(draw);
      // затухание предыдущего кадра
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'source-over';
      if (pts.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * Math.max(alphaRef.current, 0.25);
      ctx.lineCap = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = 10 * alphaRef.current;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    requestAnimationFrame(draw);

    return () => {
      stop = true;
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      ctx.clearRect(0, 0, c.width, c.height);
    };
  }, []);

  return <canvas ref={ref} className="fx-trail-canvas" style={{ opacity: alpha }} aria-hidden />;
}

/** Цифровой дождь за панелями: видно в «пустотах» между карточками.
 *  Цвет и фон читаются из темы в рантайме — дождь перекрашивается при смене темы. */
function RainCanvas({ alpha }: { alpha: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const alphaRef = useRef(alpha);
  alphaRef.current = alpha;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let stop = false;
    let last = 0;
    const chars = '01ｱｲｳｴｵｶｷｸ<>/*+-#$';
    // кэш цветов темы: перечитываем раз в 500мс — смена темы подхватывается сама
    let cache = { color: neonColor(), bg: getComputedStyle(document.body).backgroundColor || '#05070d', at: 0 };
    const refreshColors = (now: number) => {
      if (now - cache.at > 500) {
        cache = { color: neonColor(), bg: getComputedStyle(document.body).backgroundColor || '#05070d', at: now };
      }
    };

    const resize = () => {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);
    let drops: number[] = [];
    const initDrops = () => {
      const cols = Math.ceil(c.width / 22);
      drops = Array.from({ length: cols }, () => Math.random() * -c.height);
    };
    initDrops();

    const draw = (t: number) => {
      if (stop) return;
      requestAnimationFrame(draw);
      if (t - last < 66) return; // ~15 кадров/с
      last = t;
      refreshColors(t);
      const w = c.width;
      const h = c.height;
      // затухание: тянем следы к цвету фона текущей темы
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = cache.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.font = '12px monospace';
      drops.forEach((y, i) => {
        // яркий «головной» символ текущего цвета темы
        ctx.fillStyle = cache.color;
        ctx.globalAlpha = 0.9 * alphaRef.current;
        ctx.fillText(chars[(Math.random() * chars.length) | 0], i * 22, y);
        // приглушённый отголосок следом
        ctx.globalAlpha = 0.25 * alphaRef.current;
        ctx.fillText(chars[(Math.random() * chars.length) | 0], i * 22, y - 18);
        drops[i] = y > h + 20 && Math.random() > 0.975 ? 0 : y + 16;
      });
      ctx.globalAlpha = 1;
    };
    requestAnimationFrame(draw);

    return () => {
      stop = true;
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, c.width, c.height);
    };
  }, []);

  return <canvas ref={ref} className="fx-rain-canvas" style={{ opacity: alpha }} aria-hidden />;
}

/**
 * Рябь кнопок: неоновое кольцо от точки клика по любой .cyber-btn.
 * Слушатель живёт, только пока эффект включён в настройках.
 */
function useRipple(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('.cyber-btn')) return;
      const size = 14;
      const dot = document.createElement('span');
      dot.className = 'fx-ripple-dot';
      dot.style.left = `${e.clientX - size / 2}px`;
      dot.style.top = `${e.clientY - size / 2}px`;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      document.body.appendChild(dot);
      window.setTimeout(() => dot.remove(), 650);
    };
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, [active]);
}

/** Все экспериментальные оверлеи + рябь кнопок (каждый включается своей настройкой). */
export function FxOverlays({
  grain,
  trail,
  rain,
  ripple,
  intensity,
}: {
  grain: boolean;
  trail: boolean;
  rain: boolean;
  ripple: boolean;
  intensity: number;
}) {
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const alpha = intensity / 100;
  const reducedSkip = reduced.current; // читается при первом рендере — достаточно

  useRipple(ripple && !reducedSkip);

  if (reducedSkip) return null;

  return (
    <>
      {grain && <GrainCanvas alpha={alpha} />}
      {trail && <TrailCanvas alpha={alpha} />}
      {rain && <RainCanvas alpha={alpha} />}
    </>
  );
}
