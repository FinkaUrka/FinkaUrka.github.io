/*
 * genre-learn-tasks.js: задания движка «учебная игра» из содержания темы (genre-learn-theme.js).
 *
 * Тема даёт мало: раздел математики и класс, список слов, свои вопросы. Здесь из этого собирается колода заданий:
 *   - математика: задачи генератора (genre-learn-math.js) с выбором ответа или вводом числа;
 *   - слова: упражнения по кругу (выбери перевод, выбери слово, собери по буквам, услышь и выбери, соедини пары,
 *     верно ли), одно слово при повторе получает другое упражнение;
 *   - вопросы темы: выбор, верно или неверно, число, слово по буквам, порядок, пары.
 * Виды готового задания: choice (варианты), input (число с клавиш), order (плитки по порядку), match (пары).
 * buildDeck(T, o) раскладывает задания по остановкам режима, check и matchOk проверяют ответ, keyOf даёт ключ боту,
 * toChoice превращает любое задание в выбор (ворота режима «полосы»), hintOf делает подсказку помощника.
 * Без DOM: тесты гоняют на голом node.
 */
import { mathTask, mulberry, fmt, valueOf } from './genre-learn-math.js'
import { LANGS, fill } from './genre-learn-theme.js'

export const TASK_TYPES = ['choice', 'input', 'order', 'match']
const MAX_TILES = 10

export function shuffle(list, rng) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
// Перемешать так, чтобы порядок не совпал с исходным (плитки слова не должны лежать уже собранными).
function scramble(list, rng) {
  let a = list
  for (let k = 0; k < 6; k++) { a = shuffle(list, rng); if (a.some((v, i) => v !== list[i])) break }
  return a
}
// Число из набранного: запятая или точка, длинный минус, пробелы разрядов.
export function parseNumber(v) {
  if (typeof v === 'number') return v
  const s = String(v === undefined || v === null ? '' : v).replace(/[\s ]/g, '').replace(',', '.').replace('−', '-')
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN
}
const mathLang = (T) => (LANGS.includes(T.contentLang) ? T.contentLang : T.lang)

// Варианты с верным на случайном месте: → { options, answer }.
function optionsOf(right, wrong, rng) {
  const all = shuffle([right].concat(wrong), rng)
  return { options: all, answer: all.indexOf(right) }
}
// Неверные числа рядом с ответом (свой вопрос с числом, когда нужны ворота или подсказка).
function nearNumbers(a, rng) {
  const out = [], step = Number.isInteger(a) ? (Math.abs(a) >= 100 ? 10 : 1) : 0.1
  for (const k of shuffle([1, -1, 2, -2, 10, -10, 3], rng)) { const v = Math.round((a + k * step) * 1000) / 1000; if ((v >= 0 || a < 0) && v !== a && !out.includes(v)) out.push(v); if (out.length === 3) break }
  return out
}

// ---------- математика ----------
// form: 'choice' | 'input' | 'mix' (в смеси число вводят в двух задачах из пяти).
export function fromMath(spec, rng, T, form) {
  const L = mathLang(T), t = mathTask(spec, rng, L)
  const text = (v) => (typeof v === 'number' ? fmt(v, L) : String(v)) + (t.unit ? ' ' + t.unit : '')
  const base = { q: t.q, why: t.why, src: 'math', topic: t.topic, ...(t.short ? { short: t.short } : {}) }
  const typed = t.keys !== 'none' && typeof t.a === 'number' && (form === 'input' || (form === 'mix' && rng() < 0.4))
  if (typed) return { type: 'input', ...base, value: t.a, unit: t.unit || '', keys: t.keys, wrong: t.wrong.slice(), lang: L, label: text(t.a) }
  return { type: 'choice', ...base, ...optionsOf(text(t.a), t.wrong.map(text), rng), label: text(t.a) }
}

// ---------- свои вопросы темы ----------
export function fromQuestion(Q, rng, T) {
  const X = T.texts, base = { q: Q.q, why: Q.why || '', src: 'q', ...(Q.hint ? { hint: Q.hint } : {}), ...(Q.say ? { say: Q.say } : {}) }
  if (Q.kind === 'tf') return { type: 'choice', ...base, options: [X.yes, X.no], answer: Q.a ? 0 : 1, mark: 'tf', label: Q.a ? X.yes : X.no }
  if (Q.kind === 'choice') return { type: 'choice', ...base, ...optionsOf(Q.a, Q.wrong, rng), label: Q.a, ...(/_{2,}/.test(Q.q) ? { mark: 'gap' } : {}) }
  if (Q.kind === 'input') { const L = mathLang(T); return { type: 'input', ...base, value: Q.a, unit: Q.unit || '', keys: Q.a < 0 ? 'neg' : Number.isInteger(Q.a) ? 'int' : 'dec', wrong: nearNumbers(Q.a, rng), lang: L, label: fmt(Q.a, L) + (Q.unit ? ' ' + Q.unit : '') } }
  if (Q.kind === 'build') return buildTask(Q.a, Q.q || X.order, base, rng)
  if (Q.kind === 'order') { const sep = Q.parts.every((p) => [...p].length === 1) ? '' : ' '; return { type: 'order', ...base, q: Q.q || X.order, tiles: scramble(Q.parts, rng), solution: Q.parts.slice(), sep, label: Q.parts.join(sep) } }
  const left = Q.pairs.map((p) => p[0]), rights = Q.pairs.map((p) => p[1]), right = scramble(rights, rng)
  return { type: 'match', ...base, q: Q.q || X.match, left, right, key: rights.map((r) => right.indexOf(r)), label: Q.pairs.map((p) => p[0] + ' = ' + p[1]).join(', ') }
}
// Слово по буквам, фраза по словам.
function buildTask(word, q, base, rng) {
  const phrase = /\s/.test(word)
  let parts = phrase ? word.split(/\s+/) : [...word]
  // Длинное слово: плитки по несколько букв, не больше восьми плиток (их выбирают и цифрами).
  if (!phrase && parts.length > MAX_TILES) { const size = Math.ceil(parts.length / 8), out = []; for (let i = 0; i < parts.length; i += size) out.push(parts.slice(i, i + size).join('')); parts = out }
  if (phrase && parts.length > MAX_TILES) parts = parts.slice(0, MAX_TILES - 1).concat(parts.slice(MAX_TILES - 1).join(' '))
  return { type: 'order', ...base, q, tiles: scramble(parts, rng), solution: parts, sep: phrase ? ' ' : '', label: word }
}

// ---------- слова ----------
// Какие упражнения возможны для списка: слушать можно, когда браузер говорит; пары и выбор требуют нескольких слов.
export function wordKinds(T, words, o = {}) {
  const n = words.length, only = o.only
  return T.exercises.filter((k) => (!only || only.includes(k)) && (k === 'listen' ? !!o.speech && n >= 2 : k === 'match' ? n >= 3 : k === 'build' ? true : n >= 2))
}
export function fromWord(kind, word, words, rng, T) {
  const X = T.texts, { w, t } = word, base = { why: w + ' = ' + t, src: 'word', word: w }
  const others = shuffle(words.filter((x) => x.w !== w && x.t !== t), rng)
  if (kind === 'build') { const parts = /\s/.test(w) ? w.split(/\s+/) : [...w]; if (parts.length >= 2 && parts.length <= MAX_TILES) return buildTask(w, fill(/\s/.test(w) ? X.buildPhrase : X.build, { t }), base, rng); kind = 'choose' }
  if (!others.length) return buildTask(w, fill(X.build, { t }), base, rng)
  if (kind === 'match' && others.length >= 2) {
    const set = [word].concat(others.slice(0, 3)), rights = set.map((x) => x.t), right = scramble(rights, rng)
    return { type: 'match', ...base, q: X.match, left: set.map((x) => x.w), right, key: rights.map((r) => right.indexOf(r)), why: set.map((x) => x.w + ' = ' + x.t).join(', '), label: set.map((x) => x.w + ' = ' + x.t).join(', ') }
  }
  if (kind === 'truth') { const yes = rng() < 0.5, shown = yes ? t : others[0].t; return { type: 'choice', ...base, q: fill(X.truth, { w, t: shown }), options: [X.yes, X.no], answer: yes ? 0 : 1, mark: 'tf', label: yes ? X.yes : X.no, say: w } }
  if (kind === 'reverse') return { type: 'choice', ...base, q: fill(X.reverse, { t }), ...optionsOf(w, others.slice(0, 3).map((x) => x.w), rng), label: w, after: w }
  const wrong = others.slice(0, 3).map((x) => x.t)
  if (kind === 'listen') return { type: 'choice', ...base, q: X.listenQ, ...optionsOf(t, wrong, rng), label: t, say: w, mark: 'listen' }
  return { type: 'choice', ...base, q: fill(X.translate, { w }), ...optionsOf(t, wrong, rng), label: t, say: w }
}
// n заданий из списка слов: слова по кругу, упражнения по кругу со сдвигом на каждом круге.
export function fromWords(words, n, rng, T, o = {}) {
  const kinds = wordKinds(T, words, o), out = []
  if (!words.length || !kinds.length) return out
  const order = shuffle(words, rng), ks = shuffle(kinds, rng)
  for (let i = 0; i < n; i++) { const pass = Math.floor(i / order.length); out.push(fromWord(ks[(i + pass) % ks.length], order[i % order.length], words, rng, T)) }
  return out
}

// ---------- колода ----------
const LANE_KINDS = ['choose', 'reverse', 'truth', 'listen']
// Сколько заданий взять из содержания, когда тема число не назвала.
// Вся игра (викторина, полосы): слов 4–12, математики 10 (у полос 8, рядом с другим 5); остановка: 3–4 слова, 3 задачи.
function autoCount(c, cap, stop, lanes) {
  const q = c.questions.length, other = q || c.words.length
  const w = c.words.length ? (stop ? Math.max(3, Math.min(4, c.words.length)) : Math.max(4, Math.min(12, c.words.length))) : 0
  const m = c.math.length ? (stop ? (other ? 2 : 3) : other ? 5 : lanes ? 8 : 10) : 0
  return Math.max(1, Math.min(cap, q + w + m))
}
// n заданий из содержания { math, words, questions }: сначала вопросы темы, затем слова, остальное математика.
export function tasksFrom(c, n, rng, T, o = {}) {
  const lanes = T.mode === 'lanes', out = []
  const qs = (o.keepOrder ? c.questions : shuffle(c.questions, rng)).slice(0, n)
  for (const Q of qs) out.push(fromQuestion(Q, rng, T))
  let left = n - out.length
  if (left > 0 && c.words.length) {
    const take = c.math.length ? Math.min(left, Math.max(Math.ceil(left / 2), Math.min(left, c.words.length))) : left
    out.push(...fromWords(c.words, take, rng, T, { speech: o.speech, only: lanes ? LANE_KINDS : null }))
    left = n - out.length
  }
  if (left > 0 && c.math.length) { const form = lanes ? 'choice' : T.answer; for (let i = 0; i < left; i++) out.push(fromMath(c.math[i % c.math.length], rng, T, form)) }
  const mixed = o.keepOrder ? out : mixTypes(shuffle(out, rng))
  return lanes ? mixed.map((t) => toChoice(t, 3, rng, T)) : mixed
}
// Два одинаковых вида подряд по возможности разводим: игра не выглядит одним тестом.
function mixTypes(list) {
  for (let i = 2; i < list.length; i++) if (list[i].type === list[i - 1].type && list[i].type === list[i - 2].type && list[i].type !== 'choice') { const j = list.findIndex((t, k) => k > i && t.type !== list[i].type); if (j > 0) [list[i], list[j]] = [list[j], list[i]] }
  return list
}

/**
 * Колода игры: { stops: [{ name, icon, text, at, image, tasks }], total, boards? }.
 * quiz и lanes: одна остановка на всю игру; map и walk: остановки темы; pairs: поля с парами (boards).
 * o: { seed, speech (браузер умеет говорить на языке содержания) }.
 */
export function buildDeck(T, o = {}) {
  const rng = mulberry((T.seed || 1) * 7919 + (o.seed || 0) * 104729 + 13)
  const top = { math: T.math, words: T.words, questions: T.questions }
  const has = (c) => c.math.length || c.words.length || c.questions.length
  if (T.mode === 'pairs') { const boards = pairBoards(T, rng); return { stops: boards.map((b, i) => ({ name: fill(T.texts.boardN, { n: i + 1, m: boards.length }), icon: '', text: '', tasks: [] })), boards, total: boards.reduce((s, b) => s + b.length, 0) } }
  if (T.mode === 'quiz' || T.mode === 'lanes') {
    const n = T.count || autoCount(top, 40, false, T.mode === 'lanes')
    const tasks = tasksFrom(top, n, rng, T, { speech: o.speech, keepOrder: !T.shuffle && !T.words.length && !T.math.length })
    return { stops: [{ name: T.title, icon: '', text: '', tasks }], total: tasks.length }
  }
  // Остановки: своё содержание остановки или доля общего.
  const shared = T.stops.filter((s) => !has(s)).length
  const per = T.perStop || 3
  const pool = shared && has(top) ? tasksFrom(top, shared * per, rng, T, { speech: o.speech }) : []
  let k = 0
  const stops = T.stops.map((s) => {
    let tasks
    if (has(s)) tasks = tasksFrom(s, T.perStop || autoCount(s, 8, true), rng, T, { speech: o.speech, keepOrder: !s.words.length && !s.math.length })
    else { tasks = pool.slice(k, k + per); k += per }
    if (!tasks.length) tasks = [fromMath({ topic: 'add', grade: 2 }, rng, T, 'choice')]
    return { name: s.name, icon: s.icon, text: s.text, ...(s.at ? { at: s.at } : {}), ...(s.image ? { image: s.image } : {}), tasks }
  })
  return { stops, total: stops.reduce((n, s) => n + s.tasks.length, 0) }
}

// Поля режима «пары»: слова (слово и перевод), пары и короткие вопросы темы, примеры математики с разными ответами.
export function pairBoards(T, rng) {
  const L = mathLang(T), pool = [], seen = new Set()
  const add = (a, b) => { const ka = a.toLowerCase(), kb = b.toLowerCase(); if (a && b && ka !== kb && !seen.has(ka) && !seen.has(kb) && [...a].length <= 24 && [...b].length <= 24) { seen.add(ka); seen.add(kb); pool.push([a, b]) } }
  for (const w of T.words) add(w.w, w.t)
  for (const Q of T.questions) { if (Q.kind === 'match') for (const p of Q.pairs) add(p[0], p[1]); else if (Q.kind === 'choice' || Q.kind === 'build') add(Q.q, Q.a) }
  const need = T.rounds * T.pairs
  for (let i = 0, tries = 0; T.math.length && pool.length < need && tries < need * 30; tries++) { const t = mathTask(T.math[i++ % T.math.length], rng, L); if (t.short && typeof t.a === 'number') add(t.short, fmt(t.a, L)) }
  for (let tries = 0; pool.length < 3 && tries < 60; tries++) { const t = mathTask({ topic: 'add', grade: 2 }, rng, L); if (t.short) add(t.short, fmt(t.a, L)) }
  const list = shuffle(pool, rng), boards = []
  const size = Math.min(T.pairs, list.length), rounds = Math.max(1, Math.min(T.rounds, Math.floor(list.length / Math.max(3, size)) || 1))
  for (let r = 0; r < rounds; r++) boards.push(list.slice(r * size, r * size + size))
  return boards.filter((b) => b.length >= 2)
}

// ---------- проверка, ключ, подсказка ----------
export function check(task, resp) {
  if (!task) return false
  if (task.type === 'choice') return resp === task.answer
  if (task.type === 'input') { const v = parseNumber(resp); return isFinite(v) && Math.abs(v - task.value) < 1e-9 }
  if (task.type === 'order') return Array.isArray(resp) && resp.length === task.solution.length && resp.every((i, k) => task.tiles[i] === task.solution[k])
  return false
}
export const matchOk = (task, l, r) => !!task && task.type === 'match' && task.key[l] === r
// Ключ для бота-проверщика: что нажать, чтобы ответить верно.
export function keyOf(task) {
  if (!task) return null
  if (task.type === 'choice') return { pick: task.answer }
  if (task.type === 'input') return { digits: String(task.value) }
  if (task.type === 'order') { const used = new Set(); return { order: task.solution.map((s) => { const i = task.tiles.findIndex((t, k) => t === s && !used.has(k)); used.add(i); return i }) } }
  return { pairs: task.key.slice() }
}
// Любое задание как выбор из не более чем n вариантов: ворота режима «полосы» и подсказка у ввода числа.
export function toChoice(task, n, rng, T) {
  const cut = (opts, answer) => {
    if (opts.length <= n) return { options: opts, answer }
    const wrong = shuffle(opts.filter((v, i) => i !== answer), rng).slice(0, n - 1)
    return optionsOf(opts[answer], wrong, rng)
  }
  const base = { ...task, type: 'choice' }
  if (task.type === 'choice') return { ...base, ...cut(task.options, task.answer) }
  if (task.type === 'input') { const f = (v) => fmt(v, task.lang) + (task.unit ? ' ' + task.unit : ''); const wrong = (task.wrong.length ? task.wrong : nearNumbers(task.value, rng)).slice(0, n - 1); return { ...base, ...optionsOf(f(task.value), wrong.map(f), rng) } }
  if (task.type === 'order') {
    const right = task.solution.join(task.sep), wrong = []
    for (let k = 0; k < 12 && wrong.length < n - 1; k++) { const v = shuffle(task.solution, rng).join(task.sep); if (v !== right && !wrong.includes(v)) wrong.push(v) }
    return { ...base, ...optionsOf(right, wrong, rng) }
  }
  const right = task.right[task.key[0]], wrong = task.right.filter((v) => v !== right).slice(0, n - 1)
  return { ...base, q: task.left[0] + ' = ?', ...optionsOf(right, wrong, rng), label: right }
}
/**
 * Подсказка помощника к заданию. used: что уже подсказано { hidden: [индексы], placed: n, text: bool }.
 * → { text } (слова темы) | { hide: индекс неверного варианта } | { options: задание-выбор } | { place: индекс плитки } |
 *   { pair: [l, r] } | null (подсказывать больше нечего).
 */
export function hintOf(task, used, rng, T, state = {}) {
  if (!task) return null
  if (task.hint && !used.text) return { text: task.hint }
  if (task.type === 'choice') {
    const left = task.options.map((v, i) => i).filter((i) => i !== task.answer && !(used.hidden || []).includes(i))
    return left.length >= 2 ? { hide: left[Math.floor(rng() * left.length)] } : null
  }
  if (task.type === 'input') return { options: toChoice(task, 3, rng, T) }
  if (task.type === 'order') {
    // Начало собрано верно: следующая плитка; иначе начать заново с первой.
    const done = state.picked || [], good = done.every((ti, i) => task.tiles[ti] === task.solution[i]), base = good ? done : []
    if (base.length >= task.solution.length) return null
    const place = task.tiles.findIndex((t, k) => t === task.solution[base.length] && !base.includes(k))
    return good ? { place } : { reset: true, place }
  }
  const open = task.key.map((r, l) => [l, r]).filter(([l]) => !(state.matched || []).includes(l))
  return open.length > 1 ? { pair: open[0] } : null
}
// Подпись верного ответа для разбора ошибки.
export const answerLabel = (task) => (task && task.label !== undefined ? String(task.label) : '')
export { valueOf }
