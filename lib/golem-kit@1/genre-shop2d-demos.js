/*
 * genre-shop2d-demos.js: темы стенда demo-genre-shop2d.html?theme=<ключ>. Доказывают, что набор лавки, режим, свои
 * рецепты, гости, валюта, время суток, сложность, цвета лавки и тексты меняются только темой. Темы такие, какие пишет
 * агент: данные, без кода. Их же проверяют тесты (tests/golemGenreShop2d.test.mjs): каждая проходит checkTheme без
 * замечаний, бот играет первые минуты без ошибок. Вместе темы показывают все шесть наборов, оба режима, три языка,
 * вечер, ночь, свои рецепты и 16 бит.
 */
export const DEMO_THEMES = {
  // Бургерная: пять дней, улучшения между днями.
  burger: {
    kind: 'burger', mode: 'days', title: 'Бургерная у дороги', subtitle: 'Собирай бургеры, пока гости ждут', lang: 'ru', style: 'toon', days: 5,
    shop: { name: 'Бургер Бум' }, texts: { win: 'Лучшая бургерная района!' },
  },
  // Мастерская роботов (en): свои рецепты из деталей набора, вечер.
  robots: {
    kind: 'robots', mode: 'days', title: 'Robot Workshop', subtitle: 'Build robots to order', lang: 'en', style: 'toon', days: 4, time: 'evening',
    customers: { who: ['Man', 'Woman', 'Grandpa', 'Grandma', 'Kid', 'Girl'], patience: 'high' },
    recipes: [
      { name: 'Rover', parts: ['body', 'wheel'], price: 9 },
      { name: 'Helper bot', parts: ['body', 'head', 'wheel'], price: 14 },
      { name: 'Worker bot', parts: ['body', 'head', 'arm', 'wheel'], price: 20 },
      { name: 'Power cell', parts: ['battery'], price: 4, side: true },
    ],
    shop: { name: 'Bolt & Gear' },
  },
  // Кофейня (pt).
  cafe: {
    kind: 'coffee', mode: 'days', title: 'Café da Esquina', subtitle: 'Cafés e croissants para todos', lang: 'pt', style: 'real', days: 4, currency: 'R$',
    shop: { name: 'Café da Esquina' },
  },
  // Пиццерия: бесконечная смена на рекорд.
  pizza: {
    kind: 'pizza', mode: 'rush', title: 'Пицца-аврал', subtitle: 'Гости идут без конца', lang: 'ru', style: 'toon', lives: 3, difficulty: 'normal',
    shop: { name: 'Пицца Мама' },
  },
  // Лавка зелий ночью, 16 бит.
  potions: {
    kind: 'potions', mode: 'days', title: 'Potion Shop', subtitle: 'Brew what the heroes need', lang: 'en', style: '16bit', days: 3, time: 'night', currency: 'coins',
    customers: { who: ['Grandma', 'Man', 'Orc', 'Woman', 'Grandpa', 'Green_Blob', 'Girl'] }, shop: { name: 'The Bubbling Flask' },
  },
  // Цветочная лавка: лёгкая, свои цвета.
  flowers: {
    kind: 'flowers', mode: 'days', title: 'Цветочная лавка', subtitle: 'Собирай букеты по заказу', lang: 'ru', style: 'anime', days: 3, difficulty: 'easy',
    shop: { name: 'Ромашка', accent: '#ff7ab6' },
  },
}
