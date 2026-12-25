/*
 * genre-builder-hooks.js: свой код игры поверх движка genre-builder.js (Дима 26.11.2026: бюджет, который сберёг
 * движок, идёт на то, что делает игру игрой человека: его механику, его вид). Общий порядок всех движков жанров:
 *
 *   const game = builder({ theme })   game.ready                      Promise, у стройки уже выполнен
 *   game.on(name, fn) -> off()        game.every((dt, s) => ...)      шаг игры движка (бот, виртуальные часы)
 *   game.state()                      снимок простыми данными, только для чтения
 *   game.add(obj, { x, z })           на клетке до смены уровня: 3D THREE.Object3D, 2D объект Phaser; в обоих видах
 *                                     детали L.model (список) и пиксели { px: строки, pal } (3D: картинка стоя)
 *   game.act.<глагол>(...)            score give say win lose + build resource event
 *   game.hud.line(id, text)           своя строка на экране
 *
 * Без DOM и three: движок даёт io (say, line, model, pix, put, drop), тесты на node дают свои заглушки. Ошибка в чужом
 * обработчике ловится и пишется в консоль (не больше трёх раз на обработчик), игра идёт дальше; бот движка играет
 * сам, свой код его не трогает.
 */
import { eventOf, cleanParts, cleanPx, cleanText } from './genre-builder-theme.js'

// Общие события всех движков, потом свои у стройки (не больше 10).
export const EVENTS = ['start', 'level', 'win', 'lose', 'pause', 'build', 'demolish', 'day', 'event', 'raid', 'order', 'grow', 'income', 'goal', 'damage']
export const ACTS = ['score', 'give', 'say', 'win', 'lose', 'build', 'resource', 'event']

const isNum = (v) => typeof v === 'number' && isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10
// Снимок и данные события только для чтения: запись в них бросает (модуль строгий), игре не вредит.
export function freeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v) }
  return o
}

export function makeHooks(sim, T, io = {}) {
  const TAG = '[builder] extra'
  const subs = new Map(EVENTS.map((n) => [n, []])), ticks = [], fails = new Map(), said = new Set()
  const warn = (s) => { if (said.size < 40 && !said.has(s)) { said.add(s); console.warn(TAG + ': ' + s) } }
  // Чужой обработчик: ошибка в консоль (три раза на обработчик), игра дальше.
  function guard(fn, args, where) {
    try { return fn(...args) } catch (e) {
      const n = (fails.get(fn) || 0) + 1
      fails.set(fn, n)
      if (n <= 3) console.error(TAG + ' ' + where + (n === 3 ? ' (next errors of this handler hidden)' : '') + ':', e)
      return undefined
    }
  }
  const wants = (name) => subs.get(name).length > 0
  function emit(name, data) {
    if (!wants(name)) return
    const e = freeze({ type: name, ...(typeof data === 'function' ? data() : data) })
    for (const fn of subs.get(name).slice()) guard(fn, [e], 'on ' + name)
  }

  // ---------- подписки ----------
  function on(name, fn) {
    if (!subs.has(name)) { warn('on: unknown event "' + String(name).slice(0, 20) + '", known: ' + EVENTS.join(' ')); return () => {} }
    if (typeof fn !== 'function') { warn('on(' + name + ', fn): fn must be a function'); return () => {} }
    const list = subs.get(name)
    list.push(fn)
    return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1) }
  }
  function every(fn) {
    if (typeof fn !== 'function') { warn('every(fn): fn must be a function'); return () => {} }
    ticks.push(fn)
    return () => { const i = ticks.indexOf(fn); if (i >= 0) ticks.splice(i, 1) }
  }
  // Шаг игры (секунды игры: с ускорением ×2 ×4 больше): движок зовёт после sim.step, пока игра идёт.
  function tick(dt) {
    if (!ticks.length || !(dt > 0)) return
    const s = state()
    for (const fn of ticks.slice()) guard(fn, [dt, s], 'every')
  }

  // ---------- снимок ----------
  function state() {
    const S = sim.S, res = {}, flows = {}, buildings = {}
    for (const r of T.res) { if (r.flow) flows[r.id] = [r1(S.supply[r.id] || 0), r1(S.demand[r.id] || 0)]; else res[r.id] = Math.floor(S.res[r.id] || 0) }
    for (const b of S.b) if (b.prog >= 1) buildings[b.def.id] = (buildings[b.def.id] || 0) + 1
    return freeze({
      score: S.won ? S.score : S.bonus, level: 1, time: r1(S.t), day: Math.min(S.day, S.days), days: S.days,
      pop: S.pop, cap: S.cap, workers: S.workers, jobs: S.jobs, money: res[T.money], res, flows, buildings,
      goals: sim.goals().map(([key, have, need]) => ({ key, have, need })),
      order: S.order ? { ask: { ...S.order.ask }, reward: { ...S.order.reward }, left: Math.ceil(S.order.left), text: S.order.text || '' } : null,
      danger: S.danger, foes: S.foes.length, speed: S.speed, won: S.won, lost: S.lost,
    })
  }

  // ---------- события движка -> события своего кода ----------
  const at = (b) => ({ id: b.def.id, name: b.def.name, role: b.def.role, x: b.x, z: b.z, size: b.def.size })
  const pop = () => sim.S.pop
  function feed(evs) {
    for (const e of evs) {
      switch (e.type) {
        case 'built': emit('build', () => at(e.b)); break
        case 'demolished': emit('demolish', () => ({ ...at(e.b), back: { ...e.back } })); break
        case 'day': emit('day', { n: e.n, days: sim.S.days }); break
        case 'order':
          emit('event', { kind: 'order', text: e.order.text || '' })
          emit('order', () => ({ state: 'new', ask: { ...e.order.ask }, reward: { ...e.order.reward }, left: Math.ceil(e.order.left), text: e.order.text || '' }))
          break
        case 'orderDone': emit('order', () => ({ state: 'done', ask: { ...e.order.ask }, reward: { ...e.order.reward } })); break
        case 'orderFail': emit('order', () => ({ state: 'fail', ask: { ...e.order.ask }, reward: { ...e.order.reward } })); break
        case 'influx': emit('event', { kind: 'influx', text: e.text, people: e.n, moved: e.moved }); if (e.moved) emit('grow', { n: e.moved, pop: pop() }); break
        case 'raid': emit('event', { kind: 'raid', text: e.text, foes: e.n }); emit('raid', { foes: e.n, text: e.text }); break
        case 'disaster': emit('event', { kind: 'disaster', disaster: e.kind, text: e.text }); break
        case 'grow': emit('grow', { n: e.n, pop: pop() }); break
        case 'leave': emit('grow', { n: -e.n, pop: pop() }); break
        case 'income': emit('income', () => ({ ...at(e.b), gains: { ...e.gains } })); break
        case 'goal': emit('goal', () => { const g = sim.goals().find(([k]) => k === e.key) || [e.key, 0, 0]; return { key: e.key, have: g[1], need: g[2] } }); break
        case 'damaged': emit('damage', () => ({ ...at(e.b), why: e.why })); break
        case 'won': emit('win', () => ({ score: sim.S.score, day: sim.S.day, pop: pop() })); break
        case 'lost': emit('lose', () => ({ day: Math.min(sim.S.day, sim.S.days), pop: pop() })); break
      }
    }
  }

  // ---------- свои предметы на клетках ----------
  // Уходят со сменой уровня (у стройки: новая игра); добавленные до первого старта достаются первой игре.
  let live = false, added = [], pending = []
  function add(obj, cell) {
    let o = obj
    if (Array.isArray(obj)) {
      const parts = cleanParts(obj, warn, 'add')
      if (!parts) { warn('add: no good parts'); return null }
      o = io.model ? io.model(parts) : { parts }
    } else if (obj && typeof obj === 'object' && obj.px !== undefined && !obj.isObject3D && typeof obj.setPosition !== 'function') {
      // Пиксели { px: строки, pal }: 2D спрайт на клетке, 3D картинка стоя.
      const px = cleanPx(obj.px, obj.pal, warn, 'add.px')
      if (!px) { warn('add: { px: rows, pal } has no good pixels'); return null }
      o = io.pix ? io.pix(px) : { px }
    }
    if (!o || typeof o !== 'object') { warn('add(obj, { x, z }): obj is a THREE.Object3D (2D: Phaser object), L.model parts or { px, pal }'); return null }
    const c = cell && typeof cell === 'object' ? cell : {}, W = sim.map.W, H = sim.map.H
    const p = { x: Math.max(-8, Math.min(W + 8, isNum(c.x) ? c.x : W / 2)), z: Math.max(-8, Math.min(H + 8, isNum(c.z) ? c.z : H / 2)), y: isNum(c.y) ? Math.max(-5, Math.min(30, c.y)) : 0 }
    if (io.put) io.put(o, p)
    ;(live ? added : pending).push(o)
    return o
  }
  function clearAdded() {
    for (const o of added) if (io.drop) io.drop(o)
    added = pending; pending = []
  }

  // ---------- действия ----------
  const bad = (s) => { warn(s); return false }
  const act = {
    score(n) { if (!isNum(n)) return bad('act.score(n): n is a number'); sim.S.bonus = Math.max(-1e7, Math.min(1e7, sim.S.bonus + Math.round(n))); return sim.S.bonus },
    give(id, n = 1) { const v = sim.give(String(id), n); return v === null ? bad('act.give(id, n): id is a stored resource (' + sim.stocks.join(' ') + ') or pop, n a number') : v },
    resource(id, n) { const v = sim.give(String(id), n, true); return v === null ? bad('act.resource(id, n): id is a stored resource (' + sim.stocks.join(' ') + ') or pop, n a number') : v },
    say(text) { const t = cleanText(text == null ? '' : String(text), 90); if (!t) return false; if (io.say) io.say(t); return true },
    win() { return sim.end(true) },
    lose() { return sim.end(false) },
    build(id, cell) {
      if (!Object.prototype.hasOwnProperty.call(sim.byId, id)) return bad('act.build(id, { x, z }): no building "' + String(id).slice(0, 20) + '"')
      const c = cell && typeof cell === 'object' ? cell : {}
      const why = sim.gift(id, c.x, c.z, isNum(c.rot) ? c.rot : 0)
      return why ? bad('act.build(' + id + '): ' + why) : true
    },
    event(spec) { const ev = eventOf(spec, T, (s) => warn('act.' + s)); return ev ? sim.trigger(ev) : false },
  }
  // Своих строк на экране не больше LINES (экран стройки); лишняя: замечание.
  const LINES = 8, shown = new Set()
  const hud = {
    line(id, text) {
      const k = String(id == null ? '' : id).slice(0, 24)
      if (!k) return bad('hud.line(id, text): id is a short string')
      const t = text == null ? '' : cleanText(String(text), 80)
      if (t && !shown.has(k) && shown.size >= LINES) return bad('hud.line: at most ' + LINES + ' lines, "' + k + '" skipped')
      if (t) shown.add(k); else shown.delete(k)
      if (io.line) io.line(k, t)
      return true
    },
  }

  // ---------- ход игры (зовёт движок) ----------
  function start() {
    clearAdded()
    live = true
    emit('start', {})
    emit('level', () => ({ n: 1, days: sim.S.days, goals: sim.goals().map(([key, , need]) => ({ key, need })) }))
  }
  const pause = (paused) => emit('pause', { paused: !!paused })

  return { game: { on, every, state, add, act, hud }, feed, tick, start, pause, emit, warn }
}
