'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, ActiveProduct, Category, FrozenRates, Paginated, Product } from '@/lib/api';
import { fmtDate, money, priceEdited, priceToInput, toDisplay } from '@/lib/format';
import { Panel } from '@/components/ui/Panel';
import { PartsGuide } from '@/components/ui/PartsGuide';
import { useI18n } from '@/lib/i18n';
import { CURRENCIES, useCurrency } from '@/lib/currency';
import { KindCombobox } from '@/components/ui/KindCombobox';
import { CategoryCombobox } from '@/components/ui/CategoryCombobox';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';
import { useDataChanged } from '@/lib/dataSync';

/** Ключи сортировки единого фильтра — работают на всех пяти вкладках продуктов. */
const FSORTS = ['name', 'kind', 'expiry', 'lastBuy', 'price', 'operations'] as const;
/** Периоды как на «Тратах»: 0 = ВСЁ. Окно — вокруг сегодняшнего дня (срок; на АРХИВЕ — последняя покупка). */
const PERIODS = [7, 30, 90, 0] as const;
const BUILTIN_KIND_KEYS = ['food', 'subscription', 'asset'] as const;
type FSort = (typeof FSORTS)[number];
// порядок вкладок: ВСЕ → В СИЛЕ → ИСТЕКАЕТ → ПРОСРОЧЕНО → АРХИВ
const VIEWS = ['all', 'active', 'expiring', 'expired', 'archive'] as const;
type View = (typeof VIEWS)[number];
/** Лимит выгрузки каталога для АРХИВА и счётчиков фишек (как в выпадашке трат на /expenses). */
const CATALOG_LIMIT = 1000;
const DAY = 86400000;
const ARCHIVE_VIEW_DAYS = 180; // вкладка АРХИВ показывает записи за последние 6 месяцев

/**
 * Унифицированный доступ сортировки/фильтрации: карточки ACTIVE NOW (activeUntil,
 * operations) и каталог (lastExpense, _count) дают одни и те же сведения под разными именами.
 */
type SortableProduct = {
  rates?: FrozenRates;
  name: string;
  price: number;
  kind?: string;
  category?: { id: number; name: string; color: string } | null;
  activeUntil?: string | null;
  /** «Активно до» самого продукта (каталог) — когда трат ещё нет. */
  expiresAt?: string | null;
  lastExpense?: { date: string; expiresAt: string | null } | null;
  operations?: number;
  _count?: { expenses: number } | null;
};

const tsOf = (iso?: string | null) => (iso ? new Date(iso).getTime() : null);

/** Срок продукта: «активно до» карточки радара, иначе expiresAt последней траты. */
const expiryOf = (p: SortableProduct): number | null =>
  (p.activeUntil != null ? tsOf(p.activeUntil) : null) ??
  tsOf(p.lastExpense?.expiresAt ?? null) ??
  tsOf(p.expiresAt ?? null);

const lastBuyOf = (p: SortableProduct): number | null => tsOf(p.lastExpense?.date ?? null);

const opsOf = (p: SortableProduct): number => p.operations ?? p._count?.expenses ?? 0;

/** Локальная дата «полдень» → ISO: полдень не смещает календарный день ни в одной таймзоне. */
const isoNoon = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T12:00:00`).toISOString();

/** Date → YYYY-MM-DD по локальному календарю (для <input type="date">). */
const toLocalDateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function ProductsPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { code: currencyCode } = useCurrency();
  const currencySymbol = CURRENCIES.find((c) => c.code === currencyCode)?.symbol ?? currencyCode;

  // вид страницы: карточные виды читают /products/active, «ВСЕ» — старый каталог
  const [view, setView] = useState<View>('active');

  // данные карточных видов: ACTIVE NOW + лёгкая выгрузка каталога (архив/счётчики)
  const [activeItems, setActiveItems] = useState<ActiveProduct[] | null>(null);
  const [catalog, setCatalog] = useState<Paginated<Product> | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  // единый фильтр/сортировка (все 5 вкладок): поиск, категория, ключ + направление
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [fSort, setFSort] = useState<FSort>('expiry');
  const [fOrder, setFOrder] = useState<'asc' | 'desc'>('asc');
  const [kindFilter, setKindFilter] = useState(''); // ключ типа (см. kindKey), '' — все типы
  const [fPeriod, setFPeriod] = useState<number>(0); // 0 — ВСЁ
  const [limit, setLimit] = useState(12); // строк на страницу — кратно 3 колонкам карточек
  const [page, setPage] = useState(1);

  // лимит хранения архива (null — без лимита); archLimitDraft — режим ввода «своё…»
  const [archLimit, setArchLimit] = useState<number | null>(null);
  const [archLimitDraft, setArchLimitDraft] = useState<string | null>(null);

  // форма (панель) — только правка существующего продукта; создание происходит из траты
  const [editingId, setEditingId] = useState<number | null>(null);
  // исходная цена (₽) правимого продукта: неизменённую не отправляем
  const [editPrice, setEditPrice] = useState<Pick<Product, 'price' | 'rates'>>({ price: 0 });
  const [form, setForm] = useState({ name: '', price: '', categoryId: '' });

  // инлайн-редактирование в строке
  const [rowEditId, setRowEditId] = useState<number | null>(null);
  const [rowDraft, setRowDraft] = useState({ name: '', price: '', categoryId: '' });

  // правка «активно до» на карточке
  const [dateEditId, setDateEditId] = useState<number | null>(null);
  const [dateDraft, setDateDraft] = useState('');

  // форма «ТОЛЬКО КАК ПРОДУКТ»: прямой продукт без траты-источника
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlyForm, setOnlyForm] = useState({
    name: '',
    price: '',
    categoryId: '',
    kind: 'food',
    expiresAt: '',
    periodDays: '',
  });
  // ручная категория: если заполнена — создаём/используем её вместо выпадающего списка
  const [onlyCatNew, setOnlyCatNew] = useState('');
  // валидация: название и цена обязательны (как в форме трат на «Тратах»)
  const [onlyNameError, setOnlyNameError] = useState(false);
  const [onlyPriceError, setOnlyPriceError] = useState(false);
  // «Активно до» обязательно
  const [onlyExpiryError, setOnlyExpiryError] = useState(false);
  const onlyExpiryRef = useRef<HTMLInputElement | null>(null);
  const onlyNameRef = useRef<HTMLInputElement | null>(null);
  const onlyPriceRef = useRef<HTMLInputElement | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      setCategories(await api.get<Category[]>('/categories'));
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [toast, locale]);

  /** ACTIVE NOW + каталог одним заходом (после любых мутаций тоже). Последовательно:
   *  чтение ACTIVE NOW может подрезать архив по лимиту — каталог читаем уже после него. */
  const loadActive = useCallback(async () => {
    try {
      const a = await api.get<ActiveProduct[]>('/products/active');
      const c = await api.get<Paginated<Product>>(`/products?limit=${CATALOG_LIMIT}`);
      setActiveItems(a);
      setCatalog(c);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [toast, locale]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);
  useEffect(() => {
    loadActive();
  }, [loadActive]);

  // AI-ассистент добавил/удалил траты — карточки ACTIVE NOW и каталог пересчитываются
  useDataChanged(() => {
    loadActive();
  });

  // поиск в виде «ВСЕ» — с дебаунсом, как в CRM
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  // ---------- производные данные: единый фильтр для всех вкладок ----------

  /** Ключ типа для сравнения: шаблон (по ключу или названию RU/EN), иначе свой тип в нижнем регистре. */
  const kindKey = useCallback(
    (raw?: string | null) => {
      const low = (raw ?? '').trim().toLowerCase();
      if (!low) return '';
      for (const k of BUILTIN_KIND_KEYS) {
        if (low === k || low === t(`act.kind.${k}`).toLowerCase()) return k;
      }
      return low;
    },
    [t],
  );

  /** Варианты выпадашки «ТИП»: шаблоны + уникальные свои типы продуктов (без учёта регистра). */
  const kindOptions = useMemo(() => {
    const builtin = BUILTIN_KIND_KEYS.map((k) => ({ key: k as string, label: t(`act.kind.${k}`) }));
    const seen = new Set<string>(BUILTIN_KIND_KEYS);
    const customs: { key: string; label: string }[] = [];
    const raws = [...(catalog?.items ?? []).map((p) => p.kind), ...(activeItems ?? []).map((p) => p.kind)];
    for (const raw of raws) {
      const key = kindKey(raw);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      customs.push({ key, label: (raw ?? '').trim() });
    }
    customs.sort((a, b) => a.label.localeCompare(b.label));
    return [...builtin, ...customs];
  }, [catalog, activeItems, kindKey, t]);

  /** Дата для периода: срок (вкладки) или последняя покупка (АРХИВ). */
  const dateForPeriod = useCallback((p: SortableProduct) => (view === 'archive' ? lastBuyOf(p) : expiryOf(p)), [view]);

  /** Поиск (название + тип), категория, тип и период — одинаковые правила на всех вкладках. */
  const matchesFilters = useCallback(
    (p: SortableProduct) => {
      if (catFilter && String(p.category?.id ?? '') !== catFilter) return false;
      if (kindFilter && kindKey(p.kind) !== kindFilter) return false;
      if (fPeriod) {
        const d = dateForPeriod(p);
        if (d == null || Math.abs(d - Date.now()) > fPeriod * DAY) return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return `${p.name} ${p.kind ?? ''}`.toLowerCase().includes(q);
    },
    [catFilter, kindFilter, fPeriod, search, kindKey, dateForPeriod],
  );

  /** Сортировка: без срока/покупки (null) — всегда в конец, направление — по переключателю. */
  const sortProducts = useCallback(
    <T extends SortableProduct>(items: T[]): T[] => {
      const dir = fOrder === 'asc' ? 1 : -1;
      const get = (p: T): number | string | null => {
        switch (fSort) {
          case 'name':
            return p.name.toLowerCase();
          case 'expiry':
            return expiryOf(p);
          case 'lastBuy':
            return lastBuyOf(p);
          case 'kind':
            return p.kind ? kindKey(p.kind) : null;
          case 'price':
            return toDisplay(p.price, p.rates);
          case 'operations':
            return opsOf(p);
        }
      };
      return [...items].sort((a, b) => {
        const va = get(a);
        const vb = get(b);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        if (typeof va === 'string' && typeof vb === 'string') {
          return va.localeCompare(vb, undefined, { numeric: true }) * dir;
        }
        if (va < vb) return -dir;
        if (va > vb) return dir;
        return 0;
      });
    },
    [fOrder, fSort, kindKey],
  );

  const cardItems = useMemo<ActiveProduct[]>(() => {
    const items = activeItems ?? [];
    let list: ActiveProduct[];
    if (view === 'active') list = items.filter((x) => x.status === 'active' || x.status === 'unknown');
    else if (view === 'expiring') list = items.filter((x) => x.status === 'expiring');
    else if (view === 'expired') list = items.filter((x) => x.status === 'expired');
    else return [];
    return sortProducts(list.filter(matchesFilters));
  }, [view, activeItems, matchesFilters, sortProducts]);

  /** АРХИВ (без фильтров): продукты из каталога, которых нет в выдаче ACTIVE NOW. */
  const archiveItems = useMemo<Product[]>(() => {
    if (!catalog) return [];
    const ids = new Set((activeItems ?? []).map((x) => x.id));
    // последние ARCHIVE_VIEW_DAYS дней: по archivedAt (нет метки — по дате последней покупки / создания)
    const since = Date.now() - ARCHIVE_VIEW_DAYS * DAY;
    return catalog.items.filter((p) => {
      if (ids.has(p.id)) return false;
      const stamp = p.archivedAt ?? p.lastExpense?.date ?? p.createdAt;
      return new Date(stamp).getTime() >= since;
    });
  }, [catalog, activeItems]);

  /** Свои типы посетителя — из его продуктов (шаблоны и дубли отфильтрует выпадашка). */
  const customKinds = useMemo(
    () => [...(catalog?.items ?? []).map((p) => p.kind ?? ''), ...(activeItems ?? []).map((p) => p.kind)],
    [catalog, activeItems],
  );

  /** Сколько записей во вкладке вовсе (без фильтров) — знаменатель «Показано: X / Y». */
  const tabTotal = useMemo(() => {
    const items = activeItems ?? [];
    if (view === 'active') return items.filter((x) => x.status === 'active' || x.status === 'unknown').length;
    if (view === 'expiring') return items.filter((x) => x.status === 'expiring').length;
    if (view === 'expired') return items.filter((x) => x.status === 'expired').length;
    if (view === 'archive') return archiveItems.length;
    return catalog?.total ?? 0;
  }, [view, activeItems, archiveItems, catalog]);

  /** АРХИВ: продукты из каталога, которых нет в выдаче ACTIVE NOW, с единым фильтром/сортировкой. */
  const archiveFiltered = useMemo<Product[]>(
    () => sortProducts(archiveItems.filter(matchesFilters)),
    [archiveItems, matchesFilters, sortProducts],
  );

  /** «ВСЕ»: тот же каталог с единым фильтром/сортировкой; пагинация клиентская. */
  const allFiltered = useMemo<Product[]>(
    () => sortProducts((catalog?.items ?? []).filter(matchesFilters)),
    [catalog, matchesFilters, sortProducts],
  );
  /** Клиентская пагинация — одна на все вкладки: считаем записи текущего вида после фильтров. */
  const viewFilteredCount =
    view === 'archive' ? archiveFiltered.length : view === 'all' ? allFiltered.length : cardItems.length;
  const pages = Math.max(Math.ceil(viewFilteredCount / limit), 1);
  const pageStart = (page - 1) * limit;
  const pagedCards = useMemo<ActiveProduct[]>(
    () => cardItems.slice(pageStart, pageStart + limit),
    [cardItems, pageStart, limit],
  );
  const pagedArchive = useMemo<Product[]>(
    () => archiveFiltered.slice(pageStart, pageStart + limit),
    [archiveFiltered, pageStart, limit],
  );
  const allPageItems = useMemo<Product[]>(
    () => allFiltered.slice(pageStart, pageStart + limit),
    [allFiltered, pageStart, limit],
  );

  /**
   * Архив по причинам попадания: «срок вышел» (прошёл «активно до» + 30 дн) и
   * «скрыто вручную» (кнопка СКРЫТЬ). Группы — по текущей странице.
   */
  const archiveGroups = useMemo(() => {
    const window: Product[] = [];
    const hidden: Product[] = [];
    for (const p of pagedArchive) (p.hiddenManually ? hidden : window).push(p);
    return { window, hidden };
  }, [pagedArchive]);

  // смена вкладки, фильтра, сортировки или размера страницы — всегда с первой страницы
  useEffect(() => {
    setPage(1);
  }, [view, search, catFilter, kindFilter, fPeriod, fSort, fOrder, limit]);

  // защита от «пустой страницы»: удалили/скрыли последнюю запись на странице — шаг назад
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  /** Пагинатор (как на «Тратах»): показываем, только если записей больше одной страницы. */
  const pagerBar =
    viewFilteredCount > limit ? (
      <div className="flex items-center justify-between mt-4 pt-3 border-t border-line font-mono text-xs">
        <button className="cyber-btn !py-1 !px-2 disabled:opacity-30" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          ←
        </button>
        <span className="text-muted">
          {t('common.page')} {page}/{pages}
        </span>
        <button
          className="cyber-btn !py-1 !px-2 disabled:opacity-30"
          disabled={page >= pages}
          onClick={() => setPage(page + 1)}
        >
          →
        </button>
      </div>
    ) : null;

  const counts = useMemo(() => {
    const items = activeItems ?? [];
    return {
      active: items.filter((x) => x.status === 'active' || x.status === 'unknown').length,
      expiring: items.filter((x) => x.status === 'expiring').length,
      expired: items.filter((x) => x.status === 'expired').length,
      archive: Math.max((catalog?.total ?? 0) - items.length, 0),
      all: catalog?.total ?? 0,
    };
  }, [activeItems, catalog]);

  // ---------- действия на карточках ----------

  const openDeadline = (item: ActiveProduct) => {
    setDateEditId(item.id);
    // дата в поле — локальная: срок хранится на полдень, срез ISO-строки по UTC мог сдвинуть день
    const cur = item.lastExpense?.expiresAt ?? item.activeUntil;
    setDateDraft(cur ? toLocalDateInput(new Date(cur)) : '');
  };

  /** СРОК/ПРОДЛИТЬ: правим expiresAt последней траты (или самого продукта, если трат нет). */
  const saveDeadline = async (item: ActiveProduct) => {
    // «Активно до» обязательно: пустую дату не принимаем (раньше её можно было «стереть» → карточка «без срока»)
    if (!dateDraft) {
      toast(t('act.errorNoDeadline'), 'err');
      return;
    }
    const expId = item.lastExpense?.id;
    try {
      // трат ещё нет — срок живёт в самом продукте
      if (!expId) {
        await api.patch(`/products/${item.id}`, { expiresAt: isoNoon(dateDraft) });
        toast(t('act.deadlineSaved'));
        setDateEditId(null);
        await loadActive();
        return;
      }
      await api.patch(`/expenses/${expId}`, { expiresAt: isoNoon(dateDraft) });
      toast(t('act.deadlineSaved'));
      setDateEditId(null);
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  /** СКРЫТЬ: продукт уходит в архив вручную (до следующей покупки). */
  const hideCard = async (item: ActiveProduct) => {
    const ok = await confirm(t('act.confirmHide', { name: item.name }));
    if (!ok) return;
    try {
      await api.post(`/products/${item.id}/archive`, {});
      toast(t('act.hidden'));
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  // ---------- лимит хранения архива (АРХИВ) ----------

  // сохранённый на бэкенде лимит посетителя — читаем один раз при монтировании
  useEffect(() => {
    api
      .get<{ limit: number | null }>('/products/archive-limit')
      .then((r) => setArchLimit(r.limit ?? null))
      .catch(() => {});
  }, []);

  /** Сохранить лимит: бэкенд сразу подрезает излишки, список архивных обновляется. */
  const applyArchLimit = async (next: number | null) => {
    const prev = archLimit;
    setArchLimit(next);
    setArchLimitDraft(null);
    try {
      const res = await api.patch<{ limit: number | null; archived: number; removed: number }>(
        '/products/archive-limit',
        { limit: next },
      );
      if (res.removed > 0) toast(t('pr.archTrimmed', { n: res.removed }));
      else toast(t('pr.archSaved'));
      setArchLimit(res.limit ?? null);
      await loadActive();
    } catch (e) {
      setArchLimit(prev);
      toast((e as Error).message, 'err');
    }
  };

  /** Понижение лимита ниже текущего архива — только после подтверждения (модалка confirm). */
  const confirmArchTrim = async (n: number) => {
    const ok = await confirm(t('pr.archTrimConfirm', { n: archiveItems.length, m: n, d: archiveItems.length - n }));
    return ok;
  };

  /** Смена значения селектором лимита: пресеты, «своё…» (ввод) и «без лимита». */
  const changeArchLimit = async (value: string) => {
    if (value === 'unlimited') return applyArchLimit(null);
    if (value === 'custom') {
      setArchLimitDraft(archLimit != null ? String(archLimit) : '');
      return;
    }
    const n = Number(value);
    if (n !== archLimit && n < archiveItems.length && !(await confirmArchTrim(n))) return;
    await applyArchLimit(n);
  };

  /** «Своё…»: произвольное целое ≥ 1 (Enter или уход фокуса). */
  const commitArchDraft = async () => {
    if (archLimitDraft === null) return;
    const raw = archLimitDraft.trim();
    if (raw === '') {
      setArchLimitDraft(null);
      return;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      toast(t('pr.archLimitInvalid'), 'err');
      return;
    }
    if (n !== archLimit && n < archiveItems.length && !(await confirmArchTrim(n))) {
      setArchLimitDraft(null);
      return;
    }
    await applyArchLimit(n);
  };

  /** Сброс фильтров: поиск, категория, тип и период — к значениям по умолчанию. */
  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setCatFilter('');
    setKindFilter('');
    setFPeriod(0);
    setPage(1);
  };

  // ---------- форма «ТОЛЬКО КАК ПРОДУКТ» ----------

  /** Открыть/закрыть форму; при открытии догружаем категории — карточные виды их не тянут. */
  const toggleOnly = () => {
    const opening = !onlyOpen;
    setOnlyOpen(opening);
    if (opening && categories.length === 0) {
      api.get<Category[]>('/categories').then(setCategories).catch(() => {});
    }
  };

  const resetOnlyForm = () => {
    setOnlyForm({ name: '', price: '', categoryId: '', kind: 'food', expiresAt: '', periodDays: '' });
    setOnlyCatNew('');
    setOnlyNameError(false);
    setOnlyPriceError(false);
    setOnlyExpiryError(false);
  };

  /** Категория формы: приоритет у ручного ввода; новой категории — неоновый цвет по хешу имени (как на «Тратах»). */
  const resolveOnlyCategory = async (): Promise<number | undefined> => {
    let categoryId: number | undefined = onlyForm.categoryId ? Number(onlyForm.categoryId) : undefined;
    const customName = onlyCatNew.trim();
    if (!customName) return categoryId;
    const existing = categories.find((c) => c.name.toLowerCase() === customName.toLowerCase());
    if (existing) return existing.id;
    const palette = ['#00f0ff', '#b6ff00', '#ff2ec4', '#8b5cf6', '#f59e0b', '#38bdf8'];
    let h = 0;
    for (let i = 0; i < customName.length; i++) h = (h * 31 + customName.charCodeAt(i)) >>> 0;
    const cat = await api.post<Category>('/categories', { name: customName, color: palette[h % palette.length] });
    setCategories((prev) => (prev.some((c) => c.id === cat.id) ? prev : [...prev, cat]));
    toast(t('ex.categoryCreated', { name: customName }));
    return cat.id;
  };

  const submitOnly = async () => {
    const name = onlyForm.name.trim();
    if (!name) {
      setOnlyNameError(true);
      toast(t('pr.errorNoName'), 'err');
      onlyNameRef.current?.focus();
      return;
    }
    const price = Number(onlyForm.price);
    if (!onlyForm.price.trim() || !Number.isFinite(price) || price <= 0) {
      setOnlyPriceError(true);
      toast(t('pr.errorNoPrice'), 'err');
      onlyPriceRef.current?.focus();
      return;
    }
    if (!onlyForm.expiresAt) {
      setOnlyExpiryError(true);
      toast(t('pr.errorNoExpiry'), 'err');
      onlyExpiryRef.current?.focus();
      return;
    }
    if (!onlyForm.kind.trim() || onlyForm.kind.trim().length > 40) {
      toast(t('pr.errorKind'), 'err');
      return;
    }
    if (onlyForm.kind === 'subscription' && onlyForm.periodDays.trim() !== '' && !(Number(onlyForm.periodDays) >= 1)) {
      toast(t('pr.errorPeriod'), 'err');
      return;
    }
    setOnlyNameError(false);
    setOnlyPriceError(false);
    setOnlyExpiryError(false);
    try {
      const categoryId = await resolveOnlyCategory();
      const periodRaw = Number(onlyForm.periodDays);
      await api.post<Product>('/products', {
        name,
        price,
        currency: currencyCode,
        categoryId,
        kind: onlyForm.kind.trim(),
        // период подписки — только для типа «подписка»
        periodDays:
          onlyForm.kind === 'subscription' && onlyForm.periodDays.trim() !== '' && Number.isFinite(periodRaw) && periodRaw >= 1
            ? Math.min(3650, Math.floor(periodRaw))
            : undefined,
        // «Годен до / Активно до» — обязательное поле, хранится в самом продукте (трата не создаётся)
        expiresAt: isoNoon(onlyForm.expiresAt),
      });
      toast(t('pr.added'));
      resetOnlyForm();
      setOnlyOpen(false);
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  // ---------- старые обработчики каталога (работают как раньше) ----------

  const beginEdit = (p: { id: number; name: string; price: number; rates?: FrozenRates; categoryId: number | null }) => {
    // форма (панель) + инлайн-строка одновременно; правка шаблона трату не создаёт
    setEditingId(p.id);
    setEditPrice({ price: p.price, rates: p.rates });
    setForm({ name: p.name, price: priceToInput(p.price, p.rates), categoryId: p.categoryId ? String(p.categoryId) : '' });
    setRowEditId(p.id);
    setRowDraft({ name: p.name, price: priceToInput(p.price, p.rates), categoryId: p.categoryId ? String(p.categoryId) : '' });
  };

  /** Правка с карточки: переключаем на «ВСЕ» и открываем форму там. */
  const editFromCard = (item: { id: number; name: string; price: number; rates?: FrozenRates; category: { id: number } | null }) => {
    setView('all');
    beginEdit({ id: item.id, name: item.name, price: item.price, rates: item.rates, categoryId: item.category?.id ?? null });
  };

  const clearEditStates = () => {
    setEditingId(null);
    setRowEditId(null);
    setForm({ name: '', price: '', categoryId: '' });
  };

  /** Проверка правки шаблона: название и цена > 0 — те же правила, что на бэкенде (иначе уходил 400 на английском). */
  const draftError = (name: string, price: string): string | null => {
    if (!name.trim()) return t('pr.errorNoName');
    const n = Number(price);
    if (!price.trim() || !Number.isFinite(n) || n <= 0) return t('pr.errorNoPrice');
    return null;
  };

  const saveForm = async () => {
    if (!editingId) return;
    const bad = draftError(form.name, form.price);
    if (bad) {
      toast(bad, 'err');
      return;
    }
    try {
      await api.patch(`/products/${editingId}`, {
        name: form.name.trim(),
        price: priceEdited(form.price, editPrice.price, editPrice.rates) ? Number(form.price) : undefined,
        currency: currencyCode,
        // пустая категория = снять категорию (null)
        categoryId: form.categoryId ? Number(form.categoryId) : null,
      });
      toast(t('pr.updated'));
      clearEditStates();
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const saveRow = async () => {
    if (!rowEditId) return;
    const bad = draftError(rowDraft.name, rowDraft.price);
    if (bad) {
      toast(bad, 'err');
      return;
    }
    try {
      await api.patch(`/products/${rowEditId}`, {
        name: rowDraft.name.trim(),
        price: priceEdited(rowDraft.price, editPrice.price, editPrice.rates) ? Number(rowDraft.price) : undefined,
        currency: currencyCode,
        // пустая категория в инлайне = снять категорию
        categoryId: rowDraft.categoryId ? Number(rowDraft.categoryId) : null,
      });
      toast(t('pr.updated'));
      clearEditStates();
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const remove = async (p: Product) => {
    const ok = await confirm(t('pr.confirm', { name: p.name }));
    if (!ok) return;
    try {
      await api.del(`/products/${p.id}`);
      toast(t('pr.deleted'));
      if (editingId === p.id || rowEditId === p.id) clearEditStates();
      await loadActive();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  // ---------- куски разметки ----------

  /** Бейдж типа: пресеты переводятся, свои строки показываются как есть. */
  const kindBadge = (kind: string) => {
    const label = kind === 'food' || kind === 'subscription' || kind === 'asset' ? t(`act.kind.${kind}`) : kind;
    return (
      <span
        className="font-mono text-[10px] px-1.5 py-0.5 border border-line text-muted max-w-[9rem] truncate whitespace-nowrap"
        title={label}
      >
        {label}
      </span>
    );
  };

  const categoryChip = (c: { name: string; color: string } | null) =>
    c ? (
      <span
        className="font-mono text-[10px] px-1.5 py-0.5 border max-w-[9rem] truncate whitespace-nowrap"
        style={{ color: c.color, borderColor: `${c.color}55` }}
        title={c.name}
      >
        {c.name}
      </span>
    ) : null;

  /** Большой статусный бейдж с днями. */
  const statusBadge = (item: ActiveProduct) => {
    const cls = 'font-display text-[11px] tracking-[0.15em] px-2 py-1 border whitespace-nowrap';
    if (item.status === 'active')
      return (
        <span className={cls} style={{ color: 'var(--neon)', borderColor: 'color-mix(in srgb, var(--neon) 45%, transparent)' }}>
          ◉ {t('act.badge.active')}
        </span>
      );
    if (item.status === 'expiring')
      return (
        <span className={cls} style={{ color: 'var(--magenta)', borderColor: 'color-mix(in srgb, var(--magenta) 45%, transparent)' }}>
          ◔ {t('act.expiringIn', { n: item.daysLeft ?? 0 })}
        </span>
      );
    if (item.status === 'expired') {
      // сколько календарных дней назад истёк срок
      let n = 0;
      if (item.activeUntil) {
        const until = new Date(item.activeUntil);
        until.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        n = Math.max(1, Math.round((today.getTime() - until.getTime()) / DAY));
      }
      return (
        <span className={cls} style={{ color: 'var(--danger)', borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)' }}>
          ⚠ {t('act.expiredAgo', { n })}
        </span>
      );
    }
    return <span className={`${cls} border-line text-muted`}>{t('act.badge.unknown')}</span>;
  };

  const activeCard = (item: ActiveProduct, cardIdx: number) => (
    <div key={item.id} data-tour={cardIdx === 0 ? 'product-card-first' : undefined} className="cyber-panel cyber-panel-glow p-4 min-w-0 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display text-sm text-text truncate" title={item.name}>
            {item.name}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            {kindBadge(item.kind)}
            {categoryChip(item.category)}
          </div>
        </div>
        {statusBadge(item)}
      </div>

      <div className="font-mono text-xs space-y-1 text-muted tabular-nums">
        <div>
          {t('act.until')}: <span className="text-text">{item.activeUntil ? fmtDate(item.activeUntil) : '—'}</span>
          {item.periodDays ? <span className="ml-2">↻ {item.periodDays}d</span> : null}
        </div>
        <div>
          {t('act.lastBuy')}:{' '}
          {item.lastExpense ? (
            <>
              <span className="text-text">{fmtDate(item.lastExpense.date)}</span> ·{' '}
              <span className="text-neon">{money(item.lastExpense.unitPrice, item.lastExpense.rates)}</span>
            </>
          ) : (
            <span>—</span>
          )}
        </div>
        <div>
          {t('common.operations')}: <span className="text-text">{item.operations}</span>
        </div>
      </div>

      {dateEditId === item.id && (
        <div className="flex gap-2">
          <input
            type="date"
            className="cyber-input !py-1.5"
            value={dateDraft}
            autoFocus
            onChange={(e) => setDateDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveDeadline(item);
              if (e.key === 'Escape') setDateEditId(null);
            }}
          />
          <button className="cyber-btn !py-1.5 !px-2 !border-acid !text-acid" onClick={() => saveDeadline(item)} title="Enter">
            ✓
          </button>
          <button className="cyber-btn !py-1.5 !px-2 !border-line !text-muted" onClick={() => setDateEditId(null)} title="Esc">
            ✕
          </button>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-1.5 pt-2 border-t border-line" data-tour={cardIdx === 0 ? 'product-card-actions' : undefined}>
        {/* «＋ ТРАТА» — только у продуктов, к которым ещё не привязана ни одна трата */}
        {item.operations === 0 && (
          <Link href={`/expenses?productId=${item.id}`} className="cyber-btn !py-1 !px-2 !border-acid !text-acid">
            ＋ {t('act.buyAgain')}
          </Link>
        )}
        <button
          className="cyber-btn !py-1 !px-2"
          onClick={() => openDeadline(item)}
        >
          ⏱ {t('act.extend')}
        </button>
        <button
          className="cyber-btn !py-1 !px-2 !border-danger !text-danger"
          onClick={() => hideCard(item)}
        >
          ⊘ {t('act.hide')}
        </button>
        <button className="cyber-btn !py-1 !px-2 ml-auto" onClick={() => editFromCard(item)} title={t('common.save')}>
          ✎
        </button>
      </div>
    </div>
  );

  const archiveCard = (p: Product) => {
    const manual = !!p.hiddenManually;
    return (
      <div key={p.id} className="cyber-panel p-4 min-w-0 flex flex-col gap-3 opacity-80">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display text-sm text-text truncate" title={p.name}>
              {p.name}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {kindBadge(p.kind ?? 'asset')}
              {categoryChip(p.category)}
            </div>
          </div>
          <span
            className="font-display text-[11px] tracking-[0.15em] px-2 py-1 border whitespace-nowrap"
            style={{
              color: manual ? 'var(--muted)' : 'var(--danger)',
              borderColor: manual ? 'var(--line)' : 'color-mix(in srgb, var(--danger) 45%, transparent)',
            }}
          >
            {manual ? `⊘ ${t('act.archHidden')}` : `⚠ ${t('act.archWindow')}`}
          </span>
        </div>
        <div className="font-mono text-xs space-y-1 text-muted tabular-nums">
          <div>
            {t('common.price')}: <span className="text-neon">{money(p.price, p.rates)}</span>
          </div>
          <div>
            {t('common.operations')}: <span className="text-text">{p._count?.expenses ?? '—'}</span>
          </div>
          {p.lastExpense && (
            <div>
              {t('act.lastBuy')}:{' '}
              <span className="text-text">{fmtDate(p.lastExpense.date)}</span> ·{' '}
              <span className="text-neon">{money(p.lastExpense.unitPrice, p.lastExpense.rates)}</span>
            </div>
          )}
          {(p.lastExpense?.expiresAt ?? p.expiresAt) && (
            <div>
              {t('act.until')}: <span className="text-text">{fmtDate((p.lastExpense?.expiresAt ?? p.expiresAt) as string)}</span>
            </div>
          )}
        </div>
        <div className="mt-auto flex flex-wrap gap-1.5 pt-2 border-t border-line">
          {(p._count?.expenses ?? 0) === 0 && (
            <Link href={`/expenses?productId=${p.id}`} className="cyber-btn !py-1 !px-2 !border-acid !text-acid">
              ＋ {t('act.buyAgain')}
            </Link>
          )}
          <button className="cyber-btn !py-1 !px-2 ml-auto" onClick={() => editFromCard(p)}>
            ✎
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <PartsGuide page="products" />

      {/* фишки видов + счётчики */}
      <Panel
        title={t('act.title')}
        right={
          view !== 'all' ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                data-tour="product-only-btn"
                onClick={toggleOnly}
                className={`cyber-btn !py-1.5 ${onlyOpen ? '!border-magenta !text-magenta' : ''}`}
              >
                {t('pr.productOnly')}
              </button>
              <Link href="/expenses?mode=product" className="cyber-btn !py-1.5">
                {t('pr.fromExpenses')}
              </Link>
            </div>
          ) : null
        }
      >
        <div data-tour="product-tabs">
        <div className="flex flex-wrap items-center gap-2" data-tour={cardItems !== null && cardItems.length === 0 ? 'product-card-first' : undefined}>
          {VIEWS.map((v) => (
            <button
              key={v}
              onClick={() => {
                setView(v);
                setPage(1);
              }}
              className={`font-display text-[11px] tracking-[0.2em] px-3 py-1.5 border transition-colors ${
                view === v
                  ? 'border-neon text-neon bg-[color-mix(in_srgb,var(--neon)_10%,transparent)]'
                  : 'border-line text-muted hover:text-text'
              }`}
            >
              {t(`act.filter.${v}`)} · {counts[v]}
            </button>
          ))}
        </div>
        </div>
      </Panel>

      {/* форма «ТОЛЬКО КАК ПРОДУКТ»: прямой продукт без траты-источника */}
      {view !== 'all' && onlyOpen && (
        <Panel title={t('pr.onlyFormTitle')}>
          <div className="space-y-3">
            <div className="font-mono text-[10px] text-muted tracking-wider">{t('pr.onlyHint')}</div>

            {/* название — обязательно */}
            <label className="block min-w-0">
              <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('pr.labelName')}</span>
              <input
                ref={onlyNameRef}
                className={`cyber-input ${onlyNameError ? '!border-danger' : ''}`}
                placeholder={t('pr.namePlaceholder')}
                value={onlyForm.name}
                onChange={(e) => {
                  setOnlyForm({ ...onlyForm, name: e.target.value });
                  if (onlyNameError) setOnlyNameError(false);
                }}
              />
              {onlyNameError && <span className="block font-mono text-[10px] text-danger mt-1">{t('pr.errorNoName')}</span>}
            </label>

            {/* категория: ручной ввод + выпадашка существующих — как в форме трат */}
            <div>
              <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.labelCategory')}</span>
              <CategoryCombobox
                categories={categories}
                categoryId={onlyForm.categoryId}
                newName={onlyCatNew}
                onChange={(n) => {
                  setOnlyCatNew(n.newName);
                  setOnlyForm({ ...onlyForm, categoryId: n.categoryId });
                }}
              />
            </div>

            {/* цена + тип */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">
                  {t('pr.labelPrice', { cur: currencyCode })}
                </span>
                <input
                  ref={onlyPriceRef}
                  type="number"
                  min="0"
                  step="0.01"
                  className={`cyber-input ${onlyPriceError ? '!border-danger' : ''}`}
                  placeholder={t('pr.pricePlaceholder', { cur: currencySymbol })}
                  value={onlyForm.price}
                  onChange={(e) => {
                    setOnlyForm({ ...onlyForm, price: e.target.value });
                    if (onlyPriceError) setOnlyPriceError(false);
                  }}
                />
                {onlyPriceError && <span className="block font-mono text-[10px] text-danger mt-1">{t('pr.errorNoPrice')}</span>}
              </label>
              <div className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('pr.labelKind')}</span>
                <KindCombobox
                  value={onlyForm.kind}
                  onChange={(v) => setOnlyForm({ ...onlyForm, kind: v })}
                  customKinds={customKinds}
                />
              </div>
            </div>

            {/* период подписки — только для типа «подписка» */}
            {onlyForm.kind === 'subscription' && (
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('pr.labelPeriod')}</span>
                <input
                  type="number"
                  min="1"
                  className="cyber-input"
                  placeholder={t('pr.periodPh')}
                  value={onlyForm.periodDays}
                  onChange={(e) => setOnlyForm({ ...onlyForm, periodDays: e.target.value })}
                />
              </label>
            )}

            {/* годен до / активно до + окно скрытия */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="block font-mono text-[10px] text-muted mb-1 uppercase">{t('ex.expiresLabel')} *</span>
                <input
                  ref={onlyExpiryRef}
                  type="date"
                  required
                  className={`cyber-input ${onlyExpiryError ? '!border-danger' : ''}`}
                  value={onlyForm.expiresAt}
                  onChange={(e) => {
                    setOnlyForm({ ...onlyForm, expiresAt: e.target.value });
                    if (onlyExpiryError) setOnlyExpiryError(false);
                  }}
                />
                {onlyExpiryError && <span className="block font-mono text-[10px] text-danger mt-1">{t('pr.errorNoExpiry')}</span>}
              </label>
            </div>
            <div className="font-mono text-[10px] text-muted">{t('pr.seedHint')}</div>

            {/* создать / закрыть */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={submitOnly}
                className="cyber-btn-solid bg-[color-mix(in_srgb,var(--magenta)_12%,transparent)] text-magenta border-magenta"
              >
                {t('pr.submitOnly')}
              </button>
              <button onClick={() => setOnlyOpen(false)} className="cyber-btn !border-line !text-muted">
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </Panel>
      )}

      {/* единый фильтр и сортировка — работают на всех пяти вкладках */}
      <Panel title={t('ex.filter')}>
        <div className="flex flex-wrap items-center gap-2" data-tour="product-filter">
          <div className="flex flex-wrap">
            {PERIODS.map((p) => {
              // число и суффикс рисуем раздельно: «7Д» не сливается в «70» (как на «Тратах»)
              const label = t(`ex.period.${p}`);
              const parts = /^(\d+)(\S+)$/.exec(label);
              return (
                <button
                  key={p}
                  onClick={() => {
                    setFPeriod(p);
                    setPage(1);
                  }}
                  className={`font-display text-[11px] tracking-[0.2em] px-3 py-1.5 border ${
                    fPeriod === p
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
            className="cyber-input w-full sm:!w-auto sm:min-w-[180px]"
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
            aria-label={t('pr.labelKind')}
            className="cyber-input w-full sm:!w-auto"
            value={kindFilter}
            onChange={(e) => {
              setKindFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('pr.allKinds')}</option>
            {kindOptions.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
          <select
            className="cyber-input w-full sm:!w-auto"
            value={fSort}
            onChange={(e) => {
              setFSort(e.target.value as FSort);
              setPage(1);
            }}
          >
            {FSORTS.map((s) => (
              <option key={s} value={s}>
                {t(`pr.fsort.${s}`)}
              </option>
            ))}
          </select>
          <button
            className="cyber-btn !py-2.5"
            onClick={() => {
              setFOrder(fOrder === 'asc' ? 'desc' : 'asc');
              setPage(1);
            }}
            title={fOrder === 'asc' ? '▲' : '▼'}
          >
            {fOrder === 'asc' ? '▲' : '▼'}
          </button>
          <select
            className="cyber-input w-full sm:!w-auto"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
          >
            {[12, 24, 48].map((n) => (
              <option key={n} value={n}>
                {t('common.perPage')}: {n}
              </option>
            ))}
          </select>
          {(search || catFilter || kindFilter || fPeriod !== 0) && (
            <button className="cyber-btn !py-2.5 !border-danger !text-danger" onClick={resetFilters}>
              ⟲ {t('pr.freset')}
            </button>
          )}
          <div className="ml-auto font-mono text-xs text-muted whitespace-nowrap tabular-nums">
            {t('pr.shown', {
              n: view === 'archive' ? pagedArchive.length : view === 'all' ? allPageItems.length : pagedCards.length,
              total: tabTotal,
            })}
          </div>
        </div>

        {/* лимит хранения архива — только на вкладке АРХИВ */}
        {view === 'archive' && (
          <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-line">
            <span className="font-display text-[10px] tracking-[0.2em] text-muted uppercase whitespace-nowrap">
              {t('pr.archLimitLabel')}
            </span>
            <select
              className="cyber-input w-full sm:!w-auto"
              value={
                archLimitDraft !== null
                  ? 'custom'
                  : archLimit === null
                    ? 'unlimited'
                    : [10, 25, 50, 100].includes(archLimit)
                      ? String(archLimit)
                      : 'custom'
              }
              onChange={(e) => changeArchLimit(e.target.value)}
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="custom">{t('pr.archCustom')}</option>
              <option value="unlimited">{t('pr.archUnlimited')}</option>
            </select>
            {archLimitDraft !== null && (
              <input
                type="number"
                min="1"
                max="10000"
                className="cyber-input w-full sm:!w-auto sm:!w-24"
                value={archLimitDraft}
                autoFocus
                placeholder="≥ 1"
                onChange={(e) => setArchLimitDraft(e.target.value)}
                onBlur={commitArchDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitArchDraft();
                  if (e.key === 'Escape') setArchLimitDraft(null);
                }}
              />
            )}
            <span className="font-mono text-xs text-muted whitespace-nowrap tabular-nums">
              {t('pr.archCount', { n: archiveItems.length })}
              {archLimit != null ? ` / ${archLimit}` : ''}
            </span>
            <span className="font-mono text-[10px] text-muted/70 w-full">{t('pr.archHint')}</span>
          </div>
        )}
      </Panel>

      {/* карточные виды: В СИЛЕ / ИСТЕКАЕТ / ПРОСРОЧЕНО / АРХИВ */}
      {view !== 'all' && (
        <>
          {view === 'archive' ? (
            archiveItems.length === 0 ? (
              <Panel title={t('act.title')}>
                <div className="font-mono text-muted py-8 text-center">{t('act.emptyArchive')}</div>
              </Panel>
            ) : archiveFiltered.length === 0 ? (
              <Panel title={t('act.title')}>
                <div className="font-mono text-muted py-8 text-center">{t('pr.emptyFiltered')}</div>
              </Panel>
            ) : (
              <div className="space-y-4">
                {archiveGroups.window.length > 0 && (
                  <Panel title={`${t('act.archWindow')} · ${archiveGroups.window.length}`}>
                    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {archiveGroups.window.map(archiveCard)}
                    </div>
                  </Panel>
                )}
                {archiveGroups.hidden.length > 0 && (
                  <Panel title={`${t('act.archHidden')} · ${archiveGroups.hidden.length}`}>
                    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {archiveGroups.hidden.map(archiveCard)}
                    </div>
                  </Panel>
                )}
                {pagerBar}
              </div>
            )
          ) : activeItems === null ? (
            <Panel title={t('act.title')}>
              <div className="font-mono text-muted animate-pulse">{t('common.loading')}</div>
            </Panel>
          ) : cardItems.length === 0 ? (
            <Panel title={t('act.title')}>
              <div className="font-mono text-muted py-8 text-center">
                {tabTotal > 0 ? t('pr.emptyFiltered') : t('act.empty')}
              </div>
            </Panel>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{pagedCards.map(activeCard)}</div>
              {pagerBar}
            </>
          )}
        </>
      )}

      {/* вид «ВСЕ» — прежний каталог целиком (фильтр/сортировка — общая панель выше) */}
      {view === 'all' && (
        <>
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            {/* панель: подсказка «откуда берутся продукты» / правка выбранного продукта */}
            <Panel title={editingId ? t('pr.editing') : t('pr.howTitle')} className="lg:col-span-1">
              {editingId ? (
                <div className="space-y-3">
                  <input
                    className="cyber-input"
                    placeholder={t('pr.namePlaceholder')}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <input
                    className="cyber-input"
                    placeholder={t('pr.pricePlaceholder', { cur: currencySymbol })}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <select
                      className="cyber-input"
                      value={form.categoryId}
                      onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    >
                      <option value="">— {t('common.category').toLowerCase()} —</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={saveForm}
                      className="cyber-btn-solid bg-[color-mix(in_srgb,var(--neon)_12%,transparent)] text-neon border-neon whitespace-nowrap"
                    >
                      {t('common.save')}
                    </button>
                  </div>
                  <button className="cyber-btn !border-danger !text-danger" onClick={clearEditStates}>
                    {t('pr.cancelEdit')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3 font-mono text-xs text-muted leading-relaxed">
                  <p>{t('pr.howText')}</p>
                  <Link href="/expenses" className="cyber-btn inline-block !text-acid !border-acid">
                    {t('pr.howCta')}
                  </Link>
                </div>
              )}
            </Panel>

            <Panel title={`${t('pr.title')} · ${allFiltered.length}`} className="lg:col-span-2">
              <div className="overflow-x-auto">
                <table className="cyber-table">
                  <thead>
                    <tr>
                      <th>{t('common.name')}</th>
                      <th>{t('common.category')}</th>
                      <th className="text-right">{t('common.price')}</th>
                      <th className="text-right">{t('common.operations')}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {allPageItems.map((p) => {
                      const inline = rowEditId === p.id;
                      return (
                        <tr key={p.id}>
                          <td className="max-w-[260px]">
                            {inline ? (
                              <input
                                className="cyber-input !py-1 !px-2"
                                value={rowDraft.name}
                                autoFocus
                                onChange={(e) => setRowDraft({ ...rowDraft, name: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveRow();
                                  if (e.key === 'Escape') clearEditStates();
                                }}
                              />
                            ) : (
                              <span className="text-text block truncate" title={p.name}>
                                {p.name}
                              </span>
                            )}
                          </td>
                          <td>
                            {inline ? (
                              <select
                                className="cyber-input !py-1 !px-2 !w-auto max-w-[180px]"
                                value={rowDraft.categoryId}
                                onChange={(e) => setRowDraft({ ...rowDraft, categoryId: e.target.value })}
                              >
                                <option value="">—</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            ) : p.category ? (
                              <span
                                className="font-mono text-[10px] px-1.5 py-0.5 border inline-block max-w-[150px] truncate whitespace-nowrap align-middle"
                                style={{ color: p.category.color, borderColor: `${p.category.color}55` }}
                                title={p.category.name}
                              >
                                {p.category.name}
                              </span>
                            ) : (
                              <span className="text-muted text-xs">—</span>
                            )}
                          </td>
                          <td className="text-right">
                            {inline ? (
                              <input
                                className="cyber-input !py-1 !px-2 !w-24 text-right"
                                type="number"
                                min="0.01"
                                step="0.01"
                                title={t('pr.pricePlaceholder', { cur: currencySymbol })}
                                value={rowDraft.price}
                                onChange={(e) => setRowDraft({ ...rowDraft, price: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveRow();
                                  if (e.key === 'Escape') clearEditStates();
                                }}
                              />
                            ) : (
                              <span className="text-neon whitespace-nowrap tabular-nums">{money(p.price, p.rates)}</span>
                            )}
                          </td>
                          <td className="text-right text-muted whitespace-nowrap tabular-nums">{p._count?.expenses ?? '—'}</td>
                          <td className="text-right whitespace-nowrap">
                            {inline ? (
                              <>
                                <button
                                  className="cyber-btn !py-1 !px-2 mr-1 !border-acid !text-acid"
                                  onClick={saveRow}
                                  title="Enter"
                                >
                                  ✓
                                </button>
                                <button
                                  className="cyber-btn !py-1 !px-2 !border-line !text-muted"
                                  onClick={clearEditStates}
                                  title="Esc"
                                >
                                  ✕
                                </button>
                              </>
                            ) : (
                              <>
                                <button className="cyber-btn !py-1 !px-2 mr-1" onClick={() => beginEdit(p)}>
                                  ✎
                                </button>
                                <button
                                  className="cyber-btn !py-1 !px-2 !border-danger !text-danger"
                                  onClick={() => remove(p)}
                                >
                                  ✕
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {allPageItems.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center text-muted py-8">
                          {tabTotal > 0 ? t('pr.emptyFiltered') : `// ${t('pr.title').toLowerCase()} — 0`}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* пагинация */}
              {pagerBar}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
