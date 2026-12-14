'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getClientId } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { getActiveCurrency } from '@/lib/format';
import { emitDataChanged } from '@/lib/dataSync';

// ---------- типы ответа POST /api/ai/chat ----------

export interface AiExpenseItem {
  id: number;
  name: string;
  qty: number;
  /** В базе ₽ — на экран через money(). */
  total: number;
  /** Курсы, закреплённые за тратой (нет в старых чатах). */
  rates?: Record<string, number> | null;
  category: string | null;
  date: string;
}

export type AiAction =
  | { type: 'added'; items: AiExpenseItem[]; categoriesCreated: string[] }
  | { type: 'deleted'; items: AiExpenseItem[] }
  | { type: 'pending_delete'; items: AiExpenseItem[]; resolved?: 'cancelled' }
  | { type: 'error'; message: string };

interface AiChatResult {
  reply: string;
  actions: AiAction[];
  model: string;
}

export interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Миниатюра прикреплённого чека (только в памяти, в storage не пишем). */
  image?: string;
  actions?: AiAction[];
  error?: boolean;
}

export interface ChatSession {
  id: string;
  /** Пусто, пока нет первого сообщения пользователя — UI показывает «Новый чат». */
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMsg[];
}

const STORAGE_PREFIX = 'costforge-ai-sessions';
const FAB_HIDDEN_KEY = 'costforge-ai-fab-hidden';
const LEGACY_KEY = 'costforge-ai-chat';
const MAX_SESSIONS = 30;
const MAX_STORED_MSGS = 60;
const MAX_IMAGE_SIDE = 1600;
const TITLE_LEN = 48;

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const newSession = (): ChatSession => {
  const now = Date.now();
  return { id: uid(), title: '', createdAt: now, updatedAt: now, messages: [] };
};

const makeTitle = (text: string) => {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > TITLE_LEN ? `${s.slice(0, TITLE_LEN - 1)}…` : s;
};

interface Stored {
  activeId: string | null;
  sessions: ChatSession[];
}

function loadStored(key: string): Stored {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      if (Array.isArray(parsed.sessions)) return parsed;
    }
  } catch {
    // повреждённые данные — начинаем с чистого листа
  }
  // перенос однодиалоговой истории прежней версии (sessionStorage вкладки)
  try {
    const legacy = sessionStorage.getItem(LEGACY_KEY);
    const msgs = legacy ? (JSON.parse(legacy) as ChatMsg[]) : [];
    if (msgs.length) {
      const s = newSession();
      s.messages = msgs;
      s.title = makeTitle(msgs.find((m) => m.role === 'user')?.content ?? '');
      return { activeId: s.id, sessions: [s] };
    }
  } catch {
    // нет старой истории — ок
  }
  return { activeId: null, sessions: [] };
}

function saveStored(key: string, data: Stored) {
  try {
    const sessions = data.sessions.slice(0, MAX_SESSIONS).map((s) => ({
      ...s,
      messages: s.messages.slice(-MAX_STORED_MSGS).map(({ image: _img, ...m }) => m),
    }));
    localStorage.setItem(key, JSON.stringify({ activeId: data.activeId, sessions }));
  } catch {
    // storage недоступен/переполнен — сессии живут только в памяти
  }
}

/** Сжимаем фото чека перед отправкой: длинная сторона ≤ 1600px, JPEG 0.85 (обычно 150–500 КБ). */
export async function fileToDataUrl(file: File): Promise<string> {
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('image decode failed'));
    el.src = src;
  });
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** Краткая сводка действий — уходит в историю, чтобы модель помнила, что уже сделано («удали то, что добавил»). */
function actionsDigest(actions?: AiAction[]): string {
  if (!actions?.length) return '';
  return actions
    .map((a) => {
      if (a.type === 'error') return `[error: ${a.message}]`;
      const list = a.items.map((i) => `#${i.id} ${i.name}`).join(', ');
      if (a.type === 'added') return `[added: ${list}]`;
      if (a.type === 'deleted') return `[deleted: ${list}]`;
      return a.resolved ? `[delete cancelled: ${list}]` : `[awaiting delete confirmation: ${list}]`;
    })
    .join(' ');
}

function notifyChanges(actions: AiAction[]) {
  const added = actions.reduce((s, a) => s + (a.type === 'added' ? a.items.length : 0), 0);
  const deleted = actions.reduce((s, a) => s + (a.type === 'deleted' ? a.items.length : 0), 0);
  if (added || deleted) emitDataChanged({ source: 'ai', added, deleted });
}

interface AiSessionsCtx {
  hydrated: boolean;
  sessions: ChatSession[];
  active: ChatSession | null;
  activeId: string | null;
  busy: boolean;
  /** Отправка в активную сессию (создаётся при необходимости). */
  send: (text: string, image?: string | null) => Promise<void>;
  resolvePending: (msgId: string, idx: number, confirm: boolean) => Promise<void>;
  /** Сообщение-ошибка от ассистента (например, не удалось прочитать фото). */
  pushError: (text: string) => void;
  newChat: () => void;
  switchSession: (id: string) => void;
  deleteSession: (id: string) => void;
  clearActive: () => void;
  /** Плавающий мини-виджет скрыт пользователем (localStorage). */
  fabHidden: boolean;
  setFabHidden: (hidden: boolean) => void;
}

const Ctx = createContext<AiSessionsCtx | null>(null);

/**
 * Общие чат-сессии FORGE//AI: мини-виджет и страница /assistant работают с одним состоянием,
 * поэтому переход между ними не теряет контекст. Хранение — localStorage по client id посетителя.
 */
export function AiSessionsProvider({ children }: { children: React.ReactNode }) {
  const { t, locale } = useI18n();
  const [storeKey, setStoreKey] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fabHidden, setFabHiddenState] = useState(false);

  // актуальные значения для асинхронных колбэков
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const busyRef = useRef(false);

  useEffect(() => {
    const key = `${STORAGE_PREFIX}:${getClientId() || 'anon'}`;
    const stored = loadStored(key);
    setSessions(stored.sessions);
    setActiveId(stored.sessions.some((s) => s.id === stored.activeId) ? stored.activeId : stored.sessions[0]?.id ?? null);
    try {
      setFabHiddenState(localStorage.getItem(FAB_HIDDEN_KEY) === '1');
    } catch {
      // нет storage — виджет виден
    }
    setStoreKey(key);
  }, []);

  useEffect(() => {
    if (storeKey) saveStored(storeKey, { activeId, sessions });
  }, [storeKey, sessions, activeId]);

  const setFabHidden = useCallback((hidden: boolean) => {
    setFabHiddenState(hidden);
    try {
      if (hidden) localStorage.setItem(FAB_HIDDEN_KEY, '1');
      else localStorage.removeItem(FAB_HIDDEN_KEY);
    } catch {
      // нет storage — только в памяти
    }
  }, []);

  /** Точечное обновление сессии; свежие сессии поднимаются наверх списка. */
  const patchSession = useCallback((id: string, fn: (s: ChatSession) => ChatSession) => {
    setSessions((list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return list;
      const updated = fn(list[idx]);
      return [updated, ...list.slice(0, idx), ...list.slice(idx + 1)];
    });
  }, []);

  /** id активной сессии; если её нет — создаём пустую. */
  const ensureActive = useCallback((): string => {
    const current = sessionsRef.current.find((s) => s.id === activeId);
    if (current) return current.id;
    const s = newSession();
    sessionsRef.current = [s, ...sessionsRef.current];
    setSessions((list) => [s, ...list].slice(0, MAX_SESSIONS));
    setActiveId(s.id);
    return s.id;
  }, [activeId]);

  const send = useCallback(
    async (textArg: string, image?: string | null) => {
      const text = textArg.trim();
      if (busyRef.current || (!text && !image)) return;
      const sid = ensureActive();
      const prev = sessionsRef.current.find((s) => s.id === sid)?.messages ?? [];

      const userMsg: ChatMsg = { id: uid(), role: 'user', content: text || t('ai.receiptPrompt'), image: image ?? undefined };
      const next = [...prev, userMsg];
      patchSession(sid, (s) => ({
        ...s,
        title: s.title || makeTitle(userMsg.content),
        updatedAt: Date.now(),
        messages: [...s.messages, userMsg],
      }));
      busyRef.current = true;
      setBusy(true);

      const history = next
        .filter((m) => !m.error)
        .slice(-16)
        .map((m) => ({
          role: m.role,
          content:
            (m.role === 'assistant' ? [m.content, actionsDigest(m.actions)].filter(Boolean).join('\n') : m.content) ||
            (m.image ? t('ai.imageAttached') : '…'),
        }));

      let reply: ChatMsg;
      try {
        const res = await api.post<AiChatResult>('/ai/chat', {
          messages: history,
          image: image ?? undefined,
          currency: getActiveCurrency().code,
          locale,
        });
        reply = { id: uid(), role: 'assistant', content: res.reply || (res.actions.length ? '' : t('ai.done')), actions: res.actions };
        notifyChanges(res.actions);
      } catch (e) {
        reply = { id: uid(), role: 'assistant', content: (e as Error).message, error: true };
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
      // ответ уходит в ту сессию, где задан вопрос, даже если пользователь переключился
      patchSession(sid, (s) => ({ ...s, updatedAt: Date.now(), messages: [...s.messages, reply] }));
    },
    [ensureActive, patchSession, locale, t],
  );

  /** Подтверждение/отмена удаления, предложенного ассистентом (несколько совпадений). */
  const resolvePending = useCallback(
    async (msgId: string, idx: number, confirm: boolean) => {
      const sess = sessionsRef.current.find((s) => s.messages.some((m) => m.id === msgId));
      const action = sess?.messages.find((m) => m.id === msgId)?.actions?.[idx];
      if (!sess || !action || action.type !== 'pending_delete') return;

      const replaceAction = (nextAction: AiAction) =>
        patchSession(sess.id, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === msgId ? { ...m, actions: m.actions?.map((a, i) => (i === idx ? nextAction : a)) } : m,
          ),
        }));

      if (!confirm) {
        replaceAction({ ...action, resolved: 'cancelled' });
        return;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await api.post<{ actions: AiAction[] }>('/ai/confirm-delete', { ids: action.items.map((i) => i.id) });
        replaceAction(res.actions[0] ?? { type: 'deleted', items: [] });
        notifyChanges(res.actions);
      } catch (e) {
        replaceAction({ type: 'error', message: (e as Error).message });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [patchSession],
  );

  const pushError = useCallback(
    (text: string) => {
      const sid = ensureActive();
      patchSession(sid, (s) => ({
        ...s,
        messages: [...s.messages, { id: uid(), role: 'assistant', content: text, error: true }],
      }));
    },
    [ensureActive, patchSession],
  );

  const newChat = useCallback(() => {
    const current = sessionsRef.current.find((s) => s.id === activeId);
    if (current && current.messages.length === 0) return; // уже пустой чат — не плодим дубли
    const s = newSession();
    setSessions((list) => [s, ...list.filter((x) => x.messages.length > 0)].slice(0, MAX_SESSIONS));
    setActiveId(s.id);
  }, [activeId]);

  const switchSession = useCallback((id: string) => setActiveId(id), []);

  const deleteSession = useCallback(
    (id: string) => {
      const rest = sessionsRef.current.filter((s) => s.id !== id);
      setSessions(rest);
      if (id === activeId) setActiveId(rest[0]?.id ?? null);
    },
    [activeId],
  );

  const clearActive = useCallback(() => {
    if (!activeId) return;
    patchSession(activeId, (s) => ({ ...s, title: '', messages: [], updatedAt: Date.now() }));
  }, [activeId, patchSession]);

  const active = useMemo(() => sessions.find((s) => s.id === activeId) ?? null, [sessions, activeId]);

  const value = useMemo<AiSessionsCtx>(
    () => ({
      hydrated: storeKey !== null,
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
      clearActive,
      fabHidden,
      setFabHidden,
    }),
    [storeKey, sessions, active, activeId, busy, send, resolvePending, pushError, newChat, switchSession, deleteSession, clearActive, fabHidden, setFabHidden],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAiSessions(): AiSessionsCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAiSessions must be used inside <AiSessionsProvider>');
  return ctx;
}
