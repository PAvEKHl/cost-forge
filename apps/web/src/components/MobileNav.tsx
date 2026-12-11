'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useBriefing } from '@/components/Onboarding';

export interface MobileNavItem {
  href: string;
  labelKey: string;
  icon: string;
  /** Необязательная цель тура (data-tour). */
  tour?: string;
}

/** Нижняя навигация для мобильных (как в приложениях). Скрывается на md+. */
export function MobileNav({ items, accent = 'neon' }: { items: MobileNavItem[]; accent?: 'neon' | 'magenta' }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const briefing = useBriefing();
  const colorVar = accent === 'neon' ? 'var(--neon)' : 'var(--magenta)';

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-50 md:hidden border-t border-line bg-panel backdrop-blur"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              data-tour={l.tour}
              onClick={(e) => {
                // брифинг, шаг «navAssistant» (мобильная версия): движок тура сам откроет /assistant
                if (l.href === '/assistant' && briefing.isStep('navAssistant')) {
                  e.preventDefault();
                  briefing.next();
                }
              }}
              className="flex flex-col items-center gap-0.5 py-2.5 font-display text-[9px] tracking-[0.15em] uppercase"
              style={{ color: active ? colorVar : 'var(--muted)' }}
            >
              <span className="text-lg leading-none" style={active ? { textShadow: `0 0 10px ${colorVar}` } : undefined}>
                {l.icon}
              </span>
              <span className="truncate max-w-full px-1">{t(l.labelKey)}</span>
              {active && (
                <span className="w-4 h-0.5" style={{ background: colorVar, boxShadow: `0 0 8px ${colorVar}` }} />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
