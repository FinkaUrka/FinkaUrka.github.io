/*
 * genre-shop2d-art.js: картинки деталей и готового движка «мастерская, магазин, кухня» (genre-shop2d.js), которых нет
 * в наборе look2d (там из лавки только L.item: бутылка, кубок, грибы, подарок, ведро). Есть листы со снятых 3D-моделей
 * (genre-shop2d-sheet.js, 04.12.2026): деталь и готовое берутся оттуда (готовое слоями той же камеры: стопка бургера,
 * начинка пиццы, части робота, жидкость колбы цветом смеси).
 * Нет листов: каждая деталь нарисована один раз кодом в холсте слоями (объём градиентом, блик, тень, мелкие детали); обводка и цвет по стилю мира тем же приёмом, что у листов набора (Golem.flora2d.stylize). Готовое собирается из деталей, что
 * лежат на подносе: бургер стопкой, кофе в чашке с пенкой, пицца с начинкой, робот из корпуса, головы, рук и колёс,
 * зелье в колбе цветом смеси, букет в обёртке с бантом; неполное рисуется тем, что уже есть.
 *
 *   drawPart(part, size, look) -> canvas      drawProduct(parts, size, look) -> canvas      PART_ART: какие детали умеет
 */
import { PARTS, productLook } from './genre-shop2d-data.js'
import { sheetHas, sheetCanvas, layersCanvas, kitKey, family } from './genre-shop2d-sheet.js'

export const shade = (hex, k) => {
  const s = String(hex).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f, 16) || 0
  const ch = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)))
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')
}
export const mixHex = (a, b, t) => {
  const p = (h) => { const s = String(h).replace('#', ''); const n = parseInt(s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const A = p(a), B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export function canvasOf(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h))
  return c
}
// Путь фигуры и заливка с объёмом (светлее сверху, темнее снизу).
export function rr(x, X, Y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() }
export function ell(x, cx, cy, rx, ry, a) { x.beginPath(); x.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), a || 0, 0, Math.PI * 2) }
export function poly(x, pts) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath() }
export function fillV(x, col, y0, y1, k) {
  const g = x.createLinearGradient(0, y0, 0, y1), a = k == null ? 0.28 : k
  g.addColorStop(0, shade(col, a)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -a * 0.8))
  x.fillStyle = g; x.fill()
}
export function fillR(x, col, cx, cy, r) {
  const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r * 1.05)
  g.addColorStop(0, shade(col, 0.4)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.3))
  x.fillStyle = g; x.fill()
}
export const line = (x, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.stroke() }
export const dot = (x, cx, cy, r, col) => { ell(x, cx, cy, r, r); x.fillStyle = col; x.fill() }
export const shine = (x, cx, cy, rx, ry, a) => { ell(x, cx, cy, rx, ry, a || -0.4); x.fillStyle = 'rgba(255,255,255,0.55)'; x.fill() }
export const shadow = (x, cx, cy, rx, ry) => { ell(x, cx, cy, rx, ry); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fill() }

// ---------- детали: рисунок в квадрате 100 x 100 ----------
const BUN = '#e0a352'
function bunTop(x, cx, cy, w, h) {
  x.beginPath(); x.moveTo(cx - w / 2, cy); x.bezierCurveTo(cx - w / 2, cy - h * 1.25, cx + w / 2, cy - h * 1.25, cx + w / 2, cy); x.quadraticCurveTo(cx, cy + h * 0.18, cx - w / 2, cy); x.closePath()
  fillV(x, BUN, cy - h, cy, 0.3)
  shine(x, cx - w * 0.18, cy - h * 0.62, w * 0.16, h * 0.14)
  for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.36, r = w * (0.22 + (i % 2) * 0.1); ell(x, cx + Math.cos(a) * r, cy - h * 0.45 + Math.sin(a) * h * 0.35, w * 0.028, h * 0.05, a); x.fillStyle = '#fff6dc'; x.fill() }
}
function bunBottom(x, cx, cy, w, h) {
  rr(x, cx - w / 2, cy - h / 2, w, h, h * 0.45); fillV(x, shade(BUN, -0.05), cy - h / 2, cy + h / 2)
  rr(x, cx - w / 2 + 2, cy - h / 2, w - 4, h * 0.3, h * 0.15); x.fillStyle = '#f3dca8'; x.fill()
}
function disc(x, cx, cy, w, h, col, top) {
  rr(x, cx - w / 2, cy - h / 2, w, h, h / 2); fillV(x, shade(col, -0.15), cy - h / 2, cy + h / 2)
  ell(x, cx, cy - h * 0.18, w / 2 - 1, h * 0.36); x.fillStyle = top || col; x.fill()
}
function patty(x, cx, cy, w, h, col, marks) {
  disc(x, cx, cy, w, h, col)
  if (marks) { x.save(); ell(x, cx, cy - h * 0.18, w / 2 - 1, h * 0.36); x.clip(); for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(cx + i * w * 0.16 - w * 0.08, cy - h * 0.5); x.lineTo(cx + i * w * 0.16 + w * 0.08, cy + h * 0.1); line(x, shade(col, -0.45), w * 0.035) } x.restore() }
}
function cheeseSlice(x, cx, cy, w, h) {
  x.beginPath(); x.moveTo(cx - w / 2, cy - h * 0.2); x.lineTo(cx + w / 2, cy - h * 0.2); x.lineTo(cx + w * 0.42, cy + h * 0.25); x.quadraticCurveTo(cx + w * 0.3, cy + h * 0.75, cx + w * 0.22, cy + h * 0.25); x.lineTo(cx - w * 0.15, cy + h * 0.25); x.quadraticCurveTo(cx - w * 0.25, cy + h * 0.6, cx - w * 0.33, cy + h * 0.25); x.lineTo(cx - w / 2, cy + h * 0.25); x.closePath()
  fillV(x, '#ffc93c', cy - h * 0.2, cy + h * 0.6, 0.2)
}
function leafFrill(x, cx, cy, w, h, col) {
  x.beginPath(); x.moveTo(cx - w / 2, cy)
  for (let i = 0; i <= 12; i++) { const px = cx - w / 2 + (w * i) / 12; x.lineTo(px, cy + (i % 2 ? h * 0.55 : -h * 0.1)) }
  x.lineTo(cx + w / 2, cy - h * 0.4); x.lineTo(cx - w / 2, cy - h * 0.4); x.closePath(); fillV(x, col, cy - h * 0.4, cy + h * 0.5)
}
function leaf(x, cx, cy, len, wd, a, col) {
  x.save(); x.translate(cx, cy); x.rotate(a)
  x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -wd, len, 0); x.quadraticCurveTo(len * 0.5, wd, 0, 0); x.closePath(); fillV(x, col, -wd, wd)
  x.beginPath(); x.moveTo(len * 0.05, 0); x.lineTo(len * 0.9, 0); line(x, shade(col, 0.35), Math.max(1, wd * 0.12))
  x.restore()
}
function cupBody(x, cx, top, bot, wTop, wBot, col, sleeve) {
  x.beginPath(); x.moveTo(cx - wTop / 2, top); x.lineTo(cx + wTop / 2, top); x.lineTo(cx + wBot / 2, bot); x.quadraticCurveTo(cx, bot + 4, cx - wBot / 2, bot); x.closePath()
  const g = x.createLinearGradient(cx - wTop / 2, 0, cx + wTop / 2, 0); g.addColorStop(0, shade(col, -0.12)); g.addColorStop(0.35, shade(col, 0.3)); g.addColorStop(1, shade(col, -0.25)); x.fillStyle = g; x.fill()
  if (sleeve) { const y0 = top + (bot - top) * 0.35, y1 = top + (bot - top) * 0.68, k0 = (y0 - top) / (bot - top), k1 = (y1 - top) / (bot - top); const wa = wTop + (wBot - wTop) * k0, wb = wTop + (wBot - wTop) * k1; poly(x, [cx - wa / 2, y0, cx + wa / 2, y0, cx + wb / 2, y1, cx - wb / 2, y1]); fillV(x, sleeve, y0, y1, 0.15) }
}
function mug(x, cx, cy, w, h, col) {
  x.beginPath(); x.ellipse(cx + w * 0.52, cy + h * 0.05, w * 0.2, h * 0.24, 0, -1.6, 1.6); line(x, shade(col, -0.15), w * 0.09)
  rr(x, cx - w / 2, cy - h / 2, w, h, w * 0.18)
  const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, shade(col, -0.1)); g.addColorStop(0.3, shade(col, 0.35)); g.addColorStop(1, shade(col, -0.25)); x.fillStyle = g; x.fill()
  ell(x, cx, cy - h / 2, w / 2, h * 0.12); x.fillStyle = shade(col, -0.08); x.fill()
}
function gear(x, cx, cy, r, teeth, col) {
  x.beginPath()
  for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * Math.PI * 2, rr2 = i % 2 ? r * 0.78 : r; x.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2) }
  x.closePath(); fillR(x, col, cx, cy, r); ell(x, cx, cy, r * 0.3, r * 0.3); x.fillStyle = shade(col, -0.45); x.fill()
}
function flower(x, kind, cx, cy, r) {
  if (kind === 'rose') {
    ell(x, cx, cy, r, r * 0.92); fillR(x, '#e0314f', cx, cy, r)
    for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(cx + r * 0.05 * i, cy - r * 0.05 * i, r * (0.75 - i * 0.22), 3.6 + i, 6.0 + i); line(x, '#8e1630', Math.max(1, r * 0.1)) }
  } else if (kind === 'tulip') {
    x.beginPath(); x.moveTo(cx - r * 0.8, cy - r * 0.6); x.lineTo(cx - r * 0.4, cy - r * 0.1); x.lineTo(cx, cy - r * 0.9); x.lineTo(cx + r * 0.4, cy - r * 0.1); x.lineTo(cx + r * 0.8, cy - r * 0.6); x.quadraticCurveTo(cx + r * 0.9, cy + r * 0.9, cx, cy + r * 0.9); x.quadraticCurveTo(cx - r * 0.9, cy + r * 0.9, cx - r * 0.8, cy - r * 0.6); x.closePath(); fillV(x, '#ff7ab6', cy - r, cy + r)
    x.beginPath(); x.moveTo(cx, cy - r * 0.6); x.lineTo(cx, cy + r * 0.6); line(x, 'rgba(160,30,90,.5)', Math.max(1, r * 0.08))
  } else if (kind === 'sunflower') {
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; x.save(); x.translate(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55); x.rotate(a); ell(x, r * 0.15, 0, r * 0.45, r * 0.16); fillV(x, '#ffc928', -r * 0.2, r * 0.2); x.restore() }
    ell(x, cx, cy, r * 0.48, r * 0.48); fillR(x, '#6b3a1a', cx, cy, r * 0.48)
    for (let i = 0; i < 8; i++) dot(x, cx + Math.cos(i * 2.4) * r * 0.25, cy + Math.sin(i * 2.4) * r * 0.25, r * 0.05, '#3a1e0c')
  }
}

// Рисунок детали в квадрате 100 x 100 (x уже в масштабе).
const ART = {
  bun(x) { shadow(x, 50, 84, 38, 7); bunBottom(x, 50, 74, 76, 16); bunTop(x, 50, 62, 78, 40) },
  meat(x) { shadow(x, 50, 74, 40, 9); disc(x, 50, 60, 76, 26, '#d8707a', '#e88a92'); for (let i = 0; i < 9; i++) dot(x, 26 + (i * 23) % 48, 52 + (i * 7) % 12, 2.2, '#f6c0c4') },
  patty(x) { shadow(x, 50, 74, 40, 9); patty(x, 50, 60, 76, 26, '#7a4a2e', true); shine(x, 36, 52, 9, 3) },
  burnt(x) { shadow(x, 50, 74, 40, 9); patty(x, 50, 60, 76, 26, '#2a2220', true); for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40 + i * 10, 44); x.quadraticCurveTo(34 + i * 10, 30, 44 + i * 10, 18); line(x, 'rgba(120,120,120,.6)', 3) } },
  cheese(x) { shadow(x, 50, 80, 36, 6); cheeseSlice(x, 50, 50, 76, 50); for (const [a, b, r] of [[38, 46, 5], [60, 52, 4], [50, 40, 3]]) { ell(x, a, b, r, r * 0.7); x.fillStyle = '#e8a920'; x.fill() } },
  lettuce(x) { shadow(x, 50, 80, 36, 6); leaf(x, 18, 66, 70, 22, -0.45, '#6cc04a'); leaf(x, 30, 74, 58, 18, -0.15, '#58ad3a') },
  tomato(x) { shadow(x, 50, 84, 32, 7); ell(x, 50, 56, 32, 28); fillR(x, '#e8453c', 50, 56, 32); shine(x, 38, 44, 8, 5); for (let i = 0; i < 5; i++) leaf(x, 50, 30, 12, 4, i * 1.26, '#3f9a46') },
  potato(x) { shadow(x, 50, 80, 34, 7); ell(x, 50, 56, 36, 24, 0.2); fillR(x, '#c99a5b', 50, 56, 36); for (const [a, b] of [[36, 50], [58, 62], [64, 46]]) dot(x, a, b, 2.2, '#8a6436') },
  fries(x) {
    shadow(x, 50, 90, 26, 5)
    for (let i = 0; i < 8; i++) { const px = 28 + i * 6.3; rr(x, px, 14 + (i % 3) * 5, 6, 44, 2); fillV(x, '#ffd24a', 14, 58, 0.2) }
    x.beginPath(); x.moveTo(24, 40); x.lineTo(76, 40); x.lineTo(70, 88); x.lineTo(30, 88); x.closePath(); fillV(x, '#e2342b', 40, 88)
    x.beginPath(); x.moveTo(30, 52); x.quadraticCurveTo(50, 64, 70, 52); line(x, '#ffd24a', 3)
  },
  cup(x) { shadow(x, 50, 90, 24, 5); cupBody(x, 50, 22, 86, 46, 34, '#f4efe6', '#b98b5c'); ell(x, 50, 22, 23, 6); x.fillStyle = '#d8cfc0'; x.fill() },
  soda(x) {
    shadow(x, 50, 92, 24, 5); cupBody(x, 50, 26, 88, 46, 34, '#e8453c', '#ffffff'); ell(x, 50, 26, 25, 7); fillV(x, '#ffffff', 19, 33)
    rr(x, 56, 4, 6, 26, 2); x.fillStyle = '#ffffff'; x.fill(); for (let i = 0; i < 4; i++) { rr(x, 56, 6 + i * 6, 6, 3, 1); x.fillStyle = '#e8453c'; x.fill() }
  },
  coffee(x) { shadow(x, 50, 86, 34, 6); ell(x, 48, 80, 36, 8); fillV(x, '#ffffff', 72, 88); mug(x, 46, 58, 50, 40, '#ffffff'); ell(x, 46, 40, 22, 7); fillR(x, '#6b3f24', 46, 40, 22); ell(x, 40, 39, 7, 2); x.fillStyle = 'rgba(255,235,200,.45)'; x.fill() },
  milk(x) {
    shadow(x, 50, 90, 26, 5); poly(x, [28, 34, 72, 34, 72, 88, 28, 88]); fillV(x, '#f6f6f2', 34, 88)
    poly(x, [28, 34, 50, 14, 72, 34]); fillV(x, '#dfe8f2', 14, 34); rr(x, 46, 8, 8, 10, 2); x.fillStyle = '#4a8fd8'; x.fill()
    rr(x, 28, 50, 44, 18, 2); x.fillStyle = '#4a8fd8'; x.fill(); ell(x, 50, 59, 8, 5); x.fillStyle = '#ffffff'; x.fill()
  },
  foam(x) { shadow(x, 50, 88, 26, 5); rr(x, 30, 40, 40, 46, 6); fillV(x, '#c8ced6', 40, 86); x.beginPath(); x.ellipse(72, 58, 10, 14, 0, -1.4, 1.4); line(x, '#a9b0b8', 5); for (const [a, b, r] of [[40, 38, 10], [52, 32, 12], [62, 38, 9], [48, 42, 9]]) { ell(x, a, b, r, r * 0.8); fillR(x, '#fbf3e4', a, b, r) } },
  choco(x) { shadow(x, 50, 84, 34, 6); x.save(); x.translate(50, 54); x.rotate(-0.25); rr(x, -32, -20, 64, 40, 5); fillV(x, '#5a3320', -20, 20); for (let i = -1; i <= 1; i++) for (let j = 0; j <= 1; j++) { rr(x, -28 + (i + 1) * 19, -16 + j * 17, 16, 14, 3); fillV(x, '#6e4028', -16 + j * 17, -2 + j * 17, 0.35) } poly(x, [6, -21, 34, -21, 34, 21, 18, 21]); fillV(x, '#c8ccd4', -21, 21, 0.4); x.restore() },
  dough(x) { shadow(x, 50, 84, 36, 7); ell(x, 50, 60, 36, 24); fillR(x, '#f1dfb8', 50, 60, 36); for (let i = 0; i < 10; i++) dot(x, 26 + (i * 17) % 48, 50 + (i * 11) % 20, 1.4, '#ffffff') },
  croissant(x) {
    shadow(x, 50, 80, 38, 7)
    const seg = [[18, 66, 12, 9, 0.6], [32, 56, 15, 13, 0.3], [50, 52, 17, 15, 0], [68, 56, 15, 13, -0.3], [82, 66, 12, 9, -0.6]]
    for (const [a, b, rx, ry, r] of seg) { ell(x, a, b, rx, ry, r); fillR(x, '#e3a54e', a, b, Math.max(rx, ry)) }
    for (const [a, b, , ry] of seg.slice(1, 4)) { x.beginPath(); x.moveTo(a - 2, b - ry * 0.9); x.quadraticCurveTo(a - 6, b, a - 2, b + ry * 0.9); line(x, '#a8692a', 2) }
  },
  base(x) { shadow(x, 50, 74, 42, 9); ell(x, 50, 58, 42, 22); fillR(x, '#d89a4a', 50, 58, 42); ell(x, 50, 56, 34, 16); fillR(x, '#f0d29a', 50, 56, 34); for (let i = 0; i < 6; i++) dot(x, 34 + i * 6, 54 + (i % 2) * 5, 1.6, '#c88a3a') },
  sauce(x) {
    shadow(x, 50, 90, 26, 5); rr(x, 26, 34, 48, 54, 10); fillV(x, '#d23a2a', 34, 88); rr(x, 24, 22, 52, 14, 4); fillV(x, '#e8e2d6', 22, 36)
    rr(x, 32, 50, 36, 22, 4); x.fillStyle = '#fff6dc'; x.fill(); ell(x, 50, 61, 7, 7); x.fillStyle = '#e8453c'; x.fill(); leaf(x, 50, 54, 6, 2, -1.6, '#3f9a46'); shine(x, 34, 44, 4, 8, 0)
  },
  salami(x) { shadow(x, 50, 82, 36, 6); for (const [a, b] of [[34, 62], [56, 56], [66, 70]]) { ell(x, a, b, 20, 14); fillR(x, '#b8323a', a, b, 20); ell(x, a, b - 1, 16, 11); x.fillStyle = '#c8424a'; x.fill(); for (let i = 0; i < 5; i++) dot(x, a - 9 + (i * 7) % 18, b - 5 + (i * 5) % 10, 1.8, '#f2d0c8') } },
  mushroom(x) { shadow(x, 50, 84, 34, 6); for (const [a, b] of [[38, 60], [62, 56]]) { rr(x, a - 6, b - 2, 12, 26, 4); fillV(x, '#f2e6d2', b, b + 24); x.beginPath(); x.ellipse(a, b, 20, 15, 0, Math.PI, 0); x.closePath(); fillV(x, '#c9a27a', b - 15, b) } },
  sheet(x) { shadow(x, 50, 80, 40, 7); poly(x, [12, 58, 64, 36, 90, 48, 38, 72]); fillV(x, '#a9b4c2', 36, 72, 0.35); poly(x, [12, 58, 38, 72, 38, 77, 12, 63]); x.fillStyle = '#6a7380'; x.fill(); poly(x, [38, 72, 90, 48, 90, 53, 38, 77]); x.fillStyle = '#7d8794'; x.fill(); for (const [a, b] of [[24, 57], [62, 41], [78, 49], [42, 66]]) dot(x, a, b, 2, '#5a6370'); x.beginPath(); x.moveTo(30, 58); x.lineTo(70, 42); line(x, 'rgba(255,255,255,.6)', 2) },
  body(x) { shadow(x, 50, 88, 32, 6); rr(x, 24, 26, 52, 56, 10); fillV(x, '#5a8fd8', 26, 82); rr(x, 32, 36, 36, 24, 5); x.fillStyle = shade('#5a8fd8', -0.3); x.fill(); dot(x, 42, 48, 4, '#ffd23d'); dot(x, 58, 48, 4, '#4fe08a'); for (const [a, b] of [[28, 30], [72, 30], [28, 78], [72, 78]]) dot(x, a, b, 1.8, '#2a4a7a') },
  bar(x) { shadow(x, 50, 80, 38, 6); x.save(); x.translate(50, 56); x.rotate(-0.5); rr(x, -40, -7, 80, 14, 6); fillV(x, '#9aa3ad', -7, 7, 0.45); ell(x, 40, 0, 3, 7); x.fillStyle = '#c8cdd4'; x.fill(); x.restore() },
  arm(x) { shadow(x, 50, 86, 34, 6); x.save(); x.translate(30, 70); x.rotate(-0.7); rr(x, -6, -8, 46, 16, 7); fillV(x, '#8a95a5', -8, 8, 0.4); dot(x, 0, 0, 7, '#5a6370'); dot(x, 40, 0, 6, '#5a6370'); x.restore(); x.save(); x.translate(60, 44); x.rotate(-0.2); poly(x, [0, -4, 22, -14, 24, -8, 6, 2]); fillV(x, '#c8ccd4', -14, 2); poly(x, [0, 4, 22, 14, 24, 8, 6, -2]); fillV(x, '#c8ccd4', -2, 14); x.restore() },
  chip(x) { shadow(x, 50, 84, 34, 6); rr(x, 20, 26, 60, 50, 4); fillV(x, '#2fae6a', 26, 76); rr(x, 36, 38, 28, 26, 3); fillV(x, '#24272c', 38, 64, 0.3); for (let i = 0; i < 5; i++) { rr(x, 22 + i * 12, 22, 4, 8, 1); x.fillStyle = '#e8c45a'; x.fill(); rr(x, 22 + i * 12, 72, 4, 8, 1); x.fill() } for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(24, 40 + i * 10); x.lineTo(34, 40 + i * 10); line(x, '#9ce8b8', 1.5) } },
  head(x) { shadow(x, 50, 86, 30, 6); rr(x, 47, 6, 6, 16, 3); x.fillStyle = '#9aa3ad'; x.fill(); dot(x, 50, 8, 5, '#ff5a5a'); rr(x, 22, 22, 56, 56, 14); fillV(x, '#d8dee8', 22, 78); rr(x, 30, 36, 40, 22, 10); fillV(x, '#1d2633', 36, 58, 0.15); dot(x, 41, 47, 5, '#6ef0ff'); dot(x, 59, 47, 5, '#6ef0ff'); rr(x, 38, 64, 24, 5, 2); x.fillStyle = '#9aa3ad'; x.fill(); for (const a of [16, 78]) { rr(x, a, 42, 6, 18, 3); x.fillStyle = '#9aa3ad'; x.fill() } },
  wheel(x) { shadow(x, 50, 88, 32, 6); ell(x, 50, 54, 34, 34); fillR(x, '#34373d', 50, 54, 34); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; rr(x, 50 + Math.cos(a) * 30 - 3, 54 + Math.sin(a) * 30 - 3, 6, 6, 1); x.fillStyle = '#24262a'; x.fill() } ell(x, 50, 54, 16, 16); fillR(x, '#b8c0ca', 50, 54, 16); for (let i = 0; i < 5; i++) dot(x, 50 + Math.cos(i * 1.256) * 9, 54 + Math.sin(i * 1.256) * 9, 2, '#6a7380') },
  battery(x) { shadow(x, 50, 90, 22, 5); rr(x, 44, 10, 12, 8, 2); x.fillStyle = '#b8c0ca'; x.fill(); rr(x, 30, 16, 40, 72, 8); const g = x.createLinearGradient(30, 0, 70, 0); g.addColorStop(0, '#24272c'); g.addColorStop(0.35, '#4a4e56'); g.addColorStop(1, '#16181c'); x.fillStyle = g; x.fill(); rr(x, 30, 40, 40, 26, 2); fillV(x, '#ffd23d', 40, 66); poly(x, [52, 42, 42, 56, 50, 56, 46, 66, 58, 50, 50, 50]); x.fillStyle = '#24272c'; x.fill() },
  flask(x) { shadow(x, 50, 90, 28, 5); rr(x, 42, 8, 16, 12, 3); fillV(x, '#b8865a', 8, 20); rr(x, 44, 18, 12, 22, 2); x.fillStyle = 'rgba(207,232,246,.85)'; x.fill(); ell(x, 50, 62, 28, 26); x.fillStyle = 'rgba(207,232,246,.75)'; x.fill(); shine(x, 40, 54, 6, 10, 0.3) },
  brew(x) { ART.flask(x); x.save(); ell(x, 50, 62, 26, 24); x.clip(); rr(x, 20, 58, 60, 40, 0); fillV(x, '#4aa8e8', 58, 90, 0.4); x.restore(); for (const [a, b] of [[44, 70], [56, 76], [50, 66]]) dot(x, a, b, 2.4, 'rgba(255,255,255,.7)'); shine(x, 40, 54, 6, 10, 0.3) },
  herb(x) { shadow(x, 50, 86, 26, 5); x.beginPath(); x.moveTo(50, 86); x.quadraticCurveTo(46, 50, 54, 16); line(x, '#3f7a2a', 3); for (let i = 0; i < 6; i++) leaf(x, 50 - i * 0.5, 74 - i * 10, 22 - i * 1.6, 7, i % 2 ? -0.6 : Math.PI + 0.6, i % 2 ? '#4caf50' : '#5fc060') },
  crystal(x) { shadow(x, 50, 86, 30, 6); for (const [a, h, w, r, c] of [[34, 46, 14, -0.3, '#6b52d8'], [62, 50, 15, 0.3, '#7a5ef0'], [48, 66, 18, 0, '#8a6bff']]) { x.save(); x.translate(a + 2, 84); x.rotate(r); poly(x, [-w / 2, 0, -w / 2, -h * 0.75, 0, -h, w / 2, -h * 0.75, w / 2, 0]); fillV(x, c, -h, 0, 0.45); poly(x, [0, -h, w / 2, -h * 0.75, w / 2, 0, 0, 0]); x.fillStyle = 'rgba(0,0,0,.18)'; x.fill(); x.restore() } },
  dust(x) { shadow(x, 50, 86, 32, 6); x.beginPath(); x.moveTo(22, 54); x.quadraticCurveTo(24, 86, 50, 86); x.quadraticCurveTo(76, 86, 78, 54); x.closePath(); fillV(x, '#8a6a4a', 54, 86); ell(x, 50, 54, 28, 8); x.fillStyle = '#5a4030'; x.fill(); ell(x, 50, 50, 22, 9); fillR(x, '#c56bff', 50, 50, 22); for (let i = 0; i < 7; i++) { const px = 36 + i * 5, py = 30 + (i * 13) % 16; poly(x, [px, py - 4, px + 1.4, py - 1.4, px + 4, py, px + 1.4, py + 1.4, px, py + 4, px - 1.4, py + 1.4, px - 4, py, px - 1.4, py - 1.4]); x.fillStyle = '#ffffff'; x.fill() } },
  shroom(x) { shadow(x, 50, 88, 28, 6); rr(x, 42, 48, 16, 38, 6); fillV(x, '#f2e6d2', 48, 86); x.beginPath(); x.ellipse(50, 50, 34, 30, 0, Math.PI, 0); x.quadraticCurveTo(50, 58, 16, 50); x.closePath(); fillV(x, '#e8453c', 20, 56); for (const [a, b, r] of [[38, 34, 5], [56, 28, 4], [66, 42, 4], [30, 46, 3], [48, 44, 3]]) dot(x, a, b, r, '#ffffff') },
  rose(x) { x.beginPath(); x.moveTo(50, 92); x.quadraticCurveTo(46, 64, 50, 44); line(x, '#3f7a2a', 4); leaf(x, 49, 70, 20, 7, -0.5, '#3f9a46'); flower(x, 'rose', 50, 32, 20) },
  tulip(x) { x.beginPath(); x.moveTo(50, 92); x.lineTo(50, 46); line(x, '#3f7a2a', 4); leaf(x, 50, 86, 30, 7, -1.2, '#4caf50'); flower(x, 'tulip', 50, 30, 20) },
  sunflower(x) { x.beginPath(); x.moveTo(50, 94); x.lineTo(50, 52); line(x, '#3f7a2a', 5); leaf(x, 50, 76, 22, 8, 0.4, '#4caf50'); flower(x, 'sunflower', 50, 34, 26) },
  fern(x) { x.beginPath(); x.moveTo(50, 92); x.quadraticCurveTo(44, 50, 60, 10); line(x, '#2f6a2a', 3); for (let i = 0; i < 8; i++) { const t = i / 8, px = 50 - 2 + t * 8, py = 86 - t * 72; leaf(x, px, py, 22 - i * 1.8, 5, -0.4 - t * 0.3, '#3f9a46'); leaf(x, px, py, 22 - i * 1.8, 5, Math.PI + 0.3, '#4aa850') } },
  paper(x) { shadow(x, 50, 84, 38, 7); x.save(); x.translate(50, 56); x.rotate(-0.35); rr(x, -38, -14, 76, 28, 8); fillV(x, '#e9d8b4', -14, 14, 0.3); ell(x, 38, 0, 7, 14); fillR(x, '#d8c294', 38, 0, 10); ell(x, 38, 0, 3, 6); x.fillStyle = '#8a6a4a'; x.fill(); for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * 12, -12); x.lineTo(i * 12 + 4, 12); line(x, 'rgba(160,120,80,.35)', 1.5) } x.restore() },
  wrap(x) { shadow(x, 50, 92, 14, 4); x.beginPath(); x.moveTo(14, 18); x.lineTo(86, 18); x.lineTo(54, 92); x.lineTo(46, 92); x.closePath(); fillV(x, '#d9b98a', 18, 92); x.beginPath(); x.moveTo(14, 18); x.quadraticCurveTo(30, 30, 50, 22); x.quadraticCurveTo(70, 30, 86, 18); line(x, '#b8955e', 2.5); x.beginPath(); x.moveTo(30, 22); x.lineTo(50, 86); line(x, 'rgba(120,80,40,.3)', 2) },
  twine(x) { shadow(x, 50, 86, 30, 6); ell(x, 50, 54, 26, 26); fillR(x, '#ff5a8a', 50, 54, 26); for (let i = 0; i < 4; i++) { ell(x, 50, 54, 24 - i * 5, 24 - i * 5); line(x, 'rgba(160,20,70,.35)', 1.2) } ell(x, 50, 54, 8, 8); fillR(x, '#e8d8b8', 50, 54, 8); x.beginPath(); x.moveTo(72, 64); x.quadraticCurveTo(84, 80, 70, 90); line(x, '#ff5a8a', 5) },
  bow(x) { shadow(x, 50, 84, 28, 5); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(50, 48); x.quadraticCurveTo(50 + s * 40, 20, 50 + s * 34, 52); x.quadraticCurveTo(50 + s * 30, 66, 50, 52); x.closePath(); fillV(x, '#ff3d7a', 24, 66); x.beginPath(); x.moveTo(50, 52); x.quadraticCurveTo(50 + s * 14, 70, 50 + s * 22, 86); line(x, '#e02a66', 6) } ell(x, 50, 50, 8, 8); fillR(x, '#e02a66', 50, 50, 8) },
  scrap(x) { shadow(x, 50, 84, 34, 6); poly(x, [22, 70, 40, 46, 52, 60, 66, 40, 80, 72, 54, 80]); fillV(x, '#4a4d52', 40, 80, 0.3); gear(x, 64, 62, 12, 7, '#5a5d62'); for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40 + i * 10, 40); x.quadraticCurveTo(36 + i * 10, 26, 44 + i * 10, 14); line(x, 'rgba(110,110,110,.55)', 3) } },
  sludge(x) { ART.flask(x); x.save(); ell(x, 50, 62, 26, 24); x.clip(); rr(x, 20, 52, 60, 46, 0); fillV(x, '#4a5a2a', 52, 90, 0.2); x.restore(); for (const [a, b, r] of [[44, 34, 5], [56, 22, 4], [48, 10, 3]]) { ell(x, a, b, r, r); x.fillStyle = 'rgba(110,130,60,.7)'; x.fill() } },
}
export const PART_ART = Object.keys(ART)

// Обводка и цвет по стилю мира (если набор листов есть).
export function styled(c, look, thin) {
  const G = globalThis.Golem
  try { if (look && G && G.flora2d && G.flora2d.stylize) G.flora2d.stylize(c, look, { thin }) } catch (_) {}
  return c
}
// Холст size x size с рисунком в 100 x 100 и полем для обводки.
function square(size, draw) {
  const c = canvasOf(size, size), x = c.getContext('2d', { willReadFrequently: true }), pad = Math.max(2, size * 0.04)
  x.translate(pad, pad); x.scale((size - pad * 2) / 100, (size - pad * 2) / 100)
  draw(x)
  return c
}
export function drawPart(part, size, look) {
  const key = kitKey('part:', part)
  if (sheetHas(key)) { const c = sheetCanvas(key, size, size); if (c) return styled(c, look, size < 72) }
  const f = ART[part] || ART.scrap
  return styled(square(size, f), look, size < 72)
}

// ---------- готовое из деталей ----------
const countOf = (parts, p) => parts.filter((q) => q === p).length
function burger(x, parts) {
  const has = (p) => parts.includes(p)
  let y = 86
  shadow(x, 50, 90, 40, 6)
  if (has('bun')) { bunBottom(x, 50, y - 6, 80, 14); y -= 13 }
  const layer = (h, fn) => { fn(y - h / 2, h); y -= h * 0.72 }
  for (let i = 0; i < countOf(parts, 'patty'); i++) layer(18, (cy, h) => patty(x, 50, cy, 78, h, '#7a4a2e', true))
  for (let i = 0; i < countOf(parts, 'meat'); i++) layer(18, (cy, h) => disc(x, 50, cy, 78, h, '#d8707a'))
  if (has('cheese')) layer(12, (cy) => cheeseSlice(x, 50, cy, 84, 18))
  if (has('tomato')) layer(10, (cy, h) => { for (const a of [32, 56, 72]) { ell(x, a, cy, 14, h * 0.5); fillV(x, '#e8453c', cy - 5, cy + 5); ell(x, a, cy - 1, 9, h * 0.25); x.fillStyle = '#ff8a7a'; x.fill() } })
  if (has('lettuce')) layer(10, (cy) => leafFrill(x, 50, cy, 86, 14, '#6cc04a'))
  if (has('bun')) bunTop(x, 50, y + 2, 80, 34)
}
function cup(x, parts) {
  const has = (p) => parts.includes(p)
  shadow(x, 50, 90, 36, 6); ell(x, 48, 84, 40, 8); fillV(x, '#ffffff', 76, 92)
  mug(x, 46, 62, 56, 42, '#ffffff')
  if (has('coffee')) { ell(x, 46, 42, 25, 8); fillR(x, '#6b3f24', 46, 42, 25); ell(x, 39, 41, 8, 2.4); x.fillStyle = 'rgba(255,235,200,.45)'; x.fill() }
  if (has('foam')) { for (const [a, b, r] of [[34, 38, 11], [46, 33, 13], [58, 38, 11], [46, 40, 12]]) { ell(x, a, b, r, r * 0.75); fillR(x, '#fbf3e4', a, b, r) } x.beginPath(); x.moveTo(46, 40); x.bezierCurveTo(38, 30, 42, 26, 46, 32); x.bezierCurveTo(50, 26, 54, 30, 46, 40); x.fillStyle = '#c89a6a'; x.fill() }
  if (has('choco')) { x.beginPath(); for (let i = 0; i < 4; i++) { x.moveTo(30 + i * 8, 30); x.quadraticCurveTo(34 + i * 8, 40, 30 + i * 8 + 6, 44) } line(x, '#5a3320', 3); rr(x, 62, 20, 10, 18, 2); fillV(x, '#5a3320', 20, 38) }
}
function pizza(x, parts) {
  const has = (p) => parts.includes(p)
  shadow(x, 50, 78, 46, 10)
  if (has('base')) { ell(x, 50, 58, 46, 26); fillR(x, '#d89a4a', 50, 58, 46); ell(x, 50, 56, 39, 21); fillR(x, '#f0d29a', 50, 56, 39) } else { ell(x, 50, 58, 42, 22); fillR(x, '#f1dfb8', 50, 58, 42) }
  if (has('sauce')) { ell(x, 50, 56, 36, 19); fillR(x, '#d23a2a', 50, 56, 36) }
  if (has('cheese')) for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 8 + (i % 3) * 9; ell(x, 50 + Math.cos(a) * r, 56 + Math.sin(a) * r * 0.5, 9, 5, a); x.fillStyle = '#ffd860'; x.fill() }
  if (has('salami')) for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, r = 20; ell(x, 50 + Math.cos(a) * r, 56 + Math.sin(a) * r * 0.5, 7, 4.2); fillR(x, '#b8323a', 50 + Math.cos(a) * r, 56 + Math.sin(a) * r * 0.5, 7) }
  if (has('mushroom')) for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.9, r = 12 + (i % 2) * 14; const px = 50 + Math.cos(a) * r, py = 56 + Math.sin(a) * r * 0.5; x.beginPath(); x.ellipse(px, py, 6, 4, 0, Math.PI, 0); x.closePath(); x.fillStyle = '#c9a27a'; x.fill(); rr(x, px - 1.5, py, 3, 3, 1); x.fillStyle = '#f2e6d2'; x.fill() }
}
function robot(x, parts) {
  const has = (p) => parts.includes(p)
  shadow(x, 50, 92, 34, 5)
  if (has('wheel')) for (const a of [32, 68]) { ell(x, a, 82, 12, 12); fillR(x, '#34373d', a, 82, 12); ell(x, a, 82, 5, 5); fillR(x, '#b8c0ca', a, 82, 5) }
  if (has('battery')) { rr(x, 66, 50, 14, 22, 3); fillV(x, '#ffd23d', 50, 72); poly(x, [74, 53, 69, 62, 73, 62, 71, 69, 77, 60, 73, 60]); x.fillStyle = '#24272c'; x.fill() }
  if (has('body')) { rr(x, 30, 44, 40, 34, 8); fillV(x, '#5a8fd8', 44, 78); rr(x, 37, 51, 26, 14, 4); x.fillStyle = shade('#5a8fd8', -0.3); x.fill(); dot(x, 44, 58, 3, '#ffd23d'); dot(x, 56, 58, 3, '#4fe08a') }
  if (has('arm')) for (const s of [-1, 1]) { x.save(); x.translate(50 + s * 21, 50); x.rotate(-s * 0.45); dot(x, 0, 0, 6, '#5a6370'); rr(x, -5, 0, 10, 24, 5); fillV(x, '#8a95a5', 0, 24, 0.4); poly(x, [-6, 24, 6, 24, 9, 33, 3, 29, -3, 29, -9, 33]); x.fillStyle = '#c8ccd4'; x.fill(); x.restore() }
  if (has('head')) { rr(x, 48, 6, 4, 10, 2); x.fillStyle = '#9aa3ad'; x.fill(); dot(x, 50, 7, 3.5, '#ff5a5a'); rr(x, 34, 14, 32, 28, 9); fillV(x, '#d8dee8', 14, 42); rr(x, 38, 21, 24, 12, 6); x.fillStyle = '#1d2633'; x.fill(); dot(x, 45, 27, 3, '#6ef0ff'); dot(x, 55, 27, 3, '#6ef0ff') }
}
function flask(x, parts) {
  const tint = parts.filter((p) => p !== 'brew' && p !== 'flask').map((p) => (PARTS[p] || {}).color).filter(Boolean)
  let col = parts.includes('brew') ? '#4aa8e8' : null
  for (const t of tint) col = col ? mixHex(col, t, 0.55) : t
  shadow(x, 50, 92, 30, 5)
  rr(x, 43, 4, 14, 12, 3); fillV(x, '#b8865a', 4, 16)
  rr(x, 44, 14, 12, 22, 2); x.fillStyle = 'rgba(207,232,246,.85)'; x.fill()
  ell(x, 50, 62, 30, 28); x.fillStyle = 'rgba(207,232,246,.7)'; x.fill()
  if (col) { x.save(); ell(x, 50, 62, 28, 26); x.clip(); rr(x, 18, 52, 64, 44, 0); fillV(x, col, 52, 90, 0.45); x.restore(); for (const [a, b, r] of [[42, 70, 3], [56, 78, 2.4], [52, 64, 2]]) dot(x, a, b, r, 'rgba(255,255,255,.75)') }
  shine(x, 38, 54, 6, 11, 0.3)
  if (tint.length >= 2) for (let i = 0; i < 4; i++) { const px = 30 + i * 14, py = 26 + (i % 2) * 10; poly(x, [px, py - 4, px + 1.4, py - 1.4, px + 4, py, px + 1.4, py + 1.4, px, py + 4, px - 1.4, py + 1.4, px - 4, py, px - 1.4, py - 1.4]); x.fillStyle = '#fff6b0'; x.fill() }
}
function bouquet(x, parts) {
  const flowers = parts.filter((p) => p === 'rose' || p === 'tulip' || p === 'sunflower'), ferns = countOf(parts, 'fern')
  const n = flowers.length
  for (let i = 0; i < ferns; i++) for (const s of [-1, 1]) { x.save(); x.translate(50 + s * (14 + i * 6), 6 + i * 4); x.rotate(s * (0.5 + i * 0.15)); x.translate(-30, -6); x.scale(0.6, 0.6); ART.fern(x); x.restore() }
  flowers.forEach((f, i) => {
    const a = n === 1 ? 0 : -0.5 + (i / (n - 1)) * 1.0, px = 50 + Math.sin(a) * 22, py = 30 - Math.cos(a) * 6 + (i % 2) * 6
    x.beginPath(); x.moveTo(50, 70); x.lineTo(px, py + 8); line(x, '#3f7a2a', 3)
    flower(x, f, px, py, f === 'sunflower' ? 17 : 14)
  })
  if (parts.includes('wrap')) { x.beginPath(); x.moveTo(22, 40); x.lineTo(78, 40); x.lineTo(54, 94); x.lineTo(46, 94); x.closePath(); fillV(x, '#d9b98a', 40, 94); x.beginPath(); x.moveTo(22, 40); x.quadraticCurveTo(36, 50, 50, 44); x.quadraticCurveTo(64, 50, 78, 40); line(x, '#b8955e', 2.5) }
  if (parts.includes('bow')) { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(50, 70); x.quadraticCurveTo(50 + s * 20, 58, 50 + s * 18, 74); x.quadraticCurveTo(50 + s * 14, 80, 50, 72); x.closePath(); fillV(x, '#ff3d7a', 58, 80) } ell(x, 50, 71, 4, 4); x.fillStyle = '#e02a66'; x.fill() }
}
// Без главной детали: кучка деталей на подносе.
function pile(x, parts) {
  const n = parts.length
  parts.slice(0, 5).forEach((p, i) => {
    const k = n === 1 ? 1 : 0.62, a = n === 1 ? 0 : (i / n) * Math.PI * 2 - 1.2, r = n === 1 ? 0 : 18
    x.save(); x.translate(50 + Math.cos(a) * r - 50 * k, 52 + Math.sin(a) * r * 0.6 - 50 * k); x.scale(k, k); (ART[p] || ART.scrap)(x); x.restore()
  })
}
const PRODUCT = { burger, cup, pizza, robot, flask, bouquet }
// Готовое из слоёв листа: порядок слоёв, сдвиг стопки бургера (доли высоты кадра), цвет жидкости колбы.
function mixOf(parts) {
  const tint = parts.filter((p) => p !== 'brew' && p !== 'flask').map((p) => (PARTS[p] || {}).color).filter(Boolean)
  let col = parts.includes('brew') ? '#4aa8e8' : null
  for (const t of tint) col = col ? mixHex(col, t, 0.55) : t
  return col
}
export function sheetLayers(parts) {
  const kind = productLook(parts), has = (p) => parts.includes(p), n = (p) => parts.filter((q) => q === p).length
  const L = (k) => kind + ':' + k
  if (kind === 'burger') {
    const F = family('burger')
    if (!F) return null
    const map = { patty: 'patty', meat: 'meat', cheese: 'cheese', lettuce: 'salad', tomato: 'tomato' }
    const mid = []
    for (const [p, k] of Object.entries(map)) for (let i = 0; i < n(p); i++) if (F.layers[k]) mid.push(k)
    mid.sort((a, b) => F.layers[a].y0 - F.layers[b].y0)
    const seq = (has('bun') ? ['bun-bottom'] : []).concat(mid, has('bun') ? ['bun-top'] : [])
    const out = [], fh = 160
    let top = null
    for (const k of seq) {
      const g = F.layers[k]
      const y = top == null ? g.y0 : top - g.h * (k === 'bun-top' ? 0.12 : 0.28)
      out.push({ key: L(k), dy: ((y - g.y0) * F.k) / fh })
      top = y + g.h
    }
    return out
  }
  if (kind === 'pizza') return [has('base') ? 'base' : 'dough', 'sauce', 'cheese', 'salami', 'mushroom'].filter((k, i) => i === 0 || has(k)).map((k) => ({ key: L(k) }))
  if (kind === 'cup') return ['cup', 'coffee', 'foam', 'choco'].filter((k, i) => i === 0 || has(k)).map((k) => ({ key: L(k) }))
  if (kind === 'robot') return ['wheel', 'body', 'battery', 'arm', 'head'].filter(has).map((k) => ({ key: L(k) }))
  if (kind === 'flask') { const col = mixOf(parts); return (col ? [{ key: L('liquid'), tint: col }] : []).concat([{ key: L('glass') }]) }
  if (kind === 'bouquet') {
    const fl = parts.filter((p) => p === 'rose' || p === 'tulip' || p === 'sunflower').slice(0, 5)
    const slots = [[2], [1, 3], [1, 2, 3], [0, 1, 3, 4], [0, 1, 2, 3, 4]][Math.max(0, fl.length - 1)] || []
    const out = []
    for (let i = 0; i < Math.min(2, n('fern')); i++) out.push({ key: L('fern' + i) })
    if (has('wrap')) out.push({ key: L('wrapBack') })
    fl.forEach((f, i) => out.push({ key: L(f + slots[i]) }))
    if (has('wrap')) out.push({ key: L('wrap') })
    if (has('bow')) out.push({ key: L('bow') })
    return out
  }
  return null
}
export function drawProduct(parts, size, look) {
  const lay = sheetLayers(parts)
  if (lay && lay.length && lay.every((l) => sheetHas(l.key))) { const c = layersCanvas(lay, size); if (c) return styled(c, look, size < 72) }
  const kind = productLook(parts), f = PRODUCT[kind]
  return styled(square(size, (x) => (f ? f(x, parts) : pile(x, parts))), look, size < 72)
}
