/*
 * genre-crowd-demos.js: темы стенда demo-genre-crowd.html?theme=... Доказывают, что режим, форма трассы, набор
 * ворот и препятствий, враги, финал, тексты и музыка меняются только темой. Темы такие, какие пишет агент: данные,
 * без кода. musket (ru, run, мушкетёры и гвардия, мост и дорога, крепость в финале), zombie (en, defend, выжившие
 * против орды, великан), knights (pt, battle, рыцари против орков и троллей, великан), neon (ru, run, роботы в
 * неоновом городе, ущелье и развилки, цель «сохрани бойцов», великан-мех), pirates (en, run, обрыв, цель «продержи
 * рубеж», свой уровень строкой). Их же проверяют тесты (tests/golemGenreCrowd.test.mjs): каждая проходит checkTheme
 * без замечаний, бот проходит каждую до победы.
 */
export const DEMO_THEMES = {
  // Мушкетёры против гвардии кардинала, по-русски: раннер по дороге и мосту, в конце штурм крепости.
  musket: {
    mode: 'run', title: 'Мушкетёры: на штурм', subtitle: 'Веди роту через ворота к крепости кардинала', lang: 'ru', style: 'lowpoly', setting: 'medieval', music: 'medieval',
    goal: 'finish', levels: 5, track: { shape: ['road', 'bridge'], length: 'medium' },
    gates: ['+', 'x', '-', '/', 'moving'], obstacles: ['saw', 'pit', 'hammer'], bonuses: ['cannon', 'hero', 'crate'],
    squad: { name: 'Мушкетёры', unit: 'musketeer', color: '#2f5fb0', start: 5 },
    commander: { name: 'Д\'Артаньян', look: { kind: 'human', build: 'strong', color: '#2f5fb0', helmet: 'hat', cape: '#c9302c', weapon: 'sword' } },
    enemies: [{ id: 'guard', name: 'Гвардейцы', unit: 'guard', color: '#b8323a' }, { id: 'grenadier', name: 'Гренадеры', unit: 'guard', color: '#7a1f2b', power: 2, look: { kind: 'human', build: 'heavy', helmet: 'kettle', weapon: 'musket' } }],
    final: 'fortress', fortress: { name: 'Крепость кардинала' },
    texts: { win: 'Крепость взята! Один за всех!', lose: 'Рота пала', fortDown: 'Флаг над крепостью', hero: 'Д\'Артаньян с вами' },
  },
  // Выжившие держат баррикаду от орды зомби, по-английски: оборона в три полосы, в конце великан.
  zombie: {
    mode: 'defend', title: 'Last Barricade', subtitle: 'Send survivors through the gates, hold the barricade', lang: 'en', style: 'toon', setting: 'modern', music: 'horror',
    goal: 'hold', levels: 4, gates: ['+', 'x', '/'],
    squad: { name: 'Survivors', unit: 'survivor', color: '#3a8dff' },
    enemies: [{ id: 'walker', name: 'Walkers', unit: 'zombie', color: '#5b4a3a' }, { id: 'brute', name: 'Brutes', unit: 'zombie', color: '#6b1f1f', power: 2, speed: 0.8, look: { kind: 'human', build: 'heavy', skin: '#7fa860', hairStyle: 'bald' } }],
    final: 'giant', boss: { name: 'The Abomination', size: 3.2, look: { kind: 'human', build: 'heavy', skin: '#86b061', color: '#3a2a2a', hairStyle: 'bald', angry: true } },
    texts: { win: 'Dawn! The barricade held', lose: 'The horde broke through', bossDown: 'The Abomination falls', breach: 'They are at the wall!' },
  },
  // Рыцари против орков и троллей, по-португальски: бой двух войск, строй и момент атаки, король троллей.
  knights: {
    mode: 'battle', title: 'Cavaleiros contra Orcs', subtitle: 'Escolha a formação e ataque na hora certa', lang: 'pt', style: 'toon', setting: 'fantasy', music: 'epic',
    goal: 'finish', levels: 4,
    squad: { name: 'Cavaleiros', unit: 'knight', color: '#3a6fd8', start: 40 },
    enemies: [{ id: 'orc', name: 'Orcs', unit: 'orc', color: '#5a4632' }, { id: 'troll', name: 'Trolls', unit: 'orc', color: '#4a5a6a', power: 2, speed: 0.8, look: { kind: 'creature', build: 'heavy', skin: '#7a8a6a', weapon: 'axe', ears: 'pointy' } }],
    final: 'giant', boss: { name: 'Rei Troll', size: 3.4, look: { kind: 'creature', build: 'heavy', color: '#4a5a6a', skin: '#7a8a6a', ears: 'pointy', horns: true, crown: true, weapon: 'axe', angry: true } },
    texts: { win: 'O reino está salvo!', lose: 'Os orcs venceram', bossDown: 'O Rei Troll caiu', attack: 'Avante!' },
  },
  // Роботы в неоновом городе, по-русски: ущелье и развилки, сохранить бойцов, в конце мех-титан.
  neon: {
    mode: 'run', title: 'Неоновый рой', subtitle: 'Проведи отряд роботов сквозь город', lang: 'ru', style: 'neon', setting: 'cyberpunk', music: 'space',
    goal: { type: 'keep', count: 40 }, levels: 4, track: { shape: ['canyon', 'forks'], length: 'medium' },
    gates: ['+', 'x', '-', 'single'], obstacles: ['saw', 'hammer', 'wall'], bonuses: ['shield', 'cannon', 'crate'],
    squad: { name: 'Роботы', unit: 'robot', color: '#36d6ff', start: 6 },
    enemies: [{ id: 'drone', name: 'Дроны', unit: 'alien', color: '#ff3d8a' }],
    final: 'giant', boss: { name: 'Мех-титан', size: 3.4, model: [['box', '#2b2f45', [0.7, 0.75, 0.5], [0, 1.45, 0]], ['box', '#ff3d8a', [0.5, 0.12, 0.06], [0, 1.75, -0.52], null, 1], ['box', '#3a4060', [0.22, 0.6, 0.22], [-0.45, 0.6, 0]], ['box', '#3a4060', [0.22, 0.6, 0.22], [0.45, 0.6, 0]], ['cyl', '#ff3d8a', [0.18, 0.5, 0.18], [-0.95, 1.5, -0.2], [1.57, 0, 0], 0.8], ['cyl', '#ff3d8a', [0.18, 0.5, 0.18], [0.95, 1.5, -0.2], [1.57, 0, 0], 0.8], ['dome', '#36d6ff', [0.35, 0.3, 0.35], [0, 2.2, 0], null, 0.6]] },
    texts: { win: 'Город наш', lose: 'Рой рассыпался', bossDown: 'Мех-титан отключён', shield: 'Энергощит' },
  },
  // Пираты на обрыве у моря, по-английски: свой уровень строкой, рубеж в конце (продержать натиски).
  pirates: {
    mode: 'run', title: 'Cliffside Crew', subtitle: 'Grow the crew, then hold the cliff fort', lang: 'en', style: 'toon', setting: 'desert', music: 'adventure',
    goal: 'hold', levels: ['x2|+3 saw 6 +8|-2 crate pit x2|-4 hero 10', null, null], track: { shape: 'cliff', length: 'short' },
    gates: ['+', 'x', '-', 'moving'], obstacles: ['saw', 'pit', 'hammer'], bonuses: ['crate', 'hero', 'shield'],
    squad: { name: 'Crew', unit: 'survivor', color: '#2f6fd0', look: { kind: 'human', color: '#2f6fd0', helmet: 'hat', weapon: 'pistol' } },
    commander: { name: 'Captain Rook', look: { kind: 'human', build: 'strong', color: '#7a1f2b', helmet: 'hat', beard: '#3a2a1f', weapon: 'sword', cape: '#2a2a33' } },
    enemies: [{ id: 'raider', name: 'Raiders', unit: 'viking', color: '#c9302c' }],
    final: 'army',
    texts: { win: 'The cliff is ours!', lose: 'The crew is lost', hold: 'Hold the cliff fort' },
  },
}
