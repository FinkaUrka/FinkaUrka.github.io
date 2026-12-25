/*
 * genre-rpg-rules.js: правила RPG без DOM, Phaser и three: добыча с редкостью и случайными характеристиками, опыт и
 * уровни, сумка и надетое (оружие, броня, амулет), зелья, золото, задание главы по этапам (задание, вожак, сундук),
 * сохранение героя. Бой сюда только сообщает (убит враг, подобрана вещь), вид только читает. Модуль общий: им
 * пользуется 2D-движок genre-rpg.js, позже тем же способом подключается 3D-вид сверху.
 *
 *   const R = makeRules({ names: { weapon: [...], armor: [...], amulet: [...] }, rng })
 *   const hero = R.newHero({ hp: 100, damage: 12 })
 *   R.stats(hero) -> { maxHp, dmg, armor, crit, speed, leech, power }
 *   R.gainXp(hero, n) -> сколько уровней взято;  R.rollItem(lvl, { min, slot }) -> вещь
 *   R.take(hero, item) -> { equipped | sold };  R.equip(hero, id);  R.sell(hero, id);  R.best(hero) -> вещь лучше надетой
 *   R.drink(hero, hp, maxHp) -> новое здоровье;  R.buyPotion(hero)
 *   const goals = makeGoals({ type: 'kill', count: 8 });  goals.on('kill') -> 'boss' | 'chest' | 'done' | null
 *   saveHero(hero) -> простые данные;  loadHero(data) -> герой или null
 */
export const RARITIES = [
  { key: 'common', k: 1, weight: 58, affixes: 0, color: '#d9d4c6' },
  { key: 'magic', k: 1.35, weight: 28, affixes: 1, color: '#5aa8ff' },
  { key: 'rare', k: 1.8, weight: 11, affixes: 2, color: '#ffd23f' },
  { key: 'legendary', k: 2.5, weight: 3, affixes: 3, color: '#ff8a2e' },
]
export const SLOTS = ['weapon', 'armor', 'amulet']
export const STATS = ['dmg', 'armor', 'hp', 'crit', 'speed', 'leech']
export const MAIN = { weapon: 'dmg', armor: 'armor', amulet: 'hp' }
// Вес характеристики в «силе» вещи: по ней сравнение с надетой.
export const WEIGHT = { dmg: 3, armor: 3, hp: 0.5, crit: 1.6, speed: 1.2, leech: 4 }
export const BAG_MAX = 12
export const POTION_MAX = 5
export const POTION_HEAL = 0.45
export const POTION_PRICE = 25
export const LEVEL_MAX = 20
export const LEVEL_HP = 12
export const LEVEL_DMG = 2
export const xpNeed = (level) => Math.round(60 * Math.pow(1.5, Math.max(1, level) - 1))
// Новый уровень лечит на долю здоровья (не до полного: иначе здоровье в главе ничего не значит).
export const LEVEL_HEAL = 0.35
// Урон по герою с бронёй: броня 60 режет урон вдвое.
export const afterArmor = (raw, armor) => Math.max(1, Math.round((raw * 60) / (60 + Math.max(0, armor))))

export function mulberry(seed) {
  let a = (seed | 0) || 1
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export const powerOf = (stats) => Math.round(STATS.reduce((s, k) => s + (stats[k] || 0) * WEIGHT[k], 0))
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const int = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d)

export function makeRules(o = {}) {
  const rng = typeof o.rng === 'function' ? o.rng : mulberry(o.seed || 1)
  const names = { weapon: ['Blade'], armor: ['Armor'], amulet: ['Amulet'], ...(isObj(o.names) ? o.names : {}) }
  const span = (a, b) => a + (b - a) * rng()

  // Редкость: веса, min поднимает нижнюю планку (сундук, вожак), luck сдвигает к редким.
  function rollRarity(min = 0, luck = 0) {
    const w = RARITIES.map((r, i) => (i < min ? 0 : r.weight * (i ? 1 + luck * i : 1)))
    let t = rng() * w.reduce((s, v) => s + v, 0)
    for (let i = 0; i < w.length; i++) { t -= w[i]; if (t < 0) return i }
    return RARITIES.length - 1
  }
  // Вещь уровня lvl: главная характеристика слота и случайные добавки по редкости.
  function rollItem(lvl = 1, p = {}) {
    const L = Math.max(1, lvl | 0), slot = SLOTS.includes(p.slot) ? p.slot : SLOTS[Math.floor(rng() * SLOTS.length)]
    const rarity = typeof p.rarity === 'number' ? Math.max(0, Math.min(3, p.rarity | 0)) : rollRarity(p.min || 0, p.luck || 0), R = RARITIES[rarity], v = span(0.88, 1.14)
    const stats = {}
    if (slot === 'weapon') stats.dmg = Math.max(1, Math.round((2 + 1.5 * L) * R.k * v))
    if (slot === 'armor') stats.armor = Math.max(1, Math.round((3 + 2.4 * L) * R.k * v))
    if (slot === 'amulet') stats.hp = Math.max(4, Math.round((10 + 7 * L) * R.k * v))
    const pool = STATS.filter((s) => s !== MAIN[slot])
    for (let i = 0; i < R.affixes && pool.length; i++) {
      const s = pool.splice(Math.floor(rng() * pool.length), 1)[0]
      stats[s] = s === 'crit' ? Math.round(span(3, 7) * (1 + rarity * 0.25)) : s === 'speed' ? Math.round(span(3, 6) * (1 + rarity * 0.2)) : s === 'leech' ? Math.max(1, Math.round(span(0.6, 1.4) * (1 + L * 0.25)))
        : s === 'hp' ? Math.round(span(5, 10) * (1 + L * 0.5)) : s === 'dmg' ? Math.max(1, Math.round(span(1, 2.2) * (1 + L * 0.35))) : Math.max(1, Math.round(span(1, 2.4) * (1 + L * 0.4)))
    }
    const list = names[slot] && names[slot].length ? names[slot] : [slot]
    return { id: 0, slot, rarity, name: list[Math.floor(rng() * list.length)], lvl: L, stats, power: powerOf(stats) }
  }

  function newHero(base = {}) {
    return { level: 1, xp: 0, gold: 0, potions: 2, baseHp: int(base.hp, 100, 20, 999), baseDmg: int(base.damage, 12, 1, 200), eq: { weapon: null, armor: null, amulet: null }, bag: [], next: 1 }
  }
  function stats(hero) {
    const sum = { dmg: 0, armor: 0, hp: 0, crit: 0, speed: 0, leech: 0 }
    for (const s of SLOTS) { const it = hero.eq[s]; if (it) for (const k of STATS) sum[k] += it.stats[k] || 0 }
    return {
      maxHp: hero.baseHp + LEVEL_HP * (hero.level - 1) + sum.hp, dmg: hero.baseDmg + LEVEL_DMG * (hero.level - 1) + sum.dmg, armor: sum.armor,
      crit: Math.min(60, 5 + sum.crit), speed: Math.min(1.4, 1 + sum.speed / 100), leech: sum.leech, power: SLOTS.reduce((s, k) => s + (hero.eq[k] ? hero.eq[k].power : 0), 0),
    }
  }
  function gainXp(hero, n) {
    let ups = 0
    hero.xp += Math.max(0, Math.round(n))
    while (hero.level < LEVEL_MAX && hero.xp >= xpNeed(hero.level)) { hero.xp -= xpNeed(hero.level); hero.level++; ups++ }
    if (hero.level >= LEVEL_MAX) hero.xp = Math.min(hero.xp, xpNeed(hero.level) - 1)
    return ups
  }
  const price = (it) => 4 + Math.round(it.power * 0.5)
  const find = (hero, id) => hero.bag.findIndex((it) => it.id === id)
  // Вещь в руки: пустой слот надевается сам, иначе в сумку; сумка полна: самая слабая продаётся.
  function take(hero, item) {
    const it = { ...item, stats: { ...item.stats }, id: hero.next++ }
    if (!hero.eq[it.slot]) { hero.eq[it.slot] = it; return { item: it, equipped: true } }
    hero.bag.push(it)
    if (hero.bag.length <= BAG_MAX) return { item: it, equipped: false }
    let w = 0
    for (let i = 1; i < hero.bag.length; i++) if (hero.bag[i].power < hero.bag[w].power) w = i
    const sold = hero.bag.splice(w, 1)[0]
    hero.gold += price(sold)
    return { item: it, equipped: false, sold, gold: price(sold) }
  }
  function equip(hero, id) {
    const i = find(hero, id)
    if (i < 0) return null
    const it = hero.bag.splice(i, 1)[0], old = hero.eq[it.slot]
    hero.eq[it.slot] = it
    if (old) hero.bag.push(old)
    return { item: it, old }
  }
  function sell(hero, id) {
    const i = find(hero, id)
    if (i < 0) return null
    const it = hero.bag.splice(i, 1)[0]
    hero.gold += price(it)
    return { item: it, gold: price(it) }
  }
  const isBetter = (hero, it) => !hero.eq[it.slot] || it.power > hero.eq[it.slot].power
  // Лучшая вещь сумки, что сильнее надетой в своём слоте (значок на кнопке сумки, выбор бота).
  function best(hero) {
    let b = null, gain = 0
    for (const it of hero.bag) { const g = it.power - (hero.eq[it.slot] ? hero.eq[it.slot].power : 0); if (g > gain) { gain = g; b = it } }
    return b
  }
  // Зелье: возвращает новое здоровье (то же, если пить нечего или здоровье полное).
  function drink(hero, hp, maxHp) {
    if (hero.potions <= 0 || hp >= maxHp || hp <= 0) return hp
    hero.potions--
    return Math.min(maxHp, hp + Math.ceil(maxHp * POTION_HEAL))
  }
  function addPotion(hero, n = 1) { const was = hero.potions; hero.potions = Math.min(POTION_MAX, hero.potions + n); return hero.potions - was }
  function buyPotion(hero) { if (hero.gold < POTION_PRICE || hero.potions >= POTION_MAX) return false; hero.gold -= POTION_PRICE; hero.potions++; return true }
  return { rng, rollRarity, rollItem, newHero, stats, gainXp, take, equip, sell, isBetter, best, drink, addPotion, buyPotion, price }
}

// Задание главы по этапам: 'quest' (kill N, find N), 'boss' (вожак), 'chest' (сундук), 'done'.
// on(what, n) продвигает этап событием боя: 'kill' | 'find' | 'boss' | 'chest'; возвращает новый этап или null.
export function makeGoals(def = {}) {
  const type = def.type === 'find' || def.type === 'boss' ? def.type : 'kill', need = type === 'boss' ? 0 : Math.max(1, def.count | 0 || 1)
  const g = {
    type, need, have: 0, stage: type === 'boss' ? 'boss' : 'quest',
    on(what, n = 1) {
      if (g.stage === 'quest' && what === type) { g.have = Math.min(need, g.have + n); if (g.have >= need) { g.stage = 'boss'; return 'boss' } return null }
      if (g.stage === 'boss' && what === 'boss') { g.stage = 'chest'; return 'chest' }
      if (g.stage === 'chest' && what === 'chest') { g.stage = 'done'; return 'done' }
      return null
    },
  }
  return g
}

// Сохранение: простые данные героя (уровень, опыт, золото, зелья, надетое, сумка).
const cleanItem = (it) => {
  if (!isObj(it) || !SLOTS.includes(it.slot) || !isObj(it.stats)) return null
  const stats = {}
  for (const k of STATS) { const v = int(it.stats[k], 0, 0, 9999); if (v) stats[k] = v }
  return { id: int(it.id, 0, 0, 1e6), slot: it.slot, rarity: int(it.rarity, 0, 0, 3), name: String(it.name || it.slot).slice(0, 24), lvl: int(it.lvl, 1, 1, 99), stats, power: powerOf(stats) }
}
export function saveHero(hero) {
  return { v: 1, level: hero.level, xp: hero.xp, gold: hero.gold, potions: hero.potions, baseHp: hero.baseHp, baseDmg: hero.baseDmg, next: hero.next, eq: { ...hero.eq }, bag: hero.bag.slice(), guns: hero.guns || null }
}
export function loadHero(d, base = {}) {
  if (!isObj(d) || d.v !== 1) return null
  const hero = { level: int(d.level, 1, 1, LEVEL_MAX), xp: int(d.xp, 0, 0, 1e7), gold: int(d.gold, 0, 0, 1e7), potions: int(d.potions, 0, 0, POTION_MAX), baseHp: int(base.hp, int(d.baseHp, 100, 20, 999), 20, 999), baseDmg: int(base.damage, int(d.baseDmg, 12, 1, 200), 1, 200), eq: { weapon: null, armor: null, amulet: null }, bag: [], next: 1 }
  if (isObj(d.eq)) for (const s of SLOTS) { const it = cleanItem(d.eq[s]); if (it && it.slot === s) hero.eq[s] = it }
  if (Array.isArray(d.bag)) for (const raw of d.bag.slice(0, BAG_MAX)) { const it = cleanItem(raw); if (it) hero.bag.push(it) }
  // Номера вещей заново по порядку: чужие и повторные номера из сохранения не нужны.
  let id = 1
  for (const it of [...SLOTS.map((s) => hero.eq[s]), ...hero.bag]) if (it) it.id = id++
  hero.next = id
  // Оружие стрельбы (genre-rpg-guns.js проверит его по теме при старте главы).
  if (isObj(d.guns) && Array.isArray(d.guns.list)) hero.guns = { cur: d.guns.cur | 0, list: d.guns.list.slice(0, 6).filter(isObj).map((g) => ({ k: g.k | 0, mag: g.mag | 0, reserve: g.reserve | 0 })) }
  return hero
}
