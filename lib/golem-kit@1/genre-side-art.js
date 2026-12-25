/*
 * genre-side-art.js: персонажи движка genre-side.js на холсте в стиле темы: герой сбоку с кадрами (стоит, бежит,
 * прыжок, падение, подкат, удар, больно, лестница, присед; в бою со стрельбой оружие эпохи в руках), враги по виду
 * тела (слизь, зверь, жук, птица, рыба, робот, дрон, призрак, солдат, скелет, растение, мышь, крыса; колючим шипы на спине) и
 * босс (крупнее, корона или рога). toon толстая обводка и свет сверху, anime тонкая линия, minimal ровная заливка,
 * neon тёмное тело и светящийся контур; pixel и ретро тот же рисунок через Golem.look2d.pixelize (сетка и палитра),
 * у ретро ещё цвета спрайта L.retro.limit. Свои фигуры: px (строки и палитра, как Golem.px.sprite) и look.kit
 * (рисунок look2d hero enemy ship).
 *
 *   const A = makeChars(scene, L, T, ts)   // ts: клетка в точках игры
 *   A.hero -> { key, fw, fh, ay, frames: { idle: [0, 1], run: [...], ... } }; A.foe(k), A.boss() то же
 *   heroIcon(T, look, px) портрет героя для экрана (без Phaser)
 */
const G = () => globalThis.Golem
const PIX = (st) => st === 'pixel' || st === 'voxel' || st === '8bit' || st === '16bit' || st === '32bit'
export const styleOf = (T) => (T.style === 'lowpoly' ? 'toon' : PIX(T.style) ? 'pixel' : T.style)
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); c.getContext('2d', { willReadFrequently: true }); return c }
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)

// Кисть стиля: тело (заливка, свет, обводка), конечность (линия с обводкой), деталь, блик.
export function brush(x, s, st, ink) {
  const lw = st === 'toon' || st === 'pixel' ? Math.max(1.2, s * 0.05) : st === 'anime' ? Math.max(0.8, s * 0.025) : st === 'neon' ? Math.max(1, s * 0.035) : 0
  return {
    lw,
    body(path, col) {
      x.save(); path(x)
      if (st === 'neon') { x.fillStyle = mix(col, '#05030f', 0.7); x.fill(); x.shadowColor = col; x.shadowBlur = s * 0.12; x.lineWidth = lw; x.strokeStyle = col; x.stroke(); x.restore(); return }
      if (st === 'minimal') { x.fillStyle = mix(col, '#ffffff', 0.12); x.fill(); x.restore(); return }
      const g = x.createLinearGradient(0, -s * 0.6, 0, s * 0.6)
      g.addColorStop(0, mix(col, '#ffffff', 0.25)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.22))
      x.fillStyle = st === 'pixel' ? col : g; x.fill(); x.restore()
      if (lw) { x.save(); path(x); x.lineJoin = 'round'; x.lineWidth = lw; x.strokeStyle = ink; x.stroke(); x.restore() }
    },
    limb(pts, w, col) {
      x.save(); x.lineCap = x.lineJoin = 'round'
      const tr = () => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]) }
      if (st === 'neon') { tr(); x.lineWidth = w; x.strokeStyle = mix(col, '#05030f', 0.65); x.stroke(); x.shadowColor = col; x.shadowBlur = s * 0.1; x.lineWidth = Math.max(1, lw); tr(); x.strokeStyle = col; x.stroke(); x.restore(); return }
      if (lw) { tr(); x.lineWidth = w + lw * 2; x.strokeStyle = ink; x.stroke() }
      tr(); x.lineWidth = w; x.strokeStyle = col; x.stroke(); x.restore()
    },
    detail(path, col, a) { x.save(); x.globalAlpha = a == null ? 1 : a; path(x); x.fillStyle = st === 'neon' ? mix(col, '#ffffff', 0.3) : col; if (st === 'neon') { x.shadowColor = col; x.shadowBlur = s * 0.08 } x.fill(); x.restore() },
    line(path, col, w) { x.save(); path(x); x.lineCap = x.lineJoin = 'round'; x.lineWidth = w; x.strokeStyle = col; x.stroke(); x.restore() },
  }
}
export const P = {
  circle: (cx, cy, r) => (x) => { x.beginPath(); x.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2) },
  ell: (cx, cy, rx, ry, a) => (x) => { x.beginPath(); x.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), a || 0, 0, Math.PI * 2) },
  poly: (pts) => (x) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath() },
  rrect: (X, Y, w, h, r) => (x) => { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() },
}

// ---------- герой ----------
// Позы: наклон, ноги (угол бедра и сгиб колена, передняя и задняя), руки (плечо и локоть), подпрыгивание, присед.
const POSES = {
  idle: (i) => ({ lean: 0.04, lf: 0.08, lb: -0.08, kf: 0, kb: 0, af: 0.15, ab: -0.15, ef: 0.3, eb: 0.3, bob: i ? 0.02 : 0 }),
  run: (i) => { const a = Math.sin((i / 4) * Math.PI * 2), c = Math.cos((i / 4) * Math.PI * 2); return { lean: 0.18, lf: a * 0.75, lb: -a * 0.75, kf: Math.max(0, -a) * 0.9 + 0.15, kb: Math.max(0, a) * 0.9 + 0.15, af: -a * 0.9, ab: a * 0.9, ef: 0.9, eb: 0.9, bob: Math.abs(c) * -0.05 } },
  jump: () => ({ lean: 0.1, lf: 0.9, lb: 0.2, kf: 1.4, kb: 0.9, af: -2.3, ab: 1.1, ef: 0.4, eb: 0.6, bob: -0.04 }),
  fall: () => ({ lean: 0.02, lf: 0.45, lb: -0.35, kf: 0.5, kb: 0.3, af: -1.7, ab: -1.2, ef: 0.2, eb: 0.2, bob: 0 }),
  slide: () => ({ lean: -0.9, lf: 1.35, lb: 1.05, kf: 0.1, kb: 0.5, af: 1.4, ab: -0.6, ef: 0.2, eb: 0.4, bob: 0, drop: 0.45 }),
  attack: (i) => ({ lean: 0.22, lf: 0.55, lb: -0.45, kf: 0.3, kb: 0.2, af: i ? 1.75 : -2.4, ab: -0.4, ef: i ? 0.05 : 0.2, eb: 0.6, bob: 0, swing: i ? 1.6 : -0.5 }),
  hurt: () => ({ hurt: true, lean: -0.35, lf: 0.35, lb: -0.25, kf: 0.4, kb: 0.4, af: -2.2, ab: -2.6, ef: 0.3, eb: 0.3, bob: -0.02 }),
  climb: (i) => ({ lean: 0, lf: i ? 0.5 : 0.05, lb: i ? 0.05 : 0.5, kf: i ? 1.2 : 0.2, kb: i ? 0.2 : 1.2, af: i ? -2.9 : -2.4, ab: i ? -2.4 : -2.9, ef: 0.2, eb: 0.2, bob: 0, back: true }),
  crouch: () => ({ lean: 0.3, lf: 0.9, lb: -0.4, kf: 1.8, kb: 1.4, af: 1.2, ab: 0.6, ef: 0.6, eb: 0.6, bob: 0, drop: 0.32 }),
}
export const HERO_FRAMES = { idle: [0, 1], run: [2, 3, 4, 5], jump: [6], fall: [7], slide: [8], attack: [9, 10], hurt: [11], climb: [12, 13], crouch: [14] }
// Кадры листа с 3D-модели на кадры героя (FRAME_LIST): стоит, бег, прыжок, падение, подкат, удар, больно, лестница, присед.
const SIDE_SPRITE = [['idle', 0], ['idle', 2], ['run', 0], ['run', 1], ['run', 3], ['run', 4], ['run', 2], ['run', 5], ['run', 3], ['attack', 2], ['attack', 3], ['hurt', 0], ['walk', 0], ['walk', 3], ['idle', 1]]
// Враг и вожак: два кадра шага (лицом влево, как рисунок кодом).
const FOE_SPRITE = [['walk', 0], ['walk', 3]]
const FRAME_LIST = [['idle', 0], ['idle', 1], ['run', 0], ['run', 1], ['run', 2], ['run', 3], ['jump', 0], ['fall', 0], ['slide', 0], ['attack', 0], ['attack', 1], ['hurt', 0], ['climb', 0], ['climb', 1], ['crouch', 0]]

// Оружие в руке (направление a: угол предплечья), U рост клетки.
function drawWeapon(b, hx, hy, a, U, kind, ink, P0) {
  const dx = Math.sin(a), dy = Math.cos(a), at = (k) => [hx + dx * k * U, hy + dy * k * U]
  const steel = '#dfe6f0', wood = P0.wood || '#8a5a32'
  if (kind === 'sword' || kind === 'dagger') { const L0 = kind === 'sword' ? 0.62 : 0.32, [x1, y1] = at(L0); b.limb([hx, hy, x1, y1], U * 0.07, steel); b.limb([hx - dy * U * 0.1, hy + dx * U * 0.1, hx + dy * U * 0.1, hy - dx * U * 0.1], U * 0.05, P0.gold || '#e8c060') }
  else if (kind === 'axe' || kind === 'hammer') { const [x1, y1] = at(0.55); b.limb([hx - dx * U * 0.1, hy - dy * U * 0.1, x1, y1], U * 0.05, wood); const nx = -dy, ny = dx; if (kind === 'axe') b.body(P.poly([x1, y1, x1 + nx * U * 0.22 - dx * U * 0.05, y1 + ny * U * 0.22 - dy * U * 0.05, x1 + nx * U * 0.22 - dx * U * 0.28, y1 + ny * U * 0.22 - dy * U * 0.28, x1 - dx * U * 0.18, y1 - dy * U * 0.18]), steel); else b.body(P.poly([x1 + nx * U * 0.16, y1 + ny * U * 0.16, x1 + nx * U * 0.16 - dx * U * 0.2, y1 + ny * U * 0.16 - dy * U * 0.2, x1 - nx * U * 0.16 - dx * U * 0.2, y1 - ny * U * 0.16 - dy * U * 0.2, x1 - nx * U * 0.16, y1 - ny * U * 0.16]), '#9aa3b2') }
  else if (kind === 'spear' || kind === 'staff' || kind === 'wand') {
    const L0 = kind === 'wand' ? 0.35 : 0.85, [x1, y1] = at(L0), [x0, y0] = at(kind === 'wand' ? -0.05 : -0.3)
    b.limb([x0, y0, x1, y1], U * (kind === 'wand' ? 0.05 : 0.055), wood)
    if (kind === 'spear') b.body(P.poly([x1 + dx * U * 0.2, y1 + dy * U * 0.2, x1 - dy * U * 0.07, y1 + dx * U * 0.07, x1 + dy * U * 0.07, y1 - dx * U * 0.07]), steel)
    else b.body(P.circle(x1, y1, U * (kind === 'wand' ? 0.07 : 0.1)), P0.accent)
  } else if (kind === 'claws') for (const k of [-1, 0, 1]) { const [x1, y1] = at(0.25); b.limb([hx + k * dy * U * 0.05, hy - k * dx * U * 0.05, x1 + k * dy * U * 0.08, y1 - k * dx * U * 0.08], U * 0.03, steel) }
}
// Оружие эпохи для боя со стрельбой: держится двумя руками вперёд.
function drawGun(b, hx, hy, U, type, P0) {
  const wood = P0.wood || '#7b4f2c', dark = '#3a3f4a', glow = P0.accent
  const r = (x0, y0, w, h, c) => b.body(P.rrect(hx + x0 * U, hy + y0 * U, w * U, h * U, U * 0.03), c)
  if (type === 'bow' || type === 'crossbow') { b.line((x) => { x.beginPath(); x.arc(hx + 0.05 * U, hy, U * 0.32, -1.2, 1.2) }, wood, U * 0.06); b.line((x) => { x.beginPath(); x.moveTo(hx + 0.05 * U + Math.cos(-1.2) * U * 0.32, hy + Math.sin(-1.2) * U * 0.32); x.lineTo(hx + 0.05 * U + Math.cos(1.2) * U * 0.32, hy + Math.sin(1.2) * U * 0.32) }, '#f1dfb8', U * 0.02); if (type === 'crossbow') r(-0.1, -0.04, 0.55, 0.08, wood); return }
  if (type === 'staff') { b.limb([hx - 0.2 * U, hy + 0.1 * U, hx + 0.5 * U, hy - 0.08 * U], U * 0.05, wood); b.body(P.circle(hx + 0.55 * U, hy - 0.1 * U, U * 0.09), glow); return }
  if (type === 'musket' || type === 'harpoon') { r(-0.3, -0.03, 0.95, 0.07, type === 'musket' ? wood : '#8a9bb0'); r(0.1, -0.05, 0.6, 0.04, dark); if (type === 'harpoon') b.body(P.poly([hx + 0.7 * U, hy - 0.1 * U, hx + 0.88 * U, hy, hx + 0.7 * U, hy + 0.08 * U]), '#dfe6f0'); return }
  if (type === 'launcher') { r(-0.25, -0.1, 0.85, 0.16, '#5b6b4a'); r(0.55, -0.12, 0.1, 0.2, dark); return }
  const sci = type === 'laser' || type === 'blaster' || type === 'plasma'
  const len = type === 'pistol' ? 0.35 : type === 'shotgun' ? 0.7 : 0.6
  r(-0.12, -0.06, len, 0.12, sci ? '#c9d3e6' : dark)
  r(-0.05, 0.03, 0.1, 0.16, sci ? '#8a96ad' : '#2a2d35')
  if (sci) b.detail(P.rrect(hx + (len - 0.3) * U, hy - 0.03 * U, 0.16 * U, 0.05 * U, U * 0.02), glow)
  else if (type === 'rifle' || type === 'shotgun') r(-0.35, -0.03, 0.25, 0.1, wood)
}

function drawHead(b, x, hx, hy, U, look, st, ink, P0) {
  const R = U * 0.21, kind = look.kind, skin = kind === 'animal' ? look.color : kind === 'robot' ? mix(look.color, '#c9d1dc', 0.5) : look.skin || '#f1c39b'
  const hair = look.hair || '#4a2f22', h = look.helmet
  // Уши зверя и хвост рисует герой, здесь голова, лицо, причёска, шлем.
  if (kind === 'animal') {
    const e = look.ears || 'cat'
    if (e === 'bunny') { b.body(P.ell(hx - R * 0.3, hy - R * 1.5, R * 0.22, R * 0.75, -0.15), skin); b.body(P.ell(hx + R * 0.15, hy - R * 1.55, R * 0.22, R * 0.75, 0.1), skin) }
    else if (e === 'bear' || e === 'mouse') { const er = e === 'mouse' ? R * 0.5 : R * 0.32; b.body(P.circle(hx - R * 0.55, hy - R * 0.8, er), skin); b.body(P.circle(hx + R * 0.35, hy - R * 0.85, er), skin) }
    else { for (const k of [-0.55, 0.3]) b.body(P.poly([hx + k * R - R * 0.3, hy - R * 0.6, hx + k * R, hy - R * (e === 'fox' ? 1.55 : 1.35), hx + k * R + R * 0.3, hy - R * 0.55]), skin) }
  }
  if (kind === 'robot') { b.body(P.rrect(hx - R, hy - R, R * 2, R * 1.9, R * 0.35), skin); b.line((q) => { q.beginPath(); q.moveTo(hx, hy - R); q.lineTo(hx - R * 0.2, hy - R * 1.6) }, ink, U * 0.03); b.detail(P.circle(hx - R * 0.2, hy - R * 1.6, R * 0.18), P0.accent); b.detail(P.rrect(hx - R * 0.1, hy - R * 0.35, R * 1.05, R * 0.5, R * 0.2), P0.accent); return }
  b.body(P.circle(hx, hy, R), skin)
  if (kind === 'animal') { b.detail(P.ell(hx + R * 0.7, hy + R * 0.25, R * 0.45, R * 0.32), mix(skin, '#ffffff', 0.55)); b.detail(P.circle(hx + R * 1.05, hy + R * 0.12, R * 0.13), ink) }
  // Глаз смотрит вправо.
  b.detail(P.ell(hx + R * 0.42, hy - R * 0.08, R * 0.13, R * 0.2), st === 'neon' ? '#ffffff' : ink)
  if (st === 'anime' || st === 'toon') b.detail(P.circle(hx + R * 0.46, hy - R * 0.16, R * 0.05), '#ffffff')
  if (kind === 'animal') return
  if (h === 'none' || h === 'band' || h === 'mask' || h === 'crown' || h === 'horns') {
    b.body((q) => { q.beginPath(); q.arc(hx - R * 0.05, hy - R * 0.05, R * 1.04, Math.PI * 0.95, Math.PI * 2.05); q.lineTo(hx - R * 0.2, hy - R * 0.2); q.lineTo(hx - R * 0.95, hy + R * 0.35); q.closePath() }, hair)
  }
  const band = (col, y0, hh) => b.body(P.rrect(hx - R * 1.02, hy + y0 * R, R * 2.04, hh * R, R * 0.1), col)
  if (h === 'band') { band(look.accent || '#d8343c', -0.6, 0.32); b.limb([hx - R, hy - R * 0.45, hx - R * 1.7, hy - R * 0.1, hx - R * 2.1, hy + R * 0.3], U * 0.04, look.accent || '#d8343c') }
  if (h === 'mask') { band('#23202e', -0.1, 0.62); b.detail(P.ell(hx + R * 0.42, hy + R * 0.05, R * 0.18, R * 0.1), '#ffffff'); b.limb([hx - R, hy, hx - R * 1.8, hy + R * 0.4], U * 0.04, '#23202e') }
  if (h === 'cap') { b.body((q) => { q.beginPath(); q.arc(hx, hy - R * 0.1, R * 1.02, Math.PI, Math.PI * 2); q.lineTo(hx + R * 1.6, hy - R * 0.1); q.lineTo(hx + R * 1.6, hy + R * 0.05); q.lineTo(hx - R * 1.02, hy + R * 0.05); q.closePath() }, look.color) }
  if (h === 'hood') { b.body((q) => { q.beginPath(); q.arc(hx - R * 0.1, hy - R * 0.05, R * 1.22, Math.PI * 0.55, Math.PI * 2.05); q.lineTo(hx + R * 0.35, hy + R * 0.6); q.lineTo(hx + R * 0.3, hy - R * 0.55); q.quadraticCurveTo(hx - R * 0.5, hy - R * 0.6, hx - R * 0.55, hy + R); q.closePath() }, look.color) }
  if (h === 'knight') { b.body((q) => { q.beginPath(); q.arc(hx, hy, R * 1.12, Math.PI * 0.75, Math.PI * 2.25); q.closePath() }, '#c3ccd8'); b.detail(P.rrect(hx + R * 0.05, hy - R * 0.2, R * 1.05, R * 0.18, R * 0.05), ink); b.limb([hx - R * 0.2, hy - R * 1.1, hx - R * 0.9, hy - R * 1.7], U * 0.06, look.cape || '#c73a44') }
  if (h === 'space') { b.detail(P.circle(hx + R * 0.1, hy, R * 1.45), mix(P0.accent, '#ffffff', 0.5), 0.3); b.line((q) => { q.beginPath(); q.arc(hx + R * 0.1, hy, R * 1.45, 0, Math.PI * 2) }, '#e8eef8', U * 0.04); b.detail(P.ell(hx + R * 0.7, hy - R * 0.7, R * 0.25, R * 0.15, -0.6), '#ffffff', 0.8) }
  if (h === 'crown') b.body(P.poly([hx - R * 0.8, hy - R * 0.7, hx - R * 0.8, hy - R * 1.5, hx - R * 0.4, hy - R * 1.05, hx, hy - R * 1.6, hx + R * 0.4, hy - R * 1.05, hx + R * 0.8, hy - R * 1.5, hx + R * 0.8, hy - R * 0.7]), P0.gold || '#ffd23f')
  if (h === 'horns') { b.body((q) => { q.beginPath(); q.arc(hx, hy - R * 0.1, R * 1.05, Math.PI, Math.PI * 2); q.closePath() }, '#9aa3b2'); for (const k of [-1, 1]) b.body(P.poly([hx + k * R * 0.8, hy - R * 0.5, hx + k * R * 1.5, hy - R * 1.6, hx + k * R * 1.05, hy - R * 0.3]), '#f3ead8') }
  if (h === 'witch') { b.body(P.poly([hx - R * 1.6, hy - R * 0.55, hx + R * 1.6, hy - R * 0.55, hx + R * 0.7, hy - R * 0.8, hx - R * 0.4, hy - R * 2.6, hx - R * 0.6, hy - R * 0.8]), look.color); b.detail(P.rrect(hx - R * 0.65, hy - R * 0.95, R * 1.3, R * 0.22, 1), P0.gold || '#ffd23f') }
}

// Человечек сбоку: ноги в (cx, fy), U клетка (рост 1.4 U). gun: тип оружия в руках.
function drawChar(x, cx, fy, U, pose, look, st, P0, gun, melee) {
  const ink = P0.ink, b = brush(x, U, st, ink), kind = look.kind || 'human'
  const out = kind === 'animal' ? look.accent || shade(look.color, -0.25) : kind === 'robot' ? look.color : look.color
  const skin = kind === 'animal' ? look.color : kind === 'robot' ? mix(look.color, '#c9d1dc', 0.5) : look.skin || '#f1c39b'
  const pants = kind === 'robot' ? shade(look.color, -0.3) : shade(out, -0.38), boots = kind === 'robot' ? '#3a3f4a' : '#3a2a22'
  if (kind === 'blob') return drawBlob(b, x, cx, fy, U, pose, look, P0)
  const drop = (pose.drop || 0) * U, hip = [cx, fy - 0.52 * U + drop + pose.bob * U], sl = Math.sin(pose.lean), cl = Math.cos(pose.lean)
  const sh = [hip[0] + sl * 0.42 * U, hip[1] - cl * 0.42 * U], head = [sh[0] + sl * 0.26 * U + 0.03 * U, sh[1] - cl * 0.26 * U]
  const leg = (a, k) => { const kn = [hip[0] + Math.sin(a) * 0.27 * U, hip[1] + Math.cos(a) * 0.27 * U], ft = [kn[0] + Math.sin(a - k) * 0.27 * U, kn[1] + Math.cos(a - k) * 0.27 * U]; return [kn, ft] }
  const arm = (a, e) => { const el = [sh[0] + Math.sin(a) * 0.22 * U, sh[1] + Math.cos(a) * 0.22 * U], hd = [el[0] + Math.sin(a - e) * 0.21 * U, el[1] + Math.cos(a - e) * 0.21 * U]; return [el, hd] }
  const gunArms = gun && !pose.back && !pose.hurt
  const aF = gunArms ? [1.45, 0.1] : [pose.af, pose.ef], aB = gunArms ? [1.25, 0.5] : [pose.ab, pose.eb]
  // Плащ и хвост сзади.
  if (look.cape) b.body(P.poly([sh[0] - 0.05 * U, sh[1], sh[0] - 0.45 * U, hip[1] + 0.25 * U, sh[0] - 0.12 * U, hip[1] + 0.15 * U]), look.cape)
  if (kind === 'animal') b.limb([hip[0] - 0.1 * U, hip[1], hip[0] - 0.4 * U, hip[1] - 0.15 * U, hip[0] - 0.5 * U, hip[1] - 0.4 * U], U * 0.1, look.color)
  const [ebk, hbk] = arm(aB[0], aB[1]), [kbk, fbk] = leg(pose.lb, pose.kb)
  b.limb([sh[0], sh[1], ebk[0], ebk[1], hbk[0], hbk[1]], U * 0.11, shade(kind === 'human' ? out : skin, -0.25))
  b.limb([hip[0], hip[1], kbk[0], kbk[1], fbk[0], fbk[1]], U * 0.13, shade(pants, -0.2))
  b.limb([fbk[0] - 0.02 * U, fbk[1] - 0.02 * U, fbk[0] + 0.08 * U, fbk[1] - 0.02 * U], U * 0.12, shade(boots, -0.2))
  // Тело.
  const w = 0.2 * U, nx = cl, ny = sl
  b.body(P.poly([hip[0] - nx * w, hip[1] - ny * w, sh[0] - nx * w * 1.1, sh[1] - ny * w * 1.1, sh[0] + nx * w * 1.1, sh[1] + ny * w * 1.1, hip[0] + nx * w, hip[1] + ny * w]), out)
  if (kind === 'human') b.detail(P.rrect(hip[0] - w * 1.05, hip[1] - 0.06 * U, w * 2.1, 0.07 * U, 1), shade(out, -0.45))
  const [kfr, ffr] = leg(pose.lf, pose.kf)
  b.limb([hip[0], hip[1], kfr[0], kfr[1], ffr[0], ffr[1]], U * 0.13, pants)
  b.limb([ffr[0] - 0.02 * U, ffr[1] - 0.02 * U, ffr[0] + 0.09 * U, ffr[1] - 0.02 * U], U * 0.12, boots)
  drawHead(b, x, head[0], head[1], U, look, st, ink, P0)
  const [efr, hfr] = arm(aF[0], aF[1])
  if (gunArms) drawGun(b, hfr[0], hfr[1], U, gun, P0)
  b.limb([sh[0], sh[1], efr[0], efr[1], hfr[0], hfr[1]], U * 0.11, kind === 'human' ? out : skin)
  b.detail(P.circle(hfr[0], hfr[1], U * 0.06), skin)
  if (!gun && melee && melee !== 'none') drawWeapon(b, hfr[0], hfr[1], pose.swing != null ? pose.swing : aF[0] - aF[1] - 0.9, U, melee, ink, P0)
}
function drawBlob(b, x, cx, fy, U, pose, look, P0) {
  const r = 0.58 * U, sq = pose.drop ? 0.7 : 1, cy = fy - r * sq - (pose.bob || 0) * U
  for (const k of [-1, 1]) b.body(P.ell(cx + k * 0.25 * U + (pose.lf || 0) * 0.15 * U * k, fy - 0.06 * U, 0.17 * U, 0.08 * U), shade(look.color, -0.25))
  b.body(P.ell(cx, cy, r * 1.05, r * sq), look.color)
  b.detail(P.ell(cx + 0.1 * U, cy + 0.15 * U, r * 0.55, r * 0.4), mix(look.color, '#ffffff', 0.55))
  b.detail(P.ell(cx + 0.28 * U, cy - 0.12 * U, 0.07 * U, 0.11 * U), P0.ink)
  if (look.helmet === 'crown') b.body(P.poly([cx - 0.25 * U, cy - r * 0.85, cx - 0.25 * U, cy - r * 1.3, cx, cy - r * 1.05, cx + 0.25 * U, cy - r * 1.3, cx + 0.25 * U, cy - r * 0.85]), P0.gold)
}

// ---------- враги ----------
// Грызун (разбор игр 27.11: враги-мыши рисовались зверем): мышь мелкая с большими круглыми ушами и тонким хвостом,
// крыса длиннее, уши меньше, морда длиннее, хвост толще и розовый, видны резцы. Смотрит вправо (отражает drawFoe).
function drawRodent(b, x, s, cx, fy, c, f, rat, eye, legs, ink) {
  const bl = s * (rat ? 0.3 : 0.23), bh = s * (rat ? 0.15 : 0.14), bx = cx - s * (rat ? 0.06 : 0.03), by = fy - s * 0.2
  const pink = '#f2a7b5', dark = shade(c, -0.32)
  b.line((q) => { q.beginPath(); q.moveTo(bx - bl * 0.85, by + bh * 0.35); q.quadraticCurveTo(bx - bl * 1.55, by + bh * (f ? -0.2 : 0.9), bx - bl * 1.7, by - bh * (f ? 1.6 : 0.8)) }, rat ? pink : dark, Math.max(1.5, s * (rat ? 0.035 : 0.022)))
  legs(4, by + bh * 0.55, s * 0.1, dark)
  b.body(P.ell(bx, by, bl, bh), c)
  b.detail(P.ell(bx + bl * 0.2, by + bh * 0.45, bl * 0.55, bh * 0.38), mix(c, '#ffffff', 0.35), 0.8)
  const hx = bx + bl * 0.88, hy = by - bh * 0.3, sn = s * (rat ? 0.23 : 0.18)
  b.body(P.poly([hx - s * 0.02, hy - s * 0.08, hx + sn, hy + s * 0.025, hx - s * 0.02, hy + s * 0.09]), c)
  b.body(P.ell(hx, hy, s * 0.1, s * 0.085), c)
  const er = s * (rat ? 0.055 : 0.09), ex = hx - s * (rat ? 0.02 : 0.03), ey = hy - s * (rat ? 0.09 : 0.11)
  b.body(P.circle(ex, ey, er), c)
  b.detail(P.circle(ex + er * 0.1, ey + er * 0.1, er * 0.6), pink)
  b.detail(P.circle(hx + sn, hy + s * 0.025, s * 0.022), rat ? '#3a2a2e' : pink)
  if (rat) b.detail(P.rrect(hx + sn - s * 0.06, hy + s * 0.05, s * 0.022, s * 0.035, 0), '#fff6d8')
  eye(hx + s * 0.04, hy - s * 0.02, s * 0.032)
  b.line((q) => { q.beginPath(); for (const k of [-1, 0.2, 1.3]) { q.moveTo(hx + sn * 0.75, hy + s * 0.035); q.lineTo(hx + sn * 0.75 + s * 0.12, hy + s * 0.035 + k * s * 0.03) } }, ink, Math.max(1, s * 0.01))
}
// Тело врага в рамке s (ширина и высота кадра s x s), ноги внизу по центру. f: кадр шага 0 или 1.
function drawFoe(x, s, body, look, kind, f, st, P0, boss) {
  const ink = P0.ink, b = brush(x, s, st, ink), c = look.color, cx = s / 2, fy = s * 0.97, U = s / 1.6
  const eye = (ex, ey, r) => { b.detail(P.circle(ex, ey, r), '#ffffff'); b.detail(P.circle(ex + r * 0.3, ey, r * 0.5), ink); if (boss || kind !== 'walker') b.line((q) => { q.beginPath(); q.moveTo(ex - r * 1.1, ey - r * 1.4); q.lineTo(ex + r * 1.1, ey - r * 0.8) }, ink, Math.max(1, r * 0.45)) }
  const legs = (n, y0, len, col) => { for (let i = 0; i < n; i++) { const lx = cx - s * 0.25 + (i * s * 0.5) / Math.max(1, n - 1), sw = (i + f) % 2 ? 0.25 : -0.25; b.limb([lx, y0, lx + sw * len, y0 + len], Math.max(1.5, s * 0.05), col) } }
  if (body === 'soldier' || body === 'skeleton') {
    const lk = body === 'skeleton' ? { kind: 'human', color: '#e8e4d8', skin: '#efe9dc', hair: '#efe9dc', helmet: 'none' } : { kind: 'human', color: c, skin: '#e0b48a', helmet: boss ? 'knight' : 'cap', hair: '#3a2a22' }
    const pose = POSES.run(f ? 1 : 3)
    x.save(); x.translate(s, 0); x.scale(-1, 1)
    drawChar(x, cx, fy, U * 0.98, pose, lk, st, P0, kind === 'shooter' ? 'rifle' : null, kind === 'shooter' ? null : body === 'skeleton' ? 'sword' : 'spear')
    x.restore()
    if (boss) b.body(P.poly([cx - s * 0.12, s * 0.12, cx - s * 0.12, s * 0.02, cx - s * 0.04, s * 0.08, cx + s * 0.02, s * 0.0, cx + s * 0.08, s * 0.08, cx + s * 0.14, s * 0.02, cx + s * 0.14, s * 0.12]), P0.gold)
    return
  }
  // Остальные смотрят влево (на героя, что идёт слева направо): рисуем вправо и отражаем.
  x.save(); x.translate(s, 0); x.scale(-1, 1)
  if (body === 'blob') { const h = s * (f ? 0.42 : 0.5); b.body((q) => { q.beginPath(); q.moveTo(cx - s * 0.4, fy); q.quadraticCurveTo(cx - s * 0.42, fy - h * 1.25, cx, fy - h * 1.2); q.quadraticCurveTo(cx + s * 0.42, fy - h * 1.25, cx + s * 0.4, fy); q.closePath() }, c); eye(cx + s * 0.12, fy - h * 0.7, s * 0.07); eye(cx - s * 0.06, fy - h * 0.72, s * 0.06) }
  else if (body === 'beast') { legs(4, fy - s * 0.2, s * 0.2, shade(c, -0.25)); b.body(P.ell(cx - s * 0.05, fy - s * 0.38, s * 0.36, s * 0.2), c); b.body(P.ell(cx + s * 0.3, fy - s * 0.45, s * 0.15, s * 0.13), c); b.body(P.poly([cx + s * 0.22, fy - s * 0.55, cx + s * 0.28, fy - s * 0.72, cx + s * 0.33, fy - s * 0.55]), shade(c, -0.2)); b.body(P.poly([cx + s * 0.4, fy - s * 0.4, cx + s * 0.5, fy - s * 0.47, cx + s * 0.42, fy - s * 0.36]), '#f3ead8'); eye(cx + s * 0.34, fy - s * 0.48, s * 0.04) }
  else if (body === 'bug') { legs(3, fy - s * 0.16, s * 0.16, ink); b.body((q) => { q.beginPath(); q.ellipse(cx, fy - s * 0.2, s * 0.38, s * 0.3, 0, Math.PI, Math.PI * 2); q.closePath() }, c); b.line((q) => { q.beginPath(); q.moveTo(cx, fy - s * 0.48); q.lineTo(cx, fy - s * 0.22) }, shade(c, -0.35), s * 0.03); b.body(P.circle(cx + s * 0.36, fy - s * 0.24, s * 0.1), shade(c, -0.2)); b.line((q) => { q.beginPath(); q.moveTo(cx + s * 0.4, fy - s * 0.32); q.lineTo(cx + s * 0.5, fy - s * 0.45) }, ink, s * 0.025); eye(cx + s * 0.39, fy - s * 0.26, s * 0.035) }
  else if (body === 'bird') { const y = fy - s * 0.45; b.body(P.poly([cx - s * 0.05, y, cx - s * 0.35, y + (f ? -s * 0.32 : s * 0.12), cx + s * 0.1, y - s * 0.02]), shade(c, -0.2)); b.body(P.ell(cx, y, s * 0.24, s * 0.16), c); b.body(P.poly([cx - s * 0.2, y, cx - s * 0.38, y - s * 0.08, cx - s * 0.36, y + s * 0.08]), shade(c, -0.2)); b.body(P.poly([cx + s * 0.22, y - s * 0.04, cx + s * 0.38, y + s * 0.02, cx + s * 0.22, y + s * 0.06]), P0.gold); eye(cx + s * 0.12, y - s * 0.05, s * 0.045) }
  else if (body === 'fish') { const y = fy - s * 0.45; b.body(P.poly([cx - s * 0.2, y, cx - s * 0.42, y - s * (f ? 0.16 : 0.1), cx - s * 0.42, y + s * (f ? 0.1 : 0.16)]), shade(c, -0.2)); b.body(P.ell(cx + s * 0.02, y, s * 0.26, s * 0.17), c); b.body(P.poly([cx - s * 0.05, y - s * 0.15, cx + s * 0.08, y - s * 0.28, cx + s * 0.14, y - s * 0.13]), shade(c, -0.2)); eye(cx + s * 0.15, y - s * 0.04, s * 0.045) }
  else if (body === 'robot') { legs(2, fy - s * 0.22, s * 0.22, '#4a505c'); b.body(P.rrect(cx - s * 0.26, fy - s * 0.68, s * 0.52, s * 0.48, s * 0.06), c); b.detail(P.rrect(cx - s * 0.05, fy - s * 0.6, s * 0.28, s * 0.12, s * 0.05), P0.danger); b.line((q) => { q.beginPath(); q.moveTo(cx, fy - s * 0.68); q.lineTo(cx, fy - s * 0.82) }, ink, s * 0.025); b.detail(P.circle(cx, fy - s * 0.84, s * 0.035), P0.accent) }
  else if (body === 'drone') { const y = fy - s * 0.42; b.line((q) => { q.beginPath(); q.moveTo(cx - s * 0.32, y - s * 0.2); q.lineTo(cx + s * 0.32, y - s * 0.2) }, f ? '#9aa3b2' : '#c9d1dc', s * 0.04); b.limb([cx, y - s * 0.2, cx, y - s * 0.08], s * 0.03, '#4a505c'); b.body(P.ell(cx, y, s * 0.26, s * 0.15), c); b.detail(P.circle(cx + s * 0.12, y, s * 0.06), P0.danger) }
  else if (body === 'ghost') { const y = fy - s * 0.35 - (f ? s * 0.04 : 0); b.body((q) => { q.beginPath(); q.arc(cx, y - s * 0.15, s * 0.28, Math.PI, 0); for (let i = 0; i <= 4; i++) q.lineTo(cx + s * 0.28 - (i * s * 0.56) / 4, y + s * 0.22 + (i % 2 ? -s * 0.06 : 0)); q.closePath() }, mix(c, '#ffffff', 0.45)); eye(cx + s * 0.12, y - s * 0.15, s * 0.05); eye(cx - s * 0.02, y - s * 0.16, s * 0.045) }
  else if (body === 'plant') { b.body(P.rrect(cx - s * 0.2, fy - s * 0.22, s * 0.4, s * 0.22, s * 0.04), P0.wood); b.limb([cx, fy - s * 0.22, cx + s * 0.03, fy - s * 0.45], s * 0.06, '#3f9b4a'); b.body(P.circle(cx + s * 0.05, fy - s * 0.58, s * 0.2), c); b.body(P.poly([cx + s * 0.1, fy - s * 0.6, cx + s * 0.3, fy - s * (f ? 0.68 : 0.62), cx + s * 0.3, fy - s * (f ? 0.5 : 0.56)]), '#2a1020'); eye(cx - s * 0.02, fy - s * 0.66, s * 0.045) }
  else if (body === 'mouse' || body === 'rat') drawRodent(b, x, s, cx, fy, c, f, body === 'rat', eye, legs, ink)
  // Колючий: шипы на спине. Босс: рога.
  if (kind === 'spiky' || boss) { const top = body === 'robot' ? fy - s * 0.68 : body === 'bug' ? fy - s * 0.48 : body === 'beast' ? fy - s * 0.56 : body === 'mouse' || body === 'rat' ? fy - s * 0.36 : fy - s * 0.55; for (let i = -2; i <= 2; i++) b.body(P.poly([cx + i * s * 0.09 - s * 0.04, top + s * 0.04, cx + i * s * 0.09, top - s * (boss ? 0.14 : 0.1), cx + i * s * 0.09 + s * 0.04, top + s * 0.04]), boss ? '#f3ead8' : '#e8ecf2') }
  x.restore()
}

// ---------- своя фигура ----------
// Пиксельный рисунок строками: через Golem.px (палитра стиля), без него сам по клеткам.
export function pxCanvas(px, frame, h) {
  const rows = px.frames[Math.min(frame, px.frames.length - 1)], W = rows[0].length, H = rows.length
  let src = null
  const gx = G().px
  if (gx && gx.ready) { try { src = gx.draw(W, H, (p) => p.sprite(rows, px.pal, 0, 0)) } catch (_) { src = null } }
  if (!src || !src.getContext) { src = canvas(W, H); const x = src.getContext('2d'); rows.forEach((r, y) => [...r].forEach((ch, xx) => { if (px.pal[ch]) { x.fillStyle = px.pal[ch]; x.fillRect(xx, y, 1, 1) } })) }
  const k = Math.max(1, Math.round(h / H)), out = canvas(W * k, H * k), y = out.getContext('2d')
  y.imageSmoothingEnabled = false; y.drawImage(src, 0, 0, W * k, H * k)
  return out
}

// ---------- текстуры ----------
export function makeChars(scene, L, T, ts) {
  const st = styleOf(T), pix = st === 'pixel', P0 = L.palette, u = Math.max(1, L.unit || 1)
  const keyOf = (k) => 'side:' + T.style + ':' + T.setting + ':' + ts + ':' + k
  // Лист кадров: draw(x, i, fw, fh) на каждый кадр, в пиксельных стилях через pixelize, у ретро ещё limit.
  function sheet(k, n, fw, fh, draw, ol) {
    const key = keyOf(k)
    if (!scene.textures.exists(key)) {
      const out = canvas(fw * n, fh), ox = out.getContext('2d')
      for (let i = 0; i < n; i++) {
        let c = canvas(fw, fh)
        draw(c.getContext('2d'), i, fw, fh)
        // ol: обводка силуэта; число — толщина в точках и в гладких стилях (герой читается на любом фоне, 04.12).
        if (!pix && typeof ol === 'number' && G().sprites2d) for (let j = 0; j < ol; j++) G().sprites2d.outline(c, P0.ink)
        if (pix && G().look2d.pixelize) { try { const sm = G().look2d.pixelize(c, { width: Math.max(6, Math.round(fw / u)), style: T.style, setting: T.setting }); if (ol && G().sprites2d) G().sprites2d.outline(sm, P0.ink); const big = canvas(fw, fh), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, sm.width * u, sm.height * u); c = big } catch (_) {} }
        ox.drawImage(c, i * fw, 0)
      }
      const t = scene.textures.addCanvas(key, out)
      for (let i = 0; i < n; i++) t.add(i, 0, i * fw, 0, fw, fh)
      if (pix && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
    }
    return key
  }
  // Рисунок look2d (look.kit) или своя фигура px: один-два кадра.
  function kitOrPx(k, who, fw, fh, n) {
    if (who.px) return sheet(k, n, fw, fh, (x, i) => { const c = pxCanvas(who.px, i % who.px.frames.length, fh * 0.9), s = Math.min(fw / c.width, (fh * 0.92) / c.height); x.imageSmoothingEnabled = false; x.drawImage(c, (fw - c.width * s) / 2, fh - c.height * s - fh * 0.02, c.width * s, c.height * s) })
    const kit = who.look.kit, o = kit === 'hero' ? { size: fh * 0.8, color: who.look.color, ears: who.look.ears === 'bunny' ? 'long' : who.look.ears === 'fox' || who.look.ears === 'cat' ? 'pointy' : 'round', helmet: who.look.helmet === 'knight', weapon: who.look.weapon === 'sword' ? 'sword' : undefined } : kit === 'ship' ? { size: fh * 0.7, color: who.look.color } : { size: fh * 0.75, color: who.look.color, horns: !!who.look.horns, angry: true }
    const art = G().look2d.draw(kit === 'enemy' ? 'enemy' : kit, o, { style: T.style, setting: T.setting })
    return sheet(k, n, fw, fh, (x, i) => { const sq = i % 2 ? 0.94 : 1, w = Math.min(fw, art.width) * (2 - sq), h = (art.height * w) / art.width * sq; x.drawImage(art, (fw - w) / 2, fh - h, w, h) })
  }
  const hfw = Math.round(ts * 1.7), hfh = Math.round(ts * 1.9), gun = T.mode === 'gun' ? T.weapons[0].type : null
  const heroWho = T.hero
  // Листы с 3D-моделей (look2d-sprites.js: Phaser 4, ретро-стили или sprites: true): кадры листа через тот же sheet()
  // (сетка и цвета стиля), рельеф с модели. Нет листа для этого героя или врага — рисунок кодом.
  const SP = G().sprites2d && G().sprites2d.useFor(T) ? G().sprites2d : null
  const spriteOf = (who, role) => { const n = SP && !(gun && role === 'hero') ? SP.pick(who, role, T) : null; return n && SP.has(n) ? n : null }
  function spriteSheet(k, name, list, fw, fh, ay, flip, tall, ol) {
    // доля высоты кадра; не больше 1,12: кадр листа шире фигуры, у слизи (fill 0,55) край обрезался квадратом
    const size = Math.min(1.12, tall / SP.fill(name))
    // toon и anime: мультяшный кадр (ступени света, обводка), look2d-sprites.js
    const paint = (x, i, normal) => SP.draw(x, name, 'side', list[i][0], list[i][1], { fw, fh, ay, size, flip, normal, style: T.style, ink: P0.ink })
    const key = sheet(k, list.length, fw, fh, (x, i) => paint(x, i, false), ol || true)
    SP.normals(scene, key, list.length, fw, fh, (x, i) => paint(x, i, true), list.length, pix ? u : 1)
    return key
  }
  const heroSp = spriteOf(heroWho, 'hero')
  // Герой листом в пиксельных стилях крупнее (на сетке ~40 точек ростом, а не ~26): кадр в 1,5 раза больше.
  const hk = heroSp && pix ? 1.5 : 1, sfw = Math.round(hfw * hk), sfh = Math.round(hfh * hk)
  // Листы героев (рыцарь, маг...) знают прыжок и лестницу: кадры в воздухе и подъёма из них, у прочих из бега и шага.
  const heroList = (n) => { const A = SP && SP._.img[n] && SP._.img[n].info.anims; return SIDE_SPRITE.map((f, i) => (A && A.jump && (i === 6 || i === 7) ? ['jump', i - 6] : A && A.climb && (i === 12 || i === 13) ? ['climb', (i - 12) * 2] : f)) }
  const hero = {
    fw: sfw, fh: sfh, ay: 1 - (ts * 0.05) / sfh, frames: HERO_FRAMES,
    key: heroSp ? spriteSheet('hero-sp', heroSp, heroList(heroSp), sfw, sfh, 1 - (ts * 0.05) / sfh, false, 0.86, 2) : heroWho.px || heroWho.look.kit ? kitOrPx('hero', heroWho, hfw, hfh, 15) : sheet('hero', 15, hfw, hfh, (x, i) => { const [p, f] = FRAME_LIST[i]; drawChar(x, hfw * 0.46, hfh - ts * 0.05, ts, POSES[p](f), heroWho.look, st, P0, gun, heroWho.can.includes('attack') || T.mode !== 'gun' ? heroWho.look.weapon : null) }),
    gunKey: (type) => sheet('gun-' + type, 1, Math.round(ts * 1.1), Math.round(ts * 0.6), (x, i, w, h) => drawGun(brush(x, ts, st, P0.ink), w * 0.3, h * 0.5, ts, type, P0)),
  }
  const foes = {}
  function foe(k) {
    if (foes[k]) return foes[k]
    const f = T.enemies[k] || T.enemies[0], s = Math.round(ts * (['soldier', 'skeleton'].includes(f.look.body) ? 1.65 : 1.35))
    const sp = spriteOf(f, 'enemy')
    const key = sp ? spriteSheet('foe-sp' + k, sp, FOE_SPRITE, s, s, 0.97, true, 0.8) : f.px || f.look.kit ? kitOrPx('foe' + k, f, s, s, 2) : sheet('foe' + k, 2, s, s, (x, i) => drawFoe(x, s, f.look.body, f.look, f.kind, i, st, P0, false))
    return (foes[k] = { key, fw: s, fh: s, ay: 0.97 })
  }
  let bossArt = null
  function boss() {
    if (bossArt) return bossArt
    const B = T.boss || { look: { body: 'beast', color: '#7a2f4f' }, size: 1 }, s = Math.round(ts * 3.1 * (B.size || 1))
    const sp = spriteOf(B, 'enemy')
    const key = sp ? spriteSheet('boss-sp', sp, FOE_SPRITE, s, s, 0.97, true, 0.8) : B.px || B.look.kit ? kitOrPx('boss', B, s, s, 2) : sheet('boss', 2, s, s, (x, i) => drawFoe(x, s, B.look.body, B.look, 'boss', i, st, P0, true))
    return (bossArt = { key, fw: s, fh: s, ay: 0.97 })
  }
  return { hero, foe, boss }
}

// Портрет героя для окон экрана (без Phaser): кадр «стоит» крупно.
export function heroIcon(T, look, px) {
  const c = canvas(px, px), st = styleOf(T), P0 = look.palette
  if (T.hero.px) { const p = pxCanvas(T.hero.px, 0, px * 0.9); c.getContext('2d').drawImage(p, (px - p.width) / 2, px - p.height) ; return c }
  // Герой листом (как в игре): кадр стойки сбоку крупно.
  const SP = G().sprites2d, sp = SP && T.mode !== 'gun' && SP.useFor(T) ? SP.pick(T.hero, 'hero', T) : null
  if (sp && SP.has(sp) && SP.draw(c.getContext('2d'), sp, 'side', 'idle', 0, { fw: px, fh: px, ay: 0.97, size: Math.min(1.3, 0.92 / SP.fill(sp)), style: T.style, ink: P0.ink })) return c
  if (T.hero.look.kit) return G().look2d.draw(T.hero.look.kit === 'enemy' ? 'enemy' : T.hero.look.kit, { size: px * 0.85, color: T.hero.look.color }, { style: T.style === 'lowpoly' ? 'toon' : T.style, setting: T.setting })
  drawChar(c.getContext('2d'), px * 0.5, px * 0.98, px / 1.6, POSES.idle(0), T.hero.look, st === 'pixel' ? 'toon' : st, P0, T.mode === 'gun' ? T.weapons[0].type : null, T.hero.look.weapon)
  return c
}
