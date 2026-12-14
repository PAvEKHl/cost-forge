'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, ActiveProduct, Category, Expense, Paginated, Product } from '@/lib/api';
import { amount, fmtDateTime, money, priceEdited, priceToInput, toDisplay } from '@/lib/format';
import { useBriefing } from '@/components/Onboarding';
import { useCurrency } from '@/lib/currency';
import { Panel } from '@/components/ui/Panel';
import { PartsGuide } from '@/components/ui/PartsGuide';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';
import { useDataChanged } from '@/lib/dataSync';
import { CategoryCombobox } from '@/components/ui/CategoryCombobox';

const PERIODS = [7, 30, 90, 0] as const;
const SORTS = ['date', 'total', 'qty'] as const;

export default function ExpensesPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const briefing = useBriefing();
  const { code: currencyCode } = useCurrency();
  const confirm = useConfirm();

  const [data, setData] = useState<Paginated<Expense> | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // фильтры
  const [period, setPeriod] = useState<number>(30);
  const [catFilter, setCatFilter] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [sort, setSort] = useState<(typeof SORTS)[number]>('date');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [limit, setLimit] = useState(25);
  const [page, setPage] = useState(1);

  // форма добавления
  const [form, setForm] = useState({
    productId: '',
    qty: '1',
    unitPrice: '',
    categoryId: '',
    note: '',
    expiresAt: '',
  });
  // РЕЖИМ ФОРМЫ: без продукта (по умолчанию) или с привязкой к продукту
  const [mode, setMode] = useState<'plain' | 'product'>('plain');
  // название покупки (обязательно в режиме «Без продукта» — видно в журнале)
  const [itemName, setItemName] = useState('');
  // новое название продукта в режиме «Записать в продукты» (создаётся вместе с тратой)
  const [newProduct, setNewProduct] = useState('');
  // ручная категория: если заполнена — создаём/используем её вместо выпадающего списка
  const [newCategory, setNewCategory] = useState('');
  // валидация названия: блокируем сабмит без имени/продукта
  const [nameError, setNameError] = useState(false);
  // «Активно до» обязательно в режиме «Записать в продукты»
  const [expiryError, setExpiryError] = useState(false);
  const expiryRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const newProductRef = useRef<HTMLInputElement | null>(null);
  // медианные интервалы покупок (GET /products/active) — источник пресета «Годен до»
  const [intervals, setIntervals] = useState<Record<number, number | null>>({});

  // правка существующей траты (PATCH /expenses/:id): кол-во, цена, дата, «активно до», окно, заметка
  const [editId, setEditId] = useState<number | null>(null);
  // у траты продукта «активно до» нельзя стереть (обязательное поле)
  const [editHasProduct, setEditHasProduct] = useState(false);
  // исходные кол-во и цена (₽): неизменённые значения не отправляем
  const [editOrigin, setEditOrigin] = useState<Pick<Expense, 'qty' | 'unitPrice' | 'rates'>>({ qty: 1, unitPrice: 0 });
  const [editForm, setEditForm] = useState({
    qty: '1',
    unitPrice: '',
    note: '',
    date: '',
    expiresAt: '',
  });

  // вынести трату в продукты (POST /expenses/:id/product): продукт рождается из траты
  const [promote, setPromote] = useState<Expense | null>(null);
  const [promoteForm, setPromoteForm] = useState({ name: '', categoryId: '', expiresAt: '' });
  const [promoteExpiryError, setPromoteExpiryError] = useState(false);

  const beginPromote = (e: Expense) => {
    setPromote(e);
    // имя по умолчанию: название покупки («Хлеб»), иначе заметка — раньше подставлялась только заметка
    setPromoteForm({ name: e.name ?? e.note ?? '', categoryId: e.categoryId ? String(e.categoryId) : '', expiresAt: '' });
    setPromoteExpiryError(false);
  };

  const cancelPromote = () => {
    setPromote(null);
    setPromoteForm({ name: '', categoryId: '', expiresAt: '' });
    setPromoteExpiryError(false);
  };

  const submitPromote = async () => {
    if (!promote || !promoteForm.name.trim()) return;
    // «Активно до» обязательно — продукт без срока не создаём
    if (!promoteForm.expiresAt) {
      setPromoteExpiryError(true);
      toast(t('ex.errorNoExpiry'), 'err');
      return;
    }
    try {
      await api.post(`/expenses/${promote.id}/product`, {
        name: promoteForm.name.trim(),
        categoryId: promoteForm.categoryId ? Number(promoteForm.categoryId) : undefined,
        expiresAt: isoNoon(promoteForm.expiresAt),
      });
      toast(t('ex.promoted'));
      cancelPromote();
      await load();
      // брифинг, шаг «promote»: трата вынесена в продукт → шаг «openProduct» («Быстрый переход к продукту»)
      // targetExpense сохраняем: шаг 6 подсвечивает значок ⛁ именно этой строки
      if (briefing.isStep('promote')) briefing.next();
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  };

  // брифинг ушёл с шага «promote» (ДАЛЕЕ // или ←) при открытом диалоге — закрываем его,
  // чтобы он не висел над следующим шагом. Срабатывает только на смену шага.
  const promoteOpenRef = useRef(false);
  promoteOpenRef.current = !!promote;
  const prevStepRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = briefing.stepIndex;
    if (prev === null || prev === briefing.stepIndex || !briefing.isActive) return;
    if (promoteOpenRef.current && !briefing.isStep('promote')) cancelPromote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [briefing.stepIndex]);

  // ---------- пресеты «Годен до / Скрыть через» под выбранный продукт ----------

  /** Локальная дата в формате YYYY-MM-DD для <input type="date"> (без сдвига таймзоной). */
  const toDateInput = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** Сегодня + n дней (локальная дата). */
  const addDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
  };

  /** Дата «полдень» → ISO: полдень не смещает календарный день ни в одной таймзоне. */
  const isoNoon = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T12:00:00`).toISOString();

  /**
   * Подсказка «Годен до» в днях: подписка → periodDays (по умолчанию 30), остальные датированные
   * типы → округлённый медианный интервал покупок (не меньше 3); нет данных — null.
   */
  const suggestedDays = (p: Product): number | null => {
    if ((p.kind ?? 'food') === 'subscription') return p.periodDays ?? 30;
    const avg = intervals[p.id];
    return avg != null && Number.isFinite(avg) ? Math.max(Math.round(avg), 3) : null;
  };

  /** Пресет полей формы под продукт: «Годен до». */
  const presetForProduct = (p: Product | undefined) => {
    const days = p ? suggestedDays(p) : null;
    return {
      expiresAt: days != null ? toDateInput(addDays(days)) : '',
    };
  };

  // преселект из URL: /expenses?productId=N — «купить снова» с карточки продукта
  const [presetProductId, setPresetProductId] = useState<number | null>(null);

  useEffect(() => {
    const v = Number(new URLSearchParams(window.location.search).get('productId'));
    if (Number.isFinite(v) && v > 0) setPresetProductId(v);
    // /expenses?mode=product — вход с кнопки «ИЗ ТРАТ» на странице продуктов:
    // форма сразу открывается в режиме «Записать в продукты»
    if (new URLSearchParams(window.location.search).get('mode') === 'product') setMode('product');
  }, []);

  // когда список продуктов загрузился — подставляем преселект (цена, категория и пресеты окна по продукту)
  useEffect(() => {
    if (!presetProductId || products.length === 0) return;
    const p = products.find((x) => x.id === presetProductId);
    if (!p) return;
    const preset = presetForProduct(p);
    setMode('product');
    setForm((f) => ({
      ...f,
      productId: String(p.id),
      unitPrice: priceToInput(p.price, p.rates),
      categoryId: p.categoryId && !f.categoryId ? String(p.categoryId) : f.categoryId,
      expiresAt: preset.expiresAt,
    }));
    setPresetProductId(null);
  }, [presetProductId, products]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({
      sort,
      order,
      limit: String(limit),
      page: String(page),
    });
    if (period) qs.set('days', String(period));
    if (catFilter) qs.set('categoryId', catFilter);
    if (search.trim()) qs.set('search', search.trim());
    try {
      const [e, p, c, a] = await Promise.all([
        api.get<Paginated<Expense>>(`/expenses?${qs.toString()}`),
        api.get<Paginated<Product>>('/products?limit=1000'),
        api.get<Category[]>('/categories'),
        // медианные интервалы для пресета «Годен до» (обновляются вместе со всем остальным)
        api.get<ActiveProduct[]>('/products/active'),
      ]);
      setData(e);
      setProducts(p.items);
      setCategories(c);
      const map: Record<number, number | null> = {};
      for (const item of a) map[item.id] = item.avgIntervalDays;
      setIntervals(map);
      if (e.items.length === 0 && e.page > 1) setPage(1);
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  }, [period, catFilter, search, sort, order, limit, page, toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  // AI-ассистент добавил/удалил траты — обновляем журнал
  useDataChanged(() => {
    load();
  });

  // брифинг: подсказка для шагов 4/5 зависит от состояния журнала
  // (нет трат → «загрузите демо…», все строки уже в продуктах → «добавьте трату без продукта»)
  useEffect(() => {
    if (!briefing.isStep('expenseRow') && !briefing.isStep('promote')) return;
    const empty = !data || data.items.length === 0;
    briefing.setRowHint(t(empty ? 'br.hint.noExpenses' : 'br.hint.allPromoted'));
  }, [data, t, briefing]);

  // поиск — с дебаунсом, чтобы не дёргать 4 запроса на каждый символ
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  const total = useMemo(() => data?.items.reduce((s, e) => s + toDisplay(e.total, e.rates), 0) ?? 0, [data]);

  // Брифинг: строка-цель (созданная на шаге 3 → первая непромоутнутая → первая в таблице)
  // и первая строка с продуктом (значок ⛁ → карточка).
  const firstUnpromoted = data ? data.items.findIndex((e) => !e.product) : -1;
  const trackedId = briefing.isActive
    ? briefing.targetExpenseId ??
      (data && firstUnpromoted >= 0 ? data.items[firstUnpromoted].id : data?.items[0]?.id ?? null)
    : null;
  const firstPromoted = data ? data.items.findIndex((e) => !!e.product) : -1;
  // шаг 6: значок ⛁ у той же строки, что продвигали; без контекста — первая строка с продуктом
  const openProductId =
    trackedId !== null && data && data.items.some((e) => e.id === trackedId && !!e.product)
      ? trackedId
      : data && firstPromoted >= 0
        ? data.items[firstPromoted].id
        : null;

  const submit = async () => {
    // валидация названия: БЕЗ ПРОДУКТА — имя обязательно; ЗАПИСАТЬ В ПРОДУКТЫ — продукт ИЛИ имя
    const hasProduct = mode === 'product' && !!form.productId;
    const hasNewName = mode === 'product' && !!newProduct.trim();
    const hasItemName = mode === 'plain' && !!itemName.trim();
    if (!hasProduct && !hasNewName && !hasItemName) {
      setNameError(true);
      toast(t('ex.errorNoName'), 'err');
      const target = mode === 'product' ? newProductRef.current : nameInputRef.current;
      target?.focus();
      return;
    }
    // количество — целое 1…9999; цена — > 0 (для существующего продукта цену подставит его шаблон)
    const qtyNum = Number(form.qty);
    if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 9999) {
      toast(t('ex.errorQty'), 'err');
      return;
    }
    const needsPrice = !(hasProduct && !hasNewName) || form.unitPrice.trim() !== '';
    const priceNum = Number(form.unitPrice);
    if (needsPrice && (!form.unitPrice.trim() || !Number.isFinite(priceNum) || priceNum <= 0)) {
      toast(t('ex.errorPrice'), 'err');
      return;
    }
    // «Активно до» обязательно для всего, что пишется в продукты
    if (mode === 'product' && !form.expiresAt) {
      setExpiryError(true);
      toast(t('ex.errorNoExpiry'), 'err');
      expiryRef.current?.focus();
      return;
    }
    setNameError(false);
    setExpiryError(false);
    let createdId: number | null = null;
    try {
      const product = mode === 'product' ? products.find((p) => p.id === Number(form.productId)) : undefined;
      // ручная категория: приоритет у введённого имени; если такая уже есть — используем её,
      // иначе создаём новую (цвет — из неоновой палитры по хешу имени)
      // категория из выпадашки действует в обоих режимах (раньше в «БЕЗ ПРОДУКТА» выбор молча терялся)
      let categoryId: number | undefined = form.categoryId ? Number(form.categoryId) : undefined;
      const customName = newCategory.trim();
      if (customName) {
        const existing = categories.find((c) => c.name.toLowerCase() === customName.toLowerCase());
        if (existing) {
          categoryId = existing.id;
        } else {
          const palette = ['#00f0ff', '#b6ff00', '#ff2ec4', '#8b5cf6', '#f59e0b', '#38bdf8'];
          let h = 0;
          for (let i = 0; i < customName.length; i++) h = (h * 31 + customName.charCodeAt(i)) >>> 0;
          const cat = await api.post<Category>('/categories', { name: customName, color: palette[h % palette.length] });
          categoryId = cat.id;
          toast(t('ex.categoryCreated', { name: customName }));
        }
      }

      const created = await api.post<Expense>('/expenses', {
        productId: mode === 'product' && form.productId && !newProduct.trim() ? Number(form.productId) : undefined,
        categoryId,
        qty: qtyNum,
        unitPrice: form.unitPrice.trim() ? priceNum : undefined,
        // цена введена в активной валюте — пересчёт в ₽ и закрепление курса делает сервер
        currency: currencyCode,
        name: (mode === 'product' ? newProduct.trim() : itemName.trim()) || undefined,
        note: form.note || undefined,
        expiresAt: mode === 'product' && form.expiresAt ? isoNoon(form.expiresAt) : undefined,
      });
      createdId = created.id;
      // режим «Записать в продукты» + новое название: создаём продукт из траты
      // (та же трата становится его первой покупкой, название — точное)
      if (mode === 'product' && newProduct.trim()) {
        await api.post(`/expenses/${created.id}/product`, {
          name: newProduct.trim(),
          categoryId,
          expiresAt: isoNoon(form.expiresAt),
        });
      }
      createdId = null; // всё прошло — откатывать нечего
      setForm({ productId: '', qty: '1', unitPrice: '', categoryId: '', note: '', expiresAt: '' });
      setNewCategory('');
      setNewProduct('');
      setItemName('');
      setMode('plain');
      toast(t('ex.added'));
      await load();
      // брифинг, шаг «expenseForm»: трата создана — запоминаем её id и переходим к шагу 4 (строка в журнале)
      if (briefing.isStep('expenseForm')) {
        briefing.setTargetExpense(created.id);
        briefing.next();
      }
    } catch (e) {
      // трата создана, а продукт — нет: убираем «осиротевшую» трату, чтобы журнал не хранил полуготовую запись
      if (createdId !== null) await api.del(`/expenses/${createdId}`).catch(() => undefined);
      toast((e as Error).message, 'err');
    }
  };

  const remove = async (e: Expense) => {
    const ok = await confirm(t('ex.confirm', { total: money(e.total, e.rates) }));
    if (!ok) return;
    try {
      await api.del(`/expenses/${e.id}`);
      toast(t('ex.deleted'));
      await load();
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  };

  // ---------- правка траты ----------

  const beginEdit = (e: Expense) => {
    setEditId(e.id);
    setEditHasProduct(!!e.product);
    setEditOrigin({ qty: e.qty, unitPrice: e.unitPrice, rates: e.rates });
    // правка траты с продуктом — форма сразу в режиме «Записать в продукты»
    setMode(e.product ? 'product' : 'plain');
    setEditForm({
      qty: String(e.qty),
      unitPrice: priceToInput(e.unitPrice, e.rates),
      note: e.note ?? '',
      date: toDateInput(new Date(e.date)),
      expiresAt: e.expiresAt ? toDateInput(new Date(e.expiresAt)) : '',
    });
  };

  const cancelEdit = () => {
    setEditId(null);
    setEditForm({ qty: '1', unitPrice: '', note: '', date: '', expiresAt: '' });
  };

  const saveEdit = async () => {
    if (!editId) return;
    const rawQty = Number(editForm.qty);
    const rawUnit = Number(editForm.unitPrice);
    // раньше неверное количество/цена молча отбрасывались и «сохранение» ничего не меняло
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 9999) {
      toast(t('ex.errorQty'), 'err');
      return;
    }
    if (!editForm.unitPrice.trim() || !Number.isFinite(rawUnit) || rawUnit <= 0) {
      toast(t('ex.errorPrice'), 'err');
      return;
    }
    if (editHasProduct && !editForm.expiresAt) {
      toast(t('ex.errorNoExpiry'), 'err');
      return;
    }
    try {
      await api.patch(`/expenses/${editId}`, {
        qty: rawQty !== editOrigin.qty ? rawQty : undefined,
        unitPrice: priceEdited(editForm.unitPrice, editOrigin.unitPrice, editOrigin.rates) ? rawUnit : undefined,
        currency: currencyCode,
        note: editForm.note.trim() ? editForm.note.trim() : null,
        date: editForm.date ? isoNoon(editForm.date) : undefined,
        expiresAt: editForm.expiresAt ? isoNoon(editForm.expiresAt) : null,
      });
      toast(t('toast.saved'));
      cancelEdit();
      await load();
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  };

  const pages = data?.pages ?? 1;

  // подсказка «обычно каждые ~N дн» — показывается, когда пресет для выбранного продукта применился
  const selectedProduct = form.productId ? products.find((p) => String(p.id) === form.productId) : undefined;
  const hintDays = selectedProduct ? suggestedDays(selectedProduct) : null;

  return (
    <div className="space-y-4">
      <PartsGuide page="expenses" />

      <div className="space-y-4">
        {/* форма добавления / правки */}
        <Panel title={editId ? t('ex.editing') : t('ex.new')}>
          <div data-tour="expense-form">
          {editId ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="block min-w-0">
                  <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelQty')}</span>
                  <input
                    className="cyber-input"
                    placeholder={t('ex.qtyPlaceholder')}
                    type="number"
                    min="1"
                    value={editForm.qty}
                    onChange={(e) => setEditForm({ ...editForm, qty: e.target.value })}
                  />
                </label>
                <label className="block min-w-0">
                  <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelPrice', { cur: currencyCode })}</span>
                  <input
                    className="cyber-input"
                    placeholder={t('ex.unitPlaceholder')}
                    type="number"
                    min="0"
                    step="0.01"
                    value={editForm.unitPrice}
                    onChange={(e) => setEditForm({ ...editForm, unitPrice: e.target.value })}
                  />
                </label>
              </div>
              <label className="block">
                <span className="block font-mono text-[10px] text-muted mb-1">{t('common.date')}</span>
                <input
                  type="date"
                  className="cyber-input"
                  value={editForm.date}
                  onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block min-w-0">
                  <span className="block font-mono text-[10px] text-muted mb-1">{t('ex.expiresLabel')}{editHasProduct ? ' *' : ''}</span>
                  <input
                    type="date"
                    required={editHasProduct}
                    className="cyber-input"
                    value={editForm.expiresAt}
                    onChange={(e) => setEditForm({ ...editForm, expiresAt: e.target.value })}
                  />
                </label>
              </div>
              <input
                className="cyber-input"
                placeholder={t('ex.notePlaceholder')}
                value={editForm.note}
                onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={saveEdit}
                  className="cyber-btn-solid bg-[color-mix(in_srgb,var(--neon)_12%,transparent)] text-neon border-neon"
                >
                  {t('common.save')}
                </button>
                <button onClick={cancelEdit} className="cyber-btn !border-line !text-muted">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
            {/* режим: двухкнопочный переключатель */}
            <div className="grid grid-cols-2 gap-1 border border-line p-1">
              <button
                onClick={() => setMode('plain')}
                className={`font-display text-[10px] tracking-[0.15em] px-2 py-1.5 border transition-colors uppercase ${
                  mode === 'plain'
                    ? 'border-neon text-neon bg-[color-mix(in_srgb,var(--neon)_10%,transparent)]'
                    : 'border-transparent text-muted hover:text-text'
                }`}
              >
                {t('ex.modePlain')}
              </button>
              <button
                onClick={() => setMode('product')}
                className={`font-display text-[10px] tracking-[0.15em] px-2 py-1.5 border transition-colors uppercase ${
                  mode === 'product'
                    ? 'border-acid text-acid bg-[color-mix(in_srgb,var(--acid)_10%,transparent)]'
                    : 'border-transparent text-muted hover:text-text'
                }`}
              >
                {t('ex.modeProduct')}
              </button>
            </div>

            {mode === 'plain' && (
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelName')}</span>
                <input
                  ref={nameInputRef}
                  className={`cyber-input ${nameError ? '!border-danger' : ''}`}
                  placeholder={t('ex.namePlaceholder')}
                  value={itemName}
                  onChange={(e) => {
                    setItemName(e.target.value);
                    if (nameError) setNameError(false);
                  }}
                />
                {nameError && <span className="block font-mono text-[10px] text-danger mt-1">{t('ex.errorNoName')}</span>}
              </label>
            )}

            {mode === 'product' && (
              <div className="border-l-2 border-acid bg-[color-mix(in_srgb,var(--acid)_5%,transparent)] p-3 space-y-3">
                <div className="font-mono text-[10px] text-muted tracking-wider">{t('ex.productBlock')}</div>
                <div>
                  <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelProduct')}</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <input
                        ref={newProductRef}
                        className={`cyber-input ${nameError && !newProduct.trim() ? '!border-danger' : ''}`}
                        placeholder={t('ex.newProductPh')}
                        value={newProduct}
                        onChange={(e) => {
                          setNewProduct(e.target.value);
                          if (nameError) setNameError(false);
                        }}
                      />
                      {nameError && !newProduct.trim() && (
                        <span className="block font-mono text-[10px] text-danger mt-1">{t('ex.errorNoName')}</span>
                      )}
                    </div>
                    <select
                      className="cyber-input"
                      value={newProduct ? '' : form.productId}
                      onChange={(e) => {
                        setNewProduct('');
                        const p = products.find((x) => x.id === Number(e.target.value));
                        const preset = presetForProduct(p);
                        setForm({
                          ...form,
                          productId: e.target.value,
                          unitPrice: p ? priceToInput(p.price, p.rates) : form.unitPrice,
                          categoryId: p?.categoryId && !form.categoryId ? String(p.categoryId) : form.categoryId,
                          expiresAt: preset.expiresAt,
                        });
                      }}
                    >
                      <option value="">{t('ex.productPlaceholder')}</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {money(p.price, p.rates)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block min-w-0">
                    <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.expiresLabel')} *</span>
                    <input
                      ref={expiryRef}
                      type="date"
                      required
                      className={`cyber-input ${expiryError ? '!border-danger' : ''}`}
                      value={form.expiresAt}
                      onChange={(e) => {
                        setForm({ ...form, expiresAt: e.target.value });
                        if (expiryError) setExpiryError(false);
                      }}
                    />
                    {expiryError && <span className="block font-mono text-[10px] text-danger mt-1">{t('ex.errorNoExpiry')}</span>}
                  </label>
                </div>
                {hintDays != null && (
                  <div className="font-mono text-[10px] text-muted">{t('ex.hintInterval', { n: hintDays })}</div>
                )}
              </div>
            )}

            <div>
              <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelCategory')}</span>
              <CategoryCombobox
                categories={categories}
                categoryId={form.categoryId}
                newName={newCategory}
                onChange={(n) => {
                  setNewCategory(n.newName);
                  setForm({ ...form, categoryId: n.categoryId });
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelQty')}</span>
                <input
                  className="cyber-input"
                  placeholder={t('ex.qtyPlaceholder')}
                  type="number"
                  min="1"
                  value={form.qty}
                  onChange={(e) => setForm({ ...form, qty: e.target.value })}
                />
              </label>
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelPrice', { cur: currencyCode })}</span>
                <input
                  className="cyber-input"
                  placeholder={t('ex.unitPlaceholder')}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.unitPrice}
                  onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                />
              </label>
            </div>

            <label className="block min-w-0">
              <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelNote')}</span>
              <input
                className="cyber-input"
                placeholder={t('ex.notePlaceholder')}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </label>

            <button
              onClick={submit}
              className="cyber-btn-solid bg-[color-mix(in_srgb,var(--magenta)_12%,transparent)] text-magenta border-magenta w-full"
            >
              {t('ex.submit')}
            </button>
            {form.unitPrice && (
              <div className="font-mono text-xs text-muted text-right tabular-nums whitespace-nowrap">
                ≈ {amount((Number(form.unitPrice) || 0) * (Number(form.qty) || 1))}
              </div>
            )}
            </div>
          )}
          </div>
        </Panel>

      {/* фильтры */}
      <Panel title={t('ex.filter')}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap">
            {PERIODS.map((p) => {
              // число и суффикс рисуем раздельно: «7Д» не сливается в «70»
              const label = t(`ex.period.${p}`);
              const parts = /^(\d+)(\S+)$/.exec(label);
              return (
                <button
                  key={p}
                  onClick={() => {
                    setPeriod(p);
                    setPage(1);
                  }}
                  className={`font-display text-[11px] tracking-[0.2em] px-3 py-1.5 border ${
                    period === p
                      ? 'border-neon text-neon bg-[color-mix(in_srgb,var(--neon)_10%,transparent)]'
                      : 'border-line text-muted hover:text-text'
                  }`}
                >
                  {parts ? (
                    <>
                      <span>{parts[1]}</span>
                      <span
                        className="ml-0.5 text-[9px] tracking-[0.1em]"
                        style={{ color: 'color-mix(in srgb, currentColor 55%, transparent)' }}
                      >
                        {parts[2]}
                      </span>
                    </>
                  ) : (
                    label
                  )}
                </button>
              );
            })}
          </div>
          <input
            className="cyber-input w-full sm:!w-auto sm:min-w-[160px]"
            placeholder={t('common.search')}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="cyber-input w-full sm:!w-auto"
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('common.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="cyber-input w-full sm:!w-auto"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as (typeof SORTS)[number]);
              setPage(1);
            }}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`ex.sort.${s}`)}
              </option>
            ))}
          </select>
          <button className="cyber-btn !py-2.5" onClick={() => setOrder(order === 'asc' ? 'desc' : 'asc')}>
            {order === 'asc' ? '▲' : '▼'}
          </button>
          <select
            className="cyber-input w-full sm:!w-auto"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
          >
            {[25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {t('common.perPage')}: {n}
              </option>
            ))}
          </select>
          <div className="ml-auto font-mono text-sm whitespace-nowrap tabular-nums">
            <span className="text-muted">{t('common.total')}: </span>
            <span className="text-acid neon-text">{amount(total)}</span>
            <span className="text-muted"> / {data?.total ?? 0}</span>
          </div>
        </div>
      </Panel>
        <Panel title={`${t('ex.title')} · ${data?.total ?? 0}`}>
          <div className="overflow-x-auto">
            <table className="cyber-table">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.product')}</th>
                  <th>{t('common.category')}</th>
                  <th>{t('ex.noteCol')}</th>
                  <th className="text-right">{t('common.qty')}</th>
                  <th className="text-right">{t('common.total')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((e, rowIdx) => (
                  <tr key={e.id} data-tour={e.id === trackedId ? 'expense-row-target' : undefined}>
                    <td className="text-muted whitespace-nowrap tabular-nums">{fmtDateTime(e.date)}</td>
                    <td className="max-w-[240px]">
                      {e.product ? (
                        <span className="text-text flex items-center gap-1.5 min-w-0">
                          <span
                            className="font-mono text-[10px] px-1 border border-line text-muted shrink-0"
                            title={t('ex.tracked')}
                          >
                            ⛁
                          </span>
                          <span className="truncate" title={e.product.name}>
                            {e.product.name}
                          </span>
                        </span>
                      ) : e.name ? (
                        <span className="text-text block truncate" title={e.name}>
                          {e.name}
                        </span>
                      ) : (
                        <span className="text-muted">{t('ex.deletedProduct')}</span>
                      )}
                    </td>
                    <td className="max-w-[150px]">
                      {e.category && (
                        <span
                          className="font-mono text-[10px] px-1.5 py-0.5 border inline-block max-w-full truncate whitespace-nowrap align-middle"
                          style={{ color: e.category.color, borderColor: `${e.category.color}55` }}
                          title={e.category.name}
                        >
                          {e.category.name}
                        </span>
                      )}
                    </td>
                    <td className="max-w-[150px]">
                      {e.note ? (
                        <span className="text-text text-xs truncate block" title={e.note}>
                          {e.note}
                        </span>
                      ) : (
                        <span className="text-muted text-xs">—</span>
                      )}
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">{e.qty}</td>
                    <td className="text-right text-acid whitespace-nowrap tabular-nums">{money(e.total, e.rates)}</td>
                    <td className="text-right whitespace-nowrap">
                      {!e.product ? (
                        <button
                          className="cyber-btn !py-1 !px-2 mr-1 !border-acid !text-acid !text-[10px]"
                          data-tour={e.id === trackedId && !e.product ? 'promote-btn' : undefined}
                          onClick={() => beginPromote(e)}
                          title={t('ex.promoteTitle')}
                        >
                          {t('ex.promote')}
                        </button>
                      ) : (
                        <Link
                          href="/products"
                          className="cyber-btn !py-1 !px-2 mr-1 !text-[10px]"
                          data-tour={e.id === openProductId ? 'open-product-btn' : undefined}
                          onClick={(e) => {
                            // брифинг, шаг «openProduct» («Быстрый переход к продукту»): клик по ⛁ →
                            // сразу шаг 8 («Продукты и сроки» на /products). Навигацию ведёт движок
                            // брифинга — иначе гонка Link-навигации и пуша назад на маршрут шага 7.
                            if (briefing.isStep('openProduct')) {
                              e.preventDefault();
                              briefing.next();
                            }
                          }}
                          title={t('ex.openProduct')}
                        >
                          ⛁
                        </Link>
                      )}
                      <button
                        className="cyber-btn !py-1 !px-2 mr-1"
                        onClick={() => beginEdit(e)}
                        title={t('ex.editing')}
                      >
                        ✎
                      </button>
                      <button
                        className="cyber-btn !py-1 !px-2 !border-danger !text-danger"
                        onClick={() => remove(e)}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
                {data?.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center text-muted py-8">
                      // {t('ex.title').toLowerCase()} — 0
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* пагинация */}
          {data && (
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-line font-mono text-xs">
              <button
                className="cyber-btn !py-1 !px-2 disabled:opacity-30"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                ←
              </button>
              <span className="text-muted">
                {t('common.page')} {data.page}/{pages}
              </span>
              <button
                className="cyber-btn !py-1 !px-2 disabled:opacity-30"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                →
              </button>
            </div>
          )}
        </Panel>
      </div>

      {/* диалог «вынести в продукты» */}
      {promote && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div data-tour-layer className="cyber-panel cyber-panel-glow p-5 w-full max-w-sm bg-panel">
            <div className="cyber-title mb-2 !text-acid">// {t('ex.promoteTitle')}</div>
            <p className="font-mono text-xs text-muted mb-3">{t('ex.promoteHint')}</p>
            <div className="font-mono text-xs text-muted mb-3 tabular-nums">
              {fmtDateTime(promote.date)} ·{' '}
              <span className="text-neon">{money(promote.unitPrice, promote.rates)}</span> × {promote.qty} ={' '}
              <span className="text-acid">{money(promote.total, promote.rates)}</span>
            </div>
            <input
              className="cyber-input mb-2"
              placeholder={t('ex.promoteName')}
              value={promoteForm.name}
              autoFocus
              onChange={(e) => setPromoteForm({ ...promoteForm, name: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && submitPromote()}
            />
            <label className="block mb-2">
              <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.expiresLabel')} *</span>
              <input
                type="date"
                required
                className={`cyber-input ${promoteExpiryError ? '!border-danger' : ''}`}
                value={promoteForm.expiresAt}
                onChange={(e) => {
                  setPromoteForm({ ...promoteForm, expiresAt: e.target.value });
                  if (promoteExpiryError) setPromoteExpiryError(false);
                }}
              />
              {promoteExpiryError && (
                <span className="block font-mono text-[10px] text-danger mt-1">{t('ex.errorNoExpiry')}</span>
              )}
            </label>
            <select
              className="cyber-input mb-4"
              value={promoteForm.categoryId}
              onChange={(e) => setPromoteForm({ ...promoteForm, categoryId: e.target.value })}
            >
              <option value="">— {t('common.category')} —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2 justify-end">
              <button className="cyber-btn !border-line !text-muted" onClick={cancelPromote}>
                {t('common.cancel')}
              </button>
              <button
                onClick={submitPromote}
                disabled={!promoteForm.name.trim() || !promoteForm.expiresAt}
                className="cyber-btn-solid bg-[color-mix(in_srgb,var(--acid)_12%,transparent)] text-acid border-acid disabled:opacity-40"
              >
                {t('common.add')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
