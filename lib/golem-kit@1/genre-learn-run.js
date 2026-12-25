/*
 * genre-learn-run.js: ход игры движка «учебная игра» без DOM (тот же код в браузере и в тестах на node).
 *
 * createGame(T, opts) ведёт занятие: остановки с заданиями, ответ и разбор ошибки, серия верных ответов, жизни и
 * таймер (если тема включила), подсказки помощника, повтор заданий с ошибкой в конце остановки, звёзды и итог с
 * процентом. Режимы: quiz (одна остановка, жизни), map (остановки по порядку, герой идёт по карте), walk (остановки в
 * любом порядке, герой ходит сам), lanes (бег к воротам с ответами), pairs (поля с парами карточек).
 * Экран (genre-learn.js) зовёт методы тем же вводом, что игрок: answer, digit, tile, pick, submit, next, hint, lane,
 * dash, flip, move, interact; tick(dt) двигает время. События для вида и звука копятся в game.events.
 *
 * Свой код игры (js/extra.js) по общему порядку движков жанров: makeApi(game) → on, every, state, add, act, hud.line.
 * События: start level win lose pause + task answer mistake hint stop final streak pair.
 */
import { makeHooks, makeLines, frozen, lineText } from './genre-topdown-hooks.js'
import { buildDeck, check, matchOk, keyOf, hintOf, toChoice, fromQuestion, answerLabel, parseNumber, shuffle } from './genre-learn-tasks.js'
import { cleanQuestion, cleanText, fill } from './genre-learn-theme.js'
import { mulberry } from './genre-learn-math.js'

export const LEARN_EVENTS = ['task', 'answer', 'mistake', 'hint', 'stop', 'final', 'streak', 'pair']
export const LEARN_ACTS = ['score', 'say', 'life', 'hint', 'skip', 'ask', 'win', 'lose']
// Полосы: скорость бега и расстояние до ворот по темпу; calm даёт около 9 секунд и замедляется у ворот.
export const LANES = { calm: { speed: 5, dist: 44 }, normal: { speed: 7, dist: 42 }, fast: { speed: 9, dist: 40 }, slowAt: 12, slowK: 0.45, dash: 5, after: 0.6 }
// Прогулка: комната в условных метрах, скорость героя, как близко подойти к собеседнику.
export const WALK = { w: 16, h: 10, cx: 8, cy: 5.4, speed: 4.4, near: 1.7, body: 0.75 }
export const PAIR_WAIT = 0.9
const RIGHT_AUTO = 1.15, FINAL_SEC = 2.6, TRAVEL_SEC = 1.5

export const starsOf = (wrong, n) => (wrong <= 0 ? 3 : wrong <= Math.ceil(n / 3) ? 2 : 1)
export const starsOfPercent = (p) => (p >= 90 ? 3 : p >= 60 ? 2 : 1)
// Сетка карточек «пары»: столбцов под число карточек и положение экрана.
export const pairCols = (n, portrait) => (portrait ? (n <= 8 ? 2 : n <= 12 ? 3 : 4) : n <= 6 ? 3 : n <= 8 ? 4 : n <= 12 ? 4 : n <= 14 ? 5 : 6)
// Места собеседников прогулки: по кругу комнаты, без середины (там стартует герой).
export function walkSpots(n) {
  const out = []
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2; out.push({ x: WALK.cx + Math.cos(a) * (WALK.w / 2 - 2.2), y: WALK.cy + Math.sin(a) * (WALK.h / 2 - 2.3) }) }
  return out
}

export function createGame(T, opts = {}) {
  const hooks = makeHooks('learn', LEARN_EVENTS)
  const lines = opts.lines || makeLines()
  const X = T.texts, staged = T.mode === 'map' || T.mode === 'walk'
  let runs = 0, rng = mulberry(1), deck = null
  const game = { T, hooks, lines, events: [], S: null, stickers: [] }
  const ui = (type, data) => { if (game.events.length < 200) game.events.push(Object.assign({ type }, data)) }
  let S = null

  function fresh(seed) {
    rng = mulberry((T.seed || 1) * 31 + seed * 977 + 5)
    deck = buildDeck(T, { seed, speech: !!opts.speech })
    S = game.S = {
      mode: T.mode, phase: 'idle', time: 0, si: -1, queue: [], qi: 0, task: null, reviewing: false, retry: [],
      right: 0, wrong: 0, total: deck.total, points: 0, streak: 0, bestStreak: 0, lives: T.lives, hints: 0, mistakes: [],
      stops: deck.stops.map((s) => ({ name: s.name, icon: s.icon, text: s.text, at: s.at || null, image: s.image || '', n: s.tasks.length, right: 0, wrong: 0, stars: 0, done: false })),
      used: {}, picked: [], matched: [], typed: '', missed: 0, hinted: false, feedback: null, wait: 0, timeLeft: 0, cursor: 0, cursorOn: false, sel: -1,
      travel: null, lanes: null, board: null, walk: null, over: '', result: null,
    }
    if (T.mode === 'walk') S.walk = { x: WALK.cx, y: WALK.cy + 0.3, mx: 0, my: 0, face: 1, moving: false, near: -1, spots: walkSpots(deck.stops.length), step: 0 }
  }
  const doneCount = () => S.stops.filter((s) => s.done).length
  // Доля верных с первой попытки (у пар: найденные пары к числу попыток).
  const percent = () => { const n = S.right + S.wrong; return n ? Math.round((S.right / n) * 100) : 0 }
  const starsNow = () => S.stops.reduce((a, s) => a + s.stars, 0)

  // ---------- начало ----------
  // at: с какой остановки (продолжение пути); keep: сохранённое { done: [звёзды], right, wrong, points }.
  function begin(o = {}) {
    runs++
    fresh(o.seed !== undefined ? o.seed : runs)
    game.stickers.length = 0
    const keep = staged && o.keep && Array.isArray(o.keep.done) && o.keep.done.length === S.stops.length && o.keep.done.some((v) => !v) ? o.keep : null
    if (keep) { keep.done.forEach((v, i) => { if (v) { S.stops[i].done = true; S.stops[i].stars = v; S.stops[i].right = S.stops[i].n } }); S.right = keep.right | 0; S.wrong = keep.wrong | 0; S.points = keep.points | 0 }
    hooks.emit('start', { levels: S.stops.length, level: doneCount() + 1, mode: T.mode })
    ui('start')
    if (T.mode === 'pairs') return openBoard(0)
    if (T.mode === 'walk') { S.phase = 'travel'; return }
    if (T.mode === 'map') return travelTo(S.stops.findIndex((s) => !s.done), true)
    openStop(0)
  }
  function travelTo(i, first) {
    if (i < 0) return finale()
    S.phase = 'travel'; S.travel = { from: first ? i - 1 : S.si, to: i, u: 0, sec: TRAVEL_SEC }
  }
  function openStop(i) {
    const st = deck.stops[i]
    S.si = i; S.queue = st.tasks.slice(); S.qi = 0; S.reviewing = false; S.retry = []; S.travel = null
    hooks.emit('level', { level: i + 1, levels: S.stops.length, name: st.name })
    ui('level', { stop: i })
    if (staged) { S.phase = 'intro'; return }
    if (T.mode === 'lanes') S.lanes = { lane: 1, n: 3, dist: 0, D: 0, run: 0, boost: false, moved: false, x: 1 }
    startTask()
  }
  function startTask() {
    const t = S.queue[S.qi]
    S.task = t; S.phase = 'task'; S.used = {}; S.picked = []; S.matched = []; S.typed = ''; S.missed = 0; S.hinted = false; S.feedback = null; S.cursor = 0; S.cursorOn = false; S.sel = -1
    S.timeLeft = T.timer && !S.reviewing && !S.lanes ? T.timer : 0
    if (S.lanes) { const L = S.lanes, P = LANES[T.pace]; L.n = t.options.length; L.lane = Math.min(L.lane, L.n - 1); L.dist = L.D = P.dist; L.boost = false; L.moved = false }
    const n = taskNo()
    hooks.emit('task', { n: n.n, total: n.m, type: t.type, q: t.q, review: S.reviewing })
    ui('task', { task: t })
  }
  // Номер задания для экрана: внутри остановки, у повтора свой счёт.
  function taskNo() { return { n: S.qi + 1, m: S.queue.length } }

  // ---------- ответ ----------
  function resolve(ok, given) {
    if (S.phase !== 'task') return null
    const t = S.task, st = S.stops[S.si]
    if (!S.reviewing) {
      if (ok) { S.right++; st.right++ } else { S.wrong++; st.wrong++ }
    }
    let gain = 0
    if (ok) {
      S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak)
      gain = S.reviewing ? 3 : (S.hinted ? 5 : 10) + (S.streak >= 3 ? 5 : 0)
      S.points += gain
      if (S.streak >= 3) hooks.emit('streak', { n: S.streak })
    } else {
      S.streak = 0
      if (!S.reviewing) {
        if (T.review) S.retry.push(t)
        if (!S.mistakes.some((m) => m.q === t.q && m.a === answerLabel(t))) S.mistakes.push({ q: t.q, a: answerLabel(t) })
        if (T.lives > 0) S.lives = Math.max(0, S.lives - 1)
      }
    }
    const praise = T.look === 'calm' ? X.praiseCalm : X.praise
    S.feedback = { ok, gain, label: answerLabel(t), why: t.why || '', title: ok ? praise[Math.floor(rng() * praise.length)] : given === 'time' ? X.timeUp : X.wrong, say: t.after || (t.mark === 'listen' ? t.say : '') }
    S.phase = 'feedback'; S.wait = ok ? (S.lanes ? LANES.after : RIGHT_AUTO) : 0
    const data = { ok, q: t.q, answer: answerLabel(t), type: t.type, streak: S.streak, review: S.reviewing }
    hooks.emit('answer', data)
    if (!ok) hooks.emit('mistake', { q: t.q, answer: answerLabel(t), why: t.why || '', lives: S.lives })
    ui(ok ? 'right' : 'wrong', { gain, streak: S.streak, lives: S.lives, given })
    return S.feedback
  }
  function answer(resp) {
    if (S.phase !== 'task' || !S.task) return null
    if (S.task.type === 'match') return null
    if (S.task.type === 'choice' && (!(resp >= 0 && resp < S.task.options.length) || (S.used.hidden || []).includes(resp))) return null
    return resolve(check(S.task, resp), resp)
  }
  // Ввод числа с клавиш: цифры, запятая, минус, стирание; submit проверяет.
  function digit(ch) {
    const t = S.task
    if (S.phase !== 'task' || !t || t.type !== 'input') return
    if (ch === 'back') S.typed = S.typed.slice(0, -1)
    else if (ch === '-' ) { if (t.keys === 'neg') S.typed = S.typed.startsWith('-') ? S.typed.slice(1) : '-' + S.typed }
    else if (ch === '.') { if (t.keys !== 'int' && S.typed && !S.typed.includes('.')) S.typed += '.' }
    else if (/^\d$/.test(ch) && S.typed.replace(/\D/g, '').length < 8) S.typed += ch
    ui('key')
  }
  // Плитка в ответ (или обратно, если уже стоит); undo убирает последнюю.
  function tile(i) {
    const t = S.task
    if (S.phase !== 'task' || !t || t.type !== 'order' || !(i >= 0 && i < t.tiles.length)) return
    const at = S.picked.indexOf(i)
    if (at >= 0) S.picked.splice(at, 1); else S.picked.push(i)
    ui('tile')
  }
  function undo() { if (S.phase === 'task' && S.task && S.task.type === 'order' && S.picked.length) { S.picked.pop(); ui('tile') } else if (S.task && S.task.type === 'input') digit('back') }
  function submit() {
    const t = S.task
    if (S.phase !== 'task' || !t) return null
    if (t.type === 'input') return S.typed && S.typed !== '-' ? resolve(check(t, parseNumber(S.typed)), S.typed) : null
    if (t.type === 'order') return S.picked.length === t.solution.length ? resolve(check(t, S.picked), S.picked.slice()) : null
    return null
  }
  // Пара в задании «соедини»: левый и правый номер; ошибка считается, задание идёт дальше до последней пары.
  function pick(l, r) {
    const t = S.task
    if (S.phase !== 'task' || !t || t.type !== 'match' || S.matched.includes(l) || S.matched.some((m) => t.key[m] === r)) return null
    if (matchOk(t, l, r)) { S.matched.push(l); ui('matchOk', { l, r }); if (S.matched.length === t.left.length) resolve(S.missed === 0, 'match'); return true }
    S.missed++; ui('matchMiss', { l, r })
    return false
  }
  // Клавишей: первая цифра выбирает слово слева, вторая его пару справа.
  function matchKey(i) {
    const t = S.task
    if (S.phase !== 'task' || !t || t.type !== 'match' || !(i >= 0 && i < t.left.length)) return
    if (S.sel < 0) { if (!S.matched.includes(i)) { S.sel = i; ui('tile') } return }
    const l = S.sel
    S.sel = -1
    pick(l, i); ui('tile')
  }
  // Касанием: слово слева выбрано (повторное касание снимает выбор).
  function select(l) { const t = S.task; if (S.phase === 'task' && t && t.type === 'match' && l >= 0 && l < t.left.length && !S.matched.includes(l)) { S.sel = S.sel === l ? -1 : l; ui('tile') } }
  function hint() {
    if (S.phase !== 'task' || !T.hints || !S.task) return null
    const h = hintOf(S.task, S.used, rng, T, { picked: S.picked, matched: S.matched })
    if (!h) return null
    if (h.text) S.used.text = true
    else {
      S.hinted = true
      if (h.hide !== undefined) S.used.hidden = (S.used.hidden || []).concat(h.hide)
      if (h.options) { S.task = h.options; S.queue[S.qi] = h.options }
      if (h.reset) S.picked = []
      if (h.place !== undefined && h.place >= 0) S.picked.push(h.place)
      if (h.pair) S.matched.push(h.pair[0])
    }
    S.hints++
    hooks.emit('hint', { text: h.text || '' })
    ui('hint', { text: h.text || '' })
    if (h.pair && S.matched.length === S.task.left.length) resolve(S.missed === 0, 'match')
    return h
  }

  // ---------- дальше ----------
  // next: «Дальше» на любом окне (начало остановки, разбор ошибки, итог остановки, повтор, финал).
  function next() {
    if (S.phase === 'stopEnd' && T.mode === 'pairs') return afterBoard()
    if (S.phase === 'intro') return startTask()
    if (S.phase === 'review') { S.reviewing = true; S.queue = S.retry.map((t) => reshuffled(t)); S.retry = []; S.qi = 0; return startTask() }
    if (S.phase === 'stopEnd') return afterStop()
    if (S.phase === 'travel' && T.mode === 'map' && S.travel) { S.travel.u = 1; return }
    if (S.phase === 'final') return finish()
    if (S.phase !== 'feedback') return
    if (T.lives > 0 && S.lives <= 0 && !S.reviewing) return lose()
    S.qi++
    if (S.qi < S.queue.length) return startTask()
    if (!S.reviewing && S.retry.length && T.review) { S.phase = 'review'; S.task = null; ui('review', { n: S.retry.length }); return }
    endStop()
  }
  // Задание для повтора: варианты и плитки в новом порядке.
  function reshuffled(t) {
    if (t.type === 'choice' && t.mark !== 'tf') { const right = t.options[t.answer], opts = shuffle(t.options, rng); return { ...t, options: opts, answer: opts.indexOf(right) } }
    if (t.type === 'order') { let tiles = t.tiles; for (let k = 0; k < 5; k++) { tiles = shuffle(t.solution, rng); if (tiles.some((v, i) => v !== t.solution[i])) break } return { ...t, tiles } }
    return t
  }
  function endStop() {
    const st = S.stops[S.si]
    st.done = true; st.stars = starsOf(st.wrong, st.n); S.task = null; S.lanes = null
    hooks.emit('stop', { stop: S.si + 1, stops: S.stops.length, name: st.name, stars: st.stars, right: st.right, wrong: st.wrong })
    save()
    if (!staged) return finale()
    S.phase = 'stopEnd'; ui('stop', { stop: S.si, stars: st.stars })
  }
  function afterStop() {
    if (S.stops.every((s) => s.done)) return finale()
    if (T.mode === 'walk') { S.phase = 'travel'; return }
    travelTo(S.stops.findIndex((s) => !s.done))
  }
  function finale() {
    const p = percent(), n = S.right + S.wrong
    S.result = { percent: p, stars: T.mode === 'pairs' ? Math.max(1, Math.round(starsNow() / Math.max(1, S.stops.length))) : starsOfPercent(p), right: S.right, total: n, points: S.points, starsAll: starsNow(), mistakes: S.mistakes.slice(0, 8) }
    S.phase = 'final'; S.wait = FINAL_SEC; S.task = null; S.lanes = null
    hooks.emit('final', { percent: p, stars: S.result.stars, right: S.right, total: n, score: S.points })
    ui('final', S.result)
  }
  function finish() { if (S.phase !== 'final') return; S.phase = 'done'; S.over = 'win'; if (opts.save) opts.save(null); hooks.emit('win', { score: S.points, percent: S.result.percent }); ui('done') }
  function lose() { S.phase = 'lost'; S.over = 'lose'; S.task = null; S.lanes = null; S.result = { percent: percent(), stars: 0, right: S.right, total: S.right + S.wrong, points: S.points, starsAll: starsNow(), mistakes: S.mistakes.slice(0, 8) }; hooks.emit('lose', { score: S.points }); ui('lost') }
  function save() { if (staged && opts.save) opts.save({ done: S.stops.map((s) => (s.done ? s.stars : 0)), right: S.right, wrong: S.wrong, points: S.points }) }

  // ---------- полосы ----------
  function lane(dir) {
    const L = S.lanes
    if (!L || S.phase !== 'task') return
    const to = Math.max(0, Math.min(L.n - 1, L.lane + (dir < 0 ? -1 : 1)))
    L.moved = true
    if (to !== L.lane) { L.lane = to; ui('lane') }
  }
  function laneTo(i) { const L = S.lanes; if (L && S.phase === 'task' && i >= 0 && i < L.n) { L.moved = true; if (i !== L.lane) { L.lane = i; ui('lane') } } }
  function dash() { const L = S.lanes; if (L && S.phase === 'task' && !L.boost) { L.boost = true; L.moved = true; ui('dash') } }

  // ---------- пары ----------
  function openBoard(i) {
    const pairs = deck.boards[i], cards = []
    pairs.forEach((p, k) => { cards.push({ text: p[0], pair: k, open: false, done: false }); cards.push({ text: p[1], pair: k, open: false, done: false }) })
    S.si = i; S.board = { cards: shuffle(cards, rng), open: [], wait: 0, tries: 0, found: 0, pairs: pairs.length, cols: pairCols(cards.length, false) }
    S.cursor = 0; S.cursorOn = false; S.phase = 'task'; S.task = null; S.stops[i].n = pairs.length
    hooks.emit('level', { level: i + 1, levels: S.stops.length, name: S.stops[i].name })
    ui('level', { stop: i }); ui('board')
  }
  function closeOpen() { const B = S.board; for (const k of B.open) B.cards[k].open = false; B.open = []; B.wait = 0 }
  function flip(i) {
    const B = S.board
    if (!B || S.phase !== 'task' || !(i >= 0 && i < B.cards.length)) return null
    if (B.wait > 0) closeOpen()
    const c = B.cards[i]
    if (c.open || c.done) return null
    c.open = true; B.open.push(i); S.cursor = i; ui('flip', { i })
    if (B.open.length < 2) return 'open'
    const [a, b] = B.open.map((k) => B.cards[k]), st = S.stops[S.si]
    B.tries++
    if (a.pair === b.pair) {
      a.done = b.done = true; a.open = b.open = false; B.open = []; B.found++; S.right++; st.right++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); S.points += 10 + (S.streak >= 3 ? 5 : 0)
      hooks.emit('pair', { ok: true, a: a.text, b: b.text }); ui('pair', { a: a.text, b: b.text })
      if (S.streak >= 3) hooks.emit('streak', { n: S.streak })
      if (B.found === B.pairs) { st.done = true; st.stars = B.tries <= B.pairs + 2 ? 3 : B.tries <= B.pairs * 2 ? 2 : 1; hooks.emit('stop', { stop: S.si + 1, stops: S.stops.length, name: st.name, stars: st.stars, right: st.right, wrong: st.wrong }); S.phase = 'stopEnd'; ui('stop', { stop: S.si, stars: st.stars }) }
      return 'pair'
    }
    st.wrong++; S.wrong++; S.streak = 0; B.wait = PAIR_WAIT
    hooks.emit('pair', { ok: false, a: a.text, b: b.text }); ui('pairMiss')
    return 'miss'
  }
  function cursorMove(dx, dy) {
    const B = S.board
    if (!B || S.phase !== 'task') return
    const n = B.cards.length, c = B.cols, x = S.cursor % c, y = Math.floor(S.cursor / c)
    const to = Math.max(0, Math.min(Math.ceil(n / c) - 1, y + dy)) * c + Math.max(0, Math.min(c - 1, x + dx))
    S.cursor = Math.min(n - 1, to); S.cursorOn = true; ui('cursor')
  }
  function afterBoard() { if (S.si + 1 < deck.boards.length) openBoard(S.si + 1); else finale() }

  // ---------- прогулка ----------
  function move(ax, ay) { if (S.walk) { S.walk.mx = ax; S.walk.my = ay } }
  function interact() {
    const Wk = S.walk
    if (!Wk || S.phase !== 'travel' || Wk.near < 0) return false
    openStop(Wk.near)
    return true
  }
  function walkStep(dt) {
    const Wk = S.walk, len = Math.hypot(Wk.mx, Wk.my)
    Wk.moving = len > 0.15
    if (Wk.moving) {
      const k = Math.min(1, len), nx = Wk.x + (Wk.mx / len) * k * WALK.speed * dt, ny = Wk.y + (Wk.my / len) * k * WALK.speed * dt
      Wk.x = Math.max(0.7, Math.min(WALK.w - 0.7, nx)); Wk.y = Math.max(1.2, Math.min(WALK.h - 0.6, ny))
      if (Math.abs(Wk.mx) > 0.2) Wk.face = Wk.mx > 0 ? 1 : -1
      // Собеседника не пройти насквозь.
      for (const p of Wk.spots) { const dx = Wk.x - p.x, dy = Wk.y - p.y, d = Math.hypot(dx, dy); if (d < WALK.body && d > 0.001) { Wk.x = p.x + (dx / d) * WALK.body; Wk.y = p.y + (dy / d) * WALK.body } }
      Wk.step += dt
      if (Wk.step > 0.32) { Wk.step = 0; ui('step') }
    }
    let best = -1, bd = WALK.near
    Wk.spots.forEach((p, i) => { if (S.stops[i].done) return; const d = Math.hypot(Wk.x - p.x, Wk.y - p.y); if (d < bd) { bd = d; best = i } })
    Wk.near = best
  }

  // ---------- время ----------
  function tick(dt) {
    if (!S || !(dt > 0)) return
    S.time += dt
    if (S.phase === 'task') {
      if (S.timeLeft > 0) { S.timeLeft -= dt; if (S.timeLeft <= 0) { S.timeLeft = 0; resolve(false, 'time') } }
      if (S.phase === 'task' && S.lanes) {
        const L = S.lanes, P = LANES[T.pace]
        const k = L.boost ? LANES.dash : T.pace === 'calm' && !L.moved && L.dist < LANES.slowAt ? LANES.slowK : 1
        const d = P.speed * k * dt
        L.dist -= d; L.run += d
        L.step = (L.step || 0) + dt * (L.boost ? 1.8 : 1); if (L.step > 0.3) { L.step = 0; ui('step') }
        if (L.dist <= 0) { L.dist = 0; resolve(check(S.task, L.lane), L.lane) }
      }
      if (S.board && S.board.wait > 0) { S.board.wait -= dt; if (S.board.wait <= 0) closeOpen() }
    } else if (S.phase === 'feedback') {
      if (S.lanes && S.feedback.ok) S.lanes.run += LANES[T.pace].speed * dt
      if (S.wait > 0) { S.wait -= dt; if (S.wait <= 0) next() }
    } else if (S.phase === 'travel') {
      if (S.walk) walkStep(dt)
      else if (S.travel) { const tr = S.travel; const was = tr.u; tr.u = Math.min(1, tr.u + dt / tr.sec); if (Math.floor(tr.u * 5) !== Math.floor(was * 5)) ui('step'); if (tr.u >= 1) openStop(tr.to) }
    } else if (S.phase === 'final') { S.wait -= dt; if (S.wait <= 0) finish() }
    hooks.tick(dt, state)
  }

  // ---------- снимок ----------
  function state() {
    if (!S) return { mode: T.mode, phase: 'idle', score: 0, level: 1, levels: 1, time: 0 }
    const no = S.task ? taskNo() : { n: 0, m: 0 }
    const out = { mode: T.mode, phase: S.phase, level: Math.max(1, S.si + 1), levels: S.stops.length, score: S.points, time: Math.round(S.time * 10) / 10, right: S.right, wrong: S.wrong, total: S.total, percent: percent(), streak: S.streak, lives: T.lives > 0 ? S.lives : null, stars: starsNow(), hints: S.hints, review: S.reviewing, won: S.over === 'win', lost: S.over === 'lose' }
    if (S.task) out.task = { n: no.n, total: no.m, type: S.task.type, q: S.task.q }
    if (S.walk) out.hero = { x: Math.round(S.walk.x * 100) / 100, y: Math.round(S.walk.y * 100) / 100 }
    if (S.lanes) out.hero = { x: S.lanes.lane, y: 0 }
    return out
  }
  // Снимок для бота-проверщика: состояние и ключ ответа.
  function snapshot() {
    const out = Object.assign({}, state())
    if (!S) return out
    if (S.task && S.phase === 'task') { out.key = keyOf(S.task); out.options = S.task.options ? S.task.options.length : 0; out.hidden = (S.used.hidden || []).slice(); out.typed = S.typed; out.picked = S.picked.slice(); out.matched = S.matched.slice(); out.tiles = S.task.tiles ? S.task.tiles.length : 0; out.cursor = S.cursor; out.sel = S.sel }
    if (S.lanes) out.lanes = { lane: S.lanes.lane, n: S.lanes.n, dist: Math.round(S.lanes.dist * 10) / 10, boost: S.lanes.boost }
    if (S.board) out.board = { cols: S.board.cols, cursor: S.cursor, wait: S.board.wait > 0, open: S.board.open.slice(), cards: S.board.cards.map((c) => (c.done ? -1 : c.pair)), found: S.board.found, pairs: S.board.pairs, tries: S.board.tries }
    if (S.walk) out.walk = { x: out.hero.x, y: out.hero.y, near: S.walk.near, spots: S.walk.spots.map((p, i) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, done: S.stops[i].done })) }
    if (S.travel) out.travel = { to: S.travel.to, u: Math.round(S.travel.u * 100) / 100 }
    out.stops = S.stops.map((s) => (s.done ? s.stars : 0))
    return out
  }

  // ---------- действия своего кода ----------
  const act = {
    score(n) { if (S && typeof n === 'number' && isFinite(n)) S.points = Math.max(0, Math.round(S.points + n)) },
    say(text) { const t = lineText(text, 140); if (t && opts.say) opts.say(t) },
    life(n = 1) { if (S && T.lives > 0 && typeof n === 'number' && isFinite(n)) { S.lives = Math.max(0, Math.min(9, S.lives + Math.round(n))); ui('lives') } },
    hint() { return !!hint() },
    // Пропустить задание без ошибки.
    skip() { if (S && S.phase === 'task' && S.task && !S.board) { S.feedback = { ok: true, gain: 0, label: '', why: '', title: '', say: '' }; S.phase = 'feedback'; S.wait = 0; next() } },
    // Свой вопрос следующим: тот же вид, что у questions темы.
    ask(q) { if (!S || S.board || S.si < 0) return false; const w = []; const Q = cleanQuestion(q, (m) => w.push(m), 'ask'); if (!Q) { console.warn('[learn] ask: ' + w.join('; ')); return false } let t = fromQuestion(Q, rng, T); if (S.lanes) t = toChoice(t, 3, rng, T); S.queue.splice(S.qi + 1, 0, t); return true },
    win() { if (S && S.phase !== 'done' && S.phase !== 'lost' && S.phase !== 'idle') finale() },
    lose() { if (S && S.phase !== 'done' && S.phase !== 'lost' && S.phase !== 'idle') lose() },
  }
  // Наклейка на сцене: { text (эмодзи или слово), size } в точке { x, y } экрана от 0 до 1; до нового забега.
  function add(obj, at) {
    const text = cleanText(obj && typeof obj === 'object' ? obj.text : obj, 16)
    if (!text) { console.warn('[learn] add: { text, size } is expected'); return null }
    const st = { text, size: Math.max(12, Math.min(160, (obj && obj.size) || 48)), x: at && isFinite(at.x) ? Math.max(0, Math.min(1, at.x)) : 0.5, y: at && isFinite(at.y) ? Math.max(0, Math.min(1, at.y)) : 0.2 }
    if (game.stickers.length < 40) game.stickers.push(st)
    return st
  }
  let paused = false
  Object.assign(game, {
    begin, answer, digit, tile, undo, submit, pick, matchKey, select, hint, next, lane, laneTo, dash, flip, cursorMove, move, interact, tick, state, snapshot, act, add,
    get deck() { return deck }, get phase() { return S ? S.phase : 'idle' }, taskNo, percent, starsNow, doneCount,
    layout(cols) { if (S && S.board && cols > 0) S.board.cols = cols },
    pause(on) { if (!!on !== paused) { paused = !!on; if (paused) hooks.emit('pause', {}) } },
    take() { const e = game.events; game.events = []; return e },
  })
  return game
}

// Действия ввода: цифры (ответ, плитка, пара, цифра числа), стрелки, Enter, стирание, минус, запятая, подсказка, звук.
export const ACTIONS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n0', 'go', 'left', 'right', 'up', 'down', 'back', 'minus', 'dot', 'hint', 'say']
/**
 * Нажатие действия: один путь у клавиатуры, экранных кнопок и бота-проверщика (в браузере и в тестах на node).
 * Возвращает true, когда действие что-то значило в этом месте игры.
 */
export function press(game, a) {
  const S = game.S
  if (!S) return false
  const ph = S.phase, t = S.task, d = /^n(\d)$/.exec(a), num = d ? +d[1] : -1
  if (a === 'hint') return !!game.hint()
  if (a === 'go') {
    if (ph === 'task') {
      if (S.board) return !!game.flip(S.cursor)
      if (S.lanes) { game.dash(); return true }
      if (t && (t.type === 'input' || t.type === 'order')) return !!game.submit()
      if (t && t.type === 'choice' && S.cursorOn) return !!game.answer(S.cursor)
      return false
    }
    if (ph === 'travel' && S.walk) return game.interact()
    if (ph === 'done' || ph === 'lost' || ph === 'idle') return false
    game.next()
    return true
  }
  if (ph !== 'task') return false
  const dir = a === 'left' ? [-1, 0] : a === 'right' ? [1, 0] : a === 'up' ? [0, -1] : a === 'down' ? [0, 1] : null
  if (S.board) { if (dir) game.cursorMove(dir[0], dir[1]); return !!dir }
  if (S.lanes) { if (a === 'left') game.lane(-1); else if (a === 'right') game.lane(1); else if (a === 'up') game.dash(); else if (num >= 1 && num <= S.lanes.n) game.laneTo(num - 1); else return false; return true }
  if (!t) return false
  if (t.type === 'choice') {
    if (num >= 1) return !!game.answer(num - 1)
    if (dir) { const n = t.options.length, hid = S.used.hidden || []; let c = S.cursorOn ? S.cursor : -1; for (let k = 0; k < n; k++) { c = (c + (dir[0] + dir[1] > 0 ? 1 : -1) + n * 2) % n; if (!hid.includes(c)) break } S.cursor = c; S.cursorOn = true; game.events.push({ type: 'cursor' }); return true }
    return false
  }
  if (t.type === 'input') { if (d) game.digit(d[1]); else if (a === 'back') game.digit('back'); else if (a === 'minus') game.digit('-'); else if (a === 'dot') game.digit('.'); else return false; return true }
  if (t.type === 'order') { if (d) game.tile(num === 0 ? 9 : num - 1); else if (a === 'back') game.undo(); else return false; return true }
  if (t.type === 'match') { if (num >= 1) { game.matchKey(num - 1); return true } return false }
  return false
}

// API своего кода (js/extra.js): общий порядок движков жанров.
export function makeApi(game) {
  const api = { ready: null, on: game.hooks.on, every: game.hooks.every, zone: game.hooks.zone, state: () => frozen(game.state()), add: game.add, act: Object.freeze({ ...game.act }), hud: { line: game.lines.line } }
  api.ready = Promise.resolve(api)
  return api
}
export { fill }
