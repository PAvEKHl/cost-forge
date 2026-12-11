import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { MotionProvider } from '@/components/MotionProvider';
import { MOTION_BOOT_SCRIPT } from '@/lib/motionBoot';
import { LocaleProvider } from '@/lib/i18n';
import { CurrencyProvider } from '@/lib/currency';
import { ToastProvider } from '@/components/Toasts';
import { ConfirmProvider } from '@/components/Confirm';
import { GlobalErrorHooks } from '@/components/GlobalErrorHooks';
import { VisitorBootstrap } from '@/components/VisitorBootstrap';

export const metadata: Metadata = {
  title: 'COST//FORGE — учёт затрат',
  description: 'Киберпанк-трекер затрат: траты, сроки, аналитика, темы',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#05070d',
};

/**
 * Корневой layout: ТОЛЬКО провайдеры (тема, язык, тосты, подтверждения).
 * Каркас (Sidebar + Header) рендерится один раз в route-группах:
 *  - (app)/layout.tsx  — основной сайт
 *  - admin/layout.tsx  — админ-консоль
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="font-mono text-text antialiased">
        {/* настройки динамики применяются до первой отрисовки — без вспышки анимаций при F5 */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT_SCRIPT }} />
        <LocaleProvider>
          <MotionProvider>
            <ThemeProvider>
              <ToastProvider>
                <ConfirmProvider>
                  <GlobalErrorHooks />
                  <VisitorBootstrap />
                  <CurrencyProvider>{children}</CurrencyProvider>
                </ConfirmProvider>
              </ToastProvider>
            </ThemeProvider>
          </MotionProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
