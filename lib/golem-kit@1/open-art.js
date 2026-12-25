// Figures and things of the open kit (open.js) on canvas: a word -> a ready sheet with named frames. People and mascots come from
// SVG (open-people.js), animals, cars and things from the picture family golem-open@1 (or open-things.js). Every figure looks to +x.
// Nothing here knows Phaser: open-cast.js makes textures from the sheets, open-hud.js puts the icons into the page.
import { personOf, figureSvg, BOX, FEET } from './open-people.js'
import { picOf, picById, isFigure, tokens, fold } from './open-words.js'
import { thingOf, thingSvg, gripOf } from './open-things.js'
import { shade, tint } from './genre-app-look.js'
import { siblingUrl } from './genre-app-files.js'

const picUrl = (id) => siblingUrl('golem-open@1', id + '.webp') // next to the kit, in an archive, inside a one-file page
const doc = globalThis.document
export const canvas = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

// ---------- pictures ----------
const loaded = new Map()
function image(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => { console.warn('[golem-kit] open: no picture ' + src.slice(0, 90)); ok(null) }; i.src = src }))
  return loaded.get(src)
}
const svgImage = (svg, w, h) => image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + Math.round(w) + '" height="' + Math.round(h) + '" ')))
/** The picture of a thing or an animal by its id: Promise<Image | null>. */
export const pictureOf = (id) => (picById(id) ? image(picUrl(id)) : image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(thingSvg(id))))
/** Width to height of a picture: known before it loads. */
export function aspectOf(id) { const p = picById(id); return p ? p.w / p.h : 1 }

// ---------- what a word means ----------
const MOODS = [[/(^|[^а-я])(зл(ой|ая|ые|ое|ого)|сердит|разъярен|angry|evil|mad|bravo)/, 'angry'], [/весел|счастлив|радостн|happy|smil|feliz/, 'happy'], [/грустн|печальн|плачущ|sad|triste/, 'sad']]
const moodOf = (s) => { const m = MOODS.find(([re]) => re.test(s)); return m ? m[1] : null }
const shared = new Map()
/**
 * { type: 'person', spec } | { type: 'pic', pic } (a whole animal, a car) | { type: 'mascot', pic, spec } (a head on a body) | null.
 * A person wins a tie: "повар с рыбой" is a cook, "кот-пират" is a cat.
 */
export function figureOf(raw) {
  const key = String(raw == null ? '' : raw)
  if (shared.has(key)) return shared.get(key)
  let person = personOf(key)
  const text = fold(key), words = tokens(key), pic = picOf(key, { figure: true }), mood = moodOf(text)
  const titled = /^(босс|главар|boss|chefe)/.test(words[person ? person.at : 0] || '') && words.length > 1 // "босс-гоблин": the title is not the figure
  const other = titled && personOf(words.filter((_, i) => i !== person.at).join(' '))
  if (other) person = other
  const at = pic && words.findIndex((w) => { const q = picOf(w, { figure: true }); return q && q.id === pic.id })
  let r = null
  // "мальчик с мечом", "knight with an axe": the thing goes into the hand
  const held = person && text.match(/(?:^|\s)(?:с|со|with|com)\s+(?:an?\s+|um\w*\s+)?(.+)$/), thing = held && !/волос|бород|очк|хвост|hair|beard|glasses|cabelo|barba|óculos/.test(held[1]) ? itemOf(held[1]) : null
  if (thing) person = Object.assign({}, person, { item: thing.id })
  const own = (i) => { const w = words.findIndex((q) => /^(с|со|with|com)$/.test(q)); return w < 0 || i < w } // «рыжий кот», "ginger cat", not "blonde with a cat"
  if (person && !(titled && !other && pic) && !(pic && at >= 0 && (at < person.at || (person.guess && own(at))))) r = { type: 'person', spec: mood ? Object.assign({}, person, { mood }) : person }
  else if (pic && pic.kind !== 'h') r = { type: 'pic', pic, mood }
  else if (pic) {
    // A person only guessed from a colour or a mood word ("fluffy brown bear") is not the body: the beast keeps its own (18.12.2026: a teen in a hoodie came out).
    const base = person && !person.guess ? person : { age: 10, outfit: 'tee', color: shade(pic.color, 0.12), pants: shade(pic.color, 0.45) }
    r = { type: 'mascot', pic, spec: Object.assign({}, base, { skin: tint(pic.color, 0.25), hat: undefined, beard: undefined, mood: mood || 'idle' }) }
  }
  shared.set(key, r)
  return r
}
/** { id } of a thing (a weapon, food, furniture...) for an icon or L.thing, or null. */
export function itemOf(raw) {
  const s = String(raw == null ? '' : raw).trim(), t = thingOf(s), p = picOf(s)
  if (!t) return p ? { id: p.id } : null
  return !p || t.score >= 99 || p.kind === 'h' || p.kind === 'y' || t.at === 0 ? { id: t.id } : { id: p.id }
}

// ---------- things in the hand: [grip x, grip y, turn, size to the height of the body, mirrored] ----------
const GRIP = {
  sword: [0.84, 0.16, 180, 0.56], axe: [0.76, 0.84, 8, 0.5, 1], wand: [0.12, 0.9, 0, 0.42], broom: [0.66, 0.42, 0, 0.72], bow: [0.72, 0.36, 42, 0.56], hammer: [0.86, 0.84, 0, 0.4, 1], pick: [0.88, 0.9, 0, 0.5, 1],
  spoon: [0.86, 0.86, 0, 0.36, 1], brush: [0.86, 0.12, 180, 0.38], boxing: [0.5, 0.6, 80, 0.3], magnifier: [0.86, 0.86, 0, 0.36, 1], mic: [0.16, 0.86, 0, 0.32], flag: [0.06, 0.94, 8, 0.5], lollipop: [0.9, 0.92, 0, 0.36, 1],
  umbrella: [0.5, 0.9, 0, 0.6], balloon: [0.26, 0.96, 0, 0.5], guitar: [0.66, 0.36, 0, 0.56], key: [0.82, 0.2, 180, 0.32], shield: [0.5, 0.5, 0, 0.42], flower: [0.5, 0.92, 0, 0.34], wrench: [0.84, 0.84, 0, 0.36, 1], watergun: [0.72, 0.72, 0, 0.42, 1],
  sprout: [0.5, 0.8, 0, 0.28], moneybag: [0.5, 0.14, 0, 0.36], briefcase: [0.5, 0.1, 0, 0.36], extinguisher: [0.5, 0.16, 0, 0.42], gift: [0.5, 0.6, 0, 0.3], book: [0.5, 0.6, 0, 0.28], pitchfork: [0.5, 0.7, 12, 0.86],
}
const GUNS = new Set(['pistol', 'rifle', 'shotgun', 'sniper', 'smg', 'laser', 'watergun'])
const BEHIND = new Set(['pitchfork', 'broom', 'umbrella', 'balloon']) // poles go behind the body: the face stays open
const BLADES = new Set(['sword', 'axe', 'hammer', 'pick', 'wand', 'broom', 'spoon', 'brush', 'wrench', 'pitchfork', 'umbrella', 'chefknife'])
function holdOf(id) {
  if (GRIP[id]) return GRIP[id]
  const g = gripOf(id)
  if (g) return [g.x, g.y, 0, id === 'pistol' ? 0.34 : id === 'smg' || id === 'laser' ? 0.4 : 0.62]
  return [0.5, 0.78, 0, 0.34]
}
function drawHeld(x, img, id, hand, body, swing) {
  const g = holdOf(id), asp = aspectOf(id), H = body * g[3] / Math.max(1, asp), W = H * asp
  x.save(); x.translate(hand.x, hand.y + (GUNS.has(id) ? 8 : 0)); x.rotate(((g[2] || 0) + (swing || 0)) * Math.PI / 180)
  if (g[4]) x.scale(-1, 1)
  x.drawImage(img, -g[0] * W, -g[1] * H, W, H); x.restore()
}

// ---------- sheets ----------
// Cell of a person in the units of the figure (feet on FEET); wide enough for a sword in a stretched hand.
const CELL = { x: -56, y: -62, w: 252, h: 264 }
const POSES = [
  ['idle', { step: 0 }], ['idle', { step: 0, squash: 0.985 }], ['walk', { arms: 'walkA', step: 1 }], ['walk', { step: 0, lift: 2 }], ['walk', { arms: 'walkB', step: -1 }], ['walk', { step: 0, lift: 2 }],
  ['attack', { arms: 'walkA', swing: -55 }], ['attack', { arms: 'attack', swing: 38, dx: 7 }], ['attack', { arms: 'attack', swing: 30, dx: 4 }], ['hurt', { mood: 'hurt', tilt: -9 }], ['happy', { mood: 'happy', lift: 5 }], ['happy', { mood: 'happy' }],
  ['sad', { mood: 'sad' }], ['angry', { mood: 'angry' }], ['talk', { mood: 'talk' }], ['talk', { mood: 'idle' }], ['wow', { mood: 'wow' }],
]
export const RATE = { idle: 2.4, walk: 8, attack: 9, hurt: 4, happy: 4, sad: 1, angry: 1, talk: 7, wow: 1, fly: 8 }
const LOOP = { idle: 1, walk: 1, happy: 1, talk: 1 }
export const loops = (name) => !!LOOP[name]
const COLS = 6

function layout(list, cw, ch) {
  const frames = {}, cells = list.map(([name], i) => { (frames[name] = frames[name] || []).push(i); return { x: (i % COLS) * cw, y: Math.floor(i / COLS) * ch } })
  return { frames, cells, cv: canvas(cw * Math.min(COLS, list.length), ch * Math.ceil(list.length / COLS)) }
}

/** Person or mascot. h is the height of the body in pixels of the game (hats and weapons go beyond it). */
function personSheet(fig, o) {
  const spec = Object.assign({}, fig.spec), item = o.item === undefined ? spec.item : o.item === null ? null : (itemOf(o.item) || {}).id
  delete spec.item
  const probe = figureSvg(spec, {}), mascot = fig.type === 'mascot', body = probe.height, k = o.h / body, cw = Math.ceil(CELL.w * k), ch = Math.ceil(CELL.h * k)
  const gun = GUNS.has(item), L = layout(POSES, cw, ch), x = L.cv.getContext('2d')
  const draw = async () => {
    const held = item ? await pictureOf(item) : null, head = mascot ? await pictureOf(fig.pic.id) : null
    const list = await Promise.all(POSES.map(([name, q]) => {
      const f = figureSvg(spec, { mood: q.mood || spec.mood, arms: gun ? 'attack' : q.arms, step: q.step, shadow: false, head: mascot ? false : undefined })
      return svgImage(f.svg, BOX.w * k, BOX.h * k).then((img) => ({ name, q, f, img }))
    }))
    list.forEach(({ name, q, f, img }, i) => {
      if (!img) return
      const c = L.cells[i]
      x.save(); x.beginPath(); x.rect(c.x, c.y, cw, ch); x.clip(); x.translate(c.x, c.y); x.scale(k, k); x.translate(-CELL.x, -CELL.y)
      x.translate(60 + (q.dx || 0), FEET - (q.lift || 0)); x.rotate((q.tilt || 0) * Math.PI / 180); x.scale(1, q.squash || 1); x.translate(-60, -FEET)
      const held1 = () => held && drawHeld(x, held, item, f.hand, body, BLADES.has(item) ? q.swing : 0)
      if (BEHIND.has(item)) held1()
      x.drawImage(img, BOX.x, BOX.y, BOX.w, BOX.h)
      if (head) { const r = f.head.r * 1.28, a = aspectOf(fig.pic.id), w = a >= 1 ? 2 * r : 2 * r * a, h = a >= 1 ? (2 * r) / a : 2 * r, b = f.head.y + f.head.r + 3; x.save(); x.translate(60, b); x.rotate((name === 'hurt' ? -10 : name === 'walk' ? (q.step || 0) * 3 : 0) * Math.PI / 180); x.drawImage(head, -w / 2, -h, w, h); x.restore() }
      if (!BEHIND.has(item)) held1()
      x.restore()
    })
  }
  return { w: cw, h: ch, ox: (60 - CELL.x) / CELL.w, oy: (FEET - CELL.y) / CELL.h, body: { w: Math.round(40 * k), h: Math.round(body * k) }, top: (FEET - probe.top) * k, frames: L.frames, canvas: L.cv, cells: L.cells, ready: draw(), item, person: true, hand: { x: (probe.hand.x - 60) * k, y: (probe.hand.y - FEET) * k } }
}

// Animals, birds, fish and cars are one picture: the motion is a hop, a tilt and a squash of the same picture.
const MOVES = {
  b: [['idle', {}], ['idle', { sy: 0.97, sx: 1.015 }], ['walk', { y: 0, r: -4 }], ['walk', { y: -0.07, r: 0, sy: 1.02 }], ['walk', { y: 0, r: 4 }], ['walk', { y: -0.05, r: 0 }]],
  v: [['idle', {}], ['walk', {}], ['walk', { y: -0.012, r: -0.5 }]],
  w: [['idle', { y: -0.05 }], ['idle', { y: 0.02, sy: 0.95 }], ['walk', { y: -0.1, r: 6, sy: 1.04 }], ['walk', { y: 0, r: 6, sy: 0.9 }]],
  s: [['idle', { r: -2 }], ['idle', { r: 3 }], ['walk', { r: -6, sx: 1.02 }], ['walk', { r: 0, sx: 0.96 }], ['walk', { r: 6, sx: 1.02 }], ['walk', { r: 0, sx: 0.96 }]],
}
const COMMON = [['attack', { r: -10, dx: -0.06 }], ['attack', { r: 14, dx: 0.14, sx: 1.06 }], ['attack', { r: 6, dx: 0.07 }], ['hurt', { r: -14, flash: 0.45, sy: 0.92 }], ['happy', { y: -0.14, sy: 1.05 }], ['happy', { sy: 0.94, sx: 1.04 }]]
const AIR = new Set(['plane', 'smallplane', 'helicopter', 'rocket', 'ufo', 'satellite', 'parachute'])
const LEFT = new Set(['b', 'w', 's', 'v']) // the family draws them looking to the left
const FRONT = new Set(['chick', 'owl', 'penguin', 'butterfly', 'bat', 'jellyfish', 'octopus', 'crab', 'spider', 'beetle', 'ladybug', 'frontchick', 'peacock', 'car2', 'bus2'])
function picSheet(fig, o) {
  const pic = fig.pic, a = pic.w / pic.h, long = Math.max(a, 1), H = o.fit ? o.h / long : o.h, W = H * a, pad = Math.max(W, H) * 0.24, cw = Math.ceil(W + pad * 2), ch = Math.ceil(H + pad * 1.5)
  const list = (MOVES[pic.kind] || MOVES.b).concat(COMMON), L = layout(list, cw, ch), x = L.cv.getContext('2d'), flip = LEFT.has(pic.kind) && !FRONT.has(pic.id), mid = pic.kind === 'w' || pic.kind === 's' ? 0.5 : 1
  const draw = async () => {
    const img = await pictureOf(pic.id)
    if (!img) return
    list.forEach(([, q], i) => {
      const c = L.cells[i]
      x.save(); x.beginPath(); x.rect(c.x, c.y, cw, ch); x.clip()
      x.translate(c.x + cw / 2 + (q.dx || 0) * W, c.y + pad + H * mid + (q.y || 0) * H); x.rotate(((q.r || 0) * Math.PI) / 180); x.scale((q.sx || 1) * (flip ? -1 : 1), q.sy || 1)
      x.drawImage(img, -W / 2, -H * mid, W, H)
      if (q.flash) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = q.flash; x.fillStyle = '#fff'; x.fillRect(-W, -H * 1.5, W * 2, H * 3) }
      x.restore()
    })
  }
  return { w: cw, h: ch, ox: 0.5, oy: (pad + H) / ch, body: { w: Math.round(W * 0.8), h: Math.round(H) }, top: H, frames: L.frames, canvas: L.cv, cells: L.cells, ready: draw(), flies: pic.kind === 'w' || pic.kind === 's' || AIR.has(pic.id), hand: { x: W * 0.4, y: -H * 0.5 } }
}

// Nobody in the kit fits the word: a plain silhouette with a question mark, so the agent sees the gap at once.
function unknownSheet(o) {
  const h = o.h, w = h * 0.6, cw = Math.ceil(w * 1.2), ch = Math.ceil(h * 1.1), L = layout([['idle']], cw, ch), x = L.cv.getContext('2d')
  x.translate(cw / 2, ch - 2); x.fillStyle = '#8b93a7'; x.beginPath(); x.arc(0, -h * 0.78, h * 0.2, 0, 7); x.fill(); x.beginPath(); x.roundRect(-w * 0.32, -h * 0.56, w * 0.64, h * 0.56, w * 0.2); x.fill()
  x.fillStyle = '#fff'; x.font = '900 ' + Math.round(h * 0.28) + 'px sans-serif'; x.textAlign = 'center'; x.fillText('?', 0, -h * 0.2)
  return { w: cw, h: ch, ox: 0.5, oy: (ch - 2) / ch, body: { w: Math.round(w * 0.6), h: Math.round(h) }, top: h, frames: L.frames, canvas: L.cv, cells: L.cells, ready: Promise.resolve(), unknown: true, hand: { x: 0, y: -h / 2 } }
}

// Height of a figure next to a person (1) when the game gives no h of its own.
const SIZE = { mouse: 0.24, rat: 0.28, hamster: 0.24, squirrel: 0.36, hedgehog: 0.28, rabbit: 0.42, cat: 0.5, blackcat: 0.5, dog: 0.56, poodle: 0.5, skunk: 0.42, otter: 0.42, badger: 0.42, beaver: 0.45, rooster: 0.48, chick: 0.24, crow: 0.34, pigeon: 0.3, bird: 0.28, parrot: 0.36, duck: 0.4, goose: 0.5, owl: 0.4, penguin: 0.5, turkey: 0.5, dodo: 0.5, lizard: 0.3, snake: 0.4, turtle: 0.36, crab: 0.32, lobster: 0.3, shrimp: 0.24, snail: 0.26, butterfly: 0.28, bug: 0.24, ant: 0.2, bee: 0.24, beetle: 0.22, ladybug: 0.2, cricket: 0.22, cockroach: 0.2, spider: 0.3, scorpion: 0.32, mosquito: 0.22, fly: 0.2, worm: 0.2, fish: 0.36, tropicalfish: 0.36, blowfish: 0.4, jellyfish: 0.5, octopus: 0.6, squid: 0.6, pig: 0.6, goat: 0.72, sheep: 0.66, ram: 0.68, bat: 0.34, horse: 1.15, cow: 1, ox: 1.05, camel: 1.3, giraffe: 1.9, elephant: 1.5, mammoth: 1.6, rhino: 1.2, hippo: 1.05, dino: 1.6, sauropod: 1.9, dragon: 1.6, whale: 1.3, shark: 0.9, car: 0.8, suv: 0.9, racecar: 0.6, taxi: 0.85, police: 0.85, ambulance: 1.15, firetruck: 1.2, bus: 1.3, minibus: 1.1, truck: 1.2, lorry: 1.3, tractor: 1.2, motorcycle: 0.72, train: 1.3, metro: 1.3, tram: 1.4, ship: 1.6, plane: 1.1, helicopter: 1.1, rocket: 1.4, skateboard: 0.2 }
/** The natural height for a word when a grown person is `unit` pixels tall. */
export const naturalHeight = (word, unit) => { const f = figureOf(word); return Math.round(unit * (f && f.type === 'pic' ? SIZE[f.pic.id] || 0.8 : f && f.spec && f.spec.age < 13 ? 0.82 : 1)) }

const sheets = new Map()
/** Sheet of a figure: { w, h, ox, oy, frames: { idle: [0, 1], ... }, cells, canvas, ready, body, top }. One per word, height and thing in the hand. */
export function sheetFor(word, o) {
  const h = Math.max(16, Math.min(700, Math.round((o && o.h) || 120))), item = o && o.item, key = JSON.stringify([word, h, item === undefined ? 0 : item])
  if (sheets.has(key)) return sheets.get(key)
  const fig = figureOf(word), q = { h, item, fit: !!(o && o.fit) }
  const s = !fig ? unknownSheet(q) : fig.type === 'pic' ? picSheet(fig, q) : personSheet(fig, q)
  s.key = 'open:' + key; s.fig = fig
  s.ready = s.ready.catch((e) => console.warn('[golem-kit] open: figure "' + word + '"', e))
  sheets.set(key, s)
  return s
}

// ---------- icons ----------
/** Draw a picture of any word into a square of a canvas. Returns the kind of the match: 'thing' | 'figure' | null. */
export async function drawIcon(x, word, size, o) {
  const s = String(word == null ? '' : word), it = itemOf(s), fig = figureOf(s)
  const put = (img, a, pad) => { const b = size * (1 - 2 * (pad || 0.03)), w = a >= 1 ? b : b * a, h = a >= 1 ? b / a : b; x.drawImage(img, (size - w) / 2, (size - h) / 2, w, h) }
  const person = fig && fig.type === 'person' && (!it || !picById(it.id) || personOf(s).at === 0)
  if (it && !person) { const img = await pictureOf(it.id); if (img) { put(img, aspectOf(it.id)); return 'thing' } }
  if (fig && fig.type === 'person') {
    const f = figureSvg(fig.spec, { shadow: false }), r = f.head.r * 1.5, cy = f.head.y - (f.head.r - 0) * 0.16, k = size / (2 * r), img = await svgImage(f.svg, BOX.w * k, BOX.h * k)
    if (img) { x.save(); x.beginPath(); x.arc(size / 2, size / 2, size / 2, 0, 7); x.clip(); if (o && o.disc !== false) { x.fillStyle = tint(fig.spec.color || '#86bdea', 0.55); x.fillRect(0, 0, size, size) } x.drawImage(img, (BOX.x - 60 + r) * k, (BOX.y - cy + r) * k, BOX.w * k, BOX.h * k); x.restore(); return 'figure' }
  }
  return drawEmoji(x, s, size, size) ? 'thing' : null
}
/** An emoji nobody drew: the system picture is better than a question mark. Returns false for words. */
export function drawEmoji(x, word, w, h) {
  const s = String(word).trim()
  if (!/^\p{Extended_Pictographic}/u.test(s) || /[\p{L}]/u.test(s)) return false
  x.font = Math.round(h * 0.82) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#222'; x.fillText(s, w / 2, h * 0.54)
  return true
}
export { isFigure, picById }
