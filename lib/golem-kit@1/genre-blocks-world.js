/*
 * genre-blocks-world.js: мир из блоков движка genre-blocks.js в памяти: чтение и правка клеток, высоты для света,
 * светильники, куски к перестройке, луч взгляда, столкновения коробки героя и жителей. Без three и DOM.
 *
 *   const w = makeWorld(generate({ ... }), blocks, { dark })   // blocks: таблица блоков (BLOCKS и свои блоки темы);
 *                                                     // dark: тема с world.dark (сетка кусков берёт тёмную таблицу света)
 *   w.get(x, y, z) -> номер блока; w.set(x, y, z, id) -> правка (помнит её для сохранения, метит куски)
 *   w.ray(ox, oy, oz, dx, dy, dz, max) -> { x, y, z, id, nx, ny, nz, dist } | null   первая не пустая клетка
 *   w.move(body, hw, hh, dt) -> { ground, wall, ceil }   сдвиг коробки по скорости с упором в блоки
 *   w.takeDirty() -> [номер куска, ...]; w.lampsNear(cx, cz) -> [[x, y, z, r], ...]
 *
 * За краем мира по сторонам стена (solid), снизу основа, сверху пусто. Жидкость стоит на месте; выкопанная рядом
 * с ней клетка заливается (flood, не больше FLOOD клеток за раз).
 */
import { CHUNK } from './genre-blocks-data.js'

const FLOOD = 160
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]]

// Луч и коробка: расстояние до входа или -1.
export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let t0 = 0, t1 = Infinity
  for (const [o, d, a, b] of [[ox, dx, x0, x1], [oy, dy, y0, y1], [oz, dz, z0, z1]]) {
    if (Math.abs(d) < 1e-9) { if (o < a || o > b) return -1; continue }
    let ta = (a - o) / d, tb = (b - o) / d
    if (ta > tb) { const s = ta; ta = tb; tb = s }
    if (ta > t0) t0 = ta
    if (tb < t1) t1 = tb
    if (t0 > t1) return -1
  }
  return t0
}

export function makeWorld(gen, blocks, o = {}) {
  const { W, D, H, data } = gen
  const cw = Math.ceil(W / CHUNK), cd = Math.ceil(D / CHUNK)
  const SOLID = new Uint8Array(256), SEE = new Uint8Array(256), LIQ = new Uint8Array(256), LIGHT = new Uint8Array(256)
  blocks.forEach((b, i) => { if (!b) return; SOLID[i] = b.solid ? 1 : 0; SEE[i] = b.see; LIQ[i] = b.liquid ? 1 : 0; LIGHT[i] = b.light || 0 })
  SEE[0] = 2
  const idx = (x, y, z) => (y * D + z) * W + x
  const inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H
  const get = (x, y, z) => (x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H ? data[(y * D + z) * W + x] : 0)
  const solid = (x, y, z) => (x < 0 || z < 0 || x >= W || z >= D || y < 0 ? true : y >= H ? false : SOLID[data[(y * D + z) * W + x]] === 1)

  // Высота верхнего непрозрачного блока столбца: всё, что ниже, под крышей (для света в сетке кусков).
  const top = new Int16Array(W * D)
  function topOf(x, z) { for (let y = H - 1; y > 0; y--) if (SEE[data[idx(x, y, z)]] === 0) return y; return 0 }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) top[z * W + x] = topOf(x, z)

  // Светильники по кускам: [x, y, z, радиус]. Лава светит через клетку (её много).
  const lamps = new Map()
  const lampKey = (x, z) => ((z / CHUNK) | 0) * cw + ((x / CHUNK) | 0)
  const isLamp = (id, x, z) => LIGHT[id] > 0 && (!LIQ[id] || ((x & 1) === 0 && (z & 1) === 0))
  function lampAdd(x, y, z, r) { const k = lampKey(x, z); let l = lamps.get(k); if (!l) lamps.set(k, l = []); l.push([x, y, z, r]) }
  function lampDel(x, y, z) { const l = lamps.get(lampKey(x, z)); if (!l) return; const i = l.findIndex((p) => p[0] === x && p[1] === y && p[2] === z); if (i >= 0) l.splice(i, 1) }
  for (let y = 1; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const id = data[idx(x, y, z)]; if (id && isLamp(id, x, z) && (!LIQ[id] || !LIQ[get(x, y + 1, z)])) lampAdd(x, y, z, LIGHT[id]) }
  function lampsNear(cx, cz) {
    const out = []
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, z = cz + dz
      if (x < 0 || z < 0 || x >= cw || z >= cd) continue
      const l = lamps.get(z * cw + x)
      if (l) for (const p of l) out.push(p)
    }
    return out
  }
  // Есть ли светильник ближе r (место появления ночных жителей его избегает).
  function lampWithin(x, y, z, r) {
    for (const p of lampsNear((x / CHUNK) | 0, (z / CHUNK) | 0)) if (!LIQ[get(p[0], p[1], p[2])] && Math.hypot(p[0] - x, p[1] - y, p[2] - z) < r) return true
    return false
  }

  const dirty = new Set(), edits = new Map()
  function mark(x, z, r = 1) {
    const x0 = Math.max(0, ((x - r) / CHUNK) | 0), x1 = Math.min(cw - 1, ((x + r) / CHUNK) | 0), z0 = Math.max(0, ((z - r) / CHUNK) | 0), z1 = Math.min(cd - 1, ((z + r) / CHUNK) | 0)
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) dirty.add(cz * cw + cx)
  }
  function set(x, y, z, id) {
    if (!inside(x, y, z) || y < 1) return false
    const i = idx(x, y, z), was = data[i]
    if (was === id) return false
    data[i] = id
    edits.set(i, id)
    if (SEE[id] === 0) { if (y > top[z * W + x]) top[z * W + x] = y } else if (y === top[z * W + x]) top[z * W + x] = topOf(x, z)
    const wl = isLamp(was, x, z), nl = isLamp(id, x, z)
    if (wl) lampDel(x, y, z)
    if (nl) lampAdd(x, y, z, LIGHT[id])
    // Свет и тень от крыши тянутся на соседние клетки: светильник метит куски в своём радиусе.
    mark(x, z, wl || nl ? Math.max(LIGHT[was], LIGHT[id]) : 2)
    return true
  }
  // Клетка стала пустой рядом с жидкостью: заливается, и пустые соседи ниже и сбоку тоже.
  function flood(x, y, z) {
    let n = 0
    const q = [[x, y, z]]
    while (q.length && n < FLOOD) {
      const [cx, cy, cz] = q.shift()
      if (get(cx, cy, cz) !== 0 || !inside(cx, cy, cz)) continue
      let liq = LIQ[get(cx, cy + 1, cz)] ? get(cx, cy + 1, cz) : 0
      for (let d = 0; d < 4 && !liq; d++) { const id = get(cx + DIRS[d][0], cy, cz + DIRS[d][2]); if (LIQ[id]) liq = id }
      if (!liq) continue
      set(cx, cy, cz, liq); n++
      for (let d = 0; d < 5; d++) q.push([cx + DIRS[d][0], cy + DIRS[d][1], cz + DIRS[d][2]])
    }
    return n
  }

  // Луч по клеткам (Amanatides, Woo): первая клетка не воздух и не жидкость; liquids: жидкость тоже цель;
  // hard: только твёрдые клетки (трава и цветы луч не останавливают: так смотрят камера из-за плеча и жители).
  function ray(ox, oy, oz, dx, dy, dz, max, liquids, hard) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz)
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1
    const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity
    let tx = dx ? ((dx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity, ty = dy ? ((dy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity, tz = dz ? ((dz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity
    let nx = 0, ny = 0, nz = 0, t = 0
    for (let i = 0; i < 96; i++) {
      const id = get(x, y, z)
      if (id && (hard ? SOLID[id] : liquids || !LIQ[id])) return { x, y, z, id, nx, ny, nz, dist: t }
      if (tx < ty && tx < tz) { t = tx; tx += tdx; x += sx; nx = -sx; ny = 0; nz = 0 }
      else if (ty < tz) { t = ty; ty += tdy; y += sy; nx = 0; ny = -sy; nz = 0 }
      else { t = tz; tz += tdz; z += sz; nx = 0; ny = 0; nz = -sz }
      if (t > max) return null
    }
    return null
  }
  // Видно ли из точки клетку (x, y, z): луч в её середину упирается в неё же не дальше max (до грани, как у рук героя).
  function sees(ox, oy, oz, x, y, z, max) {
    const dx = x + 0.5 - ox, dy = y + 0.5 - oy, dz = z + 0.5 - oz, d = Math.hypot(dx, dy, dz)
    if (d > max + 0.9) return false
    if (d < 1e-6) return true
    const h = ray(ox, oy, oz, dx / d, dy / d, dz / d, d + 1)
    return !!h && h.x === x && h.y === y && h.z === z && h.dist <= max
  }

  // Коробка x0..x1, y0..y1, z0..z1 не задевает твёрдых клеток.
  function free(x0, y0, z0, x1, y1, z1) {
    const ax = Math.floor(x0), bx = Math.floor(x1 - 1e-6), ay = Math.floor(y0), by = Math.floor(y1 - 1e-6), az = Math.floor(z0), bz = Math.floor(z1 - 1e-6)
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) if (solid(x, y, z)) return false
    return true
  }
  // Сдвиг тела { x, y, z (ноги), vx, vy, vz } по осям с упором; hw полуширина, hh рост.
  function move(b, hw, hh, dt) {
    const out = { ground: false, wall: false, ceil: false, fall: 0 }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy), Math.abs(b.vz)) * dt / 0.35)), h = dt / n
    for (let s = 0; s < n; s++) {
      let nx = b.x + b.vx * h
      if (free(nx - hw, b.y, b.z - hw, nx + hw, b.y + hh, b.z + hw)) b.x = nx
      else { b.x = b.vx > 0 ? Math.floor(nx + hw) - hw - 1e-4 : Math.floor(nx - hw) + 1 + hw + 1e-4; if (!free(b.x - hw, b.y, b.z - hw, b.x + hw, b.y + hh, b.z + hw)) b.x = nx - b.vx * h; b.vx = 0; out.wall = true }
      let nz = b.z + b.vz * h
      if (free(b.x - hw, b.y, nz - hw, b.x + hw, b.y + hh, nz + hw)) b.z = nz
      else { b.z = b.vz > 0 ? Math.floor(nz + hw) - hw - 1e-4 : Math.floor(nz - hw) + 1 + hw + 1e-4; if (!free(b.x - hw, b.y, b.z - hw, b.x + hw, b.y + hh, b.z + hw)) b.z = nz - b.vz * h; b.vz = 0; out.wall = true }
      const ny = b.y + b.vy * h
      if (free(b.x - hw, ny, b.z - hw, b.x + hw, ny + hh, b.z + hw)) b.y = ny
      else if (b.vy <= 0) { b.y = Math.floor(ny) + 1; out.ground = true; out.fall = Math.max(out.fall, -b.vy); b.vy = 0 }
      else { b.y = Math.floor(ny + hh) - hh - 1e-4; b.vy = 0; out.ceil = true }
    }
    // Стоит ли на земле (скорость вниз могла быть нулевой).
    if (!out.ground && b.vy <= 0 && !free(b.x - hw, b.y - 0.05, b.z - hw, b.x + hw, b.y, b.z + hw)) out.ground = true
    return out
  }
  const passable = (x, y, z) => !solid(x, y, z)
  // Можно ли стоять ногами в клетке: под ней опора, сама клетка и клетка над ней проходимы.
  const standable = (x, y, z) => solid(x, y - 1, z) && !solid(x, y, z) && !solid(x, y + 1, z) && x >= 0 && z >= 0 && x < W && z < D
  // Высота, где встать в столбце, ближайшая к y (сверху вниз от y + up): -1, если негде.
  function standNear(x, z, y, up = 6, down = 12) {
    for (let yy = Math.min(H - 2, y + up); yy >= Math.max(1, y - down); yy--) if (standable(x, yy, z)) return yy
    return -1
  }

  return {
    W, D, H, sea: gen.sea, cw, cd, data, top, blocks, SOLID, SEE, LIQ, edits, dirty, gen, dark: !!o.dark,
    idx, inside, get, solid, set, flood, ray, sees, free, move, passable, standable, standNear, lampsNear, lampWithin,
    liquid: (x, y, z) => { const id = get(x, y, z); return LIQ[id] ? id : 0 },
    takeDirty() { const a = [...dirty]; dirty.clear(); return a },
    // Правки из сохранения: пары [место, номер блока].
    apply(list) { for (const [i, id] of list) { const x = i % W, z = ((i / W) | 0) % D, y = (i / (W * D)) | 0; if (blocks[id] || id === 0) set(x, y, z, id) } dirty.clear() },
  }
}
