'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, ErrorLogRow } from '@/lib/api';
import { fmtDateTime, money } from '@/lib/format';
import { Panel } from '@/components/ui/Panel';
import { StatCard } from '@/components/ui/StatCard';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';

interface Overview {
  counts: {
    products: number;
    expenses: number;
    categories: number;
    themes: number;
    errorLogs: number;
    errorLogs24h: number;
    users: number;
  };
  totalSpentAllTime: number;
  recentErrors: ErrorLogRow[];
  dbSizeBytes: number;
}

export default function AdminOverviewPage() {
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState<'clear' | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.get<Overview>('/admin/overview'));
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const clearErrors = async () => {
    // непоправимая операция — «больше не показывать» здесь недоступен
    const ok = await confirm(t('er.confirmClear'), { allowDontAsk: false });
    if (!ok) return;
    try {
      await api.del('/errors');
      toast(t('er.cleared'));
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const clearAll = async () => {
    // полное стирание данных — подтверждение всегда
    const ok = await confirm(t('ad.ov.confirmClearAll'), { allowDontAsk: false });
    if (!ok) return;
    setBusy('clear');
    try {
      await api.del('/admin/all-data');
      toast(t('ad.ov.clearedAll'));
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(null);
    }
  };

  if (!data) return <div className="font-mono text-muted animate-pulse">{t('common.loading')}</div>;

  const mb = (data.dbSizeBytes / 1024 / 1024).toFixed(1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg tracking-[0.25em] text-magenta neon-text">{t('ad.ov.title')}</h1>
        <span className="font-mono text-[10px] px-2 py-1 border border-magenta text-magenta">{t('admin.badge')}</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label={t('ad.ov.errors24')} value={String(data.counts.errorLogs24h)} accent="danger" sub={`${t('ad.ov.errorsTotal')}: ${data.counts.errorLogs}`} />
        <StatCard label={t('ad.ov.products')} value={String(data.counts.products)} />
        <StatCard label={t('ad.ov.expenses')} value={String(data.counts.expenses)} accent="acid" />
        <StatCard label={t('ad.ov.users')} value={String(data.counts.users)} sub="CRM" />
        <StatCard label={t('ad.ov.dbSize')} value={`${mb} MB`} accent="magenta" sub={`${t('ad.ov.spentAll')}: ${money(data.totalSpentAllTime)}`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Panel title={t('ad.ov.tables')}>
          <div className="overflow-x-auto">
          <table className="cyber-table">
            <thead>
              <tr>
                <th>{t('common.name')}</th>
                <th className="text-right">{t('common.operations')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>products</td>
                <td className="text-right text-neon">{data.counts.products}</td>
              </tr>
              <tr>
                <td>expenses</td>
                <td className="text-right text-neon">{data.counts.expenses}</td>
              </tr>
              <tr>
                <td>categories</td>
                <td className="text-right text-neon">{data.counts.categories}</td>
              </tr>
              <tr>
                <td>themes</td>
                <td className="text-right text-neon">{data.counts.themes}</td>
              </tr>
              <tr>
                <td>users</td>
                <td className="text-right text-neon">
                  <Link href="/admin/crm" className="hover:underline">
                    {data.counts.users} →
                  </Link>
                </td>
              </tr>
              <tr>
                <td>error_logs</td>
                <td className="text-right text-magenta">
                  <Link href="/admin/errors" className="hover:underline">
                    {data.counts.errorLogs} →
                  </Link>
                </td>
              </tr>
            </tbody>
          </table>
          </div>

          <div className="mt-4 pt-3 border-t border-line">
            <div className="cyber-title mb-2">{t('ad.ov.quick')}</div>
            <div className="flex flex-wrap gap-2">
              <button
                className="cyber-btn-solid !border-danger !text-danger bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
                onClick={clearAll}
                disabled={busy !== null}
              >
                {busy === 'clear' ? t('common.loading') : t('ad.ov.clearAll')}
              </button>
              <button className="cyber-btn !border-danger !text-danger" onClick={clearErrors} disabled={busy !== null}>
                {t('ad.ov.clearErrors')}
              </button>
            </div>
          </div>
        </Panel>

        <Panel
          title={t('ad.ov.recentErrors')}
          right={
            <Link href="/admin/errors" className="cyber-btn !py-1 !px-2">
              {t('ad.cat.openErrors')}
            </Link>
          }
        >
          <ul className="space-y-2 font-mono text-xs">
            {data.recentErrors.map((e) => (
              <li key={e.id} className="border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-muted">{fmtDateTime(e.createdAt)}</span>
                  <span
                    className="text-[10px] px-1.5 py-0.5 border"
                    style={{
                      color: e.source === 'window' ? 'var(--magenta)' : e.source === 'api' ? 'var(--acid)' : 'var(--neon)',
                    }}
                  >
                    {e.source}
                  </span>
                </div>
                <div className="text-text mt-0.5 line-clamp-2">{e.message}</div>
              </li>
            ))}
            {data.recentErrors.length === 0 && <li className="text-muted py-4">{t('er.empty')}</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
