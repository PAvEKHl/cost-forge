'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MotionControls } from '@/components/MotionControls';
import { useMotion } from '@/components/MotionProvider';
import { describeCfg, loadTemplates, MotionTemplate, sameCfg } from '@/lib/motionTemplates';
import { useI18n } from '@/lib/i18n';
import { useBriefing } from '@/components/Onboarding';

/**
 * Поповер настройки динамики: базовые контролы, быстрый выбор шаблонов чипсами
 * (без перехода на страницу) и ссылка на продвинутые параметры. Открывается из «⚡».
 */
export function MotionSettings({ onClose }: { onClose: () => void }) {
  const { cfg, update } = useMotion();
  const { t } = useI18n();
  const briefing = useBriefing();
  const [tpls, setTpls] = useState<MotionTemplate[]>([]);

  useEffect(() => {
    setTpls(loadTemplates());
  }, []);

  return (
    <>
      <div className="fixed inset-0 z-[65]" onClick={onClose} />
      <div data-tour-layer className="absolute right-0 max-sm:fixed max-sm:right-2 top-full mt-2 z-[70] w-64 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto cyber-panel cyber-panel-glow p-3 bg-panel">
        <div className="cyber-title text-neon mb-1">▚ {t('motion.title')}</div>

        <MotionControls />

        {/* быстрый выбор шаблонов: клик по чипсу — применить */}
        {tpls.length > 0 && (
          <div className="pt-2 mt-1 border-t border-line">
            <div className="cyber-title mb-1.5">▚ {t('motion.templates')}</div>
            <div className="flex flex-wrap gap-1.5">
              {tpls.map((tpl) => {
                const active = sameCfg(cfg, tpl.cfg);
                return (
                  <button
                    key={tpl.id}
                    title={describeCfg(tpl.cfg, t)}
                    onClick={() => update(tpl.cfg)}
                    className={`font-mono text-[10px] px-1.5 py-1 border transition-colors ${
                      active
                        ? 'border-neon text-neon bg-[color-mix(in_srgb,var(--neon)_14%,transparent)]'
                        : 'border-line text-muted hover:text-text hover:border-[color-mix(in_srgb,var(--neon)_40%,transparent)]'
                    }`}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-2 mt-1 border-t border-line">
          <Link
            href="/motion"
            onClick={(e) => {
              onClose();
              // брифинг, шаг «motionMenu»: навигацию ведёт движок (иначе он вернёт на маршрут шага)
              if (briefing.isStep('motionMenu')) {
                e.preventDefault();
                briefing.next();
              }
            }}
            className="cyber-btn-solid !py-1.5 !px-2 !border-acid !text-acid bg-[color-mix(in_srgb,var(--acid)_12%,transparent)] w-full text-center block"
          >
            ⚙ {t('motion.advanced')} →
          </Link>
        </div>

        <p className="font-mono text-[9px] text-muted mt-2">{t('motion.note')}</p>
      </div>
    </>
  );
}
