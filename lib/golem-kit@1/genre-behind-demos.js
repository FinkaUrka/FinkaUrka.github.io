/*
 * genre-behind-demos.js: темы стенда demo-genre-behind.html?theme=<ключ>. Доказывают, что трасса, транспорт,
 * соперники, уровень, герой, враги, погода, время суток, тексты и музыка меняются только темой. Темы такие,
 * какие пишет агент: данные, без кода. Их же проверяют тесты (tests/golemGenreBehind.test.mjs): каждая проходит
 * checkTheme без замечаний, бот доходит до победы. Гонка: обогнать (rally), уйти от погони (neon), на время
 * (river); платформер: собрать (sky), до выхода (castle), на время до вершины (tower).
 */
export const DEMO_THEMES = {
  // Ралли по пустыне, по-русски: багги против трёх соперников, змейка с трамплинами, пыльная буря.
  rally: {
    mode: 'race', title: 'Ралли Барханы', subtitle: 'Три круга по пескам и трамплинам', lang: 'ru', style: 'lowpoly', setting: 'desert', time: 'day', weather: 'dust', music: 'race',
    goal: { type: 'race', laps: 3, place: 1 },
    vehicle: { kind: 'truck', color: '#e8743a', name: 'Скорпион' },
    track: { shape: 'snake', size: 'medium', width: 14, hills: 0.6, ramps: 2, boosts: 2, obstacles: 0.3, surface: 'sand' },
    rivals: [{ name: 'Буран', color: '#3a8dff', kind: 'car' }, { name: 'Мираж', color: '#ffc93c', kind: 'truck' }, { name: 'Кобра', color: '#2ec4b6', kind: 'car' }],
    difficulty: 'normal', pickups: ['boost', 'coin'],
    texts: { win: 'Чемпион барханов!', lose: 'Пески победили', finish: 'Финиш' },
  },
  // Ночной неоновый город, по-английски: уйти от полиции под дождём на ховере.
  neon: {
    mode: 'race', title: 'Neon Getaway', subtitle: 'Lose the patrol in the rain', lang: 'en', style: 'neon', setting: 'cyberpunk', time: 'night', weather: 'rain', music: 'race',
    goal: { type: 'escape', laps: 2, chasers: 2, hits: 3 },
    vehicle: { kind: 'hover', color: '#ff2e93' },
    track: { shape: 'circuit', size: 'large', width: 13, hills: 0.2, ramps: 1, boosts: 3, obstacles: 0.2, surface: 'neon' },
    rivals: [{ name: 'Cab', color: '#ffe45c', kind: 'hover' }, { name: 'Van', color: '#9b6bff', kind: 'hover' }],
    chaser: { name: 'Patrol', kind: 'hover', color: '#2b3a8f', siren: true },
    pickups: ['boost', 'coin', 'repair'],
    texts: { caught: 'Busted!', escaped: 'Clean getaway!' },
  },
  // Озеро с островами на закате, по-португальски: лодка на время, отметки дают секунды.
  river: {
    mode: 'race', title: 'Regata do Pôr do Sol', subtitle: 'Cada boia de controle dá mais tempo', lang: 'pt', style: 'toon', setting: 'nature', time: 'dusk', weather: 'clear', music: 'adventure',
    goal: { type: 'time', laps: 2 },
    vehicle: { kind: 'boat', color: '#f2f6fa' },
    track: { shape: 'triangle', size: 'medium', width: 16, boosts: 3, obstacles: 0.25 },
    rivals: 0, pickups: ['boost', 'coin'],
    texts: { timeUp: 'O sol se pôs', win: 'Recorde no lago!' },
  },
  // Небесные острова, по-португальски: собрать звёзды среди облаков, утро.
  sky: {
    mode: 'platform', title: 'Ilhas do Céu', subtitle: 'Junte as estrelas entre as nuvens', lang: 'pt', style: 'toon', setting: 'fantasy', time: 'dawn', weather: 'leaves', music: 'adventure',
    goal: { type: 'collect', count: 12 },
    hero: { look: { color: '#ffb347', hair: '#5a3a2a', hairStyle: 'ponytail', cape: '#3a8dff' } },
    level: { layout: 'islands', length: 14, floor: 'clouds', block: 'grass', moving: 0.4, falling: 0.5, spikes: 0.2, foes: 0.5 },
    enemies: [{ kind: 'hopper', name: 'Geleia', look: { shape: 'blob', color: '#e85a7a' } }, { kind: 'flyer', name: 'Morcego', look: { kind: 'creature', color: '#7a5ab8', ears: 'pointy' } }],
    items: { kind: 'star', name: 'estrelas' }, lives: 4,
    texts: { allItems: 'Todas as estrelas!' },
  },
  // Замок над лавой, по-русски: до выхода через шипы, падающие плиты и рыцарей, вечер.
  castle: {
    mode: 'platform', title: 'Замок над лавой', subtitle: 'Пройди крепость и выберись наружу', lang: 'ru', style: 'lowpoly', setting: 'medieval', time: 'dusk', weather: 'clear', music: 'medieval',
    goal: { type: 'exit' },
    hero: { look: { kind: 'armored', color: '#3a6fd8', helmet: 'knight', cape: '#c73a44' } },
    level: { layout: 'zigzag', length: 16, floor: 'lava', block: 'stone', moving: 0.5, falling: 0.4, spikes: 0.7, foes: 0.6 },
    enemies: [{ kind: 'walker', name: 'Скелет', look: { kind: 'human', color: '#d8d2c4', skin: '#e9e4d8', angry: true, weapon: 'sword' } }, { kind: 'spiky', name: 'Ёж', look: { kind: 'creature', color: '#5a3a2a', ears: 'pointy', horns: true } }],
    items: { kind: 'gem', name: 'самоцветы' }, lives: 3,
    texts: { exit: 'Свобода!', fell: 'В лаву!' },
  },
  // Башня станции, по-английски: подняться на вершину по спирали за время, ночь, снег из вентиляции.
  tower: {
    mode: 'platform', title: 'Orbital Spire', subtitle: 'Climb to the beacon before the clock runs out', lang: 'en', style: 'toon', setting: 'space', time: 'night', weather: 'snow', music: 'space',
    goal: { type: 'time', time: 80 },
    hero: { look: { kind: 'armored', color: '#e8e8f0', helmet: true } },
    level: { layout: 'spiral', length: 18, floor: 'abyss', block: 'metal', moving: 0.6, falling: 0.3, spikes: 0.3, foes: 0.4 },
    enemies: [{ kind: 'walker', name: 'Droid', look: { kind: 'robot', color: '#c43b5a' } }, { kind: 'flyer', name: 'Drone', look: { kind: 'robot', color: '#3a8dff', build: 'small' } }],
    items: { kind: 'crystal', name: 'cores', color: '#5ff3ff' }, lives: 4,
    texts: { top: 'Beacon reached!', timeUp: 'Out of oxygen' },
  },
}
