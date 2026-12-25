/*
 * genre-fight-hooks.js: свой код игры поверх движка genre-fight.js (Дима 26.11.2026: бюджет, который сберёг движок,
 * идёт на механику и вид человека). Общий порядок всех движков жанров, ядро из genre-topdown-hooks.js (подписки,
 * шаг, строки экрана, общие части API), здесь только то, что у файтинга своё:
 *
 *   const game = fight({ theme })     game.ready                      Promise: Phaser, look2d и сцена готовы
 *   game.on(name, fn) -> off()        game.every((dt, s) => ...)      кадр боя 1/60 с (бот, виртуальные часы)
 *   game.state()                      снимок простыми данными, только для чтения
 *   game.add(obj, { x, y, size, front })  объект Phaser, холст или { art, pal } на арене до следующего боя
 *   game.act.<глагол>(...)            score heal damage say win lose + energy stun time weapon
 *   game.hud.line(id, text)           своя строка на экране
 *
 * Без DOM и Phaser: движок даёт io (session, mode, say, put, drop, lines), тесты на node свои заглушки. Ошибка в
 * чужом обработчике ловится ядром (не больше трёх раз в консоль на обработчик), бой и бот идут дальше.
 */
import { makeHooks, makePump, makeLines, extendApi } from './genre-topdown-hooks.js'
import { cleanPix, cleanText } from './genre-fight-theme.js'
import { WEAPONS, SHIELDS } from './genre-fight-gear.js'

// Свои события файтинга (не больше 10) после общих start level win lose pause.
export const OWN_EVENTS = ['hit', 'block', 'combo', 'special', 'throw', 'stun', 'dash', 'round', 'ko', 'select']
export const EVENTS = ['start', 'level', 'win', 'lose', 'pause'].concat(OWN_EVENTS)
export const ACTS = ['score', 'heal', 'damage', 'say', 'win', 'lose', 'energy', 'stun', 'time', 'weapon']
const RELAY = new Set(['level', 'win', 'lose'].concat(OWN_EVENTS))
const TAG = 'fight'

const isNum = (v) => typeof v === 'number' && isFinite(v)
const who = (v, d) => (v === 0 || v === 1 ? v : v === 'p1' || v === 'me' ? 0 : v === 'p2' || v === 'foe' ? 1 : d)

// io: { session() -> сессия или null, mode() -> menu | select | fight | result | done, say(text),
//       put(rec), drop(rec), lines(list), arm(i, weapon, shield) }
export function makeExtend(T, io = {}) {
  const hooks = makeHooks(TAG, OWN_EVENTS)
  const lines = makeLines(io.lines || null)
  const S = () => (io.session ? io.session() : null)
  const mode = () => (io.mode ? io.mode() : 'menu')
  const warned = new Set()
  const bad = (s) => { if (warned.size < 40 && !warned.has(s)) { warned.add(s); console.warn('[' + TAG + '] extra: ' + s) } return false }
  let clock = 0

  // ---------- снимок ----------
  function state() {
    const s = S(), st = s ? s.state() : null
    const out = { mode: mode(), game: st ? st.game : '', phase: st ? st.phase : '', level: st ? st.level : 0, levels: st ? st.levels : 0, round: st ? st.round : 0, timer: st ? st.timer : 0, score: st ? st.score : 0, beaten: st ? st.beaten : 0, boss: !!(st && st.boss), time: Math.round(clock * 10) / 10, p1: null, p2: null, dist: 0, won: !!(st && st.won), lost: !!(st && st.lost) }
    if (st && st.p1) Object.assign(out, { p1: st.p1, p2: st.p2, dist: st.dist })
    return out
  }
  // События сессии -> события своего кода (простые данные без поля type).
  const relay = (e) => {
    if (!e || !RELAY.has(e.type)) return null
    const d = {}
    for (const k of Object.keys(e)) if (k !== 'type') d[k] = e[k]
    return [e.type, d]
  }
  const pump = makePump(hooks, relay, state, TAG)

  // ---------- свои предметы на арене ----------
  // Записи { obj | canvas | px, at: { x 0..1 по арене, y высота над полом в росте бойца, size, front } } рисует
  // движок (io.put). Добавленное в бою уходит со сменой боя; добавленное вне боя ждёт ближайший бой.
  let arms = [null, null] // оружие, выданное своим кодом, до следующего боя
  let live = false, added = [], pending = [], uid = 0
  function add(obj, at) {
    let rec = null
    if (obj && typeof obj === 'object' && Array.isArray(obj.art)) { const px = cleanPix(obj.art, obj.pal, (w) => bad('add: ' + w), 'art'); if (px) rec = { px } }
    else if (obj && typeof obj.getContext === 'function') rec = { canvas: obj }
    else if (obj && typeof obj.setPosition === 'function') rec = { obj }
    if (!rec) return bad('add(obj, { x, y, size }): obj is a Phaser object, a canvas or { art: pixel rows, pal }') || null
    const c = at && typeof at === 'object' ? at : {}
    rec.id = ++uid
    rec.at = { x: Math.max(-0.2, Math.min(1.2, isNum(c.x) ? c.x : 0.5)), y: Math.max(0, Math.min(4, isNum(c.y) ? c.y : 0)), size: Math.max(0.05, Math.min(3, isNum(c.size) ? c.size : 0.4)), front: !!c.front }
    ;(live ? added : pending).push(rec)
    if (live && io.put) io.put(rec)
    return rec.obj || null
  }
  function clearAdded(keep) {
    for (const r of added) if (io.drop) io.drop(r)
    added = keep ? pending : []
    if (keep) pending = []
  }

  // ---------- действия ----------
  const fightOn = () => { const s = S(); return s && s.fight && (s.phase === 'fight') ? s : null }
  const act = {
    score(n) { if (!isNum(n)) return bad('act.score(n): n is a number'); const s = S(); if (!s || !s.game) return false; s.score = Math.max(0, s.score + Math.round(n)); return s.score },
    heal(n, p) { if (!isNum(n)) return bad('act.heal(n, who): n is a number'); const s = fightOn(); return s ? s.heal(who(p, 0), n) : false },
    damage(n, p) { if (!isNum(n)) return bad('act.damage(n, who): n is a number'); const s = fightOn(); return s ? s.damage(who(p, 1), Math.max(0, n)) : false },
    say(text) { const t = cleanText(text == null ? '' : String(text), 60); if (!t) return false; if (io.say) io.say(t); return true },
    win() { const s = fightOn(); return s ? s.finish(0) : false },
    lose() { const s = fightOn(); return s ? s.finish(1) : false },
    energy(n, p) { if (!isNum(n)) return bad('act.energy(n, who): n is a number'); const s = S(); return s && s.fight ? s.energy(who(p, 0), n) : false },
    stun(sec, p) { if (!isNum(sec)) return bad('act.stun(sec, who): sec is a number'); const s = fightOn(); return s ? s.stun(who(p, 1), sec) : false },
    time(sec) { if (!isNum(sec)) return bad('act.time(sec): sec is a number'); const s = fightOn(); return s ? s.time(sec) : false },
    weapon(name, p, shield = 'none') {
      if (!WEAPONS.includes(name)) return bad('act.weapon(name, who, shield): name is one of ' + WEAPONS.join(' '))
      if (!SHIELDS.includes(shield)) return bad('act.weapon: shield is one of ' + SHIELDS.join(' '))
      if (!live) return false
      const i = who(p, 0)
      arms[i] = [name, shield]
      if (io.arm) io.arm(i, name, shield)
      return true
    },
  }

  // ---------- шаг: события сессии своему коду, every на кадре боя ----------
  // done: сколько событий текущего списка сессии уже ушло (действия между кадрами добавляют туда же).
  let done = 0, list = null, paused = false
  function flush(feel) {
    const s = S()
    if (!s) return
    if (s.events !== list) { list = s.events; done = 0 }
    if (list.length > done) done = pump(list.slice(done), 0, feel) + done
  }
  function step(a, b, feel, dt = 1 / 60) {
    const s = S()
    if (!s) return []
    flush(feel)
    const evs = s.step(a, b)
    list = s.events
    clock += dt
    done = pump(evs, s.fight && s.fight.stop > 0 ? 0 : dt, feel)
    return evs
  }

  return {
    hooks, lines, act, state, step, flush,
    added: () => added,
    arms: () => arms,
    attach(api) {
      extendApi(api, { hooks, state, act, adder: { add }, lines })
      return api
    },
    start() { hooks.emit('start', { title: T.title }) },
    // Новый бой: прошлые свои предметы уходят, ждавшие встают (зовёт движок до s.begin и s.next).
    level() { clearAdded(true); arms = [null, null]; live = true; clock = 0 },
    menu() { clearAdded(false); arms = [null, null]; live = false; for (const id of Object.keys(lines.lines)) lines.line(id, '') },
    pause(on) { if (!!on === paused) return; paused = !!on; hooks.emit('pause', { on: paused }) },
  }
}
