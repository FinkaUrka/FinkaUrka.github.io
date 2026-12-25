/*
 * genre-side-demos.js: темы стенда demo-genre-side.html?theme=<ключ>. Доказывают, что режим, цель, форма уровней,
 * враги, босс, способности героя, оружие, вид и тексты меняются только темой. Темы такие, какие пишет агент: данные,
 * без кода. Их же проверяют тесты (tests/golemGenreSide.test.mjs): каждая проходит checkTheme без замечаний, бот
 * проходит все уровни. Вместе темы показывают каждую цель каждого режима, три языка, 8 и 16 бит, свою фигуру
 * строками (cave), рисунок look2d (dunes), свой уровень строками (jungle), свой выход, свой вид монет и грызунов (spy).
 */
export const DEMO_THEMES = {
  // Рыцарь в замке: платформер с боссом, по-русски, 16 бит.
  knight: {
    mode: 'platform', title: 'Рыцарь и Чёрная башня', subtitle: 'Пройди замок и победи Чёрного рыцаря', lang: 'ru', style: '16bit', setting: 'medieval', music: 'medieval',
    goal: { type: 'boss' }, world: { levels: 3, layout: 'mixed', hazard: 'spikes', obstacles: ['spikes', 'moving', 'falling', 'ladders', 'bricks'] },
    hero: { name: 'Сэр Брам', look: { kind: 'human', color: '#3a6fd8', helmet: 'knight', weapon: 'sword', cape: '#c73a44' }, can: ['double', 'attack'], lives: 3 },
    enemies: [
      { kind: 'walker', name: 'Скелет', look: { body: 'skeleton' } }, { kind: 'flyer', name: 'Летучая мышь', look: { body: 'bird', color: '#5a3a7a' } },
      { kind: 'charger', name: 'Вепрь', look: { body: 'beast', color: '#7a4a2a' } }, { kind: 'spiky', name: 'Ёж', look: { body: 'bug', color: '#6a5a4a' } },
    ],
    boss: { name: 'Чёрный рыцарь', look: { body: 'soldier', color: '#2a2a3a' }, moves: ['charge', 'jump', 'summon'] },
    item: { kind: 'gem', name: 'самоцветы' },
    texts: { win: 'Замок свободен!', boss: 'Чёрный рыцарь!', bossDown: 'Рыцарь повержен!' },
  },
  // Ниндзя на крышах: раннер на дистанцию, по-английски, аниме, киберпанк.
  ninja: {
    mode: 'run', title: 'Rooftop Ninja', subtitle: 'Outrun the night patrol across the rooftops', lang: 'en', style: 'anime', setting: 'cyberpunk', music: 'race',
    goal: { type: 'distance', distance: 220 }, world: { levels: 2, obstacles: ['hurdles', 'bars', 'spikes', 'springs', 'boosts'], difficulty: 'normal' },
    hero: { name: 'Kage', look: { kind: 'human', color: '#2a2440', helmet: 'mask', weapon: 'dagger' }, can: ['double', 'attack'] },
    enemies: [{ kind: 'flyer', name: 'Patrol drone', look: { body: 'drone', color: '#ff2e93' } }, { kind: 'walker', name: 'Guard bot', look: { body: 'robot', color: '#33407a' } }],
    texts: { win: 'Clean getaway!' },
  },
  // Космодесант: бег со стрельбой до босса, по-португальски, неон.
  marine: {
    mode: 'gun', title: 'Fuzileiro Estelar', subtitle: 'Abra caminho pela colmeia alienígena', lang: 'pt', style: 'neon', setting: 'space', music: 'space',
    goal: { type: 'boss' }, world: { levels: 2, hazard: 'acid' },
    hero: { name: 'Sargento Rocha', look: { kind: 'human', color: '#5ff3ff', helmet: 'space' }, can: ['shoot', 'dash'] },
    weapons: [{ type: 'blaster', name: 'Blaster' }, { type: 'plasma', name: 'Plasma' }, { type: 'launcher', name: 'Lança-foguetes' }],
    enemies: [
      { kind: 'walker', name: 'Rastejador', look: { body: 'bug', color: '#7dff3a' } }, { kind: 'flyer', name: 'Zangão', look: { body: 'drone', color: '#ff7a3d' } },
      { kind: 'shooter', name: 'Cuspidor', look: { body: 'plant', color: '#a07cff' } }, { kind: 'charger', name: 'Besouro', look: { body: 'bug', color: '#ff2e93' } },
    ],
    boss: { name: 'Rainha da Colmeia', look: { body: 'bug', color: '#c23a8a' }, moves: ['shoot', 'rain', 'summon', 'charge'] },
    texts: { win: 'A colmeia caiu!' },
  },
  // Лесная фея: платформер на сбор, по-русски, toon, острова над водой.
  fairy: {
    mode: 'platform', title: 'Фея и звёздная пыльца', subtitle: 'Собери пыльцу, чтобы лес снова засиял', lang: 'ru', style: 'toon', setting: 'fantasy', music: 'adventure',
    goal: { type: 'collect', count: 8 }, world: { levels: 3, layout: 'islands', hazard: 'water', obstacles: ['moving', 'falling', 'springs'], difficulty: 'easy' },
    hero: { name: 'Фея Лина', look: { kind: 'human', color: '#ff7ab6', hair: '#ffd23f', helmet: 'crown', weapon: 'wand' }, can: ['double', 'dash'], lives: 4 },
    enemies: [{ kind: 'walker', name: 'Слизень', look: { body: 'blob', color: '#7ad0a6' } }, { kind: 'flyer', name: 'Призрак', look: { body: 'ghost', color: '#c9b8ff' } }, { kind: 'hopper', name: 'Прыгучий гриб', look: { body: 'blob', color: '#e8453c' } }],
    item: { kind: 'star', name: 'пыльца', color: '#ffe45c' },
    texts: { win: 'Лес снова сияет!' },
  },
  // Пещера: платформер на время, по-английски, 8 бит, лава и свой герой строками.
  cave: {
    mode: 'platform', title: 'Lava Cave', subtitle: 'Get the miner out before the lava rises', lang: 'en', style: '8bit', setting: 'fantasy', music: 'retro',
    goal: { type: 'time', time: 75 }, world: { levels: 2, layout: 'caves', hazard: 'lava', obstacles: ['spikes', 'bricks', 'falling'] },
    hero: {
      name: 'Miner Joe', can: ['double', 'attack'], look: { kind: 'human', color: '#3a6fd8', helmet: 'cap', weapon: 'hammer' },
      px: {
        pal: { Y: '#ffd23f', W: '#ffffff', K: '#3a2a22', S: '#f1c39b', k: '#17121f', B: '#3a6fd8', L: '#6b4a2a', D: '#2a2331' },
        frames: [
          ['....YYYY....', '...YYYYYYW..', '...KKKKKK...', '...SSSkSS...', '...SSSSSS...', '....SSSS....', '..BBBBBBBB..', '.SBBBBBBBBS.', '.SBBBBBBBBS.', '..BBBBBBBB..', '..LLLLLLLL..', '..LLL..LLL..', '..LLL..LLL..', '..LL....LL..', '.DDD....DDD.', '.DDD....DDD.'],
          ['....YYYY....', '...YYYYYYW..', '...KKKKKK...', '...SSSkSS...', '...SSSSSS...', '....SSSS....', '..BBBBBBBB..', '.SBBBBBBBBS.', '.SBBBBBBBBS.', '..BBBBBBBB..', '..LLLLLLLL..', '...LLLLLL...', '...LL.LLL...', '...LL..LL...', '..DDD.DDD...', '..DDD..DDD..'],
        ],
      },
    },
    enemies: [{ kind: 'flyer', name: 'Bat', look: { body: 'bird', color: '#7a4a9a' } }, { kind: 'walker', name: 'Slime', look: { body: 'blob', color: '#ff7a3d' } }, { kind: 'spiky', name: 'Rock crab', look: { body: 'bug', color: '#9a8a7a' } }],
    texts: { win: 'Out of the cave!' },
  },
  // Джунгли: платформер до выхода, по-португальски, toon, башни с лианами и пружинами, первый уровень свой.
  jungle: {
    mode: 'platform', title: 'Templo da Selva', subtitle: 'Suba pelas lianas até o templo perdido', lang: 'pt', style: 'toon', setting: 'nature', music: 'adventure',
    goal: { type: 'exit' }, world: { levels: 3, layout: 'towers', hazard: 'water', obstacles: ['ladders', 'springs', 'moving', 'spikes'] },
    hero: { name: 'Tito', look: { kind: 'animal', ears: 'bear', color: '#c98a4b', accent: '#3f9b4a', weapon: 'staff' }, can: ['double', 'attack'] },
    enemies: [{ kind: 'walker', name: 'Javali', look: { body: 'beast', color: '#7a5a3a' } }, { kind: 'flyer', name: 'Arara', look: { body: 'bird', color: '#ff5a3c' } }, { kind: 'shooter', name: 'Planta', look: { body: 'plant', color: '#5ccf54' } }],
    levels: [{
      name: 'Entrada',
      rows: [
        '..................................................',
        '..................................................',
        '..................................................',
        '..........................................ooo.....',
        '.........................................=====....',
        '...................ooo.......................*.E..',
        '..................=====.................H#########',
        '........................................H#########',
        '..........o.o.............####..........H#########',
        '.........=====............####....a.....H#########',
        '..P..............T........####.....e....H#########',
        '##########...#####################################',
        '##########~~~#####################################',
        '##########~~~#####################################',
      ],
    }],
    texts: { win: 'O templo é seu!' },
  },
  // Подводный забег: раннер на сбор, по-русски, minimal.
  reef: {
    mode: 'run', title: 'Рифовый забег', subtitle: 'Собери ракушки, пока течение несёт вперёд', lang: 'ru', style: 'minimal', setting: 'underwater', music: 'adventure',
    goal: { type: 'collect', count: 10 }, world: { levels: 2, obstacles: ['hurdles', 'springs', 'boosts'], difficulty: 'easy' },
    hero: { name: 'Ныряльщица Мира', look: { kind: 'human', color: '#ff9a3c', helmet: 'space' }, can: ['double'] },
    enemies: [{ kind: 'flyer', name: 'Медуза', look: { body: 'ghost', color: '#ff7bd5' } }, { kind: 'walker', name: 'Краб', look: { body: 'bug', color: '#ff5a3c' } }],
    item: { kind: 'shell', name: 'ракушки' },
    texts: { win: 'Все ракушки собраны!' },
  },
  // Бег по дюнам без конца: по-английски, пиксель-арт, лис в виде look2d.
  dunes: {
    mode: 'run', title: 'Endless Dunes', subtitle: 'How far can the fox run?', lang: 'en', style: 'pixel', setting: 'desert', music: 'adventure',
    goal: { type: 'endless', distance: 400 }, world: { obstacles: ['hurdles', 'spikes', 'springs', 'boosts'], difficulty: 'normal' },
    hero: { name: 'Sandy', look: { kit: 'hero', kind: 'animal', ears: 'fox', color: '#e8743a' }, can: ['double'] },
    enemies: [{ kind: 'walker', name: 'Scorpion', look: { body: 'bug', color: '#b5553a' } }, { kind: 'flyer', name: 'Vulture', look: { body: 'bird', color: '#6a4a3a' } }],
  },
  // Спецназ: бег со стрельбой до вертолёта, по-русски, 32 бита, современный город.
  commando: {
    mode: 'gun', title: 'Прорыв', subtitle: 'Пробейся к вертолёту через кварталы', lang: 'ru', style: '32bit', setting: 'modern', music: 'hyper',
    goal: { type: 'exit' }, boss: false, world: { levels: 2, obstacles: ['crates', 'ladders', 'spikes'] },
    hero: { name: 'Капитан Гром', look: { kind: 'human', color: '#4a5a3a', helmet: 'cap' }, can: ['shoot'] },
    weapons: [{ type: 'rifle', name: 'Автомат' }, { type: 'shotgun', name: 'Дробовик' }],
    enemies: [{ kind: 'shooter', name: 'Наёмник', look: { body: 'soldier', color: '#6a3a3a' } }, { kind: 'charger', name: 'Пёс', look: { body: 'beast', color: '#4a3a2a' } }, { kind: 'flyer', name: 'Дрон', look: { body: 'drone', color: '#3a3f4a' } }],
    texts: { win: 'Вертолёт взлетает!' },
  },
  // Шпион на ночных улицах (по игре человека 27.11): платформер до двери, по-русски, toon, киберпанк; одна жизнь,
  // только двойной прыжок (подсказки и кнопки без удара и рывка), белая дверь выхода, монеты-сигареты своей
  // картинкой со своим именем в счёте, враги мышь и крыса.
  spy: {
    mode: 'platform', title: 'Шпион: Ночные улицы', subtitle: 'Собирай сигареты, прыгай через мышей, найди дверь', lang: 'ru', style: 'toon', setting: 'cyberpunk', music: 'horror',
    goal: { type: 'exit' }, world: { levels: 3, layout: 'mixed', hazard: 'pit', obstacles: ['ladders', 'moving', 'falling', 'crates'], exit: 'door', exitColor: '#f2f2f2' },
    hero: { name: 'Шпион', lives: 1, can: ['double'], look: { kind: 'human', color: '#2a2a3a', skin: '#f0c8a0', hair: '#222222', accent: '#1ecf8a', helmet: 'cap' } },
    enemies: [{ kind: 'walker', name: 'Мышь', look: { body: 'mouse' } }, { kind: 'walker', name: 'Серая крыса', speed: 1.4, look: { body: 'rat' } }],
    coin: {
      name: 'сигареты',
      px: { pal: { W: '#f4f1ea', O: '#e0913a', o: '#b8692a', A: '#9a9a9a', R: '#ff5a2a', g: '#c9ced8' }, frames: [['..........g.', '.........g..', 'OOWWWWWWWWAR', 'oOWWWWWWWWAR', '............']] },
    },
    texts: { intro: 'Собирай сигареты и дойди до двери!', win: 'Шпион вошёл в белую дверь... Конец.', lose: 'Мышь поймала шпиона!', cleared: 'Дверь открыта! Следующая улица', lost: 'Сначала!' },
  },
  // Мушкетёр на мосту: бег со стрельбой на число врагов, по-английски, toon, средневековье.
  musketeer: {
    mode: 'gun', title: 'Bridge Musketeer', subtitle: 'Hold the river road against the raiders', lang: 'en', style: 'toon', setting: 'medieval', music: 'epic',
    goal: { type: 'kills', count: 16 }, world: { levels: 2, hazard: 'water', obstacles: ['crates', 'ladders'] },
    hero: { name: 'Lucien', look: { kind: 'human', color: '#2a4a8a', helmet: 'band', accent: '#ffd23f', cape: '#c73a44' }, can: ['shoot', 'attack'] },
    weapons: [{ type: 'musket', name: 'Musket' }, { type: 'crossbow', name: 'Crossbow' }],
    enemies: [{ kind: 'shooter', name: 'Raider archer', look: { body: 'soldier', color: '#7a2f2f' } }, { kind: 'walker', name: 'Raider', look: { body: 'skeleton' } }, { kind: 'charger', name: 'War hound', look: { body: 'beast', color: '#5a4a3a' } }],
    texts: { win: 'The bridge holds!' },
  },
}
