'use client';

import { useEffect, useRef, useState } from 'react';
import { api, Theme, ThemeColors } from '@/lib/api';
import { Panel } from '@/components/ui/Panel';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/Toasts';
import { useConfirm } from '@/components/Confirm';

const EMPTY: ThemeColors = {
  bg: '#05070d',
  panel: '#0b1120',
  panel2: '#101a2e',
  line: '#1d2b45',
  text: '#d7e6ff',
  muted: '#5f7aa8',
  neon: '#00f0ff',
  acid: '#b6ff00',
  magenta: '#ff2ec4',
  danger: '#ff3b5c',
};

const COLOR_KEYS: Array<[keyof ThemeColors, string]> = [
  ['bg', 'th.color.bg'],
  ['panel', 'th.color.panel'],
  ['panel2', 'th.color.panel2'],
  ['line', 'th.color.line'],
  ['text', 'th.color.text'],
  ['muted', 'th.color.muted'],
  ['neon', 'th.color.neon'],
  ['acid', 'th.color.acid'],
  ['magenta', 'th.color.magenta'],
  ['danger', 'th.color.danger'],
];

export default function ThemesPage() {
  const { themes, active, setActive, reload } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();

  const [name, setName] = useState('');
  const [colors, setColors] = useState<ThemeColors>(() => (active?.colors as ThemeColors) ?? EMPTY);
  const synced = useRef(false);

  useEffect(() => {
    if (active && !synced.current) {
      synced.current = true;
      setColors(active.colors as ThemeColors);
    }
  }, [active]);

  const create = async () => {
    try {
      await api.post<Theme>('/themes', { name: name.trim(), colors });
      setName('');
      toast(t('th.created'));
      await reload();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const remove = async (th: Theme) => {
    const ok = await confirm(t('th.confirm', { name: th.name }));
    if (!ok) return;
    try {
      await api.del(`/themes/${th.id}`);
      toast(t('th.deleted'));
      await reload();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <Panel title={t('th.build')}>
        <div className="space-y-3" data-tour="theme-builder">
          <input
            className="cyber-input"
            placeholder={t('th.namePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            {COLOR_KEYS.map(([key, labelKey]) => (
              <label key={key} className="flex items-center gap-2 bg-panel2 border border-line px-2 py-1.5">
                <input
                  type="color"
                  className="w-6 h-6 bg-transparent cursor-pointer"
                  value={colors[key]}
                  onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
                />
                <span className="font-mono text-[11px] text-muted truncate min-w-0">{t(labelKey)}</span>
              </label>
            ))}
          </div>
          <button
            onClick={create}
            disabled={!name.trim()}
            className="cyber-btn-solid bg-[color-mix(in_srgb,var(--neon)_12%,transparent)] text-neon border-neon w-full disabled:opacity-40"
          >
            {t('th.submit')}
          </button>
        </div>
      </Panel>

      <div className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
        {themes.map((th) => {
          const c = th.colors as ThemeColors;
          const isActive = active?.id === th.id;
          return (
            <div
              key={th.id}
              className="cyber-panel p-4"
              style={{ background: c.panel, borderColor: c.line, color: c.text }}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="font-display text-sm tracking-[0.2em] truncate min-w-0" style={{ color: c.neon }} title={th.name}>
                  {th.name}
                </span>
                <span className="font-mono text-[10px] shrink-0 whitespace-nowrap" style={{ color: c.muted }}>
                  {th.isBuiltin ? '◆ BUILTIN' : '✎ CUSTOM'}
                </span>
              </div>

              {/* мини-превью дашборда */}
              <div
                className="border p-3 mb-3"
                style={{ background: c.bg, borderColor: c.line, boxShadow: `0 0 20px -8px ${c.neon}` }}
              >
                <div className="flex gap-1.5 mb-2">
                  {(['neon', 'acid', 'magenta'] as const).map((k) => (
                    <span key={k} className="w-2 h-2 rounded-full" style={{ background: c[k] }} />
                  ))}
                </div>
                <div className="flex gap-2">
                  {[0.9, 0.55, 0.75, 0.4].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1"
                      style={{ height: 34 * h + 8, background: `${c.neon}${Math.round(h * 120 + 30).toString(16)}` }}
                    />
                  ))}
                </div>
                <div className="mt-2 h-1" style={{ background: `linear-gradient(90deg, ${c.neon}, ${c.magenta})` }} />
              </div>

              <div className="flex gap-2">
                <button
                  className={`flex-1 font-display text-[11px] tracking-[0.2em] uppercase px-3 py-2 border ${
                    isActive ? 'opacity-100' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    borderColor: c.neon,
                    color: c.neon,
                    background: isActive ? `${c.neon}22` : 'transparent',
                  }}
                  onClick={() => setActive(th.id)}
                >
                  {isActive ? t('th.active') : t('th.apply')}
                </button>
                {!th.isBuiltin && (
                  <button
                    className="px-3 py-2 border font-mono text-xs"
                    style={{ borderColor: c.danger, color: c.danger }}
                    onClick={() => remove(th)}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
