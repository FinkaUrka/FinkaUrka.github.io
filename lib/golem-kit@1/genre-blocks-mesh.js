/*
 * genre-blocks-mesh.js: сетка куска мира из блоков (genre-blocks.js). Без three и DOM: массивы вершин готовит
 * этот файл, в буферы three их кладёт вид (genre-blocks-view.js); тесты считают грани на голом node.
 *
 *   const m = meshChunk(world, cx, cz, uv, tileOf, split)   // uv: по 4 числа на плитку, tileOf: номер блока * 3 + грань
 *   m.solid, m.deep, m.liquid: { n (вершин), pos, nor, uv, col, lamp, idx } | null; m.y0, m.y1: высоты куска с гранями
 *   split: блоки ниже этой высоты идут в отдельную сетку deep (пещеры и шахты: вид прячет её вдали от героя,
 *   почти половина граней мира лежит под землёй)
 *
 * Скрытые грани не строятся: грань есть, когда сосед пуст или прозрачен (у листвы и стекла грань к такому же
 * соседу не нужна). Растения рисуются двумя плоскостями крест-накрест, жидкость отдельной сеткой с верхом чуть
 * ниже края блока. Цвет вершины: тень в углах (сколько соседей закрывают угол) и свет: под открытым небом 1,
 * под крышей темнее с глубиной (по высоте верхнего непрозрачного блока столбца и его соседей), рядом со
 * светильником светлее. lamp: свечение для ночи (сам светящийся блок и свет светильников).
 */
import { CHUNK } from './genre-blocks-data.js'

// Грани: нормаль, четыре угла (обход против часовой, если смотреть снаружи), касательные для тени углов.
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], t: 1 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], t: 1 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], t: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], t: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], t: 1 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], t: 1 },
]
const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]]
const AO = [0.5, 0.68, 0.84, 1]
// Свет под крышей по глубине (клеток до открытого неба).
export const COVER = [1, 0.82, 0.66, 0.54, 0.46, 0.4, 0.36]
// То же для темы с world.dark: в глубине пещеры по-настоящему темно, нужен факел или светильник.
export const COVER_DARK = [1, 0.78, 0.56, 0.38, 0.24, 0.14, 0.08]
const WATER_TOP = 0.86
// Плоскости растения: две диагонали клетки, с двух сторон.
const CROSS = [[[0.12, 0, 0.12], [0.88, 0, 0.88]], [[0.88, 0, 0.12], [0.12, 0, 0.88]]]

function buf(cap) { return { n: 0, q: 0, pos: new Float32Array(cap * 12), nor: new Int8Array(cap * 12), uv: new Float32Array(cap * 8), col: new Uint8Array(cap * 12), lamp: new Uint8Array(cap * 4), cap } }
function grow(b) {
  const cap = b.cap * 2, re = (A, k, old) => { const a = new A(cap * k); a.set(old); return a }
  Object.assign(b, { pos: re(Float32Array, 12, b.pos), nor: re(Int8Array, 12, b.nor), uv: re(Float32Array, 8, b.uv), col: re(Uint8Array, 12, b.col), lamp: re(Uint8Array, 4, b.lamp), cap })
}
const SOLID = buf(8192), LIQUID = buf(2048), DEEP = buf(4096)

function pack(b) {
  if (!b.q) return null
  const n = b.q * 4, big = n > 65535, idx = big ? new Uint32Array(b.q * 6) : new Uint16Array(b.q * 6)
  for (let i = 0, v = 0, k = 0; i < b.q; i++, v += 4) { idx[k++] = v; idx[k++] = v + 1; idx[k++] = v + 2; idx[k++] = v; idx[k++] = v + 2; idx[k++] = v + 3 }
  return { n, quads: b.q, pos: b.pos.slice(0, n * 3), nor: b.nor.slice(0, n * 3), uv: b.uv.slice(0, n * 2), col: b.col.slice(0, n * 3), lamp: b.lamp.slice(0, n), idx }
}

export function meshChunk(world, cx, cz, uv, tileOf, split = 0) {
  const { W, D, H, data, top, SEE, LIQ, blocks } = world
  const x0 = cx * CHUNK, z0 = cz * CHUNK, x1 = Math.min(W, x0 + CHUNK), z1 = Math.min(D, z0 + CHUNK)
  const at = (x, y, z) => (x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H ? data[(y * D + z) * W + x] : 0)
  // Закрывает ли клетка угол (тень): непрозрачные и листва.
  const dark = (x, y, z) => { const s = SEE[at(x, y, z)]; return s === 0 || s === 1 ? 1 : 0 }
  const topAt = (x, z) => (x >= 0 && z >= 0 && x < W && z < D ? top[z * W + x] : -1)
  const lamps = world.lampsNear(cx, cz), CV = world.dark ? COVER_DARK : COVER
  // Свет клетки воздуха перед гранью: под небом 1; под крышей по глубине; сосед под небом даёт первую ступень.
  function cover(x, y, z) {
    const d0 = topAt(x, z) - y
    if (d0 <= 0) return 0
    let d = d0 > 6 ? 6 : d0
    for (let k = 0; k < 4 && d > 1; k++) { const dn = topAt(x + FACES[k < 2 ? k : k + 2].n[0], z + FACES[k < 2 ? k : k + 2].n[2]) - y; d = Math.min(d, dn <= 0 ? 1 : dn + 1) }
    return d
  }
  function lampAt(x, y, z) {
    let best = 0
    for (let i = 0; i < lamps.length; i++) { const p = lamps[i], dx = p[0] + 0.5 - x, dy = p[1] + 0.5 - y, dz = p[2] + 0.5 - z, l = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / p[3]; if (l > best) best = l }
    return best
  }
  SOLID.q = 0; LIQUID.q = 0; DEEP.q = 0
  let y0 = H, y1 = 0
  // Верхний слой куска с блоками.
  let yTop = H - 1
  scan: for (; yTop > 0; yTop--) for (let z = z0; z < z1; z++) { const row = (yTop * D + z) * W; for (let x = x0; x < x1; x++) if (data[row + x]) break scan }
  for (let y = 0; y <= yTop; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const id = data[(y * D + z) * W + x]
    if (!id) continue
    const see = SEE[id], bl = blocks[id], glow = bl ? bl.glow : 0
    if (see === 3) {
      // Растение: две плоскости, обе стороны.
      const lm = lamps.length ? lampAt(x + 0.5, y + 0.5, z + 0.5) : 0, g = Math.round(255 * Math.max(CV[cover(x, y, z)], lm)), gl = Math.round(255 * Math.max(glow, lm * 0.9))
      const ti = tileOf[id * 3 + 1], u0 = uv[ti * 4], v0 = uv[ti * 4 + 1], u1 = uv[ti * 4 + 2], v1 = uv[ti * 4 + 3], b = y < split ? DEEP : SOLID
      for (let c = 0; c < 2; c++) for (let side = 0; side < 2; side++) {
        if (b.q >= b.cap) grow(b)
        const o = b.q * 4, a = CROSS[c][side], e = CROSS[c][1 - side]
        b.q++
        for (let k = 0; k < 4; k++) {
          const v = o + k, p = k === 0 || k === 3 ? a : e
          b.pos[v * 3] = x + p[0]; b.pos[v * 3 + 1] = y + (k > 1 ? 0.9 : 0); b.pos[v * 3 + 2] = z + p[2]
          b.nor[v * 3] = 0; b.nor[v * 3 + 1] = 127; b.nor[v * 3 + 2] = 0
          b.uv[v * 2] = UVS[k][0] ? u1 : u0; b.uv[v * 2 + 1] = UVS[k][1] ? v1 : v0
          b.col[v * 3] = g; b.col[v * 3 + 1] = g; b.col[v * 3 + 2] = g
          b.lamp[v] = gl
        }
      }
      if (y < y0) y0 = y; if (y + 1 > y1) y1 = y + 1
      continue
    }
    const liq = LIQ[id] === 1
    for (let f = 0; f < 6; f++) {
      const F = FACES[f], nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2], nb = at(nx, ny, nz), ns = SEE[nb]
      // Жидкость: верх, когда над ней не она; бок только к воздуху и растениям. Остальное: к пустому и прозрачному.
      if (liq) { if (nb === id || ns === 0 || (f !== 2 && ns !== 3 && nb !== 0 && ns !== 1 && ns !== 4)) continue }
      else if (see === 0) { if (ns === 0 && nb !== 0) continue }
      else if (nb === id || (ns === 0 && nb !== 0)) continue
      if (ny < 0) continue
      const b = liq ? LIQUID : y < split ? DEEP : SOLID, ti = tileOf[id * 3 + F.t]
      const c = cover(nx, ny, nz), lm = lamps.length ? lampAt(nx + 0.5, ny + 0.5, nz + 0.5) : 0, light = Math.max(CV[c], lm)
      // Тёмный мир (world.dark): где свет факела сильнее неба, он тёплый (меньше синего и зелёного).
      const warm = world.dark && lm > CV[c] ? Math.min(1, (lm - CV[c]) * 4) : 0, wg = 1 - 0.26 * warm, wb = 1 - 0.6 * warm
      if (b.q >= b.cap) grow(b)
      const o = b.q * 4, u0 = uv[ti * 4], v0 = uv[ti * 4 + 1], u1 = uv[ti * 4 + 2], v1 = uv[ti * 4 + 3]
      b.q++
      const lowTop = liq && !LIQ[at(x, y + 1, z)]
      // Тень углов: два соседа по касательным и угловой в слое перед гранью.
      const ao = [3, 3, 3, 3]
      if (!liq && see !== 4) for (let k = 0; k < 4; k++) {
        const cc = F.c[k]
        let s1, s2, cr
        if (F.n[0]) { const dy = cc[1] ? 1 : -1, dz = cc[2] ? 1 : -1; s1 = dark(nx, ny + dy, nz); s2 = dark(nx, ny, nz + dz); cr = dark(nx, ny + dy, nz + dz) }
        else if (F.n[1]) { const dx = cc[0] ? 1 : -1, dz = cc[2] ? 1 : -1; s1 = dark(nx + dx, ny, nz); s2 = dark(nx, ny, nz + dz); cr = dark(nx + dx, ny, nz + dz) }
        else { const dx = cc[0] ? 1 : -1, dy = cc[1] ? 1 : -1; s1 = dark(nx + dx, ny, nz); s2 = dark(nx, ny + dy, nz); cr = dark(nx + dx, ny + dy, nz) }
        ao[k] = s1 && s2 ? 0 : 3 - s1 - s2 - cr
      }
      // Диагональ четырёхугольника по более ровной паре углов: тень в углу не ломается.
      const flip = ao[0] + ao[2] < ao[1] + ao[3]
      for (let k = 0; k < 4; k++) {
        const kk = flip ? (k + 1) & 3 : k, cc = F.c[kk], v = o + k
        b.pos[v * 3] = x + cc[0]; b.pos[v * 3 + 1] = y + (lowTop && cc[1] ? WATER_TOP : cc[1]); b.pos[v * 3 + 2] = z + cc[2]
        b.nor[v * 3] = F.n[0] * 127; b.nor[v * 3 + 1] = F.n[1] * 127; b.nor[v * 3 + 2] = F.n[2] * 127
        b.uv[v * 2] = UVS[kk][0] ? u1 : u0; b.uv[v * 2 + 1] = UVS[kk][1] ? v1 : v0
        const g = Math.round(255 * light * AO[ao[kk]]); b.col[v * 3] = g; b.col[v * 3 + 1] = Math.round(g * wg); b.col[v * 3 + 2] = Math.round(g * wb)
        b.lamp[v] = Math.round(255 * Math.max(glow, lm * 0.9))
      }
      if (y < y0) y0 = y; if (y + 1 > y1) y1 = y + 1
    }
  }
  return { solid: pack(SOLID), deep: pack(DEEP), liquid: pack(LIQUID), y0: Math.min(y0, y1), y1, x0, z0, x1, z1 }
}
