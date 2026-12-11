'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useBriefing } from '@/components/Onboarding';

const LINKS = [
  { href: '/', key: 'nav.dashboard', icon: '⌁' },
  { href: '/products', key: 'nav.products', icon: '⛁' },
  { href: '/expenses', key: 'nav.expenses', icon: '⇄' },
  { href: '/themes', key: 'nav.themes', icon: '◈' },
  { href: '/assistant', key: 'nav.assistant', icon: '✦', tour: 'ai-nav' },
];

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const briefing = useBriefing();
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-line bg-panel backdrop-blur sticky top-0 h-screen">
      <div className="p-5 border-b border-line">
        <div className="font-display text-lg tracking-[0.2em] text-neon neon-text fx-glitch">COST//FORGE</div>
        <div className="font-mono text-[10px] text-muted mt-1 tracking-[0.3em]">{t('nav.subtitle')}</div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {LINKS.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              data-tour={'tour' in l ? l.tour : undefined}
              onClick={(e) => {
                // брифинг, шаг «navAssistant»: клик по «AI АССИСТЕНТ» → шаг «assistantPage».
                // Навигацию ведёт движок брифинга — иначе гонка Link-навигации и пуша назад на маршрут шага.
                if (l.href === '/assistant' && briefing.isStep('navAssistant')) {
                  e.preventDefault();
                  briefing.next();
                }
              }}
              className={`fx-nav-wave flex items-center gap-3 px-3 py-2.5 font-display text-[11px] tracking-[0.2em] uppercase border transition-all ${
                active
                  ? 'border-neon text-neon bg-[color-mix(in_srgb,var(--neon)_8%,transparent)] neon-text'
                  : 'border-transparent text-muted hover:text-text hover:border-line'
              }`}
            >
              <span className="text-base leading-none">{l.icon}</span>
              {t(l.key)}
              {active && <span className="ml-auto w-1.5 h-1.5 bg-neon animate-pulse" />}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-line font-mono text-[10px] text-muted leading-relaxed">
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 shrink-0 rounded-full overflow-hidden border border-line bg-panel2"
            style={{ boxShadow: '0 0 8px -2px color-mix(in srgb, var(--neon) 40%, transparent)' }}
          >
            <img src="/logo.png" alt={t('nav.logoAlt')} className="w-full h-full rounded-full object-cover" />
          </span>
          <div>
            <div className="text-acid tracking-[0.15em]">graft-soft</div>
            <div className="opacity-60">{t('nav.brandSub')}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
