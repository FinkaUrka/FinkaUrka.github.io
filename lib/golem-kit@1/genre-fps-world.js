/*
 * genre-fps-world.js: мир уровня движка genre-fps.js без three и DOM: двери, столкновения, лучи, видимость, обход.
 *
 *   const W = makeWorld(lv)
 *   W.ray(ox, oy, oz, dx, dy, dz, max)   -> { t, kind: wall | crate | floor | ceil | none, n: [x, y, z] }  луч по сетке
 *   W.los(ax, ay, az, bx, by, bz)        -> true, если отрезок не закрыт стеной, дверью или ящиком
 *   W.walkLine(ax, az, bx, bz, r)        -> true, если по прямой можно пройти (ящики и стены мешают)
 *   W.field(cx, cz)                       поле расстояний к клетке (кэш), W.step(field, x, z) куда идти дальше
 *   W.collide(o, r, y, foe)               вытолкнуть круг из стен, закрытых дверей и ящиков (герой над ящиком проходит)
 *   W.floorAt(x, z, y, r)                 высота пола под кругом: 0 или верх ящика
 *   W.stepDoors(dt, actors)               двери сами открываются, когда рядом кто-то есть; запертая ждёт ключа
 * Клетки и стены из genre-fps-level.js; мир в метрах (x вправо, z к игроку на старте, y вверх).
 */
import { CS, WALL_H, CRATE_H, FLOOR, WALL, CRATE, DOOR, LOCK } from './genre-fps-level.js'

export function makeWorld(lv) {
  const { W, H, g } = lv
  const half = CS / 2
  const cellX = (x) => Math.floor(x / CS + W / 2), cellZ = (z) => Math.floor(z / CS + H / 2)
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  const code = (cx, cz) => (cx < 0 || cz < 0 || cx >= W || cz >= H ? WALL : g[cz * W + cx])
  const doors = new Map()
  for (const d of lv.doors) doors.set(d.cz * W + d.cx, { cx: d.cx, cz: d.cz, x: wx(d.cx), z: wz(d.cz), locked: !!d.locked, axis: d.axis, open: 0, unlocked: false, quiet: 0 })
  const doorAt = (cx, cz) => doors.get(cz * W + cx) || null
  const shut = (cx, cz) => { const d = doorAt(cx, cz); return !d || d.open < 0.8 }
  // Стоит ли клетка стеной для луча и взгляда: стена, закрытая дверь.
  const blocks = (c, cx, cz) => c === WALL || ((c === DOOR || c === LOCK) && shut(cx, cz))
  const fields = new Map()

  // Луч из (o) по направлению (d, длина 1) до max метров.
  function ray(ox, oy, oz, dx, dy, dz, max) {
    let tEnd = max, kind = 'none', n = null
    if (dy < -1e-6) { const t = -oy / dy; if (t < tEnd) { tEnd = t; kind = 'floor'; n = [0, 1, 0] } }
    if (lv.roof && dy > 1e-6) { const t = (WALL_H - oy) / dy; if (t < tEnd) { tEnd = t; kind = 'ceil'; n = [0, -1, 0] } }
    let cx = cellX(ox), cz = cellZ(oz)
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1
    const bx = (c) => (c - W / 2) * CS, bz = (c) => (c - H / 2) * CS
    let tx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? bx(cx + 1) : bx(cx)) - ox) / dx : Infinity
    let tz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? bz(cz + 1) : bz(cz)) - oz) / dz : Infinity
    const ddx = Math.abs(dx) > 1e-9 ? CS / Math.abs(dx) : Infinity, ddz = Math.abs(dz) > 1e-9 ? CS / Math.abs(dz) : Infinity
    let tIn = 0, side = -1
    for (let guard = 0; guard < 400 && tIn <= tEnd; guard++) {
      const c = code(cx, cz)
      if (blocks(c, cx, cz)) return { t: tIn, kind: 'wall', n: side === 0 ? [-sx, 0, 0] : side === 1 ? [0, 0, -sz] : [0, 1, 0], cx, cz }
      if (c === CRATE) {
        const tOut = Math.min(tx, tz, tEnd), yIn = oy + dy * tIn
        if (yIn <= CRATE_H && tIn > 0) return { t: tIn, kind: 'crate', n: side === 0 ? [-sx, 0, 0] : [0, 0, -sz], cx, cz }
        if (dy < 0) { const tt = (CRATE_H - oy) / dy; if (tt >= tIn && tt <= tOut) return { t: tt, kind: 'crate', n: [0, 1, 0], cx, cz } }
      }
      if (tx < tz) { tIn = tx; tx += ddx; cx += sx; side = 0 } else { tIn = tz; tz += ddz; cz += sz; side = 1 }
    }
    return { t: tEnd, kind, n }
  }
  function los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-6
    const r = ray(ax, ay, az, dx / l, dy / l, dz / l, l)
    return r.t >= l - 0.05 || r.kind === 'floor' || r.kind === 'ceil'
  }
  // Проходимость клетки: для врагов ящик всегда стена; запертая дверь до ключа тоже.
  // Запертая дверь проходима для обхода, когда ключ у героя (откроется, как он подойдёт).
  const walkable = (cx, cz) => { const c = code(cx, cz); return c === FLOOR || c === DOOR || (c === LOCK && doorAt(cx, cz) && (doorAt(cx, cz).unlocked || api.keyHeld)) }
  // По прямой: три параллельных отрезка (середина и края тела) по клеткам с шагом 0,4 м.
  function walkLine(ax, az, bx, bz, r = 0.4) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
    if (l < 0.05) return true
    const px = -dz / l * r, pz = dx / l * r, n = Math.ceil(l / 0.4)
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + dx * t, z = az + dz * t
      if (!walkable(cellX(x), cellZ(z)) || !walkable(cellX(x + px), cellZ(z + pz)) || !walkable(cellX(x - px), cellZ(z - pz))) return false
    }
    return true
  }
  // Поле расстояний к клетке (обход в ширину по проходимым), кэш до 48 полей.
  function field(cx, cz) {
    const key = cz * W + cx
    let f = fields.get(key)
    if (f) return f
    if (fields.size > (lv.tac ? 96 : 48)) fields.clear()
    f = new Int16Array(W * H).fill(-1)
    const q = new Int32Array(W * H)
    let h = 0, t = 0
    if (cx >= 0 && cz >= 0 && cx < W && cz < H) { f[key] = 0; q[t++] = key }
    while (h < t) {
      const i = q[h++], x = i % W, z = (i - x) / W
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0)
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue
        const j = nz * W + nx
        if (f[j] >= 0 || !walkable(nx, nz)) continue
        f[j] = f[i] + 1; q[t++] = j
      }
    }
    fields.set(key, f)
    return f
  }
  // Следующая точка по полю: клетка-сосед ближе к цели (8 направлений, угол не срезаем); look: на сколько
  // клеток вперёд тянуть прямую (точка подальше, если до неё можно пройти по прямой).
  function step(f, x, z, look = 3, r = 0.4) {
    let cx = cellX(x), cz = cellZ(z)
    const here = f[cz * W + cx]
    if (here < 0) {
      // Стоим в стене или ящике (вытолкнуло на край): к ближней проходимой клетке.
      let best = null, bd = 1e9
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const v = f[(cz + dz) * W + cx + dx]; if (v >= 0 && v < bd) { bd = v; best = [cx + dx, cz + dz] } }
      return best ? [wx(best[0]), wz(best[1])] : null
    }
    if (here === 0) return null
    let px = cx, pz = cz, out = null
    for (let k = 0; k < look; k++) {
      let best = null, bd = f[pz * W + px]
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue
        const nx = px + dx, nz = pz + dz, v = nx >= 0 && nz >= 0 && nx < W && nz < H ? f[nz * W + nx] : -1
        if (v < 0 || v >= bd) continue
        if (dx && dz && (f[pz * W + nx] < 0 || f[nz * W + px] < 0)) continue
        bd = v; best = [nx, nz]
      }
      if (!best) break
      px = best[0]; pz = best[1]
      const p = [wx(px), wz(pz)]
      if (k === 0 || walkLine(x, z, p[0], p[1], r)) out = p
      else break
      if (bd === 0) break
    }
    return out
  }
  // Круг (o.x, o.z, r) вне стен, закрытых дверей и ящиков (y: высота ног; foe: враг, ему ящик всегда стена).
  function solidFor(cx, cz, y, foe) {
    const c = code(cx, cz)
    if (c === WALL) return true
    if (c === DOOR || c === LOCK) return shut(cx, cz)
    if (c === CRATE) return foe || y < CRATE_H - 0.08
    return false
  }
  function collide(o, r, y = 0, foe = false) {
    let hit = false
    const cx = cellX(o.x), cz = cellZ(o.z)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, z = cz + dz
      if (!solidFor(x, z, y, foe)) continue
      const x0 = wx(x) - half, x1 = wx(x) + half, z0 = wz(z) - half, z1 = wz(z) + half
      const px = Math.max(x0, Math.min(x1, o.x)), pz = Math.max(z0, Math.min(z1, o.z)), ex = o.x - px, ez = o.z - pz, d = Math.hypot(ex, ez)
      if (d >= r) continue
      hit = true
      if (d > 1e-6) { o.x += ex / d * (r - d); o.z += ez / d * (r - d) } else {
        const ox = Math.min(o.x - x0, x1 - o.x), oz = Math.min(o.z - z0, z1 - o.z)
        if (ox < oz) o.x = o.x - x0 < x1 - o.x ? x0 - r : x1 + r; else o.z = o.z - z0 < z1 - o.z ? z0 - r : z1 + r
      }
    }
    return hit
  }
  // Пол под кругом: верх ящика, если круг над ним и ноги не ниже края.
  function floorAt(x, z, y, r) {
    const cx = cellX(x), cz = cellZ(z)
    let top = 0
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const xx = cx + dx, zz = cz + dz
      if (code(xx, zz) !== CRATE) continue
      const px = Math.max(wx(xx) - half, Math.min(wx(xx) + half, x)), pz = Math.max(wz(zz) - half, Math.min(wz(zz) + half, z))
      if (Math.hypot(x - px, z - pz) < r * 0.7 && y >= CRATE_H - 0.3) top = CRATE_H
    }
    return top
  }
  // Двери: обычная открывается, пока рядом (2,8 м) герой или враг; запертая открывается насовсем ключом героя.
  // events: куда класть { type: 'door' } и { type: 'locked' }.
  function stepDoors(dt, hero, foes, hasKey, emit) {
    for (const d of doors.values()) {
      const near = (p, r) => Math.hypot(p.x - d.x, p.z - d.z) < r
      let want = false
      if (d.locked && !d.unlocked) {
        if (near(hero, 2.6)) {
          if (hasKey) { d.unlocked = true; fields.clear(); emit('door', { x: d.x, z: d.z, locked: true }) }
          else if ((d.quiet -= dt) <= 0) { d.quiet = 4; emit('locked', { x: d.x, z: d.z }) }
        }
        if (!d.unlocked) { d.quiet -= dt; continue }
        want = true
      } else want = near(hero, 2.8) || foes.some((e) => near(e, 2.4))
      const was = d.open
      d.open = Math.max(0, Math.min(1, d.open + (want ? 2.6 : -1.6) * dt))
      if (!d.locked && was === 0 && d.open > 0) emit('door', { x: d.x, z: d.z, locked: false })
    }
  }
  // Ближняя проходимая клетка к точке (центр клетки).
  function near(x, z) {
    const cx = cellX(x), cz = cellZ(z)
    for (let r = 0; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
      if (code(cx + dx, cz + dz) === FLOOR) return [wx(cx + dx), wz(cz + dz)]
    }
    return [x, z]
  }
  const api = { ray, los, walkLine, walkable, field, step, collide, floorAt, stepDoors, near, code, doors, doorAt, cellX, cellZ, wx, wz, clearFields: () => fields.clear(), W, H, roof: !!lv.roof, keyHeld: false }
  return api
}
