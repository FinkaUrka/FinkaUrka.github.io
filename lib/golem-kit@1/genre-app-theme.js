// Theme check of the game-like app engine (genre-app) without a DOM. normalizeTheme(raw) -> { theme, warnings }
// never throws: every field may be missing or broken, the app still opens. Every fix leaves an English warning.
import { makeT, LANGS } from './genre-app-i18n.js'
import { arr, isObj, isHex, str, hashStr, mulberry, normWords, normLesson, quick, picOf, option, LIMITS } from './genre-app-steps.js'
import { picId } from './genre-app-art-items.js'
import { lifeOf, classOf, examOf } from './genre-app-theme2.js'
import './genre-app-i18n2.js'
import './genre-app-steps2.js'
import './genre-app-art-more.js'

export const AUDIENCES = ['kids', 'teens', 'adults', 'all']
export const LOOK_NAMES = ['pastel', 'bright', 'calm', 'night']
export const FONTS = ['rounded', 'clean', 'bold', 'book']
export const HOMES = ['cover', 'ages', 'homes']
export const NODE_KINDS = ['pebble', 'stamp', 'page']
export const MUSIC = ['bells', 'pizzicato', 'adventure', 'space', 'none']
export const KINDS = ['person', 'fox', 'hedgehog', 'bird', 'cat', 'bear', 'bunny', 'lamb', 'owl', 'dog', 'panda']
export const GUIDE_ANIMALS = ['fox', 'hedgehog', 'bird', 'cat', 'bear', 'bunny', 'lamb']
export const ROLES = ['none', 'student', 'doctor', 'teacher', 'scientist', 'postman', 'chef', 'athlete', 'artist', 'graduate']
export const HAIRS = ['short', 'long', 'bun', 'ponytail', 'braids', 'curly', 'tuft', 'none']
export const OUTFITS = ['tee', 'coat', 'suit', 'dress', 'onesie', 'uniform', 'hoodie']
export const MOODS = ['idle', 'talk', 'happy', 'sad', 'think', 'wow', 'party']
export const VOICES = ['hiss-high', 'hiss-low', 'buzz', 'hum']
export const PLACES = ['street', 'forest', 'night', 'room', 'park', 'school', 'hall', 'study', 'yurt', 'yard', 'kindergarten', 'stage', 'meadow', 'lab', 'kitchen', 'city']
export const CH_COLORS = ['rose', 'butter', 'mint', 'sky', 'lavender', 'peach']
const CH_ORDER = ['butter', 'mint', 'lavender', 'sky', 'rose', 'peach']

const KIND_ALIAS = { wolf: 'fox', puppy: 'dog', sheep: 'lamb', ram: 'lamb', goat: 'lamb', kid: 'person', child: 'person', girl: 'person',
  boy: 'person', human: 'person', man: 'person', woman: 'person', kitten: 'cat', rabbit: 'bunny', hare: 'bunny', chick: 'bird', parrot: 'bird',
  sparrow: 'bird', teddy: 'bear', robot: 'bear', mouse: 'bunny', squirrel: 'fox', dragon: 'bird' }
const PLACE_ALIAS = { nursery: 'yurt', home: 'room', house: 'room', cafe: 'kitchen', bedroom: 'room', auditorium: 'hall', university: 'hall',
  lecture: 'hall', village: 'yard', aul: 'yard', garden: 'park', town: 'city', laboratory: 'lab', science: 'lab', woods: 'forest', space: 'night', sky: 'night',
  library: 'study', office: 'study', classroom: 'school', class: 'school', theatre: 'stage', theater: 'stage', field: 'meadow', steppe: 'meadow', beach: 'meadow' }
const COLOR_ALIAS = { lav: 'lavender', pink: 'rose', red: 'rose', yellow: 'butter', green: 'mint', blue: 'sky', purple: 'lavender', violet: 'lavender', orange: 'peach' }
const AGE_WORDS = { baby: 0, infant: 0, toddler: 2, kid: 6, child: 6, school: 8, teen: 14, young: 19, adult: 30, senior: 70, old: 70 }
const HAIR_COLORS = { dark: '#3a2a2a', black: '#1f1a1f', brown: '#6b4128', blond: '#e0b65a', red: '#b5532c', grey: '#bdb7c4', gray: '#bdb7c4' }
const SKINS = { light: '#f6d2bd', tan: '#e8b48f', brown: '#c68863', deep: '#8d5a3c' }
const ANIMAL_COLORS = { fox: '#f39a4e', hedgehog: '#b98a6e', bird: '#8cc8f2', cat: '#f2b872', bear: '#c8996b', bunny: '#f1e4ec', lamb: '#a998e4', owl: '#a998e4', dog: '#d9a46c', panda: '#7fd0ad' }
const SHIRTS = ['#f29bb5', '#86bdea', '#7fd0ad', '#ffd166', '#a998e4', '#f5a877']
const PLACES_BY = { kids: ['street', 'forest', 'park', 'meadow', 'room', 'yard', 'kindergarten'], teens: ['school', 'park', 'street', 'study', 'stage', 'night'],
  adults: ['study', 'hall', 'room', 'park'], all: ['meadow', 'park', 'street', 'room', 'forest', 'school', 'yard'] }

const KK_RE = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/g
/** Guess the language from theme texts: Kazakh letters, Portuguese accents, Latin, else Russian. */
export function guessLang(text) {
  const s = String(text || '')
  if ((s.match(KK_RE) || []).length >= 3) return 'kk'
  if (/[а-яё]/i.test(s)) return 'ru'
  if (/[ãõçáéêíóú]/i.test(s)) return 'pt'
  return /[a-z]/i.test(s) ? 'en' : 'ru'
}
function textsOf(v, out, depth) {
  if (depth > 6 || out.length > 400) return out
  if (typeof v === 'string') out.push(v)
  else if (Array.isArray(v)) v.forEach((x) => textsOf(x, out, depth + 1))
  else if (isObj(v)) Object.keys(v).forEach((k) => { if (!['look', 'font', 'place', 'color', 'kind', 'pic', 'type', 'role', 'hair', 'outfit'].includes(k)) textsOf(v[k], out, depth + 1) })
  return out
}
const pickOf = (rng, list) => list[Math.floor(rng() * list.length)]
function enumOf(v, list, def, ctx, where, alias) {
  if (v == null || v === '') return def
  const s = String(v).trim().toLowerCase()
  if (list.includes(s)) return s
  if (alias && alias[s]) { ctx.warn(where + ' "' + s + '" read as ' + alias[s]); return alias[s] }
  ctx.warn(where + ' "' + String(v).slice(0, 20) + '" is unknown, used ' + def)
  return def
}
function colorOf(v, names, def, ctx, where) {
  if (v == null || v === '') return def
  if (isHex(v)) return String(v).trim().toLowerCase()
  if (names[String(v).toLowerCase()]) return names[String(v).toLowerCase()]
  ctx.warn(where + ' "' + String(v).slice(0, 20) + '" is not a #hex colour, used a default')
  return def
}
function ageOf(v, ctx, where) {
  if (v == null || v === '') return null
  if (typeof v === 'number' && isFinite(v)) return Math.max(0, Math.min(90, v))
  const s = String(v).trim().toLowerCase()
  if (AGE_WORDS[s] != null) return AGE_WORDS[s]
  const m = /\d+(\.\d+)?/.exec(s)
  if (m) { ctx.warn(where + ' "' + s.slice(0, 12) + '" read as ' + Number(m[0])); return Math.min(90, Number(m[0])) }
  ctx.warn(where + ' "' + s.slice(0, 12) + '" is not an age, ignored')
  return null
}

// ---------- characters ----------

function outfitFor(role, age) {
  if (age != null && age < 2) return 'onesie'
  return { doctor: 'coat', scientist: 'coat', chef: 'coat', teacher: 'suit', graduate: 'suit', postman: 'uniform', athlete: 'hoodie', student: 'hoodie' }[role] || 'tee'
}
function kindOf(o, ctx, where, def) {
  if (o.kind == null || o.kind === '') return o.age != null || o.role || o.hair || o.outfit ? 'person' : def
  const s = String(o.kind).toLowerCase()
  if (KINDS.includes(s)) return s
  if (KIND_ALIAS[s]) { ctx.warn(where + '.kind "' + s + '" read as ' + KIND_ALIAS[s]); return KIND_ALIAS[s] }
  ctx.warn(where + '.kind "' + String(o.kind).slice(0, 20) + '" is unknown, used ' + def)
  return def
}
// Random hair by gender: a man never gets a bun or braids by chance (review 11.12.2026: the scribe got a bun).
const HAIR_BY = { m: ['short', 'short', 'curly'], f: ['long', 'bun', 'ponytail', 'braids', 'curly'], '': ['short', 'long', 'ponytail', 'curly'] }
function hairOf(o, c, ctx, where) {
  const def = c.age != null && c.age < 2 ? 'tuft' : pickOf(ctx.rng, HAIR_BY[c.gender] || HAIR_BY[''])
  const s = o.hair == null ? '' : String(o.hair).trim().toLowerCase()
  // a colour word in hair ('dark', 'blond'): the colour is taken, the style is chosen by gender
  if (s && HAIR_COLORS[s] && !HAIRS.includes(s)) {
    if (o.hairColor == null) o = Object.assign({}, o, { hairColor: s })
    ctx.warn(where + '.hair "' + s + '" is a colour, read as hairColor; hair styles: ' + HAIRS.join(' '))
    return { hair: def, o }
  }
  return { hair: enumOf(o.hair, HAIRS, def, ctx, where + '.hair'), o }
}
function looks(raw, c, ctx, where) {
  const h = hairOf(raw, c, ctx, where), o = h.o
  const W = (f, max) => str(o[f], max, '', ctx.warn, where + '.' + f)
  c.hair = h.hair
  c.hairColor = colorOf(o.hairColor, HAIR_COLORS, pickOf(ctx.rng, ['#3a2a2a', '#6b4128', '#1f1a1f']), ctx, where + '.hairColor')
  c.skin = colorOf(o.skin, SKINS, pickOf(ctx.rng, ['#f6d2bd', '#e8b48f', '#c68863']), ctx, where + '.skin')
  c.outfit = enumOf(o.outfit, OUTFITS, outfitFor(c.role, c.age), ctx, where + '.outfit')
  c.outfitSet = o.outfit != null && o.outfit !== '' && c.outfit === String(o.outfit).trim().toLowerCase()
  c.hat = o.hat === 'cap' || o.hat === true ? 'cap' : ''
  c.bag = !!o.bag; c.scarf = !!o.scarf; c.glasses = !!o.glasses
  c.bow = isHex(o.bow) ? o.bow : o.bow ? '#f29bb5' : ''
  c.item = o.item ? picOf(o.item, ctx, where + '.item') : ''
  c.letter = W('letter', 4); c.label = W('label', 12); c.group = W('group', 20)
  c.voice = o.voice ? enumOf(o.voice, VOICES, '', ctx, where + '.voice') : ''
  c.hi = W('hi', 200); c.yes = W('yes', 120); c.no = W('no', 120)
  return c
}
/** Character: person or animal with looks, role and resident fields (4.2). */
export function normChar(raw, key, ctx, defKind) {
  const where = key
  const o = typeof raw === 'string' ? (KINDS.includes(raw) ? { kind: raw } : { name: raw }) : isObj(raw) ? raw : {}
  if (raw != null && typeof raw !== 'string' && !isObj(raw)) ctx.warn(where + ' must be an object')
  const kind = kindOf(o, ctx, where, defKind)
  const c = { key, kind, name: str(o.name, 30, '', ctx.warn, where + '.name') || (key === 'hero' || key === 'guide' ? '' : key) }
  c.gender = /^(f|girl|female|woman|ж|қыз)$/i.test(String(o.gender || '')) ? 'f' : /^(m|boy|male|man|м|ұл)$/i.test(String(o.gender || '')) ? 'm' : ''
  c.age = kind === 'person' ? (ageOf(o.age, ctx, where + '.age') ?? 30) : null
  c.role = kind === 'person' ? enumOf(o.role, ROLES, 'none', ctx, where + '.role') : 'none'
  c.color = colorOf(o.color, {}, kind === 'person' ? pickOf(ctx.rng, SHIRTS) : ANIMAL_COLORS[kind], ctx, where + '.color')
  return looks(o, c, ctx, where)
}

// ---------- lines and choices ----------

function slotsOk(text, ctx, where) {
  return text.replace(/\{(\w+)\}/g, (m, k) => {
    if (ctx.slots.has(k)) return m
    ctx.warn(where + ': unknown slot {' + k + '} removed')
    return ''
  })
}
function lineText(v, ctx, where) {
  const s = str(v, 220, '', ctx.warn, where)
  return s ? slotsOk(s, ctx, where) : ''
}
function whoOf(v, ctx, where) {
  const w = v == null ? '' : String(v).trim()
  if (w === '' || w === 'hero' || w === 'guide' || w === 'you' || ctx.castKeys.includes(w)) return w
  ctx.warn(where + ': unknown speaker "' + w.slice(0, 20) + '", used guide')
  return 'guide'
}
function oneLine(l, ctx, where) {
  if (typeof l === 'string') {
    const m = /^([a-zA-Z0-9_]{1,20}):\s*(.+)$/.exec(l)
    return m && (m[1] === 'hero' || m[1] === 'guide' || ctx.castKeys.includes(m[1])) ? { who: m[1], text: lineText(m[2], ctx, where), mood: 'talk' } : { who: '', text: lineText(l, ctx, where), mood: 'talk' }
  }
  if (Array.isArray(l)) {
    const who = whoOf(l[0], ctx, where)
    if (who === 'you') { const replies = l.slice(1, 4).map((x) => lineText(x, ctx, where)).filter(Boolean); return replies.length ? { who, replies } : null }
    const mood = l[2] == null ? 'talk' : MOODS.includes(l[2]) ? l[2] : (ctx.warn(where + ': mood "' + String(l[2]).slice(0, 12) + '" is unknown, used talk'), 'talk')
    return { who, text: lineText(l[1], ctx, where), mood }
  }
  if (isObj(l) && l.ask != null) {
    const a = option(l.a, ctx, where + '.a'), wrong = arr(l.wrong).map((x) => option(x, ctx, where)).filter(Boolean)
    if (!a || !wrong.length) { ctx.warn(where + ': a scene question needs a and wrong, skipped'); return null }
    return { who: whoOf(l.who || 'guide', ctx, where), ask: lineText(l.ask, ctx, where), a, wrong: wrong.slice(0, 3), why: lineText(l.why, ctx, where) }
  }
  if (isObj(l)) return { who: whoOf(l.who, ctx, where), text: lineText(l.text, ctx, where), mood: MOODS.includes(l.mood) ? l.mood : 'talk' }
  ctx.warn(where + ': a line must be [who, text] or a string, skipped')
  return null
}
/** Scene lines: [who, text, mood], ['you', reply...], { who, ask, a, wrong, why }, 'guide: text'. */
export function normLines(v, ctx, where) {
  const list = typeof v === 'string' ? [v] : arr(v)
  if (list.length > 12) ctx.warn(where + ': more than 12 lines, cut')
  return list.slice(0, 12).map((l, i) => oneLine(l, ctx, where + '[' + i + ']')).filter((l) => l && (l.text || l.replies || l.ask))
}
function normChoice(v, ctx, where) {
  if (v == null) return null
  const o = Array.isArray(v) ? { options: v } : isObj(v) ? v : {}
  let opts = arr(o.options).map((x, i) => {
    const r = typeof x === 'string' ? { text: x } : isObj(x) ? x : null
    const op = r && option(r.text, ctx, where + '.options[' + i + ']')
    if (!op) return null
    const set = {}
    if (isObj(r.set)) Object.keys(r.set).slice(0, 4).forEach((k) => { const s = str(r.set[k], 30, ''); if (s && /^\w{1,20}$/.test(k)) set[k] = s })
    return { text: op.text, pic: op.pic, reply: r.reply ? lineText(r.reply, ctx, where) : '', trait: str(r.trait, 24, '', ctx.warn, where + '.trait'), set, ok: r.ok !== false }
  }).filter(Boolean)
  if (opts.length > 3) { ctx.warn(where + ': more than 3 options, cut'); opts = opts.slice(0, 3) }
  if (opts.length < 2) { ctx.warn(where + ': a choice needs 2 or 3 options, skipped'); return null }
  if (!opts.some((x) => x.ok)) { ctx.warn(where + ': every option has ok: false, the first is ok'); opts[0].ok = true }
  return { say: lineText(o.say || o.q, ctx, where + '.say'), options: opts }
}
function scanSlots(raw) {
  const keys = new Set(['name', 'friend', 'toy'])
  arr(raw.chapters).forEach((c) => {
    const ch = isObj(c) && c.choice
    arr(isObj(ch) ? ch.options : ch).forEach((o) => { if (isObj(o) && isObj(o.set)) Object.keys(o.set).forEach((k) => keys.add(k)) })
  })
  return keys
}

import { normChapters, defaultsOf, useChoice, examCtx } from './genre-app-theme-ch.js'
useChoice(normChoice)
export { normChapters, defaultsOf }

/** Never throws. Returns { theme, warnings }. */
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (m) => { if (warnings.length < 80) warnings.push(String(m)) }
  try { return { theme: build(isObj(raw) ? raw : (raw != null && warn('theme must be an object'), {}), warn), warnings } } catch (e) {
    warn('theme check failed: ' + (e && e.message ? e.message : e))
    return { theme: build({}, () => {}), warnings }
  }
}

function build(t, warn) {
  const title0 = str(t.title, 60, '', warn, 'title')
  const seed = Number.isInteger(t.seed) ? t.seed >>> 0 : hashStr(title0 || JSON.stringify(t).slice(0, 400))
  if (t.seed != null && !Number.isInteger(t.seed)) warn('seed must be an integer, used a hash of the title')
  const ctx = { warn, rng: mulberry(seed), slots: scanSlots(t), castKeys: [] }
  let lang = t.lang == null ? null : String(t.lang).toLowerCase()
  if (lang && !LANGS.includes(lang)) { const g = guessLang(textsOf(t, [], 0).join(' ')); warn('lang "' + lang.slice(0, 8) + '" is unknown, guessed ' + g); lang = g }
  if (!lang) { lang = guessLang(textsOf(t, [], 0).join(' ')); warn('lang missing, guessed ' + lang) }
  const tt = makeT(lang, isObj(t.say) ? t.say : null)
  const audience = enumOf(t.audience, AUDIENCES, t.kids === true ? 'kids' : 'all', ctx, 'audience')
  const d = defaultsOf(audience, ctx.rng)
  const look = enumOf(t.look, LOOK_NAMES, d.look, ctx, 'look')
  const cast = {}
  const castRaw = isObj(t.cast) ? t.cast : {}
  if (t.cast != null && !isObj(t.cast)) warn('cast must be an object of characters')
  Object.keys(castRaw).slice(0, LIMITS.cast).forEach((k) => { if (/^\w{1,20}$/.test(k) && k !== 'hero' && k !== 'guide' && k !== 'you') cast[k] = normChar(castRaw[k], k, ctx, pickOf(ctx.rng, GUIDE_ANIMALS)) })
  if (Object.keys(castRaw).length > LIMITS.cast) warn('cast has more than 4 characters, cut')
  ctx.castKeys = Object.keys(cast)
  const guide = normChar(t.guide, 'guide', ctx, d.person ? 'person' : d.animal)
  const hero = t.hero == null ? Object.assign({}, guide, { key: 'hero' }) : normChar(t.hero, 'hero', ctx, 'person')
  if (!hero.name) hero.name = guide.name || tt('you')
  if (!guide.name) guide.name = hero.name
  ctx.slots.add('name')
  const base = { lang, t: tt, look, audience, kids: audience === 'kids', seed, cast: Object.values(cast), say: isObj(t.say) ? t.say : null, kkText: /[әғқңөұүһі]/i.test(JSON.stringify(t.chapters || '')) }
  const life = lifeOf(t.life, arr(t.chapters).some((c) => isObj(c) && c.events != null), Object.assign({}, ctx, base))
  const words = normWords(t.words, Object.assign({}, ctx, base), 'words')
  const out = { lang, title: title0, tagline: '', audience, look, seed, kids: audience === 'kids', hero, guide, cast, words, heroIsGuide: t.hero == null }
  Object.assign(out, topFields(t, ctx, d, look, tt))
  out.chapters = normChapters(t, Object.assign({}, ctx, base, { words, hero, allWords: words, life }), out)
  out.life = life
  out.exam = t.exam ? examOf(t.exam, out.chapters, examCtx(Object.assign({}, ctx, base)), 'exam', true) : null
  out.klass = classOf(t.class, Object.assign({}, ctx, base))
  out.home = enumOf(t.home, HOMES, homeOf(out), ctx, 'home')
  out.rewards = enumOf(t.rewards, ['chest', 'page'], out.chapters.some((c) => c.words.length) && audience !== 'kids' ? 'page' : 'chest', ctx, 'rewards')
  storyOf(t, out, ctx, tt)
  if (!out.title) out.title = (out.story.goal.split(/[.!?]/)[0] || tt('title')).slice(0, 60)
  if (!out.tagline) out.tagline = out.story.goal
  out.album = albumOf(t.album, ctx, tt, out)
  out.art = artOf(t.art, ctx)
  return out
}

function topFields(t, ctx, d, look, tt) {
  return {
    tagline: str(t.tagline, 120, '', ctx.warn, 'tagline'),
    accent: isHex(t.accent) ? String(t.accent).toLowerCase() : (t.accent != null && ctx.warn('accent must be #rrggbb, used the look colour'), ''),
    font: enumOf(t.font, FONTS, d.font, ctx, 'font'),
    nodes: enumOf(t.nodes, NODE_KINDS, NODE_KINDS[Math.floor(ctx.rng() * 3)], ctx, 'nodes'),
    music: enumOf(t.music, MUSIC, look === 'night' ? 'space' : d.music, ctx, 'music'),
    say: isObj(t.say) ? t.say : {},
  }
}
function homeOf(th) {
  const ages = new Set(th.chapters.map((c) => c.age).filter((a) => a != null))
  if (ages.size >= 3) return 'ages'
  if (Object.values(th.cast).filter((c) => c.letter || c.group).length >= 2) return 'homes'
  return 'cover'
}
function storyOf(t, out, ctx, tt) {
  const s = isObj(t.story) ? t.story : {}
  if (t.story != null && !isObj(t.story)) ctx.warn('story must be an object')
  const goal = str(s.goal, 200, '', ctx.warn, 'story.goal') || out.tagline
  if (!goal) ctx.warn('story.goal missing')
  let finale = normLines(s.finale, ctx, 'story.finale')
  if (!finale.length) { ctx.warn('story.finale missing'); finale = [{ who: 'guide', text: tt('finaleLine'), mood: 'party' }] }
  const th = isObj(s.thread) ? s.thread : null
  const first = out.chapters[0] && out.chapters[0].reward
  const thread = th ? { pic: picOf(th.pic, ctx, 'story.thread') || (first ? first.pic : 'star'), name: str(th.name, 40, '', ctx.warn, 'story.thread.name') || (first ? first.name : '') }
    : { pic: first ? first.pic : 'star', name: first ? first.name : '' }
  out.story = { goal, stakes: str(s.stakes, 200, '', ctx.warn, 'story.stakes'), thread, finale }
}
function albumOf(v, ctx, tt, out) {
  const o = isObj(v) ? v : typeof v === 'string' ? { name: v } : {}
  const page = out.rewards === 'page'
  return { name: str(o.name, 30, '', ctx.warn, 'album.name') || tt('album'), item: str(o.item, 20, '', ctx.warn, 'album.item') || (page ? tt('pageOf', { n: '' }).trim() : tt('sticker')) }
}
function artOf(v, ctx) {
  if (v == null) return null
  if (!isObj(v)) { ctx.warn('art must be an object, ignored'); return null }
  const ok = (p) => typeof p === 'string' && /^assets\/[\w./-]{1,120}\.(webp|png|jpe?g)$/i.test(p) && !p.includes('..')
  const one = (p, where) => (p == null ? '' : ok(p) ? p : (ctx.warn('art file failed: ' + where + ' must be assets/...webp|png|jpg'), ''))
  const hero = isObj(v.hero) ? Object.fromEntries(Object.keys(v.hero).filter((k) => ['idle', 'happy', 'sad'].includes(k)).map((k) => [k, one(v.hero[k], 'art.hero.' + k)]).filter((x) => x[1])) : {}
  return { cover: one(v.cover, 'art.cover'), chapters: arr(v.chapters).map((p, i) => one(p, 'art.chapters[' + i + ']')), rewards: arr(v.rewards).map((p, i) => one(p, 'art.rewards[' + i + ']')), hero }
}

/** Signature of the look for the diversity test (section 15). */
export function signature(theme) {
  return { look: theme.look, font: theme.font, home: theme.home, nodes: theme.nodes, guide: theme.guide.kind + ':' + theme.guide.role, places: theme.chapters.map((c) => c.place).join(',') }
}
export { quick, normLesson, CH_ORDER, PLACE_ALIAS, COLOR_ALIAS, PLACES_BY, enumOf, ageOf, pickOf, picId }
