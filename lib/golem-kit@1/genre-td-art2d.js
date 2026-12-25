/*
 * genre-td-art2d.js: рисунки движка «защита башнями» на canvas 2D: башни по эпохе сеттинга (old: камень и дерево,
 * now: турели и бетон, future: тёмный металл и свечение) и уровню, враги силуэтом вида модели бестиария (двуногий,
 * четвероногий, слизень, летун), база и вход, украшения сеттинга. Общие у 2D-вида (genre-td-view2d.js) и значков
 * экрана (кольцо выбора башни). Начало координат: середина клетки, s — размер клетки в пикселях.
 */
export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const A = p(a), B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const shade = (c, k) => (k < 0 ? mix(c, '#000000', -k) : mix(c, '#ffffff', k))
const TAU = Math.PI * 2
export const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
// Цвет дороги, заметный на земле: близкий по яркости к земле темнеет (или светлеет на тёмной земле).
// Места под башни: чуть светлее земли, а у светлой дороги на тёмной земле — темнее (дорога не сливается с ними).
export const plotColor = (ground, road) => (lum(road) > lum(ground) + 0.08 && lum(ground) < 0.4 ? mix(ground, '#000000', 0.22) : mix(ground, '#ffffff', 0.14))
export function roadColor(path, ground) {
  const a = [1, 3, 5].map((i) => parseInt(path.slice(i, i + 2), 16) / 255), b = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16) / 255)
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.sqrt(3) >= 0.2 || Math.abs(lum(path) - lum(ground)) >= 0.18) return path
  return lum(ground) > 0.35 ? mix(path, '#1e1a24', 0.5) : mix(path, '#ffffff', 0.35)
}

// Цвета эпохи: основание, тело, отделка, свечение.
export const ERA_COL = {
  old: { base: '#8f8a80', body: '#b5ad9c', trim: '#7a5232', roof: '#a8432f', glow: '#ffd36a', metal: '#6a6a72' },
  now: { base: '#6f7680', body: '#9aa3ad', trim: '#3d434c', roof: '#56606c', glow: '#ffb03a', metal: '#4a5058' },
  future: { base: '#2c3148', body: '#4a5272', trim: '#1c2032', roof: '#3a4466', glow: '#5ff3ff', metal: '#2a2f45' },
}
export const KIND_COL = { gun: '#e0b050', cannon: '#d0603a', frost: '#7ad8ff', sniper: '#c8c8d8', tesla: '#9a7aff', poison: '#7ad04a', support: '#ffd84a' }

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }
function fillLine(c, fill, line, lw) { c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = lw; c.strokeStyle = line; c.stroke() } }

// Башня: kind, lv 1..3, era, aim угол (экранный, 0 вправо), t время (анимация), color цвет темы.
export function drawTower(c, s, kind, lv, era, aim = -Math.PI / 2, t = 0, color = null) {
  const E = ERA_COL[era] || ERA_COL.old, K = color || KIND_COL[kind] || '#ffffff'
  const k = s * (0.9 + 0.07 * lv), lw = Math.max(1, s * 0.035), ol = 'rgba(0,0,0,0.55)'
  c.save()
  // Тень и основание.
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, s * 0.28, k * 0.42, k * 0.16, 0, 0, TAU); c.fill()
  rr(c, -k * 0.38, s * 0.02, k * 0.76, k * 0.3, k * 0.08); fillLine(c, E.base, ol, lw)
  if (lv >= 2) { c.fillStyle = lv >= 3 ? '#ffd24a' : '#d8dde4'; c.fillRect(-k * 0.38, s * 0.02 + k * 0.12, k * 0.76, k * 0.05) }
  const top = -k * 0.42
  const barrel = (len, w, col) => { c.save(); c.rotate(aim); rr(c, 0, -w / 2, len, w, w * 0.3); fillLine(c, col, ol, lw); c.restore() }
  if (era === 'old') {
    switch (kind) {
      case 'gun': case 'sniper': {
        const w = kind === 'sniper' ? 0.3 : 0.36
        rr(c, -k * w, top, k * w * 2, k * 0.5, k * 0.05); fillLine(c, E.body, ol, lw)
        for (let i = -1; i <= 1; i++) { c.fillStyle = E.body; c.fillRect(i * k * w * 0.66 - k * 0.06, top - k * 0.1, k * 0.12, k * 0.12); c.strokeStyle = ol; c.lineWidth = lw; c.strokeRect(i * k * w * 0.66 - k * 0.06, top - k * 0.1, k * 0.12, k * 0.12) }
        c.fillStyle = E.trim; c.fillRect(-k * 0.05, top + k * 0.18, k * 0.1, k * 0.16)
        c.save(); c.translate(0, top - k * 0.06); if (kind === 'sniper') barrel(k * 0.5, k * 0.08, E.trim); else { c.rotate(aim); c.strokeStyle = E.trim; c.lineWidth = lw * 1.6; c.beginPath(); c.arc(k * 0.08, 0, k * 0.16, -1.2, 1.2); c.stroke() } c.restore()
        break
      }
      case 'cannon': {
        c.strokeStyle = E.trim; c.lineWidth = lw * 2.4; c.beginPath(); c.moveTo(-k * 0.3, s * 0.05); c.lineTo(0, top + k * 0.2); c.lineTo(k * 0.3, s * 0.05); c.stroke()
        c.save(); c.translate(0, top + k * 0.2); c.rotate(-0.9 + Math.sin(t * 2) * 0.05); c.fillStyle = E.trim; c.fillRect(0, -k * 0.04, k * 0.42, k * 0.08); c.beginPath(); c.arc(k * 0.44, 0, k * 0.1, 0, TAU); fillLine(c, '#6a6a6a', ol, lw); c.restore()
        break
      }
      case 'frost': case 'tesla': {
        rr(c, -k * 0.2, top + k * 0.12, k * 0.4, k * 0.4, k * 0.04); fillLine(c, E.body, ol, lw)
        const y = top - k * 0.05 + Math.sin(t * 3) * k * 0.03
        c.beginPath(); c.moveTo(0, y - k * 0.22); c.lineTo(k * 0.14, y); c.lineTo(0, y + k * 0.2); c.lineTo(-k * 0.14, y); c.closePath(); fillLine(c, K, ol, lw)
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.moveTo(0, y - k * 0.18); c.lineTo(k * 0.05, y - k * 0.02); c.lineTo(-k * 0.02, y); c.fill()
        break
      }
      case 'poison': {
        c.beginPath(); c.ellipse(0, top + k * 0.3, k * 0.32, k * 0.22, 0, 0, TAU); fillLine(c, '#3a3a3a', ol, lw)
        c.beginPath(); c.ellipse(0, top + k * 0.18, k * 0.28, k * 0.09, 0, 0, TAU); fillLine(c, K, ol, lw)
        for (let i = 0; i < 2; i++) { const p = (t * 0.8 + i * 0.5) % 1; c.fillStyle = `rgba(150,240,90,${1 - p})`; c.beginPath(); c.arc((i - 0.5) * k * 0.2, top + k * 0.1 - p * k * 0.4, k * 0.06, 0, TAU); c.fill() }
        break
      }
      default: { // support: знамя
        c.fillStyle = E.trim; c.fillRect(-k * 0.03, top - k * 0.2, k * 0.06, k * 0.72)
        const w = Math.sin(t * 4) * k * 0.04
        c.beginPath(); c.moveTo(k * 0.03, top - k * 0.2); c.quadraticCurveTo(k * 0.2, top - k * 0.12 + w, k * 0.36, top - k * 0.16); c.lineTo(k * 0.36, top + k * 0.12); c.quadraticCurveTo(k * 0.2, top + k * 0.16 + w, k * 0.03, top + k * 0.1); c.closePath(); fillLine(c, K, ol, lw)
      }
    }
  } else {
    const fut = era === 'future'
    const body = (w, h, y) => { rr(c, -k * w, y, k * w * 2, k * h, k * (fut ? 0.12 : 0.05)); fillLine(c, E.body, ol, lw) }
    switch (kind) {
      case 'gun': body(0.26, 0.3, top + k * 0.22); c.save(); c.translate(0, top + k * 0.28); c.beginPath(); c.arc(0, 0, k * 0.19, 0, TAU); fillLine(c, E.metal, ol, lw); barrel(k * 0.42, k * 0.07, fut ? K : E.trim); if (!fut) { c.save(); c.rotate(aim); c.fillStyle = E.trim; c.fillRect(0, k * 0.05, k * 0.36, k * 0.05); c.restore() } c.restore(); break
      case 'sniper': body(0.2, 0.42, top + k * 0.1); c.save(); c.translate(0, top + k * 0.14); c.beginPath(); c.arc(0, 0, k * 0.14, 0, TAU); fillLine(c, E.metal, ol, lw); barrel(k * 0.62, k * 0.06, fut ? K : E.trim); c.restore(); break
      case 'cannon': body(0.3, 0.26, top + k * 0.26); c.save(); c.translate(0, top + k * 0.26); if (fut) { c.beginPath(); c.arc(0, -k * 0.06, k * 0.17 + Math.sin(t * 5) * k * 0.015, 0, TAU); fillLine(c, K, ol, lw); c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(-k * 0.05, -k * 0.1, k * 0.05, 0, TAU); c.fill() } else { c.beginPath(); c.arc(0, 0, k * 0.2, 0, TAU); fillLine(c, E.metal, ol, lw); barrel(k * 0.3, k * 0.16, E.trim) } c.restore(); break
      case 'frost': body(0.24, 0.32, top + k * 0.2); c.save(); c.translate(0, top + k * 0.16); c.rotate(t * 1.5); for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(k * 0.08, -k * 0.24); c.lineTo(-k * 0.08, -k * 0.24); c.closePath(); fillLine(c, K, ol, lw) } c.restore(); break
      case 'tesla': {
        body(0.2, 0.36, top + k * 0.18)
        for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, top + k * (0.24 - i * 0.1), k * (0.2 - i * 0.03), k * 0.05, 0, 0, TAU); fillLine(c, i % 2 ? E.metal : '#c08a4a', ol, lw) }
        c.beginPath(); c.arc(0, top - k * 0.1, k * 0.1, 0, TAU); fillLine(c, K, ol, lw)
        if (Math.sin(t * 9) > 0.6) { c.strokeStyle = '#ffffff'; c.lineWidth = lw; c.beginPath(); c.moveTo(0, top - k * 0.1); c.lineTo(k * 0.12, top - k * 0.2); c.lineTo(k * 0.06, top - k * 0.26); c.stroke() }
        break
      }
      case 'poison': body(0.28, 0.34, top + k * 0.16); c.beginPath(); c.ellipse(0, top + k * 0.14, k * 0.22, k * 0.14, 0, 0, TAU); fillLine(c, K, ol, lw); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-k * 0.12, top + k * 0.08, k * 0.07, k * 0.08); c.save(); c.translate(0, top + k * 0.3); barrel(k * 0.32, k * 0.08, E.metal); c.restore(); break
      default: { // support: радар или усилитель
        body(0.12, 0.42, top + k * 0.12)
        c.save(); c.translate(0, top + k * 0.06); c.rotate(fut ? 0 : t * 1.2)
        if (fut) { c.strokeStyle = K; c.lineWidth = lw * 1.4; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4); c.beginPath(); c.arc(0, 0, k * 0.2, 0, TAU); c.stroke(); c.globalAlpha = 1; c.beginPath(); c.arc(0, 0, k * 0.08, 0, TAU); fillLine(c, K, ol, lw) } else { c.beginPath(); c.ellipse(0, 0, k * 0.26, k * 0.1, 0, 0, TAU); fillLine(c, '#d8dde4', ol, lw); c.fillStyle = K; c.beginPath(); c.arc(0, 0, k * 0.04, 0, TAU); c.fill() }
        c.restore()
      }
    }
    if (fut) { c.fillStyle = E.glow; c.globalAlpha = 0.8; c.fillRect(-k * 0.3, s * 0.02 + k * 0.22, k * 0.6, k * 0.03); c.globalAlpha = 1 }
  }
  // Знак уровня: звёзды над основанием.
  if (lv >= 2) { c.fillStyle = lv >= 3 ? '#ffd24a' : '#ffffff'; for (let i = 0; i < lv - 1; i++) star(c, (i - (lv - 2) / 2) * k * 0.2, s * 0.24, k * 0.07) }
  c.restore()
}
function star(c, x, y, r) {
  c.beginPath()
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) }
  c.closePath(); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1; c.stroke()
}

// Враг: arch biped | quad | blob | flyer | flyerArms; r — радиус в пикселях; ph фаза шага; face -1 | 1; flash вспышка попадания.
export function drawEnemy(c, arch, r, col, col2, ph, face, flash, boss) {
  const ol = 'rgba(0,0,0,0.6)', lw = Math.max(1, r * 0.12)
  const C = flash ? '#ffffff' : col, C2 = flash ? '#ffffff' : col2 || shade(col, -0.25)
  c.save()
  c.scale(face < 0 ? -1 : 1, 1)
  const fly = arch === 'flyer' || arch === 'flyerArms'
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(0, r * 0.9, r * 0.8, r * 0.28, 0, 0, TAU); c.fill()
  const sw = Math.sin(ph * TAU)
  if (fly) {
    c.translate(0, -r * 0.9 + Math.sin(ph * TAU * 2) * r * 0.12)
    const wv = Math.sin(ph * TAU * 3) * 0.7
    for (const sx of [-1, 1]) { c.save(); c.scale(sx, 1); c.rotate(-0.3 + wv * 0.5); c.beginPath(); c.moveTo(r * 0.2, 0); c.quadraticCurveTo(r * 1.2, -r * 1.1, r * 1.5, -r * 0.1); c.quadraticCurveTo(r * 0.9, r * 0.1, r * 0.2, r * 0.25); c.closePath(); fillLine(c, C2, ol, lw); c.restore() }
    c.beginPath(); c.ellipse(0, 0, r * 0.62, r * 0.55, 0, 0, TAU); fillLine(c, C, ol, lw)
  } else if (arch === 'quad') {
    for (const [lx, p] of [[-0.5, 0], [0.5, 0.5]]) for (const o of [0, 0.18]) { const k = Math.sin((ph + p) * TAU) * r * 0.15; c.fillStyle = C2; c.fillRect((lx + o) * r - r * 0.09 + k, r * 0.15, r * 0.18, r * 0.65) }
    c.beginPath(); c.ellipse(0, 0, r * 0.9, r * 0.5, 0, 0, TAU); fillLine(c, C, ol, lw)
    c.beginPath(); c.arc(r * 0.85, -r * 0.3, r * 0.42, 0, TAU); fillLine(c, C, ol, lw)
    c.translate(r * 0.55, -r * 0.6)
  } else if (arch === 'blob') {
    const sq = 1 + sw * 0.08
    c.beginPath(); c.ellipse(0, r * 0.25 - (sq - 1) * r, r * 0.85 / sq, r * 0.75 * sq, 0, Math.PI, 0); c.lineTo(r * 0.85 / sq, r * 0.8); c.quadraticCurveTo(0, r * 0.95, -r * 0.85 / sq, r * 0.8); c.closePath(); fillLine(c, C, ol, lw)
    c.translate(r * 0.15, -r * 0.1)
  } else {
    c.fillStyle = C2; c.fillRect(-r * 0.32 + sw * r * 0.12, r * 0.25, r * 0.24, r * 0.65); c.fillRect(r * 0.08 - sw * r * 0.12, r * 0.25, r * 0.24, r * 0.65)
    rr(c, -r * 0.45, -r * 0.45, r * 0.9, r * 0.85, r * 0.25); fillLine(c, C, ol, lw)
    c.beginPath(); c.arc(r * 0.05, -r * 0.7, r * 0.42, 0, TAU); fillLine(c, C, ol, lw)
    c.translate(r * 0.05, -r * 0.78)
  }
  // Глаза: злые, белок и зрачок.
  c.fillStyle = '#ffffff'
  for (const ex of [-0.12, 0.2]) { c.beginPath(); c.arc(ex * r, 0, r * 0.13, 0, TAU); c.fill() }
  c.fillStyle = '#1a1a1a'
  for (const ex of [-0.08, 0.24]) { c.beginPath(); c.arc(ex * r, r * 0.02, r * 0.07, 0, TAU); c.fill() }
  c.strokeStyle = '#1a1a1a'; c.lineWidth = lw; c.beginPath(); c.moveTo(-0.26 * r, -0.18 * r); c.lineTo(-0.02 * r, -0.1 * r); c.moveTo(0.34 * r, -0.18 * r); c.lineTo(0.1 * r, -0.1 * r); c.stroke()
  if (boss) { c.fillStyle = '#ffd24a'; c.beginPath(); c.moveTo(-r * 0.3, -r * 0.3); c.lineTo(-r * 0.3, -r * 0.62); c.lineTo(-r * 0.15, -r * 0.45); c.lineTo(0, -r * 0.7); c.lineTo(r * 0.15, -r * 0.45); c.lineTo(r * 0.3, -r * 0.62); c.lineTo(r * 0.3, -r * 0.3); c.closePath(); fillLine(c, '#ffd24a', ol, lw) }
  c.restore()
}

// База (то, что защищаем) и вход врагов по эпохе.
export function drawBase(c, s, era, accent, t) {
  const E = ERA_COL[era] || ERA_COL.old, ol = 'rgba(0,0,0,0.55)', lw = Math.max(1, s * 0.03)
  c.save()
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, s * 0.35, s * 0.7, s * 0.25, 0, 0, TAU); c.fill()
  if (era === 'old') {
    rr(c, -s * 0.6, -s * 0.5, s * 1.2, s * 0.9, s * 0.04); fillLine(c, E.body, ol, lw)
    for (const x of [-0.6, 0.35]) { rr(c, x * s, -s * 0.9, s * 0.25, s * 1.3, s * 0.03); fillLine(c, E.body, ol, lw); c.beginPath(); c.moveTo(x * s - s * 0.04, -s * 0.9); c.lineTo(x * s + s * 0.125, -s * 1.2); c.lineTo(x * s + s * 0.29, -s * 0.9); c.closePath(); fillLine(c, E.roof, ol, lw) }
    rr(c, -s * 0.14, -s * 0.05, s * 0.28, s * 0.45, s * 0.12); fillLine(c, E.trim, ol, lw)
    c.fillStyle = E.trim; c.fillRect(-s * 0.02, -s * 1.15, s * 0.04, s * 0.5); c.fillStyle = accent; c.beginPath(); c.moveTo(s * 0.02, -s * 1.15); c.lineTo(s * 0.3, -s * 1.05 + Math.sin(t * 3) * s * 0.03); c.lineTo(s * 0.02, -s * 0.95); c.fill()
  } else {
    rr(c, -s * 0.62, -s * 0.35, s * 1.24, s * 0.75, s * 0.12); fillLine(c, E.body, ol, lw)
    c.beginPath(); c.ellipse(0, -s * 0.35, s * 0.45, s * 0.42, 0, Math.PI, 0); fillLine(c, era === 'future' ? E.roof : '#c8cdd4', ol, lw)
    c.fillStyle = era === 'future' ? E.glow : accent; c.globalAlpha = 0.7 + 0.3 * Math.sin(t * 3); c.fillRect(-s * 0.4, s * 0.05, s * 0.8, s * 0.06); c.globalAlpha = 1
  }
  c.restore()
}
export function drawPortal(c, s, era, danger, t) {
  c.save()
  const g = c.createRadialGradient(0, 0, s * 0.05, 0, 0, s * 0.6)
  g.addColorStop(0, era === 'future' ? '#ffffff' : '#1a0f14'); g.addColorStop(0.6, danger); g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g; c.globalAlpha = 0.8 + 0.2 * Math.sin(t * 4)
  c.beginPath(); c.ellipse(0, 0, s * 0.6, s * 0.45, 0, 0, TAU); c.fill()
  c.restore()
}

// Украшения клетки по сеттингу: дерево, ель, камень, куст, кристалл, грибы, коралл, кактус, дом, фонарь.
const DECOR = { nature: ['tree', 'pine', 'rock', 'bush'], medieval: ['pine', 'tree', 'rock', 'bush'], fantasy: ['shroom', 'crystal', 'tree', 'bush'], modern: ['house', 'tree', 'lamp', 'bush'], desert: ['cactus', 'rock', 'rock', 'bush'], underwater: ['coral', 'rock', 'weed', 'coral'], cyberpunk: ['house', 'lamp', 'crate', 'house'], retro: ['crystal', 'rock', 'lamp', 'crate'], space: ['rock', 'crystal', 'crater', 'rock'] }
export function decorKinds(setting) { return DECOR[setting] || DECOR.nature }
export function drawDecor(c, s, kind, P, v) {
  const ol = 'rgba(0,0,0,0.45)', lw = Math.max(1, s * 0.03), k = s * (0.75 + v * 0.35)
  c.save()
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(0, s * 0.25, k * 0.35, k * 0.12, 0, 0, TAU); c.fill()
  switch (kind) {
    case 'tree': c.fillStyle = P.wood; c.fillRect(-k * 0.05, -k * 0.1, k * 0.1, k * 0.35); c.beginPath(); c.arc(0, -k * 0.25, k * 0.3, 0, TAU); fillLine(c, P.leaf, ol, lw); c.fillStyle = shade(P.leaf, 0.2); c.beginPath(); c.arc(-k * 0.08, -k * 0.33, k * 0.12, 0, TAU); c.fill(); break
    case 'pine': c.fillStyle = P.wood; c.fillRect(-k * 0.04, k * 0.05, k * 0.08, k * 0.2); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, -k * (0.55 - i * 0.18)); c.lineTo(k * (0.18 + i * 0.06), k * (0.05 - i * 0.04) - k * 0.1 * (2 - i)); c.lineTo(-k * (0.18 + i * 0.06), k * (0.05 - i * 0.04) - k * 0.1 * (2 - i)); c.closePath(); fillLine(c, shade(P.leaf, -0.15), ol, lw) } break
    case 'rock': case 'crater': c.beginPath(); c.moveTo(-k * 0.3, k * 0.2); c.lineTo(-k * 0.22, -k * 0.08); c.lineTo(0, -k * 0.2); c.lineTo(k * 0.25, -k * 0.05); c.lineTo(k * 0.3, k * 0.2); c.closePath(); fillLine(c, P.rock, ol, lw); break
    case 'bush': for (const [x, y, r] of [[-0.14, 0.05, 0.16], [0.12, 0.06, 0.15], [0, -0.06, 0.18]]) { c.beginPath(); c.arc(x * k, y * k, r * k, 0, TAU); fillLine(c, shade(P.leaf, 0.08), ol, lw) } break
    case 'crystal': for (const [x, h] of [[-0.12, 0.4], [0.06, 0.55], [0.18, 0.3]]) { c.beginPath(); c.moveTo(x * k - k * 0.07, k * 0.15); c.lineTo(x * k, k * (0.15 - h)); c.lineTo(x * k + k * 0.07, k * 0.15); c.closePath(); fillLine(c, P.accent, ol, lw) } break
    case 'shroom': c.fillStyle = '#f0e6d0'; c.fillRect(-k * 0.06, -k * 0.05, k * 0.12, k * 0.28); c.beginPath(); c.ellipse(0, -k * 0.08, k * 0.28, k * 0.18, 0, Math.PI, 0); fillLine(c, P.danger, ol, lw); break
    case 'coral': c.strokeStyle = P.scenery; c.lineWidth = k * 0.08; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, k * 0.2); c.lineTo(0, -k * 0.2); c.moveTo(0, 0); c.lineTo(-k * 0.18, -k * 0.25); c.moveTo(0, -k * 0.05); c.lineTo(k * 0.16, -k * 0.3); c.stroke(); break
    case 'weed': c.strokeStyle = P.leaf; c.lineWidth = k * 0.06; c.beginPath(); for (const x of [-0.1, 0.05, 0.15]) { c.moveTo(x * k, k * 0.2); c.quadraticCurveTo(x * k + k * 0.12, -k * 0.1, x * k, -k * 0.35) } c.stroke(); break
    case 'cactus': c.lineCap = 'round'; c.strokeStyle = P.leaf; c.lineWidth = k * 0.14; c.beginPath(); c.moveTo(0, k * 0.2); c.lineTo(0, -k * 0.35); c.moveTo(0, -k * 0.05); c.lineTo(-k * 0.18, -k * 0.05); c.lineTo(-k * 0.18, -k * 0.2); c.stroke(); break
    case 'house': rr(c, -k * 0.3, -k * 0.3, k * 0.6, k * 0.5, k * 0.03); fillLine(c, P.scenery, ol, lw); c.fillStyle = P.accent; c.globalAlpha = 0.7; for (const x of [-0.18, 0.06]) c.fillRect(x * k, -k * 0.2, k * 0.1, k * 0.1); c.globalAlpha = 1; break
    case 'lamp': c.fillStyle = '#4a4f5a'; c.fillRect(-k * 0.03, -k * 0.4, k * 0.06, k * 0.6); c.fillStyle = P.accent; c.beginPath(); c.arc(0, -k * 0.42, k * 0.08, 0, TAU); c.fill(); break
    default: rr(c, -k * 0.2, -k * 0.15, k * 0.4, k * 0.35, k * 0.03); fillLine(c, P.wood, ol, lw)
  }
  c.restore()
}
