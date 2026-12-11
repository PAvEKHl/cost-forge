'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, CrmUserRow, Paginated } from '@/lib/api';
import { fmtDateTime, money } from '@/lib/format';
import { fictionalName } from '@/lib/fictionalNames';
import { Panel } from '@/components/ui/Panel';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';

const SORTS = ['lastSeen', 'total', 'expenses', 'products', 'name'] as const;

const sourceColor = (s: string) => (s === 'system' ? 'var(--magenta)' : 'var(--neon)');

/** Инициалы для аватар-чипа: первые буквы слов (Ольга П. → ОП). */
const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

/** Короткое «сколько назад»: 5м / 3ч / 2д. */
function agoShort(iso: string, t: (k: string) => string): string | null {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return null;
  const m = Math.floor(diff / 60000);
  const u = [t('time.minShort'), t('time.hourShort'), t('time.dayShort')];
  if (m < 60) return `${Math.max(m, 1)}${u[0]}`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}${u[1]}`;
  return `${Math.floor(h / 24)}${u[2]}`;
}

export default function AdminCrmPage() {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [data, setData] = useState<Paginated<CrmUserRow> | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<string>('lastSeen');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [limit, setLimit] = useState(25);
  const [page, setPage] = useState(1);

  // дебаунс поиска
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ limit: String(limit), page: String(page), sort, order });
    if (search.trim()) qs.set('search', search.trim());
    try {
      const res = await api.get<Paginated<CrmUserRow>>(`/admin/users?${qs.toString()}`);
      setData(res);
      if (res.items.length === 0 && res.page > 1) setPage(1);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [search, sort, order, limit, page, toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  const pages = data?.pages ?? 1;

  return (
    <Panel
      title={`${t('ad.crm.title')} · ${data?.total ?? 0}`}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="cyber-input !py-1.5 !w-44 sm:!w-56"
            placeholder={t('ad.crm.searchPh')}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="cyber-input !py-1.5 w-full sm:!w-auto"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t('common.sort')}: {t(`ad.crm.sort.${s}`)}
              </option>
            ))}
          </select>
          <button
            className="cyber-btn !py-1.5 !px-2"
            title={order === 'desc' ? 'DESC' : 'ASC'}
            onClick={() => setOrder(order === 'desc' ? 'asc' : 'desc')}
          >
            {order === 'desc' ? '↓' : '↑'}
          </button>
          <select
            className="cyber-input !py-1.5 w-full sm:!w-auto"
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
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="cyber-table">
          <thead>
            <tr>
              <th>{t('ad.crm.user')}</th>
              <th>{t('ad.crm.source')}</th>
              <th>{t('ad.crm.registered')}</th>
              <th>{t('ad.crm.lastSeen')}</th>
              <th className="text-right">{t('ad.ov.products')}</th>
              <th className="text-right">{t('common.operations')}</th>
              <th className="text-right">{t('ad.crm.spent')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((r) => {
              const href = r.system ? '/admin/crm/system' : `/admin/crm/${r.id}`;
              const chip = r.color ?? 'var(--muted)';
              const displayName = r.system ? r.name : fictionalName(r.clientId ?? r.id ?? 0, locale);
              const mins = r.lastSeenAt ? Math.floor((Date.now() - new Date(r.lastSeenAt).getTime()) / 60000) : Infinity;
              const dot = mins <= 5 ? 'bg-acid animate-pulse' : mins <= 1440 ? 'bg-neon' : 'bg-line';
              const inactive = r.expensesCount === 0 && r.productsCount === 0;
              return (
                <tr key={r.system ? 'system' : r.id} className={inactive ? 'opacity-60' : ''}>
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 shrink-0 rounded-full border flex items-center justify-center font-display text-[11px]"
                        style={{ borderColor: chip, color: chip, background: `color-mix(in srgb, ${chip} 12%, transparent)`, boxShadow: `0 0 10px -3px ${chip}` }}
                        title={r.name}
                      >
                        {r.system ? '⚙' : initials(displayName)}
                      </span>
                      <div className="min-w-0">
                        <Link href={href} className="hover:underline" title={r.name}>
                          <span className={r.system ? 'text-magenta' : 'text-text'}>{displayName}</span>
                        </Link>
                        {r.clientId && (
                          <div className="font-mono text-[10px] text-muted/70 max-w-[120px] truncate" title={r.clientId}>
                            {r.clientId.slice(0, 6)}…
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      className="font-mono text-[10px] px-1.5 py-0.5 border"
                      style={{ color: sourceColor(r.source), borderColor: sourceColor(r.source) }}
                    >
                      {r.source}
                    </span>
                  </td>
                  <td className="text-muted whitespace-nowrap text-xs">{r.createdAt ? fmtDateTime(r.createdAt) : '—'}</td>
                  <td className="whitespace-nowrap text-xs">
                    {r.lastSeenAt ? (
                      <div className="flex items-center gap-1.5 text-muted">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                        <span>{fmtDateTime(r.lastSeenAt)}</span>
                        <span className="font-mono text-[10px] text-muted/70">{agoShort(r.lastSeenAt, t)}</span>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`text-right ${r.productsCount > 0 ? 'text-neon' : 'text-muted/50'}`}>{r.productsCount}</td>
                  <td className={`text-right ${r.expensesCount > 0 ? 'text-text' : 'text-muted/50'}`}>{r.expensesCount}</td>
                  <td className={`text-right whitespace-nowrap ${r.totalSpent > 0 ? 'text-acid' : 'text-muted/50'}`}>
                    {money(r.totalSpent)}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Link href={href} className="cyber-btn !py-1 !px-2">
                      {t('ad.crm.openCard')}
                    </Link>
                  </td>
                </tr>
              );
            })}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-muted py-8">
                  {t('ad.crm.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
  );
}
