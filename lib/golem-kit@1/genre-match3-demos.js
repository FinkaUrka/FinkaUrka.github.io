/*
 * genre-match3-demos.js: темы стенда demo-genre-match3.html?theme=sweets|sea|space|knight. Доказывают, что фишки,
 * герой с репликами, дорога, формы поля, цели, препятствия, предел ходов или времени меняются только темой. Темы
 * такие, какие пишет агент: данные, без кода. Их же проверяют тесты (tests/golemGenreMatch3.test.mjs): каждая проходит
 * checkTheme без замечаний, бот проходит все уровни. Вместе темы показывают каждую цель и каждое препятствие.
 */
export const DEMO_THEMES = {
  // Сладости в сказочном лесу, по-русски, toon: зайка идёт к пряничному домику, желе, лёд и цепи, свой уровень сердцем.
  sweets: {
    title: 'Сладкий лес', subtitle: 'Веди зайку Пончика к пряничному домику', lang: 'ru', style: 'toon', setting: 'fantasy', music: 'adventure',
    tiles: [
      { art: 'candy', color: '#ff6fa8', name: 'Леденец' }, { art: 'donut', color: '#6ec8ff', name: 'Пончик' },
      // Свой рисунок фишки: строки пикселей и палитра (рисует Golem.px в стиле темы), с первого уровня.
      { name: 'Мармеладный мишка', color: '#9b6bff', pal: { p: '#9b6bff', l: '#c9a8ff', s: '#7445d8', e: '#2a1450', d: '#5a2d9e', w: '#ffffff' }, art: [
        '..pp....pp..', '.plpppppplp.', '.pppwppppps.', '..pwpppppp..', '..peppppes..', '..pppddpps..', '...pppppp...',
        '.pp.pppp.ss.', '.ppppppppss.', '.ppwllllpss.', '.pppllllsss.', '...plllls...', '..ppppppss..', '..ppppppss..'] },
      { art: 'heart', color: '#ff4f6d', name: 'Сердечко' }, { art: 'star', color: '#ffd23f', name: 'Звёздочка' }, { art: 'cookie', color: '#7a4a2a', name: 'Печенье' },
    ],
    hero: {
      name: 'Зайка Пончик', kind: 'hero', look: { color: '#f6d6e6', ears: 'long' },
      lines: ['Ой, сколько конфет! Соберём розовые леденцы?', 'Тропинка ведёт через мармеладную поляну.', 'Желе прилипло к дорожке, отмоем его!', 'Брр, ручей замёрз. Разобьём лёд!', 'Вишни застряли наверху, спустим их вниз.', 'Тут поле сердечком, как красиво!', 'Цепи на конфетах? Освободим их.', 'Пряничный домик уже виден, последний рывок!'],
      win: 'Ура, пряничный домик наш! Чай с печеньем за мной.', lose: 'Ничего, зайки не сдаются. Ещё разок!',
      cheers: ['Сладко!', 'Вкуснятина!', 'Ух ты!', 'Ещё конфетку!', 'Чудесно!'],
    },
    map: { levels: 8, finish: 'Пряничный домик' },
    goals: ['collect', 'score', 'jelly', 'ice', 'drop'], obstacles: ['jelly', 'ice', 'chain'], shapes: ['rect', 'heart', 'diamond', 'ring', 'hourglass'],
    limit: 'moves', drop: { art: 'cherry', name: 'вишенки' }, jelly: '#ff8ad8',
    texts: { jelly: 'Желе', ice: 'Лёд', chain: 'Карамельные цепи' },
    levels: [null, null, null, null, null, {
      goals: [{ kind: 'jelly' }], moves: 26, line: 'Тут поле сердечком, как красиво!',
      board: ['_..._..._', '..jj.jj..', '.jjjjjjj.', '.jjj.jjj.', '..jjjjj..', '_..jjj.._', '__..j..__', '___...___'],
    }],
  },
  // Сокровища моря, по-английски, anime, подводный мир: осьминог спускает сундуки, коралловые глыбы, ходы и время.
  sea: {
    title: 'Sea Treasures', subtitle: 'Help Captain Inky reach the sunken ship', lang: 'en', style: 'anime', setting: 'underwater', music: 'adventure',
    tiles: [
      { art: 'shell', color: '#ff9eb5', name: 'Shells' }, { art: 'fish', color: '#ffb347', name: 'Fish' }, { art: 'drop', color: '#4fc3ff', name: 'Bubbles' },
      { art: 'star', color: '#ffd84a', name: 'Starfish' }, { art: 'gem', color: '#5ce0b8', name: 'Sea glass' }, { art: 'orb', color: '#b58cff', name: 'Pearls' },
    ],
    hero: {
      name: 'Captain Inky', kind: 'monster', look: { color: '#ff7b8f' },
      lines: ['Ahoy! Let us gather some shells first.', 'The reef hides old chests, bring them to the sand.', 'Coral rocks block the way, smash them!', 'Quick, the tide is turning!', 'Sea foam everywhere, wash it off.', 'Chains on the treasure? Break them loose.', 'The current is strong here, hurry!', 'I can see the mast of the old ship!', 'The ship is right there, one more dive!'],
      win: 'The sunken ship is ours! Treasure for everyone.', lose: 'The sea is tricky today. Dive again!',
      cheers: ['Splash!', 'Ahoy!', 'Bubbly!', 'Shiny!', 'Yo ho!'],
    },
    map: { levels: 9, finish: 'Sunken Ship' },
    goals: ['collect', 'drop', 'crate', 'score', 'jelly'], obstacles: ['crate', 'jelly', 'chain'], shapes: ['wide', 'arch', 'cross', 'twin', 'rect', 'stairs'],
    limit: 'mix', drop: { art: 'chest', name: 'chests' }, crate: 'rock', jelly: '#7fffd4',
    texts: { crate: 'Coral rocks', jelly: 'Sea foam', chain: 'Anchor chains' },
  },
  // Кристаллы в космосе, по-португальски, neon: корабль летит к звезде-маяку, лёд, металлические контейнеры, свой уровень.
  space: {
    title: 'Cristais do Cosmos', subtitle: 'Leve a nave Lumi até o Farol Estelar', lang: 'pt', style: 'neon', setting: 'space', music: 'space',
    tiles: [
      { art: 'crystal', color: '#5ff3ff', name: 'Cristais' }, { art: 'planet', color: '#ff7ad9', name: 'Planetas' }, { art: 'bolt', color: '#ffe45c', name: 'Raios' },
      { art: 'orb', color: '#7cff6b', name: 'Orbes' }, { art: 'moon', color: '#b58cff', name: 'Luas' }, { art: 'hexagon', color: '#ff8a3d', name: 'Núcleos' },
    ],
    hero: {
      name: 'Nave Lumi', kind: 'ship', look: { color: '#5ff3ff' },
      lines: ['Motores ligados! Vamos juntar cristais.', 'Um campo de gelo cósmico, quebre tudo!', 'Contêineres de metal no caminho.', 'Ovos alienígenas! Leve-os até a base.', 'Correntes de energia prendem os núcleos.', 'Chuva de meteoros, mantenha o foco!', 'O radar mostra um setor em cruz.', 'Gelo duplo à frente, capriche!', 'Falta pouco para o Farol!', 'O Farol Estelar brilha logo ali!'],
      win: 'Chegamos ao Farol Estelar! A galáxia agradece.', lose: 'Sem combustível, vamos tentar de novo.',
      cheers: ['Incrível!', 'Brilhante!', 'Supernova!', 'Uau!', 'Em órbita!'],
    },
    map: { levels: 10, finish: 'Farol Estelar' },
    goals: ['collect', 'ice', 'crate', 'drop', 'score'], obstacles: ['ice', 'crate', 'chain'], shapes: ['diamond', 'cross', 'twin', 'wide', 'ring', 'stairs', 'tall'],
    limit: 'moves', difficulty: 'normal', drop: { art: 'egg', name: 'ovos alienígenas' }, crate: 'metal',
    texts: { ice: 'Gelo cósmico', crate: 'Contêineres', chain: 'Correntes de energia' },
    levels: [null, null, null, null, null, null, {
      goals: [{ kind: 'ice' }, { kind: 'collect', tile: 0, n: 20 }], moves: 28, line: 'O radar mostra um setor em cruz.',
      board: ['__.....__', '__.iii.__', '..i...i..', '.i..l..i.', '.i.lcl.i.', '.i..l..i.', '..i...i..', '__.iii.__', '__.....__'],
    }],
  },
  // Рыцарская тропа, по-русски, 8 бит, средневековье: рыцарь идёт к замку на время, ящики, желе, короны.
  knight: {
    title: 'Тропа рыцаря', subtitle: 'Доведи сэра Пикселя до королевского замка', lang: 'ru', style: '8bit', setting: 'medieval', music: 'medieval',
    tiles: [
      { art: 'coin', color: '#ffc83d', name: 'Монеты' }, { art: 'gem', color: '#e8344e', name: 'Рубины' }, { art: 'heart', color: '#ff7ac8', name: 'Сердца' },
      { art: 'clover', color: '#5ccf54', name: 'Клевер' }, { art: 'orb', color: '#3fa7ff', name: 'Сферы' },
    ],
    hero: {
      name: 'Сэр Пиксель', kind: 'hero', look: { color: '#c98a4b', helmet: '#bcc6d8', weapon: 'sword', ears: 'round' },
      lines: ['Вперёд, к замку! Сначала соберём монеты.', 'Обоз застрял в ящиках, разбей их!', 'Время поджимает, быстрее!', 'Болото! Отчисти тропу от тины.', 'Короны украли, спусти их вниз.', 'Замок за холмом, держись!'],
      win: 'Замок спасён! Король зовёт на пир.', lose: 'Рыцари не отступают. Ещё раз!',
      cheers: ['Ура!', 'Слава!', 'Мощно!', 'Вот это удар!'],
    },
    map: { levels: 6, finish: 'Королевский замок' },
    goals: ['collect', 'crate', 'score', 'jelly', 'drop'], obstacles: ['crate', 'jelly', 'chain'], shapes: ['rect', 'cross', 'arch', 'hourglass'],
    limit: 'mix', difficulty: 'easy', drop: { art: 'crown', name: 'короны' }, crate: 'crate', jelly: '#6fae4c',
    texts: { jelly: 'Тина', crate: 'Ящики', chain: 'Цепи' },
  },
}
