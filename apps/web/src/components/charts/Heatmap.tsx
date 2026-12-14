'use client';

import { useMemo } from 'react';
import { HeatmapData } from '@/lib/api';
import { amount, shortAmount } from '@/lib/format';

/** GitHub-стиль тепловая карта трат по дням, неоновые квадраты. */
export function Heatmap({ data }: { data: HeatmapData }) {
  const weeks = useMemo(() => {
    // выравниваем первую неделю по понедельнику
    const cells = data.byDay.map((d) => ({ ...d, dow: (new Date(d.date + 'T00:00:00').getDay() + 6) % 7 }));
    const cols: typeof cells[] = [];
    let col: typeof cells = [];
    for (let i = 0; i < cells[0]?.dow; i++) col.push({ date: '', total: -1, dow: i }); // пустые Leading клетки
    for (const c of cells) {
      col.push(c);
      if (c.dow === 6) {
        cols.push(col);
        col = [];
      }
    }
    if (col.length) cols.push(col);
    return cols;
  }, [data]);

  const max = Math.max(...data.byDay.map((d) => d.total), 1);

  const colorFor = (total: number) => {
    if (total <= 0) return 'var(--line)';
    const level = Math.min(Math.ceil((total / max) * 4), 4);
    const alphas = [0.25, 0.45, 0.7, 1];
    return `color-mix(in srgb, var(--neon) ${Math.round(alphas[level - 1] * 100)}%, transparent)`;
  };

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {Array.from({ length: 7 }).map((_, di) => {
              const cell = week[di];
              if (!cell || cell.total < 0) return <span key={di} className="w-[13px] h-[13px]" />;
              return (
                <span
                  key={di}
                  className={`w-[13px] h-[13px] shrink-0 ${cell.total > 0 ? 'hm-glow' : ''}`}
                  style={{ background: colorFor(cell.total), ['--hm' as string]: colorFor(cell.total) }}
                  title={`${cell.date} — ${amount(cell.total)}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 mt-3 font-mono text-[10px] text-muted">
        <span>{shortAmount(0)}</span>
        <span className="w-[13px] h-[13px]" style={{ background: 'var(--line)' }} />
        {[0.25, 0.45, 0.7, 1].map((a) => (
          <span
            key={a}
            className="w-[13px] h-[13px]"
            style={{ background: `color-mix(in srgb, var(--neon) ${a * 100}%, transparent)` }}
          />
        ))}
        <span>{amount(max)}</span>
      </div>
    </div>
  );
}
