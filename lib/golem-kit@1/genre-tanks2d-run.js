/*
 * genre-tanks2d-run.js: ход игры движка «танки сверху» (genre-tanks2d.js) без DOM: этапы по очереди (в дуэли раунды до
 * нужного числа побед), игра genre-tanks2d-sim.js, счёт за всю игру; и свой код игры, одинаковый во всех движках:
 *
 *   const game = tanks2d({ theme })
 *   game.on(name, fn) -> off()       события: start stage win lose pause + shot hit kill wall ricochet pickup spawn wave
 *                                    waveClear boss hq hqDown respawn round; kill { kind, team, by }, pickup { kind }
 *   game.every(fn)                   fn(dt, s) на каждом шаге игры (тот же шаг, что у движка, и под ботом)
 *   game.state()                     снимок только для чтения: players [{ x, y, hp, max, lives, alive }], foes, wave, score...
 *   game.add(obj, at)                объект Phaser или (scene, { cell, L }) => объект в клетке { x, y }; убирается этапом
 *   game.act.<глагол>(...)           score heal damage shield say win lose spawn pickup wave
 *   game.hud.line(id, text)          своя строка на экране ('' убирает)
 *
 * Ошибка в чужом обработчике ловится и пишется в консоль, игра идёт дальше.
 */
import { createSim, FX_TIME } from './genre-tanks2d-sim.js'
import { cleanText, KINDS, PICKUPS } from './genre-tanks2d-theme.js'

export const EVENTS = ['start', 'stage', 'win', 'lose', 'pause', 'shot', 'hit', 'kill', 'wall', 'ricochet', 'pickup', 'spawn', 'wave', 'waveClear', 'boss', 'hq', 'hqDown', 'respawn', 'round']
export const ACTS = ['score', 'heal', 'damage', 'shield', 'say', 'win', 'lose', 'spawn', 'pickup', 'wave']
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
function freeze(o) { if (o && typeof o === 'object') { for (const k in o) freeze(o[k]); Object.freeze(o) } return o }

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
  const report = (where, e) => { try { out.error('[tanks2d] ' + where + ': ' + ((e && e.message) || e)) } catch (_) {} }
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

// Игра по этапам. opts: { seed, solo, add(obj, at), say(text), onStage(sim, i) }.
export function createGame(T, ext, opts = {}) {
  const n = T.stages, duel = T.mode === 'duel'
  let cur = 0, tries = 0, round = 0, sim = null, phase = 'menu', clock = 0, added = [], pend = []
  let total = { score: 0, kills: 0 }, wins = [0, 0]
  function clearAdded() { for (const a of added) { try { if (a && typeof a.destroy === 'function') a.destroy() } catch (_) {} } added = [] }
  function startStage(i) {
    clearAdded(); pend = []
    cur = Math.max(0, Math.min(n - 1, i | 0))
    sim = createSim(T, cur, { seed: (opts.seed || 1) + cur * 7 + tries * 101, round, solo: opts.solo })
    phase = 'play'
    if (opts.onStage) opts.onStage(sim, cur)
    ext.emit('stage', { stage: cur + 1, stages: n, round: duel ? round + 1 : 0 })
  }
  function begin(from) { tries = 0; round = 0; wins = [0, 0]; total = { score: 0, kills: 0 }; clock = 0; ext.emit('start', { mode: T.mode, stages: n }); startStage(from || 0) }
  const PASS = { shot: 1, hit: 1, kill: 1, wall: 1, ricochet: 1, pickup: 1, spawn: 1, wave: 1, waveClear: 1, boss: 1, hq: 1, hqDown: 1, respawn: 1 }
  function translate(e) { if (PASS[e.type]) { const { type, ...rest } = e; ext.emit(type, rest) } }
  function finish() {
    const S = sim.S
    total.score += Math.round(S.score); total.kills += S.kills
    if (duel) {
      if (S.winner >= 0) wins[S.winner]++
      ext.emit('round', { round: round + 1, winner: S.winner, wins: wins.slice() })
      const need = T.goal.rounds
      if (wins[0] >= need || wins[1] >= need) {
        phase = 'done'
        if (wins[0] >= need) ext.emit('win', { score: total.score, wins: wins.slice() }); else ext.emit('lose', { why: 'duel', wins: wins.slice() })
      } else phase = 'round'
      return
    }
    if (S.won) {
      const last = cur >= n - 1
      phase = last ? 'done' : 'result'
      if (last) ext.emit('win', { score: total.score, kills: total.kills, stages: n })
    } else { phase = 'fail'; ext.emit('lose', { why: S.why, stage: cur + 1 }) }
  }
  function flushAct() { if (!sim) return; const evs = sim.flush(); for (const e of evs) { translate(e); e._seen = true } pend = pend.concat(evs); if (phase === 'play' && sim.S.over) finish() }
  function step(dt, inputs) {
    if (phase !== 'play' || !sim) { const out = pend; pend = []; return out }
    const evs = pend.concat(sim.step(dt, inputs))
    pend = []
    clock += dt
    for (const e of evs) if (!e._seen) translate(e)
    if (phase === 'play' && sim.S.over) finish()
    if (phase === 'play') ext.tick(dt, state)
    return evs
  }
  function state() {
    const S = sim && sim.S
    const tank = (t) => ({ x: Math.round(t.x * 100) / 100, y: Math.round(t.y * 100) / 100, hull: t.hull, turret: t.tur, hp: t.hp, max: t.max, alive: t.alive, kind: t.kind, team: t.team, lives: t.lives, name: t.name })
    return freeze({
      mode: T.mode, phase, stage: cur + 1, stages: n, round: round + 1, wins: wins.slice(), time: Math.round(clock * 100) / 100,
      players: S ? sim.players.map(tank) : [], foes: S ? S.tanks.filter((t) => t.team === 1 && t.pid < 0 && t.alive).map(tank) : [],
      wave: S ? S.wave : 0, waves: S ? S.waves : 0, score: total.score + (S ? Math.round(S.score) : 0), kills: total.kills + (S ? S.kills : 0),
      hq: S && S.hq.me ? { hp: S.hq.me.hp, max: S.hq.me.max } : null, foeHq: S && S.hq.foe ? { hp: S.hq.foe.hp, max: S.hq.foe.max } : null,
      arena: S ? { w: sim.M.w, h: sim.M.h } : null, won: phase === 'done' && (!duel || wins[0] > wins[1]), lost: phase === 'fail',
    })
  }
  const live = () => (phase === 'play' && sim && !sim.S.over ? sim : null)
  const P0 = (s, who) => s.players[who === 1 && s.players[1] ? 1 : 0]
  const act0 = {
    score(v) { const s = live(); if (s) s.S.score += Math.round(num(v, 0)) },
    heal(v, who) { const s = live(); if (s) { const p = P0(s, who); if (p.alive) p.hp = Math.min(p.max, p.hp + Math.max(1, Math.round(num(v, 1)))) } },
    damage(v, who) { const s = live(); if (s) { const p = P0(s, who); if (p.alive) s.hurt(p, Math.max(1, Math.round(num(v, 1))), null) } },
    shield(sec, who) { const s = live(); if (s) { const p = P0(s, who); if (p.alive) p.fx.shield = Math.max(0, Math.min(30, num(sec, FX_TIME.shield))) } },
    say(text) { if (opts.say) opts.say(cleanText(String(text == null ? '' : text), 90)) },
    win() { const s = live(); if (s) s.end(true, 'act', 0) },
    lose() { const s = live(); if (s) s.end(false, 'act', 1) },
    // Враг вида kind из вражеской точки (если она свободна).
    spawn(kind) { const s = live(); if (!s || T.mode === 'duel') return false; return !!s.spawnFoe(KINDS.includes(kind) ? kind : 'medium') },
    // Подбор kind рядом со своим танком.
    pickup(kind) { const s = live(); if (!s) return false; const p = s.players[0]; const n0 = s.S.picks.length; s.dropPick(p.x + (Math.cos(p.hull) * 1.2), p.y + Math.sin(p.hull) * 1.2, PICKUPS.includes(kind) ? kind : undefined); return s.S.picks.length > n0 },
    // Следующая волна сейчас (бой и оборона).
    wave() { const s = live(); if (!s || !s.S.waves || s.S.wave >= s.S.waves) return false; s.S.queue = []; s.S.waveT = 0; s.startWave(s.S.wave); return true },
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
    nextRound() { round++; startStage(0) },
    get sim() { return sim }, get phase() { return phase }, set phase(v) { phase = v }, get cur() { return cur }, get total() { return total }, get wins() { return wins.slice() }, get round() { return round },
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
