/*
 * genre-world-gen.js: мир движка «3D-мир из-за спины» по зерну (genre-world.js). Без three и DOM: тесты на голом node.
 *
 *   const W = genWorld(T)    // T — тема после normalizeTheme
 *   W.decor                  // [{ m, x, z, a, s, tint }] модели мира (golem-world@1; 'c:имя' — golem-city@1; 'p:имя' — свои детали вида)
 *   W.solids                 // [{ x, z, hw, hd, h }] твёрдые прямоугольники или { x, z, r, h } круги (h > 1,2 — закрывают обзор)
 *   W.patches                // покрытия земли: { s, x0, z0, x1, z1 } | { s, x, z, r } | { s, pts, w }
 *   W.water                  // озёра { x, z, r }
 *   W.lamps                  // фонари { x, z, h } (ночью светятся)
 *   W.spots                  // spawn [x, z, a], exit, drop, center, far, quest, items [[x, z]], stands, groups, enemies, routes [[[x, z]...]], hides [{ x, z, r }]
 *   W.surfAt(x, z)           // покрытие под ногами (звук шагов)
 *   W.blocked(x, z)          // клетка сетки занята (1 м)
 *   W.path(x0, z0, x1, z1, cost?) // путь по сетке обхода [[x, z], ...] или null
 *   W.solidAt(x, z, r)       // твёрдое рядом: для толкания героя и жителей
 *   W.sees(x0, z0, x1, z1)   // прямая видимость (высокие твёрдые и стены закрывают)
 * Виды мира строит genre-world-kinds.js.
 */
import { rnd, SIZES } from './genre-world-data.js'
import { buildKind } from './genre-world-kinds.js'

// Размер моделей [ширина x, рост, глубина z] (Kenney, после конвейеров golem-world-lib и golem-city-lib).
export const SIZE = {"tree_a":[2.48,5.6,2.14],"tree_oak":[3.13,6,3.62],"tree_round":[3.94,6.2,3.54],"tree_fat":[3.41,5.2,2.96],"tree_fall":[2.92,5.6,3.38],"tree_thin":[2.47,5.4,2.23],"pine_tall":[2.15,8.5,2.18],"pine_round":[2.61,6.8,3.01],"pine_small":[1.76,3.4,1.76],"pine_b":[1.52,7.6,1.54],"bush":[1.84,1.1,1.84],"bush_large":[2.31,1.5,2.07],"flower_red":[0.23,0.42,0.26],"flower_yellow":[0.55,0.42,0.63],"flower_purple":[0.28,0.42,0.31],"grass":[0.81,0.5,0.8],"rock_large":[4.53,1.5,5.86],"rock_tall":[2.08,2.4,2.09],"rock_small":[1.32,0.45,1.32],"stump":[1.04,0.6,1.08],"log":[3,1.25,1.65],"log_stack":[1.96,1.07,2.2],"mushroom":[0.43,0.4,0.41],"lily":[0.95,0.34,1.1],"reeds":[0.54,1.4,0.48],"bridge":[4,1.54,4],"canoe":[0.89,0.54,3.4],"sign":[1.1,1.5,0.26],"tent_hike":[2.6,1.67,1.98],"campfire":[1.2,0.17,1.14],"fountain":[4.2,0.59,4.2],"stall_red":[2.1,2.6,2.1],"stall_green":[2.1,2.6,2.1],"cart":[1.47,0.88,2.2],"lantern":[0.39,2.8,0.4],"hedge":[0.5,0.5,2],"hedge_large":[0.8,1.2,2],"iron_fence":[2,1.76,0.22],"iron_column":[1.82,1.6,0.4],"iron_gate":[2.4,1.82,0.53],"stone_wall":[2,1.45,0.4],"stone_column":[1.76,1.5,0.62],"bench_park":[1.8,1.17,1.01],"lightpost":[0.56,3.4,1.25],"lightpost_double":[0.56,3.4,1.95],"stone_bevel":[0.85,1,0.47],"stone_cross":[0.59,1.2,0.43],"stone_round":[0.74,0.95,0.41],"stone_wide":[1.4,0.94,0.49],"stone_deco":[1.2,1.4,0.59],"stone_broken":[1.04,0.7,0.8],"stone_roof":[0.96,1.2,0.49],"stone_big_cross":[0.96,2,0.7],"grave_mound":[1.23,0.19,2.1],"grave_border":[1.21,0.18,2.2],"cross_wood":[0.58,1.4,0.58],"crypt":[3.87,3.93,6],"crypt_small":[3.47,2.57,3.6],"pine_crooked":[3.63,6.5,4.12],"pine_dark":[3.58,7,4.06],"trunk_dead":[1.4,2.6,1.41],"pumpkin":[0.65,0.55,0.65],"urn":[0.55,0.8,0.55],"coffin":[1.44,0.81,2.1],"shovel_dirt":[1.3,1.38,1.09],"bench_broken":[1.8,1.03,0.9],"fire_basket":[0.9,0.36,0.9],"obelisk":[0.9,2.6,0.9],"altar":[1.8,0.84,1.13],"candles":[0.51,0.4,0.53],"rocks_grave":[1.4,0.49,1.25],"cottage_a":[8.06,5.17,6.37],"cottage_c":[7.98,6.41,6.37],"cottage_e":[8.06,7.05,6.37],"cottage_g":[8.99,4.76,7.3],"cottage_k":[5.71,7.13,6.32],"cottage_m":[8.85,4.57,8.85],"cottage_o":[7.87,7.05,6.37],"cottage_r":[6.37,7.08,6.32],"fence_picket":[2,1.14,0.32],"fence_low":[2,0.27,1.31],"fence_wood":[2,0.69,0.14],"fence_gate":[2,0.69,0.14],"corn":[0.67,1.9,0.67],"wheat":[0.91,0.9,0.75],"crop_pumpkin":[0.66,0.5,0.68],"crop_rows":[2,0.1,1.88],"hay":[1.4,0.82,0.93],"hay_bundle":[1.4,0.88,0.99],"planter_box":[1.5,0.66,1.13],"hangar_a":[13.54,9.55,8.07],"hangar_c":[12.19,8.13,13.7],"hangar_f":[11.63,12.51,8.32],"hangar_h":[8.59,4.77,8.52],"container_a":[2.72,2.54,6],"container_b":[2.72,2.54,6],"water_tower":[3.58,9,3.5],"tank":[7.35,3.6,4.47],"tent":[2.6,2.28,2.6],"tent_canvas":[3,2.63,3],"barrel":[0.69,1,0.69],"crate_large":[1,1,2],"crate":[0.62,0.62,0.62],"fence_fort":[2.2,2.28,0.23],"fire_pit":[1.3,0.51,1.26],"workbench":[1.6,1.41,1.45],"shelter":[3,2.8,3],"signpost":[0.79,1.7,0.16],"truck_army":[2.83,3.43,5.6],"barrier":[2.2,1.1,0.82],"pallet":[1.2,0.18,1.2],"scaffold":[3.2,3.2,3.2],"gift_cube":[0.33,0.42,0.33],"gift_round":[0.49,0.42,0.49],"gift_long":[0.56,0.36,0.39],"chest":[0.86,0.85,0.9],"box_small":[0.37,0.45,0.37],"bottle":[0.19,0.38,0.22],"bucket":[0.32,0.42,0.32],"axe":[0.36,0.8,0.1],"shovel":[0.27,1.1,0.12],"hammer":[0.29,0.5,0.13],"lantern_hand":[0.31,0.5,0.31],"chalice":[0.21,0.32,0.21],"fish":[0.7,0.36,0.22],"snowman":[1.55,1.5,0.97],
  "c:house_a":[6.63,9.7,7.05],"c:house_b":[7.28,9.7,7.05],"c:house_c":[6.63,6.7,8.18],"c:house_d":[6.3,9.7,6.75],"c:house_e":[12.3,6.7,7.56],"c:house_h":[6.63,9.7,7.56],"c:house_i":[9.3,12.6,9.77],"c:house_k":[15.63,11.03,7.07],"c:sedan":[2.63,2.01,4.46],"c:hatchback":[2.27,1.66,4.99],"c:suv":[2.63,1.93,4.46],"c:van":[2.63,2.1,4.81],"c:taxi":[2.63,2.36,4.81],"c:tree":[2.48,5.6,2.14],"c:tree_oak":[2.72,5.2,3.14],"c:lamp":[0.39,5.2,1.73],"c:bench":[1.7,0.86,0.96],"c:bin":[0.46,0.95,0.52],"c:dumpster":[1.41,1.08,1.9],"c:cone":[0.56,0.7,0.56],"c:barrier":[1.02,0.98,1.7],"c:planter":[1.5,0.66,1.13],"c:parasol":[2,2.6,2.31],"c:stall_fruit":[1.51,1.3,1.51],"c:stall_flowers":[1.65,1.3,1.65],"c:pot":[0.36,1.1,0.41],
  "p:well":[2.2,2.6,2.2],"p:tower":[3.2,7.5,3.2],"p:goal":[3.2,2.1,1.2],"p:hoop":[1.2,3.4,1.0],"p:door":[2.4,2.2,0.3],"p:lever":[0.6,1.2,0.4],"p:slide":[1.4,2.4,4],"p:swing":[3.2,2.4,1.6],"p:bike":[3.4,0.9,0.7],"p:flag":[0.5,6,0.5],"p:booth":[2,2.6,2]}
// Не твёрдые (сквозь них идут): цветы, трава, мелочь у земли.
const SOFT = /^(flower_|grass|mushroom|lily|crop_rows|campfire|fire_pit|pallet|grave_mound|grave_border|candles|rocks_grave|fire_basket|reeds|bridge|gift_|chest|box_small|bottle|bucket|axe|shovel$|hammer|lantern_hand|chalice|fish|wheat|crop_pumpkin)/
// Узкие круглые твёрдые (стволы, столбы): круг маленького радиуса.
const TRUNK = /^(tree_|pine_|c:tree|trunk_dead|lightpost|lantern$|c:lamp|obelisk|p:flag|p:hoop|water_tower|corn)/
export const surfNames = ['grass', 'path', 'dirt', 'asphalt', 'court', 'sand', 'plaza', 'field', 'water', 'wood']

export function genWorld(T) {
  const kind = T.world.kind, H = SIZES[T.world.size] || 34, R = rnd(T.world.seed * 7919 + 17)
  const N = H * 2, occ = new Uint8Array(N * N), res = new Uint8Array(N * N)
  const W = { kind, half: H, seed: T.world.seed, decor: [], solids: [], patches: [], water: [], lamps: [], walls: [], spots: { items: [], stands: [], groups: [], enemies: [], routes: [], hides: [], quest: null } }
  const cell = (x, z) => { const i = Math.floor(x + H), j = Math.floor(z + H); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i }
  const mark = (arr, x0, z0, x1, z1, v = 1) => {
    for (let j = Math.max(0, Math.floor(z0 + H)); j <= Math.min(N - 1, Math.floor(z1 + H)); j++) for (let i = Math.max(0, Math.floor(x0 + H)); i <= Math.min(N - 1, Math.floor(x1 + H)); i++) arr[j * N + i] = v
  }
  const area = (arr, x0, z0, x1, z1) => {
    for (let j = Math.max(0, Math.floor(z0 + H)); j <= Math.min(N - 1, Math.floor(z1 + H)); j++) for (let i = Math.max(0, Math.floor(x0 + H)); i <= Math.min(N - 1, Math.floor(x1 + H)); i++) if (arr[j * N + i]) return true
    return false
  }
  // Размер модели после поворота (поворот кратен 90°; иначе по большей стороне).
  const foot = (m, a, s = 1) => {
    const z = SIZE[m] || [1, 1, 1], q = Math.round(((a % Math.PI) + Math.PI) % Math.PI / (Math.PI / 2)) % 2, off = Math.abs(a / (Math.PI / 2) - Math.round(a / (Math.PI / 2))) > 0.05
    if (off) { const k = Math.max(z[0], z[2]); return [k * s, z[1] * s, k * s] }
    return q ? [z[2] * s, z[1] * s, z[0] * s] : [z[0] * s, z[1] * s, z[2] * s]
  }
  const B = {
    T, W, R, H, kind, SIZE, foot,
    rand: (a, b) => a + R() * (b - a),
    pick: (list) => list[Math.floor(R() * list.length)],
    inside: (x, z, m = 1.5) => Math.abs(x) < H - m && Math.abs(z) < H - m,
    free(x, z, hw, hd, soft) { return !area(occ, x - hw, z - hd, x + hw - 0.01, z + hd - 0.01) && (soft || !area(res, x - hw, z - hd, x + hw - 0.01, z + hd - 0.01)) },
    reserve(x0, z0, x1, z1) { mark(res, Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)) },
    reserveDisc(x, z, r) { for (let a = -r; a <= r; a += 0.5) for (let b = -r; b <= r; b += 0.5) if (a * a + b * b <= r * r) { const c = cell(x + a, z + b); if (c >= 0) res[c] = 1 } },
    // Модель в мир: o.solid (по умолчанию по виду), o.tint (цвет стены), o.s (масштаб), o.check (проверить место).
    put(m, x, z, a = 0, o = {}) {
      const s = o.s || 1, f = foot(m, a, s), solid = o.solid !== undefined ? o.solid : !SOFT.test(m)
      if (o.check && !B.free(x, z, f[0] / 2 + (o.pad || 0), f[2] / 2 + (o.pad || 0), !solid)) return null
      const d = { m, x, z, a, s }
      if (o.tint) d.tint = o.tint
      if (o.y) d.y = o.y
      W.decor.push(d)
      if (solid && !o.ghost) {
        if (TRUNK.test(m) && !o.box) { const r = Math.min(0.5, Math.max(0.18, Math.min(f[0], f[2]) * (m.startsWith('tree') || m.startsWith('pine') || m === 'c:tree' ? 0.12 : 0.3))); W.solids.push({ x, z, r, h: f[1] }); mark(occ, x - r, z - r, x + r, z + r) }
        else { const hw = f[0] / 2 * (o.shrink || 0.92), hd = f[2] / 2 * (o.shrink || 0.92); W.solids.push({ x, z, hw, hd, h: f[1], m }); mark(occ, x - hw, z - hd, x + hw - 0.01, z + hd - 0.01) }
      } else if (o.ghost) mark(occ, x - f[0] / 2, z - f[2] / 2, x + f[0] / 2, z + f[2] / 2)
      return d
    },
    // Только твёрдое (своя деталь вида рисуется отдельно).
    wall(x, z, hw, hd, h = 2.5) { W.solids.push({ x, z, hw, hd, h }); mark(occ, x - hw, z - hd, x + hw - 0.01, z + hd - 0.01) },
    // Ряд моделей по прямой (ограда); gaps: [[t0, t1]] доли длины без моделей (ворота).
    line(m, x0, z0, x1, z1, o = {}) {
      const len = Math.hypot(x1 - x0, z1 - z0), step = o.step || (SIZE[m] || [2])[0], n = Math.max(1, Math.round(len / step)), a = Math.atan2(-(z1 - z0), x1 - x0)
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n
        if (o.gaps && o.gaps.some(([g0, g1]) => t > g0 && t < g1)) continue
        B.put(m, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, a + (o.turn || 0), { s: len / n / step * (o.s || 1), solid: o.solid, box: true })
      }
    },
    // Раскидать модели по области: n попыток, list моделей, rect [x0, z0, x1, z1], o.pad зазор.
    scatter(list, n, rect, o = {}) {
      const out = []
      for (let k = 0, tries = 0; k < n && tries < n * 12; tries++) {
        const x = B.rand(rect[0], rect[2]), z = B.rand(rect[1], rect[3]), m = typeof list === 'function' ? list() : B.pick(list)
        if (o.avoid && o.avoid(x, z)) continue
        if (W.water.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + 1.2)) continue
        const d = B.put(m, x, z, o.turn === false ? 0 : B.rand(-Math.PI, Math.PI), { check: true, pad: o.pad == null ? 0.6 : o.pad, s: o.s ? B.rand(o.s[0], o.s[1]) : 1, solid: o.solid })
        if (d) { out.push(d); k++ }
      }
      return out
    },
    patch(p) { W.patches.push(p); return p },
    path(s, pts, w) { W.patches.push({ s, pts, w }); for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5); for (let k = 0; k <= n; k++) B.reserveDisc(ax + (bx - ax) * k / n, az + (bz - az) * k / n, w / 2 + 0.3) } },
    lake(x, z, r) { W.water.push({ x, z, r }); mark(occ, x - r * 0.72, z - r * 0.72, x + r * 0.72, z + r * 0.72); for (let a = 0; a < 6.28; a += 0.2) for (let q = r * 0.7; q <= r; q += 0.4) { const c = cell(x + Math.cos(a) * q, z + Math.sin(a) * q); if (c >= 0) occ[c] = 1 } },
    lamp(m, x, z, a = 0) { const d = B.put(m, x, z, a); if (d) W.lamps.push({ x, z, h: (SIZE[m] || [0, 3])[1] }); return d },
    // Окраина за краем мира: деревья или дома стеной (не твёрдые: туда не пройти и так).
    rim(list, gap = 4, depth = 2, o = {}) {
      for (let ring = 0; ring < depth; ring++) {
        const r = H + 2.5 + ring * (o.ringStep || 5)
        for (let t = -r; t < r; t += gap * B.rand(0.8, 1.25)) for (const [x, z] of [[t, -r], [t, r], [-r, t], [r, t]]) B.put(B.pick(list), x + B.rand(-1, 1), z + B.rand(-1, 1), B.rand(-3, 3), { solid: false, s: B.rand(0.9, 1.25) })
      }
    },
    occ, res, cell, N,
  }
  buildKind(B)
  // Края мира: невидимая стена (ограда вида стоит у края).
  const E = H - 0.4
  for (const [x, z, hw, hd] of [[0, -E - 1, H, 1], [0, E + 1, H, 1], [-E - 1, 0, 1, H], [E + 1, 0, 1, H]]) W.solids.push({ x, z, hw, hd, h: 3, edge: 1 })
  finish(W, B)
  return W
}

// Сетка обхода, покрытие под ногами, видимость, точки по умолчанию.
function finish(W, B) {
  const { H, N, occ, cell } = B
  // Проходимость: занятое плюс поле 0,35 м вокруг твёрдого.
  const nav = new Uint8Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (i === 0 || j === 0 || i === N - 1 || j === N - 1) { nav[j * N + i] = 1; continue }
    if (occ[j * N + i]) nav[j * N + i] = 1
  }
  for (const s of W.solids) {
    if (s.edge) continue
    const hw = (s.r || s.hw) + 0.3, hd = (s.r || s.hd) + 0.3
    for (let j = Math.max(0, Math.floor(s.z - hd + H)); j <= Math.min(N - 1, Math.floor(s.z + hd + H)); j++) for (let i = Math.max(0, Math.floor(s.x - hw + H)); i <= Math.min(N - 1, Math.floor(s.x + hw + H)); i++) nav[j * N + i] = 1
  }
  W.nav = nav; W.N = N
  W.blocked = (x, z) => { const c = cell(x, z); return c < 0 || nav[c] === 1 }
  W.surfAt = (x, z) => {
    for (const w of W.water) if (Math.hypot(x - w.x, z - w.z) < w.r) return 'water'
    for (let k = W.patches.length - 1; k >= 0; k--) {
      const p = W.patches[k]
      if (p.pts) { for (let i = 1; i < p.pts.length; i++) if (segDist(x, z, p.pts[i - 1], p.pts[i]) < p.w / 2) return p.s }
      else if (p.r != null) { if (Math.hypot(x - p.x, z - p.z) < p.r) return p.s }
      else if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return p.s
    }
    return W.base || 'grass'
  }
  W.solidAt = (x, z, r) => {
    const out = []
    for (const s of W.solids) {
      if (s.r != null) { if (Math.hypot(x - s.x, z - s.z) < s.r + r) out.push(s) }
      else if (Math.abs(x - s.x) < s.hw + r && Math.abs(z - s.z) < s.hd + r) out.push(s)
    }
    return out
  }
  // Видимость: высокие прямоугольники (дома, стены, ограды выше 1,2 м) режут луч.
  const tall = W.solids.filter((s) => s.h > 1.2 && s.r == null && !s.edge && !(s.m && /fence|iron_|gate/.test(s.m)))
  W.sees = (x0, z0, x1, z1) => {
    for (const s of tall) {
      if (Math.max(x0, x1) < s.x - s.hw || Math.min(x0, x1) > s.x + s.hw || Math.max(z0, z1) < s.z - s.hd || Math.min(z0, z1) > s.z + s.hd) continue
      if (segBox(x0, z0, x1, z1, s)) return false
    }
    return true
  }
  W.path = (x0, z0, x1, z1, cost) => astar(W, B, x0, z0, x1, z1, cost)
  // Свободная клетка рядом с точкой.
  W.near = (x, z, r = 6) => {
    if (!W.blocked(x, z)) return [x, z]
    for (let d = 1; d <= r; d++) for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * 0.785) * d, pz = z + Math.sin(a * 0.785) * d; if (!W.blocked(px, pz) && Math.abs(px) < H - 1 && Math.abs(pz) < H - 1) return [px, pz] }
    return [x, z]
  }
  const S = W.spots
  if (!S.spawn) S.spawn = [0, H - 4, -Math.PI / 2]
  S.spawn = [...W.near(S.spawn[0], S.spawn[1]), S.spawn[2]]
  for (const k of ['exit', 'drop', 'center', 'far', 'quest']) if (S[k]) S[k] = W.near(S[k][0], S[k][1])
  if (!S.exit) S.exit = [S.spawn[0], S.spawn[1]]
  if (!S.center) S.center = W.near(0, 0)
  if (!S.far) S.far = W.near(-S.spawn[0] * 0.8, -S.spawn[1] * 0.8)
  if (!S.drop) S.drop = S.center
  if (!S.quest) S.quest = W.near(S.center[0] + 3, S.center[1] + 3)
  // Точки предметов и людей: свободные клетки, раскиданные по миру (если вид не дал своих).
  const R = B.R, want = (list, n, minD) => {
    for (let k = 0, tries = 0; list.length < n && tries < 4000; tries++) {
      const x = (R() * 2 - 1) * (H - 3), z = (R() * 2 - 1) * (H - 3)
      if (W.blocked(x, z) || W.surfAt(x, z) === 'water') continue
      if (list.some((p) => Math.hypot(p[0] - x, p[1] - z) < minD)) continue
      if (Math.hypot(x - S.spawn[0], z - S.spawn[1]) < 6) continue
      list.push([x, z]); k++
    }
  }
  S.items = S.items.filter((p) => !W.blocked(p[0], p[1]))
  want(S.items, 40, 3.5)
  S.stands = S.stands.filter((p) => !W.blocked(p[0], p[1])); want(S.stands, 16, 4)
  S.groups = S.groups.filter((p) => !W.blocked(p[0], p[1])); want(S.groups, 6, 8)
  S.enemies = S.enemies.filter((p) => !W.blocked(p[0], p[1])); want(S.enemies, 8, 5)
  // Маршруты обхода: точки, сдвинутые на свободное место; без маршрутов вида — кольцо вокруг середины.
  S.routes = S.routes.map((r) => r.map((p) => W.near(p[0], p[1], 4)).filter((p) => Math.hypot(p[0] - S.spawn[0], p[1] - S.spawn[1]) > 9)).filter((r) => r.length >= 2)
  if (!S.routes.length) { const q = H * 0.45; S.routes.push([[-q, -q], [q, -q], [q, q], [-q, q]].map((p) => W.near(p[0], p[1], 6))) }
}

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l))
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}
// Отрезок пересекает прямоугольник (метод плит).
export function segBox(x0, z0, x1, z1, s) {
  let t0 = 0, t1 = 1
  for (const [p, d, lo, hi] of [[x0, x1 - x0, s.x - s.hw, s.x + s.hw], [z0, z1 - z0, s.z - s.hd, s.z + s.hd]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue }
    let a = (lo - p) / d, b = (hi - p) / d
    if (a > b) [a, b] = [b, a]
    t0 = Math.max(t0, a); t1 = Math.min(t1, b)
    if (t0 > t1) return false
  }
  return true
}

// A* по сетке 1 м, 8 сторон, без срезания углов; cost — добавка цены клетки: Float32Array N*N (бот обходит конусы
// обзора) или функция (x, z). Буферы общие на мир (без выделения памяти на каждый поиск: жителей десятки).
function astar(W, B, x0, z0, x1, z1, cost) {
  const { N, H } = B, nav = W.nav, NN = N * N
  if (!W._g) { W._g = new Float32Array(NN); W._from = new Int32Array(NN); W._seen = new Uint32Array(NN); W._hf = new Float32Array(NN * 4); W._hk = new Int32Array(NN * 4); W._stamp = 0 }
  const g = W._g, from = W._from, seen = W._seen, hf = W._hf, hk = W._hk, stamp = ++W._stamp, CLOSED = 0x80000000
  const okc = (i, j) => i > 0 && j > 0 && i < N - 1 && j < N - 1 && !nav[j * N + i]
  const fix = (i, j) => { if (okc(i, j)) return [i, j]; for (let d = 1; d < 6; d++) for (let a = -d; a <= d; a++) for (const [p, q] of [[i + a, j - d], [i + a, j + d], [i - d, j + a], [i + d, j + a]]) if (okc(p, q)) return [p, q]; return null }
  const cl = (v) => Math.max(0, Math.min(N - 1, Math.floor(v + H)))
  const s0 = fix(cl(x0), cl(z0)), t0 = fix(cl(x1), cl(z1))
  if (!s0 || !t0) return null
  const [si, sj] = s0, [ti, tj] = t0, sk = sj * N + si, tk = tj * N + ti
  const grid = cost && typeof cost !== 'function' ? cost : null, fn = typeof cost === 'function' ? cost : null
  let hn = 0
  const push = (f, k) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hk[i] = hk[p]; i = p } hf[i] = f; hk[i] = k }
  const pop = () => { const top = hk[0], lf = hf[--hn], lk = hk[hn]; let i = 0; for (;;) { const l = i * 2 + 1; if (l >= hn) break; const r = l + 1, m = r < hn && hf[r] < hf[l] ? r : l; if (hf[m] >= lf) break; hf[i] = hf[m]; hk[i] = hk[m]; i = m } hf[i] = lf; hk[i] = lk; return top }
  const vis = (k) => (seen[k] & 0x7fffffff) === stamp
  seen[sk] = stamp; g[sk] = 0; from[sk] = -1; push(Math.hypot(ti - si, tj - sj), sk)
  let n = 0, found = sk === tk
  while (hn && n++ < 20000 && !found) {
    const k = pop()
    if (seen[k] & CLOSED) continue
    seen[k] |= CLOSED
    if (k === tk) { found = true; break }
    const i = k % N, j = (k - i) / N
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue
      const p = i + di, q = j + dj
      if (!okc(p, q)) continue
      if (di && dj && (!okc(i + di, j) || !okc(i, j + dj))) continue
      const nk = q * N + p
      if (vis(nk) && (seen[nk] & CLOSED)) continue
      const c = g[k] + (di && dj ? 1.414 : 1) + (grid ? grid[nk] : fn ? fn(p - H + 0.5, q - H + 0.5) : 0)
      if (!vis(nk) || c < g[nk]) { seen[nk] = stamp; g[nk] = c; from[nk] = k; if (hn < hf.length) push(c + Math.hypot(ti - p, tj - q), nk) }
    }
  }
  if (!found && !(vis(tk) && from[tk] >= 0)) return null
  const out = []
  for (let k = tk, m = 0; k >= 0 && k !== sk && m < NN; k = from[k], m++) { const i = k % N; out.push([i - H + 0.5, (k - i) / N - H + 0.5]) }
  out.reverse()
  // Срез лишних точек: прямая по свободным клеткам (без цены: с ценой путь держит обход).
  const clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n2 = Math.ceil(d / 0.4); for (let k = 1; k < n2; k++) if (W.blocked(a[0] + (b[0] - a[0]) * k / n2, a[1] + (b[1] - a[1]) * k / n2)) return false; return true }
  const sm = []
  let cur = [x0, z0]
  for (let k = 0; k < out.length; k++) {
    if (k + 1 < out.length && !cost && clear(cur, out[k + 1])) continue
    sm.push(out[k]); cur = out[k]
  }
  if (!sm.length || Math.hypot(sm[sm.length - 1][0] - x1, sm[sm.length - 1][1] - z1) > 0.1) { if (!W.blocked(x1, z1)) sm.push([x1, z1]) }
  return sm
}
