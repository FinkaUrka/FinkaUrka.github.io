/*
 * genre-lane2d-demos.js: темы стенда demo-genre-lane2d.html?theme=<ключ>. Доказывают, что режим, цель, дорога,
 * время суток, погода, своя машина, трафик, полиция, угон, подборы и тексты меняются только темой. Темы такие, какие
 * пишет агент: данные, без кода. Их же проверяют тесты (tests/golemGenreLane2d.test.mjs): каждая проходит checkTheme
 * без замечаний, бот играет первые минуты без ошибок. Вместе темы показывают каждую цель каждого режима, три языка,
 * ночь, дождь, снег, туман, встречку, город, лес, пустыню, берег и 16 бит.
 */
export const DEMO_THEMES = {
  // Гонка на время по шоссе через лес: три этапа, отметки дают время.
  highway: {
    mode: 'race', title: 'Шоссе на время', subtitle: 'Обгоняй трафик и успей до финиша', lang: 'ru', style: 'toon', setting: 'nature', music: 'race',
    goal: { type: 'time', distance: 2500 }, stages: 3, road: { lanes: 4, side: 'forest' }, time: 'day',
    car: { kind: 'coupe', color: '#e8412f', name: 'Красная молния' }, traffic: { density: 'normal' },
    pickups: ['nitro', 'cash'], obstacles: ['cones'], police: false,
    texts: { win: 'Ты лучший на шоссе!', cleared: 'Финиш!' },
  },
  // Уворачивайся в ночном городе под дождём, встречка даёт очки, рекорд.
  night: {
    mode: 'dodge', title: 'Night Traffic', subtitle: 'Dodge the traffic and set a record', lang: 'en', style: 'neon', setting: 'cyberpunk', music: 'hyper',
    goal: { type: 'endless' }, road: { lanes: 5, oncoming: 2, side: 'city' }, time: 'night', weather: 'rain',
    car: { kind: 'coupe', color: '#ff3d8b', name: 'Neon Ghost' }, traffic: { kinds: ['taxi', 'sedan', 'van', 'bus', 'coupe'], density: 'normal' },
    pickups: ['nitro', 'repair', 'cash'], obstacles: ['oil', 'cones'],
  },
  // Угонщик: уйти от полиции до укрытия, менять машины на ходу, заслоны.
  getaway: {
    mode: 'chase', title: 'Угонщик', subtitle: 'Уходи от полиции и меняй машины', lang: 'ru', style: 'real', setting: 'modern', music: 'race',
    goal: { type: 'escape', distance: 2200 }, stages: 3, road: { lanes: 4, side: 'city' }, time: 'dusk',
    car: { kind: 'sedan', name: 'Старый седан' }, traffic: { kinds: ['sedan', 'taxi', 'hatchback', 'suv', 'van', 'truck'] },
    police: { heat: 1, roadblocks: true }, steal: true, pickups: ['nitro', 'repair', 'fuel', 'cash'], obstacles: ['blocks'],
    texts: { safe: 'Ты в гараже. Чисто!', busted: 'Взяли с поличным!' },
  },
  // Угони N машин за этап (pt), трасса у моря.
  ladrao: {
    mode: 'chase', title: 'Ladrão de Carros', subtitle: 'Roube carros e fuja da polícia', lang: 'pt', style: 'anime', setting: 'retro', music: 'retro',
    goal: { type: 'steal', count: 3 }, stages: 2, road: { lanes: 4, side: 'coast' }, time: 'day',
    car: { kind: 'hatchback', color: '#2fb5c8' }, police: { heat: 1, roadblocks: false }, pickups: ['nitro', 'repair', 'cash'], obstacles: [],
  },
  // Продержись под полицией в пустыне, 16 бит.
  desert: {
    mode: 'chase', title: 'Desert Pursuit', lang: 'en', style: '16bit', setting: 'desert', music: 'adventure',
    goal: { type: 'survive', time: 60 }, stages: 2, road: { lanes: 3, side: 'desert' }, time: 'day', weather: 'clear',
    car: { kind: 'jeep', color: '#d9a441', name: 'Dune Jeep' }, traffic: { kinds: ['pickup', 'truck', 'jeep', 'van'], density: 'low' },
    police: { heat: 2, roadblocks: true }, steal: false, pickups: ['nitro', 'repair', 'fuel'], obstacles: ['blocks', 'oil'],
  },
  // Проедь дистанцию по зимней дороге со встречкой.
  winter: {
    mode: 'dodge', title: 'Зимняя трасса', lang: 'ru', style: 'toon', setting: 'nature', music: 'adventure',
    goal: { type: 'distance', distance: 3000 }, road: { lanes: 3, oncoming: 1, side: 'snow' }, time: 'day', weather: 'snow',
    car: { kind: 'suv', color: '#3a6fd8' }, traffic: { density: 'low', speed: 0.9 }, pickups: ['nitro', 'repair'], obstacles: ['cones'],
  },
  // Ливень: три полосы, одна встречная, плотный трафик, сумерки (самая трудная дорога, баланс 04.12).
  liven: {
    mode: 'dodge', title: 'Ливень', subtitle: 'Узкая дорога, встречка и мокрый асфальт', lang: 'ru', style: 'real', setting: 'nature', music: 'race',
    goal: { type: 'distance', distance: 2500 }, stages: 3, road: { lanes: 3, oncoming: 1, side: 'forest' }, time: 'dusk', weather: 'rain',
    car: { kind: 'hatchback', color: '#f2c230', name: 'Жёлтый жук' }, traffic: { density: 'high' }, pickups: ['nitro', 'repair', 'cash'], obstacles: ['cones'],
  },
  // Гонка по полю в тумане на дистанцию (pt).
  fog: {
    mode: 'race', title: 'Corrida na Neblina', lang: 'pt', style: 'minimal', setting: 'nature', music: 'race',
    goal: { type: 'distance', distance: 2000 }, stages: 2, road: { lanes: 4, side: 'field' }, time: 'day', weather: 'fog',
    car: { kind: 'taxi', name: 'Táxi Veloz' }, pickups: ['nitro', 'cash'], obstacles: ['cones', 'oil'], police: false,
  },
}
