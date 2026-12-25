/*
 * genre-td-data.js: справочник движка «защита башнями» (genre-td.js): башни и их уровни, роли врагов, враги по
 * умолчанию для каждого сеттинга (модели бестиария golem-models@1), эпохи сеттингов, названия башен по эпохе,
 * тексты на трёх языках. Без three и DOM: тесты и сервер (server/utils/golemModelLib.ts сверяется с TD_ENEMIES
 * через tests/golemGenreTd.test.mjs) читают его на голом node.
 */

export const LANGS = ['ru', 'en', 'pt']
export const VIEWS = ['2d', '3d']
export const CAMERAS = ['iso', 'top']
export const STYLES = ['toon', 'lowpoly', 'voxel', 'minimal', 'pixel', '8bit', '16bit', '32bit', 'anime', 'clay', 'neon']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const ERAS = ['old', 'now', 'future']
// Эпоха сеттинга: вид башен (камень и дерево, турели, лазеры) и их названия.
export const ERA = { nature: 'old', medieval: 'old', fantasy: 'old', modern: 'now', desert: 'now', underwater: 'now', cyberpunk: 'future', retro: 'future', space: 'future' }
export const SHAPES = ['wind', 'snake', 'spiral', 'zigzag', 'fork', 'two', 'three']
export const SIZES = { small: [14, 9], medium: [16, 10], large: [19, 12] }
export const TARGETS = ['first', 'last', 'strong', 'near']
export const SOUND_KEYS = ['build', 'upgrade', 'sell', 'shot', 'cannon', 'zap', 'frost', 'kill', 'leak', 'wave', 'boss', 'deny', 'win', 'lose']

// Башни. range в клетках, rate секунд между выстрелами, dmg урон, air бьёт летающих.
// up: множители уровней 2 и 3 (урон, дальность +клеток, скорострельность), цена улучшения долей цены башни.
export const TOWERS = {
  gun: { cost: 50, range: 2.6, rate: 0.42, dmg: 8, air: true, shot: 'bullet', speed: 14 },
  cannon: { cost: 80, range: 2.6, rate: 1.5, dmg: 26, air: false, splash: 1.1, shot: 'shell', speed: 7 },
  frost: { cost: 70, range: 2.3, rate: 1.0, dmg: 3, air: true, slow: 0.45, slowFor: 1.6, splash: 0.8, shot: 'ice', speed: 9 },
  sniper: { cost: 110, range: 5.2, rate: 2.0, dmg: 70, air: true, pierce: true, shot: 'beam' },
  tesla: { cost: 120, range: 2.6, rate: 1.15, dmg: 20, air: true, chain: 3, shot: 'arc' },
  poison: { cost: 90, range: 2.5, rate: 1.1, dmg: 2, air: true, poison: 7, poisonFor: 4, pierce: true, shot: 'glob', speed: 8 },
  support: { cost: 100, range: 1.6, rate: 0, dmg: 0, air: false, buff: 0.25, haste: 0.12 },
}
export const TOWER_IDS = Object.keys(TOWERS)
export const LEVELS = 3
export const UP = [null, { dmg: 1.6, range: 0.35, rate: 0.9, cost: 0.75 }, { dmg: 2.6, range: 0.7, rate: 0.78, cost: 1.25 }]
export const SELL_BACK = 0.7

// Роли врагов. hp, speed клеток в секунду, armor снимает с удара (не меньше 25% урона), gold за убийство, leak жизней.
export const ROLES = {
  normal: { hp: 34, speed: 1.0, gold: 4, leak: 1 },
  fast: { hp: 22, speed: 1.75, gold: 4, leak: 1 },
  armored: { hp: 60, speed: 0.72, armor: 4, gold: 7, leak: 1 },
  flying: { hp: 28, speed: 1.1, gold: 6, leak: 1, fly: true },
  healer: { hp: 44, speed: 0.9, gold: 8, leak: 1, heal: 5, healR: 1.6 },
  splitter: { hp: 50, speed: 0.9, gold: 5, leak: 1, split: 2 },
  boss: { hp: 700, speed: 0.5, armor: 3, gold: 70, leak: 8, size: 1.9 },
  mini: { hp: 14, speed: 1.35, gold: 1, leak: 1, size: 0.6 },
}
export const ROLE_IDS = ['normal', 'fast', 'armored', 'flying', 'healer', 'splitter', 'boss']
export const ROLE_ICON = { normal: '👣', fast: '💨', armored: '🛡', flying: '🪽', healer: '✚', splitter: '✳', boss: '👑', mini: '·' }
export const TOWER_ICON = { gun: '🏹', cannon: '💣', frost: '❄', sniper: '🎯', tesla: '⚡', poison: '☠', support: '✦' }

// Враги по умолчанию по сеттингу: модель бестиария на роль (летающие летают, боссы ходят).
export const TD_ENEMIES = {
  medieval: { normal: 'Goblin', fast: 'Wolf', armored: 'Orc', flying: 'Bat', healer: 'Wizard', splitter: 'Green_Blob', boss: 'Giant' },
  fantasy: { normal: 'Mushnub', fast: 'Fox', armored: 'Yeti', flying: 'Dragon', healer: 'Wizard', splitter: 'Pink_Slime', boss: 'Mushroom_King' },
  nature: { normal: 'Rat', fast: 'Fox', armored: 'Bull', flying: 'Wasp', healer: 'Frog', splitter: 'Green_Spiky_Blob', boss: 'Trex' },
  modern: { normal: 'Zombie', fast: 'Husky', armored: 'Robot_Large', flying: 'Robot_Flying', healer: 'Ninja', splitter: 'Green_Blob', boss: 'Giant' },
  desert: { normal: 'Skeleton', fast: 'Velociraptor', armored: 'Cactoro_2', flying: 'Wasp', healer: 'Cactoro', splitter: 'Green_Spiky_Blob', boss: 'Trex' },
  underwater: { normal: 'Fish_2', fast: 'Fish', armored: 'Crab', flying: 'Glub', healer: 'Squidle', splitter: 'Pink_Slime', boss: 'Blue_Demon' },
  cyberpunk: { normal: 'Robot', fast: 'Ninja_2', armored: 'Robot_Large', flying: 'Robot_Flying', healer: 'Alien', splitter: 'Green_Blob', boss: 'Demon_2' },
  retro: { normal: 'Alien_2', fast: 'Ninja', armored: 'Robot_Large', flying: 'Robot_Flying', healer: 'Alien', splitter: 'Pink_Slime', boss: 'Demon_2' },
  space: { normal: 'Alien_2', fast: 'Spider', armored: 'Robot_Large', flying: 'Armabee', healer: 'Alien', splitter: 'Pink_Slime', boss: 'Demon_2' },
}
// Цвет врага в 2D-виде, когда тема цвета не дала (модель бестиария в 2D рисуется силуэтом своего вида).
export const COLOR_2D = {
  Goblin: '#6fae4c', Wolf: '#7a7f8c', Orc: '#5f8f3f', Bat: '#5a4a6a', Wizard: '#6a4fb0', Green_Blob: '#5fd07a', Giant: '#b08a6a', Mushnub: '#d86a5a', Fox: '#e08a3a',
  Yeti: '#e8f0ff', Dragon: '#c0503a', Pink_Slime: '#ff8fc8', Mushroom_King: '#c84a6a', Rat: '#8a7a6a', Bull: '#6a4a3a', Wasp: '#f0c030', Frog: '#5ab04a',
  Green_Spiky_Blob: '#4ab06a', Trex: '#5a8a4a', Zombie: '#7fa86a', Husky: '#9aa4b0', Robot_Large: '#8a94a4', Robot_Flying: '#7ab0d8', Ninja: '#3a3a4a', Skeleton: '#e8e4d8',
  Velociraptor: '#8aa05a', Cactoro_2: '#4a9a5a', Cactoro: '#5ab06a', Fish_2: '#4a9ad8', Fish: '#f08a3a', Crab: '#e05a3a', Glub: '#8a6ad8', Squidle: '#d86ab0',
  Blue_Demon: '#3a5ad8', Robot: '#a0aab8', Ninja_2: '#2a2a3a', Alien: '#7ae07a', Demon_2: '#b03a3a', Alien_2: '#6ad0a0', Spider: '#3a3040', Armabee: '#e0b040',
}

// Названия башен по эпохе на трёх языках: [ru, en, pt].
export const TOWER_NAMES = {
  old: { gun: ['Лучники', 'Archers', 'Arqueiros'], cannon: ['Катапульта', 'Catapult', 'Catapulta'], frost: ['Ледяная башня', 'Frost Tower', 'Torre de Gelo'], sniper: ['Баллиста', 'Ballista', 'Balista'], tesla: ['Башня бурь', 'Storm Spire', 'Torre da Tempestade'], poison: ['Ядовитый котёл', 'Poison Cauldron', 'Caldeirão Venenoso'], support: ['Знамя', 'War Banner', 'Estandarte'] },
  now: { gun: ['Пулемёт', 'Machine Gun', 'Metralhadora'], cannon: ['Миномёт', 'Mortar', 'Morteiro'], frost: ['Криопушка', 'Cryo Cannon', 'Criocanhão'], sniper: ['Снайпер', 'Sniper', 'Atirador'], tesla: ['Тесла', 'Tesla Coil', 'Bobina Tesla'], poison: ['Газомёт', 'Gas Launcher', 'Lança-gás'], support: ['Радар', 'Radar', 'Radar'] },
  future: { gun: ['Лазер', 'Laser', 'Laser'], cannon: ['Плазменная пушка', 'Plasma Cannon', 'Canhão de Plasma'], frost: ['Стазис', 'Stasis Field', 'Campo de Estase'], sniper: ['Рельсотрон', 'Railgun', 'Canhão Trilho'], tesla: ['Разрядник', 'Arc Emitter', 'Emissor de Arco'], poison: ['Нанорой', 'Nano Swarm', 'Enxame Nano'], support: ['Усилитель', 'Amplifier', 'Amplificador'] },
}

// Тексты по умолчанию; {n} {m} {g} {name} подставляет движок. Тема меняет любые (поле texts).
export const TEXTS = {
  ru: {
    intro: 'Ставь башни у дороги и отбей все волны', win: 'Победа! Крепость выстояла', lose: 'База пала', endless: 'Бесконечный режим',
    wave: 'Волна {n}/{m}', waveOf: 'Волна {n}', next: 'Дальше', early: 'Волна раньше +{g}', start: 'Начать волну', cleared: 'Волна отбита +{g}',
    leak: 'Прорыв!', boss: 'Идёт босс: {name}', bossDown: 'Босс повержен!', gold: 'Золото', lives: 'Жизни', speed: 'Скорость',
    upgrade: 'Улучшить', sell: 'Продать', max: 'Максимум', level: 'Ур. {n}', noGold: 'Не хватает золота', cantBuild: 'Здесь не построить', occupied: 'Клетка занята',
    first: 'Первый', last: 'Последний', strong: 'Сильный', near: 'Ближний', target: 'Цель', range: 'Дальность', damage: 'Урон', best: 'Рекорд: волна {n}',
    stars: 'Звёзды', perfect: 'Без потерь!', ground: 'не бьёт летающих', reached: 'Волн отбито: {n}',
    normal: 'обычные', fast: 'быстрые', armored: 'броня', flying: 'летают', healer: 'лекари', splitter: 'делятся', mini: 'малыши',
    d_gun: 'Быстрые выстрелы', d_cannon: 'Урон по площади', d_frost: 'Замедляет врагов', d_sniper: 'Далеко и мощно, сквозь броню', d_tesla: 'Молния по цепи', d_poison: 'Яд сквозь броню', d_support: 'Усиливает башни рядом',
    keys: ['Щелчок по клетке у дороги: башня', 'Щелчок по башне: улучшить, продать, цель', 'Колесо: масштаб, перетаскивание: обзор', 'Пробел: волна, T: скорость, 1-7: башня'],
    touch: ['Коснись клетки у дороги: выбери башню', 'Коснись башни: улучшить или продать', 'Два пальца: масштаб, один: обзор'],
  },
  en: {
    intro: 'Build towers by the road and hold off every wave', win: 'Victory! The fortress stands', lose: 'The base has fallen', endless: 'Endless mode',
    wave: 'Wave {n}/{m}', waveOf: 'Wave {n}', next: 'Next', early: 'Call early +{g}', start: 'Start wave', cleared: 'Wave cleared +{g}',
    leak: 'Breach!', boss: 'Boss incoming: {name}', bossDown: 'Boss defeated!', gold: 'Gold', lives: 'Lives', speed: 'Speed',
    upgrade: 'Upgrade', sell: 'Sell', max: 'Max level', level: 'Lv {n}', noGold: 'Not enough gold', cantBuild: 'Cannot build here', occupied: 'Cell is taken',
    first: 'First', last: 'Last', strong: 'Strong', near: 'Near', target: 'Target', range: 'Range', damage: 'Damage', best: 'Best: wave {n}',
    stars: 'Stars', perfect: 'Flawless!', ground: 'cannot hit flyers', reached: 'Waves held: {n}',
    normal: 'basic', fast: 'fast', armored: 'armored', flying: 'flying', healer: 'healers', splitter: 'splitters', mini: 'minis',
    d_gun: 'Rapid shots', d_cannon: 'Area damage', d_frost: 'Slows enemies', d_sniper: 'Long range, pierces armor', d_tesla: 'Chain lightning', d_poison: 'Poison through armor', d_support: 'Boosts nearby towers',
    keys: ['Click a cell by the road: tower', 'Click a tower: upgrade, sell, target', 'Wheel: zoom, drag: look around', 'Space: wave, T: speed, 1-7: tower'],
    touch: ['Tap a cell by the road: pick a tower', 'Tap a tower: upgrade or sell', 'Two fingers: zoom, one: look around'],
  },
  pt: {
    intro: 'Construa torres na estrada e segure todas as ondas', win: 'Vitória! A fortaleza resistiu', lose: 'A base caiu', endless: 'Modo infinito',
    wave: 'Onda {n}/{m}', waveOf: 'Onda {n}', next: 'Próxima', early: 'Chamar antes +{g}', start: 'Iniciar onda', cleared: 'Onda vencida +{g}',
    leak: 'Invasão!', boss: 'Chefe chegando: {name}', bossDown: 'Chefe derrotado!', gold: 'Ouro', lives: 'Vidas', speed: 'Velocidade',
    upgrade: 'Melhorar', sell: 'Vender', max: 'Nível máximo', level: 'Nv {n}', noGold: 'Ouro insuficiente', cantBuild: 'Não dá para construir aqui', occupied: 'Casa ocupada',
    first: 'Primeiro', last: 'Último', strong: 'Forte', near: 'Perto', target: 'Alvo', range: 'Alcance', damage: 'Dano', best: 'Recorde: onda {n}',
    stars: 'Estrelas', perfect: 'Sem perdas!', ground: 'não acerta voadores', reached: 'Ondas vencidas: {n}',
    normal: 'comuns', fast: 'rápidos', armored: 'blindados', flying: 'voadores', healer: 'curandeiros', splitter: 'divisores', mini: 'mini',
    d_gun: 'Tiros rápidos', d_cannon: 'Dano em área', d_frost: 'Deixa inimigos lentos', d_sniper: 'Longe e forte, fura armadura', d_tesla: 'Raio em cadeia', d_poison: 'Veneno através da armadura', d_support: 'Fortalece torres vizinhas',
    keys: ['Clique numa casa perto da estrada: torre', 'Clique numa torre: melhorar, vender, alvo', 'Roda: zoom, arrastar: olhar', 'Espaço: onda, T: velocidade, 1-7: torre'],
    touch: ['Toque numa casa perto da estrada: escolha a torre', 'Toque numa torre: melhorar ou vender', 'Dois dedos: zoom, um: olhar'],
  },
}

// Случайные числа по зерну (mulberry32): карта, волны и бот одинаковы при одном зерне.
export function rngOf(seed) {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Зерно из строки (название темы): одна тема — одна карта.
export function seedOf(s) {
  let h = 2166136261
  for (const c of String(s || 'td')) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) % 1000000 + 1
}
// Статы башни на уровне lv (1..3) с усилением поддержки buff (0..).
export function towerStats(kind, lv = 1) {
  const b = TOWERS[kind], u = UP[lv - 1]
  if (!u) return { ...b }
  return { ...b, dmg: b.dmg * u.dmg, poison: b.poison ? b.poison * u.dmg : 0, range: b.range + u.range, rate: b.rate * u.rate, buff: b.buff ? b.buff * (1 + 0.6 * (lv - 1)) : 0, haste: b.haste ? b.haste * (1 + 0.5 * (lv - 1)) : 0, chain: b.chain ? b.chain + lv - 1 : 0, slow: b.slow ? Math.min(0.7, b.slow + 0.08 * (lv - 1)) : 0 }
}
// Цена улучшения на уровень lv+1 (null на последнем).
export const upCost = (kind, lv, k = 1) => (lv >= LEVELS ? null : Math.round(TOWERS[kind].cost * UP[lv].cost * k / 5) * 5)
