'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n';

const LINKS = [
  { href: '/admin', key: 'admin.nav.overview', icon: '⌂' },
  { href: '/admin/crm', key: 'admin.nav.crm', icon: '◉' },
  { href: '/admin/errors', key: 'admin.nav.errors', icon: '☢' },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-line bg-panel backdrop-blur sticky top-0 h-screen">
      <div className="p-5 border-b border-line">
        <div className="font-display text-base tracking-[0.12em] whitespace-nowrap text-magenta neon-text fx-glitch">ADMIN//CONSOLE</div>
        <div className="font-mono text-[10px] text-muted mt-1 tracking-[0.3em]">{t('admin.subtitle')}</div>
        <div className="mt-2 inline-block font-display text-[9px] tracking-[0.25em] px-2 py-0.5 border border-magenta text-magenta">
          {t('admin.badge')}
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {LINKS.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`fx-nav-wave flex items-center gap-3 px-3 py-2.5 font-display text-[11px] tracking-[0.2em] uppercase border transition-all ${
                active
                  ? 'border-magenta text-magenta bg-[color-mix(in_srgb,var(--magenta)_10%,transparent)] neon-text'
                  : 'border-transparent text-muted hover:text-text hover:border-line'
              }`}
            >
              <span className="text-base leading-none">{l.icon}</span>
              {t(l.key)}
              {active && <span className="ml-auto w-1.5 h-1.5 bg-magenta animate-pulse" />}
            </Link>
          );
        })}
        <div className="pt-3 mt-3 border-t border-line">
          <Link
            href="/"
            className="flex items-center gap-3 px-3 py-2.5 font-display text-[11px] tracking-[0.2em] uppercase text-muted hover:text-neon transition-colors"
          >
            <span className="text-base leading-none">←</span>
            {t('admin.back')}
          </Link>
        </div>
      </nav>
      <div className="p-4 border-t border-line font-mono text-[10px] text-muted leading-relaxed">
        <div className="flex items-center gap-2">
          <span
            className="w-7 h-7 shrink-0 rounded-full overflow-hidden border border-line bg-panel2"
            style={{ boxShadow: '0 0 8px -2px color-mix(in srgb, var(--magenta) 40%, transparent)' }}
          >
            <img src="/logo.png" alt={t('nav.logoAlt')} className="w-full h-full rounded-full object-cover" />
          </span>
          <div>
            <div className="text-magenta tracking-[0.15em]">graft-soft</div>
            <div className="opacity-60">{t('admin.brandSub')}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
