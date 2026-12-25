/*
 * genre-shop2d-run.js: ход игры движка «мастерская, магазин, кухня» (genre-shop2d.js) без DOM: дни по очереди (касса и
 * улучшения между днями, провал дня повторяется), бесконечная смена в rush; и свой код игры, одинаковый во всех движках:
 *
 *   const game = shop2d({ theme })
 *   game.on(name, fn) -> off()       события: start day win lose pause + order serve pay angry cook ready burnt add trash
 *                                    upgrade dayEnd; pay { money, tip, combo }, serve { recipe }, add { part }
 *   game.every(fn)                   fn(dt, s) на каждом шаге игры (тот же шаг, что у движка, и под ботом)
 *   game.state()                     снимок только для чтения: day, wallet, earned, goal, customers, plates, stations...
 *   game.add(obj, at)                объект Phaser или (scene, { L, W, H }) => объект в точке { x, y } (доли экрана)
 *   game.act.<глагол>(...)           money calm say spawn win lose
 *   game.hud.line(id, text)          своя строка на экране ('' убирает)
 *
 * Ошибка в чужом обработчике ловится и пишется в консоль, игра идёт дальше.
 */
import { createSim, UP_COST } from './genre-shop2d-sim.js'
import { cleanText, CUR_K, UPGRADES } from './genre-shop2d-theme.js'

export const EVENTS = ['start', 'day', 'win', 'lose', 'pause', 'order', 'serve', 'pay', 'angry', 'cook', 'ready', 'burnt', 'add', 'trash', 'upgrade', 'dayEnd']
export const ACTS = ['money', 'calm', 'say', 'spawn', 'win', 'lose']
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
function freeze(o) { if (o && typeof o === 'object') { for (const k in o) freeze(o[k]); Object.freeze(o) } return o }

export function makeExt(log) {
  const out = log || console
  const handlers = {}, hooks = [], lines = new Map()
  let lineFn = null
  const report = (where, e) => { try { out.error('[shop2d] ' + where + ': ' + ((e && e.message) || e)) } catch (_) {} }
  return {
    on(name, fn) {
      if (typeof name !== 'string' || typeof fn !== 'function') { report('on', 'on(name, fn) expects a string and a function'); return () => {} }
      const l = handlers[name] || (handlers[name] = [])
      l.push(fn)
      return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1) }
    },
    every(fn) {
      if (typeof fn !== 'function') { report('every', 'every(fn) expects a function'); return () => {} }
      hooks.push(fn)
      return () => { const i = hooks.indexOf(fn); if (i >= 0) hooks.splice(i, 1) }
    },
    emit(name, e) { const l = handlers[name]; if (l) for (const fn of l.slice()) { try { fn(e) } catch (err) { report('on ' + name, err) } } },
    tick(dt, state) { if (!hooks.length) return; const s = state(); for (const fn of hooks.slice()) { try { fn(dt, s) } catch (err) { report('every', err) } } },
    line(id, text) {
      const k = String(id).slice(0, 24), t = text == null ? '' : cleanText(String(text), 80)
      if (t) lines.set(k, t); else lines.delete(k)
      if (lineFn) lineFn(k, t)
    },
    bindHud(fn) { lineFn = fn; for (const [k, t] of lines) fn(k, t) },
    lines, report,
  }
}

// Стоимость следующего уровня улучшения или null (уже максимум).
export function upCost(T, ups, key) {
  const list = UP_COST[key], lv = (ups && ups[key]) | 0
  return list && lv < list.length ? Math.round(list[lv] * (CUR_K[T.currency] || 1)) : null
}

// Игра по дням. opts: { seed, add(obj, at), say(text), onDay(sim, i) }.
export function createGame(T, ext, opts = {}) {
  const n = T.days, rush = T.mode === 'rush'
  let cur = 0, tries = 0, sim = null, phase = 'menu', clock = 0, added = [], pend = []
  let wallet = 0, total = 0, ups = {}, stars = []
  function clearAdded() { for (const a of added) { try { if (a && typeof a.destroy === 'function') a.destroy() } catch (_) {} } added = [] }
  function startDay(i) {
    clearAdded(); pend = []
    cur = Math.max(0, Math.min(n - 1, i | 0))
    sim = createSim(T, cur, { seed: (opts.seed || 1) + cur * 7 + tries * 101, ups: T.upgrades ? ups : {} })
    phase = 'play'
    if (opts.onDay) opts.onDay(sim, cur)
    ext.emit('day', { day: cur + 1, days: n, goal: sim.S.goal })
  }
  // from: с какого дня; keep: { wallet, ups, total } сохранённые (продолжить игру).
  function begin(from, keep) {
    tries = 0; clock = 0; stars = []
    wallet = keep ? Math.max(0, keep.wallet | 0) : 0
    total = keep ? Math.max(0, keep.total | 0) : 0
    ups = {}
    if (keep && keep.ups) for (const k of UPGRADES) ups[k] = Math.max(0, Math.min((UP_COST[k] || []).length, keep.ups[k] | 0))
    ext.emit('start', { mode: T.mode, days: n })
    startDay(from || 0)
  }
  const PASS = { order: 1, serve: 1, pay: 1, angry: 1, cook: 1, ready: 1, burnt: 1, add: 1, trash: 1 }
  function translate(e) { if (PASS[e.type]) { const { type, ...rest } = e; ext.emit(type, rest) } }
  function finish() {
    const S = sim.S
    wallet += S.earned
    ext.emit('dayEnd', { day: cur + 1, earned: S.earned, goal: S.goal, won: S.won, stars: S.stars })
    if (rush) { total = Math.max(total, S.earned); phase = 'fail'; ext.emit('lose', { why: S.why, earned: S.earned, served: S.served }); return }
    if (S.won) {
      total += S.earned
      stars[cur] = Math.max(stars[cur] || 0, S.stars)
      const last = cur >= n - 1
      phase = last ? 'done' : 'result'
      if (last) ext.emit('win', { score: total, stars: stars.reduce((a, b) => a + (b || 0), 0), days: n })
    } else { phase = 'fail'; ext.emit('lose', { why: S.why, day: cur + 1, earned: S.earned, goal: S.goal }) }
  }
  function flushAct() { if (!sim) return; const evs = sim.flush(); for (const e of evs) { translate(e); e._seen = true } pend = pend.concat(evs); if (phase === 'play' && sim.S.over) finish() }
  function step(dt) {
    if (phase !== 'play' || !sim) { const out = pend; pend = []; return out }
    const evs = pend.concat(sim.step(dt))
    pend = []
    clock += dt
    for (const e of evs) if (!e._seen) translate(e)
    if (phase === 'play' && sim.S.over) finish()
    if (phase === 'play') ext.tick(dt, state)
    return evs
  }
  // Команда игрока (ящик, станция, поднос, гость, мусор): события сразу в pend, вид увидит их на ближайшем шаге.
  function command(c) {
    if (phase !== 'play' || !sim) return false
    const ok = sim.command(c)
    flushAct()
    return ok
  }
  function buy(key) {
    if (!T.upgrades || !UPGRADES.includes(key)) return false
    const cost = upCost(T, ups, key)
    if (cost == null || wallet < cost) return false
    wallet -= cost
    ups[key] = (ups[key] | 0) + 1
    ext.emit('upgrade', { key, level: ups[key], wallet })
    return true
  }
  function state() {
    const S = sim && sim.S, R = T.recipes
    return freeze({
      mode: T.mode, phase, day: cur + 1, days: n, time: Math.round(clock * 100) / 100, wallet, total, ups: { ...ups },
      earned: S ? S.earned : 0, goal: S ? S.goal : 0, served: S ? S.served : 0, angry: S ? S.angry : 0, combo: S ? S.combo : 0, lives: S ? S.lives : T.lives,
      customers: S ? S.custs.filter((c) => c.state !== 'out').map((c) => ({ spot: c.spot, who: c.who, wants: c.items.map((i) => R[i].name), done: c.done.slice(), patience: Math.round((c.pat / c.max) * 100) / 100, waiting: c.state === 'wait' })) : [],
      plates: S ? S.plates.map((p) => p.parts.slice()) : [], stations: S ? S.stations.map((s) => ({ in: s.in, out: s.out, slots: s.slots.map((q) => q.state) })) : [],
      recipes: R.map((r) => ({ name: r.name, parts: r.parts.slice(), price: r.price })), won: phase === 'done', lost: phase === 'fail',
    })
  }
  const live = () => (phase === 'play' && sim && !sim.S.over ? sim : null)
  const act0 = {
    money(v) { const s = live(); if (s) s.S.earned = Math.max(0, s.S.earned + Math.round(num(v, 0))) },
    calm(sec) { const s = live(); if (s) s.calm(Math.max(0, Math.min(60, num(sec, 5)))) },
    say(text) { if (opts.say) opts.say(cleanText(String(text == null ? '' : text), 90)) },
    spawn() { const s = live(); return s ? s.spawn(true) : false },
    win() { const s = live(); if (s) { if (T.mode === 'days') s.S.earned = Math.max(s.S.earned, s.S.goal); s.end(T.mode === 'days', 'act') } },
    lose() { const s = live(); if (s) s.end(false, 'act') },
  }
  const act = {}
  for (const k of Object.keys(act0)) act[k] = (...a) => { const v = act0[k](...a); flushAct(); return v }
  function add(obj, at) {
    if (!obj) return null
    const h = opts.add ? opts.add(obj, at || {}) : obj
    added.push(h && h !== obj && typeof h.destroy === 'function' ? h : obj)
    return h
  }
  return {
    begin, startDay, step, command, buy, state, act, add, clearAdded, n,
    next() { tries = 0; startDay(cur + 1) }, retry() { tries++; startDay(cur) },
    get sim() { return sim }, get phase() { return phase }, set phase(v) { phase = v }, get cur() { return cur },
    get wallet() { return wallet }, get total() { return total }, get ups() { return { ...ups } }, get stars() { return stars.slice() },
  }
}

export function makeApi(ext, getGame) {
  const act = {}
  for (const k of ACTS) act[k] = (...a) => { const g = getGame(); return g ? g.act[k](...a) : undefined }
  return {
    on: ext.on, every: ext.every, act,
    state: () => { const g = getGame(); return g ? g.state() : null },
    add: (obj, at) => { const g = getGame(); return g ? g.add(obj, at) : null },
    hud: { line: (id, text) => ext.line(id, text) },
  }
}
