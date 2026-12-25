/*
 * genre-td-road.js: форма дороги «защиты башнями» без three и DOM (общая для 3D и 2D видов и тестов). Дима 28.11.2026:
 * «дизайн дороги улучшить» — вместо квадратов-плиток сплошная лента по пути со скруглёнными поворотами.
 *
 *   roundPath(pts, r, n)        // ломаная пути (центры клеток) -> гладкая: углы срезаны дугой (квадратичная кривая)
 *   ribbon(line, half)          // точки краёв ленты: [{ x, y, lx, ly, rx, ry, d }] (d — путь от начала, для узора)
 *   distToPaths(paths, x, y)    // расстояние от точки до ближайшей дороги (в клетках)
 *   scatter(M, n, seed, ok)     // n точек на свободной земле карты (не дорога, не площадка, не база): [{ x, y, v }]
 */
export function roundPath(pts, r = 0.5, n = 6) {
  if (!pts || pts.length < 3) return (pts || []).map((p) => [p[0], p[1]])
  const out = [[pts[0][0], pts[0][1]]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1]
    const l1 = Math.hypot(bx - ax, by - ay) || 1, l2 = Math.hypot(cx - bx, cy - by) || 1
    const d1x = (bx - ax) / l1, d1y = (by - ay) / l1, d2x = (cx - bx) / l2, d2y = (cy - by) / l2
    if (Math.abs(d1x * d2y - d1y * d2x) < 1e-6) { out.push([bx, by]); continue }
    const cut = Math.min(r, l1 / 2, l2 / 2)
    const p1x = bx - d1x * cut, p1y = by - d1y * cut, p2x = bx + d2x * cut, p2y = by + d2y * cut
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t
      out.push([u * u * p1x + 2 * u * t * bx + t * t * p2x, u * u * p1y + 2 * u * t * by + t * t * p2y])
    }
  }
  const l = pts[pts.length - 1]
  out.push([l[0], l[1]])
  return out
}

export function ribbon(line, half) {
  const out = []
  let d = 0
  for (let i = 0; i < line.length; i++) {
    const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    let tx = b[0] - a[0], ty = b[1] - a[1]
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl; ty /= tl
    // На повороте лента не сужается: ширина делится на косинус половины угла (не больше 1,6 раза).
    let k = 1
    if (i > 0 && i < line.length - 1) {
      const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1], ul = Math.hypot(ux, uy) || 1, vl = Math.hypot(vx, vy) || 1
      const c = (ux * vx + uy * vy) / ul / vl
      k = Math.min(1.6, 1 / Math.max(0.3, Math.sqrt((1 + c) / 2)))
    }
    if (i > 0) d += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])
    const nx = -ty * half * k, ny = tx * half * k
    out.push({ x: p[0], y: p[1], lx: p[0] + nx, ly: p[1] + ny, rx: p[0] - nx, ry: p[1] - ny, d })
  }
  return out
}

function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2))
  return Math.hypot(px - ax - vx * t, py - ay - vy * t)
}
export function distToPaths(paths, x, y) {
  let best = Infinity
  for (const p of paths) for (let i = 1; i < p.pts.length; i++) best = Math.min(best, segDist(x, y, p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]))
  return best
}

// Свободная земля: клетка не дорога, не площадка и не база, и до дороги не ближе minRoad клетки.
export function scatter(M, n, seed = 7, ok = null, minRoad = 0.62) {
  let s = (seed * 9301 + 49297) % 233280 || 1
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const out = []
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const x = rnd() * M.W, y = rnd() * M.H, c = M.cell[Math.floor(x) + Math.floor(y) * M.W]
    if (c === 1 || c === 4) continue
    if (c === 2) { const fx = x % 1, fy = y % 1; if (fx > 0.06 && fx < 0.94 && fy > 0.06 && fy < 0.94) continue }
    if (distToPaths(M.paths, x, y) < minRoad) continue
    const v = rnd()
    if (ok && !ok(x, y, v)) continue
    out.push({ x, y, v })
  }
  return out
}
