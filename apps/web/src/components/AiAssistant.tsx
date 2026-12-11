'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { fileToDataUrl, useAiSessions } from '@/lib/aiSessions';
import { MessageList, QuickChips, RichText } from '@/components/ai/AiChatParts';

/**
 * Плавающий мини-виджет FORGE//AI (только маршруты (app), не /admin).
 * Состояние чатов общее с полноэкранной страницей /assistant (lib/aiSessions):
 * «⤢» открывает текущую сессию на /assistant, «×» на свёрнутой кнопке скрывает виджет.
 * Ключ adaptionlabs.ai живёт на бэкенде — фронт ходит в POST /api/ai/chat с X-Client-Id.
 */
export function AiAssistant() {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const { active, busy, send, resolvePending, pushError, clearActive, newChat, fabHidden, setFabHidden, hydrated } =
    useAiSessions();
  const messages = active?.messages ?? [];

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [image, setImage] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const onAssistantPage = pathname === '/assistant';

  // на /assistant мини-панель не нужна — закрываем, чтобы по возвращении не всплывала
  useEffect(() => {
    if (onAssistantPage) setOpen(false);
  }, [onAssistantPage]);

  // автопрокрутка к последнему сообщению
  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const attachFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file || !file.type.startsWith('image/')) return;
      try {
        setImage(await fileToDataUrl(file));
        inputRef.current?.focus();
      } catch {
        pushError(t('ai.imageError'));
      }
    },
    [t, pushError],
  );

  const submit = (textArg?: string) => {
    const text = (textArg ?? input).trim();
    if (busy || (!text && !image)) return;
    const img = image;
    setInput('');
    setImage(null);
    void send(text, img);
  };

  const expand = () => {
    setOpen(false);
    router.push('/assistant');
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.clipboardData.items)
      .find((i) => i.kind === 'file' && i.type.startsWith('image/'))
      ?.getAsFile();
    if (file) {
      e.preventDefault();
      attachFile(file);
    }
  };

  // скрыт пользователем или открыта полноэкранная версия; до гидрации не мигаем кнопкой
  if (onAssistantPage || !hydrated || fabHidden) return null;

  const chips = (
    <QuickChips
      busy={busy}
      t={t}
      onReceipt={() => fileRef.current?.click()}
      onAdd={() => {
        setInput(t('ai.chip.addTemplate'));
        inputRef.current?.focus();
      }}
      onDeleteLast={() => submit(t('ai.chip.deleteLastPrompt'))}
    />
  );

  return (
    <>
      {/* свёрнутое состояние: плавающая кнопка + «⤢» и «×» */}
      {!open && (
        <div className="ai-fab-group fixed right-4 bottom-20 md:bottom-4 z-[90] flex items-stretch">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t('ai.open')}
            title={t('ai.open')}
            data-tour="ai-fab"
            className="ai-fab flex items-center gap-2 px-3.5 py-3 bg-panel border border-neon text-neon font-display text-[11px] tracking-[0.2em] uppercase"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-neon opacity-60 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-neon" />
            </span>
            <span className="neon-text">AI</span>
            <span className="hidden sm:inline text-muted">{t('ai.fabLabel')}</span>
          </button>
          <div className="ai-fab-side flex flex-col">
            <button
              type="button"
              className="ai-fab-mini"
              onClick={expand}
              title={t('ai.expand')}
              aria-label={t('ai.expand')}
            >
              ⤢
            </button>
            <button
              type="button"
              className="ai-fab-mini"
              onClick={() => setFabHidden(true)}
              title={t('ai.hideFab')}
              aria-label={t('ai.hideFab')}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* развёрнутое состояние: панель чата */}
      {open && (
        <section
          role="dialog"
          data-tour-layer
          aria-label={t('ai.title')}
          className="cyber-panel cyber-panel-glow bg-panel fixed right-4 bottom-20 md:bottom-4 z-[90] flex flex-col w-[min(420px,calc(100vw-2rem))] h-[min(640px,calc(100dvh-7rem))] md:h-[min(640px,calc(100dvh-2rem))]"
        >
          {/* шапка */}
          <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line">
            <div className="min-w-0">
              <div className="font-display text-xs tracking-[0.3em] text-neon neon-text">{t('ai.title')}</div>
              <div className="text-[10px] text-muted truncate" title={active?.title || t('ai.subtitle')}>
                {active?.title || t('ai.subtitle')}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="ai-icon-btn"
                title={t('ai.newChat')}
                aria-label={t('ai.newChat')}
                disabled={busy || messages.length === 0}
                onClick={newChat}
              >
                ＋
              </button>
              <button
                type="button"
                className="ai-icon-btn"
                title={t('ai.clear')}
                aria-label={t('ai.clear')}
                disabled={busy || messages.length === 0}
                onClick={clearActive}
              >
                ⟲
              </button>
              <button type="button" className="ai-icon-btn" title={t('ai.expand')} aria-label={t('ai.expand')} onClick={expand}>
                ⤢
              </button>
              <button
                type="button"
                className="ai-icon-btn"
                title={t('ai.close')}
                aria-label={t('ai.close')}
                onClick={() => setOpen(false)}
              >
                ✕
              </button>
            </div>
          </header>

          {/* история */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 text-sm">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="ai-bubble ai-bubble-bot">
                  <RichText text={t('ai.greeting')} />
                </div>
                {chips}
              </div>
            )}
            <MessageList messages={messages} busy={busy} t={t} onResolve={resolvePending} />
          </div>

          {/* ввод */}
          <div className="border-t border-line p-3 space-y-2">
            {messages.length > 0 && chips}

            {image && (
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt={t('ai.imageAttached')} className="h-14 w-14 object-cover border border-neon" />
                <span className="text-[11px] text-muted flex-1">{t('ai.imageReady')}</span>
                <button type="button" className="ai-icon-btn" title={t('ai.removeImage')} aria-label={t('ai.removeImage')} onClick={() => setImage(null)}>
                  ✕
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <button
                type="button"
                className="ai-icon-btn h-10 w-10 shrink-0"
                title={t('ai.attach')}
                aria-label={t('ai.attach')}
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                📎
              </button>
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                placeholder={t('ai.placeholder')}
                className="cyber-input resize-none max-h-32 min-h-[40px]"
                disabled={busy}
              />
              <button
                type="button"
                className="cyber-btn h-10 shrink-0 !px-3"
                disabled={busy || (!input.trim() && !image)}
                onClick={() => submit()}
                aria-label={t('ai.send')}
                title={t('ai.send')}
              >
                ➤
              </button>
            </div>
            <div className="text-[9px] text-muted tracking-wider text-right">{t('ai.poweredBy')}</div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                attachFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </section>
      )}
    </>
  );
}
