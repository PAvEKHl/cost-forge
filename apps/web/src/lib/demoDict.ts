/**
 * Словарь демо-данных: имена продуктов, категорий и заметок из сида
 * (apps/api/src/admin/demo-data.ts). Используется для отображения на EN:
 * данные в БД хранятся как введены (RU), но узнаваемые демо-строки
 * переводятся на лету при рендере. Свои записи пользователя не трогаются.
 */
export const DEMO_RU_EN: Record<string, string> = {
  // категории
  'Электроника': 'Electronics',
  'Продукты': 'Groceries',
  'Транспорт': 'Transport',
  'Железо': 'Hardware',
  'Софт и подписки': 'Software & subscriptions',
  'Быт': 'Household',
  // продукты
  'Монитор 27" 4K IPS': '27" 4K IPS monitor',
  'Клавиатура механическая': 'Mechanical keyboard',
  'Кофе в зёрнах 1кг': 'Coffee beans 1kg',
  'Стейк лосося': 'Salmon steak',
  'Энергетик, упаковка 24шт': 'Energy drink, 24-pack',
  'Пополнение метро': 'Metro top-up',
  'Такси до офиса': 'Taxi to office',
  'Видеокарта RTX 4070': 'RTX 4070 GPU',
  'Блок питания 850W': '850W PSU',
  'СЖО 360мм': '360mm AIO cooler',
  'Подписка Figma': 'Figma subscription',
  'Фильтр для воды': 'Water filter',
  // демо-набор v2 (повседневные покупки)
  'Гречка 900 г': 'Buckwheat 900 g',
  'Картошка 5 кг': 'Potatoes 5 kg',
  'Молоко 3,2% 1 л': 'Milk 3.2% 1 L',
  'Хлеб бородинский': 'Borodinsky rye bread',
  'Яйца 10 шт': 'Eggs, 10 pcs',
  'Йогурт натуральный': 'Plain yogurt',
  'Сыр Российский': 'Rossiysky cheese',
  'Батарейки AA, 4 шт': 'AA batteries, 4-pack',
  'SSD 2TB NVMe': 'SSD 2TB NVMe',
  'JetBrains All Products': 'JetBrains All Products',
  // заметки демо-трат
  'по карте *4271': 'card *4271',
  'кэшбэк 5%': '5% cashback',
  'закупка на неделю': 'weekly restock',
  'для сборки': 'for the build',
  'срочно': 'urgent',
  'Хлеб свежий': 'Fresh bread',
  'Молоко 2,5%': 'Milk 2.5%',
};
