/*
 * genre-fps-demos.js: темы стенда demo-genre-fps.html?theme=... Доказывают, что форма уровня, цель, время суток,
 * враги, оружие, тексты и музыка меняются только темой. Темы такие, какие пишет агент: данные, без кода.
 *   mars    станция на Марсе, en, плазма, ключ-карта и выход, комнаты под крышей, ночь;
 *   mall    зомби в торговом центре, ru, продержаться, большой зал под крышей, ночь;
 *   castle  замок с арбалетом, pt, босс в логове, комнаты без крыши, закат;
 *   city    спецназ в городе, ru, зачистка, кварталы, день;
 *   temple  храм в джунглях, en, магия, защитить кристалл, пещеры без крыши, рассвет и дождь;
 *   trench  станция на дне, pt, гарпун, зачистка по своему плану строками;
 *   rig     зомби ночью на заброшенной буровой базе, ru, стиль реализм (look3d-real.js), дождь, продержаться.
 * Их же проверяют тесты (tests/golemGenreFps.test.mjs): каждая проходит checkTheme без замечаний, бот проходит
 * каждую до победы.
 * Командные темы (TEAM_DEMOS, demo-genre-fps.html?theme=tdm|domination|capture; tests/golemGenreFpsTeam.test.mjs):
 *   tdm         команда на команду 4 на 4 до 30 убийств, en, склад днём;
 *   domination  три точки, ru, развалины города на закате, свои имена союзников;
 *   capture     захват базы, pt, база в пустыне ночью, защитники возвращаются волнами.
 */
const SKELETON = [['box', '#e8e2d0', [0.22, 0.32, 0.14], [0, 1.05, 0]], ['ball', '#f1ece0', [0.2, 0.22, 0.2], [0, 1.58, 0]], ['ball', '#1a1418', [0.05, 0.05, 0.03], [-0.08, 1.6, -0.18], null, 0.6], ['ball', '#1a1418', [0.05, 0.05, 0.03], [0.08, 1.6, -0.18], null, 0.6], ['cyl', '#d8d2c0', [0.05, 0.36, 0.05], [-0.12, 0.38, 0]], ['cyl', '#d8d2c0', [0.05, 0.36, 0.05], [0.12, 0.38, 0]], ['cyl', '#d8d2c0', [0.04, 0.3, 0.04], [-0.3, 1.05, 0], [0, 0, 0.3]], ['box', '#8a8f9a', [0.04, 0.04, 0.45], [0.32, 1.0, -0.35]]]
const MITE = [['ball', '#ff8a2a', [0.45, 0.32, 0.5], [0, 0.42, 0]], ['ball', '#ffe066', [0.1, 0.1, 0.1], [-0.15, 0.6, -0.42], null, 1], ['ball', '#ffe066', [0.1, 0.1, 0.1], [0.15, 0.6, -0.42], null, 1], ['cone', '#5a2a10', [0.06, 0.25, 0.06], [-0.3, 0.2, 0.2], [0, 0, 0.8]], ['cone', '#5a2a10', [0.06, 0.25, 0.06], [0.3, 0.2, 0.2], [0, 0, -0.8]], ['cyl', '#fff2a0', [0.05, 0.12, 0.05], [0, 0.82, 0], null, 1]]
const CRYSTAL = [['cyl', '#5d6b52', [1.1, 0.3, 1.1], [0, 0.3, 0]], ['oct', '#5ff3d0', [0.55, 1.3, 0.55], [0, 1.9, 0], null, 0.8], ['oct', '#c8fff2', [0.22, 0.55, 0.22], [0.5, 1.1, 0.2], [0, 0, 0.4], 0.8], ['oct', '#c8fff2', [0.2, 0.5, 0.2], [-0.45, 1.0, -0.2], [0, 0, -0.4], 0.8]]

export const DEMO_THEMES = {
  // Буровая ночью в стиле реализм (по мотивам Lumina Zombies): мокрый асфальт, бетон, профнастил, лампы на стенах, луна в тумане.
  rig: {
    title: 'Буровая «Северная»', subtitle: 'Связь пропала три дня назад. Продержись до рассвета', lang: 'ru', style: 'real', setting: 'modern', time: 'night', weather: 'rain', music: 'horror',
    objective: { type: 'survive', time: 150 }, level: { layout: 'rooms', size: 'medium', roof: false, crates: 0.8, barrels: 0.6 },
    hero: { name: 'Вахтовик' },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'shotgun', name: 'Помповое ружьё', from: 2 }, { type: 'rifle', name: 'Автомат', from: 3 }],
    enemies: [
      { id: 'walker', name: 'Мертвец', role: 'melee', blood: '#6a0d0a', look: { model: 'Zombie' } },
      { id: 'runner', name: 'Бегун', role: 'runner', blood: '#6a0d0a', look: { model: 'Zombie', color: '#6b5a48' } },
      { id: 'spitter', name: 'Плевун', role: 'shooter', shot: 'spit', blood: '#4a6a1a', look: { model: 'Zombie', color: '#4a5a34' } },
      { id: 'brute', name: 'Громила', role: 'tank', blood: '#6a0d0a', look: { model: 'Giant' } },
    ],
    mix: { walker: 6, runner: 3, spitter: 2, brute: 1 },
    texts: { intro: 'Продержись до рассвета', win: 'Рассвет. Вертолёт уже близко', lose: 'Буровая забрала ещё одного', heal: 'Аптечка', ammoPick: 'Патроны', rush: 'Они лезут со всех сторон' },
  },
  // Станция на Марсе: ключ-карта в дальнем крыле, запертый шлюз и выход; плазма, потом дробовик и рельсотрон.
  mars: {
    title: 'Red Dust Outpost', subtitle: 'The colony went silent. Get the keycard and reach the airlock.', lang: 'en', style: 'lowpoly', setting: 'space', time: 'night', music: 'space',
    objective: { type: 'exit', name: 'Keycard' }, level: { layout: 'rooms', size: 'medium', roof: true, crates: 0.6, barrels: 0.6 },
    hero: { name: 'Ranger Cole', hp: 100, armor: 25 },
    weapons: [{ type: 'plasma', name: 'Plasma rifle' }, { type: 'shotgun', name: 'Breacher', from: 2 }, { type: 'sniper', name: 'Railgun', from: 3 }],
    enemies: [
      { id: 'crawler', name: 'Crawler', role: 'melee', blood: '#7fe0ff', look: { kind: 'creature', color: '#b8462e', ears: 'none', angry: true } },
      { id: 'trooper', name: 'Rogue trooper', role: 'shooter', shot: 'orb', look: { kind: 'robot', color: '#5a6fd8', weapon: 'blaster' } },
      { id: 'leaper', name: 'Leaper', role: 'runner', blood: '#7fe0ff', look: { kind: 'creature', build: 'slim', color: '#d8554a', ears: 'pointy', angry: true } },
      { id: 'hulk', name: 'Hulk', role: 'tank', look: { kind: 'robot', build: 'heavy', color: '#4a4f5c' } },
      { id: 'mite', name: 'Fire mite', role: 'bomber', blood: '#ff8a2a', model: MITE },
    ],
    texts: { intro: 'Find the keycard, then the airlock', win: 'Airlock open. You made it out', lose: 'Signal lost', heal: 'Med-gel', ammoPick: 'Energy cells', armorPick: 'Shield cell' },
  },
  // Зомби в торговом центре: продержаться 2 минуты в большом зале, мясник на двух третях.
  mall: {
    title: 'Мёртвый молл', subtitle: 'Двери заперты, помощь через две минуты', lang: 'ru', style: 'toon', setting: 'modern', time: 'night', music: 'horror',
    objective: { type: 'survive', time: 120 }, level: { layout: 'arena', size: 'small', roof: true, crates: 0.8, barrels: 0.7 },
    hero: { name: 'Макс' },
    weapons: [{ type: 'pistol', name: 'Пистолет' }, { type: 'shotgun', name: 'Обрез', from: 2 }, { type: 'rifle', name: 'Автомат', from: 3 }],
    enemies: [
      { id: 'walker', name: 'Ходок', role: 'melee', blood: '#5f8f2a', look: { kind: 'human', skin: '#8fbf6a', color: '#5b4a3a', pants: '#3a3f4f', hairStyle: 'bald', angry: true } },
      { id: 'spitter', name: 'Плевун', role: 'shooter', shot: 'spit', blood: '#7fbf2a', look: { kind: 'human', skin: '#9acb5a', color: '#4b5d3a', hairStyle: 'long', hair: '#4a3a2a', angry: true } },
      { id: 'runner', name: 'Бегун', role: 'runner', blood: '#5f8f2a', look: { kind: 'human', build: 'slim', skin: '#a7c77f', color: '#7a2f2f', hairStyle: 'spiky', angry: true } },
      { id: 'bloater', name: 'Толстяк', role: 'bomber', blood: '#9acb2a', look: { kind: 'human', build: 'heavy', skin: '#b5c96a', color: '#8a6a3a', hairStyle: 'bald', angry: true } },
    ],
    mix: { walker: 6, spitter: 2, runner: 2, bloater: 1 },
    boss: { name: 'Мясник', size: 2.1, blood: '#5f8f2a', look: { kind: 'human', build: 'heavy', skin: '#86b061', color: '#6b1f1f', hairStyle: 'bald', weapon: 'axe', angry: true }, minion: 'walker', moves: ['slam', 'charge', 'summon'] },
    texts: { intro: 'Продержись до прихода помощи', win: 'Вертолёт прилетел', lose: 'Молл стал твоей могилой', boss: 'Мясник проснулся', heal: 'Аптечка', ammoPick: 'Патроны', rush: 'Они ломятся со всех сторон' },
  },
  // Замок с арбалетом: путь через залы к королю-скелету, без крыши на закате.
  castle: {
    title: 'O Castelo Sombrio', subtitle: 'Atravesse as muralhas e derrote o Rei Caveira', lang: 'pt', style: 'lowpoly', setting: 'medieval', time: 'dusk', music: 'medieval',
    objective: 'boss', level: { layout: 'rooms', size: 'medium', roof: false, crates: 0.5, barrels: 0.4 },
    hero: { name: 'Besteiro' },
    weapons: [{ type: 'crossbow', name: 'Besta', reserve: 60 }, { type: 'bow', name: 'Arco longo', from: 2 }],
    enemies: [
      { id: 'skeleton', name: 'Esqueleto', role: 'melee', blood: '#e8e2d0', model: SKELETON },
      { id: 'archer', name: 'Arqueiro', role: 'shooter', shot: 'arrow', look: { kind: 'human', color: '#4f6b35', helmet: 'hood', weapon: 'bow' } },
      { id: 'wolf', name: 'Lobo sombrio', role: 'runner', blood: '#8a1f1f', look: { kind: 'creature', build: 'slim', color: '#3a3a44', ears: 'pointy', tail: 'long', angry: true } },
      { id: 'ogre', name: 'Ogro', role: 'tank', look: { kind: 'human', build: 'heavy', skin: '#8aa05a', color: '#6b5a3a', hairStyle: 'bald', weapon: 'axe', angry: true } },
    ],
    boss: { name: 'Rei Caveira', size: 2.2, blood: '#e8e2d0', look: { kind: 'armored', build: 'heavy', color: '#2a2a33', crown: true, weapon: 'axe', cape: '#5a0f1a', angry: true }, minion: 'skeleton', moves: ['volley', 'slam', 'summon', 'rain'] },
    texts: { win: 'O castelo está livre', lose: 'Você caiu nas muralhas', bossDown: 'O Rei Caveira caiu', heal: 'Ervas', ammoPick: 'Virotes' },
  },
  // Спецназ в городе: зачистить квартал днём; автомат, потом винтовка и дробовик.
  city: {
    title: 'Спецназ: Квартал', subtitle: 'Банда засела в кварталах. Зачистить всех', lang: 'ru', style: 'lowpoly', setting: 'modern', time: 'day', music: 'hyper',
    objective: 'clear', level: { layout: 'streets', size: 'medium', crates: 0.7, barrels: 0.6 },
    hero: { name: 'Сокол', armor: 50 },
    weapons: [{ type: 'rifle', name: 'Автомат' }, { type: 'sniper', name: 'Винтовка', from: 2 }, { type: 'shotgun', name: 'Дробовик', from: 3 }],
    enemies: [
      { id: 'thug', name: 'Бандит', role: 'melee', look: { kind: 'human', color: '#6b5a4a', hairStyle: 'spiky', weapon: 'axe', angry: true } },
      { id: 'gunman', name: 'Стрелок', role: 'shooter', shot: 'bullet', look: { kind: 'human', color: '#3d4a5c', helmet: 'cap', weapon: 'pistol' } },
      { id: 'maniac', name: 'Псих', role: 'runner', look: { kind: 'human', build: 'slim', color: '#a33a3a', hairStyle: 'bald', angry: true } },
      { id: 'heavy', name: 'Тяжёлый', role: 'tank', look: { kind: 'armored', build: 'heavy', color: '#2f3340', weapon: 'rifle' } },
      { id: 'bomber', name: 'Подрывник', role: 'bomber', look: { kind: 'human', build: 'heavy', color: '#c9802f', helmet: 'cap', angry: true } },
    ],
    boss: { name: 'Главарь', size: 1.8, look: { kind: 'human', build: 'heavy', color: '#2b2b33', hairStyle: 'bald', beard: true, weapon: 'rifle', angry: true }, minion: 'gunman', moves: ['volley', 'charge', 'summon'] },
    texts: { intro: 'Зачисти квартал', win: 'Квартал чист', lose: 'Бойца вынесли', boss: 'Главарь в доме', bossDown: 'Главарь взят', heal: 'Аптечка', ammoPick: 'Магазины', armorPick: 'Бронежилет' },
  },
  // Храм в джунглях: защитить кристалл от четырёх волн магией и луком, рассвет и дождь.
  temple: {
    title: 'Heart of the Jungle', subtitle: 'Shield the heart crystal until the last wave breaks', lang: 'en', style: 'toon', setting: 'fantasy', time: 'dawn', weather: 'rain', music: 'adventure',
    objective: { type: 'defend', name: 'Heart crystal', hp: 900, waves: 4, model: CRYSTAL }, level: { layout: 'caves', size: 'small', roof: false, crates: 0.4, barrels: 0.3 },
    hero: { name: 'Sage' },
    weapons: [{ type: 'magic', name: 'Ember staff' }, { type: 'bow', name: 'Hunter bow', from: 2 }],
    enemies: [
      { id: 'imp', name: 'Imp', role: 'melee', blood: '#b45cf0', look: { kind: 'creature', color: '#7a3fb0', ears: 'pointy', horns: true, angry: true } },
      { id: 'shaman', name: 'Shaman', role: 'shooter', shot: 'fire', look: { kind: 'human', color: '#2f6b4a', helmet: 'hood', weapon: 'staff' } },
      { id: 'panther', name: 'Panther', role: 'runner', look: { kind: 'creature', build: 'slim', color: '#22222a', ears: 'pointy', tail: 'long', angry: true } },
      { id: 'golem', name: 'Stone golem', role: 'tank', look: { kind: 'robot', build: 'heavy', color: '#7d7a6a' } },
    ],
    boss: { name: 'The Withered King', size: 2.2, look: { kind: 'creature', build: 'heavy', color: '#3a2a4a', horns: true, crown: true, angry: true }, minion: 'imp', moves: ['rain', 'volley', 'summon'] },
    texts: { win: 'The heart still beats', lose: 'The crystal shattered', heal: 'Healing herbs', ammoPick: 'Arrows' },
  },
  // Станция на дне: свой план уровня строками, гарпун и плазма, зачистить отсеки.
  trench: {
    title: 'Fossa Abissal', subtitle: 'Limpe os módulos da estação submarina', lang: 'pt', style: 'toon', setting: 'underwater', time: 'night', music: 'adventure',
    objective: 'clear',
    level: { roof: true, map: [
      '#####################',
      '#P..c....#......s...#',
      '#........D..c.......#',
      '#..h.....#....m.m...#',
      '####D#####......c...#',
      '#....m...####D#######',
      '#..c......b.#.....a.#',
      '#.....s.....D..u..c.#',
      '#...c...m...#.......#',
      '#######D#####...s...#',
      '#.w....m....###D#####',
      '#....c...s..#.......#',
      '#..t........D...m.h.#',
      '#.....x..b..#..s....#',
      '#####################',
    ] },
    weapons: [{ type: 'harpoon', name: 'Arpão' }, { type: 'plasma', name: 'Pulso', from: 2 }],
    enemies: [
      { id: 'crab', name: 'Caranguejo', role: 'melee', blood: '#ff8a5a', look: { kind: 'creature', color: '#e8644a', ears: 'none', angry: true } },
      { id: 'jelly', name: 'Água-viva', role: 'shooter', shot: 'orb', blood: '#c8a0ff', look: { kind: 'blob', color: '#b45cf0' } },
      { id: 'shark', name: 'Tubarão', role: 'runner', look: { kind: 'creature', color: '#6d7c90', ears: 'pointy', angry: true } },
      { id: 'turtle', name: 'Tartaruga', role: 'tank', look: { kind: 'creature', build: 'heavy', color: '#4f8a4a', shape: 'round' } },
      { id: 'urchin', name: 'Ouriço', role: 'bomber', look: { kind: 'blob', color: '#3a3f4f', horns: true } },
    ],
    boss: false,
    texts: { intro: 'Limpe todos os módulos', win: 'Estação segura', lose: 'A pressão venceu', heal: 'Kit médico', ammoPick: 'Arpões' },
  },
}

// Командные цели: союзники ведут бой сами, сторона против стороны, возвращение после гибели.
export const TEAM_DEMOS = {
  tdm: {
    title: 'Dockyard Clash', subtitle: 'Four on four. First team to 30 takedowns wins.', lang: 'en', setting: 'modern', time: 'day',
    objective: { type: 'tdm', size: 4, score: 30, time: 300, respawn: 5 }, level: { size: 'medium', crates: 0.8 },
    hero: { name: 'Vega' }, teams: { us: { name: 'Blue', color: '#4aa3ff' }, them: { name: 'Red', color: '#ff5a4a' } },
    weapons: [{ type: 'rifle', name: 'Carbine' }, { type: 'shotgun', name: 'Breacher' }],
    enemies: [{ id: 'merc', name: 'Merc', role: 'shooter', look: { kind: 'human', color: '#c8463a', helmet: 'cap', weapon: 'rifle' } }],
  },
  domination: {
    title: 'Три точки', subtitle: 'Держи больше точек дольше, чем они', lang: 'ru', setting: 'modern', time: 'dusk',
    objective: { type: 'domination', size: 4, score: 150, time: 300, respawn: 6 }, level: { size: 'medium', crates: 0.7 },
    hero: { name: 'Сокол' }, teams: { us: { name: 'Север', color: '#4aa3ff' }, them: { name: 'Юг', color: '#ff7a3a' } },
    allies: [{ name: 'Бур', weapon: 'rifle' }, { name: 'Кедр', weapon: 'shotgun' }, { name: 'Лис', weapon: 'sniper' }],
    weapons: [{ type: 'rifle', name: 'Автомат' }, { type: 'sniper', name: 'Винтовка' }],
    enemies: [{ id: 'fighter', name: 'Боец', role: 'shooter', look: { kind: 'human', color: '#a85a2a', helmet: 'visor', weapon: 'rifle' } }],
  },
  capture: {
    title: 'Base Ômega', subtitle: 'Tome o gerador antes do tempo acabar', lang: 'pt', setting: 'desert', time: 'night',
    objective: { type: 'capture', name: 'Gerador', time: 30, size: 4, wave: 10, respawn: 5 }, level: { size: 'medium', crates: 0.8 },
    hero: { name: 'Lobo' },
    weapons: [{ type: 'rifle', name: 'Fuzil' }, { type: 'shotgun', name: 'Escopeta' }],
    enemies: [{ id: 'guard', name: 'Guarda', role: 'shooter', look: { kind: 'human', color: '#4a5a3a', helmet: 'visor', weapon: 'rifle' } }],
  },
}

// Тактический командный режим (поле tactical, genre-fps-tac-theme.js): бой 5 на 5 на большой карте с домами, улицами
// и двумя точками. ?theme=tac: квартал, реализм, по-русски; ?theme=tacdepot: склады, обычный стиль, по-английски.
export const TAC_DEMOS = {
  tac: {
    title: 'Операция «Гранит»', subtitle: 'Бой 5 на 5 в городском квартале', lang: 'ru', style: 'real', setting: 'modern', time: 'day', seed: 3,
    hero: { name: 'Сокол' }, teams: { us: { name: 'Отряд', color: '#3b82f6' }, them: { name: 'Банда', color: '#ef4444' } },
    tactical: { mode: 'bomb', map: 'town', rounds: 8 },
  },
  tacdepot: {
    title: 'Depot Raid', subtitle: 'Five on five among the warehouses', lang: 'en', setting: 'modern', time: 'day', seed: 5,
    hero: { name: 'Vega' }, teams: { us: { name: 'Rangers', color: '#2f9e6b' }, them: { name: 'Raiders', color: '#e08a2a' } },
    tactical: { mode: 'hold', map: 'depot', score: 150 },
  },
  // Раунды с зарядом за защиту на складах, короткий матч до 5 побед.
  tacdef: {
    title: 'Склады: оборона', subtitle: 'Не дайте установить заряд', lang: 'ru', style: 'real', setting: 'modern', time: 'dusk', seed: 7,
    hero: { name: 'Кедр' }, teams: { us: { name: 'Охрана', color: '#2f9e6b' }, them: { name: 'Налётчики', color: '#e08a2a' } },
    tactical: { mode: 'bomb', map: 'depot', side: 'defend', rounds: 5 },
  },
  // Удержание трёх точек (A, центр, B) в квартале; после гибели выбор любого ствола каталога.
  tachold: {
    title: 'Квартал: удержание', subtitle: 'Держите точки A, центр и B', lang: 'ru', style: 'real', setting: 'modern', time: 'day', seed: 4,
    hero: { name: 'Север' }, teams: { us: { name: 'Отряд', color: '#3b82f6' }, them: { name: 'Банда', color: '#ef4444' } },
    tactical: { mode: 'hold', map: 'town', score: 150 },
  },
}
