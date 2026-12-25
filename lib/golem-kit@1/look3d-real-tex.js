/*
 * look3d-real-tex.js: поверхности стиля «реализм» (look3d-real.js), нарисованные кодом на canvas.
 * Приёмы и часть рисунков из Lumina Zombies (luminabench.com), с разрешения автора: speck, stains, drips, mottle, runs,
 * scratches, chips, карта нормалей из карты высот (nrmTex), их металл с панелями, рифлёная палуба, профнастил и
 * мокрая шероховатость (TX.metal, TX.deck, TX.rib, TX.nPanel, TX.nDeck, TX.nRib, TX.rWet). Бетон, кирпич, асфальт,
 * плитка, камень, доски и земля нарисованы своими по тем же приёмам.
 *
 *   const T = realTextures(512)   // { albedo, normal: DataArrayTexture (слой на поверхность), size, layers } | null без DOM
 *
 * Слой = номер поверхности (REAL_SURFS). albedo: rgb деталь около 0,75 (цвет даёт вершина или материал), a шероховатость;
 * normal: rgb нормаль в пространстве текстуры. Рисуется один раз на страницу и размер (кэш).
 */
import * as THREE from 'three'
import { rng } from './look3d-base.js'

// Номера поверхностей: 1-4 те же, что SURFS набора (wall wood roof metal), дальше свои.
export const REAL_SURFS = { paint: 0, concrete: 1, wood: 2, roof: 3, metal: 4, brick: 5, asphalt: 6, tile: 7, deck: 8, rib: 9, stone: 10, dirt: 11 }
export const REAL_LAYERS = Object.keys(REAL_SURFS).length
// Метров на повтор рисунка и металличность по слою (шейдер берёт их массивами).
export const REAL_SCALE = [1.6, 2.4, 2.4, 2, 2, 1.6, 3.2, 2.4, 2, 2.4, 2.4, 2.8]
export const REAL_METAL = [0.05, 0, 0, 0.1, 0.45, 0, 0, 0.05, 0.45, 0.35, 0, 0]
// Разбиение повторов (look3d-notile.js) по слою: режим варианта плитки (0 как есть, 1 отражение по x, 2 по обеим осям,
// 3 и повороты на 90°, 4 любой поворот) и шаг сдвига в долях плитки (0 любой). Швы кладки и плитки остаются на месте,
// подтёки на стенах (бетон, металл, кирпич, профнастил, камень) не переворачиваются.
export const REAL_TILE_MODE = [4, 1, 2, 0, 1, 1, 4, 3, 2, 0, 1, 4]
export const REAL_TILE_Q = [[0, 0], [0.5, 0.5], [0, 0.25], [1 / 6, 0.25], [1, 0.5], [0.25, 0.125], [0, 0], [0.25, 0.25], [1 / 16, 1 / 8], [1 / 12, 0], [1 / 3, 1 / 3], [0, 0]]

const TAU = Math.PI * 2
let R = rng(1)
const rr = (a, b) => a + R() * (b - a)

// ---------- приёмы рисования (Lumina Zombies) ----------
function wrapDraw(s, f) { for (let dx = -s; dx <= s; dx += s) for (let dy = -s; dy <= s; dy += s) f(dx, dy) }
function speck(g, s, n, cols, a, sz = 0.012) { for (let i = 0; i < n; i++) { g.globalAlpha = R() * a; g.fillStyle = cols[i % cols.length]; const r = R() * s * sz + 0.6; g.fillRect(R() * s, R() * s, r, r) } g.globalAlpha = 1 }
function stains(g, s, n, col, r0 = 0.04, r1 = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = R() * s, y = R() * s, r = rr(s * r0, s * r1)
    wrapDraw(s, (dx, dy) => { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2) })
  }
}
function mottle(g, s, n, a = 0.07, r0 = 0.06, r1 = 0.22) {
  for (let i = 0; i < n; i++) {
    const x = R() * s, y = R() * s, r = rr(s * r0, s * r1), c = R() < 0.5 ? '0,0,0' : '255,255,255', al = a * rr(0.5, 1)
    wrapDraw(s, (dx, dy) => { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, `rgba(${c},${al})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2) })
  }
}
// Подтёк ржавчины или грязи: сильный сверху, тоньше и извилистее вниз.
function runs(g, s, n, col, len0 = 0.1, len1 = 0.5, w0 = 1, w1 = 4) {
  for (let i = 0; i < n; i++) {
    const x = R() * s, y = R() * s, L = rr(s * len0, s * len1), w = rr(w0, w1) * s / 256, a = rr(0.18, 0.5), j1 = rr(-w, w), j2 = rr(-w, w) * 0.5, j3 = rr(-w, w)
    wrapDraw(s, (dx, dy) => {
      const gr = g.createLinearGradient(0, y + dy, 0, y + dy + L)
      gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(0.25, col.replace('A', a * 0.7)); gr.addColorStop(1, col.replace('A', 0))
      g.fillStyle = gr; g.beginPath(); g.moveTo(x + dx - w, y + dy)
      g.quadraticCurveTo(x + dx - w * 0.5 + j1, y + dy + L * 0.5, x + dx + j2, y + dy + L)
      g.quadraticCurveTo(x + dx + w * 0.5 + j3, y + dy + L * 0.5, x + dx + w, y + dy); g.fill()
    })
  }
}
function scratches(g, s, n, col, l0 = 6, l1 = 40) {
  g.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    g.strokeStyle = col; g.globalAlpha = rr(0.1, 0.45); g.lineWidth = rr(0.4, 1.3) * s / 512
    g.beginPath(); const x = R() * s, y = R() * s, a = R() * Math.PI, l = rr(l0, l1) * s / 512
    g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rr(-3, 3), y + Math.sin(a) * l * 0.5 + rr(-3, 3), x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke()
  }
  g.globalAlpha = 1
}
// Сколы краски: рваное пятно голого или ржавого металла с тёмной кромкой.
function chips(g, s, n, bare, rim, r0 = 2, r1 = 9) {
  for (let i = 0; i < n; i++) {
    const x = R() * s, y = R() * s, r = rr(r0, r1) * s / 512, k = 6 + ((R() * 5) | 0), P = []
    for (let j = 0; j < k; j++) { const a = j / k * TAU, d = r * rr(0.5, 1.15); P.push([x + Math.cos(a) * d * rr(0.9, 1.6), y + Math.sin(a) * d]) }
    const path = (o) => { g.beginPath(); P.forEach((p, j) => (j ? g.lineTo(p[0] + o, p[1] + o) : g.moveTo(p[0] + o, p[1] + o))); g.closePath() }
    g.fillStyle = rim; g.globalAlpha = 0.55; path(0.8 * s / 512); g.fill()
    g.fillStyle = bare[i % bare.length]; g.globalAlpha = rr(0.6, 0.95); path(0); g.fill()
  }
  g.globalAlpha = 1
}
// Мягкие потёки воды по бетону: узкие вертикальные полосы, к низу гаснут (без резкой кромки).
function streaks(g, s, n, rgb, a0 = 0.05, a1 = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = R() * s, y = R() * s * 0.6, L = rr(s * 0.25, s * 0.9), w = rr(3, 14) * s / 256, a = rr(a0, a1)
    for (const dy of [0, -s]) {
      const gr = g.createLinearGradient(0, y + dy, 0, y + dy + L)
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.5, `rgba(${rgb},${a * 0.6})`); gr.addColorStop(1, `rgba(${rgb},0)`)
      g.fillStyle = gr
      for (const dx of [-s, 0, s]) { g.fillRect(x + dx - w / 2, y + dy, w, L); g.fillRect(x + dx - w / 4, y + dy, w / 2, L * 1.1) }
    }
  }
}
function cracks(g, s, n, col, w = 1) {
  g.strokeStyle = col; g.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    let x = R() * s, y = R() * s, a = R() * TAU
    g.lineWidth = rr(0.5, 1.4) * w * s / 512; g.globalAlpha = rr(0.3, 0.7); g.beginPath(); g.moveTo(x, y)
    for (let j = 0, m = 4 + ((R() * 8) | 0); j < m; j++) { a += rr(-0.9, 0.9); x += Math.cos(a) * rr(4, 16) * s / 512; y += Math.sin(a) * rr(4, 16) * s / 512; g.lineTo(x, y) }
    g.stroke()
  }
  g.globalAlpha = 1
}
const fill = (g, s, c) => { g.globalAlpha = 1; g.fillStyle = c; g.fillRect(0, 0, s, s) }
// Кладка рядами со сдвигом: cb(x, y, w, h) на каждый блок (с переносом через край).
function courses(s, rows, cols, shift, cb) {
  const h = s / rows, w = s / cols
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) cb(c * w + (r % 2) * w * shift, r * h, w, h, r, c)
}

// ---------- поверхности: albedo(g, s, k), height(g, s, k), rough(g, s, k) ----------
// Шероховатость: светлее = шершавее. По умолчанию мокрая (TX.rWet) со своей основой.
const wet = (base, puddles = 1) => (g, s, k) => {
  fill(g, s, `rgb(${base},${base},${base})`); mottle(g, s, 50, 0.1)
  stains(g, s, Math.round(14 * puddles), 'rgba(36,36,36,.7)', 0.05, 0.17); stains(g, s, Math.round(22 * puddles), 'rgba(36,36,36,.5)', 0.015, 0.05)
  stains(g, s, 18, 'rgba(255,255,255,.28)', 0.03, 0.1); speck(g, s, 9000 * k, ['#fff', '#666'], 0.22, 0.004)
}

const SURF = [
  // 0 краска: ровная крашеная поверхность (всё без метки), едва заметная неровность.
  { albedo(g, s, k) { fill(g, s, '#c0c0bc'); mottle(g, s, 60, 0.05); speck(g, s, 12000 * k, ['#fff', '#8a8a86', '#a6a6a0'], 0.16, 0.004); stains(g, s, 8, 'rgba(34,32,30,.16)', 0.04, 0.14); scratches(g, s, 40, '#f2f2ee') },
    height(g, s, k) { fill(g, s, '#808080'); mottle(g, s, 40, 0.08); speck(g, s, 9000 * k, ['#8c8c8c', '#747474'], 0.4, 0.004) }, hStr: 1.2, rough: wet(190, 0.4) },
  // 1 бетон: поры, разводы, подтёки воды, швы опалубки и отверстия стяжек.
  { albedo(g, s, k) {
    fill(g, s, '#bdbab2'); mottle(g, s, 90, 0.09); speck(g, s, 26000 * k, ['#fff', '#7c7a74', '#9a978e', '#5e5c58'], 0.25, 0.004)
    streaks(g, s, 34, '40,38,34'); streaks(g, s, 10, '255,255,250', 0.03, 0.08); stains(g, s, 10, 'rgba(60,64,52,.22)', 0.05, 0.16); cracks(g, s, 10, '#3a3834')
    g.fillStyle = 'rgba(40,38,34,.45)'; g.fillRect(0, s / 2 - k, s, 2 * k); g.fillRect(0, 0, s, 2 * k); g.fillRect(0, 0, 2 * k, s)
    for (const y of [s / 4, s * 3 / 4]) for (const x of [s / 4, s * 3 / 4]) { g.fillStyle = 'rgba(30,28,26,.7)'; g.beginPath(); g.arc(x, y, 3.5 * k, 0, TAU); g.fill() }
  },
  height(g, s, k) {
    fill(g, s, '#909090'); mottle(g, s, 40, 0.1); speck(g, s, 20000 * k, ['#5a5a5a', '#b0b0b0'], 0.5, 0.004)
    g.fillStyle = '#404040'; g.fillRect(0, s / 2 - k, s, 2 * k); g.fillRect(0, 0, s, 2 * k); g.fillRect(0, 0, 2 * k, s)
    for (const y of [s / 4, s * 3 / 4]) for (const x of [s / 4, s * 3 / 4]) { g.fillStyle = '#303030'; g.beginPath(); g.arc(x, y, 3.5 * k, 0, TAU); g.fill() }
    cracks(g, s, 14, '#404040')
  }, hStr: 2.2, rough: wet(215, 0.6) },
  // 2 доски: волокна (TX.wood), стыки и гвозди.
  { albedo(g, s, k) {
    fill(g, s, '#b08a62')
    for (let i = 0; i < 90 * k; i++) { g.strokeStyle = `rgba(${40 + R() * 40 | 0},${20 + R() * 20 | 0},8,${rr(0.06, 0.2)})`; g.lineWidth = rr(1, 3) * k; g.beginPath(); const y = R() * s; g.moveTo(0, y); g.bezierCurveTo(s / 3, y + rr(-6, 6) * k, s * 2 / 3, y + rr(-6, 6) * k, s, y + rr(-4, 4) * k); g.stroke() }
    const n = 4, h = s / n
    for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 230},0,${rr(0.04, 0.12)})`; g.fillRect(0, i * h, s, h); g.fillStyle = 'rgba(20,12,6,.75)'; g.fillRect(0, i * h, s, 2 * k); const x = R() * s; g.fillRect(x, i * h, 2 * k, h) }
    for (let i = 0; i < n; i++) for (const x of [s * 0.1, s * 0.6]) { g.fillStyle = 'rgba(30,28,26,.8)'; g.beginPath(); g.arc(x, i * h + h * 0.3, 1.6 * k, 0, TAU); g.arc(x, i * h + h * 0.7, 1.6 * k, 0, TAU); g.fill() }
    speck(g, s, 3000 * k, ['#000', '#c08050'], 0.2); stains(g, s, 8, 'rgba(20,14,8,.3)', 0.04, 0.12)
  },
  height(g, s, k) {
    fill(g, s, '#909090')
    for (let i = 0; i < 100 * k; i++) { g.strokeStyle = `rgba(${R() < 0.5 ? 60 : 180},${R() < 0.5 ? 60 : 180},${R() < 0.5 ? 60 : 180},.35)`; g.lineWidth = rr(1, 2.5) * k; g.beginPath(); const y = R() * s; g.moveTo(0, y); g.bezierCurveTo(s / 3, y + rr(-6, 6) * k, s * 2 / 3, y + rr(-6, 6) * k, s, y); g.stroke() }
    const n = 4, h = s / n
    for (let i = 0; i < n; i++) { g.fillStyle = '#202020'; g.fillRect(0, i * h, s, 3 * k) }
  }, hStr: 2.5, rough: wet(200, 0.3) },
  // 3 кровля: черепица рядами.
  { albedo(g, s, k) {
    fill(g, s, '#b4aaa0'); courses(s, 8, 6, 0.5, (x, y, w, h) => { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},${rr(0.03, 0.12)})`; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(20,18,16,.55)'; g.fillRect(x, y + h - 2 * k, w, 2 * k); g.fillRect(x, y, 1.5 * k, h) })
    mottle(g, s, 40, 0.07); speck(g, s, 12000 * k, ['#fff', '#6a6a66'], 0.2, 0.004); stains(g, s, 10, 'rgba(50,60,40,.25)', 0.03, 0.1)
  },
  height(g, s, k) { fill(g, s, '#808080'); courses(s, 8, 6, 0.5, (x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(1, '#d0d0d0'); g.fillStyle = gr; g.fillRect(x + k, y, w - 2 * k, h - 2 * k) }) }, hStr: 2.6, rough: wet(205, 0.5) },
  // 4 металл с панелями (TX.metal, TX.nPanel).
  { albedo(g, s, k) {
    fill(g, s, '#c2c2be'); mottle(g, s, 70, 0.06); speck(g, s, 22000 * k, ['#fff', '#8a8a86', '#a6a6a0', '#d8d8d2'], 0.22, 0.004)
    for (let i = 0; i < 160 * k; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 255 : 30},${R() < 0.5 ? 255 : 30},${R() < 0.5 ? 255 : 30},.035)`; g.fillRect(0, R() * s, s, rr(0.6, 2.2)) }
    stains(g, s, 26, 'rgba(118,60,24,.4)', 0.012, 0.05); stains(g, s, 5, 'rgba(104,54,22,.22)', 0.05, 0.12); stains(g, s, 8, 'rgba(34,32,30,.2)', 0.04, 0.14)
    runs(g, s, 26, 'rgba(104,56,24,A)', 0.08, 0.42, 0.8, 3); runs(g, s, 14, 'rgba(26,24,22,A)', 0.1, 0.5, 1, 3.5)
    chips(g, s, 30, ['#5a3a22', '#6e4426', '#8c8c88', '#4a3020'], '#2a2420'); scratches(g, s, 120, '#f2f2ee'); scratches(g, s, 60, '#2c2a28', 4, 26)
    g.strokeStyle = 'rgba(26,26,26,.6)'; g.lineWidth = 2 * k; g.strokeRect(k, k, s - 2 * k, s - 2 * k); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = k; g.strokeRect(3 * k, 3 * k, s - 6 * k, s - 6 * k)
    g.fillStyle = 'rgba(26,26,26,.5)'; g.fillRect(0, s / 2 - 2 * k, s, 3 * k)
    for (const p of [[10, 10], [s / k - 10, 10], [10, s / k - 10], [s / k - 10, s / k - 10]]) {
      const x = p[0] * k, y = p[1] * k, gr = g.createRadialGradient(x, y, 0, x, y, 9 * k)
      gr.addColorStop(0, 'rgba(96,50,22,.6)'); gr.addColorStop(1, 'rgba(96,50,22,0)'); g.fillStyle = gr; g.fillRect(x - 9 * k, y - 9 * k, 18 * k, 18 * k)
      g.fillStyle = 'rgba(38,38,38,.8)'; g.beginPath(); g.arc(x, y, 3 * k, 0, TAU); g.fill(); g.fillStyle = 'rgba(235,235,230,.45)'; g.beginPath(); g.arc(x - 0.7 * k, y - 0.7 * k, 1.5 * k, 0, TAU); g.fill()
    }
  },
  height(g, s, k) {
    fill(g, s, '#808080'); g.fillStyle = '#2c2c2c'; g.fillRect(0, 0, s, 4 * k); g.fillRect(0, 0, 4 * k, s); g.fillRect(0, s / 2 - 2 * k, s, 3 * k)
    for (const y of [10 * k, s / 2 - 10 * k, s / 2 + 12 * k, s - 10 * k]) for (let x = 12 * k; x < s; x += 28 * k) { const gr = g.createRadialGradient(x, y, 0, x, y, 4 * k); gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, '#c8c8c8'); gr.addColorStop(1, '#808080'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 4 * k, 0, TAU); g.fill() }
    for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 40 : 200},${R() < 0.5 ? 40 : 200},${R() < 0.5 ? 40 : 200},.13)`; g.beginPath(); g.ellipse(R() * s, R() * s, rr(4, 22) * k, rr(4, 22) * k, R(), 0, TAU); g.fill() }
    speck(g, s, 10000 * k, ['#8c8c8c', '#747474'], 0.35, 0.004)
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(50,50,50,.35)'; g.lineWidth = rr(0.5, 1.1) * k; g.beginPath(); const x = R() * s, y = R() * s, a = R() * Math.PI, l = rr(6, 30) * k; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
  }, hStr: 2.2, rough: wet(196) },
  // 5 кирпич: кладка со сдвигом, кирпичи разного тона, раствор.
  { albedo(g, s, k) {
    fill(g, s, '#9c948a')
    courses(s, 16, 4, 0.5, (x, y, w, h) => { const t = rr(0.82, 1.12); g.fillStyle = `rgb(${200 * t | 0},${150 * t | 0},${128 * t | 0})`; g.fillRect(x + 1.5 * k, y + 1.5 * k, w - 3 * k, h - 3 * k); g.fillStyle = `rgba(0,0,0,${rr(0, 0.12)})`; g.fillRect(x + 1.5 * k, y + h * 0.6, w - 3 * k, h * 0.4 - 1.5 * k) })
    mottle(g, s, 60, 0.07); speck(g, s, 20000 * k, ['#fff', '#5a4a40', '#3a2e28'], 0.2, 0.004); streaks(g, s, 18, '30,26,22'); stains(g, s, 8, 'rgba(255,255,255,.12)', 0.05, 0.14)
  },
  height(g, s, k) { fill(g, s, '#3a3a3a'); courses(s, 16, 4, 0.5, (x, y, w, h) => { g.fillStyle = `rgb(${rr(150, 190) | 0},${rr(150, 190) | 0},${rr(150, 190) | 0})`; g.fillRect(x + 1.5 * k, y + 1.5 * k, w - 3 * k, h - 3 * k) }); speck(g, s, 16000 * k, ['#606060', '#d0d0d0'], 0.4, 0.004) }, hStr: 2.6, rough: wet(220, 0.4) },
  // 6 асфальт: щебень в битуме, трещины, заплаты, лужи (шероховатость низкая в лужах).
  { albedo(g, s, k) {
    fill(g, s, '#6a6a68'); mottle(g, s, 80, 0.1); speck(g, s, 40000 * k, ['#d8d8d4', '#2a2a28', '#8c8a86', '#1a1a1a'], 0.45, 0.006)
    cracks(g, s, 26, '#1a1a1a', 1.4); stains(g, s, 6, 'rgba(20,20,20,.35)', 0.08, 0.2); stains(g, s, 10, 'rgba(255,255,255,.08)', 0.05, 0.15)
    g.fillStyle = 'rgba(30,30,30,.35)'; for (let i = 0; i < 3; i++) g.fillRect(R() * s, R() * s, rr(30, 90) * k, rr(20, 60) * k)
  },
  height(g, s, k) { fill(g, s, '#808080'); speck(g, s, 40000 * k, ['#c8c8c8', '#404040'], 0.6, 0.006); cracks(g, s, 26, '#202020', 1.6) }, hStr: 2.4,
  rough(g, s, k) { fill(g, s, '#d8d8d8'); mottle(g, s, 40, 0.1); stains(g, s, 4, 'rgba(60,60,60,.85)', 0.05, 0.14); stains(g, s, 16, 'rgba(70,70,70,.6)', 0.015, 0.05); speck(g, s, 14000 * k, ['#fff', '#888'], 0.25, 0.004) } },
  // 7 плитка пола: квадраты с затиркой, сколы, грязь в швах.
  { albedo(g, s, k) {
    fill(g, s, '#7c7a74'); const n = 4, c = s / n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const t = rr(0.9, 1.06); g.fillStyle = `rgb(${210 * t | 0},${206 * t | 0},${196 * t | 0})`; g.fillRect(x * c + 2 * k, y * c + 2 * k, c - 4 * k, c - 4 * k) }
    mottle(g, s, 50, 0.06); speck(g, s, 14000 * k, ['#fff', '#7a7a74'], 0.18, 0.004); stains(g, s, 14, 'rgba(40,36,30,.3)', 0.03, 0.12); chips(g, s, 12, ['#8a8478'], '#4a463e', 2, 5); scratches(g, s, 80, '#2a2826', 4, 30)
  },
  height(g, s, k) { fill(g, s, '#404040'); const n = 4, c = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = '#c0c0c0'; g.fillRect(x * c + 2 * k, y * c + 2 * k, c - 4 * k, c - 4 * k) } speck(g, s, 6000 * k, ['#b8b8b8', '#c8c8c8'], 0.4, 0.004) }, hStr: 2.4, rough: wet(150, 0.7) },
  // 8 рифлёная палуба (TX.deck, TX.nDeck).
  { albedo(g, s, k) {
    fill(g, s, '#787a7d'); mottle(g, s, 60, 0.07); speck(g, s, 18000 * k, ['#fff', '#48484a', '#9a9a9c'], 0.22, 0.004)
    const n = 16, c = s / n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = (y % 2) * c / 2; g.save(); g.translate(x * c + o + c / 2, y * c + c / 2); g.rotate((x + y) % 2 ? 0.7 : -0.7)
      g.fillStyle = 'rgba(18,16,14,.3)'; g.beginPath(); g.ellipse(0, 1.4 * k, c * 0.39, 3.6 * k, 0, 0, TAU); g.fill()
      const gr = g.createLinearGradient(0, -2.2 * k, 0, 2.4 * k); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(0.45, 'rgba(205,208,212,.34)'); gr.addColorStop(1, 'rgba(20,20,22,.45)')
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, c * 0.33, 2.3 * k, 0, 0, TAU); g.fill(); g.restore()
    }
    scratches(g, s, 220, '#e8eaec', 8, 60); scratches(g, s, 80, '#1e1e20', 5, 30)
    stains(g, s, 7, 'rgba(22,20,18,.34)', 0.04, 0.11); stains(g, s, 16, 'rgba(22,20,18,.2)', 0.015, 0.05); stains(g, s, 10, 'rgba(112,60,24,.3)', 0.012, 0.05); stains(g, s, 3, 'rgba(102,56,24,.2)', 0.05, 0.1)
    chips(g, s, 16, ['#5c3c24', '#3a2a1e'], '#1c1a18', 2, 6)
    g.strokeStyle = 'rgba(18,18,18,.7)'; g.lineWidth = 3 * k; g.strokeRect(0, 0, s, s); g.strokeStyle = 'rgba(96,52,24,.3)'; g.lineWidth = 5 * k; g.strokeRect(3 * k, 3 * k, s - 6 * k, s - 6 * k)
  },
  height(g, s, k) {
    fill(g, s, '#606060'); const n = 16, c = s / n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = (y % 2) * c / 2; g.save(); g.translate(x * c + o + c / 2, y * c + c / 2); g.rotate((x + y) % 2 ? 0.7 : -0.7)
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, c * 0.34); gr.addColorStop(0, '#e4e4e4'); gr.addColorStop(0.7, '#c0c0c0'); gr.addColorStop(1, '#707070')
      g.fillStyle = gr; g.save(); g.scale(1, 2.7 * k / (c * 0.34)); g.beginPath(); g.arc(0, 0, c * 0.34, 0, TAU); g.fill(); g.restore(); g.restore()
    }
    g.fillStyle = '#2c2c2c'; g.fillRect(0, 0, s, 3 * k); g.fillRect(0, 0, 3 * k, s); speck(g, s, 9000 * k, ['#6c6c6c', '#545454'], 0.5, 0.004)
  }, hStr: 3, rough: wet(190) },
  // 9 профнастил (TX.rib, TX.nRib): ребра, ржавчина стекает по желобам.
  { albedo(g, s, k) {
    const n = 12, w = s / n
    for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(i * w, 0, i * w + w, 0); gr.addColorStop(0, '#7c7c7c'); gr.addColorStop(0.12, '#b4b4b4'); gr.addColorStop(0.3, '#eaeaea'); gr.addColorStop(0.6, '#cacaca'); gr.addColorStop(0.88, '#8e8e8e'); gr.addColorStop(1, '#666'); g.fillStyle = gr; g.fillRect(i * w, 0, w, s) }
    mottle(g, s, 50, 0.06); speck(g, s, 16000 * k, ['#fff', '#585858', '#9c9c9c'], 0.2, 0.004)
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const x = i * w, y = R() * s, L = rr(s * 0.15, s * 0.6), a = rr(0.12, 0.4), gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, `rgba(100,54,24,${a})`); gr.addColorStop(1, 'rgba(100,54,24,0)'); g.fillStyle = gr; g.fillRect(x - 1.6 * k, y, 3.2 * k, L); g.fillRect(x - 1.6 * k, y - s, 3.2 * k, L) }
    runs(g, s, 22, 'rgba(108,58,24,A)', 0.1, 0.5, 0.8, 2.6); runs(g, s, 12, 'rgba(24,22,20,A)', 0.1, 0.45, 1, 3); stains(g, s, 18, 'rgba(112,58,22,.38)', 0.01, 0.04); stains(g, s, 4, 'rgba(22,22,22,.2)', 0.05, 0.12)
    chips(g, s, 22, ['#5a3a22', '#70462a', '#3e2c20'], '#241e1a', 2, 7); scratches(g, s, 70, '#f0f0f0', 6, 34)
  },
  height(g, s, k) {
    const n = 12, w = s / n
    for (let i = 0; i < n; i++) { const gr = g.createLinearGradient(i * w, 0, i * w + w, 0); gr.addColorStop(0, '#1c1c1c'); gr.addColorStop(0.16, '#6a6a6a'); gr.addColorStop(0.34, '#e2e2e2'); gr.addColorStop(0.62, '#e2e2e2'); gr.addColorStop(0.84, '#6a6a6a'); gr.addColorStop(1, '#1c1c1c'); g.fillStyle = gr; g.fillRect(i * w, 0, w, s) }
    speck(g, s, 7000 * k, ['#686868', '#a8a8a8'], 0.4, 0.004)
  }, hStr: 2.5, rough: wet(200) },
  // 10 камень: тёсаные блоки старой кладки, мох и подтёки.
  { albedo(g, s, k) {
    fill(g, s, '#6e6a62')
    courses(s, 6, 3, 0.37, (x, y, w, h) => { const t = rr(0.85, 1.1); g.fillStyle = `rgb(${190 * t | 0},${184 * t | 0},${170 * t | 0})`; g.beginPath(); g.roundRect ? g.roundRect(x + 3 * k, y + 3 * k, w - 6 * k, h - 6 * k, 5 * k) : g.rect(x + 3 * k, y + 3 * k, w - 6 * k, h - 6 * k); g.fill() })
    mottle(g, s, 70, 0.09); speck(g, s, 24000 * k, ['#fff', '#4a4640', '#8a867c'], 0.25, 0.005); stains(g, s, 14, 'rgba(60,72,40,.3)', 0.03, 0.12); streaks(g, s, 16, '30,28,24'); cracks(g, s, 10, '#2e2c28')
  },
  height(g, s, k) {
    fill(g, s, '#303030')
    courses(s, 6, 3, 0.37, (x, y, w, h) => { const gr = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.6); gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(1, '#909090'); g.fillStyle = gr; g.beginPath(); g.roundRect ? g.roundRect(x + 3 * k, y + 3 * k, w - 6 * k, h - 6 * k, 5 * k) : g.rect(x + 3 * k, y + 3 * k, w - 6 * k, h - 6 * k); g.fill() })
    speck(g, s, 20000 * k, ['#606060', '#e0e0e0'], 0.4, 0.005)
  }, hStr: 3, rough: wet(225, 0.5) },
  // 11 земля: грунт с камешками и следами.
  { albedo(g, s, k) {
    fill(g, s, '#8a7a66'); mottle(g, s, 100, 0.12); speck(g, s, 30000 * k, ['#c8b8a0', '#3a3028', '#5a4c3e', '#a89880'], 0.4, 0.008)
    for (let i = 0; i < 90 * k; i++) { const x = R() * s, y = R() * s, r = rr(1.5, 5) * k; g.fillStyle = `rgba(${150 + R() * 60 | 0},${145 + R() * 55 | 0},${135 + R() * 50 | 0},.85)`; g.beginPath(); g.ellipse(x, y, r, r * rr(0.6, 1), R() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + r * 0.3, y + r * 0.4, r, r * 0.5, 0, 0, TAU); g.fill() }
    stains(g, s, 12, 'rgba(30,24,18,.35)', 0.05, 0.16)
  },
  height(g, s, k) { fill(g, s, '#808080'); mottle(g, s, 60, 0.15); speck(g, s, 30000 * k, ['#c0c0c0', '#404040'], 0.5, 0.008) }, hStr: 2.2, rough: wet(230, 0.8) },
]

function canvas(s) {
  if (typeof document === 'undefined' || !document.createElement) return null
  const c = document.createElement('canvas'); c.width = c.height = s
  const g = c.getContext('2d', { willReadFrequently: true })
  return g ? { c, g } : null
}
// Карта нормалей из карты высот (nrmTex из Lumina Zombies): разность соседей с переносом через край.
function normalsOf(d, s, str, out, off) {
  const H = (x, y) => d[((((y + s) % s) * s) + ((x + s) % s)) * 4] / 255
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * str, dy = (H(x, y - 1) - H(x, y + 1)) * str, l = Math.sqrt(dx * dx + dy * dy + 1), k = off + (y * s + x) * 4
    out[k] = (dx / l * 0.5 + 0.5) * 255; out[k + 1] = (dy / l * 0.5 + 0.5) * 255; out[k + 2] = (1 / l * 0.5 + 0.5) * 255; out[k + 3] = 255
  }
}

const cache = new Map()
// realTextures(size): два массива текстур, слой на поверхность. Без DOM (тесты под node) null.
export function realTextures(size = 512) {
  if (cache.has(size)) return cache.get(size)
  const cv = canvas(size)
  if (!cv) return null
  const { g } = cv, s = size, k = s / 256, n = SURF.length, A = new Uint8Array(s * s * 4 * n), N = new Uint8Array(s * s * 4 * n)
  SURF.forEach((f, i) => {
    R = rng(101 + i * 977)
    g.save(); f.albedo(g, s, k); g.restore()
    const off = i * s * s * 4
    A.set(g.getImageData(0, 0, s, s).data, off)
    g.save(); (f.rough || wet(200))(g, s, k); g.restore()
    const r = g.getImageData(0, 0, s, s).data
    for (let p = 0; p < s * s; p++) A[off + p * 4 + 3] = r[p * 4]
    g.save(); if (f.height) f.height(g, s, k); else f.albedo(g, s, k); g.restore()
    normalsOf(g.getImageData(0, 0, s, s).data, s, (f.hStr || 2) * k, N, off)
  })
  const arr = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, s, s, n)
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true; t.anisotropy = 4
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  // Средняя яркость слоя (зелёный канал): крупные пятна в шейдере идут вокруг неё, тёмный асфальт не темнеет вдвое.
  const mean = []
  for (let i = 0; i < n; i++) { let t = 0; const off = i * s * s * 4; for (let p = 0; p < s * s; p += 7) t += A[off + p * 4 + 1]; mean.push(Math.max(0.05, t / Math.ceil(s * s / 7) / 255)) }
  // Альбедо в sRGB, но альфа (шероховатость) линейная: three переводит только rgb.
  const out = { albedo: arr(A, true), normal: arr(N, false), size: s, layers: n, mean }
  cache.set(size, out)
  return out
}

// Кровь (TX.blood) и след пули (BH из Lumina Zombies): canvas-текстуры декалей.
export function decalTextures() {
  if (cache.has('decal')) return cache.get('decal')
  const a = canvas(128), b = canvas(64)
  if (!a || !b) return null
  R = rng(7)
  let g = a.g, s = 128
  g.clearRect(0, 0, s, s); g.fillStyle = 'rgba(70,4,2,1)'
  for (let i = 0; i < 22; i++) { const r = i < 4 ? rr(18, 30) : rr(2, 9), an = R() * TAU, d = i < 4 ? rr(0, 10) : rr(20, 58); g.globalAlpha = i < 4 ? 0.9 : rr(0.5, 0.9); g.beginPath(); g.ellipse(s / 2 + Math.cos(an) * d, s / 2 + Math.sin(an) * d, r, r * rr(0.6, 1), an, 0, TAU); g.fill() }
  g.globalAlpha = 1
  g = b.g; s = 64
  g.clearRect(0, 0, s, s)
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  gr.addColorStop(0, 'rgba(8,6,5,1)'); gr.addColorStop(0.22, 'rgba(15,12,10,.95)'); gr.addColorStop(0.32, 'rgba(40,34,30,.55)'); gr.addColorStop(0.6, 'rgba(30,26,22,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr; g.fillRect(0, 0, s, s)
  g.strokeStyle = 'rgba(10,8,6,.5)'
  for (let i = 0; i < 7; i++) { const an = R() * TAU, l = rr(s * 0.18, s * 0.42); g.lineWidth = rr(0.6, 1.4); g.beginPath(); g.moveTo(s / 2 + Math.cos(an) * s * 0.1, s / 2 + Math.sin(an) * s * 0.1); g.lineTo(s / 2 + Math.cos(an) * l, s / 2 + Math.sin(an) * l); g.stroke() }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
  // Ореол лампы и луны (TX.glow): горячая середина, мягкий спад, слабые лучи.
  const c = canvas(64), h = 32
  if (c) {
    const im = c.g.createImageData(64, 64)
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = (x + 0.5 - h) / h, dy = (y + 0.5 - h) / h, r = Math.hypot(dx, dy)
      const al = Math.max(0, Math.exp(-r * r * 28) + Math.exp(-r * 4.2) * 0.42 + (Math.exp(-Math.abs(dy) * 60) + Math.exp(-Math.abs(dx) * 60)) * Math.max(0, 1 - r) * 0.18) * Math.max(0, 1 - r * r)
      const q = (y * 64 + x) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = 255; im.data[q + 3] = Math.min(255, al * 255)
    }
    c.g.putImageData(im, 0, 0)
  }
  const out = { blood: tex(a.c, true), hole: tex(b.c, true), glow: c ? tex(c.c, false) : null }
  cache.set('decal', out)
  return out
}
