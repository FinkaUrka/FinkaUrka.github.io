/*
 * genre-rpg-tiles.js: мир и предметы движка genre-rpg.js на холсте, без Phaser.
 *
 * Земля главы одной картинкой (приём genre-builder-land2d.js: пятна шумом, в пиксельных стилях три тона порогом
 * Байера), вид сверху в три четверти: у стены видна крыша и лицевая сторона к югу, тень под стеной, вторая картинка
 * поверх персонажей (край крыши с севера, кроны, верх колонн): герой за стеной прячет ноги. Карты: forest (трава,
 * стены деревьями), cave (камень), dungeon (плиты и кирпич), ruins (плиты с травой), station (панели, светящаяся
 * полоса). Предметы кистью стиля (genre-side-art.js), в пиксельных стилях через Golem.look2d.pixelize: золото, зелье,
 * оружие героя, броня, амулет, предмет задания по эпохе, сундук, ящик или бочка, факел, лампа, костёр, кристалл, гриб,
 * ворота. Пятно света для ночи.
 *
 *   paintGround(T, look, W, GA, { flat }) -> { ground, over }     холсты W.w * GA на W.h * GA
 *   isoBlock(T, look, map, hw, bh, v, kind) -> холст блока стены или укрытия для изометрии (ромб 2hw x hw, высота bh)
 *   const I = makeIcons(T, look);  I.draw(kind, px, o) -> холст;  I.url(kind, o) -> data: для экрана
 *   lightCanvas(pix, size) -> холст пятна света
 *   gunCanvas(T, look, type, L) -> оружие стрельбы стволом вправо (в руках героя и значком), GUN_TIP доля длины до дула
 */
import { brush, P, canvas, styleOf } from './genre-side-art.js'
import { drawWeapon } from './genre-rpg-art.js'
import { FLOOR, WALL, GATE, PILLAR } from './genre-rpg-world.js'

const G = () => globalThis.Golem
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)
const rgb = (hex) => { const s = String(hex).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16
const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function vnoise(w, h, s, seed) {
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = x / s, gy = y / s, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed)
    out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
  }
  return out
}

// Цвета карты из палитры сеттинга: пол, крыша стены, лицевая сторона, подсветка.
export function mapColors(T, look, map) {
  const p = look.palette, leaf = p.leaf || p.scenery || '#3f8a45', rock = p.rock || '#8a8f9c'
  if (map === 'forest') return { floor: p.ground, roof: shade(mix(leaf, p.ground, 0.25), -0.3), face: shade(p.wood || '#7b4f2c', -0.3), line: shade(p.ground, -0.45), glow: p.accent }
  if (map === 'cave') return { floor: mix(rock, '#2e2838', 0.5), roof: mix(rock, '#15111d', 0.68), face: mix(rock, '#2a2434', 0.3), line: '#120e18', glow: p.accent }
  if (map === 'ruins') return { floor: mix(p.path, rock, 0.5), roof: mix(rock, '#3a3440', 0.45), face: mix(rock, p.path, 0.25), line: '#2a2430', glow: p.accent }
  if (map === 'station') return { floor: mix(rock, '#39445a', 0.62), roof: mix('#1a2030', rock, 0.18), face: mix(rock, '#46526c', 0.55), line: '#10141e', glow: p.accent }
  return { floor: mix(rock, '#4a4658', 0.58), roof: mix(rock, '#14111c', 0.72), face: mix(rock, '#5a5266', 0.42), line: '#100d16', glow: p.accent }
}

// opt.flat: только пол (для изометрии: стены там отдельными блоками с глубиной, клетки стен залиты цветом крыши).
export function paintGround(T, look, W, GA, opt = {}) {
  const flat = !!opt.flat
  const pix = styleOf(T) === 'pixel', map = W.map, C = mapColors(T, look, map), PW = W.w * GA, PH = W.h * GA, seed = T.seed * 7 + W.chapter * 31 + 3
  const tile = (x, y) => (x < 0 || y < 0 || x >= W.w || y >= W.h ? WALL : W.t[y * W.w + x]), wall = (x, y) => tile(x, y) === WALL
  const cv = canvas(PW, PH), x = cv.getContext('2d'), img = x.createImageData(PW, PH), d = img.data
  const nz = vnoise(PW, PH, GA * 1.6, seed), nz2 = vnoise(PW, PH, GA * 0.4, seed + 9)
  const cf = rgb(C.floor), cr = rgb(C.roof), cc = rgb(C.face), FACE = 7 / 16
  for (let y = 0; y < PH; y++) {
    const cy = Math.floor(y / GA), v = (y - cy * GA) / GA
    for (let px = 0; px < PW; px++) {
      const cx = Math.floor(px / GA), i = y * PW + px, k = i * 4, w = wall(cx, cy)
      let col = cf, m = 1, amp = 1
      if (w) { if (!flat && !wall(cx, cy + 1) && v >= FACE) { col = cc; m = 1 - ((v - FACE) / (1 - FACE)) * 0.3; amp = 0.5 } else { col = cr; amp = map === 'forest' ? 1.8 : 0.8 } }
      else if (!flat && wall(cx, cy - 1)) m = v < 0.12 ? 0.62 : v < 0.26 ? 0.8 : 1
      let n = ((nz[i] - 0.5) * 0.2 + (nz2[i] - 0.5) * 0.1) * amp
      if (pix) { const t = n + (bay(px, y) - 0.5) * 0.12; n = t > 0.045 ? 0.08 * amp : t < -0.045 ? -0.08 * amp : 0 }
      m *= 1 + n
      d[k] = Math.min(255, col[0] * m); d[k + 1] = Math.min(255, col[1] * m); d[k + 2] = Math.min(255, col[2] * m); d[k + 3] = 255
    }
  }
  x.putImageData(img, 0, 0)
  const over = canvas(PW, PH), o = over.getContext('2d'), q = GA / 16
  // Прямоугольник в шестнадцатых клетки: одна кисть на все стили.
  const R = (ctx, cx, cy, rx, ry, rw, rh, col, a) => { const x0 = Math.round(cx * GA + rx * q), y0 = Math.round(cy * GA + ry * q); ctx.globalAlpha = a == null ? 1 : a; ctx.fillStyle = col; ctx.fillRect(x0, y0, Math.max(1, Math.round(cx * GA + (rx + rw) * q) - x0), Math.max(1, Math.round(cy * GA + (ry + rh) * q) - y0)) }
  const disc = (ctx, cx, cy, ox, oy, r, col, a) => { for (let j = -r; j <= r; j += 1) { const hw = Math.sqrt(Math.max(0, r * r - j * j)); R(ctx, cx, cy, ox - hw, oy + j, hw * 2, 1, col, a) } }
  const dark = shade(C.floor, -0.3), lite = mix(C.floor, '#ffffff', 0.18), leafC = look.palette.leaf || look.palette.scenery || '#3f8a45'
  for (let cy = 0; cy < W.h; cy++) for (let cx = 0; cx < W.w; cx++) {
    const t = tile(cx, cy), h1 = hash(cx, cy, seed), h2 = hash(cx, cy, seed + 5)
    if (t !== WALL) {
      // Пол карты.
      if (map === 'dungeon' || map === 'ruins') {
        if (map === 'dungeon' || h1 > 0.25) R(x, cx, cy, 0, 0, 16, 1, dark, 0.5)
        if (map === 'dungeon' || h2 > 0.3) R(x, cx, cy, cy % 2 ? 8 : 0, 0, 1, 16, dark, 0.5)
        if (h1 < 0.12) { R(x, cx, cy, 4 + h2 * 6, 5, 1, 3, dark, 0.7); R(x, cx, cy, 5 + h2 * 6, 8, 1, 3, dark, 0.7) }
        if (map === 'ruins' && h2 < 0.3) for (let k = 0; k < 3; k++) R(x, cx, cy, 2 + ((h1 * 97 + k * 5) % 12), 3 + ((h2 * 53 + k * 4) % 10), 1, 2, leafC, 0.85)
      } else if (map === 'station') {
        if (cx % 2 === 0) R(x, cx, cy, 0, 0, 1, 16, dark, 0.55)
        if (cy % 2 === 0) R(x, cx, cy, 0, 0, 16, 1, dark, 0.55)
        if (cx % 2 === 0 && cy % 2 === 0) R(x, cx, cy, 2, 2, 1, 1, lite, 0.8)
        if (h1 < 0.05) for (let k = 0; k < 4; k++) R(x, cx, cy, 1 + k * 4, 12, 2, 3, C.glow, 0.5)
      } else if (map === 'forest') {
        for (let k = 0; k < 5; k++) { const gx = (h1 * 131 + k * 37) % 15, gy = (h2 * 71 + k * 29) % 14; R(x, cx, cy, gx, gy, 1, 2, k % 2 ? lite : dark, 0.75) }
        if (h1 < 0.1) { R(x, cx, cy, 6 + h2 * 5, 7, 2, 2, h2 > 0.5 ? '#ffffff' : look.palette.accent, 0.95); R(x, cx, cy, 6.5 + h2 * 5, 7.5, 1, 1, look.palette.gold || '#ffd23f') }
      } else for (let k = 0; k < 3; k++) { const gx = (h1 * 113 + k * 41) % 14, gy = (h2 * 67 + k * 31) % 14; R(x, cx, cy, gx, gy, 2, 1, k % 2 ? lite : dark, 0.6) }
      if (t === GATE) R(x, cx, cy, 0, 0, 16, 16, C.glow, 0.12)
    } else if (!flat) {
      const south = !wall(cx, cy + 1), north = !wall(cx, cy - 1)
      if (south) {
        // Лицевая сторона стены.
        R(x, cx, cy, 0, 7, 16, 1, C.line, 0.9)
        if (map === 'dungeon' || map === 'ruins') { for (let r = 0; r < 3; r++) { R(x, cx, cy, 0, 10 + r * 3, 16, 1, C.line, 0.45); R(x, cx, cy, (r % 2 ? 4 : 10) + (h1 > 0.5 ? 1 : 0), 8 + r * 3, 1, 2, C.line, 0.45) } if (map === 'ruins' && h2 < 0.4) R(x, cx, cy, 2 + h1 * 8, 8, 5, 2, leafC, 0.8) }
        else if (map === 'station') { R(x, cx, cy, 0, 10, 16, 2, C.glow, h1 > 0.3 ? 0.85 : 0.25); R(x, cx, cy, 0, 14, 16, 1, C.line, 0.5); if (cx % 2 === 0) R(x, cx, cy, 0, 8, 1, 8, C.line, 0.6) }
        else if (map === 'forest') { for (const tx of [3 + Math.floor(h1 * 3), 10 + Math.floor(h2 * 3)]) { R(x, cx, cy, tx, 6, 3, 10, look.palette.wood || '#7b4f2c'); R(x, cx, cy, tx, 6, 1, 10, C.line, 0.5) } }
        else { R(x, cx, cy, 3 + h1 * 9, 8, 1, 6, C.line, 0.5); R(x, cx, cy, 2 + h2 * 11, 11, 1, 4, C.line, 0.4) }
      }
      if (!wall(cx - 1, cy)) R(x, cx, cy, 0, 0, 1, south ? 7 : 16, C.line, 0.8)
      if (!wall(cx + 1, cy)) R(x, cx, cy, 15, 0, 1, south ? 7 : 16, C.line, 0.8)
      // Край крыши с севера: поверх персонажей.
      if (north) {
        const rc = map === 'forest' ? shade(C.roof, 0.12) : C.roof
        if (map === 'forest') { for (let k = 0; k < 4; k++) disc(o, cx, cy, 2 + k * 4, -1 - ((h1 * 7 + k * 3) % 3), 3.2, k % 2 ? rc : C.roof); R(o, cx, cy, 0, -1, 16, 1, C.roof) }
        else { R(o, cx, cy, 0, -6, 16, 6, rc); R(o, cx, cy, 0, -6, 16, 1, mix(rc, '#ffffff', 0.22)); R(o, cx, cy, 0, -7, 16, 1, C.line, 0.9) }
      }
      if (map === 'forest' && h1 < 0.5) disc(x, cx, cy, 4 + h2 * 8, 3 + h1 * 6, 2.4, mix(C.roof, '#ffffff', 0.1), 0.7)
    }
    if (t === PILLAR && !flat) {
      // Укрытие: низ на земле, верх поверх персонажей.
      disc(x, cx, cy, 8, 14, 6, '#000000', 0.25)
      if (map === 'forest') { R(x, cx, cy, 6, 2, 4, 13, look.palette.wood || '#7b4f2c'); R(x, cx, cy, 6, 2, 1, 13, C.line, 0.5); disc(o, cx, cy, 8, -2, 8, C.roof); disc(o, cx, cy, 6, -4, 4.5, shade(C.roof, 0.14)); disc(o, cx, cy, 11, 0, 3, shade(C.roof, 0.08)) }
      else if (map === 'cave') { R(x, cx, cy, 3, 6, 10, 9, C.face); R(x, cx, cy, 5, 1, 6, 6, C.face); R(x, cx, cy, 3, 6, 2, 9, C.line, 0.45); R(o, cx, cy, 6, -6, 4, 7, mix(C.face, '#ffffff', 0.14)); R(o, cx, cy, 7, -9, 2, 3, mix(C.face, '#ffffff', 0.22)) }
      else if (map === 'station') { R(x, cx, cy, 2, 3, 12, 12, C.face); R(x, cx, cy, 2, 3, 12, 1, C.line, 0.7); R(x, cx, cy, 4, 6, 8, 4, C.glow, 0.85); R(x, cx, cy, 4, 12, 3, 1, look.palette.danger); R(o, cx, cy, 2, -5, 12, 8, mix(C.face, '#ffffff', 0.16)); R(o, cx, cy, 2, -5, 12, 1, C.line, 0.8) }
      else { R(x, cx, cy, 4, 0, 8, 14, mix(C.face, '#ffffff', 0.12)); R(x, cx, cy, 4, 0, 2, 14, C.line, 0.35); R(x, cx, cy, 3, 13, 10, 2, C.face); R(o, cx, cy, 3, -7, 10, 7, mix(C.face, '#ffffff', 0.2)); R(o, cx, cy, 3, -7, 10, 1, mix(C.face, '#ffffff', 0.45)); R(o, cx, cy, 3, -1, 10, 1, C.line, 0.6) }
    }
  }
  x.globalAlpha = 1; o.globalAlpha = 1
  return { ground: cv, over }
}

// Пятно света: середина прозрачна для темноты; в пиксельных стилях кольцами.
export function lightCanvas(pix, size = 256) {
  const c = canvas(size, size), x = c.getContext('2d'), r = size / 2, g = x.createRadialGradient(r, r, 0, r, r, r)
  if (pix) for (const [a, b, al] of [[0, 0.42, 1], [0.42, 0.62, 0.72], [0.62, 0.8, 0.42], [0.8, 0.94, 0.18]]) { g.addColorStop(a, 'rgba(255,255,255,' + al + ')'); g.addColorStop(b, 'rgba(255,255,255,' + al + ')') }
  else { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.85)'); g.addColorStop(0.7, 'rgba(255,255,255,0.35)') }
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, size, size)
  return c
}

// Изометрия: блок стены клетки (ромб крыши и две стороны к камере), дерево у леса, высокое укрытие. Нижняя середина
// холста: ближний угол клетки на экране. kind: 'wall' | 'pillar'; v: вариант 0..3 (оттенок крыши, швы).
export function isoBlock(T, look, map, hw, bh, v = 0, kind = 'wall') {
  const C = mapColors(T, look, map), tree = map === 'forest', H0 = tree ? Math.round(bh * 1.5) : bh, c = canvas(hw * 2, hw + H0), x = c.getContext('2d')
  const poly = (pts, col, a) => { x.globalAlpha = a == null ? 1 : a; x.fillStyle = col; x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); x.fill(); x.globalAlpha = 1 }
  const line = (x0, y0, x1, y1, col, a, w) => { x.globalAlpha = a == null ? 1 : a; x.strokeStyle = col; x.lineWidth = w || Math.max(1, hw * 0.04); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.globalAlpha = 1 }
  const ell = (cx, cy, rx, ry, col, a) => { x.globalAlpha = a == null ? 1 : a; x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1 }
  const by = H0 // сдвиг вниз: верх блока на высоте H0 над землёй
  if (tree || (kind === 'pillar' && map === 'cave')) {
    const wood = look.palette.wood || '#7b4f2c', gx = hw, gy = by + hw / 2
    ell(gx, gy, hw * 0.55, hw * 0.24, '#000000', 0.28)
    if (tree) {
      x.fillStyle = wood; x.fillRect(gx - hw * 0.1, gy - H0 * 0.62, hw * 0.2, H0 * 0.62)
      x.fillStyle = C.line; x.globalAlpha = 0.4; x.fillRect(gx - hw * 0.1, gy - H0 * 0.62, hw * 0.07, H0 * 0.62); x.globalAlpha = 1
      const r = hw * (kind === 'pillar' ? 0.7 : 0.62 + (v % 2) * 0.08), cy = gy - H0 * 0.66
      ell(gx, cy + r * 0.2, r * 1.05, r * 0.85, shade(C.roof, -0.12)); ell(gx - r * 0.3, cy - r * 0.1, r * 0.72, r * 0.66, C.roof); ell(gx + r * 0.32, cy - r * 0.02, r * 0.66, r * 0.6, shade(C.roof, 0.1)); ell(gx - r * 0.1, cy - r * 0.42, r * 0.5, r * 0.42, shade(C.roof, 0.2))
    } else { poly([gx - hw * 0.5, gy, gx - hw * 0.12, gy - H0 * 1.0, gx + hw * 0.5, gy], C.face); poly([gx - hw * 0.12, gy - H0, gx + hw * 0.5, gy, gx + hw * 0.1, gy + hw * 0.1], shade(C.face, 0.14)); poly([gx - hw * 0.5, gy, gx - hw * 0.12, gy - H0, gx - hw * 0.2, gy + hw * 0.08], shade(C.face, -0.2)) }
    return c
  }
  if (kind === 'pillar') {
    const gx = hw, gy = by + hw / 2, rx = hw * 0.4, ry = hw * 0.2, col = mix(C.face, '#ffffff', 0.14)
    ell(gx, gy, rx * 1.35, ry * 1.35, '#000000', 0.28)
    x.fillStyle = col; x.fillRect(gx - rx, gy - H0 * 0.95, rx * 2, H0 * 0.95)
    x.fillStyle = C.line; x.globalAlpha = 0.3; x.fillRect(gx - rx, gy - H0 * 0.95, rx * 0.5, H0 * 0.95); x.globalAlpha = 1
    ell(gx, gy, rx, ry, col); ell(gx, gy - H0 * 0.95, rx * 1.15, ry * 1.15, mix(col, '#ffffff', 0.2))
    if (map === 'station') { x.fillStyle = C.glow; x.fillRect(gx - rx, gy - H0 * 0.5, rx * 2, Math.max(2, H0 * 0.08)) }
    return c
  }
  const roof = shade(C.roof, [0, 0.06, -0.05, 0.03][v & 3])
  poly([0, hw / 2, hw, hw, hw, hw + by, 0, hw / 2 + by], shade(C.face, -0.2))
  poly([hw, hw, hw * 2, hw / 2, hw * 2, hw / 2 + by, hw, hw + by], C.face)
  poly([hw, 0, hw * 2, hw / 2, hw, hw, 0, hw / 2], roof)
  if (map === 'station') { for (const k of [0.45]) { poly([0, hw / 2 + by * k, hw, hw + by * k, hw, hw + by * (k + 0.1), 0, hw / 2 + by * (k + 0.1)], C.glow, v & 1 ? 0.9 : 0.35); poly([hw, hw + by * k, hw * 2, hw / 2 + by * k, hw * 2, hw / 2 + by * (k + 0.1), hw, hw + by * (k + 0.1)], C.glow, v & 2 ? 0.9 : 0.35) } }
  else if (map !== 'cave') for (let k = 1; k < 4; k++) { const d = (by * k) / 4; line(0, hw / 2 + d, hw, hw + d, C.line, 0.4); line(hw, hw + d, hw * 2, hw / 2 + d, C.line, 0.4); line(hw * (0.3 + ((k + v) % 2) * 0.35), hw / 2 + d - by / 4 + hw * 0.15 + ((k + v) % 2) * hw * 0.17, hw * (0.3 + ((k + v) % 2) * 0.35), hw / 2 + d + hw * 0.15 + ((k + v) % 2) * hw * 0.17, C.line, 0.35) }
  else { line(hw * 0.4, hw * 0.75 + by * 0.2, hw * 0.45, hw * 0.75 + by * 0.8, C.line, 0.4); line(hw * 1.5, hw * 0.8 + by * 0.1, hw * 1.45, hw * 0.8 + by * 0.6, C.line, 0.4) }
  line(hw, hw, hw, hw + by, C.line, 0.55); line(0, hw / 2, hw, hw, mix(roof, '#ffffff', 0.25), 0.8); line(hw, hw, hw * 2, hw / 2, mix(roof, '#ffffff', 0.25), 0.8)
  return c
}

// Оружие стрельбы в руках и на земле: ствол смотрит вправо, рукоять на четверти длины. Форма по типу и эпохе:
// наше время: пистолет короткий, автомат длинный с прикладом и магазином, дробовик толстый с цевьём; будущее:
// бластеры со светящимся дулом и ячейкой; старина: арбалет, скорострел с коробом, мушкетон с раструбом; глубина: гарпун.
export const GUN_TIP = { pistol: 0.6, rifle: 0.98, shotgun: 0.95 }
export function gunCanvas(T, look, type, L) {
  const st0 = styleOf(T), st = st0 === 'pixel' ? 'toon' : st0, cv = canvas(L, Math.round(L * 0.5)), x = cv.getContext('2d'), c = cv.height / 2, P0 = look.palette, b = brush(x, L * 0.5, st, P0.ink)
  const era = T.era, metal = '#3a3f4a', dark = '#23262e', steel = '#8a93a8', wood = P0.wood || '#8a5a32', light = '#c9d3e6', grey = '#8a96ad', glow = P0.accent
  const R = (x0, y0, w, h, col, r) => b.body(P.rrect(L * x0, c + L * y0, L * w, L * h, L * (r == null ? 0.015 : r)), col)
  const Q = (pts, col) => b.body(P.poly(pts.map((v, i) => (i % 2 ? c + L * v : L * v))), col)
  const D = (x0, y0, w, h, col) => b.detail(P.rrect(L * x0, c + L * y0, L * w, L * h, 2), col)
  if (era === 'old') {
    if (type === 'shotgun') { Q([0.02, 0, 0.26, -0.035, 0.3, 0.05, 0.08, 0.13], wood); R(0.26, -0.05, 0.5, 0.09, steel); Q([0.74, -0.055, 0.95, -0.12, 0.95, 0.11, 0.74, 0.045], '#b08a3a'); R(0.2, 0.03, 0.06, 0.1, shade(wood, -0.2)); return cv }
    R(0.04, -0.025, 0.66, 0.06, wood)
    b.line((q) => { q.beginPath(); q.moveTo(L * 0.62, c - L * 0.2); q.quadraticCurveTo(L * 0.78, c, L * 0.62, c + L * 0.2) }, shade(wood, -0.3), Math.max(2, L * 0.04))
    b.line((q) => { q.beginPath(); q.moveTo(L * 0.62, c - L * 0.2); q.lineTo(L * 0.36, c); q.lineTo(L * 0.62, c + L * 0.2) }, '#f1dfb8', Math.max(1, L * 0.014))
    Q([0.5, -0.05, 0.86, -0.05, 0.93, -0.032, 0.86, -0.014, 0.5, -0.014], '#dfe6f0')
    if (type === 'rifle') R(0.3, -0.15, 0.26, 0.1, shade(wood, -0.15))
    R(0.16, 0.03, 0.06, 0.1, shade(wood, -0.2))
    return cv
  }
  if (era === 'deep' && type === 'pistol') { R(0.1, -0.045, 0.5, 0.09, '#6f8a9a', 0.03); R(0.56, -0.018, 0.3, 0.036, steel); Q([0.84, -0.07, 0.99, 0, 0.84, 0.07, 0.89, 0], '#dfe6f0'); R(0.18, 0.035, 0.07, 0.12, '#4f6470'); return cv }
  if (era === 'future' || era === 'deep') {
    if (type === 'pistol') { R(0.14, -0.075, 0.4, 0.13, light, 0.04); R(0.5, -0.055, 0.1, 0.09, glow, 0.02); R(0.18, 0.045, 0.08, 0.13, grey); D(0.24, -0.04, 0.16, 0.04, glow) }
    else if (type === 'rifle') { R(0.02, -0.04, 0.2, 0.1, grey, 0.03); R(0.18, -0.075, 0.56, 0.13, light, 0.03); R(0.72, -0.03, 0.25, 0.05, grey); R(0.4, 0.05, 0.1, 0.15, glow, 0.02); R(0.24, 0.05, 0.07, 0.12, grey); D(0.26, -0.045, 0.4, 0.03, glow) }
    else { R(0.02, -0.04, 0.2, 0.1, grey, 0.03); R(0.18, -0.085, 0.46, 0.16, light, 0.04); Q([0.62, -0.085, 0.93, -0.14, 0.93, 0.13, 0.62, 0.075], grey); D(0.86, -0.11, 0.06, 0.21, glow); R(0.26, 0.065, 0.07, 0.11, grey) }
    return cv
  }
  if (type === 'pistol') { R(0.16, -0.08, 0.44, 0.095, metal); R(0.56, -0.062, 0.05, 0.05, dark); Q([0.18, 0.005, 0.3, 0.005, 0.27, 0.19, 0.15, 0.19], shade(wood, -0.2)); b.line((q) => { q.beginPath(); q.arc(L * 0.345, c + L * 0.035, L * 0.035, 0, Math.PI) }, metal, Math.max(1, L * 0.016)) }
  else if (type === 'rifle') { Q([0, -0.03, 0.2, -0.05, 0.22, 0.04, 0.02, 0.1], wood); R(0.2, -0.07, 0.42, 0.115, metal); R(0.6, -0.042, 0.38, 0.046, dark); R(0.52, 0, 0.2, 0.05, shade(wood, -0.1)); Q([0.4, 0.04, 0.5, 0.04, 0.55, 0.23, 0.45, 0.23], dark); Q([0.26, 0.04, 0.34, 0.04, 0.3, 0.17, 0.23, 0.17], shade(wood, -0.25)); R(0.63, -0.085, 0.03, 0.045, dark) }
  else { Q([0, -0.02, 0.24, -0.065, 0.26, 0.05, 0.03, 0.12], wood); R(0.22, -0.09, 0.73, 0.09, metal, 0.02); R(0.24, 0.0, 0.62, 0.052, dark, 0.02); R(0.5, 0.0, 0.22, 0.08, wood, 0.02); Q([0.26, 0.05, 0.34, 0.05, 0.3, 0.18, 0.23, 0.18], shade(wood, -0.25)) }
  return cv
}

export const RARITY_COLORS = ['#d9d4c6', '#5aa8ff', '#ffd23f', '#ff8a2e']
// Предметы и убранство кистью стиля: рисунок в рамке s x s.
function drawIcon(x, s, kind, T, P0, st, o) {
  const b = brush(x, s, st, P0.ink), c = s / 2, steel = '#c9d3e0', wood = P0.wood || '#8a5a32', gold = P0.gold || '#ffd23f', f = o.f | 0
  const flame = (fx, fy, r) => { b.body(P.poly([fx - r, fy, fx - r * (f ? 0.5 : 0.8), fy - r * 1.2, fx + (f ? r * 0.25 : -r * 0.1), fy - r * (f ? 2.3 : 2), fx + r * (f ? 0.9 : 0.6), fy - r * 1.1, fx + r, fy]), '#ff8a2e'); b.detail(P.ell(fx, fy - r * 0.55, r * 0.5, r * 0.75), '#ffe07a') }
  switch (kind) {
    case 'gold': for (const [dx, dy] of [[-0.14, 0.12], [0.14, 0.14], [0, -0.04]]) { b.body(P.ell(c + dx * s, c + dy * s, s * 0.18, s * 0.13), gold); b.detail(P.ell(c + dx * s - s * 0.04, c + dy * s - s * 0.03, s * 0.07, s * 0.035), '#ffffff', 0.7) } break
    case 'potion': b.body(P.rrect(c - s * 0.09, s * 0.16, s * 0.18, s * 0.26, s * 0.03), '#dfe9f2'); b.body(P.rrect(c - s * 0.12, s * 0.1, s * 0.24, s * 0.09, s * 0.03), wood); b.body(P.circle(c, s * 0.6, s * 0.27), P0.danger); b.detail(P.ell(c - s * 0.1, s * 0.52, s * 0.07, s * 0.1, -0.5), '#ffffff', 0.7); break
    case 'weapon': drawWeapon(b, s * 0.26, s * 0.76, -Math.PI / 4, s * 0.92, o.type || T.hero.weapon, P0); b.detail(P.circle(s * 0.26, s * 0.76, s * 0.06), wood); break
    case 'armor': b.body(P.poly([s * 0.2, s * 0.2, s * 0.4, s * 0.14, c, s * 0.24, s * 0.6, s * 0.14, s * 0.8, s * 0.2, s * 0.86, s * 0.42, s * 0.72, s * 0.46, s * 0.7, s * 0.86, s * 0.3, s * 0.86, s * 0.28, s * 0.46, s * 0.14, s * 0.42]), steel); b.detail(P.rrect(s * 0.3, s * 0.62, s * 0.4, s * 0.07, 1), shade(steel, -0.3)); b.detail(P.circle(c, s * 0.44, s * 0.07), P0.accent); break
    case 'amulet': b.line((q) => { q.beginPath(); q.arc(c, s * 0.34, s * 0.26, Math.PI * 0.05, Math.PI * 0.95) }, gold, Math.max(1.5, s * 0.05)); b.body(P.poly([c, s * 0.5, c + s * 0.17, s * 0.68, c, s * 0.88, c - s * 0.17, s * 0.68]), P0.accent); b.detail(P.poly([c, s * 0.56, c + s * 0.07, s * 0.68, c, s * 0.7, c - s * 0.07, s * 0.68]), '#ffffff', 0.6); break
    case 'quest':
      if (T.era === 'old') { b.body(P.rrect(s * 0.24, s * 0.16, s * 0.52, s * 0.7, s * 0.2), '#8a8f9c'); b.line((q) => { q.beginPath(); q.moveTo(c, s * 0.3); q.lineTo(c, s * 0.72); q.moveTo(c, s * 0.4); q.lineTo(s * 0.63, s * 0.3); q.moveTo(c, s * 0.56); q.lineTo(s * 0.37, s * 0.46) }, P0.accent, Math.max(1.5, s * 0.07)) }
      else if (T.era === 'deep') { b.body(P.circle(c, s * 0.54, s * 0.3), '#f3ecff'); b.detail(P.ell(c - s * 0.1, s * 0.44, s * 0.08, s * 0.12, -0.5), '#ffffff'); b.detail(P.circle(c + s * 0.08, s * 0.62, s * 0.12), P0.accent, 0.35) }
      else { b.body(P.rrect(s * 0.16, s * 0.28, s * 0.68, s * 0.46, s * 0.06), '#e8eef8'); b.detail(P.rrect(s * 0.16, s * 0.36, s * 0.68, s * 0.1, 1), P0.accent); b.detail(P.rrect(s * 0.24, s * 0.56, s * 0.2, s * 0.1, 1), gold) }
      break
    case 'chest': case 'chestOpen': {
      const open = kind === 'chestOpen'
      if (open) { b.body(P.poly([s * 0.14, s * 0.46, s * 0.2, s * 0.12, s * 0.8, s * 0.12, s * 0.86, s * 0.46]), shade(wood, -0.2)); b.detail(P.ell(c, s * 0.48, s * 0.3, s * 0.1), gold); b.detail(P.ell(c, s * 0.42, s * 0.16, s * 0.1), '#fff6c0', 0.9) }
      b.body(P.rrect(s * 0.12, s * 0.46, s * 0.76, s * 0.42, s * 0.05), wood)
      if (!open) b.body((q) => { q.beginPath(); q.moveTo(s * 0.12, s * 0.5); q.quadraticCurveTo(s * 0.12, s * 0.16, c, s * 0.16); q.quadraticCurveTo(s * 0.88, s * 0.16, s * 0.88, s * 0.5); q.closePath() }, mix(wood, '#ffffff', 0.12))
      for (const k of [0.24, 0.7]) b.detail(P.rrect(s * k, s * (open ? 0.46 : 0.2), s * 0.07, s * (open ? 0.42 : 0.68), 1), gold)
      if (!open) b.body(P.rrect(c - s * 0.07, s * 0.44, s * 0.14, s * 0.16, s * 0.03), gold)
      break
    }
    case 'crate':
      if (T.era === 'old' || T.era === 'deep') { b.body(P.rrect(s * 0.2, s * 0.16, s * 0.6, s * 0.72, s * 0.2), wood); for (const k of [0.32, 0.66]) b.detail(P.rrect(s * 0.18, s * k, s * 0.64, s * 0.07, 1), '#5a5f6a'); b.detail(P.ell(c, s * 0.2, s * 0.24, s * 0.06), shade(wood, -0.3)) }
      else { b.body(P.rrect(s * 0.14, s * 0.2, s * 0.72, s * 0.68, s * 0.04), mix(wood, '#8a93a8', T.era === 'future' ? 0.7 : 0.1)); b.line((q) => { q.beginPath(); q.moveTo(s * 0.2, s * 0.26); q.lineTo(s * 0.8, s * 0.82); q.moveTo(s * 0.8, s * 0.26); q.lineTo(s * 0.2, s * 0.82) }, P0.ink, Math.max(1, s * 0.04)); if (T.era === 'future') b.detail(P.rrect(s * 0.4, s * 0.46, s * 0.2, s * 0.12, 1), P0.accent) }
      break
    case 'torch': b.limb([c, s * 0.9, c, s * 0.5], s * 0.09, wood); b.body(P.rrect(c - s * 0.1, s * 0.44, s * 0.2, s * 0.1, 1), '#5a5f6a'); flame(c, s * 0.46, s * 0.14); break
    case 'fire': b.limb([s * 0.22, s * 0.86, s * 0.78, s * 0.72], s * 0.1, wood); b.limb([s * 0.22, s * 0.72, s * 0.78, s * 0.86], s * 0.1, shade(wood, -0.2)); flame(c, s * 0.74, s * 0.2); break
    case 'lamp': b.body(P.rrect(c - s * 0.2, s * 0.3, s * 0.4, s * 0.14, s * 0.03), '#5a6478'); b.body(P.poly([c - s * 0.16, s * 0.44, c + s * 0.16, s * 0.44, c + s * 0.1, s * 0.62, c - s * 0.1, s * 0.62]), f ? mix(P0.accent, '#ffffff', 0.5) : P0.accent); break
    case 'crystal': for (const [dx, h, w] of [[-0.16, 0.4, 0.1], [0.02, 0.62, 0.13], [0.2, 0.34, 0.09]]) b.body(P.poly([c + dx * s, s * 0.88, c + (dx - w) * s, s * (0.88 - h * 0.7), c + dx * s, s * (0.88 - h), c + (dx + w) * s, s * (0.88 - h * 0.7)]), mix(P0.accent, '#ffffff', f ? 0.35 : 0.15)); break
    case 'mushroom': b.body(P.rrect(c - s * 0.07, s * 0.5, s * 0.14, s * 0.38, s * 0.04), '#f1e6d0'); b.body((q) => { q.beginPath(); q.arc(c, s * 0.54, s * 0.28, Math.PI, 0); q.closePath() }, mix(P0.accent, '#ffffff', f ? 0.3 : 0.05)); for (const [dx, dy] of [[-0.12, -0.12], [0.1, -0.16], [0, -0.06]]) b.detail(P.circle(c + dx * s, s * 0.54 + dy * s, s * 0.035), '#ffffff'); break
    case 'ammo': b.body(P.rrect(s * 0.18, s * 0.4, s * 0.64, s * 0.46, s * 0.05), '#5b6b4a'); b.detail(P.rrect(s * 0.18, s * 0.52, s * 0.64, s * 0.08, 1), '#3a4a34'); for (const k of [0.3, 0.46, 0.62]) { b.body(P.rrect(s * k, s * 0.18, s * 0.1, s * 0.26, s * 0.04), gold); b.detail(P.rrect(s * k, s * 0.18, s * 0.1, s * 0.08, s * 0.03), '#c9772f') } break
    case 'gun': { const g = gunCanvas(T, { palette: P0 }, o.type || 'pistol', Math.round(s * 0.96)); x.drawImage(g, s * 0.02, s * 0.5 - g.height / 2); break }
    case 'gate':
      if (T.era === 'future') { b.body(P.rrect(s * 0.02, s * 0.08, s * 0.96, s * 0.84, s * 0.04), mix(P0.accent, '#101624', 0.6)); for (let k = 0; k < 4; k++) b.detail(P.rrect(s * 0.1, s * (0.18 + k * 0.19), s * 0.8, s * 0.07, 1), P0.accent, 0.9) }
      else { for (let k = 0; k < 4; k++) b.limb([s * (0.14 + k * 0.24), s * 0.06, s * (0.14 + k * 0.24), s * 0.94], s * 0.1, '#6a707c'); for (const k of [0.26, 0.7]) b.limb([s * 0.04, s * k, s * 0.96, s * k], s * 0.09, wood) }
      break
  }
}
const ICONS = ['gold', 'potion', 'weapon', 'armor', 'amulet', 'quest', 'chest', 'chestOpen', 'crate', 'torch', 'fire', 'lamp', 'crystal', 'mushroom', 'gate', 'ammo', 'gun']
export function makeIcons(T, look) {
  const st = styleOf(T), pix = st === 'pixel', P0 = look.palette, cache = new Map()
  // o: { f кадр, type оружие, unit пиксель рисунка }.
  function draw(kind, px, o = {}) {
    const k = kind + ':' + px + ':' + (o.f | 0) + ':' + (o.type || '') + ':' + (o.unit || 0)
    if (cache.has(k)) return cache.get(k)
    let c = canvas(px, px)
    if (ICONS.includes(kind)) drawIcon(c.getContext('2d'), px, kind, T, P0, st, o)
    if (pix && G().look2d && G().look2d.pixelize) { try { const u = Math.max(1, o.unit || Math.round(px / 20)), sm = G().look2d.pixelize(c, { width: Math.max(6, Math.round(px / u)), palette: 12, style: T.style, setting: T.setting }), big = canvas(px, px), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, px, px); c = big } catch (_) {} }
    cache.set(k, c)
    return c
  }
  return { draw, url: (kind, o) => { try { return draw(kind, 64, o).toDataURL() } catch (_) { return '' } }, pix }
}
