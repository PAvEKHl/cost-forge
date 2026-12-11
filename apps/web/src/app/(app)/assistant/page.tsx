'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { fileToDataUrl, useAiSessions, type ChatSession } from '@/lib/aiSessions';
import { MessageList, QuickChips, useVoiceInput } from '@/components/ai/AiChatParts';
import { useConfirm } from '@/components/Confirm';

const MAX_COMPOSER_H = 200;

/**
 * Полноэкранный FORGE//AI: слева список сессий, по центру лента (max-w-3xl), снизу композер
 * с вложением чека, диктовкой и быстрыми действиями. Состояние общее с плавающим мини-виджетом.
 * Выбора модели нет и не будет — это единственный ассистент приложения.
 */
export default function AssistantPage() {
  const { t, locale } = useI18n();
  const confirm = useConfirm();
  const {
    hydrated,
    sessions,
    active,
    activeId,
    busy,
    send,
    resolvePending,
    pushError,
    newChat,
    switchSession,
    deleteSession,
    fabHidden,
    setFabHidden,
  } = useAiSessions();
  const messages = active?.messages ?? [];

  const [input, setInput] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false); // мобильный выдвижной список сессий

  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceInput(locale === 'en' ? 'en-US' : 'ru-RU', (text) =>
    setInput((prev) => (prev.trim() ? `${prev.replace(/\s+$/, '')} ${text}` : text)),
  );

  // автопрокрутка к последнему сообщению
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy, activeId]);

  // авто-рост поля ввода
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_COMPOSER_H)}px`;
  }, [input]);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [activeId, busy]);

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
    if (voice.listening) voice.stop();
    const img = image;
    setInput('');
    setImage(null);
    void send(text, img);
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

  const onDelete = async (s: ChatSession) => {
    const ok = await confirm(t('ai.deleteChatConfirm', { title: s.title || t('ai.untitled') }));
    if (ok) deleteSession(s.id);
  };

  const pick = (id: string) => {
    switchSession(id);
    setPanelOpen(false);
  };

  const startNew = () => {
    newChat();
    setPanelOpen(false);
    setInput('');
    setImage(null);
  };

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

  const dateFmt = (ts: number) =>
    new Date(ts).toLocaleDateString(locale === 'en' ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'short' });

  const sessionsPanel = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-line">
        <button type="button" className="cyber-btn w-full justify-center" onClick={startNew} disabled={busy}>
          {t('ai.newChatBtn')}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 pt-1 pb-2 font-display text-[10px] tracking-[0.25em] text-muted uppercase">{t('ai.sessions')}</div>
        {hydrated && sessions.length === 0 && <div className="px-2 text-[11px] text-muted font-mono">{t('ai.noSessions')}</div>}
        {sessions.map((s) => (
          <div key={s.id} className="group relative">
            <button
              type="button"
              data-active={s.id === activeId}
              onClick={() => pick(s.id)}
              className="ai-session w-full text-left pl-3 pr-8 py-2"
              title={s.title || t('ai.untitled')}
            >
              <div className="truncate text-[13px]">{s.title || t('ai.untitled')}</div>
              <div className="text-[10px] text-muted font-mono">{dateFmt(s.updatedAt)}</div>
            </button>
            <button
              type="button"
              onClick={() => onDelete(s)}
              disabled={busy}
              title={t('ai.deleteChat')}
              aria-label={t('ai.deleteChat')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-muted hover:text-danger opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity disabled:opacity-30"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const voiceTitle = !voice.supported
    ? t('ai.voiceUnsupported')
    : voice.listening
      ? t('ai.voiceStop')
      : t('ai.voiceStart');

  return (
    <div className="flex h-full min-h-0" data-tour="assistant-workspace">
      {/* список сессий: колонка на md+, выдвижная панель на мобильных */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-line bg-panel">{sessionsPanel}</aside>
      {panelOpen && (
        <div className="md:hidden fixed inset-0 z-[95] flex" role="dialog" aria-label={t('ai.sessions')}>
          <div className="w-72 max-w-[85vw] h-full bg-panel border-r border-line">{sessionsPanel}</div>
          <button
            type="button"
            className="flex-1 bg-[color-mix(in_srgb,var(--bg)_70%,transparent)]"
            aria-label={t('ai.close')}
            onClick={() => setPanelOpen(false)}
          />
        </div>
      )}

      <section className="flex-1 min-w-0 flex flex-col">
        {/* верхняя строка */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line">
          <button
            type="button"
            className="ai-icon-btn md:hidden"
            onClick={() => setPanelOpen(true)}
            title={t('ai.sessions')}
            aria-label={t('ai.sessions')}
          >
            ☰
          </button>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xs tracking-[0.3em] text-neon neon-text">{t('ai.title')}</div>
            <div className="text-[11px] text-muted truncate">{active?.title || t('ai.subtitle')}</div>
          </div>
          <label className="flex items-center gap-2 text-[10px] text-muted font-mono cursor-pointer select-none" title={t('ai.fabToggleHint')}>
            <input
              type="checkbox"
              className="accent-[var(--neon)]"
              aria-label={t('ai.fabToggleHint')}
              checked={!fabHidden}
              onChange={(e) => setFabHidden(!e.target.checked)}
            />
            <span className="hidden sm:inline">{t('ai.fabToggle')}</span>
          </label>
        </div>

        {/* лента */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-4 text-sm">
            {messages.length === 0 ? (
              <div className="pt-[8vh] text-center space-y-4">
                <div className="font-display text-2xl md:text-3xl tracking-[0.15em] text-neon neon-text">{t('ai.welcomeTitle')}</div>
                <p className="text-muted text-sm max-w-xl mx-auto leading-relaxed">{t('ai.welcomeText')}</p>
                <div className="flex justify-center">{chips}</div>
              </div>
            ) : (
              <MessageList messages={messages} busy={busy} t={t} onResolve={resolvePending} />
            )}
          </div>
        </div>

        {/* композер */}
        <div className="px-4 pb-4 pt-2">
          <div className="max-w-3xl mx-auto space-y-2">
            {messages.length > 0 && chips}

            <div className="ai-composer">
              {image && (
                <div className="flex items-center gap-2 px-3 pt-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image} alt={t('ai.imageAttached')} className="h-14 w-14 object-cover border border-neon" />
                  <span className="text-[11px] text-muted flex-1">{t('ai.imageReady')}</span>
                  <button type="button" className="ai-icon-btn" title={t('ai.removeImage')} aria-label={t('ai.removeImage')} onClick={() => setImage(null)}>
                    ✕
                  </button>
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                placeholder={voice.listening ? t('ai.listening') : t('ai.placeholder')}
                className="block w-full resize-none bg-transparent text-text placeholder:text-muted px-3 pt-3 pb-1 text-sm outline-none"
                style={{ maxHeight: MAX_COMPOSER_H }}
                disabled={busy}
              />

              <div className="flex items-center gap-1.5 px-2 pb-2">
                <button
                  type="button"
                  className="ai-icon-btn h-9 w-9"
                  title={t('ai.attach')}
                  aria-label={t('ai.attach')}
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  📎
                </button>
                {/* обёртка: у disabled-кнопки подсказка title в части браузеров не показывается */}
                <span className="inline-flex" title={voiceTitle}>
                  <button
                    type="button"
                    className={`ai-icon-btn h-9 w-9 ${voice.listening ? 'ai-rec' : ''}`}
                    aria-label={voiceTitle}
                    aria-pressed={voice.listening}
                    disabled={!voice.supported || busy}
                    onClick={voice.toggle}
                  >
                    🎤
                  </button>
                </span>
                {voice.listening && (
                  <span className="flex items-center gap-1.5 text-[11px] font-mono text-danger" role="status">
                    <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
                    {t('ai.listening')}
                  </span>
                )}
                {voice.error && !voice.listening && (
                  <span className="text-[11px] font-mono text-danger truncate">{t('ai.voiceError')}</span>
                )}
                <button
                  type="button"
                  className="cyber-btn h-9 ml-auto !px-4"
                  disabled={busy || (!input.trim() && !image)}
                  onClick={() => submit()}
                  aria-label={t('ai.send')}
                  title={t('ai.send')}
                >
                  ➤
                </button>
              </div>
            </div>

            <div className="text-[9px] text-muted tracking-wider text-center">{t('ai.composerHint')} · {t('ai.poweredBy')}</div>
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
        </div>
      </section>
    </div>
  );
}
