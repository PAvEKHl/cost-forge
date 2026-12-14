'use client';

import { useId } from 'react';
import { shortAmount } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { axisPad, useElementSize } from './chartKit';

export interface Bar {
  label: string;
  value: number;
  color?: string;
}

/**
 * Столбчатая диаграмма. Заполняет всю высоту родителя (родитель — flex-1 min-h-0);
 * `height` — минимальная высота, когда родитель не задаёт свою.
 */
export function BarChart({ data, height = 260 }: { data: Bar[]; height?: number }) {
  const { t } = useI18n();
  const uid = useId().replace(/[:]/g, '');
  const [ref, size] = useElementSize<HTMLDivElement>();

  if (data.length === 0) {
    return <div className="text-muted font-mono text-sm py-10 text-center">{t('chart.noData')}</div>;
  }

  const max = Math.max(...data.map((d) => d.value), 1);
  const W = size.width || 640;
  const H = Math.max(size.height || height, 160);
  const ticks = [0, 0.5, 1].map((f) => ({ f, text: shortAmount(max * f) }));
  const padL = axisPad(ticks.map((t) => t.text));
  const padR = 14;
  const padB = 30;
  const padT = 22;
  const gap = W < 420 ? 10 : 18;
  const bw = Math.max((W - padL - padR - gap * (data.length - 1)) / data.length, 4);
  // сколько символов подписи влезает под столбец (моноширинный 10px ≈ 6.1px/символ)
  const maxChars = Math.max(3, Math.floor((bw + gap - 4) / 6.1));

  return (
    <div ref={ref} className="relative w-full h-full" style={{ minHeight: height }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 block overflow-visible" role="img">
        <defs>
          <linearGradient id={`bar-grad-${uid}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="var(--neon)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--neon)" stopOpacity="0.75" />
          </linearGradient>
          <filter id={`bar-glow-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ticks.map(({ f, text }) => {
          const y = padT + (1 - f) * (H - padT - padB);
          return (
            <g key={f}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--line)" strokeDasharray="3 6" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--muted)" fontFamily="monospace">
                {text}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const h = Math.floor((d.value / max) * (H - padT - padB));
          const x = padL + i * (bw + gap);
          const y = H - padB - h;
          const color = d.color ?? 'var(--neon)';
          return (
            <g key={`${d.label}-${i}`}>
              <title>{`${d.label}: ${shortAmount(d.value)}`}</title>
              <rect x={x} y={y} width={bw} height={h} fill={`url(#bar-grad-${uid})`} opacity={0.9} />
              <rect x={x} y={y} width={bw} height={2.5} fill={color} filter={`url(#bar-glow-${uid})`} />
              <text x={x + bw / 2} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="monospace">
                {d.label.length > maxChars ? `${d.label.slice(0, maxChars - 1)}…` : d.label}
              </text>
              <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize="10" fill={color} fontFamily="monospace">
                {shortAmount(d.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
