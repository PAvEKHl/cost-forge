import { BadRequestException } from '@nestjs/common';

export const DAY_MS = 86400000;

/**
 * «Активно до» — обязательное поле продукта / траты продукта. Разбираем ISO-строку и отсекаем
 * пустое значение, мусор и заведомо нелепые годы (0001, 9999): они ломают сортировки и «дней осталось».
 */
export function parseActiveUntil(raw: unknown): Date {
  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) {
    throw new BadRequestException('Укажите «Активно до» — дата обязательна');
  }
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) throw new BadRequestException('«Активно до» должна быть корректной датой');
  const year = d.getFullYear();
  if (year < 2000 || year > 2100) throw new BadRequestException('«Активно до»: год должен быть между 2000 и 2100');
  return d;
}

/** Сколько дней просроченный продукт живёт во вкладке «ПРОСРОЧЕНО», прежде чем уйти в архив. */
export const EXPIRED_GRACE_DAYS = 30;
/** Вкладка «АРХИВ» показывает записи, ушедшие в архив не раньше чем N дней назад (≈ 6 месяцев). */
export const ARCHIVE_VIEW_DAYS = 180;

export interface ArchiveInput {
  /** «Активно до» продукта: срок последней траты, а если трат нет — срок самого продукта. */
  activeUntil: Date | null;
  hiddenManually: boolean;
  archivedAt: Date | null;
  /** Дата последней покупки (null — трат нет). */
  lastPurchase: Date | null;
}

export interface ArchiveState {
  archived: boolean;
  /** Когда продукт попал в архив (null — не в архиве). */
  archivedAt: Date | null;
  /** Скрыт вручную и всё ещё скрыт (новая покупка после скрытия возвращает продукт в силу). */
  hiddenManually: boolean;
}

/**
 * Единое правило архива. Окон видимости (hideAfterDays) больше нет:
 *  — вручную («СКРЫТЬ»): в архиве, пока не появится покупка новее момента скрытия;
 *  — автоматически: через EXPIRED_GRACE_DAYS дней после «активно до» (до этого — «ПРОСРОЧЕНО»).
 */
export function archiveStateOf(input: ArchiveInput, now: Date, startToday: Date): ArchiveState {
  const revived =
    input.hiddenManually && !!input.archivedAt && !!input.lastPurchase && input.lastPurchase.getTime() > input.archivedAt.getTime();
  if (input.hiddenManually && !revived) {
    return { archived: true, archivedAt: input.archivedAt ?? now, hiddenManually: true };
  }
  const autoAt = input.activeUntil ? new Date(input.activeUntil.getTime() + EXPIRED_GRACE_DAYS * DAY_MS) : null;
  if (autoAt && autoAt.getTime() < startToday.getTime()) {
    return { archived: true, archivedAt: autoAt, hiddenManually: false };
  }
  return { archived: false, archivedAt: null, hiddenManually: false };
}
