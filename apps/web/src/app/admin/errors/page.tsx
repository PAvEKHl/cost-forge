'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ErrorLogRow, Paginated } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { Panel } from '@/components/ui/Panel';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';

const SOURCES = ['web', 'api', 'window'] as const;

export default function AdminErrorsPage() {
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();

  const [data, setData] = useState<Paginated<ErrorLogRow> | null>(null);
  const [source, setSource] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(25);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ limit: String(limit), page: String(page) });
    if (source) qs.set('source', source);
    if (search) qs.set('search', search);
    try {
      const res = await api.get<Paginated<ErrorLogRow>>(`/errors?${qs.toString()}`);
      setData(res);
      if (res.items.length === 0 && res.page > 1) setPage(1);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }, [source, search, limit, page, toast]);

  useEffect(() => {
    load();
  }, [load]);

  // поиск с задержкой: не дёргаем API на каждый символ
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  const dedupe = async () => {
    const ok = await confirm(t('er.dedupConfirm'));
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.del<{ deleted: number; kept: number }>('/errors/duplicates');
      toast(t('er.dedupDone', { n: res.deleted, kept: res.kept }));
      setPage(1);
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    const ok = await confirm(t('er.confirmClear'));
    if (!ok) return;
    try {
      await api.del('/errors');
      toast(t('er.cleared'));
      setPage(1);
      await load();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const sourceColor = (s: string) =>
    s === 'window' ? 'var(--magenta)' : s === 'api' ? 'var(--acid)' : 'var(--neon)';

  const pages = data?.pages ?? 1;

  return (
    <Panel
      title={`${t('er.title')} · ${data?.total ?? 0}`}
      right={
        <div className="flex gap-2">
          <button className="cyber-btn !py-1 !px-2" disabled={busy} onClick={dedupe} title={t('er.dedupHint')}>
            {busy ? t('common.loading') : t('er.dedup')}
          </button>
          <button className="cyber-btn !py-1 !px-2 !border-danger !text-danger" onClick={clearAll}>
            {t('er.clear')}
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input
          className="cyber-input w-full sm:!w-auto sm:min-w-[200px]"
          placeholder={t('er.searchPh')}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <select
          className="cyber-input w-full sm:!w-auto"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('er.allSources')}</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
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
      </div>

      <div className="overflow-x-auto">
        <table className="cyber-table">
          <thead>
            <tr>
              <th>{t('common.date')}</th>
              <th>{t('er.source')}</th>
              <th>{t('er.where')}</th>
              <th>{t('er.message')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((r) => (
              <tr key={r.id} className="cursor-pointer align-top" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                <td className="text-muted whitespace-nowrap">{fmtDateTime(r.createdAt)}</td>
                <td>
                  <span
                    className="font-mono text-[10px] px-1.5 py-0.5 border"
                    style={{ color: sourceColor(r.source), borderColor: sourceColor(r.source) }}
                  >
                    {r.source}
                  </span>
                </td>
                <td className="text-muted text-xs max-w-[160px] truncate">{r.path ?? '—'}</td>
                <td className="max-w-[520px]">
                  <div className="text-text">{r.message}</div>
                  {r.stack && expanded === r.id && (
                    <pre className="mt-2 p-2 bg-panel2 border border-line text-[10px] text-muted whitespace-pre-wrap max-h-48 overflow-y-auto">
                      {r.stack}
                    </pre>
                  )}
                </td>
              </tr>
            ))}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={4} className="text-center text-muted py-8">
                  {t('er.empty')}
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
