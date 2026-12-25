/*
 * genre-side-run.js: ход игры движка genre-side.js без DOM (уровни по очереди, игра genre-side-sim.js, счёт за всю
 * игру) и способ подключить свой код, одинаковый во всех движках (Дима 26.11.2026):
 *
 *   const game = side({ theme })
 *   game.on(name, fn) -> off()           события: start level win lose pause + jump kill pickup checkpoint boss hurt
 *                                        shoot stomp clear wave; pickup { what: coin | item | heart | weapon, n, x, y }
 *                                        (n: монет или предметов за уровень, у сердца жизни): счёт своего по what
 *   game.every(fn)                       fn(dt, s) на каждом шаге игры (тот же шаг, что у движка, и под ботом)
 *   game.state()                         снимок только для чтения: hero { x, y, hp }, score, level, time + своё
 *   game.add(obj, at)                    объект Phaser, холст (Golem.px.draw) или (scene) => объект в точке { x, y }
 *                                        клеток уровня; убирается со сменой уровня
 *   game.act.<глагол>(...)               score heal damage spawn give say win lose + coins time checkpoint
 *   game.hud.line(id, text)              своя строка на экране ('' убирает)
 *
 * Ошибка в чужом обработчике ловится и пишется в консоль, игра идёт дальше. Тесты гоняют игру и бота на node.
 */
import { makeLevel } from './genre-side-level.js'
import { createSim } from './genre-side-sim.js'
import { cleanText, ABILITIES } from './genre-side-theme.js'

export const EVENTS = ['start', 'level', 'win', 'lose', 'pause', 'jump', 'kill', 'pickup', 'checkpoint', 'boss', 'hurt', 'shoot', 'stomp', 'clear', 'wave']
export const ACTS = ['score', 'heal', 'damage', 'spawn', 'give', 'say', 'win', 'lose', 'coins', 'time', 'checkpoint']
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
function freeze(o) { if (o && typeof o === 'object') { for (const k in o) freeze(o[k]); Object.freeze(o) } return o }

// Подписки и строки экрана: живут с первой строки игры, до сборки сцены.
export function makeExt(log) {
  const out = log || console
  const handlers = {}, hooks = [], lines = new Map()
  let lineFn = null
  const report = (where, e) => { try { out.error('[side] ' + where + ': ' + ((e && e.message) || e)) } catch (_) {} }
  const ext = {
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
  return ext
}

// Игра по уровням. opts: { seed, add(obj, at) -> ручка с destroy, say(text), onLevel(lv, sim, i) }.
export function createGame(T, ext, opts = {}) {
  const n = T.world.levels
  let cur = 0, lv = null, sim = null, phase = 'menu', clock = 0, total = { score: 0, coins: 0, kills: 0 }, added = []
  function clearAdded() { for (const a of added) { try { if (a && typeof a.destroy === 'function') a.destroy() } catch (_) {} } added = [] }
  function startLevel(i) {
    clearAdded(); pend = []
    cur = Math.max(0, Math.min(n - 1, i | 0))
    lv = makeLevel(T, cur)
    sim = createSim(T, lv, { seed: (opts.seed || 1) + cur * 7 })
    phase = 'play'
    if (opts.onLevel) opts.onLevel(lv, sim, cur)
    ext.emit('level', { level: cur + 1, levels: n, name: lv.name || '' })
  }
  function begin(from) { total = { score: 0, coins: 0, kills: 0 }; clock = 0; ext.emit('start', { mode: T.mode, levels: n }); startLevel(from || 0) }
  const foeName = (k) => (T.enemies[k] && T.enemies[k].name) || ''
  function translate(e) {
    switch (e.type) {
      case 'jump': ext.emit('jump', { double: !!e.double, x: e.x, y: e.y }); break
      case 'kill': ext.emit('kill', { kind: e.kind, name: foeName(e.k), by: e.by, x: e.x, y: e.y }); break
      case 'coin': case 'item': case 'heart': ext.emit('pickup', { what: e.type, n: e.n != null ? e.n : e.lives, x: e.x, y: e.y }); break
      case 'weapon': ext.emit('pickup', { what: 'weapon', name: e.name, x: e.x, y: e.y }); break
      case 'checkpoint': ext.emit('checkpoint', { n: e.n, x: e.x, y: e.y }); break
      case 'bossStart': ext.emit('boss', { phase: 'start', name: e.name, hp: sim.S.boss ? sim.S.boss.hp : 0, max: sim.S.boss ? sim.S.boss.max : 0 }); break
      case 'bossHit': ext.emit('boss', { phase: 'hit', hp: e.hp, max: e.max }); break
      case 'bossDown': ext.emit('boss', { phase: 'down', hp: 0 }); break
      case 'hurt': case 'fall': ext.emit('hurt', { why: e.why || e.type, lives: e.lives }); break
      case 'shoot': ext.emit('shoot', { gun: e.gun, x: e.x, y: e.y }); break
      case 'stomp': ext.emit('stomp', { x: e.x, y: e.y, boss: !!e.boss }); break
      case 'waveStart': case 'wave': ext.emit('wave', { n: e.n }); break
    }
  }
  function finish() {
    const S = sim.S
    total.score += S.score; total.coins += S.coins; total.kills += S.kills
    if (S.won) {
      const last = cur >= n - 1
      phase = last ? 'done' : 'result'
      ext.emit('clear', { level: cur + 1, last })
      if (last) ext.emit('win', { score: total.score, coins: total.coins, kills: total.kills, levels: n })
    } else { phase = 'fail'; ext.emit('lose', { why: S.why, level: cur + 1 }) }
  }
  // Шаг игры: события ядра, свои подписки, свой код на каждом шаге.
  // События своих действий между шагами: в подписки сразу, виду со следующим шагом.
  let pend = []
  function flushAct() { if (!sim) return; const evs = sim.flush(); for (const e of evs) { translate(e); e._seen = true } pend = pend.concat(evs); if (phase === 'play' && sim.S.over) finish() }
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
    const S = sim && sim.S, H = S && S.hero, b = S && S.boss
    return freeze({
      mode: T.mode, phase, level: cur + 1, levels: n, time: Math.round(clock * 100) / 100,
      hero: H ? { x: H.x, y: H.y, hp: S.lives, vx: H.vx, vy: H.vy, ground: !!H.ground, face: H.face } : { x: 0, y: 0, hp: T.hero.lives },
      score: total.score + (S ? S.score : 0), coins: total.coins + (S ? S.coins : 0), kills: total.kills + (S ? S.kills : 0),
      items: S ? S.items : 0, need: lv ? lv.need : 0, dist: S ? S.dist : 0, timeLeft: S ? Math.round(S.timeLeft * 10) / 10 : 0,
      boss: b && b.alive ? { hp: b.hp, max: b.max, x: b.x, y: b.y } : null, arena: !!(S && S.lock), won: phase === 'done', lost: phase === 'fail',
    })
  }
  // Свои действия: всё мимо ядра только через его ручки (урон с вспышкой, конец уровня, враг темы).
  const live = () => (phase === 'play' && sim ? sim : null)
  const foeIndex = (id) => {
    if (typeof id === 'number') return Math.max(0, Math.min(T.enemies.length - 1, id | 0))
    const i = T.enemies.findIndex((f) => f.kind === id || f.name === id)
    return i >= 0 ? i : 0
  }
  const act0 = {
    score(v) { const s = live(); if (s) s.S.score += Math.round(num(v, 0)) },
    heal(v) { const s = live(); if (s) s.S.lives = Math.min(T.hero.lives + 2, s.S.lives + Math.max(1, num(v, 1) | 0)) },
    damage(v) { const s = live(); if (s) s.hurtBy(Math.max(1, num(v, 1) | 0)) },
    spawn(id, at) { const s = live(); if (!s) return false; const H = s.S.hero, p = at && typeof at === 'object' ? at : {}; return s.spawn(foeIndex(id), num(p.x, H.x + 6), num(p.y, H.y)) },
    give(id) {
      const s = live(); if (!s) return false
      const S = s.S
      if (ABILITIES.includes(id)) { if (!S.gift.includes(id)) S.gift.push(id); return true }
      if (id === 'heart') { act.heal(1); return true }
      if (id === 'coin') { S.coins++; return true }
      if (id === 'item') { S.items++; return true }
      const k = typeof id === 'number' ? id : T.weapons.findIndex((w) => w.type === id || w.name === id)
      if (T.weapons[k]) { if (!S.hero.guns.includes(k)) S.hero.guns.push(k); S.hero.gun = k; S.hero.reload = 0; return true }
      return false
    },
    say(text) { if (opts.say) opts.say(cleanText(String(text == null ? '' : text), 90)) },
    win() { const s = live(); if (s) s.finish(true, 'act') },
    lose() { const s = live(); if (s) s.finish(false, 'act') },
    coins(v) { const s = live(); if (s) s.S.coins += Math.round(num(v, 1)) },
    time(v) { const s = live(); if (s && lv.time) s.S.timeLeft += num(v, 0) },
    checkpoint() { const s = live(); if (s && s.S.hero.ground) s.S.check = { x: s.S.hero.x, y: s.S.hero.y } },
  }
  // Каждое действие: потом события ядра (урон, конец уровня) сразу в подписки.
  const act = {}
  for (const k of Object.keys(act0)) act[k] = (...a) => { const v = act0[k](...a); flushAct(); return v }
  function add(obj, at) {
    if (!obj) return null
    const h = opts.add ? opts.add(obj, at || {}) : obj
    added.push(h && h !== obj && typeof h.destroy === 'function' ? h : obj)
    return h
  }
  return {
    begin, startLevel, step, state, act, add, clearAdded, n,
    next() { startLevel(cur + 1) }, retry() { startLevel(cur) },
    get sim() { return sim }, get lv() { return lv }, get phase() { return phase }, set phase(v) { phase = v }, get cur() { return cur }, get total() { return total },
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
