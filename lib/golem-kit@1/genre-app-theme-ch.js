// Chapters of a genre-app theme without a DOM: place, colour, age, scenes, lessons, choice and reward of each
// chapter with fallbacks and warnings (section 4.4). Used by genre-app-theme.js.
import { arr, isObj, isHex, str, lessonWords, normLesson, quick, picOf, LIMITS } from './genre-app-steps.js'
import { PLACES, CH_COLORS, CH_ORDER, PLACE_ALIAS, COLOR_ALIAS, PLACES_BY, OUTFITS, ROLES, normLines, enumOf, ageOf, pickOf } from './genre-app-theme.js'
import { examOf, eventsOf } from './genre-app-theme2.js'

/** Defaults by audience: look, font, music and the kind of guide. */
export function defaultsOf(audience, rng) {
  if (audience === 'adults') return { look: 'calm', font: 'clean', music: 'none', person: true }
  if (audience === 'teens') return { look: 'bright', font: 'bold', music: 'adventure', person: true }
  return { look: 'pastel', font: 'rounded', music: 'bells', person: false, animal: pickOf(rng, ['fox', 'hedgehog', 'bird', 'cat', 'bear', 'bunny', 'lamb']) }
}

function placeOf(v, i, prev, ctx, aud) {
  const where = 'chapters[' + i + '].place'
  if (v != null && v !== '') {
    const s = String(v).trim().toLowerCase()
    if (PLACES.includes(s)) return s
    const alias = PLACE_ALIAS[s] || PLACES.find((p) => s.includes(p))
    const got = alias || PLACES_BY[aud][i % PLACES_BY[aud].length]
    ctx.warn(where + ' "' + s.slice(0, 20) + '" is unknown, used ' + got)
    return got
  }
  const list = PLACES_BY[aud].filter((p) => p !== prev)
  return list[Math.floor(ctx.rng() * list.length)]
}
function colorOf(v, i, shift, ctx) {
  const def = CH_ORDER[(i + shift) % CH_ORDER.length]
  if (v == null || v === '') return def
  if (isHex(v)) return String(v).toLowerCase()
  const s = String(v).toLowerCase()
  if (CH_COLORS.includes(s)) return s
  if (COLOR_ALIAS[s]) return COLOR_ALIAS[s]
  ctx.warn('chapters[' + i + '].color "' + s.slice(0, 20) + '" is unknown, used ' + def)
  return def
}
function rewardOf(v, ch, ctx, where) {
  let o = v
  if (Array.isArray(v)) o = { pic: v[0], name: v[1], line: v[2] }
  else if (typeof v === 'string') o = { line: v }
  else if (v != null && !isObj(v)) { ctx.warn(where + ' must be { pic, name, line }'); o = {} }
  o = o || {}
  const pic = picOf(o.pic, ctx, where) || ch.pic || 'star'
  return { pic, name: str(o.name, 40, '', ctx.warn, where + '.name') || ch.title, line: str(o.line, 200, '', ctx.warn, where + '.line') }
}

function lessonsOf(c, cw, ctx, where) {
  const c2 = Object.assign({}, ctx, { words: cw, chapterWords: cw })
  let raw = arr(c.lessons)
  if (raw.length > LIMITS.lessons) { ctx.warn(where + ': more than 4 lessons, cut'); raw = raw.slice(0, LIMITS.lessons) }
  if (!raw.length && Array.isArray(c.q)) raw = [{ q: c.q }]
  if (!raw.length && cw.length) raw = [{}]
  const out = raw.map((l, j) => normLesson(l, c2, where + '.lessons[' + j + ']')).filter((l, j) => {
    if (!l.steps.length) ctx.warn(where + '.lessons[' + j + ']: no steps, dropped')
    return l.steps.length
  })
  // a chapter of a life path may be only events: no warning then
  if (!out.length && !arr(c.events).length) ctx.warn(where + ': no lessons')
  return out
}

function oneChapter(c, i, ctx, share, state) {
  const where = 'chapters[' + i + ']'
  const t = ctx.t
  const title = str(c.title || c.name, 40, '', ctx.warn, where + '.title') || t('chapter', { n: i + 1 })
  const place = placeOf(c.place, i, state.prev, ctx, ctx.audience)
  state.prev = place
  // chapter words: objects or texts of the theme dictionary
  const own = lessonWords(arr(c.words).slice(0, LIMITS.words), Object.assign({}, ctx, { chapterWords: [], allWords: ctx.words }), where + '.words')
  const cw = own.length ? own : share
  const ch = { i, title, sub: str(c.sub, 24, '', ctx.warn, where + '.sub'), place, color: colorOf(c.color, i, state.shift, ctx), pic: picOf(c.pic, ctx, where + '.pic') }
  ch.age = ageOf(c.age, ctx, where + '.age')
  ch.outfit = c.outfit ? enumOf(c.outfit, OUTFITS, '', ctx, where + '.outfit') : ''
  ch.role = c.role ? enumOf(c.role, ROLES, '', ctx, where + '.role') : ''
  ch.intro = normLines(c.intro, ctx, where + '.intro')
  ch.outro = normLines(c.outro, ctx, where + '.outro')
  ch.words = cw
  ch.lessons = lessonsOf(c, cw, ctx, where)
  ch.events = eventsOf(c.events, ctx, where + '.events', ctx.life)
  ch.exam = c.exam ? examOf(c.exam, [ch], examCtx(ctx), where + '.exam', false) : null
  ch.choice = c.choice == null ? null : choiceOf(c.choice, ctx, where + '.choice')
  ch.reward = rewardOf(c.reward, ch, ctx, where + '.reward')
  if (!ch.pic) ch.pic = ch.reward.pic
  return ch
}

/** Context for exams: scene lines and an optional own place of the exam scene. */
export function examCtx(ctx) {
  return Object.assign({}, ctx, {
    lines: (v, where) => normLines(v, ctx, where),
    place: (v, where) => { if (v == null || v === '') return ''; const s = String(v).toLowerCase(); if (PLACES.includes(s)) return s; ctx.warn(where + ' "' + s.slice(0, 20) + '" is unknown, used the chapter place'); return '' },
  })
}

let choiceOf = () => null
/** Set by genre-app-theme.js to avoid a load-order cycle. */
export function useChoice(fn) { choiceOf = fn }

/** chapters[1-8]; a theme without chapters but with q or words gets one chapter built from them. */
export function normChapters(t, ctx) {
  let raw = arr(t.chapters).filter((c, i) => (isObj(c) ? true : (ctx.warn('chapters[' + i + '] must be an object, skipped'), false)))
  if (t.chapters != null && !Array.isArray(t.chapters)) ctx.warn('chapters must be a list')
  if (raw.length > LIMITS.chapters) { ctx.warn('more than 8 chapters, cut'); raw = raw.slice(0, LIMITS.chapters) }
  if (!raw.length) {
    if (Array.isArray(t.q)) { ctx.warn('no chapters, built one from q'); raw = [{ title: t.title, lessons: [{ q: t.q }] }] }
    else if (ctx.words.length) { ctx.warn('no chapters, built one from words'); raw = [{ title: t.title }] }
    else { ctx.warn('no chapters'); return [] }
  }
  const lacking = raw.filter((c) => !arr(c.words).length).length
  const per = lacking ? Math.max(1, Math.ceil(ctx.words.length / lacking)) : 0
  let k = 0
  const state = { prev: '', shift: Math.floor(ctx.rng() * 6) }
  return raw.map((c, i) => {
    const share = arr(c.words).length ? [] : ctx.words.slice(k * per, (k + 1) * per)
    if (!arr(c.words).length) k++
    return oneChapter(c, i, ctx, share.length ? share : [], state)
  })
}
export { quick }
