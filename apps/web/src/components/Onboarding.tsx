'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';

const FLAG = 'costforge-onboarded';
const STEP_KEY = 'costforge-briefing-step';
const LAUNCH_EVENT = 'costforge-tour-launch';
/** Зазор неона вокруг цели и таймаут ожидания цели после навигации. */
const SPOT_PAD = 10;
/** Таймаут ожидания цели: после навигации (маунт страницы) и на уже открытой странице. */
const TARGET_TIMEOUT = 3000;
const SAME_ROUTE_TIMEOUT = 800;
/** tipAt: 'inside-top' — отступ тултипа от верха цели: пропускаем её верхнюю панель (~57px) с запасом. */
const INSIDE_TOP_OFFSET = 76;

/** Ручной запуск брифинга (кнопка «?» в шапке) — с нуля, для любых пользователей. */
export function launchTour() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LAUNCH_EVENT));
}

/** Первая видимая цель из цепочки «A || B» (display:none — пропускаем: сайдбар скрыт на мобильных). */
function findTarget(selector: string): HTMLElement | null {
  for (const part of selector.split('||')) {
    const els = document.querySelectorAll<HTMLElement>(part.trim());
    for (const el of Array.from(els)) if (el.getClientRects().length > 0) return el;
  }
  return null;
}

function matchesTarget(el: HTMLElement, selector: string): boolean {
  return selector.split('||').some((part) => el.matches(part.trim()));
}

export interface BriefingStep {
  /** Стабильный id шага — страницы проверяют шаг по нему, а не по индексу (вставка шагов ничего не ломает). */
  id: string;
  /** Маршрут, на котором живёт шаг. */
  route: string;
  /** Селектор цели (data-tour="..."); null — центрированная карточка без прожектора.
   *  Если цель не смонтировалась за таймаут — режим fallback (тоже по центру).
   *  «A || B» — цепочка запасных целей: берётся первая видимая (например, скрытая кнопка AI → пункт меню). */
  selector: string | null;
  titleKey: string;
  textKey: string;
  /** Подсказка, когда цель отсутствует (пустое состояние) — вместо служебного «вне кадра». */
  hintKey?: string;
  /** 'inside-top' — тултип внутри цели у верхнего края (для целей во весь экран, чтобы не закрывать низ цели). */
  tipAt?: 'inside-top';
}

/** 20 шагов по 6 маршрутам. Цели размечаются data-tour-атрибутами на страницах. */
export const BRIEFING_STEPS: BriefingStep[] = [
  { id: 'welcome', route: '/', selector: null, titleKey: 'br.s0.title', textKey: 'br.s0.text' },
  // «?» в шапке — сразу после приветствия: пользователь знает, как вернуться к обучению, даже если пропустит его
  { id: 'replay', route: '/', selector: '[data-tour="replay-tour-btn"]', titleKey: 'br.s10.title', textKey: 'br.s10.text' },
  { id: 'guide', route: '/', selector: '[data-tour="parts-guide"]', titleKey: 'br.s1.title', textKey: 'br.s1.text' },
  { id: 'demo', route: '/', selector: '[data-tour="demo-btn"]', titleKey: 'br.s2.title', textKey: 'br.s2.text' },
  { id: 'expenseForm', route: '/expenses', selector: '[data-tour="expense-form"]', titleKey: 'br.s3.title', textKey: 'br.s3.text' },
  { id: 'expenseRow', route: '/expenses', selector: '[data-tour="expense-row-target"]', titleKey: 'br.sRow.title', textKey: 'br.sRow.text', hintKey: 'br.hint.noExpenses' },
  { id: 'promote', route: '/expenses', selector: '[data-tour="promote-btn"]', titleKey: 'br.s4.title', textKey: 'br.s4.text', hintKey: 'br.hint.noExpenses' },
  { id: 'openProduct', route: '/expenses', selector: '[data-tour="open-product-btn"]', titleKey: 'br.s5.title', textKey: 'br.s5.text', hintKey: 'br.hint.noExpenses' },
  { id: 'productCard', route: '/products', selector: '[data-tour="product-card-first"]', titleKey: 'br.s6.title', textKey: 'br.s6.text' },
  { id: 'productOnly', route: '/products', selector: '[data-tour="product-only-btn"]', titleKey: 'br.sOnly.title', textKey: 'br.sOnly.text' },
  { id: 'productTabs', route: '/products', selector: '[data-tour="product-tabs"]', titleKey: 'br.sTabs.title', textKey: 'br.sTabs.text' },
  { id: 'productFilter', route: '/products', selector: '[data-tour="product-filter"]', titleKey: 'br.sFilter.title', textKey: 'br.sFilter.text' },
  { id: 'productActions', route: '/products', selector: '[data-tour="product-card-actions"]', titleKey: 'br.sActions.title', textKey: 'br.sActions.text', hintKey: 'br.hint.noCards' },
  { id: 'ai', route: '/products', selector: '[data-tour="ai-fab"] || [data-tour="ai-nav"]', titleKey: 'br.sAi.title', textKey: 'br.sAi.text' },
  // пункт «AI АССИСТЕНТ» в меню (сайдбар на md+, нижняя навигация на мобильных — берётся видимый);
  // клик по нему ведёт тур дальше на /assistant (как ⛁ на шаге openProduct)
  { id: 'navAssistant', route: '/products', selector: '[data-tour="ai-nav"]', titleKey: 'br.sNavAi.title', textKey: 'br.sNavAi.text' },
  // цель во весь экран: тултип сверху внутри (над лентой), чтобы не закрывать композер с 📎/🎤/чипами
  { id: 'assistantPage', route: '/assistant', selector: '[data-tour="assistant-workspace"]', titleKey: 'br.sAiPage.title', textKey: 'br.sAiPage.text', tipAt: 'inside-top' },
  { id: 'themes', route: '/themes', selector: '[data-tour="theme-builder"]', titleKey: 'br.s7.title', textKey: 'br.s7.text' },
  { id: 'motionMenu', route: '/themes', selector: '[data-tour="motion-btn"]', titleKey: 'br.sMotionMenu.title', textKey: 'br.sMotionMenu.text' },
  { id: 'motion', route: '/motion', selector: '[data-tour="motion-advanced"]', titleKey: 'br.s8.title', textKey: 'br.s8.text' },
  { id: 'forecast', route: '/', selector: '[data-tour="month-forecast"]', titleKey: 'br.s9.title', textKey: 'br.s9.text' },
];

/** Индекс шага по id (−1 — нет такого шага). */
export const stepIndexOf = (id: string) => BRIEFING_STEPS.findIndex((s) => s.id === id);

interface BriefingCtx {
  isActive: boolean;
  stepIndex: number;
  /** Активен ли брифинг именно на шаге с этим id. */
  isStep: (id: string) => boolean;
  isCompleted: boolean;
  /** id траты, созданной на шаге 3 — шаги 4/5 подсвечивают именно эту строку. */
  targetExpenseId: number | null;
  setTargetExpense: (id: number | null) => void;
  /** Текст подсказки для шагов с пустым состоянием (страница подставляет свой вариант). */
  rowHint: string | null;
  setRowHint: (h: string | null) => void;
  /** Запустить брифинг с шага (по умолчанию 0). */
  start: (step?: number) => void;
  next: () => void;
  back: () => void;
  /** Пропустить: флаг «пройдено», без тоста. */
  skip: () => void;
}

const Ctx = createContext<BriefingCtx>({
  isActive: false,
  stepIndex: 0,
  isStep: () => false,
  isCompleted: false,
  targetExpenseId: null,
  setTargetExpense: () => {},
  rowHint: null,
  setRowHint: () => {},
  start: () => {},
  next: () => {},
  back: () => {},
  skip: () => {},
});

export function useBriefing() {
  return useContext(Ctx);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Разметка текстов тура (только React-узлы, без HTML): строки «- » → пункты списка,
 * `…` → бейдж кнопки/элемента UI, **…** → акцент; прочие строки — абзацы.
 */
function TourInline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, i) => {
        if (/^`[^`\n]+`$/.test(part)) return <kbd key={i} className="tour-kbd">{part.slice(1, -1)}</kbd>;
        if (/^\*\*[^*\n]+\*\*$/.test(part)) return <strong key={i} className="font-bold text-text">{part.slice(2, -2)}</strong>;
        return part;
      })}
    </>
  );
}

export function TourText({ text, className = '' }: { text: string; className?: string }) {
  // соседние «- »-строки собираем в один список
  const blocks: Array<{ type: 'p'; text: string } | { type: 'ul'; items: string[] }> = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^-\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.type === 'ul') last.items.push(bullet[1]);
      else blocks.push({ type: 'ul', items: [bullet[1]] });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }
  return (
    <div className={`space-y-2 font-mono text-[11px] leading-relaxed ${className}`}>
      {blocks.map((b, i) =>
        b.type === 'p' ? (
          <p key={i}>
            <TourInline text={b.text} />
          </p>
        ) : (
          <ul key={i} className="space-y-1.5">
            {b.items.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span className="text-neon shrink-0 leading-relaxed" aria-hidden>
                  ▸
                </span>
                <span className="min-w-0">
                  <TourInline text={item} />
                </span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/**
 * Движок интерактивного брифинга: автозапуск для новых посетителей, возобновление
 * после перезагрузки (costforge-briefing-step), навигация по маршрутам с ожиданием
 * цели (MutationObserver + 3 c), FX-устойчивый прожектор (rAF-синхронизация
 * getBoundingClientRect — .cyber-panel трансформации не сбивают подсветку).
 */
export function BriefingProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const toast = useToast();
  const [isActive, setIsActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [targetExpenseId, setTargetExpenseId] = useState<number | null>(null);
  const [rowHint, setRowHint] = useState<string | null>(null);
  const stepRef = useRef(0);

  const setTargetExpense = useCallback((id: number | null) => setTargetExpenseId(id), []);
  const setRowHintCb = useCallback((h: string | null) => setRowHint(h), []);

  const setStep = useCallback((n: number) => {
    stepRef.current = n;
    setStepIndex(n);
    try {
      localStorage.setItem(STEP_KEY, String(n));
    } catch {
      /* приватный режим — брифинг просто не переживёт перезагрузку */
    }
  }, []);

  const finish = useCallback(
    (withToast: boolean) => {
      try {
        localStorage.setItem(FLAG, '1');
        localStorage.removeItem(STEP_KEY);
      } catch {
        /* ignore */
      }
      setIsActive(false);
      setIsCompleted(true);
      if (withToast) toast(t('br.done'));
    },
    [toast, t],
  );

  const start = useCallback(
    (step = 0) => {
      setStep(step);
      setIsActive(true);
    },
    [setStep],
  );

  const next = useCallback(() => {
    const n = stepRef.current + 1;
    if (n >= BRIEFING_STEPS.length) finish(true);
    else setStep(n);
  }, [finish, setStep]);

  const back = useCallback(() => {
    if (stepRef.current > 0) setStep(stepRef.current - 1);
  }, [setStep]);

  const skip = useCallback(() => finish(false), [finish]);

  const isStep = useCallback((id: string) => isActive && BRIEFING_STEPS[stepIndex]?.id === id, [isActive, stepIndex]);

  // Автозапуск/возобновление: сохранённый шаг → возобновляем (даже если тур уже
  // проходили); флаг «пройдено» → молчим; у старого пользователя (есть траты)
  // ставим флаг молча; новый → брифинг с шага 0.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = localStorage.getItem(STEP_KEY);
        if (saved !== null) {
          const n = Number(saved);
          if (Number.isInteger(n) && n >= 0 && n < BRIEFING_STEPS.length) {
            if (!cancelled) start(n);
            return;
          }
        }
        if (localStorage.getItem(FLAG) === '1') {
          setIsCompleted(true);
          return;
        }
        const page = await api.get<{ total: number }>('/expenses?page=1&limit=1');
        if (cancelled) return;
        if (page.total > 0) {
          localStorage.setItem(FLAG, '1');
          setIsCompleted(true);
          return;
        }
        start(0);
      } catch {
        // API недоступен — брифинг не мешает; запустится при следующем визите
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ручной запуск с «?» в шапке — всегда с шага 0.
  useEffect(() => {
    const onLaunch = () => start(0);
    window.addEventListener(LAUNCH_EVENT, onLaunch);
    return () => window.removeEventListener(LAUNCH_EVENT, onLaunch);
  }, [start]);

  return (
    <Ctx.Provider
      value={{ isActive, stepIndex, isStep, isCompleted, targetExpenseId, setTargetExpense, rowHint, setRowHint: setRowHintCb, start, next, back, skip }}
    >
      {children}
      {isActive && <BriefingOverlay />}
    </Ctx.Provider>
  );
}

/** Внутренний оверлей: синхронизация маршрута, ожидание цели, прожектор и тултип. */
function BriefingOverlay() {
  const { stepIndex, next, back, skip, rowHint } = useBriefing();
  const router = useRouter();
  const pathname = usePathname();
  const { t, locale, setLocale } = useI18n();
  const step = BRIEFING_STEPS[stepIndex];

  // 'wait' — первичный кадр; 'spot' — цель найдена; 'center' — шаг без цели (карточка по центру);
  // 'pending' — цель ищется, но карточка шага уже показана (без пустой паузы);
  // 'fallback' — цель не появилась за таймаут
  const [mode, setMode] = useState<'wait' | 'spot' | 'center' | 'pending' | 'fallback'>('wait');
  const targetRef = useRef<HTMLElement | null>(null);
  // селектор текущего шага в ref — rAF-цикл переразывает цель, если ре-рендер перенёс data-tour
  const stepSelRef = useRef<string | null>(step.selector);
  stepSelRef.current = step.selector;
  const tipAtRef = useRef(step.tipAt);
  tipAtRef.current = step.tipAt;
  // был ли переход на другой маршрут с прошлого запуска эффекта (выбор таймаута ожидания)
  const lastPathRef = useRef<string | null>(null);

  // Открытый модал/поповер ([data-tour-layer]) — выше тура: затемнение снимаем,
  // тултип сдвигаем рядом с панелью, чтобы не перекрывать поля и кнопки.
  const [layerEl, setLayerEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const sync = () => {
      const el = document.querySelector('[data-tour-layer]') as HTMLElement | null;
      setLayerEl((prev) => (prev === el ? prev : el));
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  // Синхронизация маршрута + ожидание цели (MutationObserver, таймаут по ситуации).
  useEffect(() => {
    if (pathname !== step.route) {
      router.push(step.route);
      return;
    }
    const routeChanged = lastPathRef.current !== pathname;
    lastPathRef.current = pathname;
    let cancelled = false;
    targetRef.current = null;

    const activate = (el: HTMLElement | null, centered = false) => {
      if (cancelled) return;
      targetRef.current = el;
      if (el) {
        setMode('spot');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setMode(centered ? 'center' : 'fallback');
      }
    };

    // шаг без цели — центрированная карточка концепции, прожектор не нужен
    if (!step.selector) {
      activate(null, true);
      return;
    }
    const selector = step.selector;

    // без пустой паузы: карточка нового шага видна сразу, пока цель ищется
    setMode('pending');

    const found = findTarget(selector);
    if (found) {
      activate(found);
      return;
    }
    const mo = new MutationObserver(() => {
      const el = findTarget(selector);
      if (el) {
        mo.disconnect();
        clearTimeout(timer);
        activate(el);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(() => {
      mo.disconnect();
      activate(null);
    }, routeChanged ? TARGET_TIMEOUT : SAME_ROUTE_TIMEOUT);
    return () => {
      cancelled = true;
      mo.disconnect();
      clearTimeout(timer);
    };
  }, [stepIndex, pathname, step.route, step.selector, router]);

  // FX-устойчивая геометрия: rAF-цикл переписывает координаты выреза, рамки и тултипа
  // напрямую в DOM (без ре-рендеров) — трансформации .cyber-panel не смещают подсветку.
  const holeRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const rectRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]); // top/right/bottom/left

  // Тултип рядом с открытым слоем: справа → слева → снизу → сверху → край экрана.
  useEffect(() => {
    if (!layerEl) return;
    let raf = 0;
    let lastKey = '';
    const update = () => {
      raf = requestAnimationFrame(update);
      const tip = tipRef.current;
      if (!tip || !layerEl.isConnected) return;
      const r = layerEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      const G = 12;
      const clampY = (y: number) => Math.min(Math.max(8, y), Math.max(8, vh - th - 8));
      const clampX = (x: number) => Math.min(Math.max(8, x), Math.max(8, vw - tw - 8));
      let tx: number;
      let ty: number;
      if (r.right + G + tw <= vw - 8) {
        tx = r.right + G;
        ty = clampY(r.top);
      } else if (r.left - G - tw >= 8) {
        tx = r.left - G - tw;
        ty = clampY(r.top);
      } else if (r.bottom + G + th <= vh - 8) {
        tx = clampX(r.left + r.width / 2 - tw / 2);
        ty = r.bottom + G;
      } else if (r.top - G - th >= 8) {
        tx = clampX(r.left + r.width / 2 - tw / 2);
        ty = r.top - G - th;
      } else {
        tx = clampX(vw - tw - 8);
        ty = clampY(vh - th - 8);
      }
      const key = `${Math.round(tx)}|${Math.round(ty)}`;
      if (key === lastKey) return;
      lastKey = key;
      tip.style.left = `${tx}px`;
      tip.style.top = `${ty}px`;
    };
    update();
    raf = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
    };
  }, [layerEl]);

  useEffect(() => {
    if (mode !== 'spot' || layerEl) return;
    let raf = 0;
    let lastRectKey = '';
    let lastTipKey = '';

    const place = (el: HTMLDivElement | null, x: number, y: number, w: number, h: number) => {
      if (!el) return;
      const s = el.style;
      s.left = `${x}px`;
      s.top = `${y}px`;
      s.width = `${w}px`;
      s.height = `${h}px`;
    };

    const update = () => {
      raf = requestAnimationFrame(update);
      // цель могла переехать в другой узел (ре-рендер перенёс data-tour) — переразываем
      const sel = stepSelRef.current;
      let el = targetRef.current;
      if (sel && (!el || !el.isConnected || !matchesTarget(el, sel))) {
        const next = findTarget(sel);
        if (next && next !== el) {
          targetRef.current = next;
          const changed = el !== null;
          el = next;
          if (changed) next.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      if (!el || !el.isConnected) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;

      const x = Math.max(4, r.left - SPOT_PAD);
      const y = Math.max(4, r.top - SPOT_PAD);
      const w = Math.min(vw - 4, r.right + SPOT_PAD) - x;
      const h = Math.min(vh - 4, r.bottom + SPOT_PAD) - y;
      const key = `${Math.round(x)}|${Math.round(y)}|${Math.round(w)}|${Math.round(h)}|${vw}x${vh}`;
      if (key === lastRectKey) return;
      lastRectKey = key;

      place(holeRef.current, x, y, w, h); // прозрачный вырез — клики проходят к цели
      place(ringRef.current, x, y, w, h); // неоновая рамка
      const [top, right, bottom, left] = rectRefs.current;
      place(top, 0, 0, vw, y);
      place(right, x + w, y, Math.max(0, vw - x - w), h);
      place(bottom, 0, y + h, vw, Math.max(0, vh - y - h));
      place(left, 0, y, x, h);

      // тултип: под целью, иначе над ней, иначе прижать к краю экрана
      const tip = tipRef.current;
      if (!tip) return;
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      let tx = Math.min(Math.max(8, x + w / 2 - tw / 2), vw - tw - 8);
      let ty = y + h + 10;
      if (tipAtRef.current === 'inside-top' && ty + th > vh - 8) {
        // цель на весь экран: справа внутри цели, НИЖЕ её верхней панели (там переключатели, напр.
        // «Плавающая кнопка» на /assistant) и выше низа цели (композер)
        tx = Math.max(8, x + w - tw - 16);
        ty = Math.min(Math.max(8, y + INSIDE_TOP_OFFSET), Math.max(8, vh - th - 8));
      } else if (ty + th > vh - 8) {
        const above = y - th - 10;
        ty = above >= 8 ? above : Math.min(Math.max(8, y + h + 10), Math.max(8, vh - th - 8));
      }
      const tipKey = `${Math.round(tx)}|${Math.round(ty)}`;
      if (tipKey === lastTipKey) return;
      lastTipKey = tipKey;
      tip.style.left = `${tx}px`;
      tip.style.top = `${ty}px`;
    };

    // мгновенная первая раскладка: даже если rAF в скрытом окне не тикает,
    // прожектор стоит правильно сразу, а scroll/resize доводят его дальше
    update();
    raf = requestAnimationFrame(update);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [mode, layerEl]);

  if (mode === 'wait') return null;
  const isLast = stepIndex === BRIEFING_STEPS.length - 1;

  const tooltip = (
    <div
      ref={tipRef}
      className="cyber-panel cyber-panel-glow p-3.5 w-80 max-w-[calc(100vw-2rem)] bg-panel"
      style={
        mode !== 'spot' && !layerEl
          ? { position: 'fixed', zIndex: 140, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
          : { position: 'fixed', zIndex: 140, left: -9999, top: -9999 }
      }
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-display text-[10px] tracking-[0.25em] text-neon neon-text whitespace-nowrap">
          {t('br.counter', { n: pad2(stepIndex + 1), total: pad2(BRIEFING_STEPS.length) })}
        </span>
        {/* переключатель языка интерфейса — тот же контекст, что и в шапке; шаг не сбрасывает */}
        <div className="flex items-center gap-1.5 ml-auto">
          <div className="flex border border-line" title={t('br.lang')}>
            {(['ru', 'en'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                aria-pressed={locale === l}
                className={`font-display text-[10px] tracking-[0.2em] px-2 py-1.5 uppercase transition-colors ${
                  locale === l ? 'text-neon bg-[color-mix(in_srgb,var(--neon)_12%,transparent)]' : 'text-muted hover:text-text'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            onClick={skip}
            className="cyber-btn !py-0.5 !px-2 font-display text-[10px] tracking-[0.2em] text-muted hover:text-danger hover:!border-danger transition-colors whitespace-nowrap"
          >
            {t('br.skip')}
          </button>
        </div>
      </div>
      <div className="cyber-title text-[11px] mb-2">{t(step.titleKey)}</div>
      <TourText text={t(step.textKey)} className="text-muted" />
      {mode === 'fallback' && (
        <TourText
          text={step.hintKey ? rowHint ?? t(step.hintKey) : t('br.targetMissed')}
          className="text-text border border-line p-2 mt-2"
        />
      )}
      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-line">
        {stepIndex > 0 && (
          <button onClick={back} className="cyber-btn !py-1 !px-2" title="←">
            ←
          </button>
        )}
        <button
          onClick={next}
          className="cyber-btn-solid !py-1 !px-3 ml-auto !border-acid !text-acid bg-[color-mix(in_srgb,var(--acid)_12%,transparent)] font-display text-[10px] tracking-[0.2em]"
        >
          {isLast ? t('br.finish') : t('br.next')}
        </button>
      </div>
    </div>
  );

  // открыт модал/поповер: без затемнения — слой яркий и кликабельный, тултип рядом
  if (layerEl) return tooltip;

  if (mode !== 'spot') {
    // цель не найдена (или шаг без цели): затемняем всё, тултип по центру — маршрут продолжается кнопкой
    return (
      <>
        <div className="fixed inset-0 z-[130] bg-[rgba(2,5,10,0.82)]" />
        {tooltip}
      </>
    );
  }

  // Прожектор: 4 затемняющих блока оставляют живой вырез вокруг цели (клики проходят),
  // неоновая рамка и тултип позиционируются rAF-циклом.
  return (
    <>
      <div className="fixed inset-0 z-[130] pointer-events-none">
        <div ref={(el) => { rectRefs.current[0] = el; }} className="absolute pointer-events-auto bg-[rgba(2,5,10,0.82)]" style={{ left: 0, top: 0 }} />
        <div ref={(el) => { rectRefs.current[1] = el; }} className="absolute pointer-events-auto bg-[rgba(2,5,10,0.82)]" style={{ left: 0, top: 0 }} />
        <div ref={(el) => { rectRefs.current[2] = el; }} className="absolute pointer-events-auto bg-[rgba(2,5,10,0.82)]" style={{ left: 0, top: 0 }} />
        <div ref={(el) => { rectRefs.current[3] = el; }} className="absolute pointer-events-auto bg-[rgba(2,5,10,0.82)]" style={{ left: 0, top: 0 }} />
        <div ref={holeRef} className="absolute pointer-events-none" style={{ left: 0, top: 0, width: 0, height: 0 }} />
        <div
          ref={ringRef}
          className="absolute pointer-events-none border border-neon"
          style={{ left: 0, top: 0, width: 0, height: 0, boxShadow: '0 0 18px -2px var(--neon), inset 0 0 14px -8px var(--neon)' }}
        />
      </div>
      {tooltip}
    </>
  );
}

