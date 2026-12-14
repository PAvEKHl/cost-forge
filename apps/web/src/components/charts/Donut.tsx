'use client';

import { useId } from 'react';
import { shortAmount } from '@/lib/format';
import { useI18n } from '@/lib/i18n';

export interface Slice {
  label: string;
  value: number;
  color: string;
}

const FALLBACK = ['var(--neon)', 'var(--magenta)', 'var(--acid)', '#8b5cf6', '#f59e0b', 'var(--muted)'];

export function Donut({
  data,
  size = 210,
  otherLabel: otherProp,
  totalLabel: totalProp,
}: {
  data: Slice[];
  size?: number;
  /** Подпись агрегата «всё остальное» (переводится на уровне страницы). */
  otherLabel?: string;
  /** Подпись в центре кольца. */
  totalLabel?: string;
}) {
  const { t } = useI18n();
  const otherLabel = otherProp ?? t('common.other');
  const totalLabel = totalProp ?? t('chart.total');
  const uid = useId().replace(/[:]/g, '');
  if (data.length === 0) return <div className="text-muted font-mono text-sm py-10 text-center">{t('chart.noData')}</div>;

  const slices = data.slice(0, 5);
  const other = data.slice(5).reduce((s, d) => s + d.value, 0);
  const all = other > 0 ? [...slices, { label: otherLabel, value: other, color: 'var(--muted)' }] : slices;
  const total = all.reduce((s, d) => s + d.value, 0) || 1;

  const R = 80;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="flex items-center justify-center gap-5 flex-wrap w-full">
      <svg viewBox="0 0 220 220" style={{ width: size, height: size }} className="shrink-0">
        <defs>
          <filter id={`donut-glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="110" cy="110" r={R} fill="none" stroke="var(--line)" strokeWidth="18" />
        {all.map((d) => {
          const frac = d.value / total;
          const dash = frac * C;
          const el = (
            <circle
              key={d.label}
              cx="110"
              cy="110"
              r={R}
              fill="none"
              stroke={d.color}
              strokeWidth="18"
              strokeDasharray={`${Math.max(dash - 2, 0)} ${C - dash + 2}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 110 110)"
              filter={`url(#donut-glow-${uid})`}
            >
              <title>{`${d.label}: ${shortAmount(d.value)} (${Math.round(frac * 100)}%)`}</title>
            </circle>
          );
          offset += dash;
          return el;
        })}
        <text x="110" y="104" textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="monospace">
          {totalLabel}
        </text>
        <text x="110" y="128" textAnchor="middle" fontSize="20" fill="var(--text)" fontFamily="Orbitron, monospace">
          {shortAmount(total)}
        </text>
      </svg>

      <ul className="space-y-2 font-mono text-xs min-w-[150px]">
        {all.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 shrink-0" style={{ background: d.color, boxShadow: `0 0 6px ${d.color}` }} />
            <span className="text-muted truncate max-w-[110px]" title={d.label}>
              {d.label}
            </span>
            <span className="ml-auto text-text tabular-nums whitespace-nowrap">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function fallbackColor(i: number): string {
  return FALLBACK[i % FALLBACK.length];
}
