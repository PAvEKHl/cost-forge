'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { getAdminKey, setAdminKey } from '@/lib/api';

const KEY_STORE = 'costforge-admin-key'; // legacy: ключ из прежних версий, больше не используется

/**
 * Вход в админ-консоль: ключ X-Admin-Key запрашивается при каждом открытии /admin
 * (новая загрузка страницы) и хранится только в памяти — localStorage не используется.
 * Ключ отправляет api-клиент (lib/api.ts) с каждым запросом; сервер сверяет с ADMIN_KEY.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [key, setKey] = useState<string | null>(null); // null = ключ ещё не введён
  const [ready, setReady] = useState(false); // false = ещё гидратация
  const [input, setInput] = useState('');

  useEffect(() => {
    localStorage.removeItem(KEY_STORE); // подчищаем ключ, оставшийся от прежней версии
    setKey(getAdminKey()); // в рамках текущей загрузки страницы ключ мог быть уже введён
    setReady(true);
  }, []);

  if (!ready) return <div className="font-mono text-muted animate-pulse">{t('common.loading')}</div>;

  if (key) return <>{children}</>;

  const enter = () => {
    const v = input.trim();
    if (!v) return;
    setAdminKey(v); // только память — переживёт навигацию по сайту, но не перезагрузку страницы
    setKey(v);
  };

  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="cyber-panel cyber-panel-glow p-6 w-full max-w-sm">
        <div className="cyber-title mb-2">// {t('admin.gate.title')}</div>
        <p className="font-mono text-xs text-muted mb-4">{t('admin.gate.hint')}</p>
        <div className="flex gap-2">
          <input
            className="cyber-input"
            type="password"
            autoFocus
            placeholder={t('admin.gate.placeholder')}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && enter()}
          />
          <button className="cyber-btn whitespace-nowrap" onClick={enter}>
            {t('admin.gate.enter')}
          </button>
        </div>
      </div>
    </div>
  );
}
