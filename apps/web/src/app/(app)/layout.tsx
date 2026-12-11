import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { MobileNav } from '@/components/MobileNav';
import { BriefingProvider } from '@/components/Onboarding';
import { AiAssistant } from '@/components/AiAssistant';
import { AppMain } from '@/components/AppMain';
import { AiSessionsProvider } from '@/lib/aiSessions';

const NAV = [
  { href: '/', labelKey: 'nav.dashboard', icon: '⌁' },
  { href: '/products', labelKey: 'nav.products', icon: '⛁' },
  { href: '/expenses', labelKey: 'nav.expenses', icon: '⇄' },
  { href: '/themes', labelKey: 'nav.themes', icon: '◈' },
  { href: '/assistant', labelKey: 'nav.assistant', icon: '✦', tour: 'ai-nav' },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <BriefingProvider>
      <AiSessionsProvider>
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex-1 min-w-0 flex flex-col">
            <Header />
            <AppMain>{children}</AppMain>
          </div>
        </div>
        <MobileNav items={NAV} accent="neon" />
        {/* AI-ассистент: только основной сайт, не /admin (у админки свой layout); на /assistant скрыт */}
        <AiAssistant />
      </AiSessionsProvider>
    </BriefingProvider>
  );
}
