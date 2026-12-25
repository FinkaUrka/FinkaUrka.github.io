// Run model of the game-like app engine (genre-app) without a DOM: path nodes with stable ids, lesson reducer
// (answers, series, one repeat of each mistake, stars, points), story variables and traits, and the saved
// progress. Every function returns a new object: nothing is mutated in place.
import { hashStr, REVIEW } from './genre-app-steps.js'

export const SAVE_KEY = 'app:v1'
export const SAVE_MAX = 16000
export const SERIES_FLASH = [3, 5, 10]

// ---------- path ----------

/** Nodes of the path: c{i}-t (scene), c{i}-e (life events), c{i}-l{j} (lessons), c{i}-c (choice), c{i}-x (chapter
 *  exam), c{i}-r (reward), then exam (course exam) and final. */
export function buildNodes(theme) {
  const out = []
  theme.chapters.forEach((ch, ci) => {
    if (ch.intro.length) out.push({ id: 'c' + ci + '-t', kind: 'talk', ci })
    if (ch.events && ch.events.length) out.push({ id: 'c' + ci + '-e', kind: 'life', ci })
    ch.lessons.forEach((l, li) => out.push({ id: 'c' + ci + '-l' + li, kind: 'lesson', ci, li }))
    if (ch.choice) out.push({ id: 'c' + ci + '-c', kind: 'choice', ci })
    if (ch.exam) out.push({ id: 'c' + ci + '-x', kind: 'exam', ci })
    out.push({ id: 'c' + ci + '-r', kind: 'reward', ci })
  })
  if (out.length && theme.exam) out.push({ id: 'exam', kind: 'exam', ci: theme.chapters.length - 1, course: true })
  if (out.length) out.push({ id: 'final', kind: 'final', ci: theme.chapters.length - 1 })
  return out
}
export const signatureOf = (nodes) => String(hashStr(nodes.map((n) => n.id).join('|')))

/** Index of the first node not done (nodes.length when all are done). */
export function currentIndex(nodes, done) {
  const i = nodes.findIndex((n) => !done[n.id])
  return i < 0 ? nodes.length : i
}
/** 'done' | 'now' | 'locked' for each node. */
export function nodeStates(nodes, done) {
  const cur = currentIndex(nodes, done)
  return nodes.map((n, i) => (done[n.id] ? 'done' : i === cur ? 'now' : 'locked'))
}

/** Look of a life stage when the theme set no clothes: every stage differs at a glance in clothes and one detail, so a
 *  hero of 15, 17 and 20 does not read as three copies (final check 11.12.2026). Roles with their own clothes (doctor,
 *  chef...) keep them. Returns { outfit, hat, gear, glasses, grey }. */
export function stageLook(age, h) {
  const own = h.role !== 'none' && h.role !== 'student'
  if (age < 2) return { outfit: 'onesie' }
  if (own) return { outfit: h.outfit, glasses: age >= 50, grey: age >= 50 ? Math.min(1, (age - 45) / 25) : 0 }
  if (age <= 12) return { outfit: 'tee' }
  if (age <= 15) return { outfit: 'hoodie', hat: 'cap' }
  if (age <= 18) return { outfit: 'jacket', gear: 'phones' }
  if (age <= 29) return { outfit: 'shirt' }
  if (age <= 44) return { outfit: 'suit' }
  if (age <= 59) return { outfit: 'suit', glasses: true, grey: 0.45 }
  return { outfit: 'cardigan', glasses: true, grey: 1 }
}
/** Hero of chapter ci: chapter age, outfit and role over the base hero. */
export function heroAt(theme, ci) {
  const ch = theme.chapters[ci]
  const h = theme.hero
  if (!ch || h.kind !== 'person') return h
  const age = ch.age != null ? ch.age : h.age
  const role = ch.role || h.role
  // the stage look only when neither the hero nor the chapter chose clothes and the ages differ between chapters
  const auto = !ch.outfit && !ch.role && !h.outfitSet && theme.chapters.some((c) => c.age != null && c.age !== age)
  if (!auto) return Object.assign({}, h, { age, role, outfit: ch.outfit || (ch.role ? '' : h.outfit), item: age < 1 ? '' : h.item })
  const look = stageLook(age, h)
  return Object.assign({}, h, { age, role, outfit: look.outfit, hat: h.hat || look.hat || '', gear: look.gear || '', glasses: h.glasses || !!look.glasses,
    grey: look.grey || 0, bag: h.bag && age < 18, item: age < 1 ? '' : h.item })
}
/** True when the hero of chapter ci+1 is older than in chapter ci. */
export function growsAfter(theme, ci) {
  const a = theme.chapters[ci], b = theme.chapters[ci + 1]
  if (!a || !b || theme.hero.kind !== 'person') return false
  return heroAt(theme, ci + 1).age !== heroAt(theme, ci).age
}

// ---------- lesson reducer ----------

/** New lesson run over steps (review steps do not count as answers). opts.noRepeat: an exam, mistakes do not come back. */
export function lessonStart(steps, now, opts) {
  return { steps, queue: steps.map((s, i) => i), pos: 0, right: 0, mistakes: 0, streak: 0, best: 0, repeated: [], flash: 0, started: now || 0, last: null,
    noRepeat: !!(opts && opts.noRepeat) }
}
export const lessonStep = (L) => (L.pos < L.queue.length ? L.steps[L.queue[L.pos]] : null)
export const lessonDone = (L) => L.pos >= L.queue.length
/** Answer the current step. A mistake comes back at the end of the same lesson once. */
export function lessonAnswer(L, ok) {
  const idx = L.queue[L.pos]
  const step = L.steps[idx]
  if (!step || L.last === L.pos) return L
  if (REVIEW.includes(step.type)) return Object.assign({}, L, { last: L.pos, flash: 0 })
  if (ok) {
    const streak = L.streak + 1
    return Object.assign({}, L, { right: L.right + 1, streak, best: Math.max(L.best, streak), flash: SERIES_FLASH.includes(streak) ? streak : 0, last: L.pos })
  }
  const again = !L.noRepeat && !L.repeated.includes(idx)
  return Object.assign({}, L, { mistakes: L.mistakes + 1, streak: 0, flash: 0, last: L.pos,
    queue: again ? L.queue.concat([idx]) : L.queue, repeated: again ? L.repeated.concat([idx]) : L.repeated })
}
/** Move to the next step after the answer sheet. */
export const lessonNext = (L) => Object.assign({}, L, { pos: L.pos + 1, flash: 0 })
export function starsOf(mistakes) { return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1 }
/** Result of a finished lesson: stars, accuracy 0..100, points and seconds. */
export function lessonResult(L, now) {
  const tries = L.right + L.mistakes
  const stars = starsOf(L.mistakes)
  return { stars, accuracy: tries ? Math.round((100 * L.right) / tries) : 100, xp: L.right * 10 + stars * 5, seconds: Math.max(0, Math.round(((now || 0) - L.started) / 1000)), best: L.best }
}
export const progressOf = (L) => (L.queue.length ? Math.min(1, (L.pos + (L.last === L.pos ? 1 : 0)) / L.queue.length) : 1)

// ---------- story variables ----------

/** {name}, {friend}, {toy} and set keys; unknown slots become empty. */
export function fillVars(text, vars) {
  return String(text == null ? '' : text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : '')).replace(/\s{2,}/g, ' ').trim()
}

// ---------- saved progress ----------

export function emptySave(sig) {
  return { v: 1, sig: sig || '', done: {}, cur: '', xp: 0, days: [], traits: [], vars: {}, album: [], words: [], seen: {}, bars: {}, teams: [] }
}
const numMap = (o) => {
  const out = {}
  if (o && typeof o === 'object') Object.keys(o).slice(0, 6).forEach((k) => { const n = Number(o[k]); if (/^\w{1,20}$/.test(k) && isFinite(n)) out[k] = Math.max(0, Math.min(100, Math.round(n))) })
  return out
}
const scoreList = (v) => (Array.isArray(v) ? v.slice(0, 4).map((n) => Math.max(0, Math.min(9999, Math.round(Number(n) || 0)))) : [])
const list = (v, max, f) => (Array.isArray(v) ? v.filter(f).slice(-max) : [])
const isStr = (x) => typeof x === 'string' && x.length <= 60
/** Read a stored value: anything broken falls back; nodes that no longer exist are dropped. */
export function loadSave(raw, nodes, sig) {
  const s = raw && typeof raw === 'object' && raw.v === 1 ? raw : null
  if (!s) return emptySave(sig)
  const ids = new Set(nodes.map((n) => n.id))
  const done = {}
  Object.keys(s.done || {}).forEach((k) => { if (ids.has(k)) done[k] = Math.max(1, Math.min(3, Number(s.done[k]) || 1)) })
  const vars = {}
  Object.keys(s.vars && typeof s.vars === 'object' ? s.vars : {}).slice(0, 12).forEach((k) => { if (isStr(s.vars[k])) vars[k] = s.vars[k] })
  const cur = s.sig === sig && ids.has(s.cur) ? s.cur : ((nodes[currentIndex(nodes, done)] || {}).id || '')
  return { v: 1, sig, done, cur, xp: Math.max(0, Number(s.xp) || 0), days: list(s.days, 30, (d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    traits: list(s.traits, 24, isStr), vars, album: list(s.album, 16, isStr), words: list(s.words, 200, isStr), seen: s.seen && typeof s.seen === 'object' ? Object.assign({}, s.seen) : {},
    bars: numMap(s.bars), teams: scoreList(s.teams) }
}
export function withDone(s, id, stars, nodes) {
  const done = Object.assign({}, s.done, { [id]: Math.max(Number(s.done[id]) || 0, stars || 1) })
  return Object.assign({}, s, { done, cur: nodes ? ((nodes[currentIndex(nodes, done)] || {}).id || '') : s.cur })
}
export const withXp = (s, n) => Object.assign({}, s, { xp: s.xp + Math.max(0, n | 0) })
export const withDay = (s, day) => (s.days.includes(day) ? s : Object.assign({}, s, { days: s.days.concat([day]).slice(-30) }))
export const withTrait = (s, tr) => (!tr || s.traits.includes(tr) ? s : Object.assign({}, s, { traits: s.traits.concat([tr]).slice(-24) }))
export const withVars = (s, set) => Object.assign({}, s, { vars: Object.assign({}, s.vars, set || {}) })
export const withAlbum = (s, id) => (s.album.includes(id) ? s : Object.assign({}, s, { album: s.album.concat([id]) }))
export const withWords = (s, words) => Object.assign({}, s, { words: [...new Set(s.words.concat(words || []))].slice(-200) })
export const withBars = (s, bars) => Object.assign({}, s, { bars: numMap(Object.assign({}, s.bars, bars)) })
export const withTeams = (s, scores) => Object.assign({}, s, { teams: scoreList(scores) })
export const withSeen = (s, key) => Object.assign({}, s, { seen: Object.assign({}, s.seen, { [key]: true }) })
export const sizeOf = (s) => JSON.stringify(s).length

/** Local date of the device as YYYY-MM-DD. */
export function dayOf(d) {
  const x = d || new Date()
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0')
}
/** Days in a row up to today (or up to yesterday when today is not played yet). */
export function streakOf(days, today) {
  const set = new Set(days)
  const d = today ? new Date(today + 'T12:00:00') : new Date()
  if (!set.has(dayOf(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(dayOf(d)) && n < 400) { n++; d.setDate(d.getDate() - 1) }
  return n
}
/** Stars over all done nodes. */
export const starsTotal = (s) => Object.values(s.done).reduce((a, b) => a + (Number(b) || 0), 0)
