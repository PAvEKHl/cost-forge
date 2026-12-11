'use client';

import { useMemo } from 'react';
import { useI18n } from '@/lib/i18n';
import { ComboField } from './ComboField';

export const BUILTIN_KINDS = ['food', 'subscription', 'asset'] as const;
export const KIND_MAX_LEN = 40;

/** Поле «ТИП»: ввод + ▾ (шаблоны + свои типы посетителя). Значение — ключ шаблона или своя строка. */
export function KindCombobox({
  value,
  onChange,
  customKinds,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Свои типы посетителя (из его продуктов); шаблоны и дубли отфильтруются здесь. */
  customKinds: string[];
  invalid?: boolean;
}) {
  const { t } = useI18n();
  const builtinLabel = (k: string) => t(`act.kind.${k}`);
  const isBuiltin = (k: string) => (BUILTIN_KINDS as readonly string[]).includes(k);
  const shown = isBuiltin(value) ? builtinLabel(value) : value;

  // введённый текст, совпавший с названием шаблона (RU/EN) или его ключом, сохраняем как ключ шаблона
  const normalize = (text: string) => {
    const low = text.trim().toLowerCase();
    for (const k of BUILTIN_KINDS) {
      if (low === k || low === builtinLabel(k).toLowerCase()) return k;
    }
    return text;
  };

  const customs = useMemo(() => {
    const seen = new Set<string>(BUILTIN_KINDS.flatMap((k) => [k, builtinLabel(k).toLowerCase()]));
    const out: string[] = [];
    for (const raw of customKinds) {
      const v = (raw ?? '').trim();
      const low = v.toLowerCase();
      if (!v || seen.has(low)) continue;
      seen.add(low);
      out.push(v);
    }
    return out.sort((a, b) => a.localeCompare(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customKinds, t]);

  const groups = [
    { title: t('pr.kindBuiltin'), options: BUILTIN_KINDS.map((k) => ({ value: k, label: builtinLabel(k) })) },
    ...(customs.length > 0 ? [{ title: t('pr.kindCustom'), options: customs.map((k) => ({ value: k, label: k })) }] : []),
  ];

  return (
    <ComboField
      text={shown}
      onText={(v) => onChange(normalize(v))}
      groups={groups}
      selectedValue={value}
      onPick={onChange}
      placeholder={t('pr.kindPlaceholder')}
      pickLabel={t('pr.kindPick')}
      maxLength={KIND_MAX_LEN}
      invalid={invalid}
    />
  );
}
