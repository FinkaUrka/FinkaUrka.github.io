/*
 * genre-behind-track.js: трасса гонки движка genre-behind.js из темы и зерна. Без three и DOM (тесты на node).
 *
 *   const tr = makeTrack(T)   // T из normalizeTheme (genre-behind-theme.js), режим race
 *   tr.pts[i] = { x, y, z, s, tx, tz, rx, rz, k }: точки осевой линии через 1 единицу, касательная,
 *   вправо от хода и кривизна; tr.at(s) точка на любом s, tr.near(x, z, hint) ближайшая точка, s и смещение
 *   вбок; tr.heightAt(s) высота полотна с трамплинами; tr.ramps, tr.pads, tr.items, tr.obstacles, tr.gates.
 *
 * Форма: замкнутая кривая Катмулла-Рома через точки по кругу (радиус по форме темы: овал, кольцо с шиканой,
 * змейка, треугольник, случайная), без самопересечений (проверка и повтор с меньшим разбросом). Подъёмы
 * плавные волны высоты, трамплин на прямой: подъём и обрыв (машина летит), ускорители и бонусы на прямых.
 * Приёмы трассы из кусков (прямые, повороты, подъёмы) по образцу Kenney Starter Kit Racing (MIT, (c) 2023
 * Kenney, полный текст в genre-behind.js): у нас та же трасса склеена одной лентой по кривой.
 */
import { rng } from './look3d-base.js'

const STEP = 1
const TAU = Math.PI * 2
export const SHOULDER = 3.2 // обочина за краем полотна до стенки
export const RAMP = { len: 10, top: 2.3 } // трамплин: длина подъёма и высота кромки

// Радиус формы по углу (без разброса): во сколько раз от базового.
function shapeRadius(shape, a, ph) {
  if (shape === 'oval') { const A = 1.45, B = 0.74; return (A * B) / Math.hypot(B * Math.cos(a), A * Math.sin(a)) }
  if (shape === 'circuit') { const p = 4, A = 1.32, B = 0.86; return Math.pow(Math.pow(Math.abs(Math.cos(a)) / A, p) + Math.pow(Math.abs(Math.sin(a)) / B, p), -1 / p) }
  if (shape === 'snake') return 1 + 0.3 * Math.sin(3 * a + ph)
  if (shape === 'triangle') return 1 + 0.2 * Math.cos(3 * a + ph)
  return 1
}

// Замкнутый сплайн Катмулла-Рома через точки [x, z], густо.
function spline(cp, per) {
  const n = cp.length, out = []
  for (let i = 0; i < n; i++) {
    const p0 = cp[(i - 1 + n) % n], p1 = cp[i], p2 = cp[(i + 1) % n], p3 = cp[(i + 2) % n]
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  return out
}
// Перешаг на равные отрезки STEP.
function resample(raw) {
  const out = [raw[0]]
  let carry = 0
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    let t = STEP - carry
    while (t <= d) { const u = t / d; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); t += STEP }
    carry = d - (t - STEP)
  }
  if (Math.hypot(out[out.length - 1][0] - out[0][0], out[out.length - 1][1] - out[0][1]) < STEP * 0.5) out.pop()
  return out
}
// Самопересечение: точки трассы, далёкие по ходу, ближе ширины с обочинами.
function crosses(p, gap) {
  const n = p.length, g2 = gap * gap
  for (let i = 0; i < n; i += 2) for (let j = i + 2; j < n; j += 2) {
    const along = Math.min(j - i, n - (j - i))
    if (along < gap * 2.2) continue
    const dx = p[i][0] - p[j][0], dz = p[i][1] - p[j][1]
    if (dx * dx + dz * dz < g2) return true
  }
  return false
}

export function makeTrack(T, seedIn) {
  const tr0 = T.track
  const half = tr0.width / 2, wall = half + SHOULDER
  const R = 54 * tr0.size
  let pts2 = null
  for (let attempt = 0; attempt < 8 && !pts2; attempt++) {
    const r = rng((seedIn || T.seed) * 131 + attempt * 977)
    const shape = attempt >= 6 ? 'oval' : tr0.shape
    const jit = (shape === 'wild' ? 0.24 : shape === 'oval' ? 0.04 : 0.08) * (1 - attempt * 0.12)
    const n = shape === 'wild' ? 12 : 14, ph = r() * TAU, spin = r() * TAU
    const cp = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (r() - 0.5) * 0.12
      let k = shapeRadius(shape, a, ph) * (1 + (r() - 0.5) * 2 * jit)
      // Шикана кольца: одна точка внутрь.
      if (shape === 'circuit' && i === Math.floor(n * 0.35)) k *= 0.78
      // Ход по часовой стрелке при взгляде сверху: угол убывает.
      const b = -a + spin
      cp.push([Math.cos(b) * R * k, Math.sin(b) * R * k])
    }
    const p = resample(spline(cp, 24))
    if (!crosses(p, wall * 2 + 3)) pts2 = p
  }
  const n = pts2.length, L = n * STEP
  // Старт на самой прямой части: точки трассы сдвигаются, чтобы s = 0 был серединой прямой.
  const curvAt = (i) => {
    const a = pts2[(i - 3 + n) % n], b = pts2[i], c = pts2[(i + 3) % n]
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0])
    return Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) / 3
  }
  const curv = pts2.map((_, i) => curvAt(i))
  let best = 0, bestV = Infinity
  for (let i = 0; i < n; i++) { let v = 0; for (let k = -25; k <= 25; k++) v += curv[(i + k + n) % n]; if (v < bestV) { bestV = v; best = i } }
  const p2 = pts2.slice(best).concat(pts2.slice(0, best)), k2 = curv.slice(best).concat(curv.slice(0, best))
  const r = rng((seedIn || T.seed) * 7 + 3)

  // Трамплины: машина летит прямо от кромки, поэтому место там, где трасса за кромкой почти не уходит вбок
  // (отклонение осевой от прямой на 24 вперёд меньше трети ширины), не у старта и не друг на друге.
  const drift = (j, len) => {
    const a = p2[j % n], b = p2[(j + 1) % n], c = p2[(j - 1 + n) % n]
    let tx = b[0] - c[0], tz = b[1] - c[1]
    const d = Math.hypot(tx, tz) || 1
    tx /= d; tz /= d
    let m = 0
    for (let k = 1; k <= len; k++) { const q = p2[(j + k) % n]; m = Math.max(m, Math.abs((q[0] - a[0]) * -tz + (q[1] - a[1]) * tx)) }
    return m
  }
  const straight = (i, back, fwd) => { for (let k = -back; k <= fwd; k++) if (k2[(i + k + n) % n] > 0.03) return false; return true }
  const ramps = []
  const cand = []
  for (let i = Math.floor(n * 0.16); i < Math.floor(n * 0.82); i += 2) {
    const lip = i + RAMP.len, dev = drift(lip, 26) + drift(i, RAMP.len) * 0.5
    if (dev < half * 0.34) cand.push([i, dev])
  }
  cand.sort((a, b) => a[1] - b[1] + (r() - 0.5) * 0.4)
  for (const [i] of cand) {
    if (ramps.length >= tr0.ramps) break
    if (ramps.some((q) => Math.abs(q.s0 - i) < 70)) continue
    ramps.push({ s0: i, s1: i + RAMP.len, top: RAMP.top })
  }
  ramps.sort((a, b) => a.s0 - b.s0)
  // Подъёмы: волны высоты, ноль у старта; трамплин поверх.
  const hk = 2 + Math.floor(r() * 2), ph = r() * TAU, H = tr0.hills * 5.5
  const hills = (s) => H * (1 - Math.cos((TAU * hk * s) / L)) * 0.5 * (0.7 + 0.3 * Math.sin((TAU * s) / L + ph))
  const rampY = (s) => {
    for (const q of ramps) if (s >= q.s0 && s < q.s1) return q.top * Math.pow((s - q.s0) / (q.s1 - q.s0), 1.6)
    return 0
  }
  const wrapS = (s) => ((s % L) + L) % L
  const heightAt = (s) => { s = wrapS(s); return hills(s) + rampY(s) }

  const pts = p2.map(([x, z], i) => {
    const a = p2[(i - 1 + n) % n], b = p2[(i + 1) % n]
    let tx = b[0] - a[0], tz = b[1] - a[1]
    const d = Math.hypot(tx, tz) || 1
    tx /= d; tz /= d
    return { x, z, y: heightAt(i * STEP), s: i * STEP, tx, tz, rx: -tz, rz: tx, k: k2[i] }
  })

  // Точка на любом s (между соседними по прямой).
  function at(s) {
    s = wrapS(s)
    const i = Math.floor(s / STEP), u = s / STEP - i, a = pts[i % n], b = pts[(i + 1) % n]
    const tx = a.tx + (b.tx - a.tx) * u, tz = a.tz + (b.tz - a.tz) * u, d = Math.hypot(tx, tz) || 1
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: heightAt(s), s, tx: tx / d, tz: tz / d, rx: -tz / d, rz: tx / d, k: a.k + (b.k - a.k) * u }
  }
  // Ближайшая точка осевой: около подсказки (прошлый индекс) или по всей трассе. s дробный, off вправо.
  function near(x, z, hint) {
    let bi = 0, bd = Infinity
    if (hint == null) { for (let i = 0; i < n; i += 2) { const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (d < bd) { bd = d; bi = i } } }
    else bi = Math.round(hint / STEP) % n
    for (let pass = 0; pass < 2; pass++) {
      const c = bi
      for (let k = -24; k <= 24; k++) { const i = (c + k + n) % n, d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (d < bd) { bd = d; bi = i } }
    }
    const p = pts[bi], dx = x - p.x, dz = z - p.z
    const along = dx * p.tx + dz * p.tz
    const s = wrapS(p.s + along)
    return { i: bi, s, off: dx * p.rx + dz * p.rz }
  }

  // Ускорители, бонусы, препятствия и ворота отметок: на прямых, не на трамплинах и не у старта.
  const busy = []
  const free = (s, len) => s > 22 && s < L - 12 && !ramps.some((q) => s > q.s0 - 12 && s < q.s1 + 30) && !busy.some((b) => Math.abs(b - s) < len)
  const pads = []
  for (let tries = 0; tries < 300 && pads.length < tr0.boosts; tries++) {
    const s = Math.floor(L * (0.1 + r() * 0.8))
    if (!free(s, 30) || !straight(s, 4, 12)) continue
    busy.push(s); pads.push({ s, off: (r() - 0.5) * (half - 2.5) * 1.4 })
  }
  const items = []
  const kinds = T.pickups && T.pickups.length ? T.pickups : []
  const rows = kinds.length ? Math.max(2, Math.round(L / 120)) : 0
  for (let tries = 0; tries < 300 && items.length < rows * 3; tries++) {
    const s = Math.floor(L * (0.08 + r() * 0.84))
    if (!free(s, 25)) continue
    busy.push(s)
    const kind = kinds[(items.length / 3) % kinds.length]
    for (const k of [-1, 0, 1]) items.push({ s, off: k * Math.min(3.2, half * 0.55), kind: kind === 'repair' && k ? 'coin' : kind })
  }
  const obstacles = []
  const nObs = Math.round((tr0.obstacles * L) / 45)
  for (let tries = 0; tries < 400 && obstacles.length < nObs; tries++) {
    const s = Math.floor(L * (0.1 + r() * 0.85))
    if (!free(s, 14)) continue
    busy.push(s)
    // Никогда во всю ширину: всегда остаётся проезд.
    const side = r() < 0.5 ? -1 : 1
    obstacles.push({ s, off: side * (1 + r() * (half - 2)), r: 0.7 })
  }
  // Отметки (режим на время): ворота через равные доли круга.
  const K = Math.max(3, Math.min(6, Math.round(L / 90)))
  const gates = Array.from({ length: K }, (_, i) => ({ s: i === K - 1 ? 0 : (L * (i + 1)) / K, n: i + 1 }))
  let minY = Infinity, maxY = -Infinity, rad = 0
  for (const p of pts) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); rad = Math.max(rad, Math.hypot(p.x, p.z)) }
  return { pts, n, L, half, wall, shoulder: SHOULDER, ramps, pads, items, obstacles, gates, at, near, heightAt, wrapS, radius: rad + wall, maxY }
}
