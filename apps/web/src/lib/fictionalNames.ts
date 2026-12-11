import type { Locale } from '@/lib/i18n';

/**
 * Фиктивные «реальные» имена для CRM: пользователь без аккаунта получает
 * детерминированный псевдоним по хешу clientId — один и тот же человек
 * всегда одна и та же личность, а имена локализуются (RU ↔ EN пары).
 * Демонстрационные данные: настоящие имена не используются.
 */
const NAMES_RU = [
  'Ольга П.', 'Дмитрий К.', 'Анна С.', 'Игорь В.', 'Марина Т.', 'Павел Д.',
  'Елена М.', 'Сергей Ф.', 'Наталья Г.', 'Алексей Н.', 'Светлана Б.', 'Роман Л.',
  'Ксения Ж.', 'Артём З.', 'Виктория Р.', 'Денис Ч.', 'Ирина Ш.', 'Максим Е.',
  'Полина В.', 'Андрей Т.', 'Юлия К.', 'Никита С.', 'Оксана М.', 'Борис Д.',
];

const NAMES_EN = [
  'Olivia P.', 'Dmitry K.', 'Anna S.', 'Igor V.', 'Marina T.', 'Paul D.',
  'Elena M.', 'Sergey F.', 'Natalia G.', 'Alex N.', 'Svetlana B.', 'Roman L.',
  'Ksenia Z.', 'Artem R.', 'Victoria R.', 'Denis C.', 'Irina S.', 'Maxim E.',
  'Polina V.', 'Andrey T.', 'Julia K.', 'Nikita S.', 'Oxana M.', 'Boris D.',
];

/** Стабильный хеш строки (FNV-1a). */
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function fictionalName(seed: string | number, locale: Locale): string {
  const pool = locale === 'ru' ? NAMES_RU : NAMES_EN;
  return pool[hash(String(seed)) % pool.length];
}
