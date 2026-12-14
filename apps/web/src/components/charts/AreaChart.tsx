'use client';

import { useId, useMemo, useState } from 'react';
import { shortAmount } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { axisPad, useElementSize } from './chartKit';

export interface Point {
  label: string;
  value: number;
}

/** Минимальный зазор между подписями оси X, px («12-09» ≈ 31px + воздух). */
const MIN_TICK_GAP = 50;

/**
 * Площадная диаграмма. Заполняет всю высоту родителя (родитель — flex-1 min-h-0);
 * `height` — минимальная высота, когда родитель не задаёт свою.
 */
export function AreaChart({ data, height = 260 }: { data: Point[]; height?: number }) {
  const { t } = useI18n();
  const uid = useId().replace(/[:]/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, size] = useElementSize<HTMLDivElement>();

  const W = size.width || 640;
  const H = Math.max(size.height || height, 160);
  const padR = 18;
  const padT = 18;
  const padB = 28;

  const { line, area, pts, ticks, padL, xTicks } = useMemo(() => {
    const max = Math.max(...data.map((d) => d.value), 1);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: max * f, text: shortAmount(max * f) }));
    const padL = axisPad(ticks.map((t) => t.text));
    const x = (i: number) => padL + (i / Math.max(data.length - 1, 1)) * (W - padL - padR);
    const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
    const pts = data.map((d, i) => ({ ...d, x: x(i), y: y(d.value) }));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1]?.x ?? padL},${H - padB} L${padL},${H - padB} Z`;

    // подписи X: равномерный шаг по доступной ширине; последняя точка показывается всегда,
    // а соседние подписи, подошедшие к ней ближе MIN_TICK_GAP, убираются — «12-09» и «12-10» не слипаются
    const maxTicks = Math.max(2, Math.floor((W - padL - padR) / MIN_TICK_GAP) + 1);
    const step = Math.max(1, Math.ceil(pts.length / maxTicks));
    const shown = pts.map((_, i) => i).filter((i) => i % step === 0);
    const lastIdx = pts.length - 1;
    if (lastIdx >= 0 && shown[shown.length - 1] !== lastIdx) {
      while (shown.length && pts[lastIdx].x - pts[shown[shown.length - 1]].x < MIN_TICK_GAP) shown.pop();
      shown.push(lastIdx);
    }
    return { line, area, pts, ticks: ticks.map((t) => ({ ...t, y: y(t.v) })), padL, xTicks: shown };
  }, [data, W, H]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestD = Infinity;
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - vx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best);
  };

  if (data.length === 0) {
    return <div className="text-muted font-mono text-sm py-10 text-center">{t('chart.noData')}</div>;
  }

  const hp = hover !== null ? pts[hover] : null;
  // подсказка: не вылезает за левый/правый край, у верхней границы раскрывается вниз
  const tipLeft = hp ? Math.min(Math.max(hp.x, 64), W - 64) : 0;
  const tipBelow = hp ? hp.y < 46 : false;

  return (
    <div ref={ref} className="relative w-full h-full" style={{ minHeight: height }}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 block"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--neon)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--neon)" stopOpacity="0.02" />
          </linearGradient>
          <filter id={`glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={t.y} y2={t.y} stroke="var(--line)" strokeDasharray="3 6" />
            <text x={padL - 8} y={t.y + 4} textAnchor="end" fontSize="10" fill="var(--muted)" fontFamily="monospace">
              {t.text}
            </text>
          </g>
        ))}

        <path d={area} fill={`url(#fill-${uid})`} />
        <path d={line} fill="none" stroke="var(--neon)" strokeWidth="2" filter={`url(#glow-${uid})`} />

        {hp && (
          <>
            <line x1={hp.x} x2={hp.x} y1={padT} y2={H - padB} stroke="var(--magenta)" strokeDasharray="2 4" />
            <circle cx={hp.x} cy={hp.y} r="4" fill="var(--bg)" stroke="var(--neon)" strokeWidth="2" />
          </>
        )}

        {xTicks.map((i) => (
          <text key={`${pts[i].label}-${i}`} x={pts[i].x} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="monospace">
            {pts[i].label}
          </text>
        ))}
      </svg>

      {hp && (
        <div
          className="absolute pointer-events-none -translate-x-1/2 bg-panel2 border border-neon px-3 py-1.5 font-mono text-xs whitespace-nowrap tabular-nums"
          style={{
            left: tipLeft,
            top: hp.y,
            transform: `translate(-50%, ${tipBelow ? '12px' : 'calc(-100% - 8px)'})`,
            boxShadow: '0 0 16px -4px var(--neon)',
          }}
        >
          <span className="text-muted">{hp.label}</span> · <span className="text-neon">{shortAmount(hp.value)}</span>
        </div>
      )}
    </div>
  );
}
