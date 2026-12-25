/*
 * genre-match3-hooks.js: свой код игры поверх движка genre-match3.js (Дима 26.11.2026: бюджет, который сберёг
 * движок, идёт на механику и вид человека). Общий порядок всех движков жанров:
 *
 *   const game = match3({ theme })    game.ready                      Promise: Phaser, look2d и сцена готовы
 *   game.on(name, fn) -> off()        game.every((dt, s) => ...)      кадр игры (бот, виртуальные часы)
 *   game.state()                      снимок простыми данными, только для чтения
 *   game.add(obj, { x, y })           объект Phaser, холст (Golem.px.draw) или { art, pal } на клетке поля
 *   game.act.<глагол>(...)            score give say win lose + moves special shuffle
 *   game.hud.line(id, text)           своя строка на экране
 *
 * Без DOM и Phaser: движок даёт io (board, info, busy, say, line, sync, play, after), тесты на node свои заглушки.
 * Действия, меняющие поле, во время анимации ждут её конца (flush), иначе вид разошёлся бы с полем. Ошибка в чужом
 * обработчике ловится и пишется в консоль (не больше трёх раз на обработчик), игра идёт дальше; бот играет сам.
 */
import { cleanPix, cleanText } from './genre-match3-theme.js'

// Общие события всех движков, потом свои у трёх в ряд (не больше 10).
export const EVENTS = ['start', 'level', 'win', 'lose', 'pause', 'move', 'match', 'special', 'cascade', 'goal', 'map', 'drop', 'hit', 'shuffle']
export const ACTS = ['score', 'give', 'say', 'win', 'lose', 'moves', 'special', 'shuffle']
export const KINDS = ['row', 'col', 'bomb', 'color']

const isNum = (v) => typeof v === 'number' && isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10
export function freeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v) }
  return o
}

export function makeHooks(T, io = {}) {
  const TAG = '[match3] extra'
  const subs = new Map(EVENTS.map((n) => [n, []])), ticks = [], fails = new Map(), said = new Set()
  const warn = (s) => { if (said.size < 40 && !said.has(s)) { said.add(s); console.warn(TAG + ': ' + s) } }
  function guard(fn, args, where) {
    try { return fn(...args) } catch (e) {
      const n = (fails.get(fn) || 0) + 1
      fails.set(fn, n)
      if (n <= 3) console.error(TAG + ' ' + where + (n === 3 ? ' (next errors of this handler hidden)' : '') + ':', e)
      return undefined
    }
  }
  function emit(name, data) {
    const list = subs.get(name)
    if (!list.length) return
    const e = freeze({ type: name, ...(typeof data === 'function' ? data() : data) })
    for (const fn of list.slice()) guard(fn, [e], 'on ' + name)
  }
  const board = () => (io.board ? io.board() : null)
  const info = () => (io.info ? io.info() : { mode: 'menu', level: 0, levels: 0, progress: 0, stars: 0, busy: false })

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
  // Кадр игры: сначала отложенные действия (поле стоит), потом every.
  let clock = 0
  function tick(dt) {
    if (!(dt > 0)) return
    clock += dt
    flush()
    if (!ticks.length) return
    const s = state()
    for (const fn of ticks.slice()) guard(fn, [dt, s], 'every')
  }

  // ---------- снимок ----------
  function state() {
    const b = board(), i = info(), s = b ? b.snapshot() : null, rows = []
    if (s) for (let y = 0; y < s.h; y++) rows.push(s.grid.slice(y * s.w, (y + 1) * s.w))
    return freeze({
      score: s ? s.score : 0, level: i.level + 1, levels: i.levels, time: r1(clock), mode: i.mode,
      moves: s ? s.moves : null, timeLeft: s ? s.time : null,
      goals: s ? s.goals.map(([kind, have, need, tile]) => ({ kind, have, need, tile: tile === undefined ? null : tile })) : [],
      board: rows, w: s ? s.w : 0, h: s ? s.h : 0, won: !!(s && s.won), lost: !!(s && s.lost), done: i.mode === 'done',
      stars: i.stars, progress: i.progress, busy: !!i.busy,
    })
  }

  // ---------- шаги поля -> события своего кода ----------
  let goalsDone = new Set()
  const xy = (k) => { const b = board(), w = b ? b.w : 1; return { x: k % w, y: Math.floor(k / w) } }
  const tileName = (c) => (c >= 0 && T.tiles[c] ? T.tiles[c].name || T.tiles[c].art : '')
  function step(st) {
    switch (st.kind) {
      case 'swap': if (!st.back) emit('move', () => ({ from: xy(st.a), to: xy(st.b), moves: st.stat ? st.stat.moves : null })); break
      case 'clear':
        for (const g of st.groups) emit('match', { n: g.n, tile: g.c, name: tileName(g.c), special: g.s || '', chain: st.chain })
        for (const m of st.made) emit('special', () => ({ kind: m.s, made: true, ...xy(m.i) }))
        for (const f of st.fired) emit('special', () => ({ kind: f.s, made: false, ...xy(f.i) }))
        for (const h of st.hits) emit('hit', () => ({ what: h.what, left: h.left, ...xy(h.i) }))
        if (st.chain >= 2 && st.groups.length) emit('cascade', { chain: st.chain })
        break
      case 'collect': for (const it of st.items) emit('drop', () => xy(it.i)); break
      case 'shuffle': emit('shuffle', {}); break
    }
    if (st.stat) for (const [kind, have, need, tile] of st.stat.goals) {
      const k = kind + ':' + (tile === undefined ? '' : tile)
      if (have >= need && !goalsDone.has(k)) { goalsDone.add(k); emit('goal', { kind, have, need, tile: tile === undefined ? null : tile }) }
    }
  }

  // ---------- свои предметы на поле ----------
  // Записи { obj | canvas | px, at: { x, y, size } }; рисует и ставит движок (added()). Уходят со сменой уровня;
  // добавленные вне уровня (карта, меню) ждут следующий уровень.
  let live = false, added = [], pending = [], uid = 0
  function add(obj, cell) {
    let rec = null
    if (obj && typeof obj === 'object' && Array.isArray(obj.art)) { const px = cleanPix(obj.art, obj.pal, warn, 'add.art'); if (px) rec = { px } }
    else if (obj && typeof obj.getContext === 'function') rec = { canvas: obj }
    else if (obj && typeof obj.setPosition === 'function') rec = { obj }
    if (!rec) { warn('add(obj, { x, y }): obj is a Phaser object, a canvas or { art: pixel rows, pal }'); return null }
    const c = cell && typeof cell === 'object' ? cell : {}
    rec.id = ++uid
    rec.at = { x: Math.max(-4, Math.min(14, isNum(c.x) ? c.x : 0)), y: Math.max(-4, Math.min(14, isNum(c.y) ? c.y : 0)), size: Math.max(0.2, Math.min(6, isNum(c.size) ? c.size : 1)) }
    ;(live ? added : pending).push(rec)
    if (live && io.put) io.put(rec)
    return rec.obj || rec.go || null
  }
  function clearAdded(keep) {
    for (const r of added) if (io.drop) io.drop(r)
    added = keep ? pending : []
    if (keep) pending = []
  }

  // ---------- действия ----------
  const bad = (s) => { warn(s); return false }
  let queue = []
  // Поле меняется только в покое: во время анимации действие ждёт (flush из tick или из движка после хода).
  function run(fn) {
    if (io.busy && io.busy()) { queue.push(fn); return true }
    return fn()
  }
  function flush() {
    // Действие само может начать анимацию (перемешать): остальные снова ждут её конца.
    while (queue.length && !(io.busy && io.busy())) guard(queue.shift(), [], 'act')
  }
  const level = () => { const b = board(); return b && !b.S.won && !b.S.lost ? b : null }
  const changed = () => { if (io.sync) io.sync(); if (io.after) io.after() }
  const tileOf = (id) => {
    if (isNum(id)) return id >= 0 && id < T.tiles.length ? Math.floor(id) : -1
    return T.tiles.findIndex((t) => t.name === id || t.art === id)
  }
  const act = {
    score(n) {
      if (!isNum(n)) return bad('act.score(n): n is a number')
      return run(() => { const b = level(); if (!b) return false; b.S.score = Math.max(0, b.S.score + Math.round(n)); changed(); return b.S.score })
    },
    moves(n) {
      if (!isNum(n)) return bad('act.moves(n): n is a number')
      return run(() => {
        const b = board()
        if (!b || b.S.won || !b.level.moves) return false
        // Ход назад спасает уровень, который проиграли нехваткой ходов, пока окно проигрыша не открылось.
        b.S.moves = Math.max(0, Math.min(999, b.S.moves + Math.round(n)))
        if (b.S.moves > 0 && b.S.lost && !(io.info && io.info().ending)) b.S.lost = false
        if (b.S.moves <= 0) b.S.lost = true
        changed()
        return b.S.moves
      })
    },
    give(id, n = 1) {
      if (!isNum(n)) return bad('act.give(id, n): n is a number')
      if (id === 'moves') return act.moves(n)
      if (id === 'score') return act.score(n)
      if (id === 'time') return run(() => { const b = level(); if (!b || !b.level.time) return false; b.S.time = Math.max(0, b.S.time + n); changed(); return Math.ceil(b.S.time) })
      const c = tileOf(id)
      if (c < 0) return bad('act.give(id, n): id is moves, time, score or a tile (index or name)')
      return run(() => { const b = level(); if (!b || c >= b.S.got.length) return false; b.S.got[c] = Math.max(0, b.S.got[c] + Math.round(n)); b.S.won = b.goals().every(([, h, need]) => h >= need); changed(); return b.S.got[c] })
    },
    say(text) { const t = cleanText(text == null ? '' : String(text), 90); if (!t) return false; if (io.say) io.say(t); return true },
    win() { return run(() => { const b = level(); if (!b) return false; b.S.won = true; changed(); return true }) },
    lose() { return run(() => { const b = level(); if (!b) return false; b.S.lost = true; changed(); return true }) },
    special(cell, kind) {
      if (!KINDS.includes(kind)) return bad('act.special({ x, y }, kind): kind is ' + KINDS.join(' '))
      return run(() => {
        const b = level(), c = cell && typeof cell === 'object' ? cell : {}
        if (!b || !isNum(c.x) || !isNum(c.y)) return false
        const x = Math.round(c.x), y = Math.round(c.y)
        if (x < 0 || y < 0 || x >= b.w || y >= b.h || !b.movable(y * b.w + x)) return false
        const t = b.cells[y * b.w + x].t
        if (t.item) return false
        t.s = kind
        if (kind === 'color') t.c = -1
        changed()
        return true
      })
    },
    shuffle() { return run(() => { const b = level(); if (!b) return false; const st = b.shuffleNow(); if (io.play) io.play([st]); else step(st); return true }) },
  }
  // Своих строк на экране не больше LINES (экран трёх в ряд); лишняя: замечание.
  const LINES = 6, shown = new Set()
  const hud = {
    line(id, text) {
      const k = String(id == null ? '' : id).slice(0, 24)
      if (!k) return bad('hud.line(id, text): id is a short string')
      const t = text == null ? '' : cleanText(String(text), 60)
      if (t && !shown.has(k) && shown.size >= LINES) return bad('hud.line: at most ' + LINES + ' lines, "' + k + '" skipped')
      if (t) shown.add(k); else shown.delete(k)
      if (io.line) io.line(k, t)
      return true
    },
  }

  // ---------- ход игры (зовёт движок) ----------
  return {
    game: { on, every, state, add, act, hud },
    step, tick, flush, warn,
    added: () => added,
    start() { emit('start', {}) },
    pause(p) { emit('pause', { paused: !!p }) },
    // Уровень открылся: прошлые свои предметы уходят, ждавшие встают; цели заново.
    level(i, lv) {
      clearAdded(true); live = true; goalsDone = new Set(); clock = 0; queue = []
      emit('level', () => ({ n: i + 1, goals: lv.goals.map((g) => ({ kind: g.kind, need: g.n, tile: g.tile === undefined ? null : g.tile })), moves: lv.moves || null, time: lv.time || null }))
    },
    // Карта: уровень закрыт, свои предметы с ним.
    map(o) { clearAdded(false); live = false; clock = 0; queue = []; emit('map', o) },
    won(o) { emit('win', o) },
    lost(o) { emit('lose', o) },
  }
}
