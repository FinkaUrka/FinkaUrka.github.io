/*
 * genre-match3-art.js: картинки движка genre-match3.js в стиле и сеттинге темы. Фишки gem heart star coin monster
 * рисует look2d (L.tex), остальные рисунки фишек, предметы, особые фишки, лёд, цепи, ящики, желе и клетки рисуются
 * здесь на холсте по правилам стиля: toon толстая обводка и блик, anime тонкая линия и тень полумесяцем, minimal
 * ровная пастель с мягкой тенью, neon тёмное тело и светящийся контур; pixel и ретро (8, 16, 32 бита) тот же рисунок
 * через Golem.look2d.pixelize (сетка и палитра сеттинга), у ретро ещё цвета спрайта L.retro.limit (look-retro.js).
 *
 *   const A = makeArt(scene, L, T, size)   // size: сторона клетки в точках игры
 *   A.tile(k) A.special(s) A.item() A.ice(n) A.chain() A.crate(n) A.jelly(n) A.cell(dark) A.hero(h)
 *   heroCanvas(T, look, px) портрет героя для экрана (без Phaser), tileCanvas(T, k, px) значок цели
 */
const G = () => globalThis.Golem
const L2D = { gem: 'gem', heart: 'heart', star: 'star', coin: 'coin', monster: 'enemy' }
const PIX = (st) => st === 'pixel' || st === 'voxel' || st === '8bit' || st === '16bit' || st === '32bit'
const styleOf = (T) => (T.style === 'lowpoly' ? 'toon' : PIX(T.style) ? 'pixel' : T.style)

// Холст сразу с willReadFrequently: ретро-правила (look-retro.js) читают его пиксели не раз.
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); c.getContext('2d', { willReadFrequently: true }); return c }
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)

// Кисть стиля: тело фигуры (заливка, свет, обводка), деталь без обводки, блик.
function brush(x, s, st, ink) {
  const lw = st === 'toon' || st === 'pixel' ? Math.max(1.5, s * 0.065) : st === 'anime' ? Math.max(1, s * 0.035) : st === 'neon' ? Math.max(1.2, s * 0.05) : 0
  return {
    body(path, col) {
      x.save()
      path(x)
      if (st === 'neon') {
        x.fillStyle = mix(col, '#05030f', 0.72); x.fill()
        x.shadowColor = col; x.shadowBlur = s * 0.22; x.lineWidth = lw; x.strokeStyle = col; x.stroke()
        x.shadowBlur = 0; x.lineWidth = lw * 0.4; x.strokeStyle = mix(col, '#ffffff', 0.6); x.stroke()
        x.restore(); return
      }
      if (st === 'minimal') {
        x.shadowColor = 'rgba(20,20,40,.22)'; x.shadowBlur = s * 0.06; x.shadowOffsetY = s * 0.035
        x.fillStyle = mix(col, '#ffffff', 0.18); x.fill(); x.restore(); return
      }
      const g = x.createLinearGradient(0, s * 0.1, 0, s * 0.95)
      g.addColorStop(0, mix(col, '#ffffff', 0.35)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.28))
      x.fillStyle = g; x.fill()
      if (st === 'anime') { x.clip(); x.fillStyle = shade(col, -0.22); x.beginPath(); x.ellipse(s * 0.66, s * 0.72, s * 0.42, s * 0.3, -0.5, 0, 7); x.fill() }
      x.restore()
      if (lw) { x.save(); path(x); x.lineJoin = 'round'; x.lineWidth = lw; x.strokeStyle = ink; x.stroke(); x.restore() }
    },
    detail(path, col, alpha) { x.save(); x.globalAlpha = alpha == null ? 1 : alpha; path(x); x.fillStyle = st === 'neon' ? mix(col, '#ffffff', 0.3) : col; if (st === 'neon') { x.shadowColor = col; x.shadowBlur = s * 0.12 } x.fill(); x.restore() },
    line(path, col, w) { x.save(); path(x); x.lineCap = x.lineJoin = 'round'; x.lineWidth = w; x.strokeStyle = col; if (st === 'neon') { x.shadowColor = col; x.shadowBlur = s * 0.12 } x.stroke(); x.restore() },
    shine(cx, cy, rx, ry) { if (st === 'minimal' || st === 'neon') return; x.save(); x.fillStyle = 'rgba(255,255,255,.62)'; x.beginPath(); x.ellipse(cx, cy, rx, ry, -0.5, 0, 7); x.fill(); x.restore() },
    lw, ink,
  }
}

// Пути фигур в квадрате s.
const P = {
  circle: (cx, cy, r) => (x) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2) },
  ell: (cx, cy, rx, ry, a) => (x) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, a || 0, 0, Math.PI * 2) },
  poly: (pts) => (x) => { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath() },
  rrect: (X, Y, w, h, r) => (x) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() },
  ngon: (cx, cy, r, n, a0) => { const pts = []; for (let i = 0; i < n; i++) { const a = (a0 || -Math.PI / 2) + (i * Math.PI * 2) / n; pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r) } return P.poly(pts) },
}

// Рисунки фишек и предметов: (кисть, s, цвет, палитра).
const SHAPES = {
  candy(b, s, c) {
    b.body(P.poly([s * 0.08, s * 0.28, s * 0.3, s * 0.5, s * 0.08, s * 0.72]), shade(c, -0.05)); b.body(P.poly([s * 0.92, s * 0.28, s * 0.7, s * 0.5, s * 0.92, s * 0.72]), shade(c, -0.05))
    b.body(P.ell(s * 0.5, s * 0.5, s * 0.27, s * 0.24), c)
    b.line((x) => { x.beginPath(); x.moveTo(s * 0.38, s * 0.3); x.quadraticCurveTo(s * 0.5, s * 0.5, s * 0.42, s * 0.72); x.moveTo(s * 0.56, s * 0.28); x.quadraticCurveTo(s * 0.68, s * 0.5, s * 0.6, s * 0.72) }, 'rgba(255,255,255,.75)', s * 0.05)
    b.shine(s * 0.42, s * 0.37, s * 0.07, s * 0.04)
  },
  donut(b, s, c, p) {
    b.body((x) => { x.beginPath(); x.arc(s / 2, s * 0.52, s * 0.4, 0, 7); x.arc(s / 2, s * 0.52, s * 0.13, 0, 7, true) }, mix(p.wood, '#f0c080', 0.5))
    b.detail((x) => { x.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, r = s * (0.34 + (i % 2) * 0.03); x.lineTo(s / 2 + Math.cos(a) * r, s * 0.5 + Math.sin(a) * r) } x.arc(s / 2, s * 0.5, s * 0.15, 0, 7, true) }, c)
    const sp = ['#ffffff', '#ffe45c', '#5ccfff', '#ff7ad9']
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = s * (0.22 + (i % 3) * 0.05); b.detail(P.ell(s / 2 + Math.cos(a) * r, s * 0.5 + Math.sin(a) * r, s * 0.03, s * 0.012, a), sp[i % 4]) }
  },
  drop(b, s, c) { b.body((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.06); x.bezierCurveTo(s * 0.72, s * 0.36, s * 0.86, s * 0.5, s * 0.86, s * 0.64); x.arc(s * 0.5, s * 0.64, s * 0.36, 0, Math.PI); x.bezierCurveTo(s * 0.14, s * 0.5, s * 0.28, s * 0.36, s * 0.5, s * 0.06); x.closePath() }, c); b.shine(s * 0.36, s * 0.6, s * 0.06, s * 0.11) },
  leaf(b, s, c) {
    b.body((x) => { x.beginPath(); x.moveTo(s * 0.14, s * 0.86); x.quadraticCurveTo(s * 0.06, s * 0.14, s * 0.86, s * 0.12); x.quadraticCurveTo(s * 0.86, s * 0.86, s * 0.14, s * 0.86); x.closePath() }, c)
    b.line((x) => { x.beginPath(); x.moveTo(s * 0.18, s * 0.82); x.quadraticCurveTo(s * 0.45, s * 0.5, s * 0.78, s * 0.2) }, shade(c, -0.35), s * 0.04)
  },
  moon(b, s, c) { b.body((x) => { x.beginPath(); x.arc(s * 0.5, s * 0.5, s * 0.4, Math.PI * 0.35, Math.PI * 1.65, false); x.arc(s * 0.68, s * 0.42, s * 0.3, Math.PI * 1.35, Math.PI * 0.6, true); x.closePath() }, c); b.shine(s * 0.28, s * 0.42, s * 0.04, s * 0.09) },
  shell(b, s, c) {
    b.body((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.88); for (let i = 0; i <= 6; i++) { const a = Math.PI * (1.08 + (i / 6) * 0.84); x.quadraticCurveTo(s * 0.5 + Math.cos(a - 0.12) * s * 0.48, s * 0.62 + Math.sin(a - 0.12) * s * 0.5, s * 0.5 + Math.cos(a) * s * 0.42, s * 0.62 + Math.sin(a) * s * 0.46) } x.closePath() }, c)
    b.line((x) => { x.beginPath(); for (let i = 1; i < 6; i++) { const a = Math.PI * (1.08 + (i / 6) * 0.84); x.moveTo(s * 0.5, s * 0.84); x.lineTo(s * 0.5 + Math.cos(a) * s * 0.38, s * 0.62 + Math.sin(a) * s * 0.42) } }, shade(c, -0.3), s * 0.035)
  },
  flower(b, s, c, p) { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; b.body(P.circle(s / 2 + Math.cos(a) * s * 0.24, s / 2 + Math.sin(a) * s * 0.24, s * 0.19), c) } b.body(P.circle(s / 2, s / 2, s * 0.15), p.gold); b.shine(s * 0.45, s * 0.45, s * 0.05, s * 0.03) },
  crystal(b, s, c) { b.body(P.poly([s * 0.5, s * 0.04, s * 0.8, s * 0.3, s * 0.8, s * 0.7, s * 0.5, s * 0.96, s * 0.2, s * 0.7, s * 0.2, s * 0.3]), c); b.detail(P.poly([s * 0.5, s * 0.08, s * 0.5, s * 0.92, s * 0.24, s * 0.68, s * 0.24, s * 0.32]), '#ffffff', 0.28); b.shine(s * 0.36, s * 0.32, s * 0.04, s * 0.1) },
  block(b, s, c) { b.body(P.rrect(s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.16), c); b.detail(P.rrect(s * 0.24, s * 0.24, s * 0.52, s * 0.52, s * 0.1), '#ffffff', 0.25); b.shine(s * 0.32, s * 0.28, s * 0.08, s * 0.04) },
  orb(b, s, c) { b.body(P.circle(s / 2, s / 2, s * 0.38), c); b.detail(P.ell(s / 2, s * 0.62, s * 0.26, s * 0.14), '#ffffff', 0.18); b.shine(s * 0.38, s * 0.34, s * 0.11, s * 0.07) },
  triangle(b, s, c) { b.body((x) => { const r = s * 0.06; x.beginPath(); x.moveTo(s * 0.5, s * 0.1); x.arcTo(s * 0.92, s * 0.86, s * 0.08, s * 0.86, r); x.arcTo(s * 0.08, s * 0.86, s * 0.5, s * 0.1, r); x.arcTo(s * 0.5, s * 0.1, s * 0.92, s * 0.86, r); x.closePath() }, c); b.shine(s * 0.44, s * 0.4, s * 0.05, s * 0.09) },
  hexagon(b, s, c) { b.body(P.ngon(s / 2, s / 2, s * 0.42, 6, 0), c); b.detail(P.ngon(s / 2, s / 2, s * 0.24, 6, 0), '#ffffff', 0.25); b.shine(s * 0.36, s * 0.3, s * 0.07, s * 0.04) },
  apple(b, s, c, p) {
    b.line((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.3); x.quadraticCurveTo(s * 0.52, s * 0.16, s * 0.6, s * 0.08) }, p.wood, s * 0.06)
    b.body((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.3); x.bezierCurveTo(s * 0.75, s * 0.14, s * 0.98, s * 0.42, s * 0.78, s * 0.78); x.bezierCurveTo(s * 0.68, s * 0.96, s * 0.56, s * 0.9, s * 0.5, s * 0.86); x.bezierCurveTo(s * 0.44, s * 0.9, s * 0.32, s * 0.96, s * 0.22, s * 0.78); x.bezierCurveTo(s * 0.02, s * 0.42, s * 0.25, s * 0.14, s * 0.5, s * 0.3); x.closePath() }, c)
    b.body(P.ell(s * 0.66, s * 0.17, s * 0.12, s * 0.06, -0.5), p.leaf || '#5ccf54'); b.shine(s * 0.32, s * 0.44, s * 0.06, s * 0.1)
  },
  fish(b, s, c) { b.body(P.poly([s * 0.68, s * 0.5, s * 0.94, s * 0.26, s * 0.94, s * 0.74]), shade(c, -0.1)); b.body(P.ell(s * 0.44, s * 0.5, s * 0.34, s * 0.25), c); b.detail(P.circle(s * 0.28, s * 0.44, s * 0.06), '#ffffff'); b.detail(P.circle(s * 0.27, s * 0.44, s * 0.03), '#1a1030'); b.line((x) => { x.beginPath(); x.arc(s * 0.5, s * 0.5, s * 0.14, -1, 1) }, shade(c, -0.3), s * 0.035) },
  planet(b, s, c) {
    b.body(P.circle(s / 2, s / 2, s * 0.3), c)
    b.line(P.ell(s / 2, s / 2, s * 0.46, s * 0.12, -0.35), mix(c, '#ffffff', 0.55), s * 0.06)
    b.detail(P.ell(s * 0.42, s * 0.4, s * 0.1, s * 0.05, -0.35), shade(c, -0.25), 0.7); b.shine(s * 0.4, s * 0.34, s * 0.06, s * 0.04)
  },
  bolt(b, s, c) { b.body(P.poly([s * 0.58, s * 0.04, s * 0.18, s * 0.56, s * 0.46, s * 0.56, s * 0.36, s * 0.96, s * 0.82, s * 0.4, s * 0.54, s * 0.4]), c) },
  clover(b, s, c, p) { b.line((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.5); x.quadraticCurveTo(s * 0.56, s * 0.8, s * 0.7, s * 0.94) }, shade(c, -0.3), s * 0.06); for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) b.body(P.circle(s / 2 + dx * s * 0.18, s * 0.46 + dy * s * 0.18, s * 0.17), c); b.shine(s * 0.42, s * 0.24, s * 0.05, s * 0.03) },
  cookie(b, s, c, p) { b.body(P.circle(s / 2, s / 2, s * 0.4), mix(p.wood, '#f0c080', 0.55)); for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4, r = s * (0.12 + (i % 2) * 0.13); b.detail(P.circle(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * 0.055), c) } },
  // Предметы, которые надо спустить вниз.
  chest(b, s, c, p) { b.body(P.rrect(s * 0.12, s * 0.42, s * 0.76, s * 0.44, s * 0.06), p.wood); b.body((x) => { x.beginPath(); x.moveTo(s * 0.12, s * 0.46); x.quadraticCurveTo(s * 0.12, s * 0.16, s * 0.5, s * 0.16); x.quadraticCurveTo(s * 0.88, s * 0.16, s * 0.88, s * 0.46); x.closePath() }, shade(p.wood, 0.12)); b.body(P.rrect(s * 0.42, s * 0.4, s * 0.16, s * 0.2, s * 0.03), p.gold) },
  key(b, s, c, p) { b.body((x) => { x.beginPath(); x.arc(s * 0.32, s * 0.36, s * 0.2, 0, 7); x.arc(s * 0.32, s * 0.36, s * 0.08, 0, 7, true) }, p.gold); b.body(P.poly([s * 0.44, s * 0.46, s * 0.88, s * 0.86, s * 0.8, s * 0.94, s * 0.36, s * 0.54]), p.gold); b.body(P.poly([s * 0.66, s * 0.7, s * 0.6, s * 0.78, s * 0.68, s * 0.86, s * 0.74, s * 0.78]), shade(p.gold, -0.1)) },
  acorn(b, s, c, p) { b.body(P.ell(s * 0.5, s * 0.6, s * 0.26, s * 0.3), mix(p.wood, '#e0a060', 0.4)); b.body((x) => { x.beginPath(); x.ellipse(s * 0.5, s * 0.38, s * 0.32, s * 0.16, 0, Math.PI, 0); x.lineTo(s * 0.82, s * 0.42); x.lineTo(s * 0.18, s * 0.42); x.closePath() }, shade(p.wood, -0.15)); b.line((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.22); x.lineTo(s * 0.56, s * 0.1) }, shade(p.wood, -0.3), s * 0.06) },
  cherry(b, s, c, p) { b.line((x) => { x.beginPath(); x.moveTo(s * 0.32, s * 0.6); x.quadraticCurveTo(s * 0.42, s * 0.24, s * 0.62, s * 0.12); x.moveTo(s * 0.7, s * 0.62); x.quadraticCurveTo(s * 0.68, s * 0.3, s * 0.62, s * 0.12) }, p.wood, s * 0.05); b.body(P.circle(s * 0.32, s * 0.68, s * 0.2), '#e8344e'); b.body(P.circle(s * 0.7, s * 0.7, s * 0.2), '#e8344e'); b.shine(s * 0.26, s * 0.62, s * 0.05, s * 0.04); b.body(P.ell(s * 0.76, s * 0.16, s * 0.12, s * 0.05, 0.4), p.leaf || '#5ccf54') },
  egg(b, s, c) { b.body((x) => { x.beginPath(); x.moveTo(s * 0.5, s * 0.08); x.bezierCurveTo(s * 0.84, s * 0.1, s * 0.86, s * 0.9, s * 0.5, s * 0.92); x.bezierCurveTo(s * 0.14, s * 0.9, s * 0.16, s * 0.1, s * 0.5, s * 0.08); x.closePath() }, '#f4efe6'); for (const [X, Y, r] of [[0.4, 0.4, 0.06], [0.62, 0.58, 0.08], [0.42, 0.7, 0.05]]) b.detail(P.circle(s * X, s * Y, s * r), mix(c, '#ffffff', 0.2)); b.shine(s * 0.38, s * 0.28, s * 0.05, s * 0.08) },
  pearl(b, s, c) { b.body((x) => { x.beginPath(); x.ellipse(s * 0.5, s * 0.72, s * 0.4, s * 0.16, 0, 0, Math.PI); x.closePath() }, mix(c, '#ffb0c0', 0.5)); b.body(P.circle(s * 0.5, s * 0.5, s * 0.25), '#f6f2ff'); b.shine(s * 0.42, s * 0.42, s * 0.08, s * 0.06) },
  crown(b, s, c, p) { b.body(P.poly([s * 0.12, s * 0.78, s * 0.12, s * 0.3, s * 0.32, s * 0.52, s * 0.5, s * 0.18, s * 0.68, s * 0.52, s * 0.88, s * 0.3, s * 0.88, s * 0.78]), p.gold); for (const X of [0.3, 0.5, 0.7]) b.detail(P.circle(s * X, s * 0.66, s * 0.055), X === 0.5 ? '#e8344e' : '#3fa7ff') },
  potion(b, s, c) { b.body(P.rrect(s * 0.4, s * 0.08, s * 0.2, s * 0.24, s * 0.04), '#d8cfc0'); b.body(P.circle(s * 0.5, s * 0.6, s * 0.32), mix(c, '#ffffff', 0.15)); b.detail((x) => { x.beginPath(); x.arc(s * 0.5, s * 0.6, s * 0.26, 0.15, Math.PI - 0.15); x.closePath() }, shade(c, -0.15), 0.9); b.shine(s * 0.38, s * 0.48, s * 0.06, s * 0.09) },
  // Цветная бомба: тёмный шар с радужной посыпкой.
  colorbomb(b, s, c, p) {
    b.body(P.circle(s / 2, s / 2, s * 0.4), '#3a2a52')
    const sp = ['#ff5a6e', '#3fa7ff', '#5ccf54', '#ffd23f', '#b46cff', '#ff9a3c']
    for (let i = 0; i < 16; i++) { const a = i * 2.39, r = s * (0.08 + ((i * 7) % 10) / 34); b.detail(P.ell(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * 0.04, s * 0.018, a), sp[i % 6]) }
    b.shine(s * 0.36, s * 0.32, s * 0.1, s * 0.06)
  },
}

// Свой пиксельный рисунок темы или своего кода ({ rows, pal } из cleanPix): Golem.px (Painter pixelfx, у ретро
// цвета стиля), без него сам холст; обводка краской стиля (кроме minimal и neon), у neon свечение, увеличение
// ближайшим соседом в квадрат px (целый шаг, если влезает; fill: доля квадрата под рисунок).
export function pixCanvas(T, art, px, look, fill = 0.92) {
  const rows = art.rows, h = rows.length, w = rows[0].length, st = styleOf(T), g = G()
  const lk = look || g.looks.get(T.style, T.setting), ink = lk.palette.ink || '#1a1030'
  const W = w + 2, H = h + 2
  let small = null
  if (g.px && g.px.ready) { try { small = g.px.draw(W, H, (p) => p.sprite(rows, art.pal, 1, 1), { style: T.style }) } catch (_) { small = null } }
  if (!small || typeof small.getContext !== 'function') {
    small = canvas(W, H)
    const x = small.getContext('2d')
    rows.forEach((r, y) => { for (let X = 0; X < w; X++) { const ch = r[X]; if (ch !== '.' && art.pal[ch]) { x.fillStyle = art.pal[ch]; x.fillRect(X + 1, y + 1, 1, 1) } } })
  }
  if (st !== 'minimal' && st !== 'neon') {
    const x = small.getContext('2d'), img = x.getImageData(0, 0, W, H), d = img.data, out = new Uint8ClampedArray(d)
    const n = parseInt(ink.replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    const on = (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && d[(Y * W + X) * 4 + 3] > 40
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = (Y * W + X) * 4
      if (d[i + 3] > 40 || !(on(X - 1, Y) || on(X + 1, Y) || on(X, Y - 1) || on(X, Y + 1))) continue
      out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = 255
    }
    img.data.set(out); x.putImageData(img, 0, 0)
  }
  const c = canvas(px, px), x = c.getContext('2d'), fitK = (px * fill) / Math.max(W, H), k = fitK >= 1 ? Math.floor(fitK) : fitK
  x.imageSmoothingEnabled = false
  if (st === 'neon') { x.shadowColor = art.main || '#ffffff'; x.shadowBlur = px * 0.12 }
  x.drawImage(small, Math.round((px - W * k) / 2), Math.round((px - H * k) / 2), Math.round(W * k), Math.round(H * k))
  return c
}

function shapeCanvas(T, look, name, color, px) {
  const st = styleOf(T), c = canvas(px, px), x = c.getContext('2d')
  const b = brush(x, px, st === 'pixel' ? 'toon' : st, look.palette.ink)
  SHAPES[name](b, px, color, look.palette)
  return c
}
// Холст фишки k для экрана (значок цели) и для Phaser.
export function tileCanvas(T, k, px, look) {
  const t = T.tiles[k] || T.tiles[0], lk = look || G().looks.get(T.style, T.setting)
  if (t.px) return pixCanvas(T, t.px, px, lk)
  if (L2D[t.art] && G().look2d && G().look2d.draw) {
    try { return G().look2d.draw(L2D[t.art], t.art === 'monster' ? { size: px, color: t.color, horns: false, angry: false } : { size: px, color: t.color }, { style: T.style, setting: T.setting }) } catch (_) {}
  }
  return shapeCanvas(T, lk, L2D[t.art] ? 'orb' : t.art, t.color, px)
}
export function itemCanvas(T, px, look) { const lk = look || G().looks.get(T.style, T.setting); return T.drop.px ? pixCanvas(T, T.drop.px, px, lk) : shapeCanvas(T, lk, T.drop.art, '#ff7ad9', px) }
// Значок цели на экране: лёд, желе, ящик (вид темы), очки.
export function goalCanvas(T, kind, px, look) {
  const lk = look || G().looks.get(T.style, T.setting), p = lk.palette, L = G().look2d, o = { style: T.style, setting: T.setting }
  try {
    if (kind === 'score') return L.draw('star', { size: px, color: p.gold }, o)
    if (kind === 'crate' && T.crate === 'crate') return L.draw('crate', { size: px }, o)
    if (kind === 'crate' && T.crate === 'rock') return L.draw('rock', { size: px, color: p.rock }, o)
  } catch (_) {}
  const c = canvas(px, px), x = c.getContext('2d'), s = px
  P.rrect(s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.18)(x)
  if (kind === 'ice') { x.fillStyle = '#cfeeff'; x.fill(); x.lineWidth = s * 0.08; x.strokeStyle = '#ffffff'; x.stroke(); x.strokeStyle = '#7cc4ea'; x.lineWidth = s * 0.06; x.beginPath(); x.moveTo(s * 0.25, s * 0.45); x.lineTo(s * 0.45, s * 0.25); x.moveTo(s * 0.3, s * 0.7); x.lineTo(s * 0.7, s * 0.3); x.stroke() } else if (kind === 'jelly') { x.fillStyle = T.jelly; x.fill(); x.lineWidth = s * 0.07; x.strokeStyle = shade(T.jelly, -0.3); x.stroke(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(s * 0.34, s * 0.3, s * 0.14, s * 0.06, -0.4, 0, 7); x.fill() } else { x.fillStyle = '#8d97a8'; x.fill(); x.lineWidth = s * 0.07; x.strokeStyle = lk.palette.ink; x.stroke(); x.strokeStyle = '#5c6470'; x.lineWidth = s * 0.08; x.beginPath(); x.moveTo(s * 0.12, s * 0.35); x.lineTo(s * 0.88, s * 0.35); x.moveTo(s * 0.12, s * 0.65); x.lineTo(s * 0.88, s * 0.65); x.stroke() }
  return c
}
export function heroCanvas(T, look, px) {
  const h = T.hero, lk = look || G().looks.get(T.style, T.setting), L = G().look2d
  if (h.px) return pixCanvas(T, h.px, px, lk)
  try {
    if (h.kind === 'ship') return L.draw('ship', { size: px, color: h.look.color }, { style: T.style, setting: T.setting })
    if (h.kind === 'monster') return L.draw('enemy', { size: px, color: h.look.color, horns: !!h.look.horns, angry: false }, { style: T.style, setting: T.setting })
    return L.draw('hero', { size: px, ...h.look }, { style: T.style, setting: T.setting })
  } catch (_) { return shapeCanvas(T, lk, 'orb', h.look.color, px) }
}

export function makeArt(scene, L, T, size) {
  const st = styleOf(T), pix = st === 'pixel', lk = L.look, p = L.palette, ink = p.ink
  const S = Math.max(8, Math.round(size))
  const keyOf = (k) => 'm3:' + T.style + ':' + T.setting + ':' + S + ':' + k
  // Свой холст в текстуру: в пиксельных стилях Golem.look2d.pixelize (сетка и палитра сеттинга) и увеличение
  // ближайшим соседом на свой холст, у ретро ещё цвета спрайта L.retro.limit (look-retro.js).
  const u = Math.max(1, L.unit || 1)
  const put = (k, draw) => {
    const key = keyOf(k)
    if (scene.textures.exists(key)) return key
    let c = canvas(S, S)
    draw(c.getContext('2d'), S, S)
    if (pix && G().look2d.pixelize) {
      try {
        const small = G().look2d.pixelize(c, { width: Math.max(6, Math.round(S / u)), style: T.style, setting: T.setting })
        const big = canvas(small.width * u, small.height * u), bx = big.getContext('2d')
        bx.imageSmoothingEnabled = false
        bx.drawImage(small, 0, 0, big.width, big.height)
        c = big
      } catch (_) {}
    }
    scene.textures.addCanvas(key, c)
    if (pix && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
    return key
  }
  const cache = {}
  const once = (k, f) => cache[k] || (cache[k] = f())
  // Свой пиксельный рисунок: уже в пикселях, без второй сетки pixelize. Холст вдвое крупнее клетки (целый шаг
  // пикселя рисунка), уменьшает Phaser: в пиксельных стилях ближайшим соседом, в остальных сглаживанием.
  const PX = Math.min(256, S * 2)
  const raw = (k, c) => {
    const key = keyOf(k)
    if (!scene.textures.exists(key)) {
      scene.textures.addCanvas(key, c)
      if (pix) { try { const t = scene.textures.get(key); if (t.setFilter && globalThis.Phaser) t.setFilter(globalThis.Phaser.Textures.FilterMode.NEAREST) } catch (_) {} }
    }
    return key
  }
  return {
    size: S,
    tile: (k) => once('t' + k, () => {
      const t = T.tiles[k] || T.tiles[0]
      if (t.px) return raw('ptile' + k, pixCanvas(T, t.px, PX, lk, 0.96))
      if (L2D[t.art]) return L.tex(L2D[t.art], t.art === 'monster' ? { size: S * 0.86, color: t.color, horns: false, angry: false } : { size: S * 0.86, color: t.color })
      return put('tile' + k, (x) => { x.drawImage(shapeCanvas(T, lk, t.art, t.color, S), 0, 0) })
    }),
    item: () => once('item', () => (T.drop.px ? raw('pitem', pixCanvas(T, T.drop.px, PX, lk, 0.96)) : put('item', (x) => x.drawImage(shapeCanvas(T, lk, T.drop.art, p.accent, S), 0, 0)))),
    // Особые фишки: полосы поверх фишки (ряд, столбец), обёртка бомбы, цветная бомба своим рисунком.
    special: (s) => once('s' + s, () => {
      if (s === 'color') return put('color', (x) => x.drawImage(shapeCanvas(T, lk, 'colorbomb', '#3a2a52', S), 0, 0))
      return put('sp' + s, (x, w) => {
        x.save()
        if (s === 'bomb') {
          x.lineWidth = w * 0.09; x.strokeStyle = '#ffffff'; x.shadowColor = p.gold; x.shadowBlur = w * 0.15
          x.beginPath(); x.arc(w / 2, w / 2, w * 0.4, 0, 7); x.stroke()
          // Обёртка бомбы: золотое кольцо и четыре искры по углам.
          x.shadowBlur = 0; x.fillStyle = p.gold; x.strokeStyle = ink; x.lineWidth = Math.max(1, w * 0.02)
          for (const [cx, cy] of [[0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84]]) {
            const r = w * 0.11
            x.beginPath(); x.moveTo(w * cx, w * cy - r); x.lineTo(w * cx + r * 0.35, w * cy); x.lineTo(w * cx, w * cy + r); x.lineTo(w * cx - r * 0.35, w * cy); x.closePath(); x.fill(); x.stroke()
            x.beginPath(); x.moveTo(w * cx - r, w * cy); x.lineTo(w * cx, w * cy + r * 0.35); x.lineTo(w * cx + r, w * cy); x.lineTo(w * cx, w * cy - r * 0.35); x.closePath(); x.fill(); x.stroke()
          }
        } else {
          x.translate(w / 2, w / 2); if (s === 'col') x.rotate(Math.PI / 2)
          x.fillStyle = 'rgba(255,255,255,.85)'; x.strokeStyle = ink; x.lineWidth = Math.max(1, w * 0.025)
          for (const dy of [-0.2, 0, 0.2]) { x.beginPath(); x.rect(-w * 0.36, dy * w - w * 0.045, w * 0.72, w * 0.09); x.fill(); x.stroke() }
          for (const k of [-1, 1]) { x.beginPath(); x.moveTo(k * w * 0.48, 0); x.lineTo(k * w * 0.38, -w * 0.11); x.lineTo(k * w * 0.38, w * 0.11); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.stroke() }
        }
        x.restore()
      })
    }),
    ice: (n) => once('ice' + n, () => put('ice' + n, (x, w) => {
      const r = pix ? 0 : w * 0.14
      P.rrect(w * 0.04, w * 0.04, w * 0.92, w * 0.92, r)(x)
      x.fillStyle = n > 1 ? 'rgba(200,236,255,.72)' : 'rgba(210,242,255,.45)'; x.fill()
      x.lineWidth = Math.max(1.5, w * (n > 1 ? 0.07 : 0.04)); x.strokeStyle = n > 1 ? '#ffffff' : 'rgba(255,255,255,.85)'; x.stroke()
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = Math.max(1, w * 0.03)
      x.beginPath(); x.moveTo(w * 0.18, w * 0.38); x.lineTo(w * 0.38, w * 0.18); x.moveTo(w * 0.2, w * 0.6); x.lineTo(w * 0.6, w * 0.2); if (n > 1) { x.moveTo(w * 0.5, w * 0.82); x.lineTo(w * 0.82, w * 0.5) } x.stroke()
    })),
    chain: () => once('chain', () => put('chain', (x, w) => {
      const link = (cx, cy, a) => { x.save(); x.translate(cx, cy); x.rotate(a); P.rrect(-w * 0.09, -w * 0.05, w * 0.18, w * 0.1, w * 0.05)(x); x.lineWidth = w * 0.045; x.strokeStyle = ink; x.stroke(); x.lineWidth = w * 0.028; x.strokeStyle = '#c9d1dc'; x.stroke(); x.restore() }
      for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; link(w * (0.06 + t * 0.88), w * (0.06 + t * 0.88), Math.PI / 4 + (i % 2) * 0.25); link(w * (0.94 - t * 0.88), w * (0.06 + t * 0.88), -Math.PI / 4 - (i % 2) * 0.25) }
    })),
    crate: (n) => once('crate' + n, () => {
      if (T.crate === 'rock') return L.tex('rock', { size: S * (n > 1 ? 0.98 : 0.86), color: n > 1 ? shade(p.rock, -0.18) : p.rock })
      if (T.crate === 'crate' && n < 2) return L.tex('crate', { size: S * 0.9 })
      return put('crate' + n, (x, w) => {
        const metal = T.crate === 'metal', c = metal ? '#8d97a8' : p.wood
        const b = brush(x, w, st === 'pixel' ? 'toon' : st, ink)
        b.body(P.rrect(w * 0.06, w * 0.06, w * 0.88, w * 0.88, pix ? 0 : w * 0.1), metal ? c : mix(c, '#f1d3a0', 0.3))
        b.line((x2) => { x2.beginPath(); x2.moveTo(w * 0.1, w * 0.3); x2.lineTo(w * 0.9, w * 0.3); x2.moveTo(w * 0.1, w * 0.7); x2.lineTo(w * 0.9, w * 0.7) }, n > 1 ? '#5c6470' : shade(c, -0.3), w * 0.08)
        for (const [X, Y] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) b.detail(P.circle(w * X, w * Y, w * 0.045), '#e8ecf2')
      })
    }),
    jelly: (n) => once('jelly' + n, () => put('jelly' + n, (x, w) => {
      P.rrect(w * 0.03, w * 0.03, w * 0.94, w * 0.94, pix ? 0 : w * 0.2)(x)
      x.fillStyle = mix(T.jelly, '#ffffff', n > 1 ? 0 : 0.35); x.globalAlpha = n > 1 ? 0.85 : 0.6; x.fill()
      x.globalAlpha = 1; x.lineWidth = Math.max(1.5, w * 0.05); x.strokeStyle = shade(T.jelly, -0.25); x.stroke()
      x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(w * 0.3, w * 0.24, w * 0.12, w * 0.05, -0.4, 0, 7); x.fill()
    })),
    cell: (dark) => once('cell' + dark, () => put('cell' + (dark ? 1 : 0), (x, w) => {
      P.rrect(w * 0.03, w * 0.03, w * 0.94, w * 0.94, pix ? 0 : w * 0.16)(x)
      x.fillStyle = lk.night ? (dark ? 'rgba(120,140,255,.10)' : 'rgba(120,140,255,.18)') : dark ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.34)'; x.fill()
    })),
    hero: (px) => once('hero' + px, () => {
      const h = T.hero
      if (h.px) return raw('phero' + px, pixCanvas(T, h.px, Math.min(256, px * 2), lk))
      if (h.kind === 'ship') return L.tex('ship', { size: px, color: h.look.color })
      if (h.kind === 'monster') return L.tex('enemy', { size: px, color: h.look.color, horns: !!h.look.horns, angry: false })
      return L.tex('hero', { size: px, ...h.look })
    }),
  }
}
