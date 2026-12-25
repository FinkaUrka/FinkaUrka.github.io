/*
 * genre-rpg-art.js: персонажи движка genre-rpg.js на холсте кодом, вид сверху в три четверти, четыре стороны: вниз
 * (лицом), вверх (спиной), вбок (вправо; влево зеркалом). Кадры на каждую сторону: стоит 2, идёт 4, удар 3 (замах,
 * удар, проводка), больно 1, перекат 2. Тела разные, а не один спрайт другого цвета: human (шлем, плащ, рога, оружие в
 * руке), undead (череп, рёбра, кости), robot (коробчатая голова с забралом, антенна), beast (четыре лапы, морда,
 * хвост), slime (купол, пружинит), spider (брюшко и восемь лап), flyer (летучая мышь; в сеттингах будущего дрон).
 * Кисть стиля общая с видом сбоку (genre-side-art.js: toon обводка и свет, anime тонкая линия, minimal ровная
 * заливка, neon контур); пиксельные стили и ретро: тот же рисунок через Golem.look2d.pixelize по сетке, палитра из
 * самого листа (цвета темы не уходят в палитру сеттинга), у ретро ещё L.retro.limit.
 *
 *   const A = makeChars(scene, L, T, ts)      // ts: клетка в точках игры
 *   A.hero, A.foe(k), A.boss(ci) -> { key, fw, fh, ay, frames: FRAMES, cols: COLS }   кадр = сторона * COLS + номер
 *   heroIcon(T, look, px) портрет героя для экрана (без Phaser)
 *
 * Второй источник (листы кадров картинкой, look.sheet) сюда же: sheetFor(who) вернёт готовый лист вместо рисунка
 * кодом; сейчас всегда null.
 */
import { brush, P, canvas, styleOf, pxCanvas } from './genre-side-art.js'

const G = () => globalThis.Golem
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)
export const FRAMES = { idle: [0, 1], walk: [2, 3, 4, 5], attack: [6, 7, 8], hurt: [9], roll: [10, 11] }
export const COLS = 12
export const DIRS = 3 // 0 вниз, 1 вверх, 2 вбок
// Изометрия: ещё две стороны по диагоналям экрана: 3 вниз и вбок (лицом), 4 вверх и вбок (спиной); влево зеркалом.
export const DIRS_ISO = 5
// Строка листа и зеркало по стороне экрана (sector8: 0 вправо, 2 вниз, 4 влево, 6 вверх).
export const rowOf = (sector, iso) => [(iso ? [2, 3, 0, 3, 2, 4, 1, 4] : [2, 2, 0, 2, 2, 2, 1, 2])[sector & 7], sector >= 3 && sector <= 5]
const LIST = [['idle', 0], ['idle', 1], ['walk', 0], ['walk', 1], ['walk', 2], ['walk', 3], ['attack', 0], ['attack', 1], ['attack', 2], ['hurt', 0], ['roll', 0], ['roll', 1]]
// Листы с 3D-моделей: строка листа набора -> сторона модели, кадр LIST -> кадр анимации модели.
const SP_VIEW = ['s', 'n', 'e', 'se', 'ne']
const SP_LIST = [['idle', 0], ['idle', 2], ['walk', 0], ['walk', 1], ['walk', 3], ['walk', 4], ['attack', 1], ['attack', 2], ['attack', 3], ['hurt', 0], ['run', 1], ['run', 4]]
const TAU = Math.PI * 2
// Листы кадров картинкой (позже): пока рисуем кодом.
export const sheetFor = () => null

function poseOf(name, i) {
  if (name === 'walk') { const a = (i / 4) * TAU; return { s: Math.sin(a), bob: Math.abs(Math.cos(a)) * 0.035, atk: -1 } }
  if (name === 'attack') return { s: 0, bob: i === 1 ? -0.03 : 0.02, atk: i }
  if (name === 'hurt') return { s: 0, bob: 0, atk: -1, hurt: true }
  if (name === 'roll') return { s: 0, bob: 0, atk: -1, roll: i + 1 }
  return { s: 0, bob: i ? 0.025 : 0, atk: -1 }
}

// Оружие от кисти (hx, hy) вдоль угла a (радианы, y вниз).
export function drawWeapon(b, hx, hy, a, U, kind, P0) {
  if (!kind || kind === 'none') return
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, at = (k, n = 0) => [hx + dx * k * U + nx * n * U, hy + dy * k * U + ny * n * U]
  const steel = '#dfe6f0', wood = P0.wood || '#8a5a32', gold = P0.gold || '#e8c060'
  const seg = (k0, k1, w, col) => { const [x0, y0] = at(k0), [x1, y1] = at(k1); b.limb([x0, y0, x1, y1], U * w, col) }
  if (kind === 'sword' || kind === 'dagger') { const L0 = kind === 'sword' ? 0.62 : 0.34; seg(0.06, L0, 0.085, steel); const [g0x, g0y] = at(0.08, -0.11), [g1x, g1y] = at(0.08, 0.11); b.limb([g0x, g0y, g1x, g1y], U * 0.055, gold) }
  else if (kind === 'axe') { seg(-0.08, 0.58, 0.055, wood); const [x1, y1] = at(0.5), [x2, y2] = at(0.62, 0.26), [x3, y3] = at(0.34, 0.26); b.body(P.poly([x1, y1, x2, y2, x3, y3]), steel) }
  else if (kind === 'hammer') { seg(-0.08, 0.55, 0.06, wood); const c = [at(0.44, -0.2), at(0.68, -0.2), at(0.68, 0.2), at(0.44, 0.2)].flat(); b.body(P.poly(c), '#9aa3b2') }
  else if (kind === 'spear') { seg(-0.3, 0.72, 0.05, wood); const [x1, y1] = at(0.95), [x2, y2] = at(0.7, 0.09), [x3, y3] = at(0.7, -0.09); b.body(P.poly([x1, y1, x2, y2, x3, y3]), steel) }
  else if (kind === 'staff') { seg(-0.3, 0.7, 0.055, wood); const [x1, y1] = at(0.78); b.body(P.circle(x1, y1, U * 0.11), P0.accent) }
  else if (kind === 'bow') { const [x1, y1] = at(0.1); b.line((q) => { q.beginPath(); q.arc(x1, y1, U * 0.3, a - 1.2, a + 1.2) }, wood, U * 0.06); const p0 = [x1 + Math.cos(a - 1.2) * U * 0.3, y1 + Math.sin(a - 1.2) * U * 0.3], p1 = [x1 + Math.cos(a + 1.2) * U * 0.3, y1 + Math.sin(a + 1.2) * U * 0.3]; b.line((q) => { q.beginPath(); q.moveTo(p0[0], p0[1]); q.lineTo(p1[0], p1[1]) }, '#f1dfb8', Math.max(1, U * 0.02)) }
  else if (kind === 'blaster') { const [g0x, g0y] = at(0.08, 0.02), [g1x, g1y] = at(0.05, 0.15), [x1, y1] = at(0.5); b.limb([g0x, g0y, g1x, g1y], U * 0.09, '#2e323b'); seg(0.02, 0.38, 0.14, '#4a505c'); seg(0.3, 0.47, 0.075, '#8a96ad'); b.detail(P.circle(x1, y1, U * 0.055), P0.accent) }
}

// Человек, нежить и робот: одна стойка, разные голова и тело. Ноги в (cx, fy), U клетка. dir: 0 вниз, 1 вверх, 2 вбок.
function drawHuman(x, cx, fy, U, dir, pose, look, st, P0, kind) {
  const ink = P0.ink, b = brush(x, U, st, ink), bone = kind === 'undead', bot = kind === 'robot'
  const col = look.color, skin = bone ? look.skin || mix('#efe9dc', col, 0.25) : bot ? mix(col, '#c9d1dc', 0.45) : look.skin || '#f1c39b'
  const cloth = bone ? shade(col, -0.35) : col, limb = bone ? skin : bot ? '#5a606c' : shade(col, -0.18), pants = bone ? skin : bot ? '#4a4f5c' : shade(col, -0.42)
  const hair = look.hair || '#4a2f22', accent = look.accent || P0.accent, s = pose.s, bob = pose.bob * U
  const X = (u) => cx + u * U, Y = (v) => fy + v * U - bob
  if (pose.roll) {
    // Перекат: клубок с головой по кругу.
    const a = pose.roll === 1 ? -0.6 : 2.2, r = 0.34 * U, cy = fy - 0.4 * U
    b.body(P.ell(cx, cy, r * 1.08, r), cloth)
    if (look.cape) b.detail(P.ell(cx - Math.cos(a) * r * 0.3, cy - Math.sin(a) * r * 0.3, r * 0.7, r * 0.55), look.cape, 0.9)
    b.body(P.circle(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, 0.2 * U), look.helmet && look.helmet !== 'none' && look.helmet !== 'crown' && look.helmet !== 'mask' ? '#c3ccd8' : skin)
    b.limb([cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx - Math.cos(a + 0.9) * r * 1.25, cy - Math.sin(a + 0.9) * r * 1.25], U * 0.12, pants)
    return
  }
  // Диагонали (изометрия): рисунок лицом или спиной с поворотом головы и удара в сторону хода.
  const diag = dir > 2, face = dir === 0 ? [0, 1] : dir === 1 ? [0, -1] : dir === 2 ? [1, 0] : dir === 3 ? [0.7, 0.7] : [0.7, -0.7], fa = Math.atan2(face[1], face[0])
  if (diag) dir -= 3
  const lean = pose.hurt ? -0.06 : pose.atk === 1 ? 0.07 : 0, ox = face[0] * lean * U + (diag ? 0.03 * U : 0), oy = face[1] * lean * U * 0.5
  const legW = (bone ? 0.07 : 0.13) * U, armW = (bone ? 0.06 : 0.11) * U
  // Ноги.
  const leg = (sx, lift, fx) => b.limb([X(sx), Y(-0.32) + bob, X(sx + fx), fy - lift * U], legW, pants)
  const boots = (sx, lift, fx) => { if (!bone) b.limb([X(sx + fx) - 0.02 * U, fy - lift * U, X(sx + fx) + (dir === 2 ? 0.07 : 0.02) * U, fy - lift * U], legW * 1.05, bot ? '#3a3f4a' : '#3a2a22') }
  // Плащ за спиной (лицом и вбок: позади тела; спиной: поверх).
  const cape = () => { if (look.cape) b.body(dir === 2 ? P.poly([X(-0.1) + ox, Y(-0.7), X(-0.42), Y(-0.2 + s * 0.04), X(-0.12), Y(-0.24)]) : P.poly([X(-0.24) + ox, Y(-0.7), X(0.24) + ox, Y(-0.7), X(0.3 + s * 0.03), Y(-0.16), X(-0.3 + s * 0.03), Y(-0.16)]), look.cape) }
  // Рука: плечо, кисть; оружие в правой.
  const idleA = dir === 0 ? -Math.PI * 0.62 : dir === 1 ? -Math.PI * 0.38 : -Math.PI * 0.3
  const swing = pose.atk < 0 ? null : fa + [-1.9, 0.15, 1.2][pose.atk] * (dir === 0 ? -1 : 1)
  const hands = () => {
    const sideR = dir === 0 ? -1 : 1, sh = [X(0.24 * sideR) + ox, Y(-0.62) + oy]
    let hand = [X(0.3 * sideR) + ox, Y(-0.36 - s * 0.05) + oy]
    if (swing !== null) hand = [sh[0] + Math.cos(swing) * 0.22 * U, sh[1] + Math.sin(swing) * 0.22 * U]
    if (pose.hurt) hand = [X(0.38 * sideR), Y(-0.78)]
    if (dir === 2) { sh[0] = X(0.02) + ox; if (swing === null && !pose.hurt) hand = [X(0.08 + s * 0.14) + ox, Y(-0.36)] }
    return { sh, hand, a: swing !== null ? swing : pose.hurt ? -Math.PI / 2 : idleA }
  }
  const armOther = () => { const k = dir === 0 ? 1 : -1; if (dir === 2) b.limb([X(-0.02) + ox, Y(-0.62) + oy, X(-0.1 - s * 0.14) + ox, Y(-0.36)], armW, shade(limb, -0.2)); else b.limb([X(0.24 * k) + ox, Y(-0.62) + oy, X(pose.hurt ? 0.38 * k : 0.3 * k) + ox, Y(pose.hurt ? -0.78 : -0.36 + s * 0.05) + oy], armW, limb) }
  const armMain = (over) => { const h = hands(); if (!over) drawWeapon(b, h.hand[0], h.hand[1], h.a, U, look.weapon, P0); b.limb([h.sh[0], h.sh[1], h.hand[0], h.hand[1]], armW, limb); b.detail(P.circle(h.hand[0], h.hand[1], U * 0.065), skin); if (over) drawWeapon(b, h.hand[0], h.hand[1], h.a, U, look.weapon, P0) }
  const torso = () => {
    const w = (dir === 2 ? 0.17 : 0.22) * U
    if (bot) b.body(P.rrect(X(0) - w + ox, Y(-0.7) + oy, w * 2, 0.4 * U, U * 0.04), cloth)
    else b.body(P.rrect(X(0) - w + ox, Y(-0.7) + oy, w * 2, 0.4 * U, U * 0.1), cloth)
    if (bone && dir !== 1) for (const v of [-0.6, -0.5, -0.4]) b.line((q) => { q.beginPath(); q.moveTo(X(0) - w * 0.7 + ox, Y(v)); q.lineTo(X(0) + w * 0.7 + ox, Y(v)) }, skin, Math.max(1, U * 0.035))
    else if (bot && dir === 0) b.detail(P.circle(X(0) + ox, Y(-0.52), U * 0.06), accent)
    else if (!bone && !bot) b.detail(P.rrect(X(0) - w + ox, Y(-0.4) + oy, w * 2, 0.07 * U, 1), shade(col, -0.5))
  }
  const head = () => {
    const hx = X(dir === 2 ? 0.04 : 0) + ox * 1.6, hy = Y(-0.94) + oy, R = 0.25 * U, h = look.helmet || 'none'
    if (look.horns && h !== 'horned') for (const k of [-1, 1]) b.body(P.poly([hx + k * R * 0.6, hy - R * 0.6, hx + k * R * 1.35, hy - R * 1.6, hx + k * R * 1.0, hy - R * 0.2]), '#f3ead8')
    if (bot) {
      b.line((q) => { q.beginPath(); q.moveTo(hx, hy - R); q.lineTo(hx, hy - R * 1.6) }, ink, Math.max(1, U * 0.035)); b.detail(P.circle(hx, hy - R * 1.6, R * 0.2), accent)
      b.body(P.rrect(hx - R, hy - R, R * 2, R * 1.9, R * 0.3), skin)
      if (dir === 0) b.detail(P.rrect(hx - R * 0.7, hy - R * 0.3, R * 1.4, R * 0.42, R * 0.15), pose.hurt ? P0.danger : accent)
      else if (dir === 2) b.detail(P.rrect(hx, hy - R * 0.3, R * 0.95, R * 0.42, R * 0.15), pose.hurt ? P0.danger : accent)
    } else {
      b.body(P.circle(hx, hy, R), skin)
      const eye = (ex, ey) => { if (bone) b.detail(P.ell(ex, ey, R * 0.2, R * 0.26), '#1a1420'); else if (pose.hurt) b.line((q) => { q.beginPath(); q.moveTo(ex - R * 0.14, ey - R * 0.12); q.lineTo(ex + R * 0.14, ey + R * 0.12); q.moveTo(ex + R * 0.14, ey - R * 0.12); q.lineTo(ex - R * 0.14, ey + R * 0.12) }, ink, Math.max(1, U * 0.03)); else b.detail(P.ell(ex, ey, R * 0.13, R * 0.19), st === 'neon' ? '#ffffff' : ink) }
      if (dir === 0) { const ed = diag ? R * 0.26 : 0; eye(hx - R * 0.38 + ed, hy + R * 0.08); eye(hx + R * 0.38 + ed * 0.8, hy + R * 0.08); if (bone) b.detail(P.rrect(hx - R * 0.3, hy + R * 0.55, R * 0.6, R * 0.2, 1), '#1a1420') }
      if (dir === 2) eye(hx + R * 0.45, hy + R * 0.05)
      // Причёска: лицом шапка сверху, спиной вся голова, вбок затылок.
      if (!bone && (h === 'none' || h === 'mask' || h === 'crown')) {
        if (dir === 1) b.body(P.circle(hx, hy - R * 0.04, R * 1.04), hair)
        else b.body((q) => { q.beginPath(); if (dir === 0) { q.arc(hx, hy - R * 0.08, R * 1.03, Math.PI * 1.03, Math.PI * 1.97); q.quadraticCurveTo(hx, hy - R * 0.55, hx - R * 1.02, hy - R * 0.18) } else { q.arc(hx - R * 0.06, hy - R * 0.05, R * 1.04, Math.PI * 0.75, Math.PI * 1.9); q.lineTo(hx + R * 0.1, hy - R * 0.45); q.lineTo(hx - R * 0.5, hy + R * 0.2) } q.closePath() }, hair)
      }
    }
    if (h === 'knight') { b.body((q) => { q.beginPath(); q.arc(hx, hy, R * 1.1, Math.PI * (dir === 1 ? 0 : 0.85), Math.PI * (dir === 1 ? 2 : 2.15)); q.closePath() }, '#c3ccd8'); if (dir === 0) b.detail(P.rrect(hx - R * 0.6, hy - R * 0.05, R * 1.2, R * 0.2, 1), ink); if (dir === 2) b.detail(P.rrect(hx + R * 0.1, hy - R * 0.05, R * 0.95, R * 0.2, 1), ink); b.limb([hx, hy - R * 1.05, hx - (dir === 2 ? R * 0.7 : 0), hy - R * 1.6], U * 0.07, look.cape || '#c73a44') }
    if (h === 'hood') b.body((q) => { q.beginPath(); if (dir === 1) q.arc(hx, hy, R * 1.18, 0, TAU); else { q.arc(hx, hy - R * 0.02, R * 1.2, Math.PI * 0.8, Math.PI * 2.2); q.quadraticCurveTo(hx + (dir === 2 ? R * 0.2 : 0), hy - R * (dir === 2 ? 0.9 : 0.75), hx - R * 0.95, hy + R * 0.72) } q.closePath() }, shade(col, -0.2))
    if (h === 'horned') { b.body((q) => { q.beginPath(); q.arc(hx, hy - R * 0.05, R * 1.08, Math.PI * (dir === 1 ? 0.9 : 1), Math.PI * (dir === 1 ? 2.1 : 2)); q.closePath() }, '#9aa3b2'); for (const k of dir === 2 ? [-0.3] : [-1, 1]) b.body(P.poly([hx + k * R * 0.8, hy - R * 0.5, hx + k * R * 1.55, hy - R * 1.65, hx + k * R * 1.08, hy - R * 0.2]), '#f3ead8') }
    if (h === 'crown') b.body(P.poly([hx - R * 0.8, hy - R * 0.7, hx - R * 0.8, hy - R * 1.5, hx - R * 0.4, hy - R * 1.08, hx, hy - R * 1.62, hx + R * 0.4, hy - R * 1.08, hx + R * 0.8, hy - R * 1.5, hx + R * 0.8, hy - R * 0.7]), P0.gold || '#ffd23f')
    if (h === 'cap') b.body((q) => { q.beginPath(); q.arc(hx, hy - R * 0.1, R * 1.04, Math.PI, Math.PI * 2); if (dir === 2) { q.lineTo(hx + R * 1.6, hy - R * 0.08); q.lineTo(hx + R * 1.6, hy + R * 0.06) } q.lineTo(hx - R * 1.04, hy + R * 0.06); q.closePath() }, shade(col, -0.25))
    if (h === 'visor') { b.line((q) => { q.beginPath(); q.arc(hx, hy, R * 1.22, 0, TAU) }, '#e8eef8', U * 0.06); if (dir !== 1) b.detail(P.rrect(hx - (dir === 2 ? 0 : R * 0.8), hy - R * 0.28, R * (dir === 2 ? 1.05 : 1.6), R * 0.5, R * 0.2), accent, 0.85) }
    if (h === 'mask' && dir !== 1) b.detail(P.rrect(hx - (dir === 2 ? R * 0.2 : R), hy - R * 0.12, R * (dir === 2 ? 1.2 : 2), R * 0.45, R * 0.1), '#23202e')
  }
  if (dir === 2) {
    cape()
    leg(-0.04, Math.max(0, -s) * 0.1, -s * 0.16); boots(-0.04, Math.max(0, -s) * 0.1, -s * 0.16)
    armOther(); torso()
    leg(0.03, Math.max(0, s) * 0.1, s * 0.16); boots(0.03, Math.max(0, s) * 0.1, s * 0.16)
    head(); armMain(true)
    return
  }
  if (dir === 0) cape()
  for (const k of [-1, 1]) { const lift = Math.max(0, s * k) * 0.11; leg(0.11 * k, lift, 0); boots(0.11 * k, lift, 0) }
  if (dir === 1) { armMain(false); armOther(); torso(); cape(); head() }
  else { armOther(); torso(); head(); armMain(true) }
}

// Зверь: четыре лапы, морда, уши, хвост.
function drawBeast(b, cx, fy, U, dir, pose, look, P0) {
  const c = look.color, dark = shade(c, -0.28), X = (u) => cx + u * U, Y = (v) => fy + v * U - pose.bob * U, s = pose.s, ink = P0.ink
  const lunge = pose.atk === 1 ? 0.14 : pose.atk === 0 ? -0.08 : pose.hurt ? -0.1 : 0, jaw = pose.atk === 1
  const eye = (ex, ey, r) => { b.detail(P.circle(ex, ey, r), pose.hurt ? ink : '#ffffff'); b.detail(P.circle(ex, ey, r * 0.55), pose.hurt ? ink : P0.danger) }
  if (dir === 2) {
    for (const [lx, k] of [[-0.3, 1], [-0.14, -1], [0.14, 1], [0.3, -1]]) b.limb([X(lx), Y(-0.3), X(lx + s * k * 0.12), fy - Math.max(0, s * k) * 0.08 * U], U * 0.1, k > 0 ? dark : shade(c, -0.12))
    b.limb([X(-0.38), Y(-0.48), X(-0.58), Y(-0.6 - s * 0.05), X(-0.62), Y(-0.8)], U * 0.09, dark)
    b.body(P.ell(X(-0.02), Y(-0.44), 0.42 * U, 0.22 * U), c)
    const hx = X(0.36 + lunge), hy = Y(-0.58)
    b.body(P.poly([hx - 0.1 * U, hy - 0.14 * U, hx - 0.02 * U, hy - 0.4 * U, hx + 0.08 * U, hy - 0.15 * U]), dark)
    b.body(P.circle(hx, hy, 0.2 * U), c)
    b.body(P.ell(hx + 0.2 * U, hy + 0.05 * U, 0.14 * U, 0.1 * U), mix(c, '#ffffff', 0.25))
    if (jaw) b.body(P.poly([hx + 0.1 * U, hy + 0.1 * U, hx + 0.36 * U, hy + 0.22 * U, hx + 0.12 * U, hy + 0.2 * U]), '#7a1f2b')
    b.detail(P.circle(hx + 0.32 * U, hy + 0.02 * U, 0.04 * U), ink); eye(hx + 0.06 * U, hy - 0.05 * U, 0.05 * U)
    return [hx, hy - 0.2 * U]
  }
  if (dir === 0) {
    // Лицом: спина горбом над головой, задние лапы шире передних, хвост сбоку.
    b.limb([X(0.26), Y(-0.6), X(0.44), Y(-0.78 - s * 0.04)], U * 0.08, dark)
    for (const k of [-1, 1]) b.limb([X(0.27 * k), Y(-0.4), X(0.29 * k), fy - Math.max(0, -s * k) * 0.07 * U - 0.03 * U], U * 0.1, dark)
    b.body(P.ell(X(0), Y(-0.6), 0.34 * U, 0.3 * U), c)
    for (const k of [-1, 1]) b.limb([X(0.15 * k), Y(-0.34), X(0.15 * k), fy - Math.max(0, s * k) * 0.09 * U], U * 0.11, shade(c, -0.12))
    const hy = Y(-0.4 + lunge)
    for (const k of [-1, 1]) b.body(P.poly([X(0.08 * k), hy - 0.15 * U, X(0.19 * k), hy - 0.38 * U, X(0.23 * k), hy - 0.08 * U]), dark)
    b.body(P.circle(X(0), hy, 0.21 * U), mix(c, '#ffffff', 0.08))
    b.body(P.ell(X(0), hy + 0.1 * U, 0.11 * U, 0.085 * U), mix(c, '#ffffff', 0.3))
    if (jaw) b.body(P.ell(X(0), hy + 0.17 * U, 0.08 * U, 0.06 * U), '#7a1f2b')
    b.detail(P.circle(X(0), hy + 0.07 * U, 0.035 * U), ink); eye(X(-0.09), hy - 0.04 * U, 0.045 * U); eye(X(0.09), hy - 0.04 * U, 0.045 * U)
    return [X(0), hy - 0.22 * U]
  }
  const hy = Y(-0.74 - lunge)
  for (const k of [-1, 1]) b.body(P.poly([X(0.08 * k), hy - 0.12 * U, X(0.18 * k), hy - 0.36 * U, X(0.24 * k), hy - 0.06 * U]), dark)
  b.body(P.circle(X(0), hy, 0.2 * U), c)
  for (const k of [-1, 1]) b.limb([X(0.18 * k), Y(-0.3), X(0.18 * k), fy - Math.max(0, s * k) * 0.09 * U], U * 0.11, dark)
  b.body(P.ell(X(0), Y(-0.44), 0.3 * U, 0.3 * U), c)
  b.limb([X(0), Y(-0.24), X(s * 0.08), Y(-0.06), X(0.1 + s * 0.06), Y(0.02)], U * 0.09, dark)
  return [X(0), hy - 0.2 * U]
}

// Слизь: купол с глазами, пружинит на ходу, тянется в ударе.
function drawSlime(b, cx, fy, U, dir, pose, look, P0) {
  const c = look.color, sq = pose.atk === 0 ? 1.18 : pose.atk === 1 ? 0.72 : pose.hurt ? 0.8 : 1 - pose.s * 0.12 - pose.bob * 2, w = 0.44 * U * (2 - sq) * (pose.atk === 1 ? 1.12 : 1), h = 0.72 * U * sq
  b.body((q) => { q.beginPath(); q.moveTo(cx - w, fy); q.bezierCurveTo(cx - w * 1.05, fy - h * 1.25, cx + w * 1.05, fy - h * 1.25, cx + w, fy); q.quadraticCurveTo(cx, fy + 0.06 * U, cx - w, fy); q.closePath() }, c)
  b.detail(P.ell(cx - w * 0.35, fy - h * 0.7, w * 0.22, h * 0.12, -0.5), '#ffffff', 0.6)
  b.detail(P.ell(cx + w * 0.2, fy - h * 0.25, w * 0.5, h * 0.18), shade(c, -0.2), 0.5)
  const eye = (ex) => { b.detail(P.ell(ex, fy - h * 0.55, 0.075 * U, 0.1 * U), '#ffffff'); b.detail(P.circle(ex + (dir === 2 ? 0.02 * U : 0), fy - h * 0.53, 0.04 * U), P0.ink) }
  if (dir === 0) { eye(cx - 0.13 * U); eye(cx + 0.13 * U); if (pose.atk === 1) b.detail(P.ell(cx, fy - h * 0.3, 0.1 * U, 0.06 * U), '#3a1020') }
  if (dir === 2) { eye(cx + 0.2 * U); eye(cx + 0.04 * U) }
  return [cx, fy - h * 0.95]
}

// Паук: брюшко, голова к стороне взгляда, восемь лап шагают через одну.
function drawSpider(b, cx, fy, U, dir, pose, look, P0) {
  const c = look.color, dark = shade(c, -0.35), ink = P0.ink, s = pose.s, by = fy - 0.4 * U - pose.bob * U, lunge = pose.atk === 1 ? 0.12 : pose.atk === 0 ? -0.06 : 0
  const f = dir === 0 ? [0, 1] : dir === 1 ? [0, -1] : [1, 0], bx = cx - f[0] * 0.1 * U, hx = cx + f[0] * (0.3 + lunge) * U, hy = by + f[1] * (0.26 + lunge) * U * 0.8 + (dir === 2 ? 0.04 * U : 0)
  const leg = (kx, j, up) => { const sw = ((j % 2 ? 1 : -1) * s * 0.07 + (dir === 2 ? (j - 1.5) * 0.2 : 0)) * U, sx = dir === 2 ? cx + (j - 1.5) * 0.12 * U : cx + kx * 0.14 * U, sy = by + (dir === 2 ? 0 : (j - 1.5) * 0.09 * U); const kn = dir === 2 ? [sx + sw * 0.6, by - (0.34 + (up ? 0.06 : 0)) * U] : [cx + kx * (0.4 + j * 0.02) * U, sy - 0.3 * U], ft = dir === 2 ? [sx + sw * 1.5 + (j - 1.5) * 0.1 * U, fy - (j % 2 ? Math.max(0, s) : Math.max(0, -s)) * 0.07 * U] : [cx + kx * (0.62 + (j % 2) * 0.06) * U, sy + (0.3 + (j - 1.5) * 0.04) * U - (j % 2 ? Math.max(0, s) : Math.max(0, -s)) * 0.08 * U]; b.limb([sx, sy, kn[0], kn[1], ft[0], ft[1]], U * 0.055, up ? dark : ink) }
  if (dir === 2) for (let j = 0; j < 4; j++) leg(0, j, true)
  else for (const kx of [-1, 1]) for (let j = 0; j < 4; j++) leg(kx, j, false)
  if (dir === 1) b.body(P.circle(hx, hy, 0.16 * U), dark)
  b.body(P.ell(bx, by - 0.06 * U, 0.3 * U, 0.27 * U), c)
  b.detail(P.poly([bx, by - 0.24 * U, bx + 0.08 * U, by - 0.06 * U, bx, by + 0.08 * U, bx - 0.08 * U, by - 0.06 * U]), look.accent || P0.danger, 0.9)
  if (dir !== 1) { b.body(P.circle(hx, hy, 0.17 * U), dark); for (const k of dir === 0 ? [-1, 1] : [0.4, 1.2]) { b.detail(P.circle(hx + (dir === 0 ? k * 0.07 * U : k * 0.07 * U), hy + (dir === 0 ? 0.02 : -0.03) * U, 0.035 * U), pose.hurt ? '#ffffff' : P0.danger) } if (pose.atk >= 0) for (const k of [-1, 1]) b.limb([hx + (dir === 0 ? k * 0.05 * U : 0.12 * U), hy + (dir === 0 ? 0.12 * U : k * 0.04 * U), hx + (dir === 0 ? k * 0.03 * U : 0.24 * U), hy + (dir === 0 ? 0.24 * U : k * 0.02 * U)], U * 0.04, '#f3ead8') }
  if (dir === 2) for (let j = 0; j < 4; j++) leg(0, j, false)
  return [bx, by - 0.33 * U]
}

// Летун: летучая мышь; в сеттингах будущего дрон с винтом. Висит над землёй.
function drawFlyer(b, cx, fy, U, dir, pose, look, P0, drone) {
  const c = look.color, dark = shade(c, -0.3), up = pose.s > 0 || pose.bob > 0.01, cy = fy - 0.72 * U - pose.bob * U + (pose.atk === 1 ? 0.14 * U : 0), ink = P0.ink
  if (drone) {
    b.line((q) => { q.beginPath(); q.moveTo(cx - (up ? 0.42 : 0.2) * U, cy - 0.24 * U); q.lineTo(cx + (up ? 0.42 : 0.2) * U, cy - 0.24 * U) }, up ? '#c9d1dc' : '#8a93a8', U * 0.05)
    b.limb([cx, cy - 0.24 * U, cx, cy - 0.1 * U], U * 0.04, '#4a505c')
    b.body(P.ell(cx, cy, 0.3 * U, 0.17 * U), c)
    b.detail(P.rrect(cx - 0.3 * U, cy - 0.02 * U, 0.6 * U, 0.05 * U, 1), dark)
    if (dir !== 1) b.detail(P.circle(cx + (dir === 2 ? 0.16 * U : 0), cy + 0.01 * U, 0.075 * U), pose.hurt ? '#ffffff' : look.accent || P0.danger)
    if (pose.atk >= 0 && dir !== 1) b.limb([cx + (dir === 2 ? 0.2 : 0) * U, cy + 0.1 * U, cx + (dir === 2 ? 0.34 : 0) * U, cy + (dir === 2 ? 0.14 : 0.26) * U], U * 0.06, '#4a505c')
    return [cx, cy - 0.26 * U]
  }
  const wing = (k) => { const tip = up ? -0.34 : 0.14; b.body(P.poly([cx + k * 0.08 * U, cy - 0.06 * U, cx + k * 0.5 * U, cy + tip * U, cx + k * 0.42 * U, cy + (tip + 0.2) * U, cx + k * 0.28 * U, cy + (tip * 0.4 + 0.14) * U, cx + k * 0.14 * U, cy + 0.12 * U]), dark) }
  if (dir === 2) wing(-0.9); else { wing(-1); wing(1) }
  b.body(P.ell(cx, cy, 0.15 * U, 0.2 * U), c)
  const hy = cy - 0.14 * U, hx = cx + (dir === 2 ? 0.08 * U : 0)
  for (const k of [-1, 1]) b.body(P.poly([hx + k * 0.04 * U, hy - 0.1 * U, hx + k * 0.14 * U, hy - 0.3 * U, hx + k * 0.16 * U, hy - 0.04 * U]), dark)
  b.body(P.circle(hx, hy, 0.14 * U), c)
  if (dir === 0) { for (const k of [-1, 1]) b.detail(P.circle(hx + k * 0.06 * U, hy - 0.01 * U, 0.035 * U), pose.hurt ? ink : P0.danger); if (pose.atk >= 0) for (const k of [-1, 1]) b.detail(P.poly([hx + k * 0.03 * U, hy + 0.08 * U, hx + k * 0.05 * U, hy + 0.18 * U, hx + k * 0.07 * U, hy + 0.08 * U]), '#ffffff') }
  if (dir === 2) { b.detail(P.circle(hx + 0.07 * U, hy - 0.01 * U, 0.035 * U), pose.hurt ? ink : P0.danger); wing(0.5) }
  return [hx, hy - 0.16 * U]
}

// Один кадр существа темы в рамке s x s: ноги в (s / 2, s * AY). who: { look, boss }.
export const AY = 0.92
export function drawFrame(x, s, dir, name, i, who, st, P0, era) {
  const look = who.look, body = look.body || 'human', U = s / 1.85, cx = s / 2, fy = s * AY, pose = poseOf(name, i), b = brush(x, U, st, P0.ink)
  if (body === 'human' || body === 'undead' || body === 'robot') { drawHuman(x, cx, fy, U * 0.98, dir, pose, look, st, P0, body); return }
  const p2 = pose.roll ? poseOf('idle', pose.roll - 1) : pose
  // Диагонали: зверь вбок, остальные лицом или спиной.
  if (dir > 2) dir = body === 'beast' ? 2 : dir - 3
  const top = body === 'beast' ? drawBeast(b, cx, fy, U, dir, p2, look, P0) : body === 'slime' ? drawSlime(b, cx, fy, U, dir, p2, look, P0) : body === 'spider' ? drawSpider(b, cx, fy, U, dir, p2, look, P0) : drawFlyer(b, cx, fy, U, dir, p2, look, P0, era === 'future')
  // Рога и корона у существ: над головой.
  if (look.horns || look.helmet === 'horned') for (const k of [-1, 1]) b.body(P.poly([top[0] + k * 0.08 * U, top[1] + 0.06 * U, top[0] + k * 0.2 * U, top[1] - 0.2 * U, top[0] + k * 0.16 * U, top[1] + 0.1 * U]), '#f3ead8')
  if (look.helmet === 'crown') b.body(P.poly([top[0] - 0.14 * U, top[1] + 0.05 * U, top[0] - 0.14 * U, top[1] - 0.12 * U, top[0] - 0.06 * U, top[1] - 0.04 * U, top[0], top[1] - 0.16 * U, top[0] + 0.06 * U, top[1] - 0.04 * U, top[0] + 0.14 * U, top[1] - 0.12 * U, top[0] + 0.14 * U, top[1] + 0.05 * U]), P0.gold || '#ffd23f')
}

// Своя фигура темы (px): один вид на все стороны, кадры шага по очереди, в ударе второй кадр.
function drawPx(x, s, px, name, i) {
  const n = px.frames.length, f = name === 'walk' ? i % n : name === 'attack' && i === 1 ? Math.min(1, n - 1) : name === 'idle' ? 0 : 0
  const c = pxCanvas(px, f, s * 0.8), k = Math.min((s * 0.9) / c.width, (s * 0.86) / c.height)
  x.imageSmoothingEnabled = false
  x.drawImage(c, (s - c.width * k) / 2, s * AY - c.height * k + (name === 'idle' && i ? s * 0.02 : 0), c.width * k, c.height * k)
}

// ---------- текстуры ----------
export function makeChars(scene, L, T, ts) {
  const st = styleOf(T), pix = st === 'pixel', P0 = L.palette, u = Math.max(1, L.unit || 1), ROWS = T.camera === 'iso' ? DIRS_ISO : DIRS
  const keyOf = (k) => 'rpg:' + T.style + ':' + T.setting + ':' + ts + ':' + ROWS + ':' + k
  // Лист: 3 стороны по COLS кадров. В пиксельных стилях весь лист разом к сетке (рамка кадра кратна пикселю).
  // Листы с 3D-моделей (look2d-sprites.js: Phaser 4, ретро-стили или sprites: true): стороны и кадры листа модели
  // вместо рисунка кодом, рельеф с модели. Нет листа для героя или врага — рисунок кодом.
  const SP = G().sprites2d && G().sprites2d.useFor(T) ? G().sprites2d : null
  // Герой листом только в ближнем бою: со стволом в руках (shoot, both) рисунок кодом держит оружие.
  const spriteOf = (who, role) => { const n = SP && !(role === 'hero' && T.combat !== 'melee') ? SP.pick(who, role, T) : null; return n && SP.has(n) ? n : null }
  function sheet(k, who, scale) {
    const key = keyOf(k)
    const fw = Math.max(u * 8, Math.round((ts * 1.85 * scale) / u) * u)
    const sp = who.px ? null : spriteOf(who, k.startsWith('hero') ? 'hero' : 'enemy')
    // toon и anime: мультяшный кадр (ступени света, обводка), look2d-sprites.js. Кадр листа не крупнее клетки:
    // у слизи (fill 0,55) он вылезал за клетку и край обрезался квадратом
    const spSize = sp ? Math.min(1, 0.74 / SP.fill(sp)) : 1
    const spDraw = (x, d, c, normal) => SP.draw(x, sp, SP_VIEW[d], SP_LIST[c][0], SP_LIST[c][1], { fw, fh: fw, ay: AY, size: spSize, normal, style: T.style, ink: P0.ink })
    if (!scene.textures.exists(key)) {
      let out = canvas(fw * COLS, fw * ROWS)
      const ox = out.getContext('2d')
      for (let d = 0; d < ROWS; d++) for (let c = 0; c < COLS; c++) { ox.save(); ox.translate(c * fw, d * fw); ox.beginPath(); ox.rect(0, 0, fw, fw); ox.clip(); if (who.px) drawPx(ox, fw, who.px, LIST[c][0], LIST[c][1]); else if (sp) spDraw(ox, d, c, false); else drawFrame(ox, fw, d, LIST[c][0], LIST[c][1], who, st, P0, T.era); ox.restore() }
      if (pix && !who.px && G().look2d.pixelize) { try { const sm = G().look2d.pixelize(out, { width: Math.round((fw * COLS) / u), height: Math.round((fw * ROWS) / u), palette: 20, style: T.style, setting: T.setting }); if (sp && SP.outline) SP.outline(sm, P0.ink); const big = canvas(fw * COLS, fw * ROWS), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, fw * COLS, fw * ROWS); out = big } catch (_) {} }
      const t = scene.textures.addCanvas(key, out)
      for (let d = 0; d < ROWS; d++) for (let c = 0; c < COLS; c++) t.add(d * COLS + c, 0, c * fw, d * fw, fw, fw)
      if (pix && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
      if (sp) SP.normals(scene, key, ROWS * COLS, fw, fw, (x, i) => spDraw(x, Math.floor(i / COLS), i % COLS, true), COLS, pix ? u : 1)
    }
    return { key, fw, fh: fw, ay: AY, frames: FRAMES, cols: COLS }
  }
  const foes = {}, bosses = {}
  return {
    hero: sheetFor(T.hero) || sheet('hero', T.hero, 1),
    // Бой both: вне удара в руках ствол (отдельный спрайт вида), поэтому нужен лист героя без меча.
    heroBare: T.combat === 'both' ? sheet('hero0', { ...T.hero, look: { ...T.hero.look, weapon: 'none' } }, 1) : null,
    foe(k) { const f = T.enemies[k] || T.enemies[0]; return foes[k] || (foes[k] = sheetFor(f) || sheet('foe' + k, f, f.role === 'tank' ? 1.4 : 1)) },
    boss(ci) { const B = T.chapters[ci].boss; return bosses[ci] || (bosses[ci] = sheetFor(B) || sheet('boss' + ci, B, B.size)) },
  }
}

// Портрет для окон экрана (без Phaser): кадр «стоит» лицом, крупно.
export function portrait(T, look, who, px) {
  const c = canvas(px, px), st = styleOf(T)
  if (who.px) { drawPx(c.getContext('2d'), px, who.px, 'idle', 0); return c }
  // Герой листом (как в игре): кадр стойки лицом крупно.
  const SP = G().sprites2d, sp = SP && who === T.hero && T.combat === 'melee' && SP.useFor(T) ? SP.pick(who, 'hero', T) : null
  if (sp && SP.has(sp) && SP.draw(c.getContext('2d'), sp, 's', 'idle', 0, { fw: px, fh: px, ay: 0.95, size: Math.min(1.3, 0.9 / SP.fill(sp)), style: T.style, ink: look.palette.ink })) return c
  drawFrame(c.getContext('2d'), px, 0, 'idle', 0, who, st === 'pixel' ? 'toon' : st, look.palette, T.era)
  return c
}
export const heroIcon = (T, look, px) => portrait(T, look, T.hero, px)
