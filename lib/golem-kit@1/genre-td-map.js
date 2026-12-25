/*
 * genre-td-map.js: карта движка «защита башнями» по зерну и форме темы. Сетка W x H клеток, 1-3 дороги от входов
 * к базе (развилки и слияния), клетки под башни вдоль дороги (до двух клеток от неё), украшения на дальних клетках.
 * Свой путь темы (точки [x, y]) соединяется отрезками по клеткам. Без three и DOM.
 *
 *   const M = buildMap(T.map)   // { W, H, cell, paths: [{ cells, pts, len }], entries, base, decor, fly(i) }
 *   cell[x + y * W]: 0 пусто, 1 дорога, 2 место под башню, 3 украшение, 4 база
 */
import { rngOf } from './genre-td-data.js'

export const FREE = 0, ROAD = 1, PLOT = 2, DECOR = 3, BASE = 4
const ri = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1))

// Точки -> клетки дороги: отрезки по горизонтали, затем по вертикали (vfirst: наоборот).
export function connect(points, vfirst = false) {
  const out = []
  const push = (x, y) => { const l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== y) out.push([x, y]) }
  push(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) {
    let [x, y] = out[out.length - 1]
    const [tx, ty] = points[i]
    const h = () => { while (x !== tx) { x += Math.sign(tx - x); push(x, y) } }
    const v = () => { while (y !== ty) { y += Math.sign(ty - y); push(x, y) } }
    if (vfirst) { v(); h() } else { h(); v() }
  }
  return out
}

// Извилистая дорога слева направо: опорные точки с шагом 2-4 клетки, перепад по высоте не меньше 2, в полосе
// строк [lo, hi]; в конце по столбцу xe к строке базы y1 и вправо к краю.
function wind(rnd, W, H, y0, y1, lo = 1, hi = H - 2, xe = W - 2) {
  const pts = [[0, y0]]
  let x = 0, y = y0
  while (x < xe - 4) {
    x = Math.min(xe - 2, x + ri(rnd, 2, 4))
    let ny = y, k = 0
    while (Math.abs(ny - y) < 2 && k++ < 20) ny = ri(rnd, lo, hi)
    pts.push([x, y]); pts.push([x, ny]); y = ny
  }
  pts.push([xe, y]); pts.push([xe, y1]); pts.push([W - 1, y1])
  return connect(pts)
}
function snake(rnd, W, H) {
  const gap = H >= 12 ? 3 : 3, rows = []
  for (let y = 1; y <= H - 2; y += gap) rows.push(y)
  const m1 = ri(rnd, 1, 2), m2 = ri(rnd, 1, 2), pts = [[0, rows[0]]]
  rows.forEach((y, i) => {
    const right = i % 2 === 0, last = i === rows.length - 1
    const x = last ? (right ? W - 1 : 0) : right ? W - 1 - m1 : m2
    pts.push([pts[pts.length - 1][0], y]); pts.push([x, y])
  })
  return connect(pts, true)
}
function zigzag(rnd, W, H) {
  const pts = [[0, ri(rnd, 1, 2)]]
  let x = 0, up = true
  while (x < W - 4) {
    x = Math.min(W - 2, x + ri(rnd, 2, 3))
    const y = up ? ri(rnd, H - 3, H - 2) : ri(rnd, 1, 2)
    pts.push([x, pts[pts.length - 1][1]]); pts.push([x, y]); up = !up
  }
  const y = pts[pts.length - 1][1]
  pts.push([W - 1, y])
  return connect(pts)
}
function spiral(rnd, W, H) {
  const pts = [[0, 1]]
  let l = 1, t = 1, r = W - 2, b = H - 2, x = 0, y = 1
  const go = (nx, ny) => { x = nx; y = ny; pts.push([x, y]) }
  for (let k = 0; k < 8; k++) {
    if (r - l < 3 || b - t < 3) break
    go(r, y); go(r, b); go(l, b)
    t += 3; if (b - t < 1) break
    go(l, t); l += 3; r -= 3; b -= 3
  }
  if (x < W / 2 - 1) go(Math.floor(W / 2), y)
  return connect(pts)
}

// Клетки дороги -> опорные точки центров клеток (углы) и длина пути.
export function polyline(cells) {
  const pts = [[cells[0][0] + 0.5, cells[0][1] + 0.5]]
  for (let i = 1; i < cells.length - 1; i++) {
    const [ax, ay] = cells[i - 1], [bx, by] = cells[i], [cx, cy] = cells[i + 1]
    if (bx - ax !== cx - bx || by - ay !== cy - by) pts.push([bx + 0.5, by + 0.5])
  }
  const l = cells[cells.length - 1]
  pts.push([l[0] + 0.5, l[1] + 0.5])
  // Вход за краем карты: враги выходят из-за края, а не появляются на клетке.
  const [x0, y0] = pts[0], [x1, y1] = pts[1]
  const d = Math.hypot(x1 - x0, y1 - y0) || 1
  pts[0] = [x0 - (x1 - x0) / d * 0.9, y0 - (y1 - y0) / d * 0.9]
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, cum, len: cum[cum.length - 1] }
}
// Точка на пути на расстоянии d: { x, y, dx, dy } (направление движения), seg — подсказка отрезка.
export function along(p, d, out = {}) {
  const { pts, cum } = p
  let i = out.seg || 1
  if (i >= pts.length || cum[i - 1] > d) i = 1
  while (i < pts.length - 1 && cum[i] < d) i++
  const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, t = Math.max(0, Math.min(1, (d - cum[i - 1]) / L))
  out.x = a[0] + (b[0] - a[0]) * t; out.y = a[1] + (b[1] - a[1]) * t
  out.dx = (b[0] - a[0]) / L; out.dy = (b[1] - a[1]) / L; out.seg = i
  return out
}

export function buildMap(m) {
  const [W, H] = m.size, rnd = rngOf(m.seed * 7919 + 13)
  let roads
  if (m.custom) roads = m.custom.map((p) => connect(p))
  else {
    const yb = ri(rnd, 2, H - 3)
    switch (m.shape) {
      case 'snake': roads = [snake(rnd, W, H)]; break
      case 'zigzag': roads = [zigzag(rnd, W, H)]; break
      case 'spiral': roads = [spiral(rnd, W, H)]; break
      // Несколько дорог в своих полосах строк, сходятся в столбце xe на строке базы: без полос в две клетки.
      case 'fork': case 'two': case 'three': {
        const mid = Math.floor(H / 2), xe = W - 3, y0 = m.shape === 'fork' ? mid : null
        const top = wind(rnd, W, H, y0 == null ? ri(rnd, 1, mid - 2) : y0, mid, 1, mid - 2, xe)
        const bot = wind(rnd, W, H, y0 == null ? ri(rnd, mid + 2, H - 2) : y0, mid, mid + 2, H - 2, xe)
        roads = [top, bot]
        if (m.shape === 'three') roads.push(connect([[0, mid], [W - 1, mid]]))
        break
      }
      default: roads = [wind(rnd, W, H, ri(rnd, 1, H - 2), yb)]
    }
  }
  // Все дороги ведут в одну базу: у своих путей база — конец первого, остальные дотягиваются до неё.
  const base = roads[0][roads[0].length - 1]
  for (let i = 1; i < roads.length; i++) { const l = roads[i][roads[i].length - 1]; if (l[0] !== base[0] || l[1] !== base[1]) roads[i] = roads[i].concat(connect([l, base]).slice(1)) }
  const cell = new Uint8Array(W * H)
  for (const r of roads) for (const [x, y] of r) cell[x + y * W] = ROAD
  cell[base[0] + base[1] * W] = BASE
  // Места под башни: до двух клеток от дороги (по Чебышёву), кроме клеток рядом с базой и входом.
  const near = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < W && b < H && cell[a + b * W] === ROAD) return true } return false }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = x + y * W
    if (cell[k] !== FREE) continue
    if (Math.abs(x - base[0]) <= 1 && Math.abs(y - base[1]) <= 1) continue
    if (near(x, y, 2)) cell[k] = PLOT
  }
  const decor = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = x + y * W
    if (cell[k] === FREE && rnd() < 0.42) { cell[k] = DECOR; decor.push({ x, y, v: rnd() }) }
  }
  const paths = roads.map((cells) => Object.assign({ cells }, polyline(cells)))
  const entries = roads.map((r) => r[0])
  // Летающие: прямо от входа к базе.
  const fly = (i) => { const p = paths[i % paths.length].pts[0]; return polylineOf([p, [base[0] + 0.5, base[1] + 0.5]]) }
  const plots = []
  for (let k = 0; k < W * H; k++) if (cell[k] === PLOT) plots.push(k)
  return { W, H, cell, paths, entries, base, decor, fly, plots }
}
function polylineOf(pts) {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, cum, len: cum[cum.length - 1] }
}
