/*
 * genre-shop2d-room.js: рисунки лавки движка «мастерская, магазин, кухня» (genre-shop2d.js), которых нет в наборе
 * look2d: станции (гриль, фритюр, автомат газировки, кофемашина, капучинатор, печь, пресс, токарный станок, паяльный
 * стол, котёл, ступка, стол упаковки, катушки лент), ящики с горкой деталей, подносы (тарелка, блюдце, доска для пиццы,
 * подставка, стол), мусорка, прилавок, стена с окном и дверью, пол. Всё рисуется один раз в холсте слоями (объём
 * градиентом, блики, заклёпки, швы) и проходит обводку стиля мира (Golem.flora2d.stylize), как листы набора.
 *
 *   stationArt(look, w, slots, look2d) -> { canvas, slots: [{ x, y }] доли холста }
 *   crateArt(kind, part, w, look2d)  plateArt(kind, w, look2d)  trashArt(w, look2d)
 *   counterArt(kind, w, h, look2d, shop)  wallArt(kind, w, h, look2d, shop, time)  floorArt(kind, w, h, look2d, shop)
 *   doorArt(kind, w, h, look2d)  boardArt(w, h, look2d)  ROOM[kind]: цвета вида лавки
 */
import { shade, canvasOf, rr, ell, poly, fillV, fillR, line, dot, shine, shadow, styled, drawPart } from './genre-shop2d-art.js'
import { sheetHas, sheetCanvas, kitKey, station, sheetFrame, roomMeta, hasNormals } from './genre-shop2d-sheet.js'

// Цвета вида лавки (kit.look): стена и её низ, пол (две краски), прилавок (верх и перед), акцент.
export const ROOM = {
  diner: { wall: '#f4efe6', wall2: '#d8343a', floor: ['#eeeeea', '#3a3c46'], top: '#d9dde2', front: '#d8343a', accent: '#ffcf3d', crate: 'crate', tile: 'check' },
  cafe: { wall: '#ecd6b6', wall2: '#7a4a2e', floor: ['#a8754a', '#93643c'], top: '#5a3a26', front: '#8a5a3a', accent: '#2f7d5b', crate: 'crate', tile: 'plank' },
  pizzeria: { wall: '#b5523b', wall2: '#f1e3c8', floor: ['#c46a3c', '#b35d33'], top: '#eeeae2', front: '#2e7d4a', accent: '#e03a2f', crate: 'crate', tile: 'terra', brick: true },
  workshop: { wall: '#5d6b78', wall2: '#3b4550', floor: ['#5a6068', '#50565e'], top: '#9aa3ad', front: '#2f3a46', accent: '#ffb020', crate: 'tote', tile: 'plate' },
  alchemy: { wall: '#6f6a8a', wall2: '#4a4466', floor: ['#5a5470', '#4e4964'], top: '#5a3a22', front: '#3a2416', accent: '#b06bff', crate: 'barrel', tile: 'stone', stone: true },
  florist: { wall: '#f3e6ea', wall2: '#8fc79a', floor: ['#c9a37a', '#b8936c'], top: '#e8d6b8', front: '#7fb88a', accent: '#ff7ab6', crate: 'bucket', tile: 'plank' },
}
const roomOf = (kind, shop) => { const R = { ...(ROOM[kind] || ROOM.diner) }; if (shop) { if (shop.wall) R.wall = shop.wall; if (shop.floor) R.floor = [shop.floor, shade(shop.floor, -0.08)]; if (shop.accent) { R.accent = shop.accent; R.front = shop.accent } } return R }
export { roomOf }

const STEEL = '#b9c0c8', DARK = '#3a3f46', WOOD = '#9a6a3e'
const rivets = (x, pts, r) => { for (let i = 0; i < pts.length; i += 2) { dot(x, pts[i], pts[i + 1], r, shade(STEEL, -0.35)); dot(x, pts[i] - r * 0.3, pts[i + 1] - r * 0.3, r * 0.4, '#ffffff') } }
// Корпус станции: короб с объёмом, ножки, тень.
function cabinet(x, X, Y, w, h, col, o = {}) {
  shadow(x, X + w / 2, Y + h + 2, w * 0.55, 6)
  if (o.legs) for (const lx of [X + 8, X + w - 14]) { rr(x, lx, Y + h - 4, 6, 10, 2); x.fillStyle = shade(col, -0.5); x.fill() }
  rr(x, X, Y, w, h, o.r == null ? 6 : o.r); fillV(x, col, Y, Y + h, 0.25)
  rr(x, X + 3, Y + 3, w - 6, 5, 2); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill()
}
function knob(x, cx, cy, r, col) { dot(x, cx, cy, r, shade(col || DARK, 0)); dot(x, cx, cy, r * 0.6, shade(col || DARK, 0.3)); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx, cy - r * 0.8); line(x, '#ffffff', 1.4) }
function glass(x, X, Y, w, h, col) { rr(x, X, Y, w, h, 6); const g = x.createLinearGradient(X, Y, X, Y + h); g.addColorStop(0, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.35)); x.fillStyle = g; x.fill(); poly(x, [X + w * 0.15, Y + 3, X + w * 0.35, Y + 3, X + w * 0.12, Y + h - 3, X + 3, Y + h - 3]); x.fillStyle = 'rgba(255,255,255,.18)'; x.fill() }
function flames(x, cx, cy, w, n) { for (let i = 0; i < n; i++) { const fx = cx - w / 2 + (w * (i + 0.5)) / n; x.beginPath(); x.moveTo(fx - 6, cy); x.quadraticCurveTo(fx - 7, cy - 10, fx, cy - 20 - (i % 2) * 5); x.quadraticCurveTo(fx + 7, cy - 10, fx + 6, cy); x.closePath(); fillV(x, '#ff8a1c', cy - 22, cy, 0.5); x.beginPath(); x.moveTo(fx - 3, cy); x.quadraticCurveTo(fx, cy - 12, fx + 3, cy); x.fillStyle = '#ffe36a'; x.fill() } }

// Станции в поле 160 x 120. slots(n): места деталей (в тех же единицах).
const ST = {
  grill: {
    draw(x) {
      cabinet(x, 10, 50, 140, 62, STEEL, { legs: true })
      for (let i = 0; i < 3; i++) knob(x, 40 + i * 40, 92, 6)
      poly(x, [18, 52, 142, 52, 132, 26, 28, 26]); fillV(x, '#2a2a2e', 26, 52, 0.15)
      x.save(); poly(x, [18, 52, 142, 52, 132, 26, 28, 26]); x.clip(); const g = x.createRadialGradient(80, 46, 4, 80, 46, 70); g.addColorStop(0, 'rgba(255,120,30,.55)'); g.addColorStop(1, 'rgba(255,80,20,0)'); x.fillStyle = g; x.fillRect(0, 20, 160, 40)
      for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(30 + i * 9.5, 27); x.lineTo(22 + i * 11, 51); line(x, '#6a6a72', 2.2) } x.restore()
      rr(x, 14, 48, 132, 6, 3); fillV(x, STEEL, 48, 54)
    },
    slots: (n) => (n === 1 ? [[80, 38]] : n === 2 ? [[56, 38], [104, 38]] : [[44, 38], [80, 38], [116, 38]]),
  },
  fryer: {
    draw(x) {
      cabinet(x, 22, 46, 116, 66, STEEL, { legs: true })
      rr(x, 30, 72, 100, 30, 4); fillV(x, shade(STEEL, -0.12), 72, 102); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(40 + i * 20, 78); x.lineTo(40 + i * 20, 96); line(x, shade(STEEL, -0.3), 2) }
      poly(x, [28, 48, 132, 48, 124, 26, 36, 26]); fillV(x, '#e0a92a', 26, 48, 0.35)
      for (const [a, b] of [[60, 36], [92, 40], [76, 31], [108, 33]]) { ell(x, a, b, 3, 2); x.fillStyle = 'rgba(255,240,180,.8)'; x.fill() }
      x.beginPath(); x.moveTo(50, 30); x.lineTo(46, 8); x.lineTo(60, 8); line(x, DARK, 4); x.beginPath(); x.moveTo(110, 30); x.lineTo(114, 8); x.lineTo(100, 8); line(x, DARK, 4)
      knob(x, 120, 62, 6, '#c0392b')
    },
    slots: (n) => (n === 1 ? [[80, 34]] : n === 2 ? [[62, 34], [98, 34]] : [[54, 34], [80, 34], [106, 34]]),
  },
  soda: {
    draw(x) {
      cabinet(x, 26, 8, 108, 104, '#c0392b', { r: 10 })
      rr(x, 34, 14, 92, 30, 6); fillV(x, '#ffffff', 14, 44, 0.1)
      for (let i = 0; i < 3; i++) { const cx = 50 + i * 30; rr(x, cx - 11, 18, 22, 22, 5); fillV(x, ['#ff6b3d', '#3fbf6a', '#3f8fd8'][i], 18, 40, 0.3); dot(x, cx, 29, 5, '#ffffff') }
      for (let i = 0; i < 3; i++) { const cx = 50 + i * 30; rr(x, cx - 4, 46, 8, 14, 2); fillV(x, STEEL, 46, 60); rr(x, cx - 7, 46, 14, 4, 2); x.fillStyle = DARK; x.fill() }
      rr(x, 34, 86, 92, 10, 3); fillV(x, '#2a2a2e', 86, 96, 0.2); for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(40 + i * 10, 88); x.lineTo(40 + i * 10, 94); line(x, '#55555c', 1.5) }
    },
    slots: (n) => (n === 1 ? [[80, 82]] : [[60, 82], [100, 82], [80, 82]].slice(0, n)),
  },
  espresso: {
    draw(x) {
      cabinet(x, 18, 20, 124, 92, '#c9ced4', { r: 12 })
      rr(x, 18, 20, 124, 26, 12); fillV(x, '#8a5a3a', 20, 46, 0.3)
      ell(x, 80, 33, 9, 9); fillR(x, '#ffffff', 80, 33, 9); x.beginPath(); x.moveTo(80, 33); x.lineTo(85, 28); line(x, '#c0392b', 1.6)
      for (const cx of [52, 108]) { rr(x, cx - 12, 48, 24, 10, 3); fillV(x, DARK, 48, 58); rr(x, cx - 4, 58, 8, 6, 2); x.fillStyle = STEEL; x.fill(); rr(x, cx + 10, 50, 22, 5, 2); x.fillStyle = '#2a2a2e'; x.fill() }
      rr(x, 26, 90, 108, 10, 3); fillV(x, '#3a3a40', 90, 100, 0.2); for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(32 + i * 10, 92); x.lineTo(32 + i * 10, 98); line(x, '#5a5a62', 1.4) }
      x.beginPath(); x.moveTo(140, 60); x.quadraticCurveTo(152, 70, 146, 86); line(x, STEEL, 3)
    },
    slots: (n) => (n === 1 ? [[52, 86]] : n === 2 ? [[52, 86], [108, 86]] : [[44, 86], [80, 86], [116, 86]]),
  },
  steamer: {
    draw(x) {
      cabinet(x, 40, 22, 80, 90, '#d6dbe0', { r: 14 })
      ell(x, 80, 44, 16, 16); fillR(x, '#ffffff', 80, 44, 16); for (let i = 0; i < 8; i++) { const a = -2.4 + i * 0.6; x.beginPath(); x.moveTo(80 + Math.cos(a) * 12, 44 + Math.sin(a) * 12); x.lineTo(80 + Math.cos(a) * 15, 44 + Math.sin(a) * 15); line(x, DARK, 1.2) } x.beginPath(); x.moveTo(80, 44); x.lineTo(88, 38); line(x, '#c0392b', 2)
      x.beginPath(); x.moveTo(116, 52); x.quadraticCurveTo(134, 54, 132, 82); line(x, STEEL, 4)
      knob(x, 62, 72, 6); knob(x, 98, 72, 6)
      rr(x, 46, 92, 68, 9, 3); fillV(x, '#3a3a40', 92, 101, 0.2)
    },
    slots: (n) => [[80, 88], [60, 88], [100, 88]].slice(0, Math.max(1, n)),
  },
  oven: {
    draw(x) {
      cabinet(x, 14, 12, 132, 100, '#454c56', { r: 10, legs: true })
      rr(x, 22, 20, 116, 10, 4); x.fillStyle = shade('#454c56', 0.2); x.fill(); for (let i = 0; i < 4; i++) knob(x, 40 + i * 26, 25, 4, '#d9dde2')
      rr(x, 24, 36, 112, 60, 8); fillV(x, '#2a2d33', 36, 96)
      x.save(); rr(x, 30, 42, 100, 48, 6); x.clip(); const g = x.createRadialGradient(80, 84, 6, 80, 70, 70); g.addColorStop(0, '#ffb347'); g.addColorStop(0.5, '#c4491d'); g.addColorStop(1, '#3a1a10'); x.fillStyle = g; x.fillRect(30, 42, 100, 48)
      for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(34, 80 + (i % 2)); x.lineTo(126, 80 + (i % 2)); line(x, 'rgba(60,30,20,.4)', 1) } flames(x, 80, 90, 90, 6); x.restore()
      poly(x, [30, 42, 60, 42, 40, 90, 30, 90]); x.fillStyle = 'rgba(255,255,255,.14)'; x.fill()
      rr(x, 40, 98, 80, 6, 3); fillV(x, STEEL, 98, 104)
    },
    slots: (n) => (n === 1 ? [[80, 74]] : n === 2 ? [[58, 74], [102, 74]] : [[48, 74], [80, 74], [112, 74]]),
  },
  press: {
    draw(x) {
      shadow(x, 80, 114, 64, 6)
      rr(x, 24, 8, 16, 104, 4); fillV(x, '#e0a020', 8, 112); rr(x, 120, 8, 16, 104, 4); fillV(x, '#e0a020', 8, 112)
      rr(x, 18, 4, 124, 18, 5); fillV(x, '#e0a020', 4, 22, 0.3); for (let i = 0; i < 6; i++) { poly(x, [26 + i * 20, 22, 36 + i * 20, 22, 30 + i * 20, 30, 20 + i * 20, 30]); x.fillStyle = i % 2 ? '#2a2a2e' : '#ffd040'; x.fill() }
      rr(x, 70, 22, 20, 26, 3); fillV(x, STEEL, 22, 48); rr(x, 46, 46, 68, 14, 4); fillV(x, '#7a828c', 46, 60, 0.3)
      rr(x, 18, 88, 124, 24, 5); fillV(x, '#5d6670', 88, 112, 0.25); rr(x, 40, 82, 80, 8, 3); fillV(x, '#9aa3ad', 82, 90)
      rivets(x, [26, 100, 134, 100, 26, 12, 134, 12], 2.4)
      dot(x, 132, 64, 5, '#c0392b'); dot(x, 130, 62, 2, '#ff8a80')
    },
    slots: (n) => [[80, 78], [56, 78], [104, 78]].slice(0, Math.max(1, n)),
  },
  lathe: {
    draw(x) {
      cabinet(x, 8, 66, 144, 46, '#3f6f8a', { legs: true })
      rr(x, 12, 54, 136, 14, 4); fillV(x, '#9aa3ad', 54, 68, 0.3)
      rr(x, 12, 22, 38, 34, 6); fillV(x, '#3f6f8a', 22, 56); ell(x, 54, 40, 6, 14); fillR(x, STEEL, 54, 40, 14); for (let i = 0; i < 3; i++) { rr(x, 56, 30 + i * 8, 7, 3, 1); x.fillStyle = DARK; x.fill() }
      rr(x, 118, 30, 30, 26, 5); fillV(x, '#3f6f8a', 30, 56); rr(x, 104, 38, 16, 6, 3); fillV(x, STEEL, 38, 44)
      knob(x, 30, 84, 6); knob(x, 54, 84, 6); rr(x, 96, 76, 44, 14, 3); x.fillStyle = '#2a2a2e'; x.fill(); dot(x, 104, 83, 3, '#3fdf6a'); dot(x, 116, 83, 3, '#ffcf3d')
      for (const [a, b] of [[70, 50], [86, 48], [94, 51]]) { x.beginPath(); x.arc(a, b, 4, 3.4, 6); line(x, '#d9dde2', 1.2) }
    },
    slots: (n) => (n === 1 ? [[84, 40]] : n === 2 ? [[76, 40], [96, 40]] : [[70, 40], [86, 40], [102, 40]]),
  },
  solder: {
    draw(x) {
      cabinet(x, 8, 64, 144, 48, '#7a5a3a', { r: 4, legs: true })
      rr(x, 6, 58, 148, 10, 3); fillV(x, '#9a7448', 58, 68, 0.3)
      rr(x, 34, 50, 92, 12, 3); x.fillStyle = '#3fa06a'; x.fill(); for (let i = 0; i < 8; i++) dot(x, 40 + i * 11, 56, 1.6, '#d9f5c0')
      x.beginPath(); x.moveTo(140, 58); x.lineTo(140, 20); x.lineTo(112, 12); line(x, DARK, 4); ell(x, 104, 16, 18, 9, 0.2); fillV(x, '#d9dde2', 7, 25); ell(x, 104, 18, 12, 5, 0.2); x.fillStyle = 'rgba(180,220,255,.6)'; x.fill()
      x.beginPath(); x.moveTo(18, 56); x.lineTo(36, 36); line(x, '#c0392b', 5); x.beginPath(); x.moveTo(36, 36); x.lineTo(46, 24); line(x, STEEL, 2.5)
      x.beginPath(); x.moveTo(46, 24); x.quadraticCurveTo(52, 14, 48, 6); line(x, 'rgba(220,220,220,.6)', 2)
      rr(x, 120, 80, 24, 14, 3); x.fillStyle = '#2a2a2e'; x.fill(); dot(x, 127, 87, 3, '#ff5a3a')
    },
    slots: (n) => [[80, 50], [56, 50], [104, 50]].slice(0, Math.max(1, n)),
  },
  cauldron: {
    draw(x) {
      shadow(x, 80, 114, 60, 7)
      for (const lx of [36, 124]) { x.beginPath(); x.moveTo(lx, 112); x.lineTo(80 + (lx - 80) * 0.6, 60); line(x, '#4a3a2a', 5) }
      rr(x, 40, 98, 80, 10, 4); x.fillStyle = '#5a4030'; x.fill(); flames(x, 80, 106, 70, 5)
      ell(x, 80, 64, 54, 38); fillR(x, '#33343c', 80, 64, 54)
      ell(x, 80, 34, 54, 12); fillV(x, '#4a4b55', 22, 46); ell(x, 80, 35, 46, 9); fillV(x, '#5fe06a', 26, 44, 0.4)
      for (const [a, b, r] of [[62, 34, 5], [92, 36, 4], [80, 31, 3], [104, 33, 3]]) { ell(x, a, b, r, r * 0.7); x.fillStyle = '#b8ffa8'; x.fill() }
      shine(x, 56, 58, 10, 18, 0.3)
    },
    slots: (n) => (n === 1 ? [[80, 32]] : n === 2 ? [[64, 32], [96, 32]] : [[56, 32], [80, 32], [104, 32]]),
  },
  mortar: {
    draw(x) {
      cabinet(x, 30, 70, 100, 42, WOOD, { r: 4, legs: true })
      rr(x, 26, 64, 108, 10, 3); fillV(x, shade(WOOD, 0.15), 64, 74)
      x.beginPath(); x.moveTo(46, 30); x.quadraticCurveTo(48, 66, 80, 66); x.quadraticCurveTo(112, 66, 114, 30); x.closePath(); fillV(x, '#a8a39a', 30, 66, 0.3)
      ell(x, 80, 30, 34, 8); fillV(x, '#6e6a62', 22, 38)
      x.beginPath(); x.moveTo(96, 34); x.lineTo(124, 4); line(x, '#cfc9bd', 9); x.beginPath(); x.moveTo(96, 34); x.lineTo(124, 4); line(x, '#e8e2d6', 3)
      for (const [a, b] of [[60, 50], [96, 46], [76, 56]]) dot(x, a, b, 1.8, 'rgba(60,55,50,.5)')
    },
    slots: (n) => [[74, 30], [60, 30], [90, 30]].slice(0, Math.max(1, n)),
  },
  wrapper: {
    draw(x) {
      cabinet(x, 8, 66, 144, 46, '#c8a27a', { r: 4, legs: true })
      rr(x, 4, 58, 152, 12, 3); fillV(x, '#e6cfae', 58, 70, 0.2)
      rr(x, 20, 26, 120, 10, 4); fillV(x, '#8a6a4a', 26, 36); ell(x, 80, 38, 54, 12); fillV(x, '#f2e6cc', 26, 50, 0.3); ell(x, 132, 38, 4, 12); fillV(x, '#d8c8a8', 26, 50)
      poly(x, [32, 48, 128, 48, 136, 60, 24, 60]); fillV(x, '#f6ecd6', 48, 60, 0.15)
      for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(40 + i * 40, 26); x.lineTo(40 + i * 40, 14); line(x, '#8a6a4a', 3) }
    },
    slots: (n) => (n === 1 ? [[80, 56]] : n === 2 ? [[56, 56], [104, 56]] : [[44, 56], [80, 56], [116, 56]]),
  },
  ribbon: {
    draw(x) {
      cabinet(x, 20, 70, 120, 42, '#c8a27a', { r: 4, legs: true })
      rr(x, 16, 62, 128, 10, 3); fillV(x, '#e6cfae', 62, 72, 0.2)
      rr(x, 22, 14, 6, 50, 2); x.fillStyle = '#8a6a4a'; x.fill(); rr(x, 132, 14, 6, 50, 2); x.fill(); rr(x, 22, 26, 116, 4, 2); x.fill()
      const cols = ['#e0314f', '#ffc928', '#7ab8ff', '#b06bff']
      cols.forEach((c, i) => { const cx = 44 + i * 24; rr(x, cx - 11, 18, 22, 6, 2); fillV(x, '#e6cfae', 18, 24); rr(x, cx - 9, 23, 18, 20, 2); fillV(x, c, 23, 43, 0.35); for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(cx - 9, 26 + k * 5); x.lineTo(cx + 9, 27 + k * 5); line(x, shade(c, -0.25), 0.8) } rr(x, cx - 11, 42, 22, 6, 2); fillV(x, '#e6cfae', 42, 48); x.beginPath(); x.moveTo(cx + 6, 43); x.quadraticCurveTo(cx + 10, 54, cx + 2, 62); line(x, c, 3) })
    },
    slots: (n) => [[80, 64], [56, 64], [104, 64]].slice(0, Math.max(1, n)),
  },
}
export const STATION_LOOKS = Object.keys(ST)

// Мульт (toon): снятые станции сочнее и светлее, как рисованные (фритюрница и автомат не блёклые).
function pop(c) {
  const t = canvasOf(c.width, c.height), x = t.getContext('2d')
  x.filter = 'saturate(1.4) brightness(1.08) contrast(1.06)'; x.drawImage(c, 0, 0)
  const y = c.getContext('2d'); y.clearRect(0, 0, c.width, c.height); y.drawImage(t, 0, 0)
}
// Станция: холст w x 0.75w и места деталей долями холста.
export function stationArt(look, w, n, lk) {
  // Лист со снятых моделей (genre-shop2d-sheet.js): кадр 4 : 3, места деталей из описания листа.
  const key = kitKey('st:', look), meta = station(key.slice(3))
  if (sheetHas(key) && meta) {
    // Холст выше 4 : 3 (высокая фритюрница, печь не мельчают), низ на том же месте: oy — точка опоры по высоте,
    // места деталей в долях прежнего поля w x 0.75w.
    const H = Math.round(w * 0.92), c = sheetCanvas(key, w, H, 'bottom', true), b = w * 0.75
    if (c && lk && lk.style === 'toon') pop(c)
    const toBox = (fx, fy) => { const [p, q] = c._at(fx, fy); return { x: p, y: (q * H - (H - b)) / b } }
    const glow = c && meta.glow ? { ...toBox(meta.glow[0], meta.glow[1]), r: (c._at(meta.glow[0] + meta.glow[2], meta.glow[1])[0] - c._at(meta.glow[0], meta.glow[1])[0]) * w } : null
    if (c) return { canvas: styled(c, lk, w < 140), oy: 1 - (b / 2) / H, glow, slots: (meta.slots[Math.max(1, Math.min(3, n)) - 1] || meta.slots[0]).map(([a, q0]) => { const [p, q] = c._at(a, q0); return { x: p, y: (q * H - (H - b)) / b } }) }
  }
  const S = ST[look] || ST.grill, c = canvasOf(w, w * 0.75), x = c.getContext('2d', { willReadFrequently: true })
  x.scale(w / 160, (w * 0.75) / 120)
  S.draw(x)
  return { canvas: styled(c, lk, w < 140), slots: S.slots(n).map(([a, b]) => ({ x: a / 160, y: b / 120 })) }
}

// Ящик с горкой детали: деревянный ящик, пластиковый короб, бочонок, ведро (цветы стеблями вверх).
export function crateArt(kind, part, w, lk) {
  // Лист: ящик с горкой снят в 3D; нет такой пары, пустой ящик слоями (задник, горка деталей, передняя стенка).
  const full = 'crate:' + kind + ':' + kitKey('part:', part).slice(5)
  if (sheetHas(full)) { const s = sheetCanvas(full, w, w * 0.9, 'bottom', true); if (s) return styled(s, lk, w < 90) }
  if (sheetHas('crate-back:' + kind) && sheetHas('crate-front:' + kind)) {
    const back = sheetCanvas('crate-back:' + kind, w, w * 0.9, 'bottom'), front = sheetCanvas('crate-front:' + kind, w, w * 0.9, 'bottom')
    if (back && front) {
      const pile = drawPart(part, Math.round(w * 0.42), null), x = back.getContext('2d')
      for (const [a, b, r] of [[0.3, 0.34, -0.3], [0.7, 0.34, 0.35], [0.5, 0.27, 0], [0.4, 0.22, -0.15], [0.6, 0.22, 0.2]]) { x.save(); x.translate(a * w, b * w); x.rotate(r); x.drawImage(pile, -pile.width / 2, -pile.height / 2); x.restore() }
      x.drawImage(front, 0, 0)
      if (back._n && front._n) back._n.getContext('2d').drawImage(front._n, 0, 0)
      return styled(back, lk, w < 90)
    }
  }
  const c = canvasOf(w, w * 0.9), x = c.getContext('2d', { willReadFrequently: true }), s = w / 100
  x.scale(s, s)
  const pile = drawPart(part, Math.round(w * 0.5), null)
  shadow(x, 50, 84, 44, 5)
  const back = kind === 'tote' ? '#2f6fb0' : kind === 'barrel' ? '#7a4a28' : kind === 'bucket' ? '#7f9aa8' : '#a8743f'
  poly(x, [10, 34, 90, 34, 86, 44, 14, 44]); x.fillStyle = shade(back, -0.35); x.fill()
  const spots = [[30, 34, -0.3], [70, 34, 0.35], [50, 24, 0], [38, 18, -0.15], [62, 18, 0.2]]
  for (const [a, b, r] of spots) { x.save(); x.translate(a, b); x.rotate(r); x.drawImage(pile, -25, -25, 50, 50); x.restore() }
  if (kind === 'tote') {
    rr(x, 8, 40, 84, 44, 6); fillV(x, back, 40, 84, 0.3); for (let i = 0; i < 4; i++) { rr(x, 18 + i * 18, 50, 10, 24, 3); x.fillStyle = shade(back, -0.25); x.fill() }
    rr(x, 6, 38, 88, 7, 3); fillV(x, shade(back, 0.2), 38, 45)
  } else if (kind === 'barrel') {
    x.beginPath(); x.moveTo(10, 40); x.quadraticCurveTo(4, 62, 12, 84); x.lineTo(88, 84); x.quadraticCurveTo(96, 62, 90, 40); x.closePath(); fillV(x, back, 40, 84, 0.25)
    for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(10 + i * 13.4, 41); x.lineTo(10 + i * 13.4, 83); line(x, shade(back, -0.3), 1.2) }
    for (const y of [48, 76]) { rr(x, 6, y - 3, 88, 6, 2); fillV(x, '#5a5f66', y - 3, y + 3) }
  } else if (kind === 'bucket') {
    poly(x, [10, 40, 90, 40, 82, 84, 18, 84]); fillV(x, back, 40, 84, 0.3); for (const y of [50, 74]) { x.beginPath(); x.moveTo(12 + (y - 40) * 0.18, y); x.lineTo(88 - (y - 40) * 0.18, y); line(x, shade(back, -0.25), 2) }
    ell(x, 50, 40, 41, 4); x.fillStyle = shade(back, 0.25); x.fill()
  } else {
    rr(x, 8, 40, 84, 44, 3); fillV(x, back, 40, 84, 0.2)
    for (const y of [41, 55, 69]) { rr(x, 8, y, 84, 13, 2); fillV(x, shade(back, (y % 2) * 0.05), y, y + 13, 0.15); x.beginPath(); x.moveTo(12, y + 12); x.lineTo(88, y + 12); line(x, shade(back, -0.35), 1) }
    for (const X0 of [8, 84]) { rr(x, X0, 40, 8, 44, 2); fillV(x, shade(back, -0.12), 40, 84) }
    rivets(x, [12, 46, 88, 46, 12, 78, 88, 78], 1.6)
  }
  return styled(c, lk, w < 90)
}

// Поднос (место сборки заказа), вид спереди сверху.
export function plateArt(kind, w, lk) {
  if (sheetHas('tray:' + kind)) { const s = sheetCanvas('tray:' + kind, w, w * 0.5, null, true); if (s) return styled(s, lk, w < 110) }
  const c = canvasOf(w, w * 0.5), x = c.getContext('2d', { willReadFrequently: true })
  x.scale(w / 100, (w * 0.5) / 50)
  shadow(x, 50, 40, 46, 7)
  if (kind === 'board') { rr(x, 82, 20, 18, 8, 4); fillV(x, '#b8864e', 20, 28); ell(x, 46, 26, 42, 16); fillV(x, '#c8945a', 10, 42, 0.2); ell(x, 46, 24, 38, 13); x.fillStyle = '#d6a468'; x.fill(); for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(14 + i * 6, 18 + i * 4); x.lineTo(66 + i * 6, 16 + i * 4); line(x, 'rgba(120,80,40,.2)', 1) } }
  else if (kind === 'stand') { rr(x, 8, 20, 84, 16, 4); fillV(x, '#7a828c', 20, 36, 0.3); poly(x, [12, 20, 88, 20, 80, 8, 20, 8]); fillV(x, '#c3c9d0', 8, 20, 0.2); rivets(x, [16, 28, 84, 28], 2); for (let i = 0; i < 5; i++) { poly(x, [24 + i * 12, 36, 30 + i * 12, 36, 28 + i * 12, 42, 22 + i * 12, 42]); x.fillStyle = i % 2 ? '#2a2a2e' : '#ffd040'; x.fill() } }
  else if (kind === 'table') { poly(x, [4, 30, 96, 30, 86, 8, 14, 8]); fillV(x, '#f6ecd6', 8, 30, 0.15); rr(x, 4, 30, 92, 8, 2); fillV(x, '#c8a27a', 30, 38); for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(20 + i * 12, 9); x.lineTo(14 + i * 14, 29); line(x, 'rgba(160,130,90,.25)', 1) } }
  else {
    const sauc = kind === 'saucer'
    ell(x, 50, 26, sauc ? 36 : 46, sauc ? 13 : 17); fillV(x, '#f4f4f6', 9, 43, 0.12); ell(x, 50, 24, sauc ? 26 : 34, sauc ? 9 : 12); fillV(x, '#e2e4ea', 12, 36, -0.15)
    ell(x, 50, 26, sauc ? 36 : 46, sauc ? 13 : 17); line(x, sauc ? '#5a9fd8' : '#d8343a', 1.4)
    shine(x, 30, 18, 8, 2.5, -0.15)
  }
  return styled(c, lk, w < 110)
}

export function trashArt(w, lk) {
  if (sheetHas('trash')) { const s = sheetCanvas('trash', w, w * 1.1, 'bottom', true); if (s) return styled(s, lk, w < 90) }
  const c = canvasOf(w, w * 1.1), x = c.getContext('2d', { willReadFrequently: true }), s = w / 100
  x.scale(s, s)
  shadow(x, 50, 104, 36, 5)
  poly(x, [20, 30, 80, 30, 74, 104, 26, 104]); fillV(x, '#5f8a6a', 30, 104, 0.25)
  for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(32 + i * 12, 40); x.lineTo(33 + i * 11, 96); line(x, shade('#5f8a6a', -0.3), 3) }
  rr(x, 14, 20, 72, 12, 5); fillV(x, '#4a7055', 20, 32, 0.3); rr(x, 40, 12, 20, 9, 4); fillV(x, '#3a5a44', 12, 21)
  x.save(); x.translate(50, 66); for (let i = 0; i < 3; i++) { x.rotate((Math.PI * 2) / 3); poly(x, [-3, -12, 3, -12, 6, -4, -6, -4]); x.fillStyle = '#e8f5ea'; x.fill() } x.restore()
  return styled(c, lk, w < 90)
}

// Прилавок: столешница и перед (плитка, доски, мрамор, сталь) во всю ширину.
// Прилавок с листа: полоса в два модуля повтором по ширине; перед умножается на цвет лавки (тема может его сменить).
function tint(src, col) {
  const t = canvasOf(src.width, src.height), x = t.getContext('2d')
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, t.width, t.height)
  x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0)
  return t
}
function sheetCounter(kind, w, h, R) {
  const fk = 'counter-front:' + kind, tk = 'counter-trim:' + kind, fr = sheetFrame(fk)
  if (!fr || !sheetHas(tk)) return null
  const tw = Math.max(8, Math.round((fr[2] * h) / fr[3])), front = sheetCanvas(fk, tw, h), trim = sheetCanvas(tk, tw, h)
  if (!front || !trim) return null
  const paint = tint(front, R.front), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  const n = front._n && trim._n ? canvasOf(w, h) : null, nx = n && n.getContext('2d')
  for (let px = 0; px < w; px += tw) { x.drawImage(paint, px, 0); x.drawImage(trim, px, 0); if (nx) { nx.drawImage(front._n, px, 0); nx.drawImage(trim._n, px, 0) } }
  c._n = n
  return c
}
export function counterArt(kind, w, h, lk, shop) {
  const R0 = roomOf(kind, shop), sc = sheetCounter(kind, w, h, R0)
  if (sc) return styled(sc, lk, true)
  const R = R0, c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), top = Math.max(8, h * 0.34)
  x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, top - 2, w, 4)
  x.fillStyle = R.front; x.fillRect(0, top, w, h - top)
  const fg = x.createLinearGradient(0, top, 0, h); fg.addColorStop(0, 'rgba(0,0,0,.18)'); fg.addColorStop(0.3, 'rgba(255,255,255,.06)'); fg.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = fg; x.fillRect(0, top, w, h - top)
  const pw = Math.max(60, h * 1.2)
  for (let px = 0; px < w; px += pw) {
    if (kind === 'diner') { for (let k = 0; k < 2; k++) { x.fillStyle = k ? '#ffffff' : R.front; x.fillRect(px, top + (h - top) * (0.35 + k * 0.12), pw, (h - top) * 0.08) } }
    else { rr(x, px + 6, top + 8, pw - 12, h - top - 16, 4); x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 2; x.stroke(); rr(x, px + 8, top + 10, pw - 16, 3, 1); x.fillStyle = 'rgba(255,255,255,.18)'; x.fill() }
  }
  const tg = x.createLinearGradient(0, 0, 0, top); tg.addColorStop(0, shade(R.top, 0.25)); tg.addColorStop(1, shade(R.top, -0.1)); x.fillStyle = tg; x.fillRect(0, 0, w, top)
  if (kind === 'pizzeria' || kind === 'florist') for (let i = 0; i < w / 40; i++) { x.beginPath(); x.moveTo(i * 40 + 10, 2); x.quadraticCurveTo(i * 40 + 30, top * 0.5, i * 40 + 18, top - 2); line(x, 'rgba(120,110,100,.18)', 1.5) }
  if (kind === 'workshop') for (let i = 0; i < w / 30; i++) dot(x, i * 30 + 15, top * 0.5, 2, 'rgba(60,60,70,.5)')
  x.fillStyle = shade(R.top, -0.3); x.fillRect(0, top - 4, w, 4)
  return styled(c, lk, true)
}

// Стена: цвет вида лавки, низ панелью, узор (кирпич, камень, плитка, обои, рифлёная сталь).
export function wallArt(kind, w, h, lk, shop) {
  const sw = sheetWall(kind, w, h, lk, shop)
  if (sw) return sw
  const R = roomOf(kind, shop), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, shade(R.wall, -0.12)); g.addColorStop(0.6, R.wall); g.addColorStop(1, shade(R.wall, -0.06)); x.fillStyle = g; x.fillRect(0, 0, w, h)
  const u = Math.max(14, Math.round(h / 14))
  if (R.brick) for (let r = 0; r * u < h * 0.8; r++) for (let k = -1; k * u * 2 < w; k++) { const X0 = k * u * 2 + (r % 2) * u; rr(x, X0 + 2, r * u + 2, u * 2 - 4, u - 4, 2); x.fillStyle = shade(R.wall, ((k * 7 + r * 3) % 5) * 0.03 - 0.05); x.fill() }
  else if (R.stone) for (let r = 0; r * u * 1.4 < h * 0.8; r++) for (let k = -1; k * u * 2.2 < w; k++) { const X0 = k * u * 2.2 + (r % 2) * u * 1.1; rr(x, X0 + 3, r * u * 1.4 + 3, u * 2.2 - 6, u * 1.4 - 6, u * 0.4); x.fillStyle = shade(R.wall, ((k * 5 + r * 3) % 4) * 0.05 - 0.06); x.fill() }
  else if (kind === 'diner') { for (let r = 0; r * u < h; r++) { x.beginPath(); x.moveTo(0, r * u); x.lineTo(w, r * u); line(x, 'rgba(0,0,0,.06)', 1) } for (let k = 0; k * u < w; k++) { x.beginPath(); x.moveTo(k * u, 0); x.lineTo(k * u, h); line(x, 'rgba(0,0,0,.05)', 1) } }
  else if (kind === 'workshop') for (let k = 0; k * u < w; k++) { x.fillStyle = k % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; x.fillRect(k * u, 0, u / 2, h) }
  else for (let k = 0; k * u * 2 < w; k++) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(k * u * 2, 0, u * 0.5, h); for (let r = 0; r * u * 2 < h; r++) dot(x, k * u * 2 + u * 1.25, r * u * 2 + u, u * 0.14, shade(R.wall, -0.12)) }
  const lo = h * 0.8
  x.fillStyle = R.wall2; x.fillRect(0, lo, w, h - lo)
  if (kind === 'diner') for (let k = 0; k * u < w; k++) { x.fillStyle = k % 2 ? '#ffffff' : R.wall2; x.fillRect(k * u, lo, u, (h - lo) * 0.35) }
  for (let k = 0; k * u * 3 < w; k++) { x.beginPath(); x.moveTo(k * u * 3, lo); x.lineTo(k * u * 3, h); line(x, 'rgba(0,0,0,.15)', 1.5) }
  x.fillStyle = shade(R.wall2, 0.25); x.fillRect(0, lo - 4, w, 5); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, lo + 1, w, 3)
  return styled(c, lk, true)
}

// Окно с улицей: небо по времени дня, крыши и деревья вдали, рама, подоконник с горшком.
// Улица за стеклом: небо по времени дня, облака или звёзды, дома с окнами, дерево (поле f по краю).
function street(x, w, h, f, time) {
  const sky = time === 'night' ? ['#0e1640', '#2a3270'] : time === 'evening' ? ['#ff9a5a', '#7a4a9a'] : ['#8fd0ff', '#d8f0ff']
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky[1]); g.addColorStop(1, sky[0]); x.fillStyle = g; x.fillRect(f, f, w - f * 2, h - f * 2)
  x.save(); x.beginPath(); x.rect(f, f, w - f * 2, h - f * 2); x.clip()
  if (time === 'night') for (let i = 0; i < 14; i++) dot(x, f + ((i * 37) % (w - f * 2)), f + ((i * 23) % (h * 0.5)), 1.4, '#fff8d0')
  else { ell(x, w * 0.3, h * 0.28, w * 0.12, h * 0.06); x.fillStyle = 'rgba(255,255,255,.85)'; x.fill(); ell(x, w * 0.4, h * 0.26, w * 0.1, h * 0.07); x.fill() }
  const roof = time === 'night' ? '#1a1e3a' : time === 'evening' ? '#5a3a5a' : '#8aa4b8'
  for (let i = 0; i < 6; i++) { const bx = f + i * (w / 5) - 8, bh = h * (0.28 + ((i * 7) % 5) * 0.06); x.fillStyle = shade(roof, (i % 2) * 0.08); x.fillRect(bx, h - f - bh, w / 5 - 4, bh); for (let k = 0; k < 3; k++) { x.fillStyle = time === 'day' ? 'rgba(255,255,255,.35)' : 'rgba(255,220,120,.85)'; x.fillRect(bx + 6 + k * 10, h - f - bh + 8, 5, 6) } }
  ell(x, w * 0.8, h - f, w * 0.16, h * 0.22); x.fillStyle = time === 'night' ? '#1e3a2a' : '#4f9a52'; x.fill()
  x.restore()
}

// ---------- комната с листа (shop-room.webp) ----------
// Холст рельефа ровного (свет на нём как на плоской стене).
function flatN(w, h) { const n = canvasOf(w, h), x = n.getContext('2d'); x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, w, h); return n }
// Узор модулем без шва: кадр key размером mw x mh повтором в прямоугольник; рельеф тем же узором в n.
function tileInto(x, n, key, mw, mh, X, Y, W, H) {
  const t = sheetCanvas(key, mw, mh)
  if (!t) return false
  for (const [cx, src] of [[x, t], [n, t._n]]) {
    if (!cx || !src) continue
    const p = cx.createPattern(src, 'repeat'), m = new DOMMatrix().translate(X, Y)
    p.setTransform(m); cx.save(); cx.fillStyle = p; cx.fillRect(X, Y, W, H); cx.restore()
  }
  return true
}
// Стена со снятых модулей: верх (плитка, кирпич, камень, панели, обои) и низ панелью; тема со своим цветом стены: рисунок кодом.
function sheetWall(kind, w, h, lk, shop) {
  if ((shop && shop.wall) || !sheetHas('wallUp:' + kind) || !sheetHas('wallLow:' + kind)) return null
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), n = hasNormals() ? flatN(w, h) : null, nx = n && n.getContext('2d')
  const lo = Math.round(h * 0.8), u = Math.round(h * 0.38), hl = h - lo
  tileInto(x, nx, 'wallUp:' + kind, u, u, 0, lo - u * Math.ceil(lo / u), w, lo + u * Math.ceil(lo / u))
  tileInto(x, nx, 'wallLow:' + kind, hl * 2, hl, 0, lo, w, hl)
  // Свет комнаты: тень у потолка, светлее посередине, планка над панелью.
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.32)'); g.addColorStop(0.3, 'rgba(0,0,0,.06)'); g.addColorStop(0.55, 'rgba(255,250,240,.04)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = g; x.fillRect(0, 0, w, h)
  const v = x.createLinearGradient(0, 0, w, 0); v.addColorStop(0, 'rgba(0,0,0,.18)'); v.addColorStop(0.2, 'rgba(0,0,0,0)'); v.addColorStop(0.8, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.18)'); x.fillStyle = v; x.fillRect(0, 0, w, h)
  const R = roomOf(kind), rail = Math.max(4, Math.round(h * 0.022))
  x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, lo, w, 3)
  rr(x, 0, lo - rail, w, rail, 2); fillV(x, kind === 'workshop' ? '#8a939c' : shade(kind === 'diner' ? '#d9dde2' : R.wall2, 0.18), lo - rail, lo, 0.3)
  if (nx) { const gg = nx.createLinearGradient(0, lo - rail, 0, lo); gg.addColorStop(0, 'rgb(128,200,200)'); gg.addColorStop(0.5, 'rgb(128,128,255)'); gg.addColorStop(1, 'rgb(128,56,200)'); nx.fillStyle = gg; nx.fillRect(0, lo - rail, w, rail) }
  c._n = n
  return styled(c, lk, true)
}
// Окно: улица кодом в проёме, рама с листа поверх (стекла в кадре нет), блик на стекле.
function sheetWindow(kind, w, h, lk, time) {
  const m = roomMeta(kind), key = 'win:' + kind
  if (!m || !m.glass || !sheetHas(key)) return null
  const fr = sheetCanvas(key, w, h)
  if (!fr || !fr._at) return null
  const [a, b] = fr._at(m.glass[0], m.glass[1]), [p, q] = fr._at(m.glass[2], m.glass[3])
  const gx = a * w, gy = b * h, gw = (p - a) * w, gh = (q - b) * h
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  const sc = canvasOf(gw + 2, gh + 2)
  street(sc.getContext('2d'), sc.width, sc.height, 0, time)
  x.drawImage(sc, gx - 1, gy - 1)
  x.fillStyle = 'rgba(255,255,255,.14)'; poly(x, [gx + gw * 0.08, gy, gx + gw * 0.2, gy, gx + gw * 0.06, gy + gh, gx, gy + gh, gx, gy + gh * 0.6]); x.fill()
  x.drawImage(fr, 0, 0)
  if (fr._n) { const n = flatN(w, h); n.getContext('2d').drawImage(fr._n, 0, 0); c._n = n }
  return styled(c, lk, true)
}
// Вещь комнаты с листа в холст w x h (вписана, по центру; align 'bottom' — к низу).
function sheetPiece(key, w, h, lk, align) {
  if (!sheetHas(key)) return null
  const c = sheetCanvas(key, w, h, align, true)
  return c ? styled(c, lk, true) : null
}

export function windowArt(kind, w, h, lk, time) {
  const sw = sheetWindow(kind, w, h, lk, time)
  if (sw) return sw
  const R = roomOf(kind), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), f = Math.max(6, w * 0.06)
  street(x, w, h, f, time)
  const frame = kind === 'workshop' ? '#3b4550' : kind === 'alchemy' ? '#4a3020' : '#ffffff'
  x.lineWidth = f; x.strokeStyle = frame; x.strokeRect(f / 2, f / 2, w - f, h - f)
  x.lineWidth = f * 0.5; x.beginPath(); x.moveTo(w / 2, f); x.lineTo(w / 2, h - f); x.moveTo(f, h * 0.45); x.lineTo(w - f, h * 0.45); x.stroke()
  x.fillStyle = 'rgba(255,255,255,.16)'; poly(x, [f + w * 0.05, f, f + w * 0.18, f, f + w * 0.02, h - f, f, h - f]); x.fill()
  if (kind === 'diner' || kind === 'cafe' || kind === 'pizzeria' || kind === 'florist') { x.save(); x.beginPath(); for (let i = 0; i < 8; i++) { const a = (w / 8) * i; x.moveTo(a, 0); x.lineTo(a + w / 8, 0); x.lineTo(a + w / 16, h * 0.14) } x.fillStyle = R.accent; x.fill(); x.restore() }
  return styled(c, lk, true)
}

export function doorArt(kind, w, h, lk, shop) {
  const sd = !(shop && shop.accent) && sheetPiece('door:' + kind, w, h, lk, 'bottom')
  if (sd) return sd
  const R = roomOf(kind), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  const col = kind === 'workshop' ? '#4a5864' : kind === 'alchemy' ? '#5a3620' : shade(R.accent, -0.2)
  rr(x, 0, 0, w, h, w * 0.08); x.fillStyle = shade(col, -0.4); x.fill()
  rr(x, w * 0.08, h * 0.04, w * 0.84, h * 0.96, w * 0.06); fillV(x, col, 0, h, 0.2)
  rr(x, w * 0.18, h * 0.1, w * 0.64, h * 0.36, w * 0.05); const g = x.createLinearGradient(0, h * 0.1, 0, h * 0.46); g.addColorStop(0, '#cfeaff'); g.addColorStop(1, '#8fb8d8'); x.fillStyle = g; x.fill()
  rr(x, w * 0.18, h * 0.54, w * 0.64, h * 0.36, w * 0.05); x.strokeStyle = shade(col, -0.3); x.lineWidth = 2; x.stroke()
  dot(x, w * 0.8, h * 0.52, Math.max(2, w * 0.05), '#ffd23d')
  rr(x, w * 0.22, h * 0.2, w * 0.56, h * 0.14, 3); x.fillStyle = '#ffffff'; x.fill(); x.strokeStyle = R.front; x.lineWidth = 1.5; x.stroke()
  return styled(c, lk, true)
}

// Пол кухни: клетка, доски, терракота, рифлёный металл, плиты.
export function floorArt(kind, w, h, lk, shop) {
  const R = roomOf(kind, shop), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), u = Math.max(24, Math.round(h / 5))
  x.fillStyle = R.floor[0]; x.fillRect(0, 0, w, h)
  if (R.tile === 'check') for (let r = 0; r * u < h; r++) for (let k = 0; k * u < w; k++) { if ((r + k) % 2) { x.fillStyle = R.floor[1]; x.fillRect(k * u, r * u, u, u) } }
  else if (R.tile === 'plank') for (let r = 0; r * u * 0.5 < h; r++) { const y = r * u * 0.5; x.fillStyle = shade(R.floor[r % 2], ((r * 3) % 4) * 0.02); x.fillRect(0, y, w, u * 0.5); for (let k = 0; k * u * 3 < w + u * 3; k++) { x.beginPath(); x.moveTo(k * u * 3 + (r % 3) * u, y); x.lineTo(k * u * 3 + (r % 3) * u, y + u * 0.5); line(x, 'rgba(0,0,0,.18)', 1.5) } x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); line(x, 'rgba(0,0,0,.2)', 1.5) }
  else if (R.tile === 'plate') { for (let r = 0; r * u < h; r++) for (let k = 0; k * u < w; k++) { x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; x.strokeRect(k * u, r * u, u, u); for (let i = 0; i < 4; i++) { ell(x, k * u + (i % 2 ? 0.7 : 0.3) * u, r * u + (i < 2 ? 0.3 : 0.7) * u, u * 0.12, u * 0.04, i % 2 ? 0.7 : -0.7); x.fillStyle = 'rgba(255,255,255,.12)'; x.fill() } } }
  else for (let r = 0; r * u < h; r++) for (let k = -1; k * u < w; k++) { rr(x, k * u + (r % 2) * u * 0.5 + 2, r * u + 2, u - 4, u - 4, R.tile === 'stone' ? u * 0.3 : 3); x.fillStyle = shade(R.floor[(r + k) % 2 ? 1 : 0], ((r * 5 + k * 3) % 4) * 0.03); x.fill() }
  if (R.tile === 'check' || R.tile === 'plate') bevelGrid(x, w, h, u)
  floorLight(x, w, h)
  return styled(c, lk, true)
}
// Кромка плитки: светлый верх и левый край, тёмный низ и правый (свет сверху слева, как у снятых моделей).
function bevelGrid(x, w, h, u) {
  for (let r = 0; r * u < h; r++) for (let k = 0; k * u < w; k++) {
    const X = k * u, Y = r * u
    x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(X, Y, u, 2); x.fillRect(X, Y, 2, u)
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(X, Y + u - 2, u, 2); x.fillRect(X + u - 2, Y, 2, u)
  }
}
// Свет на полу: тень у стойки, блик от окна посередине, тёмные края (пол не плоский лист).
function floorLight(x, w, h) {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(0.18, 'rgba(0,0,0,.08)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); x.fillStyle = g; x.fillRect(0, 0, w, h)
  const s = x.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.35, w * 0.45)
  s.addColorStop(0, 'rgba(255,248,230,.16)'); s.addColorStop(1, 'rgba(255,248,230,0)')
  x.save(); x.setTransform(1, 0, 0, 0.45, 0, h * 0.19); x.fillStyle = s; x.fillRect(0, 0, w, h / 0.45); x.restore()
  const v = x.createLinearGradient(0, 0, w, 0); v.addColorStop(0, 'rgba(0,0,0,.2)'); v.addColorStop(0.15, 'rgba(0,0,0,0)'); v.addColorStop(0.85, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = v; x.fillRect(0, 0, w, h)
}

// Доска меню на стене (рамка, тёмное поле), строки рецептов кладёт вид.
export function boardArt(kind, w, h, lk) {
  const sb = sheetPiece('board:' + kind, w, h, lk)
  if (sb) return sb
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), f = Math.max(5, w * 0.05)
  shadow(x, w / 2, h - 2, w * 0.45, 4)
  rr(x, 0, 0, w, h, f); fillV(x, kind === 'workshop' ? '#5d6670' : '#8a5a34', 0, h, 0.25)
  rr(x, f, f, w - f * 2, h - f * 2, f * 0.6); x.fillStyle = kind === 'florist' || kind === 'diner' ? '#fbf6ea' : '#25302a'; x.fill()
  return styled(c, lk, true)
}
export const boardDark = (kind) => !(kind === 'florist' || kind === 'diner')

// Полка на стене: доска на кронштейнах.
// Полка с вещами набора с листа: холст w x 0.55w, c._oy — доля высоты, где верх доски (вещи стоят над ней).
export function shelfSheet(kind, w, lk) {
  const m = roomMeta(kind), key = 'shelf:' + kind
  if (!m || m.plank == null || !sheetHas(key)) return null
  const fr = sheetFrame(key), h = Math.round((w * fr[3]) / fr[2]), c = sheetCanvas(key, w, h)
  if (!c) return null
  c._oy = c._at(0.5, m.plank)[1]
  return styled(c, lk, true)
}
export function shelfArt(kind, w, lk) {
  const h = Math.max(10, w * 0.12), c = canvasOf(w, h * 2.2), x = c.getContext('2d', { willReadFrequently: true })
  const col = kind === 'workshop' ? '#7a828c' : kind === 'alchemy' ? '#5a3620' : '#a8743f'
  for (const bx of [w * 0.15, w * 0.85]) { poly(x, [bx - 3, h, bx + 3, h, bx + 3, h * 2, bx - 3, h * 1.4]); x.fillStyle = shade(col, -0.4); x.fill() }
  rr(x, 0, h * 0.4, w, h * 0.7, 3); fillV(x, col, h * 0.4, h * 1.1, 0.3)
  return styled(c, lk, true)
}
