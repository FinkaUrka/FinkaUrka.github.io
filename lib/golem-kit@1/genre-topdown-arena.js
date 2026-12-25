/*
 * genre-topdown-arena.js: план арены движка genre-topdown.js без three и DOM.
 * Вид (T.arena.kind): open площадь с укрытиями, streets кварталы и улицы, yard двор за стеной с воротами,
 * rooms комнаты с дверями (палуба), bridge мост над пропастью. Цель exit делит уровень на зоны (секции подряд
 * по x, между ними стена с проходом, последний проход заперт дверью), escort ведёт груз через две секции.
 * Стены { x, z, w, d }: центр и полуразмеры; house: квартал улиц, low: пропасть (не пускает, выстрелы над ней
 * летят), door: дверь выхода. makeNav: сетка 1 м и поле расстояний (BFS) для обхода стен врагами и ботом.
 * Город (kind 'city'): план в genre-topdown-city-plan.js, сетка обхода та же.
 */
import { cityLayout } from './genre-topdown-city-plan.js'

export function rngOf(seed) {
  let a = seed >>> 0 || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const WALL = 0.5, GAP = 1.8
const box = (x0, z0, x1, z1, o) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0) / 2, d: Math.abs(z1 - z0) / 2, ...o })
// Стена по линии вдоль x или z с проходами шириной 2·GAP (gaps: середины проходов, запоминаются в out.gaps).
function line(out, x0, z0, x1, z1, gaps) {
  const vert = x0 === x1, a1 = vert ? z1 : x1
  let a = vert ? z0 : x0
  for (const g of gaps) out.gaps.push(vert ? [x0, g] : [g, z0])
  for (const g of [...gaps, a1 + GAP]) {
    const b = Math.min(a1, g - GAP)
    if (b - a > 0.3) out.push(vert ? box(x0 - WALL, a, x0 + WALL, b) : box(a, z0 - WALL, b, z0 + WALL))
    a = g + GAP
  }
}
// Узор секции (центр cx, полуширина hs, полуглубина D): стены в список B.
const SECTION = {
  open() {},
  streets(B, cx, hs, D) { const m = 2.2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.push(box(cx + sx * m, sz * m, cx + sx * (hs - m), sz * (D - m), { house: true })) },
  yard(B, cx, hs, D) {
    const rw = hs * 0.58, rd = D * 0.62
    for (const s of [-1, 1]) { line(B, cx - rw - WALL, s * rd, cx + rw + WALL, s * rd, [cx]); line(B, cx + s * rw, -rd, cx + s * rw, rd, [0]) }
  },
  rooms(B, cx, hs, D) { const p = hs / 3; for (const s of [-1, 1]) line(B, cx + s * p, -D, cx + s * p, D, [-D / 2, D / 2]); line(B, cx - hs, 0, cx + hs, 0, [cx - 2 * p, cx, cx + 2 * p]) },
  bridge(B, cx, hs, D) { const bx = hs * 0.42; B.push(box(cx - bx, -D, cx + bx, -2.6, { low: true }), box(cx - bx, 2.6, cx + bx, D, { low: true })) },
}
// Где герой держится в секции (дом бота) и радиус круга бота вокруг него.
const HOME = { open: [0, 0, 6], streets: [0, 0, 2.2], yard: [0, 0, 3.5], rooms: [0, 0.5, 3], bridge: [-0.7, 0, 3] }
const COVER_SPOTS = [[-0.5, -0.45], [0.5, 0.45], [-0.55, 0.5], [0.55, -0.5], [0, -0.62], [0, 0.66], [-0.82, -0.05], [0.82, 0.05]]
const BARREL_SPOTS = [[-0.27, -0.72], [0.3, 0.74], [-0.78, 0.32], [0.76, -0.3], [-0.3, 0.25], [0.3, -0.22], [0.12, -0.85], [-0.12, 0.88]]

// Отрезок (ax, az)-(bx, bz) и прямоугольник b, раздутый на pad: доля пути до входа (0..1) или -1.
export function segBox(ax, az, bx, bz, b, pad) {
  const dx = bx - ax, dz = bz - az, hx = b.w + pad, hz = b.d + pad
  let t0 = 0, t1 = 1
  if (Math.abs(dx) < 1e-9) { if (Math.abs(ax - b.x) > hx) return -1 } else {
    let u = (b.x - hx - ax) / dx, v = (b.x + hx - ax) / dx
    if (u > v) { const s = u; u = v; v = s }
    t0 = Math.max(t0, u); t1 = Math.min(t1, v)
  }
  if (Math.abs(dz) < 1e-9) { if (Math.abs(az - b.z) > hz) return -1 } else {
    let u = (b.z - hz - az) / dz, v = (b.z + hz - az) / dz
    if (u > v) { const s = u; u = v; v = s }
    t0 = Math.max(t0, u); t1 = Math.min(t1, v)
  }
  return t0 <= t1 ? t0 : -1
}
// Расстояние от точки до прямоугольника (0 внутри).
export const boxDist = (x, z, b) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w), Math.max(0, Math.abs(z - b.z) - b.d))

// Расстановка арены по зерну и цели темы. Одна на все забеги (вид строит её один раз).
export function arenaLayout(T) {
  if (T.arena.kind === 'city' && T.city) return cityLayout(T, { rngOf, makeNav })
  const kind = T.arena.kind || 'open', goal = T.objective ? T.objective.type : 'waves', R = rngOf(T.seed * 31 + 7)
  const n = goal === 'exit' ? T.objective.zones : goal === 'escort' ? 3 : 1
  const hs = goal === 'escort' ? Math.round(T.arena.w * 0.8) : T.arena.w, W = hs * n, D = T.arena.d
  const L = { kind, n, hs, w: W, d: D, blocks: [], covers: [], barrels: [], gates: [], links: [], door: null, path: null }
  L.blocks.gaps = []
  const cxOf = (i) => -W + hs * (2 * i + 1)
  if (kind === 'open' && n === 1) {
    // Площадь как в первой версии движка: тот же порядок случайных чисел, те же ворота.
    const { w, d } = T.arena
    L.covers = COVER_SPOTS.slice(0, T.arena.covers).map(([x, z]) => ({ x: x * w + (R() - 0.5) * 2, z: z * d + (R() - 0.5) * 1.5, r: 1 + R() * 0.3 }))
    L.barrels = BARREL_SPOTS.slice(0, T.arena.barrels).map(([x, z]) => ({ x: x * w + (R() - 0.5), z: z * d + (R() - 0.5) }))
    L.gates = [{ x: 0, z: -d }, { x: -w, z: 0 }, { x: w, z: 0 }, { x: 0, z: d }, { x: -w * 0.62, z: -d }, { x: w * 0.62, z: d }]
  } else {
    for (let i = 0; i < n; i++) SECTION[kind](L.blocks, cxOf(i), hs, D)
    // Стены между зонами exit с проходом; последний проход заперт дверью. Путь груза без стен между секциями.
    for (let i = 0; goal === 'exit' && i < n - 1; i++) {
      const bx = -W + hs * 2 * (i + 1), gz = kind === 'rooms' ? (i % 2 ? -D / 2 : D / 2) : [0, 0.45, -0.45][i % 3] * D
      line(L.blocks, bx, -D, bx, D, [gz])
      L.links.push([bx, gz])
      if (i === n - 2) { L.door = box(bx - WALL, gz - GAP, bx + WALL, gz + GAP, { door: true }); L.blocks.push(L.door) }
    }
  }
  const nav0 = makeNav(L)
  const near = (x, z) => nav0.near(x, z)
  const h = HOME[kind], ez = kind === 'rooms' ? D / 2 : 0
  L.home = kind === 'open' && n === 1 ? [0, 0] : near(cxOf(0) + h[0] * hs, h[1] * D); L.ring = h[2]
  if (goal === 'escort') {
    const a = near(-W + 3, ez), b = near(W - 3, ez)
    L.path = pathOf(L, a, b)
    L.home = L.path[0]; L.ring = 2.5
    L.start = near(L.path[0][0] + 1.6, L.path[0][1] + 1.8)
  } else if (goal === 'exit') {
    L.start = near(-W + 2.5, ez); L.home = L.start; L.ring = 1
    L.exit = near(W - 2.5, ez)
    const gz = L.links[L.links.length - 1][1], kx = cxOf(n - 2) + (kind === 'bridge' ? -0.7 * hs : 0)
    L.key = near(kx, (gz > 0 ? -1 : 1) * (D - 2.5))
  } else if (goal === 'defend') {
    L.obj = near(L.home[0], L.home[1] - 0.5)
    L.start = near(L.obj[0], L.obj[1] + 2.8)
  } else L.start = kind === 'open' && n === 1 ? [0, 2] : near(L.home[0], L.home[1] + 2)
  if (!(kind === 'open' && n === 1)) {
    // Ворота врагов по краю каждой секции, где за краем свободно; у моста только с дальнего берега.
    const cand = []
    for (let i = 0; i < n; i++) for (const gx of [-0.55, 0, 0.55]) for (const gz of [-D, D]) cand.push({ x: cxOf(i) + gx * hs, z: gz })
    for (const s of [-1, 1]) for (const gz of [0, -0.5, 0.5]) cand.push({ x: s * W, z: gz * D })
    L.gates = cand.filter((g) => {
      const ix = g.x - Math.sign(g.x) * (Math.abs(g.x) === W ? 1.2 : 0), iz = g.z - Math.sign(g.z) * (Math.abs(g.z) === D ? 1.2 : 0)
      if (!nav0.free(ix, iz)) return false
      if (kind === 'bridge' && n === 1 && g.x < hs * 0.42) return false
      return Math.hypot(g.x - L.start[0], g.z - L.start[1]) > 9
    })
    // Укрытия и бочки по секциям: не на стенах, не у старта, целей, ворот и пути груза.
    const marks = [L.start, L.home, L.obj, L.key, L.exit, ...L.blocks.gaps, ...L.gates.map((g) => [g.x, g.z])].filter(Boolean)
    const fits = (x, z, r) => Math.abs(x) < W - r - 1 && Math.abs(z) < D - r - 1 && L.blocks.every((b) => boxDist(x, z, b) > r + 1.3) &&
      marks.every((m) => Math.hypot(m[0] - x, m[1] - z) > r + 2.6) && !(L.path && L.path.some((p, i) => i && segDist(x, z, L.path[i - 1], p) < r + 2))
    for (let i = 0; i < n; i++) {
      const cx = cxOf(i)
      for (const [x, z] of COVER_SPOTS.slice(0, T.arena.covers)) { const c = { x: cx + x * hs + (R() - 0.5) * 2, z: z * D + (R() - 0.5) * 1.5, r: 1 + R() * 0.3 }; if (fits(c.x, c.z, c.r)) L.covers.push(c) }
      for (const [x, z] of BARREL_SPOTS.slice(0, T.arena.barrels)) { const b = { x: cx + x * hs + (R() - 0.5), z: z * D + (R() - 0.5) }; if (fits(b.x, b.z, 0.6) && L.covers.every((c) => Math.hypot(c.x - b.x, c.z - b.z) > c.r + 1.5)) L.barrels.push(b) }
    }
    // Укрытия не отрезают цели и ворота: иначе без укрытий.
    const nav = makeNav(L)
    nav.build(true)
    const f = nav.field(L.start[0], L.start[1])
    if ([L.home, L.obj, L.key, L.exit, ...(L.path || []), ...L.gates.map((g) => [g.x - Math.sign(g.x) * (Math.abs(g.x) === W ? 1.2 : 0), g.z - Math.sign(g.z) * (Math.abs(g.z) === D ? 1.2 : 0)])].some((p) => p && nav.dist(f, ...nav.near(p[0], p[1])) < 0)) L.covers = []
  }
  return L
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) }
// Путь груза: по сетке с запасом на ширину груза, потом спрямление (дальняя видимая точка).
function pathOf(L, a, b) {
  const nav = makeNav({ ...L, covers: [] }, 1.2), f = nav.field(b[0], b[1])
  let p = nav.near(a[0], a[1])
  const pts = [p]
  for (let i = 0; i < 600 && nav.dist(f, p[0], p[1]) > 0; i++) { const q = nav.next(f, p[0], p[1], 1); if (!q || (q[0] === p[0] && q[1] === p[1])) break; pts.push(q); p = q }
  const clear = (u, v) => L.blocks.every((bk) => segBox(u[0], u[1], v[0], v[1], bk, 1.1) < 0)
  const out = [pts[0]]
  for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j }
  return out
}

const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIR8 = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]]
// Сетка обхода: клетка 1 м занята, если до стены (или укрытия) меньше pad. build(open): дверь открыта или нет.
export function makeNav(L, pad = 0.5) {
  const W = L.w, D = L.d, nx = Math.round(W * 2), nz = Math.round(D * 2), N = nx * nz, solid = new Uint8Array(N)
  const at = (x, z) => { const i = Math.floor(x + W), j = Math.floor(z + D); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i }
  const px = (k) => -W + (k % nx) + 0.5, pz = (k) => -D + Math.floor(k / nx) + 0.5
  function build(open) {
    for (let k = 0; k < N; k++) {
      const x = px(k), z = pz(k)
      solid[k] = L.blocks.some((b) => !(b.door && open) && Math.abs(x - b.x) < b.w + pad && Math.abs(z - b.z) < b.d + pad) || L.covers.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + pad) ? 1 : 0
    }
  }
  build(false)
  // Ближайшая свободная клетка: кольцами до 12 клеток.
  function nearK(x, z) {
    const k0 = at(Math.max(-W + 0.5, Math.min(W - 0.5, x)), Math.max(-D + 0.5, Math.min(D - 0.5, z)))
    if (!solid[k0]) return k0
    const i0 = k0 % nx, j0 = (k0 - i0) / nx
    for (let r = 1; r < 13; r++) {
      let best = -1, bd = 1e9
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= nx || j >= nz || solid[j * nx + i]) continue
        const dd = (i - i0) ** 2 + (j - j0) ** 2
        if (dd < bd) { bd = dd; best = j * nx + i }
      }
      if (best >= 0) return best
    }
    return -1
  }
  // Поле расстояний до (tx, tz) по четырём соседям: -1 там, куда не дойти.
  function field(tx, tz) {
    const f = new Int16Array(N).fill(-1), q = new Int32Array(N), k0 = nearK(tx, tz)
    if (k0 < 0) return f
    let h = 0, t = 0
    f[k0] = 0; q[t++] = k0
    while (h < t) {
      const k = q[h++], i = k % nx, j = (k - i) / nx
      for (const [di, dj] of DIR4) {
        const a = i + di, b = j + dj
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue
        const m = b * nx + a
        if (!solid[m] && f[m] < 0) { f[m] = f[k] + 1; q[t++] = m }
      }
    }
    return f
  }
  // Шаг по полю из (x, z): steps клеток вниз по расстоянию (8 направлений, углы стен не срезаем).
  function next(f, x, z, steps = 3) {
    let k = at(x, z)
    if (k < 0 || f[k] < 0) k = nearK(x, z)
    if (k < 0 || f[k] < 0) return null
    for (let s = 0; s < steps && f[k] > 0; s++) {
      const i = k % nx, j = (k - i) / nx
      let best = k
      for (const [di, dj] of DIR8) {
        const a = i + di, b = j + dj
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue
        const m = b * nx + a
        if (f[m] < 0 || f[m] >= f[best] || (di && dj && (solid[j * nx + a] || solid[b * nx + i]))) continue
        best = m
      }
      if (best === k) break
      k = best
    }
    return [px(k), pz(k)]
  }
  return {
    nx, nz, solid, build, field, next,
    free: (x, z) => { const k = at(x, z); return k >= 0 && !solid[k] },
    near: (x, z) => { const k = nearK(x, z); return k < 0 ? [x, z] : [px(k), pz(k)] },
    dist: (f, x, z) => { const k = at(x, z); return k < 0 ? -1 : f[k] },
  }
}
