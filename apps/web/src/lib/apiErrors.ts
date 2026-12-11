/**
 * Локализация сообщений об ошибках от API. Сервер (apps/api) отвечает по-русски,
 * class-validator — по-английски. Здесь сообщение приводится к языку интерфейса:
 * точное совпадение → шаблон с параметрами → общий текст на нужном языке (оригинал уходит в лог ошибок).
 */

/** Точные серверные сообщения: RU → EN. */
const RU_EN: Record<string, string> = {
  'AI-ассистент не настроен: нет ADAPTIONLABS_API_KEY в apps/api/.env': 'The AI assistant is not configured yet (no API key on the server)',
  'AI-сервис вернул некорректный ответ': 'The AI service returned an invalid response',
  'AI-сервис вернул пустой ответ': 'The AI service returned an empty response',
  'AI-сервис недоступен, попробуйте позже': 'The AI service is unavailable, please try again later',
  'Тип не может быть пустым': 'Type cannot be empty',
  'kind не может быть пустым': 'Type cannot be empty',
  '«Активно до» должна быть корректной датой': '"Active until" must be a valid date',
  '«Активно до» не может быть раньше даты покупки': '"Active until" cannot be earlier than the purchase date',
  '«Активно до»: год должен быть между 2000 и 2100': '"Active until": the year must be between 2000 and 2100',
  'Встроенную категорию нельзя изменить или удалить': 'Built-in categories cannot be changed or deleted',
  'Встроенную тему изменять нельзя': 'Built-in themes cannot be changed',
  'Встроенную тему удалить нельзя': 'Built-in themes cannot be deleted',
  'Дата траты не может быть в будущем': 'The expense date cannot be in the future',
  'Запись не найдена': 'Record not found',
  'Категория не найдена': 'Category not found',
  'Лимит: сохранение доступно раз в день — сегодняшняя копия уже есть': "You can save once a day — today's backup already exists",
  'Название категории не может быть пустым': 'Category name cannot be empty',
  'Название позиции не может быть пустым': 'Item name cannot be empty',
  'Не передан X-Client-Id': 'Your browser session was not recognized — reload the page',
  'Не удалось определить сумму траты': 'Could not work out the expense amount',
  'Не удалось создать категорию': 'Could not create the category',
  'Неверный ключ администратора (заголовок X-Admin-Key)': 'Wrong admin key',
  'Неизвестный формат снимка': 'Unknown backup format',
  'Некорректное изображение': 'Invalid image',
  'Некорректный id пользователя': 'Invalid user id',
  'Поддерживаются изображения PNG/JPEG/WEBP': 'Only PNG, JPEG and WEBP images are supported',
  'Посетитель не определён (нет X-Client-Id)': 'Your browser session was not recognized — reload the page',
  'Последнее сообщение должно быть от пользователя': 'The last message must come from you',
  'Позиция не найдена': 'Item not found',
  'Позиция принадлежит другому пользователю': 'This item belongs to another user',
  'Слишком много запросов к ассистенту — подождите минуту': 'Too many requests to the assistant — wait a minute',
  'Снимок повреждён и не может быть восстановлен': 'The backup is damaged and cannot be restored',
  'Сумма траты слишком велика': 'The expense amount is too large',
  'Тема не найдена': 'Theme not found',
  'Трата не найдена': 'Expense not found',
  'Трата уже добавлена в «Сроки»': 'This expense is already tracked in Expiries',
  'Траты не найдены': 'No expenses found',
  'Укажите «Активно до» — дата обязательна': 'Set "Active until" — the date is required',
  'Укажите название позиции': 'Enter an item name',
  'Укажите название покупки или выберите позицию': 'Enter a purchase name or pick an item',
  'Это не ваша запись': 'This record is not yours',
};

/** Серверные сообщения с параметрами: RU-шаблон → EN. */
const RU_EN_PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Категория «(.+)» уже существует$/, (m) => `Category "${m[1]}" already exists`],
  [/^Тема «(.+)» уже существует$/, (m) => `Theme "${m[1]}" already exists`],
  [/^AI-сервис ответил (\d+)/, (m) => `The AI service responded with error ${m[1]}`],
  [/^request entity too large$/i, () => 'Request too large (413) — try a smaller receipt photo'],
];

/** Типовые сообщения class-validator (EN) → RU. */
const EN_RU_PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^(\w+) should not be empty$/, (m) => `Поле «${m[1]}» не может быть пустым`],
  [/^(\w+) must be longer than or equal to (\d+) characters$/, (m) => `Поле «${m[1]}»: не короче ${m[2]} символов`],
  [/^(\w+) must be shorter than or equal to (\d+) characters$/, (m) => `Поле «${m[1]}»: не длиннее ${m[2]} символов`],
  [/^(\w+) must not be greater than ([\d.]+)$/, (m) => `Поле «${m[1]}»: не больше ${m[2]}`],
  [/^(\w+) must not be less than ([\d.]+)$/, (m) => `Поле «${m[1]}»: не меньше ${m[2]}`],
  [/^(\w+) must be a positive number$/, (m) => `Поле «${m[1]}» должно быть положительным числом`],
  [/^(\w+) must be (?:a number|an integer number)/, (m) => `Поле «${m[1]}» должно быть числом`],
  [/^(\w+) must be a valid ISO 8601 date string$/, (m) => `Поле «${m[1]}» должно быть корректной датой`],
  [/^(\w+) must be a string$/, (m) => `Поле «${m[1]}» должно быть текстом`],
  [/^property (\w+) should not exist$/, (m) => `Лишнее поле «${m[1]}»`],
  [/^request entity too large$/i, () => 'Слишком большой запрос (413) — уменьшите фото чека'],
];

const CYR = /[А-Яа-яЁё]/;

function one(msg: string, locale: 'ru' | 'en', status?: number): string {
  const s = msg.trim();
  if (locale === 'en') {
    if (RU_EN[s]) return RU_EN[s];
    for (const [re, f] of RU_EN_PATTERNS) {
      const m = s.match(re);
      if (m) return f(m);
    }
    return CYR.test(s) ? `Request failed${status ? ` (${status})` : ''}` : s;
  }
  for (const [re, f] of EN_RU_PATTERNS) {
    const m = s.match(re);
    if (m) return f(m);
  }
  if (s === 'API unreachable') return 'Сервер недоступен — проверьте, что API запущен';
  return s;
}

/** Сообщение (или несколько через «; ») — на языке интерфейса. */
export function localizeApiError(message: string, locale: 'ru' | 'en', status?: number): string {
  if (locale === 'en' && message === 'API unreachable') return 'Server unreachable — check that the API is running';
  return message
    .split('; ')
    .map((p) => one(p, locale, status))
    .join('; ');
}
