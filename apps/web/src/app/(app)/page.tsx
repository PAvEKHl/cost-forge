'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, ActiveProduct, Expense, HeatmapData, SnapshotList, Summary } from '@/lib/api';
import { amount, getActiveCurrency, dayLabel, fmtDate, fmtDateTime, money } from '@/lib/format';
import { Panel } from '@/components/ui/Panel';
import { PartsGuide } from '@/components/ui/PartsGuide';
import { StatCard } from '@/components/ui/StatCard';
import { AreaChart } from '@/components/charts/AreaChart';
import { BarChart } from '@/components/charts/BarChart';
import { Donut } from '@/components/charts/Donut';
import { Heatmap } from '@/components/charts/Heatmap';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';
import { HeatmapHelp } from '@/components/HeatmapHelp';
import { useBriefing } from '@/components/Onboarding';
import { useDataChanged } from '@/lib/dataSync';

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const briefing = useBriefing();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [recent, setRecent] = useState<Expense[]>([]);
  const [heat, setHeat] = useState<HeatmapData | null>(null);
  const [active, setActive] = useState<ActiveProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'demo' | 'clear' | 'snap' | null>(null);
  // панель «Данные» свёрнута по умолчанию — раскрывается по клику (как «Описание частей»)
  const [demoOpen, setDemoOpen] = useState(false);
  // записи (снимки данных): список + суточный лимит сохранения
  const [snaps, setSnaps] = useState<SnapshotList | null>(null);
  // пояснение к карте трат (модальное окно с примером)
  const [heatHelp, setHeatHelp] = useState(false);
  // пагинация записей: по 4 на страницу
  const [recPage, setRecPage] = useState(1);
  // быстрый выбор записи: модалка со всеми сохранениями сразу
  const [switchOpen, setSwitchOpen] = useState(false);

  const loadSnaps = useCallback(async () => {
    try {
      setSnaps(await api.get<SnapshotList>('/snapshots'));
    } catch {
      // снимки — необязательная функция; тихо игнорируем сбой
    }
  }, []);

  // --- пагинация записей: по 4 на страницу ---
  const REC_PAGE_SIZE = 4;
  const recPages = snaps ? Math.max(1, Math.ceil(snaps.items.length / REC_PAGE_SIZE)) : 1;
  const recSafePage = Math.min(recPage, recPages);
  const recSlice = snaps ? snaps.items.slice((recSafePage - 1) * REC_PAGE_SIZE, recSafePage * REC_PAGE_SIZE) : [];

  const toggleDemo = () => {
    const next = !demoOpen;
    setDemoOpen(next);
    if (next) loadSnaps();
  };

  /** Сохранить текущие данные владельца (лимит — раз в сутки, на сервере и на кнопке). */
  const saveSnapshot = async () => {
    setBusy('snap');
    try {
      const res = await api.post<{
        snapshot: { productsCount: number; expensesCount: number; sizeBytes: number };
        pruned: number;
      }>('/snapshots', {});
      toast(
        t('data.saved', {
          p: res.snapshot.productsCount,
          e: res.snapshot.expensesCount,
          kb: (res.snapshot.sizeBytes / 1024).toFixed(1),
        }),
      );
      await loadSnaps();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  /** Восстановить данные из записи: заменяет текущие траты и продукты (подтверждение всегда). */
  const restoreSnapshot = async (id: number, date: string) => {
    const ok = await confirm(t('data.confirmRestore', { date: fmtDateTime(date) }), { allowDontAsk: false });
    if (!ok) return;
    setBusy('snap');
    try {
      const res = await api.post<{ restored: { products: number; expenses: number } }>(`/snapshots/${id}/restore`, {});
      toast(t('data.restored', { date: fmtDateTime(date), p: res.restored.products, e: res.restored.expenses }));
      await Promise.all([load(), loadSnaps()]);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const deleteSnapshot = async (id: number, date: string) => {
    const ok = await confirm(t('data.confirmDelete', { date: fmtDateTime(date) }));
    if (!ok) return;
    try {
      await api.del(`/snapshots/${id}`);
      toast(t('data.deleted'));
      await loadSnaps();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const load = useCallback(async () => {
    try {
      const [s, r, h, a] = await Promise.all([
        api.get<Summary>(`/stats/summary?days=30&currency=${getActiveCurrency().code}`),
        api.get<{ items: Expense[] }>('/expenses?limit=8'),
        api.get<HeatmapData>(`/stats/heatmap?days=112&currency=${getActiveCurrency().code}`),
        api.get<ActiveProduct[]>('/products/active'),
      ]);
      setSummary(s);
      setRecent(r.items);
      setHeat(h);
      setActive(a);
      setError(null);
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      toast(msg, 'err');
    }
  }, [toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  // AI-ассистент добавил/удалил траты — перечитываем дашборд без перезагрузки страницы
  useDataChanged(() => {
    load();
  });

  /**
   * Топ-5 «истекает скорее всех» — порядок приходит из /products/active (просроченные и истекающие впереди).
   * Только expiring/expired: раньше при <5 проблемных карточек виджет добирал здоровые «в силе» продукты,
   * и сообщение «всё под контролем» не показывалось никогда.
   */
  const expiring = useMemo(
    () => (active ?? []).filter((x) => x.status === 'expiring' || x.status === 'expired').slice(0, 5),
    [active],
  );

  const seedDemo = async () => {
    setBusy('demo');
    try {
      const res = await api.post<{
        categoriesCreated: number;
        productsCreated: number;
        expensesCreated: number;
        expensesSkipped: boolean;
        snapshotsCreated?: number;
      }>('/demo-data', {});
      if (res.productsCreated === 0 && res.expensesCreated === 0 && res.categoriesCreated === 0) {
        toast(t('demo.already'));
      } else {
        toast(t('demo.done', { products: res.productsCreated, expenses: res.expensesCreated, snapshots: res.snapshotsCreated ?? 0 }));
      }
      // брифинг, шаг 2: демо загружено → сам переход на шаг 3 («Траты»)
      if (briefing.isStep('demo')) briefing.next();
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  const clearMine = async () => {
    const ok = await confirm(t('demo.confirmClear'));
    if (!ok) return;
    setBusy('clear');
    try {
      await api.del('/my-data');
      toast(t('demo.cleared'));
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  if (error) {
    return (
      <Panel title={t('common.networkTitle')}>
        <p className="font-mono text-sm text-danger">{error}</p>
        <p className="font-mono text-xs text-muted mt-3">{t('common.networkHint')}</p>
      </Panel>
    );
  }

  if (!summary || !heat || !active) {
    return <div className="font-mono text-muted animate-pulse">{t('common.loading')}</div>;
  }

  const m = summary.month;
  const monthProgress = m.forecast > 0 ? Math.min((m.spent / m.forecast) * 100, 100) : 0;

  /** Компактный статусный бейдж — статус и daysLeft берём как есть из API. */
  const widgetBadge = (x: ActiveProduct) => {
    const cls = 'font-display text-[10px] tracking-[0.12em] px-1.5 py-0.5 border whitespace-nowrap';
    if (x.status === 'active')
      return (
        <span className={cls} style={{ color: 'var(--neon)', borderColor: 'color-mix(in srgb, var(--neon) 45%, transparent)' }}>
          ◉ {t('act.badge.active')}
        </span>
      );
    if (x.status === 'expiring')
      return (
        <span className={cls} style={{ color: 'var(--magenta)', borderColor: 'color-mix(in srgb, var(--magenta) 45%, transparent)' }}>
          ◔ {t('act.filter.expiring')}
        </span>
      );
    if (x.status === 'expired')
      return (
        <span className={cls} style={{ color: 'var(--danger)', borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)' }}>
          ⚠ {t('act.filter.expired')}
        </span>
      );
    return <span className={`${cls} border-line text-muted`}>{t('act.badge.unknown')}</span>;
  };

  /** Строка-«обратный отсчёт»: у просроченных — дата, у остальных — «истекает через N дн» (daysLeft из API). */
  const countdown = (x: ActiveProduct) =>
    x.status === 'expired' && x.activeUntil
      ? `${t('act.until')}: ${fmtDate(x.activeUntil)}`
      : t('act.expiringIn', { n: x.daysLeft ?? 0 });

  const demoPanel = (
    <section className="cyber-panel cyber-panel-glow p-4">
      <button
        onClick={toggleDemo}
        aria-expanded={demoOpen}
        data-tour="demo-btn"
        className="flex w-full items-center gap-2 text-left"
      >
        <span className="font-display text-[11px] tracking-[0.25em] text-acid neon-text">
          ⛁ {t('demo.title')}
        </span>
        <span className="font-mono text-[10px] text-muted hidden sm:inline">{t('demo.short')}</span>
        {busy !== null && (
          <span className="font-mono text-[10px] text-neon animate-pulse">{t('common.loading')}</span>
        )}
        <span className="ml-auto font-mono text-muted">{demoOpen ? '▾' : '▸'}</span>
      </button>

      {demoOpen && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="font-mono text-xs text-muted">{t('demo.hint')}</p>
          <p className="font-mono text-xs text-acid">{t('demo.howto')}</p>

          {/* действия: демо / сохранить текущее / очистить (+ подсказка о суточном лимите) */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button className="cyber-btn" onClick={seedDemo} disabled={busy !== null}>
              {busy === 'demo' ? t('common.loading') : t('demo.load')}
            </button>
            <button
              className="cyber-btn !border-acid !text-acid"
              onClick={saveSnapshot}
              disabled={busy !== null || !snaps?.canSaveToday}
              title={t('data.saveHint')}
            >
              {busy === 'snap' ? t('common.loading') : t('data.save')}
            </button>
            <button
              className="cyber-btn !border-neon !text-neon"
              onClick={() => setSwitchOpen(true)}
              disabled={busy !== null || !snaps || snaps.items.length === 0}
              title={t('data.switchHint')}
            >
              {t('data.switch')}
            </button>
            <button
              className="cyber-btn-solid !border-danger !text-danger bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
              onClick={clearMine}
              disabled={busy !== null}
            >
              {busy === 'clear' ? t('common.loading') : t('demo.clear')}
            </button>
            {snaps && !snaps.canSaveToday && snaps.lastSavedAt ? (
              <span className="font-mono text-[10px] text-muted">
                {t('data.savedToday', { time: fmtDateTime(snaps.lastSavedAt) })}
              </span>
            ) : (
              <span className="font-mono text-[10px] text-muted">{t('data.saveHint')}</span>
            )}
          </div>

          {/* записи: список сохранений с восстановлением и удалением (та же волна, что у оглавления) */}
          <div className="pt-2 border-t border-line">
            <div className="cyber-title mb-2 flex items-center gap-2">
              <span>⛁ {t('data.records')}</span>
              {snaps && (
                <span className="text-muted">
                  · {snaps.items.length}/{snaps.limit}
                </span>
              )}
              <span className="text-neon animate-pulse">▊</span>
            </div>
            {!snaps ? (
              <div className="font-mono text-xs text-muted animate-pulse">{t('common.loading')}</div>
            ) : snaps.items.length === 0 ? (
              <div className="font-mono text-xs text-muted">{t('data.empty')}</div>
            ) : (
              <>
                <div className="space-y-1 fx-wave-list">
                  {recSlice.map((s) => (
                    <div key={s.id} className="fx-nav-wave group flex items-center gap-2 font-mono text-xs border border-line px-2 py-1.5">
                      <span className="text-muted shrink-0">{String(s.id).padStart(3, '0')}</span>
                      <span className="text-text shrink-0">{fmtDateTime(s.createdAt)}</span>
                      {s.label && <span className="text-muted truncate min-w-0">{s.label}</span>}
                      <span className="ml-auto text-muted shrink-0 whitespace-nowrap">
                        {s.productsCount}/{s.expensesCount} · {(s.sizeBytes / 1024).toFixed(1)} {t('data.kb')}
                      </span>
                      <button
                        className="cyber-btn !py-0.5 !px-1.5 !border-acid !text-acid shrink-0"
                        onClick={() => restoreSnapshot(s.id, s.createdAt)}
                        disabled={busy !== null}
                        title={t('data.save')}
                      >
                        ↺
                      </button>
                      <button
                        className="cyber-btn !py-0.5 !px-1.5 !border-danger !text-danger shrink-0"
                        onClick={() => deleteSnapshot(s.id, s.createdAt)}
                        disabled={busy !== null}
                        title={t('common.delete')}
                      >
                        ✕
                      </button>
                      <span className="guide-toc-arrow group-hover:text-neon transition-colors shrink-0">≫</span>
                    </div>
                  ))}
                </div>

                {/* пагинация: по 4 записи на страницу */}
                {recPages > 1 && (
                  <div className="flex items-center gap-2 pt-1 font-mono text-[11px]">
                    <button
                      className="cyber-btn !py-0.5 !px-2 disabled:opacity-30"
                      disabled={recSafePage <= 1}
                      onClick={() => setRecPage(recSafePage - 1)}
                    >
                      ‹
                    </button>
                    <span className="font-display text-[10px] tracking-[0.2em] text-neon neon-text">
                      {String(recSafePage).padStart(2, '0')}/{String(recPages).padStart(2, '0')}
                    </span>
                    <button
                      className="cyber-btn !py-0.5 !px-2 disabled:opacity-30"
                      disabled={recSafePage >= recPages}
                      onClick={() => setRecPage(recSafePage + 1)}
                    >
                      ›
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      <PartsGuide page="dash" />

      {demoPanel}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t('dash.spent')} value={amount(summary.totalSpent)} sub={`${t('common.operations')}: ${summary.operations}`} />
        <StatCard label={t('dash.avgCheck')} value={amount(summary.avgCheck)} accent="acid" />
        <StatCard
          label={t('dash.topCategory')}
          value={summary.topCategory?.name ?? '—'}
          sub={summary.topCategory ? amount(summary.topCategory.total) : undefined}
          accent="magenta"
        />
        <StatCard
          label={t('dash.topProduct')}
          value={summary.topProducts[0]?.name.split(' ').slice(0, 2).join(' ') ?? '—'}
          sub={summary.topProducts[0] ? amount(summary.topProducts[0].total) : undefined}
          accent="danger"
        />
      </div>

      {/* виджет «истекает»: строки целиком — ссылки на /products */}
      <Panel title={t('act.widgetTitle')}>
        {expiring.length === 0 ? (
          <div className="font-mono text-muted py-6 text-center">{t('act.widgetEmpty')}</div>
        ) : (
          <div>
            {expiring.map((x) => (
              <Link
                key={x.id}
                href="/products"
                className="flex items-center gap-3 py-2.5 border-b border-line last:border-b-0 hover:bg-[color-mix(in_srgb,var(--neon)_6%,transparent)] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-display text-sm text-text truncate" title={x.name}>
                      {x.name}
                    </span>
                    {x.category && (
                      <span
                        className="font-mono text-[10px] px-1.5 py-0.5 border min-w-0 max-w-[40%] truncate whitespace-nowrap"
                        style={{ color: x.category.color, borderColor: `${x.category.color}55` }}
                        title={x.category.name}
                      >
                        {x.category.name}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-muted mt-0.5 truncate tabular-nums">{countdown(x)}</div>
                </div>
                <div className="shrink-0 text-right space-y-1">
                  <div className="font-mono text-xs text-neon whitespace-nowrap tabular-nums">
                    {x.lastExpense ? money(x.lastExpense.unitPrice, x.lastExpense.rates) : money(x.price, x.rates)}
                  </div>
                  {widgetBadge(x)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      {/* прогноз месяца */}
      <div data-tour="month-forecast">
      <Panel title={t('fc.title')}>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <div className="font-display text-2xl sm:text-3xl text-magenta neon-text whitespace-nowrap tabular-nums">≈ {amount(m.forecast)}</div>
            <div className="font-mono text-[11px] text-muted mt-1">{t('fc.desc')}</div>
          </div>
          <div className="font-mono text-xs text-muted space-y-1 tabular-nums">
            <div>
              {t('fc.spentMtd')}: <span className="text-text">{amount(m.spent)}</span>
            </div>
            <div>{t('fc.daysLeft', { n: m.daysLeft })}</div>
            <div>{t('fc.dailyAvg', { v: amount(m.dailyAvg) })}</div>
            <div>
              {t('common.prevMonth')}: <span className="text-text">{amount(m.prevMonthTotal)}</span>
            </div>
          </div>
          <div className="flex-1 min-w-[220px]">
            <div className="h-3 bg-panel2 border border-line relative overflow-hidden">
              <div
                className="h-full bg-[linear-gradient(90deg,var(--neon),var(--magenta))]"
                style={{ width: `${monthProgress}%`, boxShadow: '0 0 12px var(--magenta)' }}
              />
            </div>
            <div className="font-mono text-[10px] text-muted mt-1 text-right">
              {Math.round(monthProgress)}% {t('fc.title').toLowerCase()}
            </div>
          </div>
        </div>
      </Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title={t('dash.byDay')} className="lg:col-span-2 flex flex-col h-full">
          <div className="flex-1 min-h-0">
            <AreaChart data={summary.byDay.map((d) => ({ label: dayLabel(d.date), value: d.total }))} />
          </div>
        </Panel>
        <Panel title={t('dash.categoryShare')} className="flex flex-col h-full">
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <Donut
              data={summary.byCategory.map((c) => ({ label: c.name, value: c.total, color: c.color }))}
              otherLabel={t('common.other')}
              totalLabel={t('dash.total')}
            />
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={t('dash.topProducts')} className="flex flex-col h-full">
          <div className="flex-1 min-h-0">
            <BarChart data={summary.topProducts.map((p) => ({ label: p.name, value: p.total }))} height={250} />
          </div>
        </Panel>
        <Panel
          title={t('dash.recent')}
          right={
            <Link href="/expenses" className="cyber-btn !py-1 !px-2">
              {t('dash.all')}
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="cyber-table">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.product')}</th>
                  <th>{t('common.category')}</th>
                  <th className="text-right">{t('common.total')}</th>
                </tr>
              </thead>
            <tbody>
              {recent.map((e) => (
                <tr key={e.id}>
                  <td className="text-muted whitespace-nowrap tabular-nums">{fmtDateTime(e.date)}</td>
                  <td className="max-w-[180px]">
                    <div className="flex items-baseline gap-1 min-w-0">
                      {e.product?.name ?? e.name ? (
                        <span className="text-text truncate" title={e.product?.name ?? e.name ?? undefined}>
                          {e.product?.name ?? e.name}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                      {e.qty > 1 && <span className="text-neon shrink-0 whitespace-nowrap tabular-nums">×{e.qty}</span>}
                    </div>
                  </td>
                  <td className="max-w-[130px]">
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
                  <td className="text-right text-acid whitespace-nowrap tabular-nums">{money(e.total, e.rates)}</td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel
        title={t('heat.title')}
        right={
          <button
            className="cyber-btn !py-1 !px-2"
            onClick={() => setHeatHelp(true)}
            title={t('heat.helpTitle')}
          >
            ?
          </button>
        }
      >
        <Heatmap data={heat} />
      </Panel>

      {heatHelp && <HeatmapHelp onClose={() => setHeatHelp(false)} />}

      {/* быстрый выбор записи: все сохранения одним списком — клик = переключение */}
      {switchOpen && (
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setSwitchOpen(false)}
        >
          <div
            data-tour-layer
            className="cyber-panel cyber-panel-glow p-4 w-full max-w-md bg-panel max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-3">
              <span className="cyber-title text-acid">▚ {t('data.switchTitle')}</span>
              <button className="cyber-btn !py-0.5 !px-2 ml-auto" onClick={() => setSwitchOpen(false)} title={t('common.close')}>
                ✕
              </button>
            </div>
            {!snaps || snaps.items.length === 0 ? (
              <div className="font-mono text-xs text-muted py-4">{t('data.switchEmpty')}</div>
            ) : (
              <div className="space-y-1">
                {snaps.items.map((s) => (
                  <button
                    key={s.id}
                    className="w-full fx-nav-wave group flex items-center gap-2 border border-line px-2 py-2 font-mono text-xs text-left hover:border-neon transition-colors"
                    onClick={() => {
                      setSwitchOpen(false);
                      restoreSnapshot(s.id, s.createdAt);
                    }}
                    disabled={busy !== null}
                  >
                    <span className="text-muted shrink-0">{String(s.id).padStart(3, '0')}</span>
                    <span className="text-text shrink-0">{fmtDateTime(s.createdAt)}</span>
                    {s.label && <span className="text-muted truncate min-w-0 flex-1">{s.label}</span>}
                    <span className="ml-auto text-neon shrink-0 whitespace-nowrap">
                      {s.productsCount}/{s.expensesCount}
                    </span>
                    <span className="guide-toc-arrow group-hover:text-neon transition-colors shrink-0">≫</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
