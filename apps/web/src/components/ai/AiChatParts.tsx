'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { amount, money, toDisplay } from '@/lib/format';
import type { AiAction, ChatMsg } from '@/lib/aiSessions';

type TFn = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Лёгкая безопасная разметка ответов ассистента: **жирный** → <strong>, строки с маркером
 * «- » / «* » / «• » → пункт списка с отступом. Только React-узлы (текст экранируется React), без HTML.
 */
export function RichText({ text }: { text: string }) {
  const inline = (s: string, key: number) =>
    s.split(/(\*\*[^*\n]+?\*\*)/g).map((part, i) =>
      /^\*\*[^*\n]+?\*\*$/.test(part) ? (
        <strong key={`${key}-${i}`} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      ) : (
        part
      ),
    );
  return (
    <>
      {text.split('\n').map((line, i) => {
        const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
        if (bullet) {
          return (
            <div key={i} className="flex gap-1.5">
              <span className="text-neon shrink-0">•</span>
              <span className="min-w-0">{inline(bullet[1], i)}</span>
            </div>
          );
        }
        return line.trim() ? <div key={i}>{inline(line, i)}</div> : <div key={i} className="h-2" />;
      })}
    </>
  );
}

export function ActionBadge({
  action,
  busy,
  t,
  onResolve,
}: {
  action: AiAction;
  busy: boolean;
  t: TFn;
  onResolve: (confirm: boolean) => void;
}) {
  if (action.type === 'error') {
    return <div className="ai-badge ai-badge-err mt-1">⚠ {action.message}</div>;
  }

  const list = (
    <ul className="mt-1 space-y-0.5 text-[11px] text-text">
      {action.items.map((i) => (
        <li key={i.id} className="flex justify-between gap-3">
          <span className="truncate" title={i.name}>
            {i.name}
            {i.qty > 1 ? ` ×${i.qty}` : ''}
            {i.category ? <span className="text-muted"> · {i.category}</span> : null}
          </span>
          <span className="shrink-0 whitespace-nowrap tabular-nums">{money(i.total, i.rates)}</span>
        </li>
      ))}
    </ul>
  );

  if (action.type === 'added') {
    const sum = action.items.reduce((s, i) => s + toDisplay(i.total, i.rates), 0);
    return (
      <div className="ai-badge ai-badge-ok mt-1">
        <div className="flex justify-between gap-3 font-display tracking-wider">
          <span>{t('ai.badge.added', { n: action.items.length })}</span>
          <span className="whitespace-nowrap tabular-nums">{amount(sum)}</span>
        </div>
        {list}
        {action.categoriesCreated.length > 0 && (
          <div className="mt-1 text-[10px] text-muted">{t('ai.badge.newCats', { list: action.categoriesCreated.join(', ') })}</div>
        )}
      </div>
    );
  }

  if (action.type === 'deleted') {
    return (
      <div className="ai-badge ai-badge-del mt-1">
        <div className="font-display tracking-wider">{t('ai.badge.deleted', { n: action.items.length })}</div>
        {list}
      </div>
    );
  }

  // pending_delete
  return (
    <div className="ai-badge ai-badge-warn mt-1">
      <div className="font-display tracking-wider">
        {action.resolved === 'cancelled' ? t('ai.badge.cancelled') : t('ai.badge.pending', { n: action.items.length })}
      </div>
      {list}
      {!action.resolved && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            className="cyber-btn-solid !px-3 !py-1 border-danger text-danger hover:bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
            disabled={busy}
            onClick={() => onResolve(true)}
          >
            {t('ai.confirmDelete')}
          </button>
          <button type="button" className="cyber-btn !px-3 !py-1" disabled={busy} onClick={() => onResolve(false)}>
            {t('common.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Лента сообщений (без контейнера прокрутки) — общая для мини-виджета и /assistant. */
export function MessageList({
  messages,
  busy,
  t,
  onResolve,
}: {
  messages: ChatMsg[];
  busy: boolean;
  t: TFn;
  onResolve: (msgId: string, idx: number, confirm: boolean) => void;
}) {
  return (
    <>
      {messages.map((m) => (
        <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
          <div
            className={`ai-bubble ${m.role === 'user' ? 'ai-bubble-user' : 'ai-bubble-bot'} ${
              m.error ? '!border-danger !text-danger' : ''
            }`}
          >
            {m.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.image} alt={t('ai.imageAttached')} className="mb-2 max-h-40 w-auto border border-line" />
            )}
            {m.content && (
              <div className="whitespace-pre-wrap break-words">
                {m.error ? `⚠ ${m.content}` : m.role === 'assistant' ? <RichText text={m.content} /> : m.content}
              </div>
            )}
          </div>

          {m.actions?.map((a, i) => (
            <ActionBadge key={i} action={a} busy={busy} t={t} onResolve={(ok) => onResolve(m.id, i, ok)} />
          ))}
        </div>
      ))}

      {busy && (
        <div className="flex items-center gap-2 text-xs text-muted font-mono">
          <span className="ai-dots" aria-hidden>
            <span />
            <span />
            <span />
          </span>
          {t('ai.thinking')}
        </div>
      )}
    </>
  );
}

/** Быстрые действия: «Загрузить чек», «Добавить трату», «Удалить последнюю». */
export function QuickChips({
  busy,
  t,
  onReceipt,
  onAdd,
  onDeleteLast,
  className = '',
}: {
  busy: boolean;
  t: TFn;
  onReceipt: () => void;
  onAdd: () => void;
  onDeleteLast: () => void;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      <button type="button" className="ai-chip" disabled={busy} onClick={onReceipt}>
        {t('ai.chip.receipt')}
      </button>
      <button type="button" className="ai-chip" disabled={busy} onClick={onAdd}>
        {t('ai.chip.add')}
      </button>
      <button type="button" className="ai-chip" disabled={busy} onClick={onDeleteLast}>
        {t('ai.chip.deleteLast')}
      </button>
    </div>
  );
}

// ---------- голосовой ввод (Web Speech API) ----------

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Диктовка в поле ввода: язык распознавания = язык интерфейса. onText получает финальные фразы.
 * supported=false (нет API в браузере) — кнопка выключается с подсказкой.
 */
export function useVoiceInput(lang: string, onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => {
    setSupported(getSpeechCtor() !== null);
    return () => recRef.current?.abort();
  }, []);

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor || recRef.current) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let text = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) text += e.results[i][0].transcript;
      }
      if (text.trim()) onTextRef.current(text.trim());
    };
    rec.onerror = (e) => setError(e.error);
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
    };
    recRef.current = rec;
    setError(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      recRef.current = null;
      setListening(false);
    }
  }, [lang]);

  const toggle = useCallback(() => (recRef.current ? stop() : start()), [start, stop]);

  return { supported, listening, error, toggle, stop };
}
