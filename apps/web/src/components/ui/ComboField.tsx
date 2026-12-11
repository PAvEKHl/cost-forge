'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface ComboOption {
  value: string;
  label: string;
}
export interface ComboGroup {
  title?: string;
  options: ComboOption[];
}

/**
 * Единый контрол «текстовый ввод + кнопка ▾ с выпадашкой» — общий вид для полей ТИП и КАТЕГОРИЯ.
 * Стили — те же cyber-input, что и у остальных форм (обе темы); Esc / клик снаружи закрывают меню.
 */
export function ComboField({
  text,
  onText,
  groups,
  selectedValue,
  onPick,
  placeholder,
  pickLabel,
  maxLength,
  invalid,
  footer,
}: {
  /** Что показано в поле ввода. */
  text: string;
  onText: (text: string) => void;
  groups: ComboGroup[];
  /** value выбранного пункта — подсвечивается в меню. */
  selectedValue?: string;
  onPick: (value: string) => void;
  placeholder?: string;
  pickLabel: string;
  maxLength?: number;
  invalid?: boolean;
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const itemCls =
    'block w-full text-left px-3 py-2 font-mono text-xs text-text hover:bg-[color-mix(in_srgb,var(--neon)_12%,transparent)] truncate';

  return (
    <div ref={rootRef} className="relative">
      <div className="flex">
        <input
          type="text"
          className={`cyber-input flex-1 min-w-0 ${invalid ? '!border-danger' : ''}`}
          maxLength={maxLength}
          placeholder={placeholder}
          value={text}
          title={text}
          onChange={(e) => onText(e.target.value)}
        />
        <button
          type="button"
          aria-label={pickLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="cyber-input !w-auto aspect-square shrink-0 flex items-center justify-center -ml-px px-3 cursor-pointer text-muted hover:text-neon"
        >
          <span aria-hidden>▾</span>
        </button>
      </div>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-auto border border-line bg-[var(--panel,var(--bg))] shadow-lg"
        >
          {groups.map((g, gi) => (
            <div key={gi}>
              {g.title && (
                <div
                  className={`px-3 py-1 font-display text-[10px] tracking-[0.2em] text-muted uppercase ${gi > 0 ? 'border-t border-line' : ''}`}
                >
                  {g.title}
                </div>
              )}
              {g.options.map((o) => (
                <button
                  key={`${gi}:${o.value}`}
                  type="button"
                  role="option"
                  aria-selected={selectedValue === o.value}
                  title={o.label}
                  className={`${itemCls} ${selectedValue === o.value ? 'text-neon' : ''}`}
                  onClick={() => {
                    onPick(o.value);
                    setOpen(false);
                  }}
                >
                  {o.label}
                </button>
              ))}
            </div>
          ))}
          {footer}
        </div>
      )}
    </div>
  );
}
