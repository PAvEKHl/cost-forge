'use client';

import { useMemo } from 'react';
import { Heatmap } from '@/components/charts/Heatmap';
import { useI18n } from '@/lib/i18n';

/** Детерминированный «учебный» набор за 112 дней: недельный ритм, провал и два всплеска. */
function buildSample() {
  const byDay: Array<{ date: string; total: number }> = [];
  const today = new Date();
  for (let i = 0; i < 112; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - (111 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dow = d.getDay();
    let total = 0;
    // недельный ритм: конец недели чуть дороже
    if (dow === 5 || dow === 6) total = 40 + ((i * 37) % 25);
    // мелкие регулярные траты раз в ~5 дней
    if (i % 5 === 0) total += 15 + ((i * 13) % 20);
    // провал: 8 дней подряд без трат (забыли вносить)
    if (i > 52 && i < 60) total = 0;
    // два всплеска: крупные покупки
    if (i === 70) total = 100;
    if (i === 97) total = 80;
    byDay.push({ date: key, total });
  }
  return byDay;
}

/**
 * Модальное пояснение к «Карте трат»: что это, как читать и чем удобно.
 * Внутри — живая мини-карта на синтетических данных тем же компонентом,
 * что рисует настоящую карту.
 */
export function HeatmapHelp({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const sample = useMemo(buildSample, []);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        data-tour-layer
        className="cyber-panel cyber-panel-glow p-5 w-full max-w-lg bg-panel max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-4">
          <span className="cyber-title text-neon">▚ {t('heat.head')}</span>
          <span className="font-display text-xs tracking-[0.2em] text-text">{t('heat.title')}</span>
          <button
            className="cyber-btn !py-0.5 !px-2 ml-auto"
            onClick={onClose}
            title={t('common.close')}
          >
            ✕
          </button>
        </div>

        <p className="font-mono text-xs text-muted leading-relaxed">{t('heat.what')}</p>

        {/* пример: та же карта на синтетических данных */}
        <div className="mt-4 border border-line p-3">
          <div className="cyber-title mb-3">▚ {t('heat.sample')}</div>
          <Heatmap data={{ days: 112, byDay: sample }} />
          <p className="font-mono text-[10px] text-muted mt-2">{t('heat.sampleNote')}</p>
        </div>

        <div className="cyber-title mt-4 mb-2">▚ {t('heat.howTitle')}</div>
        <ul className="space-y-1.5 font-mono text-xs text-muted">
          {['heat.how1', 'heat.how2', 'heat.how3'].map((k) => (
            <li key={k} className="flex gap-2">
              <span className="text-neon shrink-0">▪</span>
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>

        <div className="cyber-title mt-4 mb-2">▚ {t('heat.whyTitle')}</div>
        <ul className="space-y-1.5 font-mono text-xs text-muted">
          {['heat.why1', 'heat.why2', 'heat.why3', 'heat.why4'].map((k) => (
            <li key={k} className="flex gap-2">
              <span className="text-acid shrink-0">▪</span>
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>

        <p className="font-mono text-[11px] text-acid mt-4 pt-3 border-t border-line">↔ {t('heat.try')}</p>
      </div>
    </div>
  );
}
