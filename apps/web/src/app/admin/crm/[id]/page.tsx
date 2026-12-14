'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api, CrmUserDetail } from '@/lib/api';
import { fmtDate, fmtDateTime, money, toDisplay } from '@/lib/format';
import { fictionalName } from '@/lib/fictionalNames';
import { Panel } from '@/components/ui/Panel';
import { StatCard } from '@/components/ui/StatCard';
import { Donut } from '@/components/charts/Donut';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';

export default function AdminCrmUserCardPage() {
  const params = useParams<{ id: string }>();
  const raw = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const { t, locale } = useI18n();
  const toast = useToast();

  const [data, setData] = useState<CrmUserDetail | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<CrmUserDetail | null>(`/admin/users/${raw}`);
      if (!res || !res.user) setNotFound(true);
      else setData(res);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [raw, toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  if (notFound) {
    return (
      <div className="space-y-4">
        <Link href="/admin/crm" className="cyber-btn inline-block !py-1.5">
          {t('ad.crm.card.back')}
        </Link>
        <div className="font-mono text-muted">{t('ad.crm.card.notFound')}</div>
      </div>
    );
  }

  if (!data) return <div className="font-mono text-muted animate-pulse">{t('common.loading')}</div>;

  const u = data.user;
  const isDemo = u.id === null;
  // фиктивное имя: локализуется (RU/EN), настоящее имя — в подсказке
  const displayName = isDemo ? u.name : fictionalName(u.clientId ?? `id-${u.id}`, locale);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/crm" className="cyber-btn !py-1.5 !px-2">
          {t('ad.crm.card.back')}
        </Link>
        <h1 className="font-display text-lg tracking-[0.25em] neon-text" style={{ color: isDemo ? 'var(--magenta)' : 'var(--neon)' }} title={u.name}>
          {displayName}
        </h1>
        <span
          className="font-mono text-[10px] px-2 py-1 border"
          style={{
            color: u.source === 'system' ? 'var(--magenta)' : 'var(--neon)',
            borderColor: u.source === 'system' ? 'var(--magenta)' : 'var(--neon)',
          }}
        >
          {u.source}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label={t('ad.crm.card.totalSpent')} value={money(data.totals.totalSpent)} accent="acid" />
        <StatCard label={t('ad.crm.card.operations')} value={String(data.totals.expenses)} accent="magenta" />
        <StatCard label={t('ad.crm.card.productsCount')} value={String(data.productsTotal ?? data.products.length)} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Panel title={t('ad.crm.card.profile')}>
          <dl className="font-mono text-xs space-y-2">
            <div className="flex justify-between gap-4 border-b border-line pb-2">
              <dt className="text-muted">{t('ad.crm.card.clientId')}</dt>
              <dd className="text-text text-right break-all max-w-[60%]" title={u.clientId ?? undefined}>
                {u.clientId ?? '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-line pb-2">
              <dt className="text-muted">{t('ad.crm.registered')}</dt>
              <dd className="text-text">{u.createdAt ? fmtDateTime(u.createdAt) : '—'}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-line pb-2">
              <dt className="text-muted">{t('ad.crm.lastSeen')}</dt>
              <dd className="text-text">{u.lastSeenAt ? fmtDateTime(u.lastSeenAt) : '—'}</dd>
            </div>
            {isDemo && <dd className="text-magenta pt-1">{t('ad.crm.card.systemNote')}</dd>}
          </dl>

          <div className="mt-4 pt-3 border-t border-line">
            <div className="cyber-title mb-3">{t('ad.crm.card.byCategory')}</div>
            <Donut
              data={data.byCategory.map((c) => ({ label: c.name, value: toDisplay(c.total), color: c.color }))}
              size={190}
              otherLabel={t('common.other')}
              totalLabel={t('dash.total')}
            />
          </div>
        </Panel>

        <Panel title={`${t('ad.crm.card.productsList')} · ${data.products.length}`}>
          <div className="overflow-x-auto">
            <table className="cyber-table">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('common.category')}</th>
                  <th className="text-right">{t('common.price')}</th>
                  <th className="text-right">{t('common.operations')}</th>
                  <th className="text-right">{t('common.date')}</th>
                </tr>
              </thead>
              <tbody>
                {data.products.map((p) => (
                  <tr key={p.id}>
                    <td className="text-text">{p.name}</td>
                    <td>
                      {p.category ? (
                        <span className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 shrink-0"
                            style={{ background: p.category.color, boxShadow: `0 0 6px ${p.category.color}` }}
                          />
                          <span className="text-muted text-xs">{p.category.name}</span>
                        </span>
                      ) : (
                        <span className="text-muted text-xs">{t('ad.crm.card.noCategory')}</span>
                      )}
                    </td>
                    <td className="text-right text-acid whitespace-nowrap">{money(p.price)}</td>
                    <td className="text-right text-muted">{p.operations}</td>
                    <td className="text-right text-muted whitespace-nowrap">{fmtDate(p.createdAt)}</td>
                  </tr>
                ))}
                {data.products.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-6">
                      {t('ad.crm.empty')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title={t('ad.crm.card.recent')}>
        <div className="overflow-x-auto">
          <table className="cyber-table">
            <thead>
              <tr>
                <th>{t('common.date')}</th>
                <th>{t('common.product')}</th>
                <th>{t('common.category')}</th>
                <th className="text-right">{t('common.qty')}</th>
                <th className="text-right">{t('common.total')}</th>
                <th>{t('ex.notePlaceholder')}</th>
              </tr>
            </thead>
            <tbody>
              {data.recentExpenses.map((e) => (
                <tr key={e.id}>
                  <td className="text-muted whitespace-nowrap">{fmtDateTime(e.date)}</td>
                  <td className="text-text">{e.product ?? t('ex.deletedProduct')}</td>
                  <td>
                    {e.category ? (
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ background: e.category.color, boxShadow: `0 0 6px ${e.category.color}` }}
                        />
                        <span className="text-muted text-xs">{e.category.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted text-xs">{t('ad.crm.card.noCategory')}</span>
                    )}
                  </td>
                  <td className="text-right text-muted">{e.qty}</td>
                  <td className="text-right text-acid whitespace-nowrap">{money(e.total)}</td>
                  <td className="text-muted text-xs max-w-[200px] truncate">{e.note ?? '—'}</td>
                </tr>
              ))}
              {data.recentExpenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-muted py-6">
                    {t('ad.crm.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
