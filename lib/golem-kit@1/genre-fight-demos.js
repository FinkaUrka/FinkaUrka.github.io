/*
 * genre-fight-demos.js: темы стенда demo-genre-fight.html?theme=samurai|street|robots|mages. Доказывают, что ростер,
 * приёмы, связки, арены, правила раундов и режимы меняются только темой. Темы такие, какие пишет агент: данные, без
 * кода. Их же проверяют тесты (tests/golemGenreFight.test.mjs): каждая проходит checkTheme без замечаний, бот
 * проходит турнир и выживание. Вместе: три языка, 8 и 16 бит, toon и anime, все виды приёмов и все типы бойцов.
 */
export const DEMO_THEMES = {
  // Самураи, по-русски, 16 бит: додзё, храм, бамбуковый лес, тронный зал сёгуна; турнир из четырёх боёв.
  samurai: {
    title: 'Путь самурая', subtitle: 'Пройди турнир школ и победи сёгуна', lang: 'ru', style: '16bit', setting: 'medieval', music: 'epic',
    fighters: [
      { name: 'Кэнсин', type: 'balanced', moves: ['bolt', 'uppercut', 'rush'], special: 'Удар грома', combo: { keys: ['lp', 'lp', 'hp', 'sp'], name: 'Гроза' },
        look: { color: '#e8e2d2', pants: '#3a3a5a', accent: '#c8202c', hair: '#141018', hairStyle: 'bun' }, line: 'Мой меч быстрее твоей мысли.', win: 'Честь сохранена.' },
      { name: 'Юки', type: 'rush', moves: ['shuriken', 'blink'], special: 'Метель сюрикенов', combo: { keys: ['lp', 'lk', 'hk', 'sp'], name: 'Снегопад' },
        look: { color: '#2a2f4a', pants: '#1c2036', accent: '#7fd6ff', skin: '#f3d2b5', hair: '#0e0c14', hairStyle: 'long' }, line: 'Ты меня даже не увидишь.', win: 'Тень ушла, снег остался.' },
      { name: 'Гэндзи', type: 'grappler', moves: ['charge', 'slam'], special: 'Таран горы',
        look: { color: '#7a4a2a', pants: '#4a2c18', accent: '#f2b632', skin: '#d9a07a', hairStyle: 'bald', build: 'heavy', beard: true, band: false }, line: 'Гора не уступает ветру.', win: 'Гора стоит.' },
      { name: 'Акира', type: 'zoner', moves: ['orb', 'flip'], special: 'Сфера ки', combo: ['lk', 'hp', 'sp'],
        look: { color: '#f2a33a', pants: '#8a3a1a', accent: '#ffe066', skin: '#e8b98f', hairStyle: 'bald', band: true }, line: 'Дыши. Смотри. Бей.', win: 'Путь продолжается.' },
    ],
    boss: { name: 'Сёгун Тэцу', type: 'balanced', moves: ['fireball', 'slam', 'spin'], special: 'Пламя сёгуна', hp: 1500, power: 1.2,
      look: { color: '#3a0a12', pants: '#1a0508', accent: '#ffd23f', skin: '#c98f6a', hair: '#e8e8e8', hairStyle: 'long', build: 'heavy', beard: true, band: false }, line: 'Склонись или падёшь.', win: 'Сёгунат вечен.' },
    arenas: [{ name: 'Додзё у ручья', kind: 'dojo', time: 'day' }, { name: 'Храм на холме', kind: 'temple', time: 'dusk' }, { name: 'Бамбуковая роща', kind: 'forest', time: 'night' }, { name: 'Зал сёгуна', kind: 'throne', time: 'night', light: '#ffb347' }],
    rules: { rounds: 2, time: 60, ladder: 4, survival: 5, heal: 0.3 }, modes: ['ladder', 'versus', 'survival'], difficulty: 'normal',
    texts: { fight: 'Бой!', boss: 'Сёгун', winLadder: 'Сёгун повержен, школы свободны!' },
  },
  // Уличные бойцы, по-английски, 8 бит: закат над улицей, крыша, ринг; бой до одной победы, короткие раунды.
  street: {
    title: 'Street Kings', subtitle: 'Fight your way to the top of the city', lang: 'en', style: '8bit', setting: 'retro', music: 'retro',
    fighters: [
      { name: 'Blaze', type: 'balanced', moves: ['fireball', 'uppercut'], special: 'Blaze Ball', look: { color: '#f4f1ea', pants: '#2a4a9c', accent: '#ff3b30', hair: '#2a1a10', hairStyle: 'spiky' }, line: 'Bring it on!', win: 'Too easy.' },
      { name: 'Tank', type: 'grappler', moves: ['charge', 'slam'], special: 'Bulldozer', look: { color: '#5a7a3a', pants: '#3a4a2a', accent: '#ffd23f', skin: '#b9866a', hairStyle: 'bald', build: 'heavy', beard: true, band: false }, line: 'I will fold you in half.', win: 'Stay down.' },
      { name: 'Vix', type: 'rush', moves: ['spin', 'flip'], special: 'Cyclone', combo: { keys: ['lk', 'lk', 'hk', 'sp'], name: 'Whirlwind' }, look: { color: '#ff5fa2', pants: '#2a1a3a', accent: '#5ff3ff', skin: '#f1c39b', hair: '#ffd23f', hairStyle: 'long' }, line: 'Catch me if you can.', win: 'Blink and you lose.' },
      { name: 'Volt', type: 'zoner', moves: ['bolt', 'blink'], special: 'Live Wire', look: { color: '#1c2a4a', pants: '#121a30', accent: '#ffe45c', skin: '#e0b48a', hair: '#ffe45c', hairStyle: 'spiky' }, line: 'Feel the current.', win: 'Lights out.' },
    ],
    boss: { name: 'Big Boss Rex', moves: ['orb', 'uppercut', 'charge'], special: 'Crown Breaker', hp: 1400, look: { color: '#1a1a1a', pants: '#0a0a0a', accent: '#ffd23f', skin: '#c99a7a', hair: '#e8e8e8', hairStyle: 'bald', build: 'heavy', band: false }, line: 'This city is mine.', win: 'Kneel.' },
    arenas: [{ name: 'Sunset Avenue', kind: 'street', time: 'dusk' }, { name: 'Neon Rooftop', kind: 'rooftop', time: 'night', light: '#ff3b6b' }, { name: 'Underground Ring', kind: 'ring', time: 'night' }],
    rules: { rounds: 1, time: 45, ladder: 4, survival: 8, heal: 0.2 }, modes: ['ladder', 'versus', 'survival'], difficulty: 'normal',
    texts: { fight: 'GO!', winLadder: 'You own the streets now!' },
  },
  // Роботы, по-португальски, toon, космос: два робота своим рисунком пикселями (Golem.px), лаборатория и корабль,
  // раунды без таймера, в выживании половина здоровья возвращается.
  robots: {
    title: 'Liga dos Robôs', subtitle: 'Monte o campeão de metal e vença a liga', lang: 'pt', style: 'toon', setting: 'space', music: 'space',
    fighters: [
      { name: 'Volt-9', type: 'zoner', moves: ['bolt', 'uppercut'], special: 'Descarga', combo: ['lk', 'hp', 'sp'],
        pal: { k: '#1b2233', b: '#3f8cff', w: '#e8fbff', g: '#9aa7b8', y: '#ffd23f' },
        art: ['.....kkkkkk.....', '....kbbbbbbk....', '....kbbbwwbk....', '....kbbbwwbk....', '....kbbbbbbk....', '.....kkggkk.....', '...kkbbbbbbkk...', '..kbbbbyybbbbk..', '..kbbbbyybbbbkgg', '..kbbbbbbbbbbkgg', '..kggkbbbbkggk..', '..kggkbbbbkggk..', '...kk.kkkk.kk...', '.....kbbbbk.....', '.....kbkkbk.....', '....kbbkkbbk....', '....kbbk.kbbk...', '....kggk.kggk...', '...kkkkk.kkkkk..'],
        line: 'Carga total.', win: 'Sistema vitorioso.' },
      { name: 'Ferrugem', type: 'grappler', moves: ['charge', 'slam'], special: 'Prensa', reach: 1.1,
        pal: { k: '#2a1a12', o: '#e07a2a', r: '#ff3b30', g: '#8a8f99', y: '#ffd23f' },
        art: ['.......k........', '.......y........', '.....kkkkkk.....', '....koooooook...', '....koooorrok...', '....koooooook...', '..kkkkkkkkkkkk..', '.koooooooooooook', '.koggggggggggok.', '.koggyyggyyggok.', '.koggggggggggok.', '.kooooooooooook.', '..kok.kook.kok..', '..kgk.kook.kgk..', '..kgk.kggk.kgk..', '.....kooook.....', '....kook.kook...', '....kggk.kggk...', '...kkkkk.kkkkk..'],
        line: 'Esmagar. Repetir.', win: 'Ferro não quebra.' },
      { name: 'Faísca', type: 'rush', moves: ['spin', 'shuriken'], special: 'Turbina', look: { color: '#c8d2e0', pants: '#5a6478', accent: '#ff7ad9', skin: '#aeb8c8', hairStyle: 'bald', glove: '#ff7ad9', boot: '#3a4458', band: false }, line: 'Velocidade máxima!', win: 'Rápido demais.' },
      { name: 'Nucleo', type: 'balanced', moves: ['fireball', 'flip'], special: 'Plasma', look: { color: '#2ec4b6', pants: '#1a6a64', accent: '#ffe45c', skin: '#b6c4d0', hairStyle: 'bald', glove: '#ffe45c', band: false }, line: 'Núcleo estável.', win: 'Missão cumprida.' },
    ],
    boss: { name: 'Titã Ômega', moves: ['orb', 'slam', 'spin'], special: 'Raio Ômega', hp: 1500,
      look: { color: '#3a3f4a', pants: '#22262e', accent: '#ff3b30', skin: '#8a94a4', hairStyle: 'bald', build: 'heavy', glove: '#ff3b30', band: false }, line: 'Obsoletos.', win: 'Fim da liga.' },
    arenas: [{ name: 'Laboratório Sigma', kind: 'lab', time: 'night' }, { name: 'Hangar da Nave', kind: 'ship', floor: 'metal', time: 'night', light: '#5ff3ff' }],
    rules: { rounds: 2, time: 0, ladder: 5, survival: 6, heal: 0.5 }, modes: ['ladder', 'survival', 'versus'], difficulty: 'normal',
    texts: { fight: 'Lutem!', winLadder: 'A liga é sua, campeão de metal!' },
  },
  // Маги, по-русски, anime, фэнтези: стихии, храм, лес, пещера; лёгкая сложность, три раунда до двух побед.
  mages: {
    title: 'Битва магов', subtitle: 'Стихии сходятся в Круге силы', lang: 'ru', style: 'anime', setting: 'fantasy', music: 'adventure',
    fighters: [
      { name: 'Огнеслава', type: 'balanced', moves: ['fireball', 'flip'], special: 'Огненный шар', look: { color: '#ff6a3d', pants: '#8a1a1a', accent: '#ffd23f', hair: '#ff3b30', hairStyle: 'long' }, line: 'Сгоришь в моём пламени!', win: 'Пепел к пеплу.' },
      { name: 'Громобой', type: 'zoner', moves: ['bolt', 'uppercut'], special: 'Цепная молния', look: { color: '#3a4ab0', pants: '#1a2470', accent: '#9ef0ff', hair: '#e8f4ff', hairStyle: 'spiky', beard: true }, line: 'Небо на моей стороне.', win: 'Гром отгремел.' },
      { name: 'Иней', type: 'rush', moves: ['orb', 'blink'], special: 'Ледяная сфера', combo: { keys: ['lp', 'lp', 'lk', 'sp'], name: 'Вьюга' }, look: { color: '#dff4ff', pants: '#7fb8e0', accent: '#5fd0ff', skin: '#fbe8dc', hair: '#cfe8ff', hairStyle: 'bun' }, line: 'Замри навсегда.', win: 'Холодно, правда?' },
      { name: 'Корень', type: 'grappler', moves: ['slam', 'spin'], special: 'Гнев леса', look: { color: '#4a7a2a', pants: '#2a4a18', accent: '#b8e04a', skin: '#c9a07a', hair: '#3a2a12', hairStyle: 'long', build: 'heavy', beard: true, band: false }, line: 'Лес помнит всё.', win: 'Корни глубоки.' },
      { name: 'Сумрак', type: 'zoner', moves: ['shuriken', 'charge'], special: 'Тёмные клинки', look: { color: '#2a1a3a', pants: '#140c1e', accent: '#b46cff', skin: '#d8c0e0', hair: '#0a0610', hairStyle: 'long' }, line: 'Тьма уже здесь.', win: 'Свет погас.' },
    ],
    boss: { name: 'Архимаг Велес', moves: ['orb', 'uppercut', 'blink'], special: 'Звёздная кара', hp: 1450,
      look: { color: '#5a2a8a', pants: '#2a1048', accent: '#ffe45c', skin: '#e0c0a0', hair: '#f4f1ea', hairStyle: 'long', beard: true, band: false }, line: 'Вы лишь искры передо мной.', win: 'Круг замкнулся.' },
    arenas: [{ name: 'Храм стихий', kind: 'temple', time: 'day' }, { name: 'Светлый лес', kind: 'forest', time: 'dusk' }, { name: 'Кристальная пещера', kind: 'cave', time: 'night', light: '#b46cff' }],
    rules: { rounds: 2, time: 75, ladder: 5, survival: 4, heal: 0.4 }, modes: ['ladder', 'versus', 'survival'], difficulty: 'easy',
    texts: { fight: 'Колдуй!', boss: 'Архимаг', winLadder: 'Круг силы твой!' },
  },
}
