/*
 * genre-lane2d-run.js: ход игры движка «дорога сверху» (genre-lane2d.js) без DOM: этапы по очереди, игра
 * genre-lane2d-sim.js, счёт за всю игру; и свой код игры, одинаковый во всех движках (Дима 26.11.2026):
 *
 *   const game = lane2d({ theme })
 *   game.on(name, fn) -> off()       события: start stage win lose pause + crash pickup nitro steal lost nearMiss
 *                                    checkpoint cop copDown roadblock heat oil; pickup { kind: nitro | fuel | repair | cash }
 *   game.every(fn)                   fn(dt, s) на каждом шаге игры (тот же шаг, что у движка, и под ботом)
 *   game.state()                     снимок только для чтения: car { x, y, v, hp, max, fuel, kind }, dist, score, stage...
 *   game.add(obj, at)                объект Phaser или (scene) => объект в точке { x: полоса, y: путь }; убирается этапом
 *   game.act.<глагол>(...)           score heal damage fuel nitro say win lose spawn cop heat time
 *   game.hud.line(id, text)          своя строка на экране ('' убирает)
 *
 * Ошибка в чужом обработчике ловится и пишется в консоль, игра идёт дальше. Тесты гоняют игру и бота на node.
 */
import { createSim } from './genre-lane2d-sim.js'
import { cleanText, CARS, M_PER_UNIT } from './genre-lane2d-theme.js'

export const EVENTS = ['start', 'stage', 'win', 'lose', 'pause', 'crash', 'pickup', 'nitro', 'steal', 'lost', 'nearMiss', 'checkpoint', 'cop', 'copDown', 'roadblock', 'heat', 'oil']
export const ACTS = ['score', 'heal', 'damage', 'fuel', 'nitro', 'say', 'win', 'lose', 'spawn', 'cop', 'heat', 'time']
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
function freeze(o) { if (o && typeof o === 'object') { for (const k in o) freeze(o[k]); Object.freeze(o) } return o }

// Подписки и строки экрана: живут с первой строки игры, до сборки сцены.
// Fixed 60 Hz steps under any screen rate. ins: continuous input per player; taps: one-shot presses per player
// (fire, nitro). A tap seen in a frame without a step waits for the nearest step: on 120 and 144 Hz screens
// half of the frames run no step and such a press used to be lost. Only the first step of a frame gets the taps.
export function makeTicker(H, maxSteps = 4) {
  let acc = 0, held = []
  return {
    frame(dt, ins, taps, step) {
      taps.forEach((t, i) => { for (const k in t) if (t[k]) (held[i] || (held[i] = {}))[k] = true })
      acc = Math.min(acc + dt, H * maxSteps)
      let first = true
      while (acc >= H) {
        acc -= H
        const cur = first ? ins.map((p, i) => ({ ...p, ...held[i] })) : ins
        if (first) held = []
        first = false
        if (step(cur) === false) break
      }
    },
    idle() { held = [] },
  }
}

export function makeExt(log) {
  const out = log || console
  const handlers = {}, hooks = [], lines = new Map()
  let lineFn = null
  const report = (where, e) => { try { out.error('[lane2d] ' + where + ': ' + ((e && e.message) || e)) } catch (_) {} }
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

// Игра по этапам. opts: { seed, add(obj, at) -> ручка с destroy, say(text), onStage(sim, i) }.
export function createGame(T, ext, opts = {}) {
  const n = T.stages
  let cur = 0, tries = 0, sim = null, phase = 'menu', clock = 0, total = { score: 0, dist: 0, stolen: 0 }, added = [], pend = []
  function clearAdded() { for (const a of added) { try { if (a && typeof a.destroy === 'function') a.destroy() } catch (_) {} } added = [] }
  function startStage(i) {
    clearAdded(); pend = []
    cur = Math.max(0, Math.min(n - 1, i | 0))
    sim = createSim(T, cur, { seed: (opts.seed || 1) + cur * 7 + tries * 101 }) // повтор этапа: другой трафик
    phase = 'play'
    if (opts.onStage) opts.onStage(sim, cur)
    ext.emit('stage', { stage: cur + 1, stages: n })
  }
  function begin(from) { tries = 0; total = { score: 0, dist: 0, stolen: 0 }; clock = 0; ext.emit('start', { mode: T.mode, stages: n }); startStage(from || 0) }
  function translate(e) {
    switch (e.type) {
      case 'crash': ext.emit('crash', { power: e.power, damage: e.dmg, x: e.x, y: e.y, head: !!e.head, cop: !!e.cop }); break
      case 'scrape': case 'copHit': ext.emit('crash', { power: 2, damage: 0, x: e.x, y: e.y, side: true, cop: e.type === 'copHit' }); break
      case 'block': case 'cone': ext.emit('crash', { power: e.type === 'block' ? 10 : 1, x: e.x, y: e.y, obstacle: e.type }); break
      case 'pickup': ext.emit('pickup', { kind: e.kind, x: e.x, y: e.y }); break
      case 'nitro': ext.emit('nitro', { left: sim.S.P.nitro }); break
      case 'steal': ext.emit('steal', { kind: e.kind, name: e.name, n: e.n }); break
      case 'lost': ext.emit('lost', { n: e.n }); break
      case 'nearMiss': ext.emit('nearMiss', { n: e.n, score: e.add }); break
      case 'checkpoint': ext.emit('checkpoint', { n: e.n, add: e.add }); break
      case 'cop': ext.emit('cop', { x: e.x, y: e.y }); break
      case 'copDown': ext.emit('copDown', { x: e.x, y: e.y }); break
      case 'roadblock': ext.emit('roadblock', { y: e.y, gap: e.gap }); break
      case 'heat': ext.emit('heat', { n: e.n }); break
      case 'oil': ext.emit('oil', { x: e.x, y: e.y }); break
    }
  }
  function finish() {
    const S = sim.S
    total.score += Math.round(S.score); total.dist += S.dist; total.stolen += S.stolen
    if (S.won) {
      const last = cur >= n - 1
      phase = last ? 'done' : 'result'
      if (last) ext.emit('win', { score: total.score, dist: total.dist, stages: n })
    } else { phase = 'fail'; ext.emit('lose', { why: S.why, stage: cur + 1, dist: S.dist }) }
  }
  function flushAct() { if (!sim) return; const evs = sim.flush(); for (const e of evs) { translate(e); e._seen = true } pend = pend.concat(evs); if (phase === 'play' && sim.S.over) finish() }
  // Шаг игры: события ядра, свои подписки, свой код на каждом шаге.
  function step(dt, inp) {
    if (phase !== 'play' || !sim) { const out = pend; pend = []; return out }
    const evs = pend.concat(sim.step(dt, inp))
    pend = []
    clock += dt
    for (const e of evs) if (!e._seen) translate(e)
    if (phase === 'play' && sim.S.over) finish()
    if (phase === 'play') ext.tick(dt, state)
    return evs
  }
  function state() {
    const S = sim && sim.S, P = S && S.P
    return freeze({
      mode: T.mode, phase, stage: cur + 1, stages: n, time: Math.round(clock * 100) / 100,
      car: P ? { x: P.x, y: P.y, v: P.v, hp: P.hp, max: P.max, fuel: Math.round(P.fuel), nitro: P.nitro, kind: P.kind, lane: sim.laneOf(P.x) } : { x: 0, y: 0, v: 0, hp: T.car.hp, max: T.car.hp, fuel: 100, nitro: 0, kind: T.car.kind, lane: 0 },
      dist: S ? S.dist : 0, score: total.score + (S ? Math.round(S.score) : 0), cash: S ? S.cash : 0, stolen: total.stolen + (S ? S.stolen : 0),
      heat: S && T.police.on ? Math.floor(S.heat) : 0, timeLeft: S ? Math.round(S.timeLeft * 10) / 10 : 0, lanes: T.road.lanes,
      cars: S ? S.cars.map((c) => ({ x: c.x, y: c.y, kind: c.kind, v: c.v })) : [], cops: S ? S.cops.filter((k) => k.state === 'chase').map((k) => ({ x: k.x, y: k.y })) : [],
      won: phase === 'done', lost: phase === 'fail',
    })
  }
  const live = () => (phase === 'play' && sim && !sim.S.over ? sim : null)
  const act0 = {
    score(v) { const s = live(); if (s) s.S.score += Math.round(num(v, 0)) },
    heal(v) { const s = live(); if (s) s.S.P.hp = Math.min(s.S.P.max, s.S.P.hp + Math.max(1, Math.round(num(v, 20)))) },
    damage(v) { const s = live(); if (s) s.hurt(Math.max(1, Math.round(num(v, 10))), 'wreck') },
    fuel(v) { const s = live(); if (s) s.S.P.fuel = Math.max(0, Math.min(100, s.S.P.fuel + num(v, 30))) },
    nitro(v) { const s = live(); if (s) s.S.P.nitro = Math.max(0, Math.min(3, s.S.P.nitro + Math.round(num(v, 1)))) },
    say(text) { if (opts.say) opts.say(cleanText(String(text == null ? '' : text), 90)) },
    win() { const s = live(); if (s) s.end(true, 'act') },
    lose() { const s = live(); if (s) s.end(false, 'act') },
    // Машина трафика вида kind в полосе lane (по умолчанию случайная) на ahead полос впереди.
    spawn(kind, lane, ahead) { const s = live(); if (!s) return false; const l = typeof lane === 'number' ? Math.max(0, Math.min(s.N - 1, lane | 0)) : Math.floor(Math.random() * s.N); return !!s.spawnCar(s.S.P.y + Math.max(8, num(ahead, 18)), l, CARS.includes(kind) ? { kind } : null) },
    cop() { const s = live(); if (s) s.spawnCop() },
    heat(v) { const s = live(); if (s && T.police.on) s.S.heat = Math.max(1, Math.min(5, s.S.heat + num(v, 1))) },
    time(v) { const s = live(); if (s && s.S.goal.type === 'time') s.S.timeLeft = Math.max(0, s.S.timeLeft + num(v, 0)) },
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
    begin, startStage, step, state, act, add, clearAdded, n,
    next() { tries = 0; startStage(cur + 1) }, retry() { tries++; startStage(cur) },
    get sim() { return sim }, get phase() { return phase }, set phase(v) { phase = v }, get cur() { return cur }, get total() { return total },
    meters: (y) => Math.round(y * M_PER_UNIT),
  }
}

// Игра для своего кода: те же ручки до и после сборки сцены (game.act до старта молча ничего не делает).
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
