// Newer theme parts of the game-like app engine (genre-app) without a DOM: exams (a chapter exam and the course
// exam mix the steps of the lessons), the life screen (bars such as money, health, mood and events whose choices
// move them) and the class mode (two to four teams or "pass the phone", a scoreboard, big text).
// Pure: never throws, every fix leaves an English warning through ctx.warn.
import { arr, isObj, str, shuffled, mulberry, hashStr, picOf, option, REVIEW, LIMITS } from './genre-app-steps.js'

// ---------- exams ----------

/** Steps of an exam: questions of the given chapters taken in turn, shuffled, without review steps. */
function examSteps(chapters, size, seed) {
  const rng = mulberry(seed)
  const pools = chapters.map((c) => shuffled(rng, c.lessons.flatMap((l) => l.steps).filter((s) => !REVIEW.includes(s.type))))
  const out = [], seen = new Set()
  for (let round = 0; out.length < size && round < 20; round++) {
    for (const p of pools) {
      const s = p[round]
      if (!s || out.length >= size) continue
      const k = JSON.stringify(s)
      if (!seen.has(k)) { seen.add(k); out.push(s) }
    }
  }
  return shuffled(rng, out)
}
/** exam: true | size | { title, size, pass, intro, place }. chapters: the chapters it mixes. */
export function examOf(raw, chapters, ctx, where, course) {
  if (raw == null || raw === false) return null
  const o = isObj(raw) ? raw : typeof raw === 'number' ? { size: raw } : raw === true ? {} : null
  if (!o) { ctx.warn(where + ' must be true, a number or { title, size, pass }, used defaults'); return examOf(true, chapters, ctx, where, course) }
  const want = Math.max(3, Math.min(LIMITS.steps, Math.round(Number(o.size) || (course ? 10 : 6))))
  const steps = examSteps(chapters, want, hashStr(where) ^ (ctx.seed || 0))
  if (steps.length < 3) { ctx.warn(where + ': an exam needs 3 or more questions in its lessons, skipped'); return null }
  let pass = Number(o.pass)
  if (o.pass != null && !(pass >= 0.5 && pass <= 1)) { ctx.warn(where + '.pass must be 0.5-1, used 0.7'); pass = 0.7 }
  if (!(pass >= 0.5)) pass = 0.7
  const title = str(o.title, 40, '', ctx.warn, where + '.title') || ctx.t(course ? 'courseExam' : 'exam')
  return { title, steps, words: [], pass, need: Math.min(steps.length - 1, Math.ceil(steps.length * pass)), intro: ctx.lines(o.intro, where + '.intro'), place: ctx.place(o.place, where + '.place'), course: !!course }
}

// ---------- life screen ----------

export const BAR_KEYS = ['money', 'health', 'mood', 'energy', 'study', 'friends', 'fame', 'skill', 'love']
const BAR_COLORS = { money: '#e0a100', health: '#e0645f', mood: '#f29bb5', energy: '#26a269', study: '#5b7ee5', friends: '#a998e4', fame: '#f5a877', skill: '#2f9c95', love: '#d9608a' }
const BAR_ALIAS = { cash: 'money', coins: 'money', wealth: 'money', hp: 'health', fit: 'health', fitness: 'health', form: 'health', happiness: 'mood', joy: 'mood',
  stamina: 'energy', power: 'energy', knowledge: 'study', school: 'study', social: 'friends', glory: 'fame', popularity: 'fame', family: 'love' }

function barOf(b, i, ctx, where) {
  const o = typeof b === 'string' ? { key: b } : isObj(b) ? b : null
  if (!o) { ctx.warn(where + '[' + i + '] must be a name or { key, name, start }'); return null }
  let key = String(o.key || o.id || '').trim().toLowerCase()
  if (BAR_ALIAS[key]) key = BAR_ALIAS[key]
  if (!/^[a-z]\w{0,19}$/.test(key)) { ctx.warn(where + '[' + i + '].key must be a latin word, skipped'); return null }
  const known = BAR_KEYS.includes(key)
  const name = str(o.name, 16, '', ctx.warn, where + '[' + i + '].name') || (known ? ctx.t('bar' + key[0].toUpperCase() + key.slice(1)) : key)
  const start = Math.max(0, Math.min(100, Math.round(Number(o.start != null ? o.start : 50))))
  const color = /^#[0-9a-f]{6}$/i.test(String(o.color || '')) ? String(o.color).toLowerCase() : BAR_COLORS[key] || ['#5b7ee5', '#2f9c95', '#d9608a', '#e0a100'][i % 4]
  return { key, name, start, color, icon: known ? key : 'star' }
}
/** life: { bars: [...2-4] } -> { bars }. Events without bars get money, health, mood. */
export function lifeOf(raw, hasEvents, ctx) {
  if (raw == null && !hasEvents) return null
  const o = isObj(raw) ? raw : {}
  if (raw != null && !isObj(raw)) ctx.warn('life must be { bars: [...] }')
  let bars = arr(o.bars).map((b, i) => barOf(b, i, ctx, 'life.bars')).filter(Boolean)
  bars = bars.filter((b, i) => bars.findIndex((x) => x.key === b.key) === i)
  if (bars.length > 4) { ctx.warn('life.bars: more than 4, cut'); bars = bars.slice(0, 4) }
  if (bars.length < 2) {
    if (raw != null || hasEvents) ctx.warn('life.bars needs 2-4 bars, used money, health, mood')
    bars = ['money', 'health', 'mood'].map((k, i) => barOf(k, i, ctx, 'life.bars'))
  }
  return { bars }
}
function deltas(v, keys, ctx, where, lo, hi) {
  const out = {}
  if (v == null) return out
  if (!isObj(v)) { ctx.warn(where + ' must be { bar: number }'); return out }
  Object.keys(v).forEach((k0) => {
    const k = BAR_ALIAS[k0.toLowerCase()] || k0.toLowerCase()
    const n = Number(v[k0])
    if (!keys.includes(k)) { ctx.warn(where + ': bar "' + k0.slice(0, 16) + '" is not in life.bars, dropped'); return }
    if (!isFinite(n)) { ctx.warn(where + '.' + k0 + ' must be a number, dropped'); return }
    out[k] = Math.max(lo, Math.min(hi, Math.round(n)))
  })
  return out
}
function eventOf(e, ctx, where, keys) {
  const o = isObj(e) ? e : typeof e === 'string' ? { say: e } : null
  if (!o) { ctx.warn(where + ' must be { say, options }, skipped'); return null }
  const opts = arr(o.options).slice(0, 3).map((x, i) => {
    const r = typeof x === 'string' ? { text: x } : isObj(x) ? x : null
    const op = r && option(r.text, ctx, where + '.options[' + i + ']')
    if (!op) return null
    const set = {}
    if (isObj(r.set)) Object.keys(r.set).slice(0, 4).forEach((k) => { const s = str(r.set[k], 30, ''); if (s && /^\w{1,20}$/.test(k)) set[k] = s })
    return { text: op.text, pic: op.pic, reply: str(r.reply, 220, '', ctx.warn, where + '.reply'), change: deltas(r.change, keys, ctx, where + '.options[' + i + '].change', -50, 50),
      need: deltas(r.need, keys, ctx, where + '.options[' + i + '].need', 0, 100), trait: str(r.trait, 24, '', ctx.warn, where + '.trait'), set }
  }).filter(Boolean)
  if (opts.length < 2) { ctx.warn(where + ': an event needs 2 or 3 options, skipped'); return null }
  if (opts.every((x) => Object.keys(x.need).length)) { ctx.warn(where + ': every option needs something, the first needs nothing'); opts[0] = Object.assign({}, opts[0], { need: {} }) }
  const who = o.who == null ? 'guide' : String(o.who)
  return { who: who === 'hero' || who === 'guide' || who === '' || ctx.castKeys.includes(who) ? who : (ctx.warn(where + ': unknown speaker "' + who.slice(0, 16) + '", used guide'), 'guide'),
    say: str(o.say || o.q || o.text, 220, '', ctx.warn, where + '.say'), pic: picOf(o.pic, ctx, where + '.pic'), options: opts }
}
/** events of a chapter: up to 4 life events. */
export function eventsOf(raw, ctx, where, life) {
  if (raw == null) return []
  const keys = life ? life.bars.map((b) => b.key) : []
  const list = arr(raw)
  if (list.length > 4) ctx.warn(where + ': more than 4 events, cut')
  return list.slice(0, 4).map((e, i) => eventOf(e, ctx, where + '[' + i + ']', keys)).filter(Boolean)
}
/** Bars after a choice (pure): values stay within 0-100. */
export function applyChange(bars, change) {
  const out = Object.assign({}, bars)
  Object.keys(change || {}).forEach((k) => { out[k] = Math.max(0, Math.min(100, (out[k] == null ? 50 : out[k]) + change[k])) })
  return out
}
export const canPick = (bars, need) => Object.keys(need || {}).every((k) => (bars[k] == null ? 50 : bars[k]) >= need[k])
export function startBars(life) {
  const out = {}
  if (life) life.bars.forEach((b) => { out[b.key] = b.start })
  return out
}

// ---------- class mode ----------

const TEAM_COLORS = ['#e0645f', '#2563eb', '#26804f', '#c98b10']
/** class: true | { teams: [2-4 names], mode: teams | pass, big } */
export function classOf(raw, ctx) {
  if (raw == null || raw === false) return null
  const o = isObj(raw) ? raw : raw === true ? {} : null
  if (!o) { ctx.warn('class must be true or { teams, mode, big }, used defaults'); return classOf(true, ctx) }
  let teams = arr(o.teams).map((x, i) => str(x, 20, '', ctx.warn, 'class.teams[' + i + ']')).filter(Boolean)
  if (teams.length > 4) { ctx.warn('class.teams: more than 4, cut'); teams = teams.slice(0, 4) }
  if (teams.length < 2) { if (o.teams != null) ctx.warn('class.teams needs 2-4 names, used two'); teams = [ctx.t('team') + ' 1', ctx.t('team') + ' 2'] }
  const mode = o.mode == null ? 'teams' : ['teams', 'pass'].includes(o.mode) ? o.mode : (ctx.warn('class.mode "' + String(o.mode).slice(0, 12) + '" is unknown, used teams'), 'teams')
  return { teams: teams.map((name, i) => ({ name, color: TEAM_COLORS[i] })), mode, big: o.big !== false }
}
