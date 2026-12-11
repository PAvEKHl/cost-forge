'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DEFAULTS, useMotion } from '@/components/MotionProvider';
import { MotionControls } from '@/components/MotionControls';
import { BriefingProvider } from '@/components/Onboarding';
import { describeCfg, loadTemplates, MotionTemplate, saveTemplates } from '@/lib/motionTemplates';
import { useI18n } from '@/lib/i18n';
import { getFormatLocale } from '@/lib/format';

const TPL_PAGE_SIZE = 3;

export default function MotionAdvancedPage() {
  const { cfg, update } = useMotion();
  const { t } = useI18n();
  const [templates, setTemplates] = useState<MotionTemplate[]>([]);
  const [name, setName] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setTemplates(loadTemplates());
  }, []);

  const persist = useCallback((next: MotionTemplate[]) => {
    setTemplates(next);
    saveTemplates(next);
  }, []);

  const saveTemplate = () => {
    const n = name.trim() || `${t('motion.tplDefaultName')} ${new Date().toLocaleDateString(getFormatLocale())}`;
    const tpl: MotionTemplate = { id: `tpl-${Date.now()}`, name: n, cfg };
    persist([...templates, tpl]);
    setName('');
    setPage(Math.ceil((templates.length + 1) / TPL_PAGE_SIZE)); // на страницу с новой записью
  };

  const applyTemplate = (tpl: MotionTemplate) => update(tpl.cfg);

  const deleteTemplate = (id: string) => {
    persist(templates.filter((x) => x.id !== id));
    setPage(1);
  };

  const resetDefaults = () => update(DEFAULTS);

  const pages = Math.max(1, Math.ceil(templates.length / TPL_PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const slice = useMemo(
    () => templates.slice((safePage - 1) * TPL_PAGE_SIZE, safePage * TPL_PAGE_SIZE),
    [templates, safePage],
  );

  return (
    <main className="min-h-screen">
      <BriefingProvider>
      <div className="max-w-2xl mx-auto p-4 md:p-6 space-y-4">
        {/* шапка страницы */}
        <div className="flex items-center gap-3">
          <Link href="/" className="cyber-btn !py-1.5 !px-2">
            {t('motion.back')}
          </Link>
          <h1 className="cyber-title text-neon neon-text text-sm">▚ {t('motion.pageTitle')}</h1>
        </div>

        <section className="cyber-panel cyber-panel-glow p-4" data-tour="motion-advanced">
          <div className="cyber-title mb-2">▚ {t('motion.effects')}</div>
          {/* advanced: показывает глитч логотипа и 3D-волну меню */}
          <MotionControls advanced />
          <div className="pt-3 mt-1 border-t border-line">
            <button className="cyber-btn !py-1 !px-2" onClick={resetDefaults}>
              {t('motion.reset')}
            </button>
          </div>
        </section>

        <section className="cyber-panel cyber-panel-glow p-4">
          <div className="cyber-title mb-3">▚ {t('motion.templates')}</div>

          {/* сохранить текущие настройки шаблоном */}
          <div className="flex gap-2 mb-4">
            <input
              className="cyber-input !py-1.5"
              placeholder={t('motion.tplName')}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveTemplate()}
            />
            <button
              className="cyber-btn !py-1.5 !px-3 whitespace-nowrap !border-acid !text-acid"
              onClick={saveTemplate}
            >
              {t('motion.tplSave')}
            </button>
          </div>

          {/* список шаблонов, 3 на страницу */}
          {slice.length === 0 ? (
            <div className="font-mono text-xs text-muted py-3">{t('motion.tplEmpty')}</div>
          ) : (
            <div className="space-y-2">
              {slice.map((tpl) => (
                <div key={tpl.id} className="flex items-center gap-2 border border-line px-2 py-2 font-mono text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="text-text truncate">
                      {tpl.name}
                      {tpl.builtIn && (
                        <span className="font-mono text-[9px] text-muted ml-2 border border-line px-1">
                          {t('motion.tplBuiltIn')}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted truncate">{describeCfg(tpl.cfg, t)}</div>
                  </div>
                  <button
                    className="cyber-btn !py-1 !px-2 !border-acid !text-acid shrink-0"
                    onClick={() => applyTemplate(tpl)}
                    title={t('motion.tplApply')}
                  >
                    {t('motion.tplApply')}
                  </button>
                  <button
                    className="cyber-btn !py-1 !px-2 !border-danger !text-danger shrink-0"
                    onClick={() => deleteTemplate(tpl.id)}
                    title={t('common.delete')}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* пагинация шаблонов */}
          {pages > 1 && (
            <div className="flex items-center gap-2 pt-3 font-mono text-[11px]">
              <button
                className="cyber-btn !py-0.5 !px-2 disabled:opacity-30"
                disabled={safePage <= 1}
                onClick={() => setPage(safePage - 1)}
              >
                ‹
              </button>
              <span className="font-display text-[10px] tracking-[0.2em] text-neon neon-text">
                {String(safePage).padStart(2, '0')}/{String(pages).padStart(2, '0')}
              </span>
              <button
                className="cyber-btn !py-0.5 !px-2 disabled:opacity-30"
                disabled={safePage >= pages}
                onClick={() => setPage(safePage + 1)}
              >
                ›
              </button>
              <span className="ml-auto text-muted">
                {t('motion.tplCount')}: {templates.length}
              </span>
            </div>
          )}
        </section>

        <p className="font-mono text-[10px] text-muted">{t('motion.note')}</p>
      </div>
      </BriefingProvider>
    </main>
  );
}
