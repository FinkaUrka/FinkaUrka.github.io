/*
 * genre-builder-art2d.js: постройки 2D-вида движка «стройка» (genre-builder-view2d.js) на холсте, без Phaser.
 * Вид сверху с постройками в три четверти, как SimCity на 16 битах: клетка квадратом, у постройки виден фасад и
 * крыша сверху. Девятнадцать моделей темы (model) по эпохе (old: дерево, камень, солома; now: штукатурка, черепица,
 * стекло; future: панели, купола, свечение), строительные леса, свои пиксели (px, pal) через Golem.px.
 *
 * Кисть стиля: toon толстая обводка и свет сверху, anime тонкая линия и тень полумесяцем, minimal ровная пастель,
 * neon тёмное тело и светящийся контур; pixel и ретро (8, 16, 32 бита) тот же рисунок кистью toon вчетверо крупнее и
 * Golem.look2d.pixelize до 16 точек на клетку (палитра сеттинга), цвета спрайта у ретро ставит L.retro.limit.
 *
 *   const A = makeArt(T, look)          // look: Golem.look2d.use(...) (палитра, стиль)
 *   A.building(def) -> { canvas, w, h, top, spin: { canvas, x, y } | null, smoke: [x, y] | null }  (точки рисунка
 *     от левого нижнего угла клетки: x вправо, y вверх), A.scaffold(size), A.px(px, w), A.CELL (точек на клетку)
 */
const G = () => globalThis.Golem
const mix = (a, b, t) => G().looks.mix(a, b, t)
const shade = (h, k) => G().looks.shade(h, k)
export const PIXEL = new Set(['pixel', 'voxel', '8bit', '16bit', '32bit'])
export const styleOf = (T) => (T.style === 'lowpoly' ? 'toon' : PIXEL.has(T.style) ? 'pixel' : T.style)

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); c.getContext('2d', { willReadFrequently: true }); return c }

// Кисть стиля на холсте x; s: точек на клетку (толщина линий).
export function brush(x, s, st, ink) {
  const lw = st === 'toon' || st === 'pixel' ? Math.max(1.5, s * 0.06) : st === 'anime' ? Math.max(1, s * 0.03) : st === 'neon' ? Math.max(1.2, s * 0.04) : 0
  const stroke = (path) => { if (!lw) return; x.save(); path(x); x.lineJoin = 'round'; x.lineWidth = lw; x.strokeStyle = ink; x.stroke(); x.restore() }
  return {
    lw,
    body(path, col, light = 0.22) {
      x.save(); path(x)
      if (st === 'neon') {
        x.fillStyle = mix(col, '#05030f', 0.74); x.fill()
        x.shadowColor = col; x.shadowBlur = s * 0.16; x.lineWidth = lw; x.strokeStyle = col; x.stroke()
        x.shadowBlur = 0; x.lineWidth = lw * 0.4; x.strokeStyle = mix(col, '#ffffff', 0.55); x.stroke()
        x.restore(); return
      }
      if (st === 'minimal') { x.fillStyle = mix(col, '#ffffff', 0.16); x.fill(); x.restore(); return }
      // Рамка фигуры (у перевёрнутых фигур, например бура остриём вниз, углы наоборот).
      const q = path.box || [0, 0, s, s], b = [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3]) + 0.5]
      const g = x.createLinearGradient(0, b[1], 0, b[3])
      g.addColorStop(0, mix(col, '#ffffff', light)); g.addColorStop(1, shade(col, -0.16))
      x.fillStyle = st === 'pixel' ? col : g; x.fill()
      if (st === 'anime') { x.clip(); x.fillStyle = shade(col, -0.18); x.beginPath(); x.ellipse(b[2], b[3], Math.max(0.5, (b[2] - b[0]) * 0.55), Math.max(0.5, (b[3] - b[1]) * 0.6), 0, 0, 7); x.fill() }
      x.restore()
      stroke(path)
    },
    flat(path, col, alpha = 1, glow = 0) {
      x.save(); x.globalAlpha = alpha; path(x)
      x.fillStyle = st === 'neon' ? mix(col, '#ffffff', 0.25) : col
      if (glow && st !== 'pixel' && st !== 'minimal') { x.shadowColor = col; x.shadowBlur = s * 0.12 * glow }
      x.fill(); x.restore()
    },
    line(path, col, w) { x.save(); path(x); x.lineCap = x.lineJoin = 'round'; x.lineWidth = Math.max(1, w); x.strokeStyle = col; if (st === 'neon') { x.shadowColor = col; x.shadowBlur = s * 0.08 } x.stroke(); x.restore() },
  }
}

// Рисование в три четверти: u вправо (клетки), d вглубь от переднего края, h вверх; на экране y = d + h.
function painter(x, b, A, pad, Hc) {
  const X = (u) => pad + u * A, Y = (v) => Hc - pad - v * A
  const at = (u, d, h) => [X(u), Y(d + h)]
  const path = (pts) => {
    const f = (c) => { c.beginPath(); pts.forEach(([u, d, h], i) => { const [px, py] = at(u, d, h); if (i) c.lineTo(px, py); else c.moveTo(px, py) }); c.closePath() }
    const ys = pts.map(([u, d, h]) => Y(d + h)), xs = pts.map(([u]) => X(u))
    f.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    return f
  }
  const ell = (u, v, ru, rv, a0 = 0, a1 = Math.PI * 2) => { const f = (c) => { c.beginPath(); c.ellipse(X(u), Y(v), Math.max(0.5, ru * A), Math.max(0.5, rv * A), 0, a0, a1); c.closePath() }; f.box = [X(u - ru), Y(v + rv), X(u + ru), Y(v - rv)]; return f }
  let top = 0
  const up = (v) => { top = Math.max(top, v) }
  const P = {
    X, Y, at, path, ell, b, A,
    get top() { return top },
    poly(pts, col, light) { pts.forEach(([, d, h]) => up(d + h)); b.body(path(pts), col, light) },
    flat(pts, col, alpha, glow) { b.flat(path(pts), col, alpha, glow) },
    // Коробка: фасад и верх; roof: цвет верха (по умолчанию светлее стены).
    box(u0, u1, d0, d1, h0, h1, wall, roof) {
      up(d1 + h1)
      b.body(path([[u0, d0, h0], [u1, d0, h0], [u1, d0, h1], [u0, d0, h1]]), wall, 0.12)
      b.body(path([[u0, d0, h1], [u1, d0, h1], [u1, d1, h1], [u0, d1, h1]]), roof || mix(wall, '#ffffff', 0.25), 0.1)
    },
    // Двускатная крыша, конёк вдоль u (скат к зрителю).
    gableX(u0, u1, d0, d1, h, rise, col, o = 0.05) {
      const dm = (d0 + d1) / 2
      up(d1 + o + h); up(dm + h + rise)
      b.body(path([[u0 - o, dm, h + rise], [u1 + o, dm, h + rise], [u1 + o, d1 + o, h], [u0 - o, d1 + o, h]]), shade(col, -0.18), 0.05)
      b.body(path([[u0 - o, d0 - o, h], [u1 + o, d0 - o, h], [u1 + o, dm, h + rise], [u0 - o, dm, h + rise]]), col, 0.25)
    },
    // Двускатная крыша, конёк вглубь (щипец смотрит на зрителя): скаты слева и справа, треугольник стены спереди.
    gableZ(u0, u1, d0, d1, h, rise, col, wall, o = 0.05) {
      const um = (u0 + u1) / 2
      up(d1 + o + h + rise)
      b.body(path([[u0 - o, d0 - o, h], [um, d0 - o, h + rise], [um, d1 + o, h + rise], [u0 - o, d1 + o, h]]), shade(col, -0.12), 0.1)
      b.body(path([[um, d0 - o, h + rise], [u1 + o, d0 - o, h], [u1 + o, d1 + o, h], [um, d1 + o, h + rise]]), col, 0.25)
      if (wall) b.body(path([[u0, d0, h], [u1, d0, h], [um, d0, h + rise * 0.92]]), wall, 0.1)
    },
    // Вертикальный цилиндр: тело и крышка кругом (круг на земле в виде сверху остаётся кругом).
    cyl(cu, cd, r, h0, h1, col, cap) {
      up(cd + r + h1)
      const body = (c) => { c.beginPath(); c.moveTo(X(cu - r), Y(cd + h1)); c.lineTo(X(cu - r), Y(cd + h0)); c.ellipse(X(cu), Y(cd + h0), r * A, r * A, 0, Math.PI, 0, true); c.lineTo(X(cu + r), Y(cd + h1)); c.closePath() }
      body.box = [X(cu - r), Y(cd + h1), X(cu + r), Y(cd + h0 - r)]
      b.body(body, col, 0.18)
      b.body(ell(cu, cd + h1, r, r), cap || mix(col, '#ffffff', 0.25), 0.1)
    },
    cone(cu, cd, r, h0, h1, col) {
      up(cd + h1)
      const f = (c) => { c.beginPath(); c.moveTo(X(cu), Y(cd + h1)); c.lineTo(X(cu - r), Y(cd + h0)); c.ellipse(X(cu), Y(cd + h0), r * A, r * A * 0.55, 0, Math.PI, 0, true); c.closePath() }
      f.box = [X(cu - r), Y(cd + h1), X(cu + r), Y(cd + h0 - r * 0.55)]
      b.body(f, col, 0.3)
    },
    dome(cu, cd, r, h0, rh, col, alpha) {
      up(cd + h0 + r + rh)
      const f = (c) => { c.beginPath(); c.ellipse(X(cu), Y(cd + h0), r * A, (r + rh) * A, 0, Math.PI, 0); c.ellipse(X(cu), Y(cd + h0), r * A, r * A * 0.5, 0, 0, Math.PI); c.closePath() }
      f.box = [X(cu - r), Y(cd + h0 + r + rh), X(cu + r), Y(cd + h0 - r * 0.5)]
      if (alpha) { x0().save(); x0().globalAlpha = alpha }
      b.body(f, col, 0.35)
      if (alpha) x0().restore()
    },
    disk(cu, v, r, col, glow) { up(v + r); b.flat(ell(cu, v, r, r), col, 1, glow) },
    // Окно или дверь на фасаде d0: середина u, низ h, ширина w, высота hh.
    win(d0, u, h, w, hh, col, glow) { b.flat(path([[u - w / 2, d0, h], [u + w / 2, d0, h], [u + w / 2, d0, h + hh], [u - w / 2, d0, h + hh]]), col, 1, glow) },
    stroke(pts, col, w) { b.line(path(pts), col, w * A) },
    seg(a, c, col, w) { b.line((q) => { q.beginPath(); q.moveTo(...at(...a)); q.lineTo(...at(...c)) }, col, w * A) },
  }
  const x0 = () => x
  return P
}

// ---------- модели: рисунок на клетку (u, d от 0 до 1), высота сверх клетки ex (запас холста) ----------
// Стекло: у будущего в цвет акцента (виден и в 8 битах), у остальных небо.
const glass = (c, era) => (era === 'future' ? mix(c.accent, '#ffffff', 0.35) : mix(c.sky, '#ffffff', 0.55))
function house(P, c, era, o) {
  if (era === 'future') {
    const wall = o.color || '#e6ebf3'
    P.cyl(0.5, 0.5, 0.36, 0, 0.26, wall)
    P.dome(0.5, 0.5, 0.33, 0.26, 0.12, glass(c, era))
    P.stroke([[0.16, 0.5, 0.26], [0.84, 0.5, 0.26]], c.accent, 0.04)
    P.win(0.14, 0.5, 0, 0.16, 0.18, shade(wall, -0.3))
    P.disk(0.5, 0.14 + 0.2, 0.04, c.accent, 1)
    return {}
  }
  const wall = o.color || (era === 'old' ? '#e9d8b4' : '#f1ece2'), roof = o.roof || (era === 'old' ? '#c9a14a' : '#c4513f')
  P.box(0.12, 0.88, 0.16, 0.78, 0, 0.4, wall)
  if (era === 'old') { for (const u of [0.13, 0.87]) P.seg([u, 0.16, 0], [u, 0.16, 0.4], c.wood, 0.045); P.seg([0.12, 0.16, 0.38], [0.88, 0.16, 0.38], c.wood, 0.04) }
  P.box(0.62, 0.74, 0.5, 0.6, 0.45, 0.84, era === 'old' ? c.rock : '#9a5a4a')
  P.gableX(0.12, 0.88, 0.16, 0.78, 0.4, 0.3, roof)
  P.win(0.16, 0.5, 0, 0.15, 0.24, era === 'old' ? shade(c.wood, -0.2) : '#7a4f33')
  for (const u of [0.28, 0.72]) P.win(0.16, u, 0.14, 0.14, 0.14, era === 'old' ? '#ffd98a' : '#9fd4ff', 0.4)
  return { smoke: [0.68, 1.48] }
}
function apartment(P, c, era, o) {
  const wall = o.color || (era === 'future' ? '#dfe6f2' : '#e4ddd0'), h = 1.3
  P.box(0.1, 0.9, 0.14, 0.84, 0, h, wall, shade(wall, -0.18))
  for (let f = 0; f < 4; f++) for (const u of [0.26, 0.5, 0.74]) if (f || u !== 0.5) P.win(0.14, u, 0.1 + f * 0.3, 0.13, 0.16, era === 'future' ? c.accent : '#ffe9a8', era === 'future' ? 1 : 0.3)
  P.win(0.14, 0.5, 0, 0.16, 0.22, shade(wall, -0.4))
  P.flat([[0.1, 0.14, 0.92], [0.9, 0.14, 0.92], [0.9, 0.14, 0.97], [0.1, 0.14, 0.97]], o.roof || c.danger)
  if (era === 'future') { P.seg([0.3, 0.6, h], [0.3, 0.6, h + 0.42], '#9aa3b5', 0.03); P.disk(0.3, 0.6 + h + 0.44, 0.04, c.accent, 1) } else P.cyl(0.7, 0.55, 0.1, h, h + 0.18, '#8a8f9c')
  return {}
}
function hall(P, c, era, o) {
  if (era === 'old') {
    const st = o.color || c.rock, r = o.roof || '#8a3a2a'
    for (const u of [0.14, 0.86]) { P.cyl(u, 0.8, 0.11, 0, 0.62, shade(st, 0.06)); P.cone(u, 0.8, 0.14, 0.62, 0.95, r) }
    P.box(0.18, 0.82, 0.24, 0.74, 0, 0.46, st)
    P.gableX(0.18, 0.82, 0.24, 0.74, 0.46, 0.24, r)
    P.seg([0.5, 0.49, 0.7], [0.5, 0.49, 1.08], '#e8e3d8', 0.02)
    P.flat([[0.5, 0.49, 1.08], [0.66, 0.49, 1.02], [0.5, 0.49, 0.96]], c.danger)
    for (const u of [0.14, 0.86]) { P.cyl(u, 0.2, 0.11, 0, 0.6, shade(st, 0.06)); P.cone(u, 0.2, 0.14, 0.6, 0.92, r) }
    P.win(0.24, 0.5, 0, 0.14, 0.24, shade(c.wood, -0.25))
    for (const u of [0.32, 0.68]) P.win(0.24, u, 0.24, 0.07, 0.11, '#ffd98a', 0.5)
    return {}
  }
  if (era === 'future') {
    const w = o.color || '#e6ebf3'
    P.box(0.72, 0.94, 0.62, 0.9, 0, 0.18, shade(w, -0.08))
    P.cyl(0.46, 0.52, 0.4, 0, 0.12, w)
    P.dome(0.46, 0.52, 0.34, 0.12, 0.12, glass(c, era))
    P.stroke([[0.06, 0.52, 0.12], [0.86, 0.52, 0.12]], c.accent, 0.03)
    P.seg([0.86, 0.3, 0], [0.86, 0.3, 0.62], '#9aa3b5', 0.025)
    P.disk(0.86, 0.3 + 0.64, 0.05, c.accent, 1)
    P.win(0.12, 0.46, 0, 0.14, 0.12, c.accent, 1)
    return {}
  }
  const w = o.color || '#efe6d4', r = o.roof || '#7f8796'
  P.box(0.08, 0.92, 0.3, 0.8, 0, 0.36, w)
  P.gableX(0.08, 0.92, 0.3, 0.8, 0.36, 0.16, r)
  P.box(0.4, 0.6, 0.48, 0.62, 0.36, 0.78, w)
  P.cone(0.5, 0.55, 0.14, 0.78, 1.05, r)
  P.disk(0.5, 0.48 + 0.63, 0.06, '#ffffff')
  P.flat([[0.06, 0.08, 0], [0.94, 0.08, 0], [0.94, 0.28, 0.02], [0.06, 0.28, 0.02]], shade(w, -0.1))
  P.box(0.28, 0.72, 0.2, 0.3, 0.28, 0.34, w)
  P.flat([[0.28, 0.2, 0.34], [0.72, 0.2, 0.34], [0.5, 0.2, 0.44]], shade(w, 0.05))
  for (let i = 0; i < 5; i++) P.cyl(0.32 + i * 0.09, 0.22, 0.025, 0, 0.28, '#f7f3ea')
  return {}
}
function greenhouse(P, c, era, o) {
  P.flat([[0.06, 0.1, 0], [0.94, 0.1, 0], [0.94, 0.9, 0], [0.06, 0.9, 0]], '#9aa3b5')
  for (const u of [0.22, 0.5, 0.78]) for (const d of [0.62, 0.3]) P.disk(u, d + 0.08, 0.1, o.color || c.leaf)
  P.flat([[0.1, 0.14, 0], [0.9, 0.14, 0], [0.9, 0.14, 0.3], [0.1, 0.14, 0.3]], glass(c, era), 0.55)
  P.flat([[0.08, 0.12, 0.3], [0.92, 0.12, 0.3], [0.92, 0.5, 0.52], [0.08, 0.5, 0.52]], mix(glass(c, era), '#ffffff', 0.3), 0.6)
  P.flat([[0.08, 0.5, 0.52], [0.92, 0.5, 0.52], [0.92, 0.88, 0.3], [0.08, 0.88, 0.3]], glass(c, era), 0.45)
  for (const u of [0.1, 0.36, 0.64, 0.9]) P.seg([u, 0.13, 0], [u, 0.13, 0.3], '#e8edf5', 0.025)
  P.seg([0.08, 0.5, 0.52], [0.92, 0.5, 0.52], '#e8edf5', 0.03)
  return {}
}
function farm(P, c, era, o) {
  if (era === 'future') return greenhouse(P, c, era, o)
  for (let i = 0; i < 5; i++) P.flat([[0.05, 0.06 + i * 0.1, 0], [0.95, 0.06 + i * 0.1, 0], [0.95, 0.12 + i * 0.1, 0], [0.05, 0.12 + i * 0.1, 0]], i % 2 ? mix(c.leaf, '#d8c24a', 0.55) : c.leaf)
  if (era === 'now') { P.cyl(0.22, 0.76, 0.11, 0, 0.52, '#c9ced8'); P.dome(0.22, 0.76, 0.11, 0.52, 0.06, '#9aa3b5') }
  P.box(0.44, 0.92, 0.6, 0.94, 0, 0.3, o.color || '#b8452a')
  P.gableZ(0.44, 0.92, 0.6, 0.94, 0.3, 0.2, o.roof || '#6b4a3a', o.color || '#b8452a')
  P.win(0.6, 0.68, 0, 0.16, 0.2, '#f2ead8')
  return {}
}
function mine(P, c, era, o) {
  if (era === 'future') {
    const m = o.color || '#c9ced8'
    P.flat([[0.08, 0.1, 0], [0.92, 0.1, 0], [0.92, 0.9, 0], [0.08, 0.9, 0]], shade(m, -0.25))
    P.cyl(0.7, 0.66, 0.14, 0, 0.32, shade(m, -0.1))
    P.cyl(0.38, 0.5, 0.12, 0, 0.95, m)
    P.stroke([[0.26, 0.5, 0.7], [0.5, 0.5, 0.7]], c.accent, 0.04)
    P.disk(0.38, 0.5 + 0.97, 0.05, c.accent, 1)
    P.cone(0.62, 0.22, 0.1, 0.2, 0, '#8a8f9c')
    return {}
  }
  P.poly([[0.05, 0.3, 0], [0.18, 0.62, 0.2], [0.45, 0.86, 0.24], [0.8, 0.8, 0.2], [0.96, 0.4, 0]], c.rock)
  P.flat([[0.3, 0.3, 0], [0.56, 0.3, 0], [0.56, 0.3, 0.2], [0.43, 0.3, 0.27], [0.3, 0.3, 0.2]], '#2a2220')
  for (const u of [0.26, 0.6]) P.seg([u, 0.28, 0], [u, 0.28, 0.66], c.wood, 0.04)
  P.seg([0.22, 0.28, 0.62], [0.64, 0.28, 0.62], c.wood, 0.045)
  P.poly([[0.7, 0.1, 0], [0.9, 0.1, 0], [0.84, 0.1, 0.1], [0.76, 0.1, 0.1]], mix(c.rock, c.gold, 0.35))
  // Колесо подъёмника крутится, пока шахта работает.
  return { spin: { kind: 'wheel', u: 0.43, v: 0.28 + 0.7, r: 0.13, col: '#5a4a3a' } }
}
function lumber(P, c, era, o) {
  for (const [u, d] of [[0.1, 0.7], [0.6, 0.7]]) P.seg([u, d, 0], [u, d, 0.4], c.wood, 0.04)
  for (const [u, d] of [[0.1, 0.3], [0.6, 0.3]]) P.seg([u, d, 0], [u, d, 0.36], c.wood, 0.04)
  P.poly([[0.06, 0.26, 0.36], [0.64, 0.26, 0.36], [0.64, 0.74, 0.44], [0.06, 0.74, 0.44]], o.roof || shade(c.wood, -0.2))
  for (const [u, v] of [[0.74, 0.22], [0.88, 0.22], [0.81, 0.33]]) { P.disk(u, v, 0.07, c.wood); P.disk(u, v, 0.04, mix(c.wood, '#f3d9a8', 0.6)) }
  P.disk(0.3, 0.12, 0.09, mix(c.wood, '#f3d9a8', 0.5))
  P.disk(0.35, 0.45, 0.08, '#c0c5cf')
  return {}
}
function factory(P, c, era, o) {
  const w = o.color || (era === 'future' ? '#dfe5ef' : era === 'old' ? '#b8705a' : '#c8cdd6')
  if (era === 'future') {
    P.box(0.08, 0.92, 0.22, 0.82, 0, 0.42, w)
    P.dome(0.32, 0.52, 0.2, 0.42, 0.07, glass(c, era))
    P.seg([0.78, 0.62, 0.42], [0.78, 0.62, 0.82], '#9aa3b5', 0.025); P.disk(0.78, 0.62 + 0.84, 0.045, c.accent, 1)
    for (const u of [0.25, 0.5, 0.75]) P.win(0.22, u, 0.16, 0.16, 0.08, c.accent, 1)
    P.win(0.22, 0.5, 0, 0.18, 0.12, shade(w, -0.3))
    return {}
  }
  P.cyl(0.8, 0.72, 0.07, 0.3, 1.0, era === 'old' ? c.rock : '#9a5a4a')
  P.box(0.08, 0.92, 0.22, 0.8, 0, 0.4, w)
  if (era === 'old') P.gableX(0.08, 0.92, 0.22, 0.8, 0.4, 0.2, o.roof || '#6b4a3a')
  else for (let i = 0; i < 3; i++) {
    const d0 = 0.22 + i * 0.19, d1 = d0 + 0.19
    P.flat([[0.08, d0, 0.4], [0.92, d0, 0.4], [0.92, d0, 0.54], [0.08, d0, 0.54]], '#9fd4ff')
    P.poly([[0.08, d0, 0.54], [0.92, d0, 0.54], [0.92, d1, 0.4], [0.08, d1, 0.4]], o.roof || '#7f8796')
  }
  if (era !== 'old') P.cyl(0.8, 0.72, 0.07, 0.6, 1.0, '#9a5a4a')
  P.win(0.22, 0.32, 0, 0.2, 0.24, shade(w, -0.35))
  for (const u of [0.6, 0.8]) P.win(0.22, u, 0.16, 0.12, 0.12, '#ffe0a0', 0.4)
  return { smoke: [0.8, 0.72 + 1.02] }
}
function market(P, c, era, o) {
  const cols = [o.color || c.danger, c.accent]
  if (era !== 'old') {
    const w = era === 'future' ? '#e6ebf3' : '#f4efe6'
    P.box(0.1, 0.9, 0.3, 0.86, 0, 0.42, w)
    P.flat([[0.14, 0.3, 0.04], [0.86, 0.3, 0.04], [0.86, 0.3, 0.3], [0.14, 0.3, 0.3]], glass(c, era), 1, era === 'future' ? 0.6 : 0)
    P.win(0.3, 0.5, 0, 0.14, 0.26, shade(w, -0.3))
    for (let i = 0; i < 6; i++) P.poly([[0.08 + i * 0.14, 0.3, 0.36], [0.22 + i * 0.14, 0.3, 0.36], [0.22 + i * 0.14, 0.16, 0.28], [0.08 + i * 0.14, 0.16, 0.28]], i % 2 ? '#ffffff' : cols[0])
    P.flat([[0.3, 0.3, 0.44], [0.7, 0.3, 0.44], [0.7, 0.3, 0.56], [0.3, 0.3, 0.56]], o.roof || c.accent, 1, era === 'future' ? 1 : 0.3)
    return {}
  }
  for (let k = 0; k < 2; k++) {
    const u0 = k ? 0.52 : 0.06, d = k ? 0.56 : 0.24
    P.box(u0, u0 + 0.42, d, d + 0.2, 0, 0.18, c.wood)
    for (const u of [u0 + 0.02, u0 + 0.4]) P.seg([u, d, 0], [u, d, 0.42], c.wood, 0.03)
    for (let i = 0; i < 4; i++) P.poly([[u0 - 0.02 + i * 0.115, d + 0.22, 0.44], [u0 + 0.095 + i * 0.115, d + 0.22, 0.44], [u0 + 0.095 + i * 0.115, d - 0.06, 0.36], [u0 - 0.02 + i * 0.115, d - 0.06, 0.36]], i % 2 ? '#f2ead8' : cols[k])
    for (const [du, col] of [[0.12, c.gold], [0.22, c.leaf], [0.31, c.danger]]) P.disk(u0 + du, d + 0.22, 0.045, col)
  }
  return {}
}
function windmill(P, c, era, o) {
  const w = o.color || '#e9dcc0'
  P.poly([[0.28, 0.5, 0], [0.72, 0.5, 0], [0.64, 0.5, 0.86], [0.36, 0.5, 0.86]], w)
  P.cone(0.5, 0.5, 0.17, 0.84, 1.12, o.roof || '#8a3a2a')
  P.win(0.5, 0.5, 0, 0.12, 0.2, shade(c.wood, -0.2))
  P.win(0.5, 0.5, 0.4, 0.08, 0.1, '#ffd98a', 0.4)
  return { spin: { kind: 'sails', u: 0.5, v: 0.5 + 0.78, r: 0.48, col: '#f2ead8', frame: '#5a4a3a' } }
}
function solar(P, c, era, o) {
  const panel = o.color || '#2a4a8a'
  for (const d of [0.56, 0.12]) for (const u0 of [0.06, 0.52]) {
    P.seg([u0 + 0.06, d + 0.08, 0], [u0 + 0.06, d + 0.08, 0.14], '#9aa3b5', 0.025); P.seg([u0 + 0.36, d + 0.08, 0], [u0 + 0.36, d + 0.08, 0.14], '#9aa3b5', 0.025)
    P.poly([[u0, d, 0.12], [u0 + 0.42, d, 0.12], [u0 + 0.42, d + 0.3, 0.28], [u0, d + 0.3, 0.28]], panel)
    for (let i = 1; i < 3; i++) P.seg([u0 + i * 0.14, d, 0.12], [u0 + i * 0.14, d + 0.3, 0.28], mix(panel, '#ffffff', 0.4), 0.012)
    P.seg([u0, d + 0.15, 0.2], [u0 + 0.42, d + 0.15, 0.2], mix(panel, '#ffffff', 0.4), 0.012)
  }
  return {}
}
function plant(P, c, era, o) {
  if (era === 'old') return windmill(P, c, era, o)
  if (era === 'future') {
    const w = o.color || '#dfe5ef'
    P.cyl(0.78, 0.74, 0.12, 0, 0.5, '#9aa3b5')
    P.cyl(0.45, 0.5, 0.34, 0, 0.26, w)
    P.cyl(0.45, 0.5, 0.18, 0.26, 0.74, c.accent, mix(c.accent, '#ffffff', 0.5))
    for (const h of [0.4, 0.6]) P.stroke([[0.25, 0.5, h], [0.65, 0.5, h]], '#c9ced8', 0.035)
    return { glow: [0.45, 0.5 + 0.5] }
  }
  const w = o.color || '#c9ced8'
  for (const u of [0.28, 0.7]) {
    P.poly([[u - 0.17, 0.66, 0], [u + 0.17, 0.66, 0], [u + 0.11, 0.66, 0.4], [u + 0.14, 0.66, 0.66], [u - 0.14, 0.66, 0.66], [u - 0.11, 0.66, 0.4]], '#e4e0d8')
    P.disk(u, 0.66 + 0.66, 0.14, shade('#e4e0d8', -0.25))
    P.flat([[u - 0.12, 0.66, 0.48], [u + 0.12, 0.66, 0.48], [u + 0.13, 0.66, 0.56], [u - 0.13, 0.66, 0.56]], c.danger)
  }
  P.box(0.12, 0.62, 0.14, 0.44, 0, 0.32, w)
  P.win(0.14, 0.37, 0.12, 0.1, 0.1, c.accent, 1)
  P.win(0.14, 0.22, 0, 0.12, 0.2, shade(w, -0.35))
  return { smoke: [0.28, 1.34], smoke2: [0.7, 1.34] }
}
function dock(P, c, era, o) {
  const wood = o.color || c.wood
  for (const u of [0.12, 0.42, 0.72]) P.seg([u, 0.06, -0.12], [u, 0.06, 0.08], shade(wood, -0.3), 0.05)
  P.flat([[0.06, 0.06, 0], [0.94, 0.06, 0], [0.94, 0.06, 0.08], [0.06, 0.06, 0.08]], shade(wood, -0.25))
  P.poly([[0.06, 0.06, 0.08], [0.94, 0.06, 0.08], [0.94, 0.94, 0.08], [0.06, 0.94, 0.08]], mix(wood, '#f1d3a0', 0.2))
  for (let i = 1; i < 6; i++) P.seg([0.06, 0.06 + i * 0.15, 0.08], [0.94, 0.06 + i * 0.15, 0.08], shade(wood, -0.2), 0.012)
  P.box(0.12, 0.32, 0.62, 0.82, 0.08, 0.28, mix(wood, '#f1d3a0', 0.35))
  P.box(0.36, 0.5, 0.66, 0.8, 0.08, 0.2, mix(wood, '#f1d3a0', 0.35))
  P.poly([[0.56, 0.2, 0.08], [0.9, 0.2, 0.08], [0.94, 0.26, 0.2], [0.52, 0.26, 0.2]], o.roof || c.danger)
  P.poly([[0.56, 0.26, 0.2], [0.9, 0.26, 0.2], [0.9, 0.44, 0.2], [0.56, 0.44, 0.2]], '#f2ead8')
  return {}
}
function park(P, c, era, o) {
  const grass = mix(c.leaf, c.ground, 0.3)
  P.flat([[0.04, 0.04, 0], [0.96, 0.04, 0], [0.96, 0.96, 0], [0.04, 0.96, 0]], grass)
  P.flat([[0.04, 0.42, 0], [0.96, 0.42, 0], [0.96, 0.58, 0], [0.04, 0.58, 0]], c.path)
  P.flat([[0.42, 0.04, 0], [0.58, 0.04, 0], [0.58, 0.96, 0], [0.42, 0.96, 0]], c.path)
  P.cyl(0.5, 0.5, 0.16, 0, 0.06, '#d8d4cc', mix(c.sky, '#3a7fd8', 0.4))
  P.seg([0.5, 0.5, 0.06], [0.5, 0.5, 0.2], '#d8d4cc', 0.03)
  P.disk(0.5, 0.5 + 0.22, 0.04, mix(c.sky, '#ffffff', 0.5), 0.6)
  for (const [u, d] of [[0.2, 0.8], [0.8, 0.78], [0.82, 0.2]]) { P.seg([u, d, 0], [u, d, 0.18], c.wood, 0.04); P.disk(u, d + 0.3, 0.15, o.color || c.leaf) }
  P.box(0.12, 0.34, 0.18, 0.24, 0.06, 0.1, c.wood)
  return {}
}
function well(P, c, era, o) {
  P.disk(0.5, 0.5, 0.36, mix(c.leaf, c.ground, 0.5))
  P.cyl(0.5, 0.5, 0.2, 0, 0.22, o.color || c.rock, '#2a4a7a')
  for (const u of [0.32, 0.68]) P.seg([u, 0.5, 0.2], [u, 0.5, 0.62], c.wood, 0.035)
  P.seg([0.5, 0.5, 0.56], [0.5, 0.5, 0.36], '#8a7a60', 0.012)
  P.box(0.45, 0.55, 0.5, 0.56, 0.28, 0.36, c.wood)
  P.gableX(0.26, 0.74, 0.36, 0.64, 0.6, 0.12, o.roof || '#8a3a2a')
  return {}
}
function tower(P, c, era, o) {
  if (era === 'future') {
    P.disk(0.5, 0.5, 0.26, o.color || '#c9ced8')
    P.cyl(0.5, 0.5, 0.05, 0.02, 0.95, '#9aa3b5')
    P.disk(0.5, 0.5 + 1.08, 0.16, c.accent, 1.2)
    P.stroke([[0.28, 0.5, 1.08], [0.72, 0.5, 1.08]], mix(c.accent, '#ffffff', 0.5), 0.03)
    return { glow: [0.5, 1.58] }
  }
  if (era === 'now') {
    const w = o.color || '#f4f1ea', r = o.roof || c.danger
    P.cyl(0.5, 0.5, 0.18, 0, 0.96, w)
    for (const h of [0.2, 0.62]) P.flat([[0.32, 0.5, h], [0.68, 0.5, h], [0.68, 0.5, h + 0.14], [0.32, 0.5, h + 0.14]], r)
    P.cyl(0.5, 0.5, 0.22, 0.96, 0.99, '#3a3f4f')
    P.cyl(0.5, 0.5, 0.12, 0.99, 1.13, '#fff3b0', '#fff8d0')
    P.cone(0.5, 0.5, 0.15, 1.13, 1.32, r)
    P.win(0.32, 0.5, 0, 0.1, 0.16, shade(c.wood, -0.3))
    return { glow: [0.5, 1.56] }
  }
  for (const u of [0.24, 0.76]) P.seg([u, 0.72, 0], [u, 0.72, 0.76], c.wood, 0.05)
  for (const u of [0.22, 0.78]) P.seg([u, 0.3, 0], [u, 0.3, 0.76], c.wood, 0.05)
  P.seg([0.22, 0.3, 0.1], [0.78, 0.3, 0.6], shade(c.wood, -0.15), 0.03)
  P.box(0.16, 0.84, 0.26, 0.76, 0.72, 0.82, shade(c.wood, 0.08))
  P.flat([[0.16, 0.26, 0.82], [0.84, 0.26, 0.82], [0.84, 0.26, 0.94], [0.16, 0.26, 0.94]], c.wood)
  P.cone(0.5, 0.52, 0.36, 0.94, 1.36, o.roof || '#8a3a2a')
  return {}
}
function dome(P, c, era, o) {
  if (era === 'future') return house(P, c, era, o)
  const col = o.color || '#e9dcc0'
  P.cyl(0.5, 0.5, 0.36, 0, 0.16, shade(col, -0.12))
  P.dome(0.5, 0.5, 0.36, 0.16, 0.06, col)
  for (const a of [-0.2, 0, 0.2]) P.seg([0.5 + a, 0.14, 0.16], [0.5 + a * 0.3, 0.5, 0.56], shade(col, -0.25), 0.02)
  P.win(0.14, 0.5, 0, 0.14, 0.16, shade(c.wood, -0.3))
  P.seg([0.5, 0.5, 0.56], [0.5, 0.5, 0.66], c.wood, 0.03)
  return {}
}
function warehouse(P, c, era, o) {
  const w = o.color || (era === 'old' ? c.wood : '#b9c0cc'), r = o.roof || shade(w, -0.18)
  P.box(0.06, 0.94, 0.16, 0.84, 0, 0.34, w)
  const vault = (q) => { q.beginPath(); q.moveTo(P.X(0.04), P.Y(0.16 + 0.34)); q.lineTo(P.X(0.04), P.Y(0.5 + 0.34 + 0.18)); q.quadraticCurveTo(P.X(0.04), P.Y(0.84 + 0.34 + 0.1), P.X(0.2), P.Y(0.84 + 0.34 + 0.1)); q.lineTo(P.X(0.8), P.Y(0.84 + 0.34 + 0.1)); q.quadraticCurveTo(P.X(0.96), P.Y(0.84 + 0.34 + 0.1), P.X(0.96), P.Y(0.5 + 0.34 + 0.18)); q.lineTo(P.X(0.96), P.Y(0.16 + 0.34)); q.closePath() }
  vault.box = [P.X(0.04), P.Y(1.28), P.X(0.96), P.Y(0.5)]
  P.b.body(vault, r, 0.3)
  for (let i = 1; i < 6; i++) P.seg([0.04 + i * 0.153, 0.16, 0.34], [0.04 + i * 0.153, 0.84, 0.44], shade(r, -0.18), 0.012)
  P.win(0.16, 0.5, 0, 0.32, 0.26, shade(w, -0.4))
  P.box(0.74, 0.9, 0.02, 0.14, 0, 0.14, mix(c.wood, '#f1d3a0', 0.35))
  return { topV: 1.3 }
}
function temple(P, c, era, o) {
  const w = o.color || (era === 'future' ? '#e6ebf3' : '#efe7d6'), r = o.roof || (era === 'old' ? '#6b4a3a' : '#7f8796')
  if (era === 'future') {
    P.box(0.14, 0.86, 0.2, 0.8, 0, 0.2, w)
    P.box(0.26, 0.74, 0.32, 0.7, 0.2, 0.42, w)
    P.cyl(0.5, 0.52, 0.07, 0.42, 0.95, c.accent, mix(c.accent, '#ffffff', 0.5))
    P.win(0.2, 0.5, 0, 0.14, 0.16, '#ffd98a', 1)
    return { glow: [0.5, 1.3] }
  }
  P.box(0.4, 0.6, 0.68, 0.86, 0.3, 0.92, w)
  P.cone(0.5, 0.77, 0.13, 0.92, 1.32, r)
  P.disk(0.5, 0.77 + 1.34, 0.035, c.gold)
  P.box(0.2, 0.8, 0.22, 0.86, 0, 0.42, w)
  P.gableZ(0.2, 0.8, 0.22, 0.86, 0.42, 0.24, r, w)
  P.win(0.22, 0.5, 0, 0.14, 0.26, '#ffd98a', 0.6)
  P.disk(0.5, 0.22 + 0.54, 0.05, '#ffd98a', 0.6)
  return {}
}
const MODELS2D = { house, apartment, hall, farm, greenhouse, mine, lumber, factory, market, windmill, solar, plant, dock, park, well, tower, dome, warehouse, temple }
// Высота холста над клеткой (в клетках) по модели: запас под крыши, трубы, башни.
const EXTRA = { apartment: 1.75, hall: 1.3, tower: 1.7, windmill: 1.5, temple: 1.5, mine: 1.2, factory: 1.15, plant: 1.1, house: 0.8 }

// Постройки со спрайтов с 3D (look2d-flora.js, лист town.webp: Kenney CC0): модель стройки по эпохе -> модели листа
// (вариант по id постройки). Нет в списке, свои пиксели (px) или листа нет — рисунок кодом.
const SPRITES = {
  old: { house: ['cottage_a', 'cottage_c', 'cottage_g', 'cottage_k', 'cottage_r'], apartment: ['cottage_e', 'cottage_o'], hall: ['cottage_m'], market: ['cottage_c'], warehouse: ['cottage_g'], temple: ['crypt'] },
  now: { house: ['cottage_a', 'cottage_c', 'cottage_k', 'cottage_r'], apartment: ['house_f', 'house_g', 'house_i', 'house_c'], hall: ['house_k'], market: ['house_e'], warehouse: ['hangar_h'], factory: ['hangar_a', 'hangar_c'], plant: ['hangar_f'], tower: ['house_l'], well: ['water_tower'] },
  future: { apartment: ['house_skyscraper_a', 'house_skyscraper_e'], tower: ['house_skyscraper_b'], hall: ['house_m'] },
}

export function makeArt(T, look) {
  const st = styleOf(T), pix = st === 'pixel', c = { ...look.palette }, ink = c.ink || '#1a1030'
  if (T.map.ground) c.ground = T.map.ground
  // Точек на клетку: пиксельные стили 16 (рисуются вчетверо крупнее и сжимаются pixelize), остальные 64.
  const CELL = pix ? 16 : 64, D = 64, K = pix ? 4 : 1
  const cache = new Map()
  const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k) }
  const small = (src, w, dither) => {
    try { return G().look2d.pixelize(src, { width: Math.max(2, Math.round(w)), style: T.style, setting: T.setting, dither: dither || 0 }) } catch (_) { return src }
  }
  // Холст в стиле: рисует fn(x, b, scale) на холсте W x H точек рисунка; в пиксельных стилях вчетверо крупнее и сжатие.
  function paint(W, H, fn) {
    const cv = canvas(W * K, H * K), x = cv.getContext('2d')
    fn(x, brush(x, D, pix ? 'toon' : st, ink), K)
    return pix ? small(cv, W) : cv
  }
  // Постройка листом: середина основания модели в середине клеток, большая сторона основания на 94 % клеток;
  // запас холста (pad) под тень и выступы. Точки как у рисунка: от левого нижнего угла с запасом.
  function spriteOf(def) {
    const F = G().flora2d
    const list = !def.px && T.trees2d !== false && F && F.has('town') ? (SPRITES[T.era] || {})[def.model] : null
    if (!list) return null
    let hh = 0
    for (const ch of String(def.id)) hh = (hh * 31 + ch.charCodeAt(0)) >>> 0
    const fr = F.town(list[hh % list.length])
    if (!fr) return null
    const size = def.size, half = (size * CELL) / 2, k = (size * CELL * 0.94) / fr.it.fp
    const fx = (fr.it.foot[0] - fr.it.box[0]) * k, fy = (fr.it.foot[1] - fr.it.box[1]) * k, w = fr.sw * k, h = fr.sh * k
    const pad = Math.ceil(Math.max(2, fx - half, w - fx - half, h - fy - half) + 1)
    const W = size * CELL + pad * 2, H = Math.ceil(Math.max(fy + half + pad, size * CELL + pad * 2)) + 1
    const cv = canvas(W * K, H * K), x = cv.getContext('2d')
    x.drawImage(F.cut(fr.img, fr.sx, fr.sy, fr.sw, fr.sh, Math.max(1, Math.round(w * K)), Math.max(1, Math.round(h * K))), (W / 2 - fx) * K, (H - pad - half - fy) * K)
    const out = pix ? small(cv, W) : F.stylize(cv, { style2d: st, palette: { ink } }, { thin: true })
    const top = H - (H - pad - half - fy + (fr.it.body[1] - fr.it.box[1]) * k)
    return { canvas: out, w: W, h: H, pad, top: Math.min(H, top), spin: null, smoke: [], glow: null, sprite: true }
  }
  function building(def) {
    return once('b:' + def.id, () => {
      const sp = spriteOf(def)
      if (sp) return sp
      const size = def.size, ex = EXTRA[def.model] || 1, pad = 2
      if (def.px) { const a = pxArt(def.px, size * CELL, (size + ex) * CELL); return { ...a, top: a.h } }
      const W = size * CELL + pad * 2, H = (size + ex) * CELL + pad * 2
      let info = {}
      const cv = paint(W, H, (x, b, k) => {
        const P = painter(x, b, size * D, pad * k, H * k)
        const fn = MODELS2D[def.model] || MODELS2D.factory
        // Сбой рисунка не роняет игру: простой дом из коробки и крыши.
        try { info = fn(P, c, T.era, { color: def.color, roof: def.roof }) || {} } catch (e) {
          console.warn('[builder] 2d ' + def.model, e)
          x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W * k, H * k)
          P.box(0.12, 0.88, 0.16, 0.8, 0, 0.42, def.color || '#e9dcc0'); P.gableX(0.12, 0.88, 0.16, 0.8, 0.42, 0.26, def.roof || c.danger); info = {}
        }
        info.topV = info.topV || P.top
      })
      // Точки от левого нижнего угла клетки (y вверх).
      const sc = size * CELL, spin = info.spin ? spinArt(info.spin, sc) : null
      return { canvas: cv, w: W, h: H, pad, top: Math.min(H, (info.topV || 1) * sc + pad), spin, smoke: [info.smoke, info.smoke2].filter(Boolean).map(([u, v]) => [pad + u * sc, pad + v * sc]), glow: info.glow ? [pad + info.glow[0] * sc, pad + info.glow[1] * sc] : null }
    })
  }
  // Вертушка (крылья мельницы, колесо шахты): свой холст, крутит вид.
  function spinArt(s, sc) {
    const R = Math.ceil(s.r * sc) + 2, cv = paint(R * 2, R * 2, (x, b, k) => {
      const r = s.r * sc * k, cx = R * k, cy = R * k
      if (s.kind === 'sails') {
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2
          x.save(); x.translate(cx, cy); x.rotate(a)
          b.body((q) => { q.beginPath(); q.rect(-r * 0.04, -r, r * 0.08, r * 0.95); q.closePath() }, s.frame)
          b.body((q) => { q.beginPath(); q.rect(r * 0.04, -r * 0.95, r * 0.24, r * 0.7); q.closePath() }, s.col)
          x.restore()
        }
        b.body((q) => { q.beginPath(); q.arc(cx, cy, r * 0.1, 0, 7) }, s.frame)
      } else {
        b.line((q) => { q.beginPath(); q.arc(cx, cy, r * 0.85, 0, 7) }, s.col, r * 0.18)
        for (let i = 0; i < 4; i++) b.line((q) => { const a = (i * Math.PI) / 4; q.beginPath(); q.moveTo(cx - Math.cos(a) * r * 0.85, cy - Math.sin(a) * r * 0.85); q.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85) }, s.col, r * 0.1)
      }
    })
    return { canvas: cv, x: s.u * sc + 2, y: s.v * sc + 2, r: R }
  }
  // Леса стройки на квадрат size клеток.
  function scaffold(size) {
    return once('sc:' + size, () => {
      const pad = 2, W = size * CELL + pad * 2, H = (size + 0.9) * CELL + pad * 2
      const cv = paint(W, H, (x, b, k) => {
        const P = painter(x, b, size * D, pad * k, H * k), pole = '#c9a46a', plank = '#b8894f'
        for (const u of [0.06, 0.94]) P.seg([u, 0.94, 0], [u, 0.94, 0.75], pole, 0.035)
        for (const h of [0.28, 0.62]) P.seg([0.04, 0.94, h], [0.96, 0.94, h], plank, 0.03)
        for (const h of [0.3, 0.64]) { P.seg([0.04, 0.06, h], [0.04, 0.94, h], plank, 0.03); P.seg([0.96, 0.06, h], [0.96, 0.94, h], plank, 0.03) }
        for (const u of [0.06, 0.94]) P.seg([u, 0.06, 0], [u, 0.06, 0.75], pole, 0.04)
        for (const h of [0.3, 0.64]) P.seg([0.04, 0.06, h], [0.96, 0.06, h], plank, 0.04)
        P.seg([0.08, 0.06, 0.05], [0.92, 0.06, 0.62], shade(plank, -0.1), 0.025)
        P.flat([[0.38, 0.05, 0.1], [0.62, 0.05, 0.1], [0.62, 0.05, 0.24], [0.38, 0.05, 0.24]], c.accent)
      })
      return { canvas: cv, w: W, h: H, pad }
    })
  }
  // Свои пиксели (px из темы или game.add): Golem.px в палитре стиля, обводка краской стиля, увеличение ближайшим
  // соседом целым шагом до ширины fit (не больше maxH в высоту).
  function pxArt(px, fit, maxH) {
    const W = px.w + 2, H = px.h + 2, g = G()
    let base = null
    if (g.px && g.px.ready) { try { base = g.px.draw(W, H, (p) => p.sprite(px.rows, px.pal, 1, 1), { style: T.style }) } catch (_) { base = null } }
    if (!base || typeof base.getContext !== 'function') {
      base = canvas(W, H)
      const x = base.getContext('2d')
      px.rows.forEach((r, y) => { for (let i = 0; i < px.w; i++) if (r[i] !== '.') { x.fillStyle = px.pal[r[i]]; x.fillRect(i + 1, y + 1, 1, 1) } })
    }
    if (st !== 'minimal' && st !== 'neon') {
      const x = base.getContext('2d'), img = x.getImageData(0, 0, W, H), d = img.data, out = new Uint8ClampedArray(d)
      const n = parseInt(ink.replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      const on = (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && d[(Y * W + X) * 4 + 3] > 40
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        const i = (Y * W + X) * 4
        if (d[i + 3] > 40 || !(on(X - 1, Y) || on(X + 1, Y) || on(X, Y - 1) || on(X, Y + 1))) continue
        out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = 255
      }
      img.data.set(out); x.putImageData(img, 0, 0)
    }
    let k = Math.max(1, Math.floor(fit / W))
    if (maxH) k = Math.max(1, Math.min(k, Math.floor(maxH / H)))
    if (W > fit * 1.3) k = fit / W
    const cv = canvas(W * k, H * k), x = cv.getContext('2d')
    x.imageSmoothingEnabled = false
    if (st === 'neon') { x.shadowColor = px.main || '#ffffff'; x.shadowBlur = Math.max(2, W * k * 0.08) }
    x.drawImage(base, 0, 0, W * k, H * k)
    return { canvas: cv, w: cv.width, h: cv.height, pad: 0, spin: null, smoke: [], glow: null, px: true }
  }
  // Детали L.model (3D) в 2D для game.add: силуэт спереди (x вправо, y вверх, z вглубь).
  function partsArt(parts) {
    let x0 = 1e9, x1 = -1e9, y1 = 0
    for (const [, , s, p] of parts) { x0 = Math.min(x0, p[0] - s[0]); x1 = Math.max(x1, p[0] + s[0]); y1 = Math.max(y1, p[1] + s[1] + Math.max(0, p[2])) }
    const span = Math.max(1, x1 - x0, y1 / 1.6), U = (CELL * 0.9) / span, W = Math.ceil((x1 - x0) * U) + 4, H = Math.ceil(y1 * U) + 4
    const cv = paint(W, H, (x, b, k) => {
      const X = (v) => (2 + (v - x0) * U) * k, Y = (v) => (H - 2 - v * U) * k
      for (const [shape, col, s, p] of parts.slice().sort((a, q) => q[3][2] - a[3][2])) {
        const cx = X(p[0]), cy = Y(p[1] - p[2] * 0.4), rx = s[0] * U * k, ry = s[1] * U * k
        const f = (q) => {
          q.beginPath()
          if (shape === 'cone') { q.moveTo(cx, cy - ry); q.lineTo(cx + rx, cy + ry); q.lineTo(cx - rx, cy + ry) } else if (shape === 'box' || shape === 'flat' || shape === 'cyl' || shape === 'hex') q.rect(cx - rx, cy - ry, rx * 2, ry * 2)
          else if (shape === 'dome' || shape === 'half') { q.ellipse(cx, cy, rx, ry, 0, Math.PI, 0); q.lineTo(cx - rx, cy) } else q.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, 7)
          q.closePath()
        }
        f.box = [cx - rx, cy - ry, cx + rx, cy + ry]
        b.body(f, col)
      }
    })
    return { canvas: cv, w: cv.width, h: cv.height, pad: 0 }
  }
  // Миниатюра для меню (без Phaser): рисунок в квадрат px с фоном.
  function thumb(def, px, road) {
    const out = canvas(px, px), x = out.getContext('2d')
    x.fillStyle = '#2a2f45'; x.fillRect(0, 0, px, px)
    const a = road || building(def), k = Math.min((px * 0.86) / a.w, (px * 0.9) / a.h)
    x.imageSmoothingEnabled = !pix
    x.drawImage(a.canvas, (px - a.w * k) / 2, px - a.h * k - px * 0.05, a.w * k, a.h * k)
    return out.toDataURL('image/png')
  }
  return { CELL, pix, st, c, ink, building, scaffold, pxArt, partsArt, thumb, paint, small }
}
