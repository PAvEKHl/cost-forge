'use client';

import { useI18n } from '@/lib/i18n';
import { ComboField } from './ComboField';

/**
 * Поле «КАТЕГОРИЯ»: тот же вид, что и у «ТИП». Ввод нового имени → newName (категория создастся при отправке,
 * приоритет у него); выбор в ▾ → categoryId (newName очищается). Логика отправки остаётся у страницы.
 */
export function CategoryCombobox({
  categories,
  categoryId,
  newName,
  onChange,
}: {
  categories: Array<{ id: number; name: string }>;
  categoryId: string;
  newName: string;
  onChange: (next: { categoryId: string; newName: string }) => void;
}) {
  const { t } = useI18n();
  const selected = categories.find((c) => String(c.id) === categoryId);
  const text = newName || selected?.name || '';

  return (
    <ComboField
      text={text}
      onText={(v) => onChange({ categoryId: '', newName: v })}
      groups={[
        {
          options: [
            { value: '', label: `— ${t('common.category')} —` },
            ...categories.map((c) => ({ value: String(c.id), label: c.name })),
          ],
        },
      ]}
      selectedValue={newName ? undefined : categoryId}
      onPick={(v) => onChange({ categoryId: v, newName: '' })}
      placeholder={t('ex.categoryNewPh')}
      pickLabel={t('common.category')}
      maxLength={64}
    />
  );
}
