'use client';

import { useState } from 'react';
import { useI18n } from '@/lib/i18n';

/**
 * Постраничный справочник «что на странице и как это связано».
 * Чтение: оглавление (клик по теме — сразу нужная страница), кнопки «Далее/Назад»,
 * контент — списками. Контент выверен по COST-FORGE_System_Logic_and_User_Guide.md.
 */
type Page = { title: string; bullets: string[]; link?: string };
type Section = { button: string; intro: string; pages: Page[] };
type PageKey = 'dash' | 'products' | 'expenses';

const CONTENT: Record<PageKey, Record<'ru' | 'en', Section>> = {
  dash: {
    ru: {
      button: 'ОПИСАНИЕ ЧАСТЕЙ',
      intro: 'Дашборд — сводка по вашим тратам. Здесь только смотрят: цифры берутся со страниц «Траты» и «Сроки».',
      pages: [
        {
          title: 'Карточки · Трата 30д / Средний чек / Топ-категория / Топ-позиция',
          bullets: [
            'Итоги за последние 30 дней по вашему журналу трат.',
            'Сумма траты фиксируется при записи — смена цены позиции прошлое не меняет.',
          ],
        },
        {
          title: '⏳ Истекает',
          bullets: [
            'Пять позиций с ближайшим сроком (≤ 7 дней) и уже просроченные.',
            'Клик по строке открывает «Сроки».',
          ],
        },
        {
          title: 'Прогноз месяца',
          bullets: ['Сколько вы потратите к концу месяца при текущем темпе, рядом — прошлый месяц для сравнения.'],
        },
        {
          title: 'Расходы по дням + Доли категорий',
          bullets: [
            'График — сколько потрачено в каждый из 30 дней.',
            'Кольцо — доли категорий: пять крупнейших и «Прочее».',
          ],
        },
        {
          title: 'Топ позиций + Последние операции',
          bullets: ['Самые дорогие позиции за период и 8 свежих трат. «Все →» открывает журнал.'],
        },
        {
          title: 'Карта трат · 16 недель',
          bullets: ['Квадрат — день, чем ярче — тем больше потрачено. Наведите курсор, чтобы увидеть сумму.'],
        },
        {
          title: 'Демо и резервные копии',
          bullets: [
            '«Демо-данные» заполняют трекер примером (видите только вы); «Очистить мои данные» удаляет ваши траты и записи в «Сроках».',
            '«Сохранить копию» — раз в день; любую копию можно восстановить или удалить.',
          ],
        },
      ],
    },
    en: {
      button: 'PARTS GUIDE',
      intro: 'The dashboard summarizes your spending. It is read-only: the numbers come from the Expenses and Expiries pages.',
      pages: [
        {
          title: 'Cards · 30d spend / Avg check / Top category / Top item',
          bullets: [
            'Totals for the last 30 days of your expense log.',
            'An expense amount is fixed when you log it — changing an item price never rewrites the past.',
          ],
        },
        {
          title: '⏳ Expiring',
          bullets: ['The five items closest to their deadline (≤ 7 days) plus expired ones.', 'Click a row to open Expiries.'],
        },
        {
          title: 'Month forecast',
          bullets: ['How much you will spend by month end at the current pace, next to last month for comparison.'],
        },
        {
          title: 'Daily spend + Category shares',
          bullets: ['The chart shows what you spent on each of the last 30 days.', 'The ring shows category shares: the top five plus "Other".'],
        },
        {
          title: 'Top items + Recent operations',
          bullets: ['Your biggest items for the period and the 8 latest expenses. "All →" opens the journal.'],
        },
        {
          title: 'Spend heatmap · 16 weeks',
          bullets: ['Each square is a day — the brighter, the more you spent. Hover to see the amount.'],
        },
        {
          title: 'Demo & backups',
          bullets: [
            '"Demo data" fills the tracker with an example only you see; "Clear my data" deletes your expenses and expiry items.',
            '"Save backup" works once a day; any backup can be restored or deleted.',
          ],
        },
      ],
    },
  },
  products: {
    ru: {
      button: 'ОПИСАНИЕ ЧАСТЕЙ',
      intro:
        '«Сроки» — контроль дат: годность еды, продление подписок, гарантии, проездные. Деньги считаются в «Тратах»; поставьте трату на контроль кнопкой «＋ В СРОКИ» или создайте запись без траты — «＋ ТОЛЬКО В СРОКИ».',
      pages: [
        {
          title: 'Вкладки · В силе / Истекает / Просрочено / Архив / Все',
          bullets: [
            'Вкладки делят карточки по сроку; «ВСЕ» — таблица всех позиций.',
            'Панель «ФИЛЬТР» — период, поиск, категория, тип и сортировка ▲/▼ для любой вкладки.',
          ],
        },
        {
          title: 'Статусы',
          bullets: [
            '◉ В СИЛЕ — до срока больше 7 дней; ◔ ИСТЕКАЕТ — 7 дней и меньше; ⚠ ПРОСРОЧЕНО — срок прошёл.',
            'Через 30 дней после срока карточка сама уходит в архив.',
          ],
        },
        {
          title: '＋ ТОЛЬКО В СРОКИ',
          bullets: [
            'Название, цена и «Активно до» — обязательны; трата не создаётся.',
            '«ТИП» и «КАТЕГОРИЯ»: впишите своё или выберите из ▾ — новые появятся только у вас.',
          ],
        },
        {
          title: 'Кнопки карточки',
          bullets: [
            '«⏱ СРОК / ПРОДЛИТЬ» меняет «Активно до»; «⊘ СКРЫТЬ» сразу убирает карточку в архив.',
            '«＋ ТРАТА» есть только у записей без покупок — повторные покупки записывайте на «Тратах».',
          ],
        },
        {
          title: 'Архив',
          bullets: [
            'Показаны записи, ушедшие в архив за последние 6 месяцев; новая покупка возвращает запись в силу.',
            '«Лимит архива» ограничивает, сколько записей хранить: самые старые удаляются, их траты остаются в журнале.',
          ],
        },
        {
          title: 'Все · Таблица',
          bullets: ['Все позиции в одной таблице: «✎» — правка строки (Enter / Esc), «✕» — удалить запись, траты останутся.'],
        },
      ],
    },
    en: {
      button: 'PARTS GUIDE',
      intro:
        'Expiries tracks dates: food best-before, subscription renewals, warranties, passes. Money is counted in Expenses; put an expense under control with "＋ TO EXPIRIES", or create an item without one via "＋ EXPIRY ONLY".',
      pages: [
        {
          title: 'Tabs · Active / Expiring / Expired / Archive / All',
          bullets: [
            'Tabs split the cards by deadline; "ALL" is a table of every item.',
            'The "FILTER" panel — period, search, category, kind and ▲/▼ sorting — works on every tab.',
          ],
        },
        {
          title: 'Statuses',
          bullets: [
            '◉ ACTIVE — more than 7 days left; ◔ EXPIRING — 7 days or less; ⚠ EXPIRED — the deadline has passed.',
            '30 days after the deadline the card moves to the archive by itself.',
          ],
        },
        {
          title: '＋ EXPIRY ONLY',
          bullets: [
            'Name, price and "Active until" are required; no expense is created.',
            '"TYPE" and "CATEGORY": type your own or pick from ▾ — new ones are visible only to you.',
          ],
        },
        {
          title: 'Card buttons',
          bullets: [
            '"⏱ DUE / EXTEND" changes "Active until"; "⊘ HIDE" moves the card to the archive right away.',
            '"＋ EXPENSE" appears only on items with no purchases — log repeat purchases on Expenses.',
          ],
        },
        {
          title: 'Archive',
          bullets: [
            'Shows items archived in the last 6 months; a new purchase brings an item back.',
            'The "Archive limit" caps how many items are kept: the oldest are deleted, their expenses stay in the journal.',
          ],
        },
        {
          title: 'All · Table',
          bullets: ['Every item in one table: "✎" edits a row (Enter / Esc), "✕" deletes the item while its expenses stay.'],
        },
      ],
    },
  },
  expenses: {
    ru: {
      button: 'ОПИСАНИЕ ЧАСТЕЙ',
      intro: 'Траты — учёт денег: журнал всех покупок. Сумма каждой траты сохраняется навсегда; за датой годности или продления можно следить, нажав «＋ В СРОКИ».',
      pages: [
        {
          title: 'Фильтр · Период · Категория · Поиск · Сортировка',
          bullets: [
            'Периоды 7Д / 30Д / 90Д / Всё, поиск по названию и заметке, сортировка ▲/▼.',
            '«Итого» — сумма строк на текущей странице.',
          ],
        },
        {
          title: 'Новая трата',
          bullets: [
            'Режим «Без привязки к срокам» — по умолчанию: укажите название и цену.',
            '«КАТЕГОРИЯ»: впишите новую или выберите из ▾; в режиме «Записать в сроки» нужна дата «Активно до».',
          ],
        },
        {
          title: 'Журнал',
          bullets: ['Новые траты сверху; значок ⛁ — трата стоит на контроле в «Сроках».'],
        },
        {
          title: 'Кнопки строки · ＋ В сроки / ⛁ / ✎ / ✕',
          bullets: [
            '«＋ В СРОКИ» ставит трату на контроль даты; «⛁» открывает её карточку в «Сроках».',
            '«✎» — правка траты, «✕» — удаление.',
          ],
        },
      ],
    },
    en: {
      button: 'PARTS GUIDE',
      intro: 'Expenses is the money log of every purchase. Each amount is kept as recorded; press "＋ TO EXPIRIES" to track a best-before or renewal date.',
      pages: [
        {
          title: 'Filter · Period · Category · Search · Sorting',
          bullets: ['Periods 7D / 30D / 90D / All, search by name and note, ▲/▼ sorting.', '"Total" sums the rows on the current page.'],
        },
        {
          title: 'New expense',
          bullets: [
            '"Expense only" mode is the default: enter a name and a price.',
            '"CATEGORY": type a new one or pick from ▾; "Log to expiries" mode needs an "Active until" date.',
          ],
        },
        {
          title: 'Journal',
          bullets: ['Newest expenses on top; the ⛁ icon means the expense is tracked in Expiries.'],
        },
        {
          title: 'Row buttons · ＋ To expiries / ⛁ / ✎ / ✕',
          bullets: ['"＋ TO EXPIRIES" puts an expense under date control; "⛁" opens its card in Expiries.', '"✎" edits the expense, "✕" deletes it.'],
        },
      ],
    },
  },
};

export function PartsGuide({ page }: { page: PageKey }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  // при открытии сразу показываем оглавление — список тем виден без лишних кликов
  const [toc, setToc] = useState(true);
  const c = CONTENT[page][locale];
  const total = c.pages.length;
  const current = c.pages[Math.min(idx, total - 1)];

  return (
    <section className="cyber-panel cyber-panel-glow p-4">
      <button
        onClick={() => {
          setOpen((v) => !v);
          setToc(true);
        }}
        aria-expanded={open}
        data-tour="parts-guide"
        className="flex w-full items-center gap-2 text-left"
      >
        <span className="font-display text-[11px] tracking-[0.25em] text-neon neon-text">
          📖 {c.button}
        </span>
        <span className="font-mono text-[10px] text-muted hidden sm:inline">{t('guide.hint')}</span>
        <span className="ml-auto font-mono text-muted">{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          {toc ? (
            <div>
              <p className="font-mono text-xs text-muted mb-3">{c.intro}</p>
              <div className="cyber-title mb-2 flex items-center gap-2">
                <span>▚ {t('guide.tocTitle')}</span>
                <span className="text-neon animate-pulse">▊</span>
              </div>
              <ol className="space-y-1">
                {c.pages.map((p, i) => (
                  <li key={i}>
                    <button
                      onClick={() => {
                        setIdx(i);
                        setToc(false);
                      }}
                      className="guide-toc-item"
                    >
                      <span className="guide-toc-num">{String(i + 1).padStart(2, '0')}</span>
                      <span className="flex-1 min-w-0">{p.title}</span>
                      <span className="guide-toc-arrow">≫</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div>
              <p className="font-mono text-xs text-muted">{c.intro}</p>
              <div
                className="mt-3 border-l-2 pl-3"
                style={{ borderColor: 'color-mix(in srgb, var(--neon) 40%, transparent)' }}
              >
                <div className="font-display text-[11px] tracking-[0.15em] text-neon neon-text">
                  ⬡ {current.title}
                </div>
                <ul className="mt-2 space-y-1.5 font-mono text-xs text-muted">
                  {current.bullets.map((b, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-neon shrink-0">▪</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                {current.link && (
                  <p className="font-mono text-[11px] text-acid mt-2">↔ {current.link}</p>
                )}
              </div>
            </div>
          )}

          {/* навигация: оглавление / назад / трек прогресса / далее */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line font-mono text-[11px]">
            {!toc && (
              <button className="cyber-btn !py-1 !px-2" onClick={() => setToc(true)}>
                {t('guide.toc')}
              </button>
            )}
            <button
              className="cyber-btn !py-1 !px-2 disabled:opacity-30"
              disabled={toc || idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
            >
              {t('guide.back')}
            </button>

            {/* трек прогресса: каждая скошенная ячейка — переход к теме */}
            <div className="flex items-center gap-1.5 mx-1" role="navigation" aria-label={t('guide.toc')}>
              {c.pages.map((p, i) => (
                <button
                  key={i}
                  className="guide-cell"
                  data-state={i === idx && !toc ? 'current' : i < idx ? 'done' : 'idle'}
                  onClick={() => {
                    setIdx(i);
                    setToc(false);
                  }}
                  title={`${String(i + 1).padStart(2, '0')} · ${p.title}`}
                  aria-label={p.title}
                />
              ))}
            </div>

            <span className="ml-auto font-display text-[11px] tracking-[0.2em] text-neon neon-text shrink-0">
              {toc
                ? `${t('guide.tocTopics')}: ${total}`
                : `${String(idx + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`}
            </span>
            <button
              className="cyber-btn-solid !py-1 !px-2 !border-acid !text-acid bg-[color-mix(in_srgb,var(--acid)_12%,transparent)]"
              onClick={() => {
                if (toc) setToc(false); // из оглавления «Далее» начинает чтение
                else setIdx((i) => Math.min(total - 1, i + 1));
              }}
            >
              {t('guide.next')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
