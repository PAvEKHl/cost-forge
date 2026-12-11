'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { useMotion } from '@/components/MotionProvider';
import { MotionSettings } from '@/components/MotionSettings';
import { useTheme } from './ThemeProvider';
import { launchTour } from './Onboarding';

export function Header() {
  const { themes, active, setActive } = useTheme();
  const { t } = useI18n();
  const { locale, setLocale } = useI18n();
  const { code, list, setCode } = useCurrency();
  const { cfg } = useMotion();
  const [motionOpen, setMotionOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg">
      <div className="flex items-center justify-between px-4 md:px-6 h-14 max-w-[1400px] mx-auto w-full">
        <div className="md:hidden shrink-0 font-display text-sm tracking-[0.2em] text-neon neon-text fx-glitch">C//F</div>
        {/* слева пусто: слоган убран, заглушка держит правые контролы у правого края */}
        <div className="hidden md:block" />
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            onClick={launchTour}
            title={t('header.tour')}
            aria-label={t('header.tour')}
            data-tour="replay-tour-btn"
            className="font-display text-[10px] tracking-[0.2em] px-2 py-1.5 border border-line text-muted hover:text-neon hover:border-neon transition-colors"
          >
            ?
          </button>
          <span className="hidden sm:block w-2 h-2 rounded-full bg-acid shadow-[0_0_8px_var(--acid)] animate-pulse" />
          <div className="relative">
            <button
              onClick={() => setMotionOpen((v) => !v)}
              aria-expanded={motionOpen}
              data-tour="motion-btn"
              title={`${t('header.motion')} · ${t('motion.settings')}`}
              className={`font-display text-[10px] tracking-[0.2em] px-2 py-1.5 border transition-colors ${
                cfg.master
                  ? 'text-neon border-neon bg-[color-mix(in_srgb,var(--neon)_12%,transparent)]'
                  : 'text-muted border-line opacity-70'
              }`}
            >
              ⚡
              <span className="hidden sm:inline ml-1">
                {cfg.master ? t('header.motionOn') : t('header.motionOff')}
              </span>
            </button>
            {motionOpen && <MotionSettings onClose={() => setMotionOpen(false)} />}
          </div>
          <div className="flex border border-line">
            {(['ru', 'en'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                className={`font-display text-[10px] tracking-[0.2em] px-2 sm:px-2.5 py-1.5 uppercase transition-colors ${
                  locale === l ? 'text-neon bg-[color-mix(in_srgb,var(--neon)_12%,transparent)]' : 'text-muted hover:text-text'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <select
            aria-label={t('header.currency')}
            title={t('header.currencyHint')}
            className="cyber-input !py-1.5 !px-1.5 sm:!px-2 text-xs w-[3.75rem] sm:w-20"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          >
            {list.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            aria-label={t('header.themeAria')}
            className="cyber-input !py-1.5 !px-1.5 sm:!px-2 text-xs w-[5.5rem] sm:w-44 min-w-0"
            value={active?.id ?? ''}
            onChange={(e) => setActive(Number(e.target.value))}
          >
            {themes.map((th) => (
              <option key={th.id} value={th.id}>
                {th.name}
                {th.isBuiltin ? ' ◆' : ' ✎'}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  );
}
