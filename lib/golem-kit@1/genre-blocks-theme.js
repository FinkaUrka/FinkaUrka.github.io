/*
 * genre-blocks-theme.js: тема движка «мир из блоков» (genre-blocks.js): песочница и выживание.
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, режим (creative, survival), камера
 * (first, behind), мир (биомы, размер, холмы, вода, деревья, пещеры, руды, зерно), сутки, цели по шагам (gather
 * build survive find или sandbox), герой, стартовые предметы, свои блоки и предметы, рецепты, ночные жители и
 * животные (модели бестиария), тексты, музыка, звуки, баланс, drops (выпавшие предметы), world.physics (живой мир:
 * genre-blocks-phys.js), stations (верстак и печь: genre-blocks-stations.js), world.dark (тёмные пещеры и факел),
 * worldMenu и modes (меню мира: genre-blocks-menu.js). normalizeTheme(raw) никогда не бросает: битое и
 * пустое заменяет значениями по умолчанию и пишет замечания (warnings). checkTheme(raw) то же для тестов.
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreBlocks.test.mjs).
 */
import { cleanLook, cleanText, STYLES, STYLES_REAL, SETTINGS, MOODS } from './genre-topdown-theme.js'
import { cleanModel } from './genre-topdown-hooks.js'
import { cleanSounds } from './genre-sounds.js'
import { cleanCamera } from './genre-camera.js'
import { BLOCKS, ITEMS, RECIPES, RECIPES_STATIONS, RECIPE_TORCH, STATIONS, ID, NAMES, COLORS, BIOMES, BIOME_NAMES, BIOME_ALIAS, SETTING_BIOME, MOB_ROLES, ROLE_ALIAS, SIZES, OWN_FROM, OWN_MAX, CREATIVE_HOT, STACK } from './genre-blocks-data.js'
import { PATTERN, PATTERNS } from './genre-blocks-atlas.js'

export { cleanText, STYLES, SETTINGS, MOODS }
export const LANGS = ['ru', 'en', 'pt']
export const MODES = ['survival', 'creative']
export const CAMERAS = ['first', 'behind']
// Цели шага: добыть предмет, поставить блоки, пережить ночи, найти реликвии; sandbox: без цели.
export const GOALS = ['gather', 'build', 'survive', 'find', 'sandbox']
export const MAX_GOALS = 6
const GOAL_ALIAS = { collect: 'gather', mine: 'gather', craft: 'gather', get: 'gather', make: 'gather', place: 'build', construct: 'build', house: 'build', nights: 'survive', night: 'survive', hold: 'survive', search: 'find', explore: 'find', treasure: 'find', free: 'sandbox', none: 'sandbox', creative: 'sandbox' }
const MODE_ALIAS = { sandbox: 'creative', build: 'creative', peaceful: 'creative', free: 'creative', survive: 'survival', hardcore: 'survival', adventure: 'survival' }
const CAM_ALIAS = { fps: 'first', 'first-person': 'first', firstperson: 'first', eyes: 'first', fpv: 'first', '1st': 'first' }
export const SOUND_KEYS = ['break', 'place', 'step', 'pickup', 'hurt', 'eat', 'craft', 'hit', 'kill', 'explode', 'night', 'win', 'lose']

export const TEXTS = {
  ru: {
    hp: 'Здоровье', food: 'Сытость', day: 'День {n}', night: 'Ночь {n}', nightComes: 'Наступает ночь', dawn: 'Рассвет', dusk: 'Скоро ночь',
    gather: 'Добудь: {name} {a}/{b}', build: 'Поставь блоков: {a}/{b}', buildOf: 'Поставь: {name} {a}/{b}', survive: 'Переживи ночей: {a}/{b}', find: 'Найди: {name} {a}/{b}', sandbox: 'Свободная игра', step: 'Шаг {n} из {m}',
    bag: 'Рюкзак', craft: 'Создать', canMake: 'Можно сделать', needMore: 'Не хватает', allBlocks: 'Все блоки', needTool: 'Нужна кирка получше', full: 'Рюкзак полон', edge: 'Край мира',
    win: 'Победа', lose: 'Ты погиб', free: 'Цель выполнена. Мир твой: строй дальше', intro: 'Строй, добывай и исследуй', relicGot: 'Найдено: {name}', dist: '{n} м', hungry: 'Нужно поесть', stepDone: 'Шаг выполнен', canCraft: 'В рюкзаке есть что создать',
    kegTip: 'Нажми на бочонок ещё раз: загорится фитиль. Потом отойди',
    atBench: 'Нужен верстак рядом', atFurnace: 'Нужна печь рядом', benchTitle: 'Верстак', furnaceTitle: 'Печь', smelting: 'Плавится', benchTip: 'Поставь верстак и нажми на него: откроются его рецепты',
    modeLabel: 'Режим', worldLabel: 'Мир', continueWorld: 'Мой мир', seedLabel: 'Зерно мира', randomSeed: 'Случайное', create: 'Создать', loading: 'Загружаем мир',
    newWorld: 'Новый мир', sure: 'Точно? Мир сотрётся', bagHint: 'Нажми на место: предмет встанет в выбранную ячейку панели', pickHint: 'Нажми на блок: он встанет в выбранную ячейку панели', saved: 'Мир сохранён', fly: 'Полёт', broken: 'Сломано', placed: 'Поставлено', days: 'Дней', close: 'Закрыть', creative: 'Творчество', survival: 'Выживание',
    walker: 'Ночной бродяга', runner: 'Ползун', flyer: 'Летун', bomber: 'Взрывун', brute: 'Громила', animal: 'Зверь', hero: 'Герой',
    keys: ['Мышь: обзор (щелчок захватывает)', 'Левая кнопка: ломать и бить, правая: ставить и есть', 'WASD: ходьба, пробел: прыжок, Shift: бег', '1-9 и колесо: предмет, E: рюкзак и создание'],
    keysFly: 'F: полёт, пробел вверх, C вниз',
    touch: ['Левый стик: ходьба, правая половина: обзор', 'Кнопки: ломать, ставить, прыжок, рюкзак'],
  },
  en: {
    hp: 'Health', food: 'Food', day: 'Day {n}', night: 'Night {n}', nightComes: 'Night is coming', dawn: 'Dawn', dusk: 'Night is near',
    gather: 'Get: {name} {a}/{b}', build: 'Place blocks: {a}/{b}', buildOf: 'Place: {name} {a}/{b}', survive: 'Survive nights: {a}/{b}', find: 'Find: {name} {a}/{b}', sandbox: 'Free play', step: 'Step {n} of {m}',
    bag: 'Backpack', craft: 'Craft', canMake: 'You can make', needMore: 'Missing', allBlocks: 'All blocks', needTool: 'A better pickaxe is needed', full: 'Backpack is full', edge: 'Edge of the world',
    win: 'Victory', lose: 'You died', free: 'Goal done. The world is yours: keep building', intro: 'Build, mine and explore', relicGot: 'Found: {name}', dist: '{n} m', hungry: 'You need to eat', stepDone: 'Step done', canCraft: 'Open the backpack: you can craft',
    kegTip: 'Use the keg once more: the fuse lights. Then step back',
    atBench: 'A workbench is needed nearby', atFurnace: 'A furnace is needed nearby', benchTitle: 'Workbench', furnaceTitle: 'Furnace', smelting: 'Smelting', benchTip: 'Place the workbench and use it: its recipes open',
    modeLabel: 'Mode', worldLabel: 'World', continueWorld: 'My world', seedLabel: 'World seed', randomSeed: 'Random', create: 'Create', loading: 'Loading the world',
    newWorld: 'New world', sure: 'Sure? The world will be erased', bagHint: 'Click a slot: the item goes to the selected hotbar slot', pickHint: 'Click a block: it goes to the selected hotbar slot', saved: 'World saved', fly: 'Fly', broken: 'Broken', placed: 'Placed', days: 'Days', close: 'Close', creative: 'Creative', survival: 'Survival',
    walker: 'Night walker', runner: 'Crawler', flyer: 'Flyer', bomber: 'Burster', brute: 'Brute', animal: 'Animal', hero: 'Hero',
    keys: ['Mouse: look (click to capture)', 'Left button: break and hit, right: place and eat', 'WASD: move, Space: jump, Shift: run', '1-9 and wheel: item, E: backpack and crafting'],
    keysFly: 'F: fly, Space up, C down',
    touch: ['Left stick: move, right half: look', 'Buttons: break, place, jump, backpack'],
  },
  pt: {
    hp: 'Vida', food: 'Fome', day: 'Dia {n}', night: 'Noite {n}', nightComes: 'A noite está chegando', dawn: 'Amanhecer', dusk: 'A noite está perto',
    gather: 'Consiga: {name} {a}/{b}', build: 'Coloque blocos: {a}/{b}', buildOf: 'Coloque: {name} {a}/{b}', survive: 'Sobreviva noites: {a}/{b}', find: 'Encontre: {name} {a}/{b}', sandbox: 'Jogo livre', step: 'Passo {n} de {m}',
    bag: 'Mochila', craft: 'Criar', canMake: 'Você pode fazer', needMore: 'Falta', allBlocks: 'Todos os blocos', needTool: 'Precisa de uma picareta melhor', full: 'A mochila está cheia', edge: 'Fim do mundo',
    win: 'Vitória', lose: 'Você morreu', free: 'Objetivo cumprido. O mundo é seu: continue construindo', intro: 'Construa, minere e explore', relicGot: 'Encontrado: {name}', dist: '{n} m', hungry: 'Você precisa comer', stepDone: 'Passo concluído', canCraft: 'Abra a mochila: dá para criar',
    kegTip: 'Use o barril de novo: o pavio acende. Depois se afaste',
    atBench: 'Precisa de uma bancada por perto', atFurnace: 'Precisa de uma fornalha por perto', benchTitle: 'Bancada', furnaceTitle: 'Fornalha', smelting: 'Fundindo', benchTip: 'Coloque a bancada e use: as receitas dela abrem',
    modeLabel: 'Modo', worldLabel: 'Mundo', continueWorld: 'Meu mundo', seedLabel: 'Semente do mundo', randomSeed: 'Aleatória', create: 'Criar', loading: 'Carregando o mundo',
    newWorld: 'Novo mundo', sure: 'Certeza? O mundo será apagado', bagHint: 'Toque num espaço: o item vai para o espaço escolhido da barra', pickHint: 'Toque num bloco: ele vai para o espaço escolhido da barra', saved: 'Mundo salvo', fly: 'Voar', broken: 'Quebrados', placed: 'Colocados', days: 'Dias', close: 'Fechar', creative: 'Criativo', survival: 'Sobrevivência',
    walker: 'Andarilho noturno', runner: 'Rastejador', flyer: 'Voador', bomber: 'Estourador', brute: 'Brutamontes', animal: 'Animal', hero: 'Herói',
    keys: ['Mouse: olhar (clique para capturar)', 'Botão esquerdo: quebrar e bater, direito: colocar e comer', 'WASD: andar, Espaço: pular, Shift: correr', '1-9 e roda: item, E: mochila e criação'],
    keysFly: 'F: voar, Espaço sobe, C desce',
    touch: ['Analógico esquerdo: andar, metade direita: olhar', 'Botões: quebrar, colocar, pular, mochila'],
  },
}
const TEXT_KEYS = ['intro', 'win', 'lose', 'free', 'nightComes', 'dawn', 'dusk', 'hungry']
const TITLE = { ru: 'Мир из блоков', en: 'Block World', pt: 'Mundo de Blocos' }
// Номер первого блока движка, добавленного позже своих блоков тем (gravel, keg и дальше).
const LATE_FROM = BLOCKS.findIndex((b) => b.key === 'gravel')
// Какого поля темы не хватает блоку движка ('' хватает): gravel и keg живут с world.physics, верстак и печь со
// stations, факел со stations или world.dark. Без поля блока нет ни в мире, ни в рецептах, ни в палитре.
const lacksOf = (world, stations) => (b) => (!b || b.own ? '' : b.phys && !world.physics ? 'world.physics' : b.need === 'stations' && !stations ? 'stations' : b.need === 'light' && !stations && !world.dark ? 'world.dark' : '')

const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const RESERVED = new Set(['air', 'constructor', '__proto__', 'prototype', 'toString'])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const idOf = (v) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, 20) : '')
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] === undefined ? m : o[k]))

// Мир: биомы, размер и поправки рельефа.
function cleanWorld(raw, setting, warn) {
  const r = typeof raw === 'string' ? { biome: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('world: a biome or { biome, size, ... } expected')
  const list = Array.isArray(r.biome) ? r.biome : Array.isArray(r.biomes) ? r.biomes : r.biome !== undefined ? [r.biome] : []
  const biomes = []
  for (const b of list.slice(0, 3)) {
    let k = idOf(b)
    k = own(BIOME_ALIAS, k) || k
    if (BIOME_NAMES.includes(k)) { if (!biomes.includes(k)) biomes.push(k) } else warn('world.biome: ' + BIOME_NAMES.join(' '))
  }
  if (list.length > 3) warn('world.biome: up to 3')
  if (!biomes.length) biomes.push(SETTING_BIOME[setting] || 'forest')
  // Свод пещеры на весь мир: с другими биомами не смешивается.
  if (biomes.includes('cave') && biomes.length > 1) { warn('world.biome: cave is not mixed with other biomes'); biomes.length = 0; biomes.push('cave') }
  const size = own(SIZES, r.size) ? r.size : (r.size !== undefined && warn('world.size: small, medium or large'), 'medium')
  for (const k of ['hills', 'water', 'trees', 'ores']) if (r[k] !== undefined && typeof r[k] !== 'number') warn('world.' + k + ': a number expected')
  // physics: the living world (genre-blocks-phys.js): loose blocks fall, trees fall, liquids flow, kegs blast, gravel in the rock.
  if (r.physics !== undefined && typeof r.physics !== 'boolean') warn('world.physics: true or false')
  // dark: caves are really dark under a roof, a torch or a lamp is needed; the item in the hand lights the place around the hero.
  if (r.dark !== undefined && typeof r.dark !== 'boolean') warn('world.dark: true or false')
  // houses: 0-8 houses near the start (genre-blocks-town.js): a sandbox to wreck, raid or live in.
  if (r.houses !== undefined && !(typeof r.houses === 'number' && r.houses >= 0 && r.houses <= 8)) warn('world.houses: 0-8')
  return {
    biomes, size, hills: num(r.hills, 1, 0, 2), water: num(r.water, 1, 0, 2), trees: num(r.trees, 1, 0, 3), ores: num(r.ores, 1, 0, 4), caves: r.caves === undefined ? true : !!r.caves,
    gravity: num(r.gravity, BIOMES[biomes[0]].gravity || 1, 0.3, 1.5), physics: r.physics === true, dark: r.dark === true, houses: Math.round(num(r.houses, 0, 0, 8)),
  }
}

// Блоки и предметы темы: таблица блоков (свои встают с OWN_FROM), предметы, имена, цвета и плитки атласа.
function cleanRegistry(raw, world, lang, warn, stations) {
  const biome = BIOMES[world.biomes[0]]
  const blocks = BLOCKS.map((b) => ({ ...b, tiles: b.tiles.slice() }))
  // Со станками железная и золотая руда падают сами: слиток даёт печь.
  if (stations) for (const k of ['iron_ore', 'gold_ore']) delete blocks[ID[k]].drop
  // Таблица без прототипа: ключ вроде «constructor» из своего кода игры не находит в ней функцию.
  const items = Object.create(null)
  for (const [k, v] of Object.entries(ITEMS)) items[k] = { ...v }
  const names = { ...NAMES[lang], ...((biome.names && biome.names[lang]) || {}) }
  const colors = { ...COLORS, ...biome.colors }
  const patterns = { ...PATTERN }
  if (biome.tree.kind === 'shroom') patterns.leaves = 'cap'
  Object.assign(patterns, biome.patterns || {})
  let made = 0
  const blist = Array.isArray(raw.blocks) ? raw.blocks : []
  if (raw.blocks !== undefined && !Array.isArray(raw.blocks)) warn('blocks: a list expected')
  blist.slice(0, 24).forEach((b, i) => {
    if (!isObj(b)) return warn('blocks[' + i + ']: skipped')
    const id = idOf(b.id || b.name), where = 'blocks[' + i + ']'
    if (!id || RESERVED.has(id)) return warn(where + '.id: a name in latin letters')
    const at = blocks.findIndex((x) => x && x.key === id)
    const c = color(b.color), c2 = color(b.color2)
    if (b.color !== undefined && !c) warn(where + '.color: not a #hex color')
    if (at > 0) {
      // Блок движка: тема меняет имя и цвет (плитки его граней).
      if (cleanText(b.name, 24)) names[id] = cleanText(b.name, 24)
      if (c) { colors[id] = c; if (id === 'wood' && !c2) colors.log_top = c }
      if (c2) colors[id === 'wood' ? 'log_top' : id === 'bush' ? 'berry' : id + '_2'] = c2
      return
    }
    if (own(items, id)) return warn(where + '.id: "' + id + '" is an item')
    if (made >= OWN_MAX) return warn('blocks: up to ' + OWN_MAX + ' own blocks')
    const like = blocks.find((x) => x && x.key === idOf(b.like) && x.key !== 'air' && !x.liquid) || (b.like !== undefined && warn(where + '.like: a block of the engine'), blocks[3])
    const pattern = PATTERNS.includes(b.pattern) ? b.pattern : (b.pattern !== undefined && warn(where + '.pattern: ' + PATTERNS.join(' ')), patterns[like.tiles[1]] || 'flat')
    const glow = num(b.glow, like.glow, 0, 1)
    const drop = b.drop === undefined ? undefined : idOf(b.drop)
    if (b.ore !== undefined && !(typeof b.ore === 'number' || typeof b.ore === 'boolean')) warn(where + '.ore: a number 0-3')
    // ore: лежит в породе жилами (true как 1); без него блок только создаётся по рецепту или берётся в творчестве.
    blocks[OWN_FROM + made] = { ...like, key: id, tiles: [id, id, id], glow, light: glow > 0.3 ? Math.max(like.light, 6) : 0, hard: like.hard < 0 ? 1 : num(b.hard, like.hard, 0, 8), tier: Math.round(num(b.tier, like.tier, 0, 3)), drop, build: true, own: true, ore: b.ore === true ? 1 : num(b.ore, 0, 0, 3) }
    names[id] = cleanText(b.name, 24) || id
    colors[id] = c || colors[like.tiles[1]] || colors[like.key] || '#888888'
    if (c2) colors[id + '_2'] = c2
    patterns[id] = pattern
    made++
  })
  let madeItems = 0
  const ilist = Array.isArray(raw.items) ? raw.items : []
  if (raw.items !== undefined && !Array.isArray(raw.items)) warn('items: a list expected')
  ilist.slice(0, 24).forEach((it, i) => {
    if (!isObj(it)) return warn('items[' + i + ']: skipped')
    const id = idOf(it.id || it.name), where = 'items[' + i + ']'
    if (!id || RESERVED.has(id)) return warn(where + '.id: a name in latin letters')
    const c = color(it.color)
    if (it.color !== undefined && !c) warn(where + '.color: not a #hex color')
    if (blocks.some((x) => x && x.key === id)) return warn(where + '.id: "' + id + '" is a block')
    if (own(items, id) && !items[id].own) { if (cleanText(it.name, 24)) names[id] = cleanText(it.name, 24); if (c) colors[id] = c; return }
    if (madeItems >= OWN_MAX) return warn('items: up to ' + OWN_MAX + ' own items')
    const like = own(ITEMS, idOf(it.like)) ? idOf(it.like) : (it.like !== undefined && warn(where + '.like: ' + Object.keys(ITEMS).join(' ')), 'gem')
    items[id] = { ...ITEMS[like], like, own: true }
    if (items[id].kind === 'food') items[id].food = Math.round(num(it.food, ITEMS[like].food, 1, 20))
    names[id] = cleanText(it.name, 24) || id
    colors[id] = c || colors[like] || '#cccccc'
    madeItems++
  })
  // Битая ссылка drop своего блока: падает сам блок.
  blocks.forEach((b) => { if (b && b.own && b.drop !== undefined && b.drop !== '' && !own(items, b.drop) && !blocks.some((x) => x && x.key === b.drop)) { warn('blocks: drop "' + b.drop + '" is unknown'); b.drop = undefined } })
  // Плитки атласа: по одной на имя; второй цвет у составных (дёрн, руда, годовые кольца, цветок, куст, реликвия).
  const rockKey = biome.rock, tiles = [], seen = new Set()
  const second = (t, key) => colors[t + '_2'] || (t === 'grass_side' || t === 'snow_side' ? colors.dirt : t.endsWith('_ore') ? colors[rockKey] : t === 'log_top' ? colors.wood : t === 'cactus_top' ? colors.cactus : t === 'flower' ? colors.tallgrass : t === 'bush' ? colors.berry : t === 'relic' ? colors.gem_ore : t === 'bench' ? colors.bench_top : colors[key + '_2'])
  const first = (t) => (t === 'grass_side' ? colors.grass : t === 'snow_side' ? colors.snow : t === 'log' ? colors.wood : t === 'cactus_top' ? colors.cactus : colors[t])
  // Блоки движка, добавленные после своих блоков тем (номера от LATE_FROM), идут в атлас последними: плитки
  // прежних блоков и своих блоков темы остаются на своих местах и с прежним зерном.
  for (const b of [...blocks.slice(0, LATE_FROM), ...blocks.slice(OWN_FROM), ...blocks.slice(LATE_FROM, OWN_FROM)]) {
    if (!b || b.key === 'air') continue
    for (const t of b.tiles) { if (seen.has(t)) continue; seen.add(t); tiles.push({ name: t, pattern: patterns[t] || 'flat', color: first(t) || '#888888', color2: second(t, b.key), glow: b.glow > 0.5 }) }
  }
  return { blocks, items, names, colors, tiles }
}

function cleanGoals(raw, mode, reg, lang, warn, lacks, stations) {
  const list = raw === undefined ? null : typeof raw === 'string' ? [{ type: raw }] : Array.isArray(raw) ? raw : isObj(raw) ? [raw] : (warn('goals: a list of steps expected'), null)
  const has = (k) => own(reg.items, k) || reg.blocks.some((b) => b && b.key === k && b.key !== 'air')
  const out = []
  let sandbox = false
  if (list && list.length > MAX_GOALS) warn('goals: up to ' + MAX_GOALS + ' steps')
  for (const [i, g0] of (list || []).slice(0, MAX_GOALS).entries()) {
    const g = typeof g0 === 'string' ? { type: g0 } : isObj(g0) ? g0 : {}, where = 'goals[' + i + ']'
    let type = String(g.type || '').toLowerCase()
    type = own(GOAL_ALIAS, type) || type
    if (!GOALS.includes(type)) { warn(where + '.type: ' + GOALS.join(' ')); continue }
    if (type === 'sandbox') { sandbox = true; continue }
    if (mode === 'creative' && (type === 'gather' || type === 'survive')) { warn(where + ': ' + type + ' needs mode survival, step dropped'); continue }
    if (type === 'gather') {
      let item = idOf(g.item || g.block)
      if (!has(item)) { warn(where + '.item: a block or item id'); continue }
      // Блок, из которого падает другое (руда даёт уголь, трава землю): цель считает то, что падает.
      const blk = reg.blocks.find((x) => x && x.key === item)
      if (lacks(blk)) { warn(where + '.item: "' + item + '" needs ' + lacks(blk) + ': true'); continue }
      if (blk && blk.drop !== undefined) { if (!blk.drop) { warn(where + '.item: "' + item + '" drops nothing'); continue } item = blk.drop }
      out.push({ type, item, count: Math.round(num(g.count, 10, 1, 200)) })
    } else if (type === 'build') {
      const block = g.block === undefined ? '' : idOf(g.block), b0 = reg.blocks.find((x) => x && x.key === block), b = lacks(b0) ? null : b0
      if (block && !(b && b.build)) warn(where + (b0 && !b ? '.block: "' + block + '" needs ' + lacks(b0) + ': true' : '.block: a placeable block id'))
      out.push({ type, block: b && b.build ? block : '', count: Math.round(num(g.count, 24, 4, 300)) })
    } else if (type === 'survive') out.push({ type, nights: Math.round(num(g.nights !== undefined ? g.nights : g.count, 2, 1, 7)) })
    else {
      if (out.some((x) => x.type === 'find')) { warn(where + ': one find step per game'); continue }
      if (cleanText(g.name, 28)) reg.names.relic = cleanText(g.name, 28)
      out.push({ type, count: Math.round(num(g.count, 3, 1, 5)) })
    }
  }
  if (!out.length && !sandbox && mode === 'survival' && !list) {
    // Без целей в теме: короткий путь выживания; со станками он ведёт через верстак и печь.
    if (stations) out.push({ type: 'gather', item: 'wood', count: 6 }, { type: 'gather', item: 'bench', count: 1 }, { type: 'gather', item: 'pick_stone', count: 1 }, { type: 'gather', item: 'furnace', count: 1 }, { type: 'build', block: '', count: 16 }, { type: 'survive', nights: 1 })
    else out.push({ type: 'gather', item: 'wood', count: 6 }, { type: 'gather', item: 'pick_wood', count: 1 }, { type: 'gather', item: 'stone', count: 12 }, { type: 'build', block: '', count: 16 }, { type: 'survive', nights: 1 })
  }
  return { goals: sandbox && !out.length ? [] : out, sandbox: !out.length }
}

// Строка цели шага на языке игры: { text, name }.
export function goalText(T, g, have = 0) {
  const X = T.texts, N = T.reg.names
  if (!g) return X.sandbox
  if (g.type === 'gather') return fill(X.gather, { name: N[g.item] || g.item, a: Math.min(have, g.count), b: g.count })
  if (g.type === 'build') return fill(g.block ? X.buildOf : X.build, { name: N[g.block] || g.block, a: Math.min(have, g.count), b: g.count })
  if (g.type === 'survive') return fill(X.survive, { a: Math.min(have, g.nights), b: g.nights })
  return fill(X.find, { name: N.relic, a: Math.min(have, g.count), b: g.count })
}

function cleanMobs(raw, world, lang, warn, reg, lacks) {
  const biome = BIOMES[world.biomes[0]], X = TEXTS[lang]
  if (raw === false || raw === null) return {}
  const list = Array.isArray(raw) && raw.length ? raw.slice(0, 6) : biome.mobs.map((m) => ({ id: m.role, role: m.role, model: m.model }))
  if (raw !== undefined && !(Array.isArray(raw) && raw.length)) warn('mobs: a list or false expected, biome mobs used')
  const out = {}
  list.forEach((m, i) => {
    if (!isObj(m)) return warn('mobs[' + i + ']: skipped')
    let role = String(m.role || '').toLowerCase()
    role = own(ROLE_ALIAS, role) || role
    if (!own(MOB_ROLES, role)) { warn('mobs[' + i + '].role: ' + Object.keys(MOB_ROLES).join(' ')); role = 'walker' }
    let id = idOf(m.id || m.name) || role + i
    if (RESERVED.has(id) || own(out, id)) id += '_' + i
    const st = MOB_ROLES[role], where = 'mobs[' + i + ']'
    // model: имя модели бестиария строкой (или в look.model); список деталей — своя фигура.
    const lookRaw = isObj(m.look) ? { ...m.look } : {}
    if (typeof m.model === 'string' && lookRaw.model === undefined) lookRaw.model = m.model
    if (lookRaw.color === undefined && m.color !== undefined) lookRaw.color = m.color
    const look = cleanLook(lookRaw, warn, where + '.look')
    // drop: что падает с жителя, когда его убил герой (предмет или блок для стройки); без поля ничего.
    const dk = idOf(m.drop), db = reg.blocks.find((x) => x && x.key === dk && x.build && !lacks(x)), drop = own(reg.items, dk) || db ? dk : (m.drop !== undefined && warn(where + '.drop: a block or item id'), '')
    out[id] = {
      id, role, name: cleanText(m.name, 24) || X[role], look, model: Array.isArray(m.model) ? cleanModel(m.model, warn, where + '.model') : null, drop,
      hp: num(m.hp, st.hp, 1, 500), speed: num(m.speed, st.speed, 0.6, 7), damage: num(m.damage, st.damage, 0, 20), size: num(m.size, st.size, 0.5, 2.2), from: Math.round(num(m.from, st.from, 1, 7)), w: num(m.weight, st.w, 0, 20),
    }
    // Запасной вид, пока модель грузится или её нет (архив без библиотеки моделей): зверёк цвета роли.
    out[id].plain = { kind: 'creature', color: { walker: '#5a7a4a', runner: '#6a4a3a', flyer: '#4a4a6a', bomber: '#4aa04a', brute: '#7a3a3a' }[role], angry: true, build: role === 'brute' ? 'heavy' : role === 'runner' ? 'slim' : 'normal' }
    if (!Object.keys(look).length && !out[id].model) out[id].look = { ...out[id].plain }
  })
  return out
}
function cleanAnimals(raw, world, lang, reg, warn) {
  const biome = BIOMES[world.biomes[0]]
  if (raw === false || raw === null) return []
  const list = Array.isArray(raw) && raw.length ? raw.slice(0, 4) : biome.animals
  if (raw !== undefined && !(Array.isArray(raw) && raw.length)) warn('animals: a list or false expected, biome animals used')
  const out = []
  list.forEach((a, i) => {
    if (!isObj(a)) return warn('animals[' + i + ']: skipped')
    const lookRaw = isObj(a.look) ? { ...a.look } : {}
    if (typeof a.model === 'string' && lookRaw.model === undefined) lookRaw.model = a.model
    const look = cleanLook(lookRaw, warn, 'animals[' + i + '].look'), drop = idOf(a.drop)
    out.push({ id: 'animal' + i, role: 'animal', name: cleanText(a.name, 24) || TEXTS[lang].animal, look: Object.keys(look).length ? look : { kind: 'creature', color: '#c9a070', shape: 'round' }, plain: { kind: 'creature', color: '#c9a070', shape: 'round' }, model: null, hp: num(a.hp, 8, 1, 60), speed: 1.2, damage: 0, size: num(a.size, 0.8, 0.4, 1.6), drop: own(reg.items, drop) ? drop : 'meat' })
  })
  return out
}

function cleanRecipes(raw, reg, mode, warn, lacks, stations) {
  const has = (k) => own(reg.items, k) || reg.blocks.some((b) => b && b.key === k && b.key !== 'air')
  const out = []
  if (raw !== undefined && !Array.isArray(raw)) warn('recipes: a list expected')
  for (const [i, r] of (Array.isArray(raw) ? raw : []).slice(0, 16).entries()) {
    const where = 'recipes[' + i + ']'
    if (!isObj(r) || !isObj(r.in)) { warn(where + ': { out, n, in: { id: count } } expected'); continue }
    const o = idOf(r.out)
    if (!has(o)) { warn(where + '.out: a block or item id'); continue }
    const inp = {}
    let bad = false
    for (const [k, v] of Object.entries(r.in).slice(0, 4)) { const id = idOf(k); if (!has(id) || id === o) { warn(where + '.in.' + String(k).slice(0, 20) + ': a block or item id'); bad = true } else inp[id] = Math.round(num(v, 1, 1, 64)) }
    if (bad || !Object.keys(inp).length) continue
    const rec = { out: o, n: Math.round(num(r.n !== undefined ? r.n : r.count, 1, 1, 64)), in: inp }
    // at: у какого станка собирается; без stations поле молча уходит (рецепт собирается руками).
    if (stations && r.at !== undefined) { if (STATIONS.includes(r.at)) rec.at = r.at; else warn(where + '.at: ' + STATIONS.join(' or ')) }
    out.push(rec)
  }
  // Рецепты темы первыми; рецепт движка с тем же итогом уходит. Со станками набор движка другой.
  const gone = (k) => !!lacks(reg.blocks.find((b) => b && b.key === k))
  for (const r of stations ? RECIPES_STATIONS : [...RECIPES, RECIPE_TORCH]) if (!out.some((x) => x.out === r.out) && !gone(r.out) && !Object.keys(r.in).some(gone)) out.push({ ...r, in: { ...r.in } })
  return out
}

// Режимы, которые игрок выбирает в меню: режим темы первым, чужие слова уходят с замечанием, повторов нет.
function cleanModes(raw, mode, warn) {
  const out = [mode]
  if (raw === undefined) return out
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  let bad = !Array.isArray(raw) && typeof raw !== 'string'
  for (const m of list.slice(0, 6)) {
    const k0 = String(m).toLowerCase(), k = own(MODE_ALIAS, k0) || k0
    if (!MODES.includes(k)) bad = true
    else if (!out.includes(k)) out.push(k)
  }
  if (bad) warn('modes: ' + MODES.join(' '))
  return out
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  // Реализм (look3d-real-stage.js): свет, туман, отражения и зерно; блоки со своим атласом, смена дня и ночи своя.
  const style = STYLES_REAL.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: unknown'), 'voxel')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'nature')
  let mode = String(raw.mode === undefined ? 'survival' : raw.mode).toLowerCase()
  mode = own(MODE_ALIAS, mode) || mode
  if (!MODES.includes(mode)) { warn('mode: survival or creative'); mode = 'survival' }
  const camRaw = typeof raw.camera === 'string' ? (own(CAM_ALIAS, raw.camera.trim().toLowerCase()) || raw.camera) : raw.camera
  const camera = cleanCamera(camRaw, CAMERAS, 'first', warn, { top: 'behind', three4: 'behind', iso: 'behind' })
  const world = cleanWorld(raw.world, setting, warn)
  // stations: the workbench and the furnace (genre-blocks-stations.js): tools are made at the bench, ore is smelted in the furnace.
  if (raw.stations !== undefined && typeof raw.stations !== 'boolean') warn('stations: true or false')
  const stations = raw.stations === true, lacks = lacksOf(world, stations)
  const reg = cleanRegistry(raw, world, lang, warn, stations)
  const { goals, sandbox } = cleanGoals(raw.goals !== undefined ? raw.goals : raw.objective, mode, reg, lang, warn, lacks, stations)
  const tr = isObj(raw.time) ? raw.time : {}
  if (raw.time !== undefined && !isObj(raw.time)) warn('time: { day, night, start } expected')
  const time = { day: Math.round(num(tr.day, 200, 40, 900)), night: Math.round(num(tr.night, 110, 30, 600)), start: tr.start === 'night' || tr.start === 'dusk' ? tr.start : (tr.start !== undefined && tr.start !== 'day' && warn('time.start: day, dusk or night'), 'day') }
  const hr = isObj(raw.hero) ? raw.hero : {}
  if (raw.hero !== undefined && !isObj(raw.hero)) warn('hero: an object expected')
  const hero = { name: cleanText(hr.name, 24) || TEXTS[lang].hero, hp: Math.round(num(hr.hp, 20, 6, 60)), look: cleanLook(hr.look || {}, warn, 'hero.look'), model: cleanModel(hr.model, warn, 'hero.model') }
  const has = (k) => own(reg.items, k) || reg.blocks.some((b) => b && b.key === k && b.build)
  const start = []
  if (raw.start !== undefined && !Array.isArray(raw.start)) warn('start: a list of { item, count } expected')
  for (const [i, s] of (Array.isArray(raw.start) ? raw.start : []).slice(0, 9).entries()) {
    const item = idOf(isObj(s) ? s.item || s.id : s)
    if (!has(item)) { warn('start[' + i + '].item: a block or item id'); continue }
    const miss = lacks(reg.blocks.find((x) => x && x.key === item))
    if (miss) { warn('start[' + i + '].item: "' + item + '" needs ' + miss + ': true'); continue }
    start.push({ item, n: Math.round(num(isObj(s) ? (s.count !== undefined ? s.count : s.n) : 1, 1, 1, STACK)) })
  }
  const recipes = cleanRecipes(raw.recipes, reg, mode, warn, lacks, stations)
  const mobs = mode === 'creative' ? {} : cleanMobs(raw.mobs, world, lang, warn, reg, lacks)
  const animals = cleanAnimals(raw.animals, world, lang, reg, warn)
  const tx = isObj(raw.texts) ? raw.texts : {}
  const texts = { ...TEXTS[lang] }
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 140) || texts[k]
  const defMusic = BIOMES[world.biomes[0]].night || setting === 'space' ? 'space' : setting === 'medieval' || setting === 'fantasy' ? 'medieval' : 'adventure'
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), defMusic)
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  const b = isObj(raw.balance) ? raw.balance : {}
  const balance = { hunger: num(b.hunger, 1, 0, 3), mobs: num(b.mobs, 1, 0, 3), mobHp: num(b.mobHp, 1, 0.3, 3), mobDamage: num(b.mobDamage, 1, 0, 3), mining: num(b.mining, 1, 0.5, 4) }
  // Палитра творчества: блоки для стройки (свои блоки темы первыми).
  const palette = reg.blocks.filter((x) => x && x.build && !lacks(x)).sort((x, y) => (y.own ? 1 : 0) - (x.own ? 1 : 0)).map((x) => x.key)
  // Creative with a living world (a sandbox to blow up): the keg in slot 1 and a pickaxe in slot 2 from the start.
  const wreck = mode === 'creative' && world.physics && palette.includes('keg') ? ['keg', 'pick_iron'] : []
  const hot = [...new Set([...wreck, ...palette.filter((k) => reg.blocks.find((x) => x && x.key === k).own), ...CREATIVE_HOT])].slice(0, 9)
  // drops: broken blocks and loot fall out as items and fly to the hero (genre-blocks-drops.js). Off: straight to the backpack.
  if (raw.drops !== undefined && typeof raw.drops !== 'boolean') warn('drops: true or false')
  const drops = raw.drops === true
  // worldMenu: the lobby gets the World tile (continue or a new world with a seed); modes: the modes the player may pick in the lobby.
  if (raw.worldMenu !== undefined && typeof raw.worldMenu !== 'boolean') warn('worldMenu: true or false')
  const worldMenu = raw.worldMenu === true, modes = cleanModes(raw.modes, mode, warn)
  const theme = {
    title: cleanText(raw.title, 60, true) || TITLE[lang], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, mode, camera, world, reg, goals, sandbox, time, hero, start, recipes, mobs, animals, texts, music, sounds, balance, palette, hot, drops, stations, worldMenu, modes,
    seed: Math.round(num(raw.seed, 7, 1, 1e6)),
  }
  if (tx.intro === undefined) texts.intro = goals.length ? goalText(theme, goals[0], 0).replace(/\s*0\/\d+$/, '') : TEXTS[lang].intro
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}
