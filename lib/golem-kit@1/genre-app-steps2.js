// More lesson steps of the game-like app engine (genre-app) without a DOM: type (a typed answer on the app's own
// keyboard of the language), cards (flip cards: know or repeat), dialog (pick your reply in a short chat),
// timeline (put events on dated slots) and math (tasks of genre-learn-math.js as type or choose steps).
// Each normaliser returns a clean step or null and warns through ctx.warn. Nothing here throws.
import { addStep, normStep, arr, isObj, str, option, picOf, upper, shuffled, mulberry, hashStr } from './genre-app-steps.js'
import { mathTask, answerText, MATH_TOPICS, MATH_ALIAS } from './genre-learn-math.js'

// ---------- keyboards ----------

/** Letter rows of the app keyboard. The first row holds the letters a phone keyboard of the region lacks. */
export const KEYBOARDS = {
  kk: ['әғқңөұүһі', 'йцукенгшщзх', 'фывапролджэ', 'ячсмитьбюё'],
  ru: ['йцукенгшщзх', 'фывапролджэ', 'ячсмитьбюъё'],
  en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  pt: ['ãõçéáíóúâêô', 'qwertyuiop', 'asdfghjklà', 'zxcvbnm'],
  num: ['123', '456', '789', '-0,'],
}
const KK_ONLY = /[әғқңөұүһі]/i
/** Keyboard for the answers: digits, Latin with Portuguese marks, Latin, Kazakh letters or Russian.
 *  hint 'kk' or 'pt': the course is about that language (a Russian app teaching Kazakh words). */
export function keyboardFor(answers, lang, hint) {
  const s = answers.join(' ')
  if (/^[\d\s.,/+-]+$/.test(s)) return 'num'
  if (/[a-z]/i.test(s)) return lang === 'pt' || hint === 'pt' || /[ãõçáéíóúâêôà]/i.test(s) ? 'pt' : 'en'
  return lang === 'kk' || hint === 'kk' || KK_ONLY.test(s) ? 'kk' : 'ru'
}
/** Language hint of a step: kb 'kk' or 'pt' given by the theme, or Kazakh letters anywhere in the chapters. */
const hintOf = (r, ctx) => (r && (r.kb === 'kk' || r.kb === 'pt') ? r.kb : ctx.kkText ? 'kk' : '')

// ---------- answer matching ----------

/** Text for comparing: lower case of the language, no spaces, no dots, Russian ё read as е. */
export function squash(s, lang) {
  let t = String(s == null ? '' : s)
  try { t = t.toLocaleLowerCase(lang) } catch (_) { t = t.toLowerCase() }
  return t.replace(/[\s.]+/g, '').replace(/ё/g, 'е')
}
/** Edit distance up to 2 (enough to tell one typo from more). */
export function distance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = up
    }
  }
  return Math.min(2, prev[b.length])
}
/** 'right' | 'typo' (one wrong letter in a word of 5+ letters) | 'wrong'. */
export function matchTyped(input, answers, lang) {
  const got = squash(input, lang)
  if (!got) return 'wrong'
  let typo = false
  for (const a of answers) {
    const want = squash(a, lang)
    if (got === want) return 'right'
    if (want.length >= 5 && !/^\d+$/.test(want) && distance(got, want) === 1) typo = true
  }
  return typo ? 'typo' : 'wrong'
}

// ---------- type ----------

function typeStep(r, ctx, where) {
  const list = (Array.isArray(r.a) ? r.a : [r.a != null ? r.a : r.text]).map((x) => str(x, 40, '', ctx.warn, where + '.a')).filter(Boolean)
  if (!list.length) { ctx.warn(where + ': type without an answer, skipped'); return null }
  const q = str(r.q || r.ask || r.hint, 200, '', ctx.warn, where + '.q')
  const kb = keyboardFor(list, ctx.lang, hintOf(r, ctx))
  if (r.kb != null && r.kb !== kb && KEYBOARDS[r.kb]) ctx.warn(where + ': keyboard "' + r.kb + '" does not fit the answer, used ' + kb)
  return { type: 'type', q, a: list.slice(0, 4), kb, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why'), pic: picOf(r.pic, ctx, where) }
}
function typeGen(ctx, where) {
  const hinted = ctx.words.filter((w) => w.hint && w.text.length <= 24)
  if (!hinted.length) { ctx.warn(where + ': type needs words with a hint, skipped'); return null }
  const free = hinted.filter((w) => !ctx.used.has(w.text))
  const w = (free.length ? free : hinted)[Math.floor(ctx.rng() * (free.length || hinted.length))]
  ctx.used.add(w.text)
  return { type: 'type', q: w.hint, a: [w.text], kb: keyboardFor([w.text], ctx.lang, hintOf(null, ctx)), why: w.why, pic: w.pic }
}

// ---------- cards ----------

function cardsStep(r, ctx, where) {
  const raw = arr(r.cards || r.items)
  const cards = raw.map((c, i) => {
    const o = Array.isArray(c) ? { front: c[0], back: c[1], pic: c[2] } : isObj(c) ? { front: c.front || c.text, back: c.back || c.hint, pic: c.pic } : null
    if (!o) return null
    const front = str(o.front, 40, '', ctx.warn, where + '.cards[' + i + ']'), back = str(o.back, 120, '', ctx.warn, where + '.cards[' + i + ']')
    return front && back ? { front, back, pic: picOf(o.pic, ctx, where) } : null
  }).filter(Boolean)
  if (cards.length < 2) { ctx.warn(where + ': cards needs 2 or more [front, back], skipped'); return null }
  if (cards.length > 8) ctx.warn(where + ': more than 8 cards, cut')
  return { type: 'cards', q: str(r.q || r.ask, 200, '', ctx.warn, where + '.q'), cards: cards.slice(0, 8) }
}
function cardsGen(ctx, where) {
  const list = ctx.words.filter((w) => w.hint || w.pair).slice(0, 6)
  if (list.length < 2) { ctx.warn(where + ': cards needs 2 or more words with a hint, skipped'); return null }
  return { type: 'cards', q: '', cards: list.map((w) => ({ front: w.text, back: w.pair || w.hint, pic: w.pic })) }
}

// ---------- dialog ----------

function turnOf(t, ctx, where) {
  const o = Array.isArray(t) ? { say: t[0], a: t[1], wrong: t[2], why: t[3] } : isObj(t) ? t : null
  if (!o) return null
  const a = str(o.a, 120, '', ctx.warn, where + '.a')
  const wrong = (Array.isArray(o.wrong) ? o.wrong : o.wrong != null ? [o.wrong] : []).map((x) => str(x, 120, '', ctx.warn, where + '.wrong')).filter(Boolean).slice(0, 2)
  if (!a || !wrong.length) { ctx.warn(where + ': a dialog turn needs [line, right reply, [wrong replies]], skipped'); return null }
  return { say: str(o.say, 200, '', ctx.warn, where + '.say'), a, wrong, why: str(o.why, 200, '', ctx.warn, where + '.why') }
}
function dialogStep(r, ctx, where) {
  let who = r.with == null ? 'guide' : String(r.with)
  if (who !== 'guide' && who !== 'hero' && !ctx.cast.some((c) => c.key === who)) { ctx.warn(where + ': dialog with "' + who.slice(0, 20) + '" is unknown, used guide'); who = 'guide' }
  const turns = arr(r.lines || r.turns).map((t, i) => turnOf(t, ctx, where + '.lines[' + i + ']')).filter(Boolean)
  if (!turns.length) { ctx.warn(where + ': dialog without turns, skipped'); return null }
  if (turns.length > 5) ctx.warn(where + ': more than 5 dialog turns, cut')
  return { type: 'dialog', q: str(r.q || r.ask, 200, '', ctx.warn, where + '.q'), who, turns: turns.slice(0, 5), end: str(r.end, 200, '', ctx.warn, where + '.end') }
}

// ---------- timeline ----------

function timelineStep(r, ctx, where) {
  const items = arr(r.items || r.events).map((x, i) => {
    const o = Array.isArray(x) ? { date: x[0], text: x[1] } : isObj(x) ? x : null
    if (!o) return null
    const date = str(o.date != null ? o.date : o.year, 24, '', ctx.warn, where + '.items[' + i + '].date'), text = str(o.text, 60, '', ctx.warn, where + '.items[' + i + ']')
    return date && text ? { date, text } : null
  }).filter(Boolean)
  if (items.length < 3) {
    if (arr(r.items).every((x) => typeof x === 'string') && arr(r.items).length >= 3) { ctx.warn(where + ': timeline items have no dates, made an order'); return normStep(Object.assign({}, r, { type: 'order' }), ctx, where) }
    ctx.warn(where + ': timeline needs 3 or more [date, event], skipped'); return null
  }
  if (items.length > 6) ctx.warn(where + ': more than 6 timeline items, cut')
  return { type: 'timeline', q: str(r.q || r.ask, 200, '', ctx.warn, where + '.q'), items: items.slice(0, 6), why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
}

// ---------- math (tasks from genre-learn-math.js) ----------

const EMOJI_RUN = /((?:\p{Extended_Pictographic}️?)+)/u
const EMOJI_PIC = { '🍎': 'apple', '⭐': 'star', '🚗': 'car', '🎈': 'balloon', '⚽': 'ball', '🍓': 'apple', '🍪': 'choco', '🐞': 'bee', '🐟': 'star', '🌸': 'sparkles' }
/** Pictures of a counting task: the emoji row becomes our own pictures (no emoji glyphs in the app). */
function countPics(q) {
  const m = EMOJI_RUN.exec(q)
  if (!m) return { q, count: null }
  const glyphs = [...m[1].replace(/️/g, '')]
  return { q: q.replace(m[1], '').replace(/\s{2,}/g, ' ').replace(/\s*:\s*$/, '').trim(), count: { pic: EMOJI_PIC[glyphs[0]] || 'star', n: glyphs.length } }
}
function topicOf(v, ctx, where) {
  const s = String(v == null ? '' : v).trim().toLowerCase()
  if (MATH_TOPICS.includes(s)) return s
  if (MATH_ALIAS[s]) return MATH_ALIAS[s][0]
  ctx.warn(where + ': math topic "' + s.slice(0, 16) + '" is unknown, used add')
  return 'add'
}
function oneMath(spec, rng, ctx) {
  // the task texts exist in ru, en and pt; a Kazakh theme gets only tasks with a short expression ('7 × 8')
  const lang = ctx.lang === 'kk' ? 'ru' : ctx.lang
  for (let k = 0; k < 12; k++) {
    const t = mathTask(spec, rng, lang)
    // Kazakh: only a pure expression ('7 × 8', '8 · x = 128'), never Russian words
    if (ctx.lang === 'kk' && (!t.short || /[a-wyzа-яё]/i.test(t.short))) continue
    const base = ctx.lang === 'kk' ? { q: t.short + (t.short.includes('=') ? ', x = ?' : ' = ?'), count: null } : countPics(t.q)
    const a = answerText(t, lang)
    const wrong = t.wrong.map((w) => answerText(Object.assign({}, t, { a: w }), lang))
    const why = ctx.lang === 'kk' ? (t.short.includes('=') ? 'x = ' + a : t.short + ' = ' + a) : t.why
    if (t.keys === 'none' || ctx.kids || !t.keys) return { type: 'choose', q: base.q, a: { text: a, pic: '' }, wrong: wrong.map((w) => ({ text: w, pic: '' })), why, gap: false, count: base.count }
    return { type: 'type', q: base.q, a: [a].concat(String(a).includes(',') ? [String(a).replace(',', '.')] : []), kb: 'num', why, pic: '', count: base.count }
  }
  return null
}
function mathStep(r, ctx, where) {
  const spec = { topic: topicOf(r.topic || ctx.mathTopic, ctx, where), grade: Number(r.grade) || undefined, table: r.table }
  const n = Math.max(1, Math.min(8, Math.round(Number(r.n) || 1)))
  const rng = mulberry(hashStr(where) ^ (ctx.seed || 0))
  const out = []
  for (let i = 0; i < n; i++) { const s = oneMath(spec, rng, ctx); if (s) out.push(s) }
  if (!out.length) ctx.warn(where + ': math topic ' + spec.topic + ' has no tasks for ' + ctx.lang + ', skipped')
  return out.length ? out : null
}

addStep('type', typeStep, typeGen)
addStep('cards', cardsStep, cardsGen)
addStep('dialog', dialogStep)
addStep('timeline', timelineStep)
addStep('math', mathStep, (ctx, where) => mathStep({}, ctx, where))

/** Right answer of the new kinds for the bot and tests, or null for a broken step. */
export function answerOf2(step) {
  switch (step.type) {
    case 'type': return step.a && step.a.length ? step.a[0] : null
    case 'cards': return step.cards && step.cards.length >= 2 ? true : null
    case 'dialog': return step.turns && step.turns.length ? step.turns.map((t) => t.a) : null
    case 'timeline': return step.items && step.items.length >= 3 ? step.items.map((x) => x.text) : null
    default: return undefined
  }
}
export { shuffled, upper, option }
