// Lesson steps of the game-like app engine (genre-app) without a DOM: words, typed exercises with lenient
// coercions, generators that build exercises from words, the default lesson and the exercise registry.
// Every fix leaves a warning through ctx.warn. Nothing here throws on bad input.
import { fillSlots } from './genre-app-i18n.js'
import { picId } from './genre-app-art-items.js'

export const STEP_TYPES = ['learn', 'choose', 'pics', 'truth', 'many', 'odd', 'build', 'order', 'pairs', 'sort', 'letters', 'where', 'hear',
  'type', 'cards', 'dialog', 'timeline']
export const GENERATORS = ['learn', 'pick', 'reverse', 'build', 'pairs', 'truth', 'pics', 'odd', 'sort', 'letters', 'where', 'hear', 'type', 'cards']
export const TYPE_ALIAS = { choice: 'choose', quiz: 'choose', pick: 'choose', fill: 'choose', gap: 'choose', tf: 'truth', yesno: 'truth',
  truefalse: 'truth', word: 'build', anagram: 'build', match: 'pairs', sequence: 'order', select: 'many', multi: 'many',
  input: 'type', write: 'type', typed: 'type', spell: 'type', flashcards: 'cards', flashcard: 'cards', card: 'cards', chat: 'dialog',
  talk: 'dialog', conversation: 'dialog', dates: 'timeline', history: 'timeline', maths: 'math', arithmetic: 'math' }
// Steps answered by a tap, without the Check button (kids also answer choose and pics by a tap).
export const INSTANT = ['learn', 'truth', 'pairs', 'odd', 'sort', 'letters', 'where', 'hear', 'cards', 'dialog']
// Review steps: they teach, they are not answers (no series, no mistake, no answer sheet).
export const REVIEW = ['learn', 'cards']
export const LIMITS = { chapters: 8, lessons: 4, steps: 14, words: 80, cast: 4, options: 4, many: 6, pairs: 5 }

// ---------- small pure helpers ----------

export const arr = (v) => (Array.isArray(v) ? v : [])
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v == null ? '' : v).trim())

/** Clean string: trims, cuts to max with a warning. Non-strings give def (numbers become text). */
export function str(v, max, def, warn, where) {
  if (typeof v === 'number' && isFinite(v)) v = String(v)
  if (typeof v !== 'string') return def
  const s = v.replace(/\s+/g, ' ').trim()
  if (!s) return def
  if (s.length > max) { if (warn) warn(where + ' is longer than ' + max + ', cut'); return s.slice(0, max).trim() }
  return s
}
export function hashStr(s) {
  let h = 2166136261
  const t = String(s || '')
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export function mulberry(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffled(rng, list) {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const x = out[i]; out[i] = out[j]; out[j] = x }
  return out
}
export const upper = (s, lang) => { try { return String(s).toLocaleUpperCase(lang) } catch (_) { return String(s).toUpperCase() } }
const same = (a, b, lang) => upper(a, lang).trim() === upper(b, lang).trim()

/** 'bottle:Ана сүтімен' -> { text, pic }. An unknown latin id prefix warns and keeps only the label. */
export function option(v, ctx, where) {
  if (isObj(v)) {
    const text = str(v.text != null ? v.text : v.label, 80, '', ctx.warn, where)
    return text ? { text, pic: picOf(v.pic, ctx, where) } : null
  }
  let s = str(v, 80, '', ctx.warn, where)
  if (!s) return null
  // 'pic:crown:Crown' (the doc's picId:Label read too literally): the word pic is dropped
  if (/^pic:\s*[a-z][a-z0-9_-]{1,23}:/.test(s)) { ctx.warn(where + ': "pic:" prefix dropped, write picId:Label like crown:Crown'); s = s.replace(/^pic:\s*/, '') }
  const m = /^([a-z][a-z0-9_-]{1,23}):\s*(.+)$/.exec(s)
  if (!m) return { text: s, pic: '' }
  return { text: m[2].trim(), pic: picOf(m[1], ctx, where) }
}
export function picOf(v, ctx, where) {
  if (v == null || v === '') return ''
  const id = picId(v)
  if (!id) ctx.warn('unknown pic "' + String(v).slice(0, 24) + '" in ' + where)
  return id
}

// ---------- words ----------

/** Word: [text, hint, why, pic, group, pair] or { text, hint, why, pic, group, pair }. */
export function normWord(w, ctx, where) {
  const o = Array.isArray(w) ? { text: w[0], hint: w[1], why: w[2], pic: w[3], group: w[4], pair: w[5] } : isObj(w) ? w : { text: w }
  const text = str(o.text, 40, '', ctx.warn, where + '.text')
  if (!text) { ctx.warn(where + ': a word needs text'); return null }
  return {
    text, hint: str(o.hint, 160, '', ctx.warn, where + '.hint'), why: str(o.why, 200, '', ctx.warn, where + '.why'),
    pic: picOf(o.pic, ctx, where), group: str(o.group, 20, '', ctx.warn, where + '.group'), pair: str(o.pair, 40, '', ctx.warn, where + '.pair'),
  }
}
export function normWords(list, ctx, where) {
  const raw = arr(list)
  if (raw.length > LIMITS.words) ctx.warn(where + ': more than ' + LIMITS.words + ' words, cut')
  return raw.slice(0, LIMITS.words).map((w, i) => normWord(w, ctx, where + '[' + i + ']')).filter(Boolean)
}
/** Lesson words by text from chapter and theme dictionaries; inline words are accepted too. */
export function lessonWords(list, ctx, where) {
  return arr(list).map((w, i) => {
    if (typeof w !== 'string') return normWord(w, ctx, where + '[' + i + ']')
    const hit = ctx.chapterWords.concat(ctx.allWords).find((x) => same(x.text, w, ctx.lang))
    return hit || normWord(w, ctx, where + '[' + i + ']')
  }).filter(Boolean)
}

// ---------- typed steps (4.8) ----------

function prompt(ctx, key, vars, fallback) {
  const own = ctx.say && typeof ctx.say[key] === 'string' ? ctx.say[key] : null
  return fillSlots(own || ctx.t('ask_' + (fallback || key)), vars)
}
function wrongList(v, ctx, where) {
  if (v == null) return []
  if (!Array.isArray(v)) { ctx.warn(where + '.wrong should be a list, wrapped'); v = [v] }
  return v.map((x, i) => option(x, ctx, where + '.wrong[' + i + ']')).filter(Boolean)
}
function fillWrong(step, ctx, need) {
  const have = new Set([step.a.text].concat(step.wrong.map((w) => w.text)))
  const pool = shuffled(ctx.rng, ctx.words.concat(ctx.chapterWords)).filter((w) => !have.has(w.text))
  while (step.wrong.length < need && pool.length) { const w = pool.shift(); have.add(w.text); step.wrong.push({ text: w.text, pic: w.pic }) }
  return step
}

const TYPED = {
  learn(r, ctx, where) {
    const text = str(r.text || r.a, 40, '', ctx.warn, where + '.text')
    if (!text) { ctx.warn(where + ': learn without text, skipped'); return null }
    return { type: 'learn', text, hint: str(r.hint || r.q, 160, '', ctx.warn, where), why: str(r.why || r.fact, 200, '', ctx.warn, where), pic: picOf(r.pic, ctx, where) }
  },
  choose(r, ctx, where) {
    const a = option(r.a, ctx, where + '.a')
    if (!a) { ctx.warn(where + ': choose without an answer, skipped'); return null }
    if (r.no != null && r.wrong == null) r = Object.assign({}, r, { wrong: r.no })
    const step = { type: 'choose', q: str(r.q || r.ask || r.pick || (typeof r.pics === 'string' ? r.pics : ''), 200, '', ctx.warn, where + '.q'), a, wrong: wrongList(r.wrong, ctx, where), why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
    if (step.wrong.length > 3) { ctx.warn(where + ': more than 3 wrong answers, cut'); step.wrong = step.wrong.slice(0, 3) }
    if (step.wrong.length < 1) { fillWrong(step, ctx, 2); if (step.wrong.length) ctx.warn(where + ': no wrong answers, added from words') }
    if (step.wrong.length < 1) { ctx.warn(where + ': choose without wrong answers, skipped'); return null }
    step.gap = step.q.includes('___')
    return step
  },
  pics(r, ctx, where) {
    const s = TYPED.choose(r, ctx, where)
    if (!s) return null
    const all = [s.a].concat(s.wrong)
    if (all.every((o) => o.pic) && all.length >= 3) return Object.assign(s, { type: 'pics' })
    ctx.warn(where + ': pics without pictures, made a choose')
    return s
  },
  truth(r, ctx, where) {
    const a = truthOf(r.a)
    if (a === null) { ctx.warn(where + ': truth answer "' + String(r.a).slice(0, 12) + '" is not true or false, skipped'); return null }
    if (typeof r.a !== 'boolean') ctx.warn(where + ': truth answer "' + String(r.a).slice(0, 12) + '" read as ' + a)
    const q = str(r.q || r.ask || r.tf, 200, '', ctx.warn, where + '.q')
    if (!q) { ctx.warn(where + ': truth without a statement, skipped'); return null }
    return { type: 'truth', q, a, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
  },
  many(r, ctx, where) {
    const right = (Array.isArray(r.a) ? r.a : [r.a]).map((x, i) => option(x, ctx, where + '.a[' + i + ']')).filter(Boolean)
    const wrong = wrongList(r.wrong != null ? r.wrong : r.no, ctx, where)
    if (right.length < 2) { ctx.warn(where + ': many with one right answer, made a choose'); return right.length ? TYPED.choose(Object.assign({}, r, { a: right[0] }), ctx, where) : null }
    const total = right.length + wrong.length
    if (total > LIMITS.many) ctx.warn(where + ': more than ' + LIMITS.many + ' options, cut')
    return { type: 'many', q: str(r.q || r.ask || r.many, 200, '', ctx.warn, where + '.q'), a: right.slice(0, 3), wrong: wrong.slice(0, LIMITS.many - Math.min(3, right.length)), why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
  },
  odd(r, ctx, where) {
    const odd = option(r.odd || r.a, ctx, where + '.odd')
    const rest = arr(r.rest || r.wrong).map((x, i) => option(x, ctx, where + '.rest[' + i + ']')).filter(Boolean).slice(0, 3)
    if (!odd || rest.length < 2) { ctx.warn(where + ': odd needs odd and rest of 3, skipped'); return null }
    return { type: 'odd', q: str(r.q || r.ask, 200, '', ctx.warn, where + '.q') || ctx.t('ask_odd'), odd, rest, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
  },
  build(r, ctx, where) {
    const word = str(r.a || r.text || r.word, 40, '', ctx.warn, where + '.a')
    if (!word) { ctx.warn(where + ': build without a word, skipped'); return null }
    const a = upper(word, ctx.lang)
    const q = str(r.q || r.ask || r.hint, 200, '', ctx.warn, where + '.q')
    if (a.replace(/\s/g, '').length > 14) { ctx.warn(where + ': word longer than 14 letters, made a choose'); return TYPED.choose({ q, a: word, why: r.why }, ctx, where) }
    return { type: 'build', a, q, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why'), pic: picOf(r.pic, ctx, where) }
  },
  order(r, ctx, where) {
    const items = arr(r.items).map((x) => str(x, 60, '', ctx.warn, where + '.items')).filter(Boolean)
    if (items.length < 3) { ctx.warn(where + ': order needs 3 or more items, skipped'); return null }
    if (items.length > 6) ctx.warn(where + ': more than 6 items, cut')
    const look = ['list', 'layers', 'steps'].includes(r.look) ? r.look : 'list'
    if (r.look != null && r.look !== look) ctx.warn(where + ': order look "' + r.look + '" is unknown, used list')
    return { type: 'order', q: str(r.q || r.ask || r.order, 200, '', ctx.warn, where + '.q') || ctx.t('putOrder'), items: items.slice(0, 6), look, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
  },
  pairs(r, ctx, where) {
    let pairs = arr(Array.isArray(r.pairs) ? r.pairs : r.items).filter((p) => Array.isArray(p) && p.length >= 2).map((p) => [str(p[0], 40, '', ctx.warn, where), str(p[1], 40, '', ctx.warn, where)]).filter((p) => p[0] && p[1])
    if (pairs.length < 2) { ctx.warn(where + ': pairs needs 2 or more pairs, skipped'); return null }
    if (pairs.length > LIMITS.pairs) { ctx.warn(where + ': more than 5 pairs, kept the first 5'); pairs = pairs.slice(0, LIMITS.pairs) }
    return { type: 'pairs', q: str(r.q || r.ask || (typeof r.pairs === 'string' ? r.pairs : ''), 200, '', ctx.warn, where + '.q') || ctx.t('ask_pairs'), pairs, why: str(r.why || r.fact, 200, '', ctx.warn, where + '.why') }
  },
  sort(r, ctx, where) {
    if (!isObj(r.groups)) return GEN.sort(ctx, where)
    const keys = Object.keys(r.groups).slice(0, 3)
    const groups = keys.map((k) => ({ key: k, label: str(k, 20, k), who: castFor(k, ctx) }))
    const items = []
    keys.forEach((k, gi) => arr(r.groups[k]).forEach((x) => { const o = option(x, ctx, where + '.groups'); if (o) items.push(Object.assign(o, { group: groups[gi].key })) }))
    if (groups.length < 2 || items.length < 2) { ctx.warn(where + ': sort needs 2 groups with items, skipped'); return null }
    return { type: 'sort', q: str(r.q || r.ask, 200, '', ctx.warn, where + '.q') || prompt(ctx, 'sort'), groups, items: shuffled(ctx.rng, items).slice(0, 8), why: str(r.why, 200, '', ctx.warn, where) }
  },
}
;['letters', 'where', 'hear'].forEach((k) => { TYPED[k] = (r, ctx, where) => GEN[k](ctx, where) })
/** Extra step kinds from other files (genre-app-steps2.js): typed(raw, ctx, where) and an optional generator(ctx, where). */
export function addStep(name, typed, gen) {
  if (typeof typed === 'function') TYPED[name] = typed
  if (typeof gen === 'function') GEN[name] = gen
}

const TRUE = ['true', 'yes', 'да', 'верно', 'правда', 'иә', 'ия', 'дұрыс', 'sim', 'verdade', 'verdadeiro', '1']
const FALSE = ['false', 'no', 'нет', 'неверно', 'ложь', 'жоқ', 'қате', 'não', 'nao', 'falso', '0']
export function truthOf(v) {
  if (typeof v === 'boolean') return v
  const s = String(v == null ? '' : v).trim().toLowerCase()
  if (TRUE.includes(s)) return true
  if (FALSE.includes(s)) return false
  return null
}

// ---------- generators from words ----------

function castFor(group, ctx) {
  const g = String(group || '').toLowerCase()
  const c = ctx.cast.find((x) => x.key.toLowerCase() === g || (x.group && x.group.toLowerCase() === g) || (x.letter && x.letter.toLowerCase() === g))
  return c ? c.key : null
}
const soundWords = (ctx) => ctx.words.filter((w) => w.group && castFor(w.group, ctx) && ctx.cast.find((c) => c.key === castFor(w.group, ctx)).letter)
function nextWord(ctx, list, used) {
  const free = list.filter((w) => !used.has(w.text))
  const w = free.length ? free[Math.floor(ctx.rng() * free.length)] : list[Math.floor(ctx.rng() * list.length)]
  if (w) used.add(w.text)
  return w
}
function others(ctx, w, n, field) {
  const f = field || 'text', seen = new Set([w[f]]), out = []
  for (const x of shuffled(ctx.rng, ctx.words.concat(ctx.chapterWords, ctx.allWords))) {
    if (out.length >= n) break
    if (!x[f] || seen.has(x[f]) || x.text === w.text) continue
    seen.add(x[f]); out.push(x)
  }
  return out
}
const cleanEnd = (word) => word.replace(/[ьъ.!?]+$/i, '')
function letterPos(word, letter) {
  const w = cleanEnd(word.toLowerCase()), i = w.indexOf(letter.toLowerCase())
  if (i < 0) return null
  return i === 0 ? 'start' : i === w.length - 1 ? 'end' : 'mid'
}

const GEN = {
  learn(ctx) { const w = nextWord(ctx, ctx.words, ctx.learned); return w ? { type: 'learn', text: w.text, hint: w.hint, why: w.why, pic: w.pic } : null },
  pick(ctx, where) {
    const snd = soundWords(ctx)
    if (snd.length >= 3) {
      const w = nextWord(ctx, snd, ctx.used), who = ctx.cast.find((c) => c.key === castFor(w.group, ctx))
      const wrong = shuffled(ctx.rng, snd.filter((x) => castFor(x.group, ctx) !== who.key)).slice(0, 3).map((x) => ({ text: x.text, pic: x.pic }))
      if (wrong.length) return { type: wrong.every((x) => x.pic) && w.pic ? 'pics' : 'choose', q: prompt(ctx, 'pick', { name: who.name, label: who.label || who.letter }, 'pickSound'), a: { text: w.text, pic: w.pic }, wrong, why: fillSlots(ctx.t('soundIn'), { word: w.text, label: who.label || who.letter, pos: ctx.t('pos' + cap(letterPos(w.text, who.letter) || 'start')) }), who: who.key }
    }
    const hinted = ctx.words.filter((w) => w.hint)
    if (hinted.length) {
      const w = nextWord(ctx, hinted, ctx.used)
      return { type: 'choose', q: prompt(ctx, 'pick', { hint: w.hint, word: w.text }, 'pickHint'), a: { text: w.text, pic: w.pic }, wrong: others(ctx, w, 3).map((x) => ({ text: x.text, pic: x.pic })), why: w.why }
    }
    return GEN.pics(ctx, where)
  },
  reverse(ctx, where) {
    const hinted = ctx.words.filter((w) => w.hint)
    if (!hinted.length) return GEN.pick(ctx, where)
    const w = nextWord(ctx, hinted, ctx.used)
    const wrong = others(ctx, w, 2, 'hint').map((x) => ({ text: x.hint, pic: '' }))
    return wrong.length ? { type: 'choose', q: prompt(ctx, 'reverse', { word: w.text }), a: { text: w.hint, pic: '' }, wrong, why: w.why } : null
  },
  build(ctx) {
    const ok = ctx.words.filter((w) => { const n = w.text.replace(/\s/g, '').length; return n >= 3 && n <= 12 })
    if (!ok.length) return null
    const w = nextWord(ctx, ok, ctx.used)
    return { type: 'build', a: upper(w.text, ctx.lang), q: w.hint ? prompt(ctx, 'build', { hint: w.hint, word: w.text }) : '', why: w.why, pic: w.pic }
  },
  pairs(ctx) {
    let src = ctx.words.filter((w) => w.pair).map((w) => [w.text, w.pair])
    if (src.length < 3) src = ctx.words.filter((w) => w.hint && w.hint.length <= 40).map((w) => [w.text, w.hint])
    // few words in this lesson: pairs from all the words of the chapter and the theme (pair first, then short hints)
    const pool = ctx.chapterWords.concat(ctx.allWords)
    if (src.length < 3) src = pool.filter((w) => w.pair).map((w) => [w.text, w.pair])
    if (src.length < 3) src = pool.filter((w) => w.hint && w.hint.length <= 40).map((w) => [w.text, w.hint])
    const pairs = shuffled(ctx.rng, src).filter((p, i, all) => all.findIndex((x) => x[0] === p[0]) === i).slice(0, 4)
    return pairs.length >= 3 ? { type: 'pairs', q: prompt(ctx, 'pairs'), pairs, why: '' } : null
  },
  truth(ctx) {
    const hinted = ctx.words.filter((w) => w.hint)
    if (!hinted.length) return null
    const w = nextWord(ctx, hinted, ctx.used), lie = ctx.rng() < 0.5 ? others(ctx, w, 1, 'hint')[0] : null
    return { type: 'truth', q: prompt(ctx, 'truth', { word: w.text, hint: lie ? lie.hint : w.hint }), a: !lie, why: w.why || fillSlots('{word}: {hint}', w) }
  },
  pics(ctx) {
    const withPic = ctx.words.filter((w) => w.pic)
    if (withPic.length < 3) return null
    const w = nextWord(ctx, withPic, ctx.used)
    const wrong = shuffled(ctx.rng, withPic.filter((x) => x.text !== w.text)).slice(0, 3).map((x) => ({ text: x.text, pic: x.pic }))
    return { type: 'pics', q: prompt(ctx, 'pics', { word: w.text }, 'pickPic'), a: { text: w.text, pic: w.pic }, wrong, why: w.why }
  },
  odd(ctx) {
    const byGroup = {}
    ctx.words.concat(ctx.chapterWords).forEach((w) => { if (w.group) (byGroup[w.group] = byGroup[w.group] || []).push(w) })
    const keys = Object.keys(byGroup).filter((k) => byGroup[k].length >= 3)
    if (!keys.length || Object.keys(byGroup).length < 2) return null
    const g = keys[Math.floor(ctx.rng() * keys.length)], other = shuffled(ctx.rng, Object.keys(byGroup).filter((k) => k !== g))[0]
    const rest = shuffled(ctx.rng, byGroup[g]).slice(0, 3), odd = shuffled(ctx.rng, byGroup[other])[0]
    const who = ctx.cast.find((c) => c.key === castFor(g, ctx))
    const label = who ? (who.label || who.letter) : g
    return { type: 'odd', q: prompt(ctx, 'odd', {}, who ? 'oddSound' : 'odd'), odd: { text: odd.text, pic: odd.pic }, rest: rest.map((x) => ({ text: x.text, pic: x.pic })), why: fillSlots(ctx.t('ask_oddWhy'), { rest: rest.map((x) => x.text).join(', '), group: label }) }
  },
  sort(ctx, where) {
    const snd = ctx.words.filter((w) => w.group && castFor(w.group, ctx))
    const keys = [...new Set(snd.map((w) => castFor(w.group, ctx)))]
    if (keys.length < 2) { ctx.warn(where + ': sort needs words of 2 groups that match cast members, skipped'); return null }
    const groups = keys.slice(0, 3).map((k) => { const c = ctx.cast.find((x) => x.key === k); return { key: k, label: c.label || c.letter || c.name, who: k } })
    const items = shuffled(ctx.rng, snd).filter((w) => groups.some((g) => g.key === castFor(w.group, ctx))).slice(0, 6).map((w) => ({ text: w.text, pic: w.pic, group: castFor(w.group, ctx) }))
    return { type: 'sort', q: prompt(ctx, 'sort'), groups, items, why: '' }
  },
  letters(ctx, where) { return soundStep(ctx, where, 'letters') },
  where(ctx, where) { return soundStep(ctx, where, 'where') },
  hear(ctx, where) { return soundStep(ctx, where, 'hear') },
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function soundStep(ctx, where, type) {
  const snd = soundWords(ctx)
  if (!snd.length) { ctx.warn(where + ': ' + type + ' needs a cast member with letter and words of its group, skipped'); return null }
  const list = type === 'where' ? snd.filter((w) => { const c = ctx.cast.find((x) => x.key === castFor(w.group, ctx)); return letterPos(w.text, c.letter) !== 'start' }) : snd
  const w = nextWord(ctx, list.length ? list : snd, ctx.used)
  const own = ctx.cast.find((x) => x.key === castFor(w.group, ctx))
  const who = type === 'hear' && ctx.rng() < 0.4 ? (ctx.cast.find((x) => x.letter && x.key !== own.key) || own) : own
  const label = who.label || who.letter
  const pos = letterPos(w.text, who.letter)
  const why = pos ? fillSlots(ctx.t('soundIn'), { word: w.text, label, pos: ctx.t('pos' + cap(pos)) }) : ''
  const base = { type, word: w.text, letter: who.letter, who: who.key, pic: w.pic, q: prompt(ctx, type, { word: w.text, label, name: who.name }), why }
  if (type === 'hear') return Object.assign(base, { a: pos !== null })
  if (type === 'where') return pos ? Object.assign(base, { pos }) : null
  return pos ? base : null
}

// ---------- lessons ----------

// What a generator needs from the words (said when it finds nothing).
const NEEDS = { learn: 'words', pick: 'words with a hint, or 3 words with pic', reverse: 'words with a hint', build: 'words of 3-12 letters',
  pairs: '3 words with pair or a short hint', truth: 'words with a hint', pics: '3 words with pic', odd: 'words of 2 groups, one with 3 words',
  type: 'words with a hint', cards: '2 words with a hint' }
/** Run a generator; a generator that finds nothing says what it needs (unless it already warned). */
function generated(g, ctx, where) {
  let said = false
  const c = Object.assign({}, ctx, { warn: (m) => { said = true; ctx.warn(m) } })
  const s = GEN[g](c, where)
  if (s || said) return s
  const none = !ctx.words.length && !(ctx.chapterWords || []).length && !(ctx.allWords || []).length
  ctx.warn(where + ': generator ' + g + (none ? ' has no words: give theme.words, chapter.words or lesson.words' : ' needs ' + (NEEDS[g] || 'more words')) + ', skipped')
  return null
}

/** One raw step (generator name, typed object or q shortcut) to a clean step or null. */
export function normStep(raw, ctx, where) {
  if (typeof raw === 'string') {
    const g = raw.trim().toLowerCase()
    if (GEN[g]) return generated(g, ctx, where)
    ctx.warn(where + ': unknown step "' + raw.slice(0, 20) + '", skipped')
    return null
  }
  if (Array.isArray(raw)) return quick(raw, ctx, where)
  if (!isObj(raw)) { ctx.warn(where + ': a step must be a name or an object, skipped'); return null }
  if (Array.isArray(raw.q) && raw.type == null) return quick(raw.q, ctx, where)
  let type = String(raw.type || guessType(raw)).toLowerCase()
  if (TYPE_ALIAS[type]) type = TYPE_ALIAS[type]
  if (!TYPED[type]) { ctx.warn(where + ': unknown step type "' + String(raw.type).slice(0, 20) + '", skipped'); return null }
  return TYPED[type](raw, ctx, where)
}
function guessType(r) {
  if (r.tf != null) return 'truth'
  if (r.pairs) return 'pairs'
  if (r.order || (Array.isArray(r.items) && r.items.every((x) => typeof x === 'string'))) return 'order'
  if (Array.isArray(r.items)) return 'pairs'
  if (r.many) return 'many'
  if (r.pics) return 'pics'
  return 'choose'
}
/** q shortcut: [question, right, [wrong...], why]. A plain string in place of the list is wrapped with a warning. */
export function quick(q, ctx, where) {
  if (typeof q[0] !== 'string' || q.length < 2) { ctx.warn(where + ': q must be [question, right, [wrong], why], skipped'); return null }
  if (q.length > 2 && !Array.isArray(q[2]) && q[2] != null) ctx.warn(where + ': q wrong answers must be a list, wrapped')
  const wrong = Array.isArray(q[2]) ? q[2] : q[2] != null ? [q[2]] : []
  return TYPED.choose({ q: q[0], a: q[1], wrong, why: q[3] }, ctx, where)
}

const ORDER = ['learn', 'pick', 'build', 'reverse', 'pairs', 'truth']
/** Default lesson: learn each new word before its first question, then recall, one hard step at the end. */
export function defaultSteps(ctx, where) {
  const out = [], max = ctx.kids ? 7 : 10
  const fresh = ctx.words.slice(0, ctx.kids ? 3 : 4)
  fresh.forEach((w) => {
    out.push({ type: 'learn', text: w.text, hint: w.hint, why: w.why, pic: w.pic })
    ctx.learned.add(w.text)
    const s = w.hint ? { type: 'choose', q: prompt(ctx, 'pick', { hint: w.hint, word: w.text }, 'pickHint'), a: { text: w.text, pic: w.pic }, wrong: others(ctx, w, 3).map((x) => ({ text: x.text, pic: x.pic })), why: w.why } : GEN.pics(ctx, where)
    if (s && (s.wrong || s.rest || []).length) out.push(s)
  })
  ORDER.slice(2).forEach((g) => { if (out.length < max) { const s = GEN[g](ctx, where); if (s) out.push(s) } })
  return out.slice(0, max)
}

/** Lesson: { title, words, steps, q, add } or a list of steps. Returns { title, steps, words } (steps may be empty). */
export function normLesson(raw, ctx, where) {
  const o = Array.isArray(raw) ? { steps: raw } : isObj(raw) ? raw : {}
  if (!Array.isArray(raw) && !isObj(raw)) ctx.warn(where + ': a lesson must be an object or a list of steps')
  const own = o.words ? lessonWords(o.words, ctx, where + '.words') : []
  const c = Object.assign({}, ctx, { words: own.length ? own : ctx.words, learned: new Set(), used: new Set() })
  let list = arr(o.steps)
  if (Array.isArray(o.q)) list = list.concat(Array.isArray(o.q[0]) ? o.q.map((x) => ({ q: x })) : [{ q: o.q }])
  // a step may expand to several (math with n): lists are flattened
  let steps = list.flatMap((s, i) => normStep(s, c, where + '.steps[' + i + ']')).filter(Boolean)
  if (!list.length && c.words.length) steps = defaultSteps(c, where)
  // add: extra steps after the default (or own) steps of the lesson
  steps = steps.concat(arr(o.add).flatMap((s, i) => normStep(s, c, where + '.add[' + i + ']')).filter(Boolean))
  if (steps.length > LIMITS.steps) { ctx.warn(where + ': more than ' + LIMITS.steps + ' steps, cut'); steps = steps.slice(0, LIMITS.steps) }
  return { title: str(o.title, 40, '', ctx.warn, where + '.title'), steps, words: c.words.map((w) => w.text) }
}

// ---------- exercise registry (DOM parts register here) ----------

const REGISTRY = {}
/** register('choose', { make(ctx, step) -> { auto(skill), destroy() } }) */
export function register(name, def) {
  if (!name || !def || typeof def.make !== 'function') return false
  REGISTRY[name] = def
  return true
}
export const exercise = (name) => REGISTRY[name] || null
