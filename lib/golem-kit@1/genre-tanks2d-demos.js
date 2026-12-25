/*
 * genre-tanks2d-demos.js: темы стенда demo-genre-tanks2d.html?theme=<ключ>. Доказывают, что режим, цель, арена, туман,
 * рикошет, двое игроков, время суток, погода, свой танк, враги, подборы и тексты меняются только темой. Темы такие,
 * какие пишет агент: данные, без кода. Их же проверяют тесты (tests/golemGenreTanks2d.test.mjs): каждая проходит
 * checkTheme без замечаний, бот играет первые минуты без ошибок. Вместе темы показывают все четыре режима, три языка,
 * ночь, сумерки, снег, пыль, туман войны, рикошет, двоих на одной клавиатуре, малую и большую арену и 16 бит.
 */
export const DEMO_THEMES = {
  // Бой волнами на лесной арене: три этапа, босс в конце второго и третьего.
  classic: {
    mode: 'battle', title: 'Танковый рубеж', subtitle: 'Отбей волны вражеских танков', lang: 'ru', style: 'toon', setting: 'nature', music: 'epic',
    goal: { waves: 3 }, stages: 3, arena: { size: 'medium', cover: 'normal', ground: 'grass', water: true, bushes: true },
    tank: { color: '#5d7f3a', name: 'Зелёный тигр' }, enemies: { kinds: ['light', 'medium', 'heavy'], boss: true },
    pickups: ['repair', 'shield', 'rapid', 'power', 'speed'], time: 'day',
    texts: { win: 'Рубеж удержан!', cleared: 'Все волны отбиты' },
  },
  // Туман войны ночью в городе, снаряды отскакивают от стали.
  fog: {
    mode: 'battle', title: 'Tanks in the Fog', subtitle: 'You only see what is near you', lang: 'en', style: 'real', setting: 'modern', music: 'epic',
    goal: { waves: 3 }, stages: 2, arena: { size: 'medium', cover: 'high', ground: 'asphalt', steel: true, bushes: false, water: false },
    fog: { radius: 5 }, ricochet: true, time: 'night', tank: { color: '#6f7f4a', name: 'Night Owl' },
    enemies: { kinds: ['light', 'medium'], count: 4 }, pickups: ['repair', 'shield', 'rapid'],
  },
  // Защита штаба в пустыне (pt): враги идут на штаб, марево.
  defesa: {
    mode: 'defend', title: 'Defesa do QG', subtitle: 'Não deixe o inimigo destruir o seu QG', lang: 'pt', style: 'anime', setting: 'desert', music: 'adventure',
    goal: { waves: 3 }, stages: 2, arena: { size: 'medium', ground: 'sand', water: false, bushes: false }, weather: 'dust',
    tank: { color: '#c49a52', name: 'Escorpião' }, enemies: { kinds: ['light', 'medium', 'heavy'], color: '#7d5a3a' },
    pickups: ['repair', 'shield', 'power'], texts: { baseLost: 'O QG caiu!', hqHit: 'O QG está sob ataque!' },
  },
  // Штурм вражеского штаба, 16 бит.
  assault: {
    mode: 'assault', title: 'Iron Assault', subtitle: 'Break through and destroy the enemy HQ', lang: 'en', style: '16bit', setting: 'retro', music: 'retro',
    goal: { hq: 8 }, stages: 2, arena: { size: 'medium', cover: 'high', ground: 'dirt', steel: true },
    tank: { color: '#d8b23a', name: 'Golden Ram', lives: 4 }, enemies: { kinds: ['medium', 'heavy'], count: 4 }, pickups: ['repair', 'power', 'speed'],
  },
  // Дуэль вдвоём на одной клавиатуре, снег, рикошет.
  duel: {
    mode: 'duel', title: 'Танк на танк', subtitle: 'Двое на одной клавиатуре', lang: 'ru', style: 'toon', setting: 'nature', music: 'hyper',
    goal: { rounds: 3 }, players: 2, arena: { size: 'small', cover: 'high', ground: 'snow', water: false, bushes: true },
    ricochet: true, weather: 'snow', tank: { color: '#3f6fb4', name: 'Синий' }, tank2: { color: '#c8402f', name: 'Красный' },
    pickups: ['shield', 'rapid', 'power'],
  },
  // Вдвоём против волн на большой арене, неон.
  coop: {
    mode: 'battle', title: 'Neon Tanks Co-op', subtitle: 'Two players, one keyboard', lang: 'en', style: 'neon', setting: 'cyberpunk', music: 'hyper',
    goal: { waves: 4 }, stages: 2, players: 2, arena: { size: 'large', cover: 'normal', ground: 'asphalt', steel: true },
    tank: { color: '#2fd5ff', name: 'Cyan' }, tank2: { color: '#ffd23d', name: 'Gold' }, enemies: { color: '#ff3d8b', boss: true },
    pickups: ['repair', 'shield', 'rapid', 'power', 'speed'], difficulty: 'normal',
  },
  // Зимняя оборона в сумерках, малая арена.
  zima: {
    mode: 'defend', title: 'Зимняя застава', lang: 'ru', style: 'minimal', setting: 'nature', music: 'adventure',
    goal: { waves: 4 }, stages: 1, arena: { size: 'small', ground: 'snow', cover: 'normal' }, time: 'dusk', weather: 'snow',
    tank: { color: '#e8eef4', name: 'Белый медведь' }, enemies: { kinds: ['light', 'medium'] }, pickups: ['repair', 'rapid'], difficulty: 'easy',
  },
}
