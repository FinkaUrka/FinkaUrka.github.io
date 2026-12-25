// Big portrait of the open kit: L.portrait(x, y, 'мальчик с растрёпанными волосами', { h: 600, hand: true }) for dating, talking, quiz
// and caring games. One face with living eyes, brows, a mouth and a blush, drawn on canvas in soft colours.
//   .mood('idle' | 'happy' | 'shy' | 'love' | 'wow' | 'sad' | 'angry' | 'wink' | 'talk'), .blush(0..1), .look(x, y) eyes -1..1, .bounce(),
//   .zone(px, py) -> 'forehead' | 'cheekL' | 'cheekR' | 'lips' | 'nose' | 'hair' | 'hand' | null, .at('lips') -> { x, y }, .say(text)
import { personOf } from './open-people.js'
import { figureOf, pictureOf, aspectOf, canvas } from './open-art.js'
import { HATS } from './open-costume.js'
import { shade, tint } from './genre-app-look.js'
import { mix } from './open-places.js'
import { gap } from './open-cast.js'

const W = 400, H = 520
const P = (d) => new Path2D(d)
const FACE = P('M86 200C86 112 134 70 200 70C266 70 314 112 314 200C314 262 288 314 242 340Q200 362 158 340C112 314 86 262 86 200Z')
const CAP = {
  short: P('M78 232C60 120 118 40 204 40C298 38 342 122 322 232C318 200 308 178 294 160C286 176 274 187 258 191C265 175 265 160 259 146C240 173 212 187 180 187C189 175 193 163 193 150C166 179 136 189 110 189C94 202 84 216 78 232Z'),
  parted: P('M76 244C54 120 112 38 202 38C292 38 346 120 324 244C320 206 300 150 222 112C196 158 130 176 96 190C84 206 78 226 76 244Z'),
}
const TUFTS = P('M96 108C76 86 78 66 92 56C92 72 104 80 118 82C112 58 124 34 146 26C142 44 152 54 166 56C172 32 198 14 222 18C212 30 214 42 222 50C242 32 272 34 284 48C272 52 268 62 270 72C294 70 314 88 318 110C300 100 286 102 278 112C220 84 150 84 96 108Z')
const LONG = P('M74 190C60 90 120 34 200 34C280 34 340 90 326 190C330 270 350 330 342 404C336 440 300 446 278 430L122 430C100 446 64 440 58 404C50 330 70 270 74 190Z')
const ZONES = { forehead: [200, 128, 74, 34], nose: [200, 260, 20, 18], cheekL: [124, 282, 40, 36], cheekR: [276, 282, 40, 36], lips: [200, 308, 40, 26], hand: [336, 438, 46, 54], hair: [200, 66, 130, 46] }

const oval = (x, cx, cy, a, b) => { x.beginPath(); x.ellipse(cx, cy, a, b, 0, 0, 7); x.fill() }
const line = (x, d, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.stroke(P(d)) }
const soft = (x, cx, cy, r, col, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2) }

function back(x, s, hair, dark) {
  x.fillStyle = dark
  if (s.hair === 'long') x.fill(LONG)
  if (s.hair === 'ponytail') { x.beginPath(); x.ellipse(322, 170, 44, 110, -0.5, 0, 7); x.fill() }
  if (s.hair === 'bun') { x.fillStyle = hair; oval(x, 200, 34, 50, 44) }
  if (s.hair === 'braids') for (const k of [-1, 1]) for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? hair : dark; oval(x, 200 + k * (126 + i * 3), 262 + i * 34, 25 - i * 2.4, 22) }
  if (s.hair === 'curly') for (const [a, b, r] of [[84, 160, 44], [316, 160, 44], [78, 214, 34], [322, 214, 34]]) oval(x, a, b, r, r)
}
function body(x, s, skin) {
  const col = s.color || '#5aa0d8', dark = shade(col, 0.16)
  x.fillStyle = shade(skin, 0.1); x.beginPath(); x.roundRect(164, 316, 72, 96, 26); x.fill()
  const g = x.createLinearGradient(0, 380, 0, 520); g.addColorStop(0, tint(col, 0.12)); g.addColorStop(1, dark)
  x.fillStyle = g; x.fill(P('M44 520C46 440 78 406 158 388Q200 426 242 388C322 406 354 440 356 520Z'))
  if (s.outfit === 'hoodie') { x.fillStyle = dark; x.fill(P('M140 394C120 420 150 452 200 454C250 452 280 420 260 394C250 420 226 434 200 434C174 434 150 420 140 394Z')); line(x, 'M180 452V492M220 452V486', '#ffffff', 6) } else if (s.outfit === 'suit' || s.outfit === 'uniform' || s.outfit === 'shirt') { x.fillStyle = '#ffffff'; x.fill(P('M158 388L200 430L242 388L256 404L206 462L200 452L194 462L144 404Z')); if (s.outfit === 'suit') { x.fillStyle = '#c9483f'; x.fill(P('M190 436h20l8 70-18 14-18-14Z')) } } else { x.fillStyle = dark; x.fill(P('M154 389Q200 434 246 389L254 398Q200 450 146 398Z')) }
  // the shadow of the head on the neck
  x.save(); x.beginPath(); x.roundRect(164, 316, 72, 80, 26); x.clip(); x.fillStyle = mix(skin, '#8a3a4a', 0.28); oval(x, 200, 326, 64, 36); x.restore()
}
function eye(x, cx, st, S) {
  const k = cx < 200 ? -1 : 1, m = st.mood, cy = 228, closed = m === 'happy' || m === 'love' || st.shut || (m === 'wink' && k > 0)
  if (closed) return line(x, 'M' + (cx - 25) + ' ' + (cy + (m === 'happy' || m === 'love' || m === 'wink' ? 8 : 2)) + 'Q' + cx + ' ' + (cy + (m === 'happy' || m === 'love' || m === 'wink' ? -20 : 18)) + ' ' + (cx + 25) + ' ' + (cy + (m === 'happy' || m === 'love' || m === 'wink' ? 8 : 2)), S.lash, 8)
  const rx = 27 * S.eye, ry = (m === 'wow' ? 36 : m === 'shy' ? 28 : 33) * S.eye, ix = cx + st.lx * 9, iy = cy + 2 + st.ly * 7, ir = (m === 'wow' ? 16 : 20) * S.eye
  x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fillStyle = '#ffffff'; x.fill(); x.clip()
  const g = x.createLinearGradient(0, iy - ir, 0, iy + ir); g.addColorStop(0, shade(S.iris, 0.35)); g.addColorStop(1, tint(S.iris, 0.3))
  x.fillStyle = g; oval(x, ix, iy, ir, ir * 1.1); x.fillStyle = '#1d1426'; oval(x, ix, iy, ir * 0.5, ir * 0.56)
  x.fillStyle = '#ffffff'; oval(x, ix + 7, iy - 9, 6.5, 7); x.globalAlpha = 0.75; oval(x, ix - 7, iy + 9, 3.6, 3.6); x.globalAlpha = 0.16; x.fillStyle = '#3a2050'; x.fillRect(cx - 40, cy - ry - 2, 80, 13)
  if (m === 'sad') { x.globalAlpha = 0.85; x.fillStyle = '#bfe6ff'; oval(x, cx, cy + ry - 3, rx * 0.8, 6) }
  x.restore()
  line(x, 'M' + (cx - rx - 1) + ' ' + (cy - 6) + 'C' + (cx - rx * 0.7) + ' ' + (cy - ry - 7) + ' ' + (cx + rx * 0.7) + ' ' + (cy - ry - 7) + ' ' + (cx + rx + 1) + ' ' + (cy - 6), S.lash, 7)
  if (S.she) line(x, 'M' + (cx + k * rx) + ' ' + (cy - 8) + 'l' + k * 12 + ' -9M' + (cx + k * (rx - 6)) + ' ' + (cy - 19) + 'l' + k * 10 + ' -11', S.lash, 5)
}
function brow(x, cx, st, S) {
  const k = cx < 200 ? -1 : 1, m = st.mood, y = 176 - (m === 'wow' ? 12 : m === 'happy' ? 6 : 0), inn = m === 'angry' ? 13 : m === 'sad' || m === 'shy' ? -10 : 0, out = m === 'angry' ? -6 : m === 'sad' || m === 'shy' ? 6 : 2
  line(x, 'M' + (cx + k * 26) + ' ' + (y + out) + 'Q' + cx + ' ' + (y - 12) + ' ' + (cx - k * 24) + ' ' + (y + inn), S.brow, S.she ? 6.5 : 9)
}
function mouth(x, st) {
  const m = st.mood, c = '#8c2440'
  if (m === 'happy' || m === 'talk' || m === 'wink') {
    const d = m === 'talk' ? 20 + 8 * st.jaw : 38, w = m === 'talk' ? 20 : 34, q = P('M' + (200 - w) + ' 294Q200 ' + (m === 'talk' ? 288 : 302) + ' ' + (200 + w) + ' 294Q' + (200 + w * 0.8) + ' ' + (294 + d) + ' 200 ' + (294 + d) + 'Q' + (200 - w * 0.8) + ' ' + (294 + d) + ' ' + (200 - w) + ' 294Z')
    x.save(); x.fillStyle = '#7a1c36'; x.fill(q); x.clip(q); x.fillStyle = '#ffffff'; x.fillRect(150, 284, 100, 17); x.fillStyle = '#ff7f95'; oval(x, 200, 294 + d, w * 0.62, 13); x.restore()
    return
  }
  if (m === 'wow') { x.fillStyle = '#7a1c36'; oval(x, 200, 308, 15, 19); x.fillStyle = '#ff7f95'; oval(x, 200, 318, 9, 8); return }
  line(x, m === 'sad' ? 'M176 314Q200 294 224 314' : m === 'angry' ? 'M176 310Q200 300 224 308' : m === 'shy' ? 'M180 304Q190 312 200 304Q210 296 220 304' : m === 'love' ? 'M178 300Q200 324 222 300' : 'M174 298Q200 322 226 298', c, 6)
}
function hand(x, skin) {
  x.save(); x.translate(336, 446); x.rotate(0.16)
  const dark = mix(skin, '#8a3a4a', 0.3), finger = (a, b, r, len) => { x.save(); x.translate(a, b); x.rotate(r); x.fillStyle = skin; x.strokeStyle = dark; x.lineWidth = 3; x.beginPath(); x.roundRect(-9, -len, 18, len + 12, 9); x.fill(); x.stroke(); x.restore() }
  finger(-24, -18, -0.26, 34); finger(-8, -26, -0.08, 42); finger(9, -26, 0.08, 40); finger(25, -18, 0.26, 32); finger(-31, 12, -1.0, 28)
  x.fillStyle = skin; x.strokeStyle = dark; x.lineWidth = 3; x.beginPath(); x.roundRect(-34, -26, 68, 64, 26); x.fill()
  line(x, 'M-34 18Q-34 38 -10 38H12Q34 38 34 12V-10', dark, 3); line(x, 'M-12 4Q4 14 20 0', dark, 3)
  x.restore()
}

/** Draw one state. st: { mood, blush, lx, ly, shut, jaw }. */
export function paintPortrait(x, spec, st, o) {
  const s = Object.assign({ hair: 'short', hairColor: '#5a3a24' }, spec), skin = spec.skin || '#ffd9c2', hair = s.hairColor, dark = shade(hair, 0.24), she = ['long', 'bun', 'braids', 'ponytail'].includes(s.hair) || s.outfit === 'dress'
  const S = { she, eye: s.age < 14 ? 1.1 : 1, iris: s.eyes || (she ? '#3f8fd0' : '#7a4a22'), lash: mix(hair, '#20142a', 0.75), brow: shade(hair, 0.12) }
  if (s.hair !== 'none') back(x, s, hair, dark)
  body(x, s, skin)
  for (const k of [-1, 1]) { x.fillStyle = skin; oval(x, 200 + k * 114, 230, 21, 29); x.fillStyle = mix(skin, '#c9506a', 0.22 + 0.4 * st.blush); oval(x, 200 + k * 116, 232, 11, 18) }
  const g = x.createLinearGradient(0, 80, 0, 350); g.addColorStop(0, tint(skin, 0.25)); g.addColorStop(1, mix(skin, '#f08a80', 0.16 + 0.16 * st.blush)); x.fillStyle = g; x.fill(FACE)
  x.save(); x.clip(FACE)
  const cap = s.hair === 'none' || s.hair === 'curly' ? null : she ? CAP.parted : CAP.short
  if (cap) { x.save(); x.translate(0, 12); x.fillStyle = mix(skin, '#a8484a', 0.26); x.fill(cap); x.restore() }
  soft(x, 124, 284, 52, '#ff5f7d', 0.2 + 0.62 * st.blush); soft(x, 276, 284, 52, '#ff5f7d', 0.2 + 0.62 * st.blush)
  if (st.blush > 0.45) for (const c of [124, 276]) line(x, 'M' + (c - 16) + ' 288l8 -13M' + (c - 1) + ' 288l8 -13M' + (c + 14) + ' 288l8 -13', 'rgba(214,60,92,' + (st.blush * 0.7).toFixed(2) + ')', 3.4)
  if (st.blush > 0.8) soft(x, 200, 260, 70, '#ff5f7d', (st.blush - 0.8) * 2)
  x.restore()
  if (s.beard) { x.fillStyle = s.beard; x.fill(P('M84 232C96 268 116 282 150 280Q200 262 250 280C284 282 304 268 316 232C322 320 270 ' + (s.longBeard ? '450 200 452C130 450' : '384 200 386C130 384') + ' 78 320 84 232Z')) }
  line(x, 'M196 250Q206 262 194 266', mix(skin, '#a8484a', 0.5), 5)
  mouth(x, st)
  eye(x, 152, st, S); eye(x, 248, st, S)
  if (s.hair === 'curly') { x.fillStyle = hair; for (const [a, b, r] of [[104, 122, 42], [140, 84, 44], [186, 66, 46], [234, 68, 46], [276, 92, 42], [304, 130, 36], [160, 118, 34], [216, 108, 36], [258, 124, 30]]) oval(x, a, b, r, r) }
  if (cap) {
    const q = x.createLinearGradient(0, 30, 0, 220); q.addColorStop(0, tint(hair, 0.12)); q.addColorStop(1, shade(hair, 0.1)); x.fillStyle = q
    if (s.messy || s.hair === 'short') x.fill(TUFTS)
    x.fill(cap); line(x, 'M124 112Q160 66 222 66', 'rgba(255,255,255,.26)', 12)
  }
  brow(x, 152, st, S); brow(x, 248, st, S)
  if (s.glasses) { x.strokeStyle = '#2c2233'; x.lineWidth = 6; for (const c of [152, 248]) { x.beginPath(); x.roundRect(c - 40, 192, 80, 74, 30); x.stroke(); x.fillStyle = 'rgba(255,255,255,.14)'; x.fill() } line(x, 'M192 222Q200 216 208 222', '#2c2233', 6) }
  if (o && o.hat) x.drawImage(o.hat, 0, -140, 400, 400)
  if (o && o.hand) hand(x, skin)
}

const TOP = 70 // room over the head for a hat, in the units of the picture
let serial = 0
export function attachPortrait(scene, L) {
  /** (x, y) is the middle of the picture, h its height. The scene gets an image with the methods listed on top of this file. */
  L.portrait = (px, py, word, o) => {
    o = o || {}
    const fig = figureOf(word), who = personOf(word), pet = !who && fig && fig.pic ? fig.pic.id : null
    if (!who && !pet) gap('portrait', word, 'A child is shown. Describe the person, for example "boy with messy brown hair" or "old wizard".')
    const s = who || personOf('мальчик'), h = Math.round(o.h || 560), k = h / H, cv = canvas(W * k, (H + TOP) * k), c = cv.getContext('2d'), key = 'open:portrait:' + ++serial
    const st = { mood: 'idle', blush: 0.15, lx: 0, ly: 0, shut: false, jaw: 0 }, art = { hand: !!o.hand, hat: null, pet: null }
    let dirty = true, base = 'idle', until = 0, next = 1.6, tx = 0, ty = 0, sq = 0
    const tex = scene.textures.addCanvas(key, cv), im = scene.add.image(px, py, key).setOrigin(0.5, (TOP + H / 2) / (H + TOP))
    im.setData('noLight', true)
    const paint = () => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(k, 0, 0, k, 0, TOP * k)
      if (pet) paintPet(c, art.pet, aspectOf(pet), st); else paintPortrait(c, s, st, art)
      tex.refresh(); dirty = false
    }
    if (pet) pictureOf(pet).then((i) => { art.pet = i; dirty = true })
    else if (HATS[s.hat]) hatPicture(s).then((i) => { art.hat = i; dirty = true })
    const tick = (time, ms) => {
      const dt = Math.min(ms, 50) / 1000
      next -= dt
      if (next < 0) { st.shut = !st.shut; next = st.shut ? 0.12 : 1.8 + Math.random() * 3; dirty = true }
      if (until && time > until) { until = 0; st.mood = base; dirty = true }
      if (Math.abs(tx - st.lx) + Math.abs(ty - st.ly) > 0.03) { st.lx += (tx - st.lx) * Math.min(1, dt * 9); st.ly += (ty - st.ly) * Math.min(1, dt * 9); dirty = true }
      if (st.mood === 'talk') { const j = Math.round(Math.abs(Math.sin(time / 90)) * 3) / 3; if (j !== st.jaw) { st.jaw = j; dirty = true } }
      sq += (0 - sq) * Math.min(1, dt * 7)
      const breath = Math.sin(time / 900) * 0.004, size = im.size || 1
      im.setScale(size * (1 + sq * 0.05), size * (1 - sq * 0.05 + breath))
      if (dirty) paint()
    }
    scene.events.on('update', tick)
    im.once('destroy', () => { scene.events.off('update', tick); if (im.bubble) im.bubble.destroy(); if (scene.textures && scene.textures.exists(key)) scene.textures.remove(key) })
    const spot = (n) => { const z = ZONES[n] || ZONES.nose; return { x: im.x + (z[0] - W / 2) * k * im.scaleX, y: im.y + (z[1] - H / 2) * k * im.scaleY } }
    /** mood(name, ms): with ms the face goes back by itself. */
    im.mood = (m, ms) => { if (ms) until = scene.time.now + ms; else { base = m; until = 0 } if (st.mood !== m) { st.mood = m; dirty = true } return im }
    im.blush = (v) => { v = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20; if (v !== st.blush) { st.blush = v; dirty = true } return im }
    im.look = (a, b) => { tx = Math.max(-1, Math.min(1, a || 0)); ty = Math.max(-1, Math.min(1, b || 0)); return im }
    im.bounce = () => { sq = 1; return im }
    im.at = spot
    im.zone = (a, b) => {
      const ux = (a - im.x) / (k * im.scaleX) + W / 2, uy = (b - im.y) / (k * im.scaleY) + H / 2
      return ['hand', 'lips', 'nose', 'cheekL', 'cheekR', 'forehead', 'hair'].find((n) => (n !== 'hand' || art.hand) && ((ux - ZONES[n][0]) / (ZONES[n][2] + 8)) ** 2 + ((uy - ZONES[n][1]) / (ZONES[n][3] + 8)) ** 2 < 1) || null
    }
    im.say = (text, ms) => { im.figure = { top: (H / 2 + 24) * k }; L.bubble(im, String(text), ms || Math.min(4200, 1200 + String(text).length * 55)); return im }
    if (o.depth != null) im.setDepth(o.depth)
    paint()
    return im
  }
}
function paintPet(x, img, a, st) {
  if (!img) return
  const w = a >= 1 ? 370 : 370 * a, h = a >= 1 ? 370 / a : 370
  x.drawImage(img, 200 - w / 2, 250 - h / 2, w, h)
  if (st.blush > 0.2) { soft(x, 116, 300, 48, '#ff5f7d', st.blush * 0.7); soft(x, 284, 300, 48, '#ff5f7d', st.blush * 0.7) }
}
function hatPicture(s) {
  // The hat of the costume is drawn for a head of radius 19 round (60, cy): here the same head is 114 wide.
  const g = { r: 19, cy: 40, top: 21, w: 18, sh: 62, hip: 100, legs: 60 }, svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="26.7 -7.6 66.6 66.6">' + HATS[s.hat](g, s) + '</svg>'
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) })
}
