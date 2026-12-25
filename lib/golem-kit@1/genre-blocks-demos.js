/*
 * genre-blocks-demos.js: темы стенда движка «мир из блоков» (demo-genre-blocks.html) и тестов
 * (tests/golemGenreBlocks.test.mjs). Написаны руками так, как их написал бы агент по просьбе человека: разные
 * режимы, цели, биомы, языки, стили и камера. Просьбы с прода: большая песочница с меню, музыкой и настоящим
 * игровым процессом (craft); выживание на телефон без спешки, где всё труднее (island); планета, где собирают
 * ресурсы для оружия, корабля и построек (planet). В craft, island, planet и depths добыча выпадает предметом
 * (drops: true) и мир живой (world.physics: true: песок сыплется, деревья падают, вода течёт, взрыв оставляет
 * воронку); dunes и jardim идут прежним путём: добыча сразу в рюкзак, песок висит. quarry: карьер с бочонками
 * пороха, тема про живой мир. hearth: выживание со станками (stations: верстак, печь, топоры), тёмными пещерами
 * и факелом (world.dark), меню мира с режимом и зерном (worldMenu, modes); craft тоже со станками, тёмными пещерами
 * и меню мира. wreck: просьба «только ломать и взрывать»: творчество, живой мир, дома у старта (world.houses), без цели.
 */
export const DEMO_THEMES = {
  // Большая песочница-выживание: путь от первого бревна до железа, стройка, две ночи, три алтаря.
  craft: {
    title: 'BLOCKCRAFT', subtitle: 'Большой мир из блоков: добывай, создавай, строй, переживи ночь', lang: 'ru', style: 'voxel', setting: 'nature', music: 'adventure', seed: 2026,
    mode: 'survival', modes: ['survival', 'creative'], worldMenu: true, stations: true, drops: true,
    world: { biome: ['forest', 'snow'], size: 'large', hills: 1.2, trees: 1.2, physics: true, dark: true }, time: { day: 210, night: 110 },
    goals: [
      { type: 'gather', item: 'wood', count: 8 }, { type: 'gather', item: 'pick_stone', count: 1 }, { type: 'gather', item: 'iron', count: 4 },
      { type: 'build', count: 40 }, { type: 'survive', nights: 2 }, { type: 'find', count: 3, name: 'Древний алтарь' }],
    hero: { name: 'Строитель' },
    blocks: [{ id: 'ruby', name: 'Рубиновый блок', like: 'brick', color: '#c8243a', pattern: 'crystal', glow: 0.4 }],
    recipes: [{ out: 'ruby', n: 2, in: { gem: 1, stone: 2 } }],
    mobs: [
      { id: 'zombie', name: 'Зомби', role: 'walker', model: 'Zombie' }, { id: 'spider', name: 'Паук', role: 'runner', model: 'Spider' },
      { id: 'bat', name: 'Летучая мышь', role: 'flyer', model: 'Bat' }, { id: 'slime', name: 'Взрывной слизень', role: 'bomber', model: 'Green_Spiky_Blob' },
      { id: 'ogre', name: 'Огр', role: 'brute', model: 'Orc' }],
    texts: { intro: 'Добудь дерево и сделай первые инструменты', win: 'Мир покорён', lose: 'Ночь оказалась сильнее' },
  },
  // Выживание на телефон без спешки: острова, длинный день, с каждой ночью жителей больше.
  island: {
    title: 'Остров выжившего', subtitle: 'Без спешки: строй убежище, с каждой ночью труднее', lang: 'ru', style: 'toon', setting: 'nature', seed: 31,
    mode: 'survival', drops: true, world: { biome: 'islands', size: 'medium', water: 0.8, physics: true }, time: { day: 240, night: 100 },
    goals: [{ type: 'gather', item: 'wood', count: 6 }, { type: 'build', count: 24 }, { type: 'survive', nights: 3 }],
    start: [{ item: 'apple', count: 4 }, { item: 'lamp', count: 2 }],
    balance: { hunger: 0.6, mobs: 0.8 },
    texts: { intro: 'Собери дерево и построй убежище до темноты', win: 'Ты выжил на острове', lose: 'Остров победил' },
  },
  // Другая планета: камера из-за плеча, свои блоки и предметы, плазменный клинок, части корабля.
  planet: {
    title: 'Outpost Kepler', subtitle: 'Mine the planet, craft hull plates, find the lost ship parts', lang: 'en', style: 'lowpoly', setting: 'space', music: 'space', seed: 77,
    mode: 'survival', camera: 'behind', drops: true, world: { biome: 'planet', size: 'medium', hills: 1.1, physics: true }, time: { day: 200, night: 90 },
    hero: { name: 'Pilot', look: { kind: 'armored', color: '#e8eef5', helmet: 'visor' } },
    blocks: [{ id: 'hull', name: 'Hull plate', like: 'metal', color: '#7fa8c8' }, { id: 'fuel', name: 'Fuel crystal', like: 'crystal', color: '#ff9a3a', glow: 0.8, ore: 1.5 }],
    items: [{ id: 'cell', name: 'Plasma cell', like: 'gem', color: '#5ff3ff' }, { id: 'blade', name: 'Plasma blade', like: 'sword_iron', color: '#5ff3ff' }],
    recipes: [{ out: 'hull', n: 4, in: { iron: 2 } }, { out: 'cell', n: 1, in: { fuel: 1, coal: 1 } }, { out: 'blade', n: 1, in: { cell: 1, iron: 2 } }],
    goals: [{ type: 'gather', item: 'iron', count: 4 }, { type: 'gather', item: 'blade', count: 1 }, { type: 'build', block: 'hull', count: 8 }, { type: 'find', count: 3, name: 'Ship part' }],
    mobs: [{ id: 'crawler', name: 'Crawler', role: 'runner', model: 'Alien' }, { id: 'stalker', name: 'Stalker', role: 'walker', model: 'Alien_2' }, { id: 'drone', name: 'Rogue drone', role: 'flyer', model: 'Robot_Flying' }],
    texts: { intro: 'The ship is gone. Mine iron first', win: 'The ship flies again', lose: 'The planet keeps you' },
  },
  // Творчество: всё доступно, жителей нет, полёт; цель поставить тридцать блоков.
  jardim: {
    title: 'Jardim de Blocos', subtitle: 'Modo criativo: construa o que quiser', lang: 'pt', style: 'anime', setting: 'fantasy', music: 'medieval', seed: 12,
    mode: 'creative', world: { biome: 'mushroom', size: 'small', trees: 0.7 },
    goals: [{ type: 'build', count: 30 }],
    blocks: [{ id: 'candy', name: 'Bloco doce', like: 'white', color: '#ff8ad0' }],
    texts: { intro: 'Construa o seu jardim', win: 'Que jardim lindo' },
  },
  // Подземелье под сводом: уголь, светильники, два идола.
  depths: {
    title: 'Глубины', subtitle: 'Пещера без неба: свет нужно сделать самому', lang: 'ru', style: 'voxel', setting: 'medieval', music: 'horror', seed: 404,
    mode: 'survival', drops: true, world: { biome: 'cave', size: 'medium', physics: true }, time: { day: 160, night: 90 },
    goals: [{ type: 'gather', item: 'coal', count: 4 }, { type: 'gather', item: 'lamp', count: 4 }, { type: 'find', count: 2, name: 'Забытый идол' }],
    start: [{ item: 'pick_wood', count: 1 }, { item: 'berry', count: 6 }],
    texts: { intro: 'Найди уголь и сделай светильники', win: 'Идолы найдены', lose: 'Тьма сомкнулась' },
  },
  // Карьер: живой мир. Песок и гравий сыплются, бочонки пороха рвут породу цепочкой, деревья падают, вода течёт.
  quarry: {
    title: 'Карьер', subtitle: 'Живой мир: песок сыплется, порох рвёт камень, вода течёт', lang: 'ru', style: 'voxel', setting: 'desert', music: 'adventure', seed: 815,
    mode: 'survival', drops: true, world: { biome: ['desert', 'forest'], size: 'medium', physics: true }, time: { day: 220, night: 90 },
    goals: [{ type: 'gather', item: 'gravel', count: 6 }, { type: 'gather', item: 'sand', count: 12 }, { type: 'build', count: 12 }, { type: 'survive', nights: 1 }],
    start: [{ item: 'pick_stone', count: 1 }, { item: 'keg', count: 6 }, { item: 'apple', count: 4 }],
    hero: { name: 'Подрывник' },
    texts: { intro: 'Добудь гравий и песок. Бочонки пороха помогут', win: 'Карьер покорён', lose: 'Карьер оказался сильнее' },
  },
  // Очаг: выживание со станками и тёмными пещерами. Инструменты делают у верстака, руду плавят в печи, в пещере
  // нужен факел; в главном меню плитки «Режим» и «Мир» (новый мир с зерном).
  hearth: {
    title: 'Очаг', subtitle: 'Верстак, печь и факел: обживи тёмные пещеры', lang: 'ru', style: 'voxel', setting: 'nature', music: 'adventure', seed: 1210,
    mode: 'survival', modes: ['survival', 'creative'], worldMenu: true, stations: true, drops: true, world: { biome: ['forest', 'snow'], size: 'medium', physics: true, dark: true }, time: { day: 230, night: 100 },
    goals: [
      { type: 'gather', item: 'wood', count: 6 }, { type: 'gather', item: 'pick_stone', count: 1 }, { type: 'gather', item: 'furnace', count: 1 },
      { type: 'gather', item: 'iron', count: 2 }, { type: 'build', count: 12 }, { type: 'survive', nights: 1 }],
    start: [{ item: 'apple', count: 4 }, { item: 'torch', count: 4 }],
    hero: { name: 'Поселенец' },
    texts: { intro: 'Добудь дерево и собери верстак', win: 'Очаг горит, дом стоит', lose: 'Очаг погас' },
  },
  // Ломать и взрывать: творчество (бесконечные блоки и бочонки), живой мир, шесть домов у старта, пологие холмы.
  wreck: {
    title: 'Blast Yard', subtitle: 'Knock it down: kegs, falling sand, houses to wreck', lang: 'en', style: 'voxel', setting: 'nature', music: 'adventure', seed: 4242,
    mode: 'creative', worldMenu: true, goals: 'sandbox', mobs: false,
    world: { biome: ['forest', 'desert'], size: 'medium', hills: 0.4, physics: true, houses: 6 },
    texts: { intro: 'Put the keg from slot 1 by a house, use it again, step back' },
  },
  // Песочница без цели и без ночных жителей: пустыня в стиле 8 бит.
  dunes: {
    title: 'Dune Sandbox', subtitle: 'No goals, no enemies: dig and build', lang: 'en', style: '8bit', setting: 'desert', seed: 5,
    mode: 'survival', world: { biome: 'desert', size: 'small' }, goals: 'sandbox', mobs: false,
    start: [{ item: 'planks', count: 32 }, { item: 'glass', count: 16 }, { item: 'pick_stone', count: 1 }],
  },
}
