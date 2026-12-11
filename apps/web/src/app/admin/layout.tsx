import { AdminSidebar } from '@/components/AdminSidebar';
import { AdminGate } from '@/components/AdminGate';
import { Header } from '@/components/Header';
import { MobileNav } from '@/components/MobileNav';

const NAV = [
  { href: '/admin', labelKey: 'admin.nav.overview', icon: '⌂' },
  { href: '/admin/crm', labelKey: 'admin.nav.crm', icon: '◉' },
  { href: '/admin/errors', labelKey: 'admin.nav.errors', icon: '☢' },
  { href: '/', labelKey: 'admin.back', icon: '←' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex min-h-screen">
        <AdminSidebar />
        <div className="flex-1 min-w-0 flex flex-col">
          <Header />
          <main className="flex-1 w-full max-w-[1400px] mx-auto p-4 md:p-6 pb-24 md:pb-6">
            <AdminGate>{children}</AdminGate>
          </main>
        </div>
      </div>
      <MobileNav items={NAV} accent="magenta" />
    </>
  );
}
