/*
 * genre-builder-demos.js: темы стенда demo-genre-builder.html?theme=<ключ>. 3D: sea, village, mars; 2D (view: '2d',
 * Дима 26.11.2026): farm (ферма в 16 битах, по-русски, свой курятник и лисы пикселями), river (город у реки в toon,
 * по-английски), moon (база на Луне в 8 битах, по-португальски). Доказывают, что карта, постройки, ресурсы,
 * события, тексты, музыка и вид меняются только темой. Темы такие, какие пишет агент: данные, без кода. Их же
 * проверяют тесты (tests/golemGenreBuilder.test.mjs): каждая проходит checkTheme без замечаний, бот доходит до целей.
 */
export const DEMOS_2D = ['farm', 'river', 'moon']
export const DEMO_THEMES = {
  // Город у моря, по-русски: рыба кормит дома, электростанция даёт свет, шторм бьёт с моря.
  sea: {
    title: 'Город у моря', subtitle: 'Построй курорт, который не боится штормов', lang: 'ru', style: 'toon', setting: 'modern', music: 'adventure',
    map: { size: 'medium', water: 'south', trees: 0.06, rocks: 0.03 },
    resources: [
      { id: 'money', name: 'Монеты', icon: '🪙', start: 320 },
      { id: 'fish', name: 'Рыба', icon: '🐟', start: 12 },
      { id: 'power', name: 'Энергия', icon: '⚡', flow: true },
    ],
    buildings: [
      { id: 'road', name: 'Дорога', role: 'road', cost: { money: 5 } },
      { id: 'hall', name: 'Ратуша', role: 'hall', model: 'hall', pop: 8, makes: { money: 6 } },
      { id: 'house', name: 'Дом', role: 'house', model: 'house', cost: { money: 35 }, pop: 5, makes: { money: 3 }, uses: { fish: 1 }, needs: { power: 1 }, roof: '#d9534a' },
      { id: 'pier', name: 'Причал', role: 'work', model: 'dock', place: 'coast', cost: { money: 50 }, jobs: 2, makes: { fish: 5 } },
      { id: 'plant', name: 'Электростанция', role: 'power', model: 'plant', cost: { money: 90 }, jobs: 2, makes: { power: 10 } },
      { id: 'cafe', name: 'Кафе', role: 'work', model: 'market', cost: { money: 80 }, jobs: 2, makes: { money: 15 }, uses: { fish: 1 }, needs: { power: 1 }, unlock: 12, color: '#f2b84b' },
      { id: 'hotel', name: 'Гостиница', role: 'house', model: 'apartment', cost: { money: 150 }, pop: 12, makes: { money: 6 }, uses: { fish: 2 }, needs: { power: 2 }, unlock: 25, color: '#7fb8d8' },
      // Своя модель из деталей L.model (model списком): пляжный зонтик с полотенцем и мячом.
      { id: 'park', name: 'Пляж', role: 'decor', cost: { money: 40 }, joy: 2, model: [
        ['flat', '#f2d8a0', [0.86, 0.03, 0.86], [0, 0.03, 0]], ['cyl', '#f4f1ea', [0.045, 0.62, 0.045], [0, 0.62, 0]],
        ['cone', '#e8484a', [0.72, 0.24, 0.72], [0, 1.3, 0]], ['torus', '#ffffff', [0.62, 0.62, 0.2], [0, 1.12, 0], [Math.PI / 2, 0, 0]],
        ['ball', '#ffffff', [0.08, 0.08, 0.08], [0, 1.56, 0]], ['flat', '#3fa7ff', [0.24, 0.02, 0.46], [0.5, 0.07, 0.25]],
        ['ball', '#ffd23f', [0.17, 0.17, 0.17], [-0.5, 0.2, 0.45]] ] },
      { id: 'lighthouse', name: 'Маяк', role: 'defense', model: 'tower', cost: { money: 110 }, guard: 4, jobs: 1, unlock: 15, max: 3, color: '#f4f1ea', roof: '#d9534a' },
    ],
    events: [
      { type: 'order', day: 2, ask: { fish: 20 }, reward: { money: 200 }, days: 3, text: 'Торговый корабль ждёт 20 рыбы' },
      { type: 'influx', day: 4, people: 12, text: 'Летний сезон: приехали отдыхающие' },
      { type: 'disaster', kind: 'storm', day: 5, hits: 3, every: 4, text: 'Шторм идёт с моря' },
    ],
    goals: { pop: 60, money: 700, have: { lighthouse: 1 }, days: 14 },
    texts: { intro: 'Рыба, свет и уютные дома', win: 'Курорт процветает!', lose: 'Сезон закончился раньше' },
  },
  // Средневековая деревня под набегами, по-английски.
  village: {
    title: 'Ravenford', subtitle: 'Grow a village and keep the bandits out', lang: 'en', style: 'lowpoly', setting: 'medieval', music: 'medieval',
    map: { size: 'medium', water: 'east', trees: 0.14, rocks: 0.06 },
    resources: [
      { id: 'gold', name: 'Gold', icon: '🪙', start: 240 },
      { id: 'wood', name: 'Wood', icon: '🪵', start: 20 },
      { id: 'food', name: 'Food', icon: '🍞', start: 30 },
    ],
    buildings: [
      { id: 'path', name: 'Path', role: 'road', cost: { gold: 3 } },
      { id: 'keep', name: 'Keep', role: 'hall', model: 'hall', pop: 8, makes: { gold: 5 } },
      { id: 'cottage', name: 'Cottage', role: 'house', model: 'house', cost: { gold: 25, wood: 4 }, pop: 5, makes: { gold: 2 }, uses: { food: 1 } },
      { id: 'farm', name: 'Farm', role: 'work', model: 'farm', cost: { gold: 35 }, jobs: 2, makes: { food: 5 } },
      { id: 'lumber', name: 'Lumber camp', role: 'work', model: 'lumber', place: 'forest', cost: { gold: 30 }, jobs: 2, makes: { wood: 4 } },
      { id: 'quarry', name: 'Quarry', role: 'work', model: 'mine', place: 'rock', cost: { gold: 45, wood: 5 }, jobs: 3, makes: { gold: 10 } },
      { id: 'market', name: 'Market', role: 'work', model: 'market', cost: { gold: 70, wood: 10 }, jobs: 3, makes: { gold: 15 }, uses: { food: 1 }, unlock: 15 },
      { id: 'tower', name: 'Watchtower', role: 'defense', model: 'tower', cost: { gold: 50, wood: 12 }, guard: 4, jobs: 1, unlock: 8 },
      { id: 'well', name: 'Well', role: 'decor', model: 'well', cost: { gold: 20 }, joy: 1 },
      { id: 'chapel', name: 'Chapel', role: 'decor', model: 'temple', cost: { gold: 60, wood: 10 }, joy: 3, unlock: 20 },
    ],
    events: [
      { type: 'influx', day: 2, people: 8, text: 'Refugees from the hills' },
      { type: 'raid', day: 4, foes: 4, every: 3, text: 'Bandits from the forest!' },
      { type: 'order', day: 5, ask: { wood: 25 }, reward: { gold: 200 }, days: 3, text: 'The baron needs timber' },
    ],
    goals: { pop: 50, money: 400, have: { tower: 2, market: 1 }, days: 15 },
    foe: { name: 'Bandits', look: { kind: 'human', color: '#5a3b2a', helmet: 'hood', weapon: 'axe', angry: true } },
    texts: { intro: 'Wood, bread and stout walls', win: 'Ravenford stands proud', lose: 'Winter came too soon' },
  },
  // Колония на Марсе, по-португальски: лёд, кислород и энергия, метеоритные дожди.
  mars: {
    title: 'Colônia Marte', subtitle: 'Mantenha os colonos vivos no planeta vermelho', lang: 'pt', style: 'toon', setting: 'desert', era: 'future', music: 'space',
    map: { size: 'medium', water: 'none', trees: 0, rocks: 0.12, ground: '#c27a4e', sky: '#d9a982' },
    resources: [
      { id: 'credits', name: 'Créditos', icon: '💠', start: 320 },
      { id: 'ice', name: 'Gelo', icon: '🧊', start: 20 },
      { id: 'oxygen', name: 'Oxigênio', icon: '🫧', flow: true },
      { id: 'energy', name: 'Energia', icon: '⚡', flow: true },
    ],
    buildings: [
      { id: 'road', name: 'Trilha', role: 'road', cost: { credits: 5 } },
      { id: 'base', name: 'Base', role: 'hall', model: 'hall', pop: 8, makes: { credits: 6, oxygen: 6 } },
      { id: 'habitat', name: 'Habitat', role: 'house', model: 'dome', cost: { credits: 40 }, pop: 6, makes: { credits: 3 }, uses: { ice: 1 }, needs: { oxygen: 1, energy: 1 } },
      { id: 'solar', name: 'Painéis solares', role: 'power', model: 'solar', cost: { credits: 50 }, makes: { energy: 8 } },
      { id: 'drill', name: 'Broca de gelo', role: 'work', model: 'mine', place: 'rock', cost: { credits: 50 }, jobs: 2, makes: { ice: 5 }, needs: { energy: 2 } },
      { id: 'oxy', name: 'Gerador de O2', role: 'power', model: 'plant', cost: { credits: 70 }, jobs: 2, makes: { oxygen: 10 }, needs: { energy: 2 } },
      { id: 'lab', name: 'Laboratório', role: 'work', model: 'factory', cost: { credits: 90 }, jobs: 3, makes: { credits: 16 }, needs: { energy: 2 }, unlock: 14 },
      { id: 'greenhouse', name: 'Estufa', role: 'decor', model: 'greenhouse', cost: { credits: 45 }, joy: 2 },
      { id: 'shield', name: 'Escudo', role: 'defense', model: 'tower', cost: { credits: 100 }, guard: 4, jobs: 1, needs: { energy: 2 }, unlock: 12 },
    ],
    events: [
      { type: 'order', day: 3, ask: { ice: 20 }, reward: { credits: 200 }, days: 3, text: 'A nave de carga quer gelo' },
      { type: 'influx', day: 4, people: 12, text: 'Chegou uma nave com colonos' },
      { type: 'disaster', kind: 'meteor', day: 5, hits: 3, every: 4, text: 'Chuva de meteoros!' },
    ],
    goals: { pop: 55, money: 500, have: { shield: 2 }, days: 15 },
    foe: { name: 'Drones', look: { kind: 'robot', color: '#c43b5a' } },
    texts: { intro: 'Gelo, oxigênio e energia', win: 'A colônia prospera!', lose: 'Os suprimentos acabaram' },
  },
  // 2D, 16 бит, по-русски: зерно кормит дома и кур, яйца идут в пекарню, лисы крадутся к курятникам.
  farm: {
    title: 'Ферма в долине', subtitle: 'Вырасти ферму и защити кур от лис', lang: 'ru', view: '2d', style: '16bit', setting: 'nature', era: 'old', music: 'adventure',
    map: { size: 'medium', water: 'west', trees: 0.12, rocks: 0.03 },
    resources: [
      { id: 'coins', name: 'Монеты', icon: '🪙', start: 260 },
      { id: 'grain', name: 'Зерно', icon: '🌾', start: 30 },
      { id: 'eggs', name: 'Яйца', icon: '🥚', start: 4 },
    ],
    buildings: [
      { id: 'path', name: 'Тропинка', role: 'road', cost: { coins: 3 } },
      { id: 'manor', name: 'Усадьба', role: 'hall', model: 'hall', pop: 8, makes: { coins: 5 } },
      { id: 'cottage', name: 'Домик', role: 'house', model: 'house', cost: { coins: 28 }, pop: 5, makes: { coins: 2 }, uses: { grain: 1 } },
      { id: 'field', name: 'Поле', role: 'work', model: 'farm', cost: { coins: 32 }, jobs: 2, makes: { grain: 6 } },
      // Своя постройка пикселями (px, pal): красный курятник с курицей у двери.
      { id: 'coop', name: 'Курятник', role: 'work', cost: { coins: 40 }, jobs: 2, makes: { eggs: 4 }, uses: { grain: 1 }, px: [
        '......rrrr......', '....rrrrrrrr....', '..rrrrrrrrrrrr..', 'rrrrrrrrrrrrrrrr', '.wwwwwwwwwwwwww.', '.wyywwwddwwwyyw.', '.wyywwwddwwwyyw.',
        '.wwwwwwddwwwwww.', 'bbbbbbbbbbbbbbbb', '...........k....', '..........ccco..', '..........cccc..', '...........ll...'],
      pal: { r: '#b8452a', w: '#f2ead8', y: '#ffd98a', d: '#6b4a3a', b: '#8a6a4a', k: '#e8344e', c: '#ffffff', o: '#ff9a3c', l: '#e8a03c' } },
      { id: 'bakery', name: 'Пекарня', role: 'work', model: 'market', cost: { coins: 60 }, jobs: 3, makes: { coins: 15 }, uses: { eggs: 1, grain: 1 }, unlock: 12, color: '#d98a3a' },
      { id: 'mill', name: 'Мельница', role: 'work', model: 'windmill', cost: { coins: 75 }, jobs: 2, makes: { coins: 10 }, unlock: 18 },
      { id: 'well', name: 'Колодец', role: 'decor', model: 'well', cost: { coins: 20 }, joy: 1 },
      { id: 'tower', name: 'Вышка', role: 'defense', model: 'tower', cost: { coins: 55 }, guard: 4, jobs: 1, unlock: 8 },
    ],
    events: [
      { type: 'order', day: 3, ask: { eggs: 15 }, reward: { coins: 180 }, days: 3, text: 'Ярмарка ждёт 15 яиц' },
      { type: 'influx', day: 4, people: 10, text: 'Пришли работники из города' },
      { type: 'raid', day: 5, foes: 4, every: 3, text: 'Лисы крадутся к курятникам!' },
    ],
    goals: { pop: 50, money: 450, have: { tower: 2, mill: 1 }, days: 15 },
    foe: { name: 'Лисы', px: ['..o...........', '.oo...........', '.ooo........oo', 'ooko.......ooo', 'oooooooooooow.', '.wwoooooooooo.', '..ooooooooo...', '..o.o...o.o...', '..k.k...k.k...'], pal: { o: '#e8742a', w: '#ffffff', k: '#2a1a14' } },
    texts: { intro: 'Зерно, яйца и крепкие заборы', win: 'Ферма процветает!', lose: 'Зима пришла слишком рано' },
  },
  // 2D, toon, по-английски: город на берегу реки, товары с фабрик в магазины, паром у причала, половодье.
  river: {
    title: 'Riverside', subtitle: 'Grow a bright town on the river bank', lang: 'en', view: '2d', style: 'toon', setting: 'modern', music: 'adventure',
    map: { size: 'medium', water: 'east', trees: 0.07, rocks: 0.02 },
    resources: [
      { id: 'money', name: 'Money', icon: '🪙', start: 320 },
      { id: 'goods', name: 'Goods', icon: '📦', start: 20 },
      { id: 'power', name: 'Power', icon: '⚡', flow: true },
    ],
    buildings: [
      { id: 'road', name: 'Road', role: 'road', cost: { money: 5 } },
      { id: 'hall', name: 'City hall', role: 'hall', model: 'hall', pop: 8, makes: { money: 6 } },
      { id: 'house', name: 'House', role: 'house', model: 'house', cost: { money: 35 }, pop: 5, makes: { money: 3 }, needs: { power: 1 }, roof: '#3f7fc4' },
      { id: 'plant', name: 'Power plant', role: 'power', model: 'plant', cost: { money: 90 }, jobs: 2, makes: { power: 10 } },
      { id: 'factory', name: 'Factory', role: 'work', model: 'factory', cost: { money: 70 }, jobs: 3, makes: { goods: 5 }, needs: { power: 2 } },
      { id: 'shop', name: 'Shop', role: 'work', model: 'market', cost: { money: 80 }, jobs: 2, makes: { money: 16 }, uses: { goods: 2 }, unlock: 12, color: '#e8484a' },
      { id: 'ferry', name: 'Ferry pier', role: 'work', model: 'dock', place: 'coast', cost: { money: 60 }, jobs: 2, makes: { money: 9 } },
      { id: 'tower', name: 'Apartments', role: 'house', model: 'apartment', cost: { money: 140 }, pop: 12, makes: { money: 6 }, needs: { power: 2 }, unlock: 25, color: '#f2c879' },
      { id: 'park', name: 'Park', role: 'decor', model: 'park', cost: { money: 40 }, joy: 2 },
      { id: 'station', name: 'Rescue station', role: 'defense', model: 'tower', cost: { money: 90 }, guard: 4, jobs: 1, unlock: 12 },
    ],
    events: [
      { type: 'order', day: 3, ask: { goods: 20 }, reward: { money: 200 }, days: 3, text: 'A barge waits for 20 crates' },
      { type: 'influx', day: 4, people: 12, text: 'Spring fair brought new families' },
      { type: 'disaster', kind: 'flood', day: 5, hits: 3, every: 4, text: 'The river is rising!' },
    ],
    goals: { pop: 60, money: 600, have: { station: 1 }, days: 14 },
    texts: { intro: 'Power, goods and a park by the water', win: 'Riverside shines!', lose: 'The season ended too soon' },
  },
  // 2D, 8 бит, по-португальски: база на Луне, лёд из кратеров, энергия от солнца, метеоритные дожди.
  moon: {
    title: 'Base Lunar', subtitle: 'Construa uma base no lado claro da Lua', lang: 'pt', view: '2d', style: '8bit', setting: 'space', music: 'space',
    map: { size: 'medium', water: 'none', trees: 0, rocks: 0.12 },
    resources: [
      { id: 'credits', name: 'Créditos', icon: '💠', start: 320 },
      { id: 'ice', name: 'Gelo', icon: '🧊', start: 20 },
      { id: 'energy', name: 'Energia', icon: '⚡', flow: true },
    ],
    buildings: [
      { id: 'trail', name: 'Trilha', role: 'road', cost: { credits: 5 } },
      { id: 'base', name: 'Base', role: 'hall', model: 'hall', pop: 8, makes: { credits: 6 } },
      { id: 'habitat', name: 'Habitat', role: 'house', model: 'dome', cost: { credits: 40 }, pop: 6, makes: { credits: 3 }, uses: { ice: 1 }, needs: { energy: 1 } },
      { id: 'solar', name: 'Painéis', role: 'power', model: 'solar', cost: { credits: 50 }, makes: { energy: 8 } },
      { id: 'drill', name: 'Broca de gelo', role: 'work', model: 'mine', place: 'rock', cost: { credits: 50 }, jobs: 2, makes: { ice: 5 }, needs: { energy: 2 } },
      { id: 'lab', name: 'Laboratório', role: 'work', model: 'factory', cost: { credits: 90 }, jobs: 3, makes: { credits: 16 }, needs: { energy: 2 }, unlock: 14 },
      { id: 'dish', name: 'Antena', role: 'work', model: 'tower', cost: { credits: 70 }, jobs: 2, makes: { credits: 9 }, needs: { energy: 1 }, unlock: 10 },
      { id: 'garden', name: 'Estufa', role: 'decor', model: 'greenhouse', cost: { credits: 45 }, joy: 2 },
      { id: 'shield', name: 'Escudo', role: 'defense', model: 'temple', cost: { credits: 100 }, guard: 4, jobs: 1, needs: { energy: 2 }, unlock: 12 },
    ],
    events: [
      { type: 'order', day: 3, ask: { ice: 20 }, reward: { credits: 200 }, days: 3, text: 'A nave de carga quer gelo' },
      { type: 'influx', day: 4, people: 12, text: 'Chegou uma nave com colonos' },
      { type: 'disaster', kind: 'meteor', day: 5, hits: 3, every: 4, text: 'Chuva de meteoros!' },
    ],
    goals: { pop: 55, money: 500, have: { shield: 2 }, days: 15 },
    texts: { intro: 'Gelo, energia e um escudo forte', win: 'A base brilha na Lua!', lose: 'O oxigênio acabou' },
  },
}
