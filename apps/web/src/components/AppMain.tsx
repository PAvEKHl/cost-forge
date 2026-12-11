'use client';

import { usePathname } from 'next/navigation';

/**
 * Основная область (app). Нижний отступ оставляет место под плавающую кнопку AI-ассистента
 * (и под мобильную навигацию), чтобы пагинация и футеры страниц не перекрывались.
 * /assistant — полноэкранный чат: без отступов, высота = экран минус шапка (h-14).
 */
export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/assistant') {
    return (
      <main className="flex-1 w-full min-h-0 h-[calc(100dvh-3.5rem)] pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>
    );
  }
  return <main className="flex-1 w-full max-w-[1400px] mx-auto p-4 md:p-6 pb-36 md:pb-20">{children}</main>;
}
