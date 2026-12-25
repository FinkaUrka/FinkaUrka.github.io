/*
 * genre-blocks-data.js: таблицы движка «мир из блоков» (genre-blocks.js): блоки, предметы, рецепты, биомы, имена
 * на трёх языках. Без three и DOM: тесты гоняют на голом node (tests/golemGenreBlocks.test.mjs).
 *
 * Блок: номер в мире (Uint8) и ключ. Поля: solid (твёрдый для ходьбы), see (0 непрозрачный, 1 вырез: листва,
 * 2 жидкость, 3 растение крестом, 4 стекло), hard (секунд рукой; 0 сразу, -1 не ломается), mat (rock soil wood
 * leaf soft metal: что ускоряет кирка и каким звуком отзывается), tier (какая кирка нужна: 0 рука, 1 дерево,
 * 2 камень, 3 железо), drop (что падает: ключ предмета, '' ничего; без поля сам блок), step (звук шага), tiles
 * [верх, бок, низ] (имена плиток атласа, genre-blocks-atlas.js), glow (светится сам 0..1), light (радиус света),
 * loose (сыпучий: без опоры падает) и boom (взрывается от огня); оба работают только с world.physics темы
 * (genre-blocks-phys.js); phys: блок есть в игре только с world.physics. station (bench furnace): блок-станок,
 * у него собирают рецепты с at (genre-blocks-stations.js); need: поле темы, без которого блока в игре нет
 * ('stations': верстак и печь; 'light': факел, он есть при stations или world.dark).
 * Предмет не-блок: kind (material food pick sword axe), tier, dmg (урон в бою), food (сколько сытости даёт).
 */
export const AIR = 0
const B = (key, o = {}) => ({ key, solid: true, see: 0, hard: 1, mat: 'rock', tier: 0, step: 'stone', tiles: [key, key, key], glow: 0, light: 0, build: true, ...o })

// Порядок = номер блока в мире. Менять только добавлением в конец: сохранённые миры хранят номера.
export const BLOCKS = [
  B('air', { solid: false, see: 2, hard: -1, build: false, tiles: ['', '', ''] }),
  B('grass', { hard: 0.6, mat: 'soil', step: 'grass', drop: 'dirt', tiles: ['grass', 'grass_side', 'dirt'] }),
  B('dirt', { hard: 0.5, mat: 'soil', step: 'grass' }),
  B('stone', { hard: 3 }),
  B('sand', { hard: 0.5, mat: 'soil', step: 'sand', loose: true }),
  B('water', { solid: false, see: 2, hard: -1, liquid: true, build: false, step: 'water' }),
  B('wood', { hard: 1.5, mat: 'wood', step: 'wood', tiles: ['log_top', 'log', 'log_top'] }),
  B('leaves', { see: 1, hard: 0.25, mat: 'leaf', step: 'grass', drop: '' }),
  B('planks', { hard: 1.2, mat: 'wood', step: 'wood' }),
  B('brick', { hard: 2.4 }),
  B('coal_ore', { hard: 3, tier: 1, drop: 'coal' }),
  B('iron_ore', { hard: 4, tier: 2, drop: 'iron' }),
  B('gold_ore', { hard: 4.5, tier: 3, drop: 'gold' }),
  B('gem_ore', { hard: 5, tier: 3, drop: 'gem' }),
  B('bedrock', { hard: -1, build: false }),
  B('snow', { hard: 0.5, mat: 'soil', step: 'sand', drop: 'dirt', tiles: ['snow', 'snow_side', 'dirt'] }),
  B('ice', { hard: 0.8, step: 'stone' }),
  B('glass', { see: 4, hard: 0.4, mat: 'soft' }),
  B('lava', { solid: false, see: 2, hard: -1, liquid: true, glow: 1, light: 7, build: false, step: 'water' }),
  B('cactus', { hard: 0.5, mat: 'leaf', step: 'grass', tiles: ['cactus_top', 'cactus', 'cactus_top'] }),
  B('lamp', { hard: 0.4, mat: 'soft', glow: 1, light: 8, step: 'wood' }),
  B('relic', { hard: 0.8, mat: 'soft', glow: 0.8, light: 5, drop: '', build: false, step: 'metal' }),
  B('flower', { solid: false, see: 3, hard: 0, mat: 'leaf', step: 'grass' }),
  B('tallgrass', { solid: false, see: 3, hard: 0, mat: 'leaf', step: 'grass', drop: '', build: false }),
  B('sandstone', { hard: 2 }),
  B('darkrock', { hard: 4 }),
  B('metal', { hard: 3, mat: 'metal', step: 'metal' }),
  B('bush', { solid: false, see: 3, hard: 0, mat: 'leaf', step: 'grass', drop: 'berry', build: false }),
  B('white', { hard: 1.2 }), B('red', { hard: 1.2 }), B('yellow', { hard: 1.2 }), B('green', { hard: 1.2 }), B('blue', { hard: 1.2 }), B('black', { hard: 1.2 }),
  B('crystal', { hard: 1.5, glow: 0.7, light: 6, mat: 'soft', step: 'metal' }),
  B('gravel', { hard: 0.6, mat: 'soil', step: 'sand', loose: true, phys: true }),
  B('keg', { hard: 0.4, mat: 'wood', step: 'wood', boom: true, phys: true, tiles: ['keg_top', 'keg', 'keg_top'] }),
  B('bench', { hard: 1.2, mat: 'wood', step: 'wood', station: 'bench', need: 'stations', tiles: ['bench_top', 'bench', 'planks'] }),
  B('furnace', { hard: 3, tier: 1, station: 'furnace', need: 'stations', glow: 0.3, light: 4, tiles: ['furnace_top', 'furnace', 'furnace_top'] }),
  B('torch', { solid: false, see: 3, hard: 0, mat: 'soft', glow: 1, light: 7, step: 'wood', need: 'light' }),
]
// Свои блоки темы встают сюда (genre-blocks-theme.js): до OWN_MAX штук, номера от OWN_FROM.
export const OWN_FROM = 40, OWN_MAX = 8
export const ID = Object.fromEntries(BLOCKS.map((b, i) => [b.key, i]))

export const ITEMS = {
  stick: { kind: 'material' }, coal: { kind: 'material' }, iron: { kind: 'material' }, gold: { kind: 'material' }, gem: { kind: 'material' },
  apple: { kind: 'food', food: 4 }, berry: { kind: 'food', food: 2 }, meat: { kind: 'food', food: 8 },
  pick_wood: { kind: 'pick', tier: 1, dmg: 2 }, pick_stone: { kind: 'pick', tier: 2, dmg: 3 }, pick_iron: { kind: 'pick', tier: 3, dmg: 4 },
  sword_wood: { kind: 'sword', tier: 1, dmg: 5 }, sword_stone: { kind: 'sword', tier: 2, dmg: 7 }, sword_iron: { kind: 'sword', tier: 3, dmg: 10 },
  axe_wood: { kind: 'axe', tier: 1, dmg: 4 }, axe_stone: { kind: 'axe', tier: 2, dmg: 6 }, axe_iron: { kind: 'axe', tier: 3, dmg: 8 },
}
export const STACK = 64
// Во сколько раз кирка быстрее руки: по камню и металлу и по остальному (ряд по tier 0..3). По камню чуть
// медленнее, чем могло бы: удар должен чувствоваться (камень каменной киркой около 0,7 с).
export const PICK_ROCK = [1, 2.6, 4.4, 7], PICK_OTHER = [1, 1.5, 2, 2.6]
// Во сколько раз топор быстрее руки по дереву (mat wood), ряд по tier 0..3.
export const AXE_WOOD = [1, 2.5, 4, 6]
export const HAND_DMG = 2

// Рецепты по умолчанию (режим выживания): из чего и сколько выходит. Порядок = порядок в окне крафта.
export const RECIPES = [
  { out: 'planks', n: 4, in: { wood: 1 } },
  { out: 'stick', n: 4, in: { planks: 2 } },
  { out: 'pick_wood', n: 1, in: { planks: 3, stick: 2 } },
  { out: 'sword_wood', n: 1, in: { planks: 2, stick: 1 } },
  { out: 'pick_stone', n: 1, in: { stone: 3, stick: 2 } },
  { out: 'sword_stone', n: 1, in: { stone: 2, stick: 1 } },
  { out: 'lamp', n: 2, in: { coal: 1, stick: 1 } },
  { out: 'pick_iron', n: 1, in: { iron: 3, stick: 2 } },
  { out: 'sword_iron', n: 1, in: { iron: 2, stick: 1 } },
  { out: 'brick', n: 4, in: { stone: 4 } },
  { out: 'glass', n: 2, in: { sand: 2, coal: 1 } },
  { out: 'metal', n: 4, in: { iron: 2 } },
  { out: 'sandstone', n: 4, in: { sand: 4 } },
  { out: 'keg', n: 1, in: { coal: 2, sand: 1, planks: 2 } },
]
// Рецепты со станками (тема со stations: true): этот набор встаёт вместо RECIPES. at: у какого станка собирается
// (bench верстак, furnace печь); без at руками. Печь плавит 5 с, итог вылетает из неё.
export const RECIPES_STATIONS = [
  { out: 'planks', n: 4, in: { wood: 1 } },
  { out: 'stick', n: 4, in: { planks: 2 } },
  { out: 'bench', n: 1, in: { planks: 4 } },
  { out: 'torch', n: 4, in: { coal: 1, stick: 1 } },
  { out: 'pick_wood', n: 1, in: { planks: 3, stick: 2 }, at: 'bench' },
  { out: 'axe_wood', n: 1, in: { planks: 3, stick: 2 }, at: 'bench' },
  { out: 'sword_wood', n: 1, in: { planks: 2, stick: 1 }, at: 'bench' },
  { out: 'pick_stone', n: 1, in: { stone: 3, stick: 2 }, at: 'bench' },
  { out: 'axe_stone', n: 1, in: { stone: 3, stick: 2 }, at: 'bench' },
  { out: 'sword_stone', n: 1, in: { stone: 2, stick: 1 }, at: 'bench' },
  { out: 'furnace', n: 1, in: { stone: 8 }, at: 'bench' },
  { out: 'iron', n: 2, in: { iron_ore: 2, coal: 1 }, at: 'furnace' },
  { out: 'gold', n: 2, in: { gold_ore: 2, coal: 1 }, at: 'furnace' },
  { out: 'glass', n: 2, in: { sand: 2, coal: 1 }, at: 'furnace' },
  { out: 'pick_iron', n: 1, in: { iron: 3, stick: 2 }, at: 'bench' },
  { out: 'axe_iron', n: 1, in: { iron: 3, stick: 2 }, at: 'bench' },
  { out: 'sword_iron', n: 1, in: { iron: 2, stick: 1 }, at: 'bench' },
  { out: 'lamp', n: 2, in: { coal: 1, stick: 1 }, at: 'bench' },
  { out: 'metal', n: 4, in: { iron: 2 }, at: 'bench' },
  { out: 'brick', n: 4, in: { stone: 4 } },
  { out: 'sandstone', n: 4, in: { sand: 4 } },
  { out: 'keg', n: 1, in: { coal: 2, sand: 1, planks: 2 }, at: 'bench' },
]
// Факел в мире с world.dark без станков: рецепт руками в конце общего списка.
export const RECIPE_TORCH = { out: 'torch', n: 4, in: { coal: 1, stick: 1 } }
export const STATIONS = ['bench', 'furnace']
// Набор блоков творчества на панели быстрого выбора и весь список в окне.
export const CREATIVE_HOT = ['planks', 'stone', 'brick', 'glass', 'wood', 'grass', 'lamp', 'white', 'red']

// Имена блоков и предметов. Биом меняет часть имён (мох вместо травы на чужой планете).
export const NAMES = {
  ru: {
    grass: 'Трава', dirt: 'Земля', stone: 'Камень', sand: 'Песок', water: 'Вода', wood: 'Бревно', leaves: 'Листва', planks: 'Доски', brick: 'Кирпич',
    coal_ore: 'Угольная руда', iron_ore: 'Железная руда', gold_ore: 'Золотая руда', gem_ore: 'Самоцветная руда', bedrock: 'Основа мира', snow: 'Снег', ice: 'Лёд', glass: 'Стекло',
    lava: 'Лава', cactus: 'Кактус', lamp: 'Светильник', relic: 'Реликвия', flower: 'Цветок', tallgrass: 'Трава', sandstone: 'Песчаник', darkrock: 'Тёмный камень', metal: 'Металл',
    bush: 'Ягодный куст', white: 'Белый блок', red: 'Красный блок', yellow: 'Жёлтый блок', green: 'Зелёный блок', blue: 'Синий блок', black: 'Чёрный блок', crystal: 'Кристалл',
    gravel: 'Гравий', keg: 'Бочонок пороха', bench: 'Верстак', furnace: 'Печь', torch: 'Факел',
    stick: 'Палка', coal: 'Уголь', iron: 'Железо', gold: 'Золото', gem: 'Самоцвет', apple: 'Яблоко', berry: 'Ягоды', meat: 'Мясо',
    pick_wood: 'Деревянная кирка', pick_stone: 'Каменная кирка', pick_iron: 'Железная кирка', sword_wood: 'Деревянный меч', sword_stone: 'Каменный меч', sword_iron: 'Железный меч',
    axe_wood: 'Деревянный топор', axe_stone: 'Каменный топор', axe_iron: 'Железный топор',
  },
  en: {
    grass: 'Grass', dirt: 'Dirt', stone: 'Stone', sand: 'Sand', water: 'Water', wood: 'Log', leaves: 'Leaves', planks: 'Planks', brick: 'Brick',
    coal_ore: 'Coal ore', iron_ore: 'Iron ore', gold_ore: 'Gold ore', gem_ore: 'Gem ore', bedrock: 'World base', snow: 'Snow', ice: 'Ice', glass: 'Glass',
    lava: 'Lava', cactus: 'Cactus', lamp: 'Lamp', relic: 'Relic', flower: 'Flower', tallgrass: 'Grass', sandstone: 'Sandstone', darkrock: 'Dark rock', metal: 'Metal',
    bush: 'Berry bush', white: 'White block', red: 'Red block', yellow: 'Yellow block', green: 'Green block', blue: 'Blue block', black: 'Black block', crystal: 'Crystal',
    gravel: 'Gravel', keg: 'Powder keg', bench: 'Workbench', furnace: 'Furnace', torch: 'Torch',
    stick: 'Stick', coal: 'Coal', iron: 'Iron', gold: 'Gold', gem: 'Gem', apple: 'Apple', berry: 'Berries', meat: 'Meat',
    pick_wood: 'Wooden pickaxe', pick_stone: 'Stone pickaxe', pick_iron: 'Iron pickaxe', sword_wood: 'Wooden sword', sword_stone: 'Stone sword', sword_iron: 'Iron sword',
    axe_wood: 'Wooden axe', axe_stone: 'Stone axe', axe_iron: 'Iron axe',
  },
  pt: {
    grass: 'Grama', dirt: 'Terra', stone: 'Pedra', sand: 'Areia', water: 'Água', wood: 'Tronco', leaves: 'Folhas', planks: 'Tábuas', brick: 'Tijolo',
    coal_ore: 'Minério de carvão', iron_ore: 'Minério de ferro', gold_ore: 'Minério de ouro', gem_ore: 'Minério de gema', bedrock: 'Base do mundo', snow: 'Neve', ice: 'Gelo', glass: 'Vidro',
    lava: 'Lava', cactus: 'Cacto', lamp: 'Lanterna', relic: 'Relíquia', flower: 'Flor', tallgrass: 'Capim', sandstone: 'Arenito', darkrock: 'Rocha escura', metal: 'Metal',
    bush: 'Arbusto de frutas', white: 'Bloco branco', red: 'Bloco vermelho', yellow: 'Bloco amarelo', green: 'Bloco verde', blue: 'Bloco azul', black: 'Bloco preto', crystal: 'Cristal',
    gravel: 'Cascalho', keg: 'Barril de pólvora', bench: 'Bancada', furnace: 'Fornalha', torch: 'Tocha',
    stick: 'Graveto', coal: 'Carvão', iron: 'Ferro', gold: 'Ouro', gem: 'Gema', apple: 'Maçã', berry: 'Frutas', meat: 'Carne',
    pick_wood: 'Picareta de madeira', pick_stone: 'Picareta de pedra', pick_iron: 'Picareta de ferro', sword_wood: 'Espada de madeira', sword_stone: 'Espada de pedra', sword_iron: 'Espada de ferro',
    axe_wood: 'Machado de madeira', axe_stone: 'Machado de pedra', axe_iron: 'Machado de ferro',
  },
}

// Цвета плиток по умолчанию (лес). Биом заменяет часть; тема может заменить любой: blocks: { grass: { color } }.
export const COLORS = {
  grass: '#6cbf4b', dirt: '#8a5a3b', stone: '#8d9199', sand: '#e6d69a', water: '#3f8fe0', wood: '#7a5230', log_top: '#b89466', leaves: '#3f9a3c', planks: '#c79a5a', brick: '#b5553f',
  coal_ore: '#2a2a2e', iron_ore: '#d9a886', gold_ore: '#f5d442', gem_ore: '#4de3e0', bedrock: '#3a3a40', snow: '#f2f6fa', ice: '#a8d8f5', glass: '#cfeeff', lava: '#ff7a1a',
  cactus: '#4f9a4a', lamp: '#ffe9a0', relic: '#ffd24a', flower: '#ff6a8a', tallgrass: '#5fb04a', sandstone: '#d9c07a', darkrock: '#3d3848', metal: '#aab4c2', bush: '#3d8a3a', berry: '#e03a5a',
  white: '#f0f0f0', red: '#d9423a', yellow: '#f2c230', green: '#4caf50', blue: '#3f7fd9', black: '#2a2a30', crystal: '#9a7cff',
  gravel: '#8f8a84', keg: '#9a5a34', keg_top: '#c9a56a',
  bench: '#a8763f', bench_top: '#c79a5a', furnace: '#7d8088', furnace_top: '#6c6f78', torch: '#ffb83a',
  stick: '#9a6c3c', coal: '#2a2a2e', iron: '#d8dde6', gold: '#f5d442', gem: '#4de3e0', apple: '#e0413a', meat: '#c9584c',
}

/*
 * Биомы. top, under, rock, beach: блоки слоёв; sea: жидкость вокруг и в низинах ('' без неё: край мира ровный);
 * ice: лёд на воде; tree: вид деревьев (oak pine palm cactus shroom crystal dead), их ствол и крона; tree2: второе
 * дерево с древесиной там, где главное не деревянное (без брёвен нет ни досок, ни кирки);
 * plants: доля клеток с цветком, травой, кустом; terr: рельеф (base над морем, amp размах, scale шаг холмов,
 * sharp > 1 острее горы); snowAt: с какой высоты над морем снег; roof: свод над миром (пещера);
 * gravity: тяжесть; night: всегда темно; mobs и animals: кто живёт (роль и модель бестиария);
 * colors, names и patterns: что биом перекрашивает, переименовывает и рисует иначе. Камень биома всегда блок
 * stone (в пустыне он песчаник, на планете тёмная порода): цели и рецепты с камнем работают в любом биоме.
 */
export const BIOMES = {
  forest: {
    top: 'grass', under: 'dirt', rock: 'stone', beach: 'sand', sea: 'water', tree: { kind: 'oak', trunk: 'wood', crown: 'leaves', n: 1 }, plants: { flower: 0.03, tallgrass: 0.12, bush: 0.012 },
    terr: { base: 5, amp: 12, scale: 46, sharp: 1.25 }, snowAt: 99, colors: {}, names: {},
    mobs: [{ role: 'walker', model: 'Zombie' }, { role: 'runner', model: 'Spider' }, { role: 'flyer', model: 'Bat' }, { role: 'bomber', model: 'Green_Spiky_Blob' }, { role: 'brute', model: 'Orc' }],
    animals: [{ model: 'Chicken' }, { model: 'Stag' }, { model: 'Bunny' }],
  },
  desert: {
    top: 'sand', under: 'sand', rock: 'stone', beach: 'sand', sea: 'water', seaDrop: 3, tree: { kind: 'cactus', trunk: 'cactus', crown: 'cactus', n: 0.5 }, tree2: { kind: 'palm', trunk: 'wood', crown: 'leaves', n: 0.16 }, plants: { flower: 0, tallgrass: 0.04, bush: 0.008 },
    terr: { base: 6, amp: 9, scale: 60, sharp: 1.6 }, snowAt: 99,
    colors: { tallgrass: '#c9b060', bush: '#8a9a4a', leaves: '#7fae4a', stone: '#c2a276', water: '#3fb0d0' }, patterns: { stone: 'layers' },
    names: { ru: { stone: 'Песчаник', sandstone: 'Гладкий песчаник' }, en: { stone: 'Sandstone', sandstone: 'Smooth sandstone' }, pt: { stone: 'Arenito', sandstone: 'Arenito liso' } },
    mobs: [{ role: 'walker', model: 'Skeleton' }, { role: 'runner', model: 'Spider' }, { role: 'flyer', model: 'Wasp' }, { role: 'bomber', model: 'Cactoro' }, { role: 'brute', model: 'Giant' }],
    animals: [{ model: 'Bull' }, { model: 'Fox' }],
  },
  snow: {
    top: 'snow', under: 'dirt', rock: 'stone', beach: 'snow', sea: 'water', ice: true, tree: { kind: 'pine', trunk: 'wood', crown: 'leaves', n: 0.8 }, plants: { flower: 0, tallgrass: 0.02, bush: 0.01 },
    terr: { base: 6, amp: 17, scale: 50, sharp: 1.7 }, snowAt: 0,
    colors: { leaves: '#2f6b4a', wood: '#5a3f2c', tallgrass: '#9fb8a0', water: '#3a7fc0', stone: '#8f98a6' }, names: {},
    mobs: [{ role: 'walker', model: 'Yeti_2' }, { role: 'runner', model: 'Wolf' }, { role: 'flyer', model: 'Ghost' }, { role: 'bomber', model: 'Yeti' }, { role: 'brute', model: 'Giant' }],
    animals: [{ model: 'Husky' }, { model: 'Stag' }],
  },
  planet: {
    top: 'grass', under: 'dirt', rock: 'stone', beach: 'sand', sea: 'water', tree: { kind: 'crystal', trunk: 'crystal', crown: 'crystal', n: 0.45 }, tree2: { kind: 'oak', trunk: 'wood', crown: 'leaves', n: 0.3 }, plants: { flower: 0.04, tallgrass: 0.06, bush: 0.012 },
    terr: { base: 5, amp: 11, scale: 40, sharp: 1.4 }, snowAt: 99, gravity: 0.6,
    colors: { grass: '#8a5fd0', dirt: '#5a4070', sand: '#c9a0e0', water: '#35d0a0', flower: '#5ff3ff', tallgrass: '#b07cff', bush: '#6a4fc0', berry: '#ffd84a', stone: '#4a4468', darkrock: '#2c2840', leaves: '#35c0b0', wood: '#4a4070', log_top: '#7a6aa8' },
    names: { ru: { grass: 'Мох', dirt: 'Грунт', stone: 'Порода', water: 'Кислота', bush: 'Светоплод', berry: 'Светоплоды', flower: 'Огонёк', tallgrass: 'Щупальца' }, en: { grass: 'Moss', dirt: 'Regolith', stone: 'Rock', water: 'Acid', bush: 'Glowfruit bush', berry: 'Glowfruit', flower: 'Wisp', tallgrass: 'Tendrils' }, pt: { grass: 'Musgo', dirt: 'Regolito', stone: 'Rocha', water: 'Ácido', bush: 'Arbusto luminoso', berry: 'Fruta luminosa', flower: 'Centelha', tallgrass: 'Tentáculos' } },
    mobs: [{ role: 'walker', model: 'Alien_2' }, { role: 'runner', model: 'Alien' }, { role: 'flyer', model: 'Robot_Flying' }, { role: 'bomber', model: 'Pink_Slime' }, { role: 'brute', model: 'Robot_Large' }],
    animals: [{ model: 'Glub' }, { model: 'Birb' }],
  },
  mushroom: {
    top: 'grass', under: 'dirt', rock: 'stone', beach: 'sand', sea: 'water', tree: { kind: 'shroom', trunk: 'wood', crown: 'leaves', n: 0.7 }, plants: { flower: 0.06, tallgrass: 0.08, bush: 0.014 },
    terr: { base: 5, amp: 10, scale: 42, sharp: 1.2 }, snowAt: 99,
    colors: { grass: '#5fd0a0', leaves: '#e0506a', wood: '#efe6d8', log_top: '#d8cdb8', planks: '#e8d8b8', flower: '#ffe45c', tallgrass: '#7fe0c0', water: '#6f8ff5', bush: '#a060d0', berry: '#ff9ad0' },
    names: { ru: { wood: 'Ножка гриба', leaves: 'Шляпка гриба' }, en: { wood: 'Mushroom stem', leaves: 'Mushroom cap' }, pt: { wood: 'Caule de cogumelo', leaves: 'Chapéu de cogumelo' } },
    mobs: [{ role: 'walker', model: 'Goblin' }, { role: 'runner', model: 'Mushnub' }, { role: 'flyer', model: 'Hywirl' }, { role: 'bomber', model: 'Mushnub_Evolved' }, { role: 'brute', model: 'Mushroom_King' }],
    animals: [{ model: 'Bunny' }, { model: 'Frog' }],
  },
  cave: {
    top: 'stone', under: 'stone', rock: 'stone', beach: 'darkrock', sea: 'lava', seaDrop: 5, tree: { kind: 'crystal', trunk: 'crystal', crown: 'crystal', n: 0.5 }, tree2: { kind: 'shroom', trunk: 'wood', crown: 'leaves', n: 0.3 }, plants: { flower: 0, tallgrass: 0, bush: 0.01 },
    terr: { base: 4, amp: 7, scale: 30, sharp: 1.1 }, snowAt: 99, roof: true, night: true,
    colors: { stone: '#6f7480', bush: '#5a9a8a', berry: '#7fe8d0', crystal: '#5fd8ff' },
    names: { ru: { bush: 'Пещерный гриб', berry: 'Грибы' }, en: { bush: 'Cave mushroom', berry: 'Mushrooms' }, pt: { bush: 'Cogumelo da caverna', berry: 'Cogumelos' } },
    mobs: [{ role: 'walker', model: 'Skeleton' }, { role: 'runner', model: 'Spider' }, { role: 'flyer', model: 'Bat' }, { role: 'bomber', model: 'Green_Blob' }, { role: 'brute', model: 'Orc' }],
    animals: [{ model: 'Rat' }],
  },
  islands: {
    top: 'grass', under: 'dirt', rock: 'stone', beach: 'sand', sea: 'water', seaRise: 5, tree: { kind: 'palm', trunk: 'wood', crown: 'leaves', n: 0.6 }, plants: { flower: 0.04, tallgrass: 0.1, bush: 0.014 },
    terr: { base: 1, amp: 13, scale: 34, sharp: 1.5 }, snowAt: 99,
    colors: { water: '#2fb8d8', grass: '#7fd060', leaves: '#4fb04a', sand: '#f0e0a8', wood: '#8a6238' }, names: {},
    mobs: [{ role: 'walker', model: 'Skeleton' }, { role: 'runner', model: 'Crab' }, { role: 'flyer', model: 'Bat' }, { role: 'bomber', model: 'Green_Spiky_Blob' }, { role: 'brute', model: 'Orc' }],
    animals: [{ model: 'Chicken' }, { model: 'Pigeon' }],
  },
}
export const BIOME_NAMES = Object.keys(BIOMES)
export const BIOME_ALIAS = {
  woods: 'forest', plains: 'forest', meadow: 'forest', nature: 'forest', jungle: 'forest', hills: 'forest', dunes: 'desert', sands: 'desert', canyon: 'desert', mesa: 'desert',
  winter: 'snow', tundra: 'snow', arctic: 'snow', ice: 'snow', mountains: 'snow', taiga: 'snow', alien: 'planet', space: 'planet', moon: 'planet', mars: 'planet', asteroid: 'planet',
  fantasy: 'mushroom', magic: 'mushroom', fairy: 'mushroom', shroom: 'mushroom', dungeon: 'cave', underground: 'cave', caves: 'cave', mine: 'cave', cavern: 'cave', hell: 'cave', nether: 'cave',
  island: 'islands', ocean: 'islands', sea: 'islands', archipelago: 'islands', tropics: 'islands', beach: 'islands',
}
// Биом по сеттингу набора, когда тема его не назвала.
export const SETTING_BIOME = { nature: 'forest', medieval: 'forest', modern: 'forest', fantasy: 'mushroom', cyberpunk: 'planet', retro: 'planet', space: 'planet', underwater: 'islands', desert: 'desert' }

// Роли ночных жителей: здоровье, скорость (блоков в секунду), урон, рост (доля роста героя), с какой ночи идут.
export const MOB_ROLES = {
  walker: { hp: 16, speed: 2.3, damage: 2, size: 1, from: 1, w: 5 },
  runner: { hp: 10, speed: 3.7, damage: 2, size: 0.8, from: 1, w: 2.5 },
  flyer: { hp: 6, speed: 3, damage: 1, size: 0.7, from: 2, w: 2 },
  bomber: { hp: 12, speed: 2.5, damage: 8, size: 0.9, from: 2, w: 1.5 },
  brute: { hp: 50, speed: 1.9, damage: 5, size: 1.4, from: 3, w: 0.7 },
}
export const ROLE_ALIAS = { zombie: 'walker', melee: 'walker', skeleton: 'walker', spider: 'runner', wolf: 'runner', fast: 'runner', bat: 'flyer', ghost: 'flyer', fly: 'flyer', creeper: 'bomber', exploder: 'bomber', bomb: 'bomber', giant: 'brute', tank: 'brute', boss: 'brute' }

// Размеры мира в блоках (кратно куску 16) и высота.
export const CHUNK = 16, HEIGHT = 48, SEA = 18
export const SIZES = { small: 64, medium: 96, large: 128 }
// Тяжесть (блоков в секунду за секунду) и скорость прыжка: высота прыжка 1,3 блока.
export const GRAV = 24, JUMP = 7.9
// Герой: полуширина и рост коробки, высота глаз; дальность рук (в творчестве дальше), дальность удара; места рюкзака и панели.
export const HERO_W = 0.3, HERO_H = 1.8, EYE = 1.62, REACH = 5, REACH_FREE = 7, HIT_REACH = 3.6, SLOTS = 27, HOT = 9
