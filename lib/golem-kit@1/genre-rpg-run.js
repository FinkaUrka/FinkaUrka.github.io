/*
 * genre-rpg-run.js: ход игры движка genre-rpg.js без DOM (главы по очереди, герой правил RPG живёт всю игру, бой
 * genre-rpg-sim.js, сохранение) и свой код игры (js/extra.js), порядок общий у всех движков жанров, ядро подписок
 * genre-topdown-hooks.js:
 *
 *   const game = rpg({ theme })
 *   game.on(name, fn) -> off      start level win lose pause + kill hit hurt pickup levelup quest boss chest equip clear
 *   game.every(fn)                fn(dt, s) на каждом шаге игры (тот же шаг, что у движка, и под ботом)
 *   game.zone({ x, y, r }, enter, leave) -> off   зона-круг в клетках: enter(s), когда герой вошёл, leave(s), когда вышел
 *   game.state()                  снимок только для чтения: hero { x, y, hp, max, level, xp, gold, potions, dmg, armor },
 *                                 level (глава), levels, time, score, kills, stage, have, need, boss { hp, max } | null
 *   game.add(obj, at)             объект Phaser, холст или (scene) => объект в точке { x, y } клеток; до новой главы
 *   game.act.<глагол>(...)        score heal damage spawn give say win lose + xp gold drop
 *   game.hud.line(id, text)       своя строка на экране ('' убирает)
 *
 * Ошибка в чужом обработчике ловится и пишется в консоль, игра идёт дальше. Тесты гоняют игру и бота на node.
 * Фон главного меню: game.preview(i) строит главу до «Играть» (onChapter(sim, i, 'menu')); startChapter той же
 * главы берёт её без второй сборки (onChapter(sim, i, 'same')), иначе строит новую ('new').
 */
import { makeHooks, makePump, makeLines, lineText } from './genre-topdown-hooks.js'
import { createSim } from './genre-rpg-sim.js'
import { makeRules, saveHero, loadHero, mulberry, SLOTS, RARITIES } from './genre-rpg-rules.js'

export const RPG_EVENTS = ['kill', 'hit', 'hurt', 'pickup', 'levelup', 'quest', 'boss', 'chest', 'equip', 'clear']
export const RPG_ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'xp', 'gold', 'drop']
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
const itemOut = (it) => (it ? { id: it.id, slot: it.slot, rarity: RARITIES[it.rarity].key, name: it.name, power: it.power, stats: { ...it.stats } } : null)

// opts: { seed, say(text), add(obj, at) -> ручка с destroy, onChapter(sim, i), load() -> данные, save(данные), lines }
export function createGame(T, opts = {}) {
  const hooks = makeHooks('rpg', RPG_EVENTS), lines = opts.lines || makeLines()
  const n = T.chapters.length, seed = opts.seed || 1
  const R = makeRules({ names: T.loot, rng: mulberry(seed * 977 + T.seed * 31) })
  let hero = R.newHero(T.hero), cur = 0, sim = null, phase = 'menu', clock = 0, added = [], total = { kills: 0, score: 0 }, at = 0, live = null, pend = []
  // Сохранение: глава, с которой продолжать, и герой.
  function load() {
    const d = opts.load ? opts.load() : null
    // Пройденная игра начинается заново новым героем.
    if (!d || typeof d !== 'object' || d.done) return false
    const h = loadHero(d.hero, T.hero)
    if (!h) return false
    hero = h; at = Math.max(0, Math.min(n - 1, d.at | 0)); total = { kills: Math.max(0, d.kills | 0), score: Math.max(0, d.score | 0) }
    return true
  }
  function save(done) { if (opts.save) opts.save({ at, done: !!done, kills: total.kills, score: total.score, hero: saveHero(hero) }) }
  function reset() { hero = R.newHero(T.hero); at = 0; total = { kills: 0, score: 0 }; save() }
  function clearAdded() { for (const a of added) { try { if (a && typeof a.destroy === 'function') a.destroy() } catch (_) {} } added = [] }
  // Глава под главным меню (фон): строится до «Играть» без событий своего кода и без хода игры. Старт той же главы
  // тем же героем берёт её как есть (мир, камера и картинка уже готовы), другая глава или новый герой: заново.
  let shown = null
  function preview(i) {
    const k = Math.max(0, Math.min(n - 1, i | 0))
    if (!(shown && shown.sim === sim && shown.i === k && shown.hero === hero)) {
      pend = []
      sim = createSim(T, k, { seed, rules: R, hero })
      shown = { sim, i: k, hero }
      if (opts.onChapter) opts.onChapter(sim, k, 'menu')
    }
    cur = k; phase = 'menu'
    return sim
  }
  function startChapter(i) {
    clearAdded(); pend = []
    cur = Math.max(0, Math.min(n - 1, i | 0))
    if (hero.potions < 2) hero.potions = 2
    const same = !!shown && shown.sim === sim && shown.i === cur && shown.hero === hero && sim.S.t === 0 && !sim.S.over
    shown = null
    if (!same) sim = createSim(T, cur, { seed, rules: R, hero })
    phase = 'play'
    if (opts.onChapter) opts.onChapter(sim, cur, same ? 'same' : 'new')
    hooks.emit('level', { n: cur + 1, levels: n, name: T.chapters[cur].name })
  }
  function begin(from) { clock = 0; hooks.emit('start', { levels: n, level: (from == null ? at : from) + 1 }); startChapter(from == null ? at : from) }
  // Событие боя -> событие своего кода.
  function relay(e) {
    switch (e.type) {
      case 'kill': return e.quiet ? null : ['kill', { name: e.name, role: e.role, boss: !!e.boss, xp: e.xp, x: e.x, y: e.y }]
      case 'hit': case 'bossHit': return ['hit', { dmg: e.dmg, crit: e.crit, boss: e.type === 'bossHit', hp: e.hp, max: e.max, x: e.x, y: e.y }]
      case 'hurt': return ['hurt', { dmg: e.dmg, hp: e.hp, max: e.max, why: e.why }]
      case 'pickup': return ['pickup', { what: e.what, n: e.n || 1, item: itemOut(e.item), equipped: !!e.equipped, x: e.x, y: e.y }]
      case 'levelup': return ['levelup', { level: e.level }]
      case 'quest': return ['quest', { have: e.have, need: e.need, done: !!e.done }]
      case 'bossStart': return ['boss', { phase: 'start', name: e.name, hp: e.hp, max: e.max }]
      case 'bossPhase': return ['boss', { phase: 'rage', name: e.name }]
      case 'bossDown': return ['boss', { phase: 'down', name: e.name, hp: 0 }]
      case 'chest': return ['chest', { gold: e.gold, items: e.items.map((r) => itemOut(r.item)) }]
      case 'equip': return ['equip', { item: itemOut(e.item) }]
      case 'clear': return ['clear', { level: cur + 1, last: cur >= n - 1 }]
    }
    return null
  }
  function state() {
    const S = sim && sim.S, H = S && S.hero, st = R.stats(hero), b = S && S.boss
    return {
      phase, level: cur + 1, levels: n, chapter: T.chapters[cur].name, time: Math.round(clock * 100) / 100,
      hero: { x: H ? H.x : 0, y: H ? H.y : 0, hp: H ? Math.round(H.hp) : st.maxHp, max: st.maxHp, level: hero.level, xp: hero.xp, gold: hero.gold, potions: hero.potions, dmg: st.dmg, armor: st.armor, power: st.power },
      score: total.score + (S ? S.score : 0), kills: total.kills + (S ? S.kills : 0), stage: S ? S.goals.stage : 'quest', have: S ? S.goals.have : 0, need: S ? S.goals.need : 0,
      boss: b && b.alive && b.awake ? { hp: b.hp, max: b.max, x: b.x, y: b.y } : null, gun: sim ? sim.guns.info() : null, bag: hero.bag.length, won: phase === 'done', lost: phase === 'fail',
    }
  }
  const pump = makePump(hooks, (e) => (e._seen ? null : relay(e)), state, 'rpg')
  function finish() {
    const S = sim.S
    total.kills += S.kills; total.score += S.score
    S.kills = 0; S.score = 0
    if (S.won) { const last = cur >= n - 1; phase = last ? 'done' : 'result'; at = last ? 0 : cur + 1; save(last); if (last) hooks.emit('win', { score: total.score, kills: total.kills, levels: n, level: hero.level }) }
    else { phase = 'fail'; save(); hooks.emit('lose', { why: S.why, level: cur + 1 }) }
  }
  // Шаг игры: события боя виду (feel) и своему коду, затем every; события действий своего кода идут в тот же список.
  function step(dt, inp, feel) {
    if (phase !== 'play' || !sim) return []
    const evs = pend.concat(sim.step(dt, inp))
    pend = []
    clock += dt
    live = evs
    pump(evs, dt, feel)
    live = null
    if (sim.S.over && phase === 'play') finish()
    return evs
  }
  // Действия между шагами (таймер, нажатие): своему коду их события сразу, виду со следующим шагом.
  function settle() {
    if (!sim) return
    const more = sim.flush()
    if (!more.length) return
    if (live) { live.push(...more); return }
    for (const e of more) { let r = null; try { r = relay(e) } catch (_) {} e._seen = true; pend.push(e); if (r) hooks.emit(r[0], r[1]) }
    if (sim.S.over && phase === 'play') finish()
  }
  const on = () => (phase === 'play' && sim && !sim.S.over ? sim : null)
  const foeIndex = (id) => { if (typeof id === 'number') return Math.max(0, Math.min(T.enemies.length - 1, id | 0)); const i = T.enemies.findIndex((f) => f.name === id || f.role === id || f.look.body === id); return i >= 0 ? i : 0 }
  const point = (p, s) => { const H = s.S.hero, o = p && typeof p === 'object' ? p : {}; return { x: num(o.x, H.x + 1.5), y: num(o.y, H.y) } }
  const rarityOf = (v) => { const i = RARITIES.findIndex((r) => r.key === v); return i >= 0 ? i : undefined }
  const act0 = {
    score(v) { const s = on(); if (s) s.S.score += Math.round(num(v, 0)) },
    heal(v) { const s = on(); if (s) s.heal(Math.max(1, num(v, 10) | 0)) },
    damage(v) { const s = on(); if (s) s.hurtBy(Math.max(1, num(v, 10) | 0)) },
    spawn(id, p) { const s = on(); if (!s) return false; const q = point(p, s); return !!s.spawn(foeIndex(id), q.x, q.y) },
    // give('potion') give('gold', 50) give('xp', 30) give('item', { slot, rarity, name }) или слот и редкость словом.
    give(what, o) {
      const s = on(); if (!s) return false
      if (what === 'potion') { R.addPotion(hero, Math.max(1, num(o, 1) | 0)); return true }
      if (what === 'gold') { hero.gold += Math.max(0, Math.round(num(o, 10))); return true }
      if (what === 'xp') { s.xp(num(o, 10)); return true }
      if (what === 'ammo') return s.guns.on ? s.guns.addAmmo() > 0 : false
      const q = o && typeof o === 'object' ? o : {}, slot = SLOTS.includes(what) ? what : SLOTS.includes(q.slot) ? q.slot : undefined
      if (what !== 'item' && !slot && rarityOf(what) === undefined) return false
      const it = R.rollItem(1 + cur * 2, { slot, rarity: rarityOf(what) !== undefined ? rarityOf(what) : rarityOf(q.rarity) })
      const name = lineText(q.name, 22)
      if (name) it.name = name
      s.give(it)
      return true
    },
    say(text) { if (opts.say) opts.say(lineText(text, 90)) },
    win() { const s = on(); if (s) s.finish(true, 'act') },
    lose() { const s = on(); if (s) s.finish(false, 'act') },
    xp(v) { const s = on(); if (s) s.xp(num(v, 10)) },
    gold(v) { const s = on(); if (s) hero.gold = Math.max(0, hero.gold + Math.round(num(v, 10))) },
    drop(what, p) { const s = on(); if (!s) return false; const q = point(p, s), kind = what === 'potion' || what === 'gold' ? what : 'item'; s.drop(kind, q.x, q.y, kind === 'gold' ? { n: 10 } : kind === 'item' ? { item: R.rollItem(1 + cur * 2, { slot: SLOTS.includes(what) ? what : undefined, rarity: rarityOf(what) }) } : {}); return true },
  }
  const act = {}
  for (const k of RPG_ACTS) act[k] = (...a) => { let v; try { v = act0[k](...a) } catch (err) { console.warn('[rpg] act.' + k, err) } settle(); return v }
  function add(obj, p) {
    if (!obj) return null
    const h = opts.add ? opts.add(obj, p || {}) : obj
    added.push(h && h !== obj && typeof h.destroy === 'function' ? h : obj)
    return h
  }
  // Сумка: надеть, продать, купить зелье (экран и бот); в бою и между главами.
  const bag = {
    equip(id) { const r = sim && phase === 'play' ? sim.equip(id) : R.equip(hero, id); settle(); if (r) save(phase === 'done'); return r },
    equipBest() { const b = R.best(hero); return b ? bag.equip(b.id) : null },
    sell(id) { const r = sim && phase === 'play' ? sim.sell(id) : R.sell(hero, id); settle(); if (r) save(); return r },
    buyPotion() { const ok = sim && phase === 'play' ? sim.buyPotion() : R.buyPotion(hero); settle(); if (ok) save(); return ok },
  }
  return {
    hooks, lines, rules: R, n, begin, preview, startChapter, step, state, act, add, clearAdded, load, save, reset, bag,
    next() { startChapter(cur + 1) }, retry() { startChapter(cur) }, pause(v) { hooks.emit('pause', { on: !!v }) },
    get sim() { return sim }, get hero() { return hero }, get phase() { return phase }, set phase(v) { phase = v }, get cur() { return cur }, get at() { return at }, get total() { return total },
  }
}

// Игра для своего кода: те же ручки до и после сборки сцены.
export function makeApi(game) {
  return {
    on: game.hooks.on, every: game.hooks.every, zone: game.hooks.zone, act: Object.freeze({ ...game.act }),
    state: () => { const s = game.state(); for (const k of Object.keys(s)) if (s[k] && typeof s[k] === 'object') Object.freeze(s[k]); return Object.freeze(s) },
    add: (obj, at) => game.add(obj, at), hud: { line: (id, text) => game.lines.line(id, text) },
  }
}
