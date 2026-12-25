/*
 * genre-blocks-gen.js: мир из блоков по зерну для движка genre-blocks.js. Без three и DOM.
 *
 *   const g = generate({ seed, size, biomes, hills, water, trees, caves, ores, relics })
 *   g.data Uint8Array (номер блока; место клетки: (y * D + z) * W + x), g.W, g.D, g.H, g.sea
 *   g.spawn [x, y, z] (ноги героя), g.relics [[x, y, z], ...], g.counts { ключ блока: штук }, g.rim { y, id }
 *   own: [{ id, key, per }] свои блоки темы, которые лежат в породе жилами (поле ore блока темы)
 *   gravel: true (тема с world.physics): карманы гравия в породе у поверхности, на дне пещер, у берега и россыпями
 *   на земле. Гравий кладётся последним и без общего счётчика случая: без поля мир бит в бит прежний.
 *   houses: 0-8 (тема с world.houses): дома у старта (genre-blocks-town.js), после гравия, своим счётчиком случая.
 *
 * Порядок: высоты (шум по зерну, один-три биома плавно переходят друг в друга, к краю мир уходит под воду или
 * выравнивается), слои (основа, камень, земля, верх; пляж у воды, снег с высоты), свод пещеры, жидкость до уровня
 * моря, пещеры (два трёхмерных шума на редкой сетке: ходы там, где оба близки к середине), руды жилами (не меньше
 * нужного числа), деревья биома, растения, реликвии на святилищах, место старта. Тот же зерно и поля: тот же мир.
 * Реликвии и старт стоят там, куда можно дойти пешком (шаг вверх на блок, вниз на три, вплавь).
 */
import { BLOCKS, ID, BIOMES, CHUNK, HEIGHT, SEA, SIZES } from './genre-blocks-data.js'
import { placeHouses } from './genre-blocks-town.js'

// Целочисленный хеш: [0, 1).
export function hash(s, x, y, z = 0) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177)) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  n ^= n >>> 16
  return (n >>> 0) / 4294967296
}
const fade = (t) => t * t * (3 - 2 * t)
export function noise2(s, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0)
  const a = hash(s, x0, y0), b = hash(s, x0 + 1, y0), c = hash(s, x0, y0 + 1), d = hash(s, x0 + 1, y0 + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
export function fbm2(s, x, y, oct = 4) {
  let v = 0, amp = 0.5, sum = 0
  for (let i = 0; i < oct; i++) { v += noise2(s + i * 101, x, y) * amp; sum += amp; amp *= 0.5; x *= 2; y *= 2 }
  return v / sum
}
export function noise3(s, x, y, z) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = fade(x - x0), fy = fade(y - y0), fz = fade(z - z0)
  const l = (a, b, t) => a + (b - a) * t
  const p = (dx, dy, dz) => hash(s, x0 + dx, y0 + dy, z0 + dz)
  return l(l(l(p(0, 0, 0), p(1, 0, 0), fx), l(p(0, 1, 0), p(1, 1, 0), fx), fy), l(l(p(0, 0, 1), p(1, 0, 1), fx), l(p(0, 1, 1), p(1, 1, 1), fx), fy), fz)
}
export function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, v) => fade(clamp((v - a) / (b - a), 0, 1))
const EDGE = 15
// Жилы руды: на тысячу столбцов, размер жилы, высоты от основы; min: меньше этого в мире не бывает.
const ORES = [
  { key: 'coal_ore', per: 9, size: [4, 8], y: [6, SEA + 10], min: 24 },
  { key: 'iron_ore', per: 6, size: [3, 6], y: [4, SEA + 2], min: 18 },
  { key: 'gold_ore', per: 2.5, size: [3, 5], y: [3, 14], min: 9 },
  { key: 'gem_ore', per: 1.6, size: [2, 4], y: [2, 10], min: 6 },
]

export function generate(o = {}) {
  const seed = (o.seed | 0) || 7
  const W = SIZES[o.size] || (Number.isInteger(o.size) && o.size % CHUNK === 0 ? clamp(o.size, 32, 160) : SIZES.medium), D = W, H = HEIGHT
  const biomes = (Array.isArray(o.biomes) && o.biomes.length ? o.biomes : ['forest']).map((k) => BIOMES[k] || BIOMES.forest).slice(0, 3)
  const hills = o.hills === undefined ? 1 : clamp(o.hills, 0, 2), wet = o.water === undefined ? 1 : clamp(o.water, 0, 2)
  const treesK = o.trees === undefined ? 1 : clamp(o.trees, 0, 3), oresK = o.ores === undefined ? 1 : clamp(o.ores, 0, 4)
  const caves = o.caves !== false, nRelics = clamp(o.relics | 0, 0, 5)
  const main = biomes[0], roof = !!main.roof
  // Уровень жидкости: биом может опустить (оазисы пустыни, лава пещеры) или поднять (острова), тема сдвигает ещё.
  const sea = clamp(SEA - (main.seaDrop || 0) + (main.seaRise || 0) + Math.round((wet - 1) * 4), 6, SEA + 8)
  const liquid = main.sea ? ID[main.sea] : 0
  const data = new Uint8Array(W * D * H)
  const idx = (x, y, z) => (y * D + z) * W + x
  const inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H
  const get = (x, y, z) => (inside(x, y, z) ? data[idx(x, y, z)] : 0)
  const put = (x, y, z, id) => { if (inside(x, y, z) && y > 0) data[idx(x, y, z)] = id }
  const R = rng(seed * 9973 + 17)

  // ---------- высоты и биомы ----------
  const hgt = new Int16Array(W * D), bio = new Uint8Array(W * D)
  const heightOf = (b, x, z) => {
    // Шум собран у середины: растягиваем, иначе выходит ровное плато без низин и вершин.
    const t = b.terr, n = clamp((fbm2(seed + 11, x / t.scale, z / t.scale, 4) - 0.5) * 2.6 + 0.5, 0, 1)
    return SEA + t.base + (Math.pow(n, t.sharp) * 1.6 - 0.55) * t.amp * hills
  }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    let h, bi = 0
    if (biomes.length === 1) h = heightOf(main, x, z)
    else {
      // Края областей биомов плавные: высота смешивается, верхний блок берётся у ближайшего.
      const v = fbm2(seed + 53, x / (W * 0.45), z / (W * 0.45), 2) * 1.5 - 0.25, pos = clamp(v, 0, 0.9999) * biomes.length
      bi = Math.floor(pos)
      const fr = pos - bi, nb = fr > 0.5 ? Math.min(biomes.length - 1, bi + 1) : Math.max(0, bi - 1), w = nb === bi ? 0 : 0.5 - smooth(0, 0.18, Math.abs(fr - (fr > 0.5 ? 1 : 0)))
      h = heightOf(biomes[bi], x, z) * (1 - w) + heightOf(biomes[nb], x, z) * w
    }
    // Кромка мира неровная: берег не квадратом.
    const de = Math.min(x, z, W - 1 - x, D - 1 - z), f = de < 2 ? 0 : smooth(1, EDGE, de + (noise2(seed + 29, x / 9, z / 9) - 0.5) * 12)
    h = liquid ? (sea - 5) * (1 - f) + h * f : (SEA + main.terr.base + 1) * (1 - f) + h * f
    hgt[z * W + x] = clamp(Math.round(h), 3, H - (roof ? 20 : 7))
    bio[z * W + x] = bi
  }

  // ---------- слои, свод, жидкость ----------
  const BED = ID.bedrock
  const roofAt = roof ? new Int16Array(W * D) : null
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x, h = hgt[i], b = biomes[bio[i]], rock = ID[b.rock], under = ID[b.under]
    const beach = liquid && h <= sea + 1, snowy = h - SEA >= b.snowAt
    const top = beach ? ID[b.beach] : snowy ? ID.snow : ID[b.top]
    data[idx(x, 0, z)] = BED
    for (let y = 1; y <= h; y++) data[idx(x, y, z)] = y === h ? top : y >= h - 3 ? (beach ? ID[b.beach] : under) : rock
    if (roof) {
      // Свод: потолок над полом, столбы там, где шум высок, у края мира свод сходится с полом.
      const de = Math.min(x, z, W - 1 - x, D - 1 - z), f = smooth(1, 9, de)
      const pillar = noise2(seed + 71, x / 9, z / 9) > 0.8 - (1 - f)
      const gap = pillar ? 0 : Math.round((5 + fbm2(seed + 73, x / 22, z / 22, 3) * 13) * f)
      roofAt[i] = h + gap
      for (let y = h + gap + 1; y < H - 1; y++) data[idx(x, y, z)] = rock
      if (!gap) data[idx(x, h, z)] = rock
    }
    if (liquid) for (let y = h + 1; y <= sea; y++) { if (!data[idx(x, y, z)]) data[idx(x, y, z)] = b.ice && y === sea ? ID.ice : liquid }
  }

  // ---------- пещеры ----------
  if (caves && !roof) carveCaves()
  function carveCaves() {
    const S = 4, gw = Math.ceil(W / S) + 2, gh = Math.ceil(H / S) + 2, gd = Math.ceil(D / S) + 2
    const g1 = new Float32Array(gw * gh * gd), g2 = new Float32Array(gw * gh * gd)
    for (let y = 0; y < gh; y++) for (let z = 0; z < gd; z++) for (let x = 0; x < gw; x++) {
      const i = (y * gd + z) * gw + x
      g1[i] = noise3(seed + 301, x / 3.2, y / 2.1, z / 3.2); g2[i] = noise3(seed + 419, x / 3.2, y / 2.1, z / 3.2)
    }
    const at = (g, x, y, z) => {
      const fx = x / S, fy = y / S, fz = z / S, x0 = fx | 0, y0 = fy | 0, z0 = fz | 0, tx = fx - x0, ty = fy - y0, tz = fz - z0
      const i = (y0 * gd + z0) * gw + x0, a = g[i], b = g[i + 1], c = g[i + gw], d = g[i + gw + 1], k = gw * gd
      const e = g[i + k], f = g[i + k + 1], gg = g[i + k + gw], hh = g[i + k + gw + 1]
      const l0 = a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz, l1 = e + (f - e) * tx + (gg - e) * tz + (e - f - gg + hh) * tx * tz
      return l0 + (l1 - l0) * ty
    }
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) {
      const h = hgt[z * W + x]
      // Под водоёмами потолок толще: вода стоит на месте, дыру под ней залить нечем.
      const wetCol = liquid && h <= sea + 1, open = !wetCol && noise2(seed + 83, x / 14, z / 14) > 0.74
      const yMax = wetCol ? h - 6 : open ? h : h - 4
      for (let y = 3; y <= yMax; y++) {
        const a = Math.abs(at(g1, x, y, z) - 0.5), b = Math.abs(at(g2, x, y, z) - 0.5), wide = 0.062 + (y < 14 ? 0.02 : 0)
        if (a < wide && b < wide) data[idx(x, y, z)] = 0
      }
    }
  }

  // ---------- руды ----------
  const isRock = (id) => id === ID.stone || id === ID.sandstone || id === ID.darkrock
  const counts = {}
  function vein(key, x, y, z, n) {
    const id = ID[key]
    let made = 0
    for (let i = 0; i < n * 3 && made < n; i++) {
      if (inside(x, y, z) && y > 1 && isRock(data[idx(x, y, z)])) { data[idx(x, y, z)] = id; made++ }
      const d = Math.floor(R() * 6)
      x += d === 0 ? 1 : d === 1 ? -1 : 0; y += d === 2 ? 1 : d === 3 ? -1 : 0; z += d === 4 ? 1 : d === 5 ? -1 : 0
    }
    counts[key] = (counts[key] || 0) + made
    return made
  }
  if (oresK > 0) for (const ore of ORES) {
    const n = Math.round(W * D / 1000 * ore.per * oresK)
    for (let i = 0; i < n; i++) {
      const x = 2 + Math.floor(R() * (W - 4)), z = 2 + Math.floor(R() * (D - 4)), top = Math.min(ore.y[1], hgt[z * W + x] - 2)
      if (top <= ore.y[0]) continue
      vein(ore.key, x, ore.y[0] + Math.floor(R() * (top - ore.y[0])), z, ore.size[0] + Math.floor(R() * (ore.size[1] - ore.size[0] + 1)))
    }
    // Не меньше нужного: добавочные жилы под сушей ближе к середине мира.
    for (let t = 0; t < 400 && (counts[ore.key] || 0) < ore.min; t++) {
      const x = Math.floor(W / 2 + (R() - 0.5) * W * 0.6), z = Math.floor(D / 2 + (R() - 0.5) * D * 0.6), h = hgt[z * W + x]
      if (h <= sea + 1) continue
      vein(ore.key, x, clamp(Math.min(ore.y[1], h - 3) - Math.floor(R() * 4), 2, H - 2), z, ore.size[1])
    }
  }

  // Свои блоки темы жилами (поле ore): [{ id, key, per }], на тысячу столбцов, не меньше восьми блоков в мире.
  for (const own of Array.isArray(o.own) ? o.own : []) {
    if (!(own.per > 0) || !(own.id > 0)) continue
    const put1 = (x, y, z, n) => { let made = 0; for (let i = 0; i < n * 3 && made < n; i++) { if (inside(x, y, z) && y > 1 && isRock(data[idx(x, y, z)])) { data[idx(x, y, z)] = own.id; made++ } const d = Math.floor(R() * 6); x += d === 0 ? 1 : d === 1 ? -1 : 0; y += d === 2 ? 1 : d === 3 ? -1 : 0; z += d === 4 ? 1 : d === 5 ? -1 : 0 } counts[own.key] = (counts[own.key] || 0) + made }
    const n = Math.round(W * D / 1000 * own.per * 5)
    for (let i = 0; i < n; i++) { const x = 2 + Math.floor(R() * (W - 4)), z = 2 + Math.floor(R() * (D - 4)), top = Math.min(SEA + 6, hgt[z * W + x] - 2); if (top > 5) put1(x, 5 + Math.floor(R() * (top - 5)), z, 3 + Math.floor(R() * 4)) }
    for (let t = 0; t < 400 && (counts[own.key] || 0) < 8; t++) { const x = Math.floor(W / 2 + (R() - 0.5) * W * 0.6), z = Math.floor(D / 2 + (R() - 0.5) * D * 0.6), h = hgt[z * W + x]; if (h > sea + 1) put1(x, Math.max(2, h - 4 - Math.floor(R() * 4)), z, 5) }
  }

  // ---------- старт ----------
  const land = (x, z) => x >= 2 && z >= 2 && x < W - 2 && z < D - 2 && hgt[z * W + x] > sea && data[idx(x, hgt[z * W + x], z)] !== 0 && (!roof || roofAt[z * W + x] - hgt[z * W + x] >= 4)
  let sx = W >> 1, sz = D >> 1
  spiral: for (let r = 0; r < W / 2; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
    const x = (W >> 1) + dx, z = (D >> 1) + dz
    if (!land(x, z) || hgt[z * W + x] < sea + 2) continue
    let flat = true
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(hgt[(z + az) * W + x + ax] - hgt[z * W + x]) > 1) flat = false
    if (flat) { sx = x; sz = z; break spiral }
  }
  // Куда можно дойти от старта по высотам: вверх на блок, вниз на три, вплавь.
  const reach = new Uint8Array(W * D)
  {
    const q = [sz * W + sx]
    reach[q[0]] = 1
    const lev = (i) => (liquid && hgt[i] < sea ? sea : hgt[i])
    for (let n = 0; n < q.length; n++) {
      const i = q[n], x = i % W, z = (i / W) | 0, y = lev(i)
      for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, nz = z + az
        if (nx < 1 || nz < 1 || nx >= W - 1 || nz >= D - 1) continue
        const j = nz * W + nx, d = lev(j) - y
        if (reach[j] || d > 1 || d < -3 || (main.sea === 'lava' && hgt[j] < sea)) continue
        if (roof && roofAt[j] - hgt[j] < 3) continue
        reach[j] = 1; q.push(j)
      }
    }
  }

  // ---------- деревья и растения ----------
  const soilOf = (b) => [ID[b.top], ID.snow, ID.grass]
  function tree(b, x, z, force, second) {
    const t = second ? b.tree2 : b.tree, h = hgt[z * W + x], trunk = ID[t.trunk], crown = ID[t.crown]
    if (!force && (!soilOf(b).includes(data[idx(x, h, z)]) || h <= sea + 1)) return false
    if (x < 4 || z < 4 || x >= W - 4 || z >= D - 4 || data[idx(x, h + 1, z)]) return false
    const air = (xx, y, zz, id) => { if (inside(xx, y, zz) && !data[idx(xx, y, zz)]) data[idx(xx, y, zz)] = id }
    const top = roof ? roofAt[z * W + x] - 1 : H - 2
    const col = (n, id) => { for (let i = 1; i <= n && h + i < top; i++) data[idx(x, h + i, z)] = id }
    const k = Math.floor(R() * 3)
    if (t.kind === 'cactus') { col(1 + k, trunk); return true }
    if (t.kind === 'crystal') { col(2 + k, trunk); if (k) { air(x + 1, h + 1, z, trunk); air(x, h + 1, z + 1, trunk) } return true }
    if (t.kind === 'dead') { col(2 + k, trunk); return true }
    if (t.kind === 'pine') {
      const n = 6 + k; col(n, trunk)
      for (let i = 3; i <= n + 1; i++) { const r = i > n ? 0 : i >= n - 1 ? 1 : (n - i) % 2 ? 2 : 1; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dz) <= r + (r > 1 ? 1 : 0)) air(x + dx, h + i, z + dz, crown) }
      return true
    }
    if (t.kind === 'palm') {
      const n = 5 + k; col(n, trunk)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { air(x + dx, h + n, z + dz, crown); air(x + dx * 2, h + n, z + dz * 2, crown); air(x + dx * 3, h + n - 1, z + dz * 3, crown) }
      air(x, h + n + 1, z, crown); air(x + 1, h + n, z + 1, crown); air(x - 1, h + n, z - 1, crown); air(x + 1, h + n, z - 1, crown); air(x - 1, h + n, z + 1, crown)
      return true
    }
    if (t.kind === 'shroom') {
      const n = 4 + k; col(n, trunk)
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { if (Math.abs(dx) + Math.abs(dz) < 4) air(x + dx, h + n + 1, z + dz, crown); if (Math.max(Math.abs(dx), Math.abs(dz)) === 2 && Math.abs(dx) + Math.abs(dz) < 4) air(x + dx, h + n, z + dz, crown) }
      return true
    }
    // Дуб: крона шаром 5x5 в два слоя и шапка 3x3.
    const n = 4 + k; col(n, trunk)
    for (let dy = n - 1; dy <= n + 1; dy++) { const r = dy > n ? 1 : 2; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (!(Math.abs(dx) === r && Math.abs(dz) === r && (r === 1 || hash(seed, x + dx, dy, z + dz) < 0.6))) air(x + dx, h + dy, z + dz, crown) }
    air(x, h + n + 2, z, crown); air(x + 1, h + n + 2, z, crown); air(x - 1, h + n + 2, z, crown); air(x, h + n + 2, z + 1, crown); air(x, h + n + 2, z - 1, crown)
    return true
  }
  const nearStart = (x, z, r) => Math.abs(x - sx) <= r && Math.abs(z - sz) <= r
  let planted = 0
  if (treesK > 0) {
    for (let cz = 0; cz < D; cz += 6) for (let cx = 0; cx < W; cx += 6) {
      const x = cx + Math.floor(R() * 6), z = cz + Math.floor(R() * 6)
      if (x >= W || z >= D || nearStart(x, z, 2)) { R(); continue }
      const b = biomes[bio[z * W + x]], p = b.tree.n * treesK * (0.25 + fbm2(seed + 97, x / 28, z / 28, 2) * 1.1)
      const tall = !roof || roofAt[z * W + x] - hgt[z * W + x] >= 4
      if (R() < p && tall && tree(b, x, z)) { if (b.tree.trunk === 'wood') planted++ }
      else if (b.tree2 && tall && R() < b.tree2.n * treesK * 0.5 && tree(b, x, z, false, true)) planted++
    }
    // Деревьев с древесиной не меньше шести у старта: без бревна нет ни досок, ни кирки.
    for (let t = 0; t < 300 && planted < 6; t++) {
      const x = sx + Math.floor((R() - 0.5) * 40), z = sz + Math.floor((R() - 0.5) * 40)
      if (x < 4 || z < 4 || x >= W - 4 || z >= D - 4 || nearStart(x, z, 2) || !reach[z * W + x] || hgt[z * W + x] <= sea) continue
      const b = biomes[bio[z * W + x]]
      if (roof && roofAt[z * W + x] - hgt[z * W + x] < 4) continue
      if (tree(b, x, z, true, b.tree.trunk !== 'wood' && !!b.tree2)) planted++
    }
  }
  for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = z * W + x, h = hgt[i], b = biomes[bio[i]]
    if (h <= sea || h + 1 >= H || data[idx(x, h + 1, z)] || data[idx(x, h, z)] === 0 || !soilOf(b).concat(ID.sand, ID.stone).includes(data[idx(x, h, z)])) continue
    const r = hash(seed + 5, x, z), p = b.plants
    data[idx(x, h + 1, z)] = r < p.bush ? ID.bush : r < p.bush + p.flower ? ID.flower : r < p.bush + p.flower + p.tallgrass ? ID.tallgrass : 0
  }

  // ---------- реликвии ----------
  const relics = []
  const base = ID[main.rock] === ID.stone ? ID.brick : ID[main.rock]
  for (let t = 0; t < 9000 && relics.length < nRelics; t++) {
    // Пороги падают с попытками: далеко от старта и друг от друга, потом ближе, под конец где угодно на суше.
    const x = 6 + Math.floor(R() * (W - 12)), z = 6 + Math.floor(R() * (D - 12)), i = z * W + x, far = W * (t < 2000 ? 0.24 : t < 4000 ? 0.14 : t < 6500 ? 0.07 : 0.03), slope = t < 6500 ? 2 : 9
    if (!reach[i] || !land(x, z) || Math.hypot(x - sx, z - sz) < Math.max(4, far) || relics.some((p) => Math.hypot(p[0] - x, p[2] - z) < Math.max(4, far))) continue
    const h = hgt[i]
    let ok = true
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(hgt[(z + dz) * W + x + dx] - h) > slope || (t < 6500 && hgt[(z + dz) * W + x + dx] <= sea)) ok = false
    if (!ok) continue
    // Святилище: площадка 3x3, два столба со светом, реликвия посередине. Над ним чисто.
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (let y = Math.min(h, hgt[(z + dz) * W + x + dx]); y <= h; y++) put(x + dx, y, z + dz, base)
      for (let y = h + 1; y <= h + 4 && (!roof || y < roofAt[i]); y++) put(x + dx, y, z + dz, 0)
      hgt[(z + dz) * W + x + dx] = h
    }
    for (const [dx, dz] of [[-1, -1], [1, 1]]) { put(x + dx, h + 1, z + dz, base); put(x + dx, h + 2, z + dz, ID.lamp) }
    put(x, h + 1, z, ID.relic)
    relics.push([x, h + 1, z])
  }

  // Место старта чистое: два блока воздуха над землёй.
  for (let y = hgt[sz * W + sx] + 1; y <= hgt[sz * W + sx] + 2; y++) put(sx, y, sz, 0)

  // ---------- гравий (живой мир) ----------
  if (o.gravel) {
    const GR = ID.gravel
    // Свой блок темы (жила, id за концом таблицы) стоит на месте породы: он твёрдый, гравием не становится.
    const own = (id) => id >= BLOCKS.length
    const firm = (id) => id !== 0 && (own(id) || BLOCKS[id].solid)
    const nearRelic = (x, z) => relics.some((p) => Math.abs(p[0] - x) <= 2 && Math.abs(p[2] - z) <= 2)
    let shown = 0
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) {
      if (nearStart(x, z, 3) || nearRelic(x, z)) continue
      const c = z * W + x, h = hgt[c], b = biomes[bio[c]], topId = data[idx(x, h, z)], bare = !data[idx(x, h + 1, z)]
      // Снизу вверх: гравий всегда лежит на твёрдом (на породе или на гравии), сам собой не посыплется.
      for (let y = Math.max(3, h - 9); y < h; y++) {
        const i = idx(x, y, z)
        if (!isRock(data[i]) || !firm(data[i - W * D])) continue
        // Карман в породе в 1..8 блоках под поверхностью; пятно на полу пещеры.
        const pocket = h - y <= 8 && noise3(seed + 611, x / 5, y / 3.5, z / 5) > 0.74
        const floor = !data[i + W * D] && hash(seed + 613, x >> 1, y, z >> 1) < 0.34
        if (pocket || floor) data[i] = GR
      }
      if (!bare || !firm(data[idx(x, h - 1, z)]) || h + 1 >= H) continue
      // Берег и мелководье: полосы гальки. Суша: редкие россыпи в два блока глубиной.
      const shore = liquid && h >= sea - 2 && h <= sea + 1 && topId === ID[b.beach] && noise2(seed + 617, x / 5, z / 5) > 0.62
      const patch = h > sea + 1 && reach[c] && (topId === ID[b.top] || topId === ID[b.under]) && noise2(seed + 619, x / 6, z / 6) > 0.8
      if (shore || patch) { data[idx(x, h, z)] = GR; if (patch && firm(data[idx(x, h - 2, z)]) && !own(data[idx(x, h - 1, z)]) && !BLOCKS[data[idx(x, h - 1, z)]].key.endsWith('_ore')) data[idx(x, h - 1, z)] = GR; if (h > sea && reach[c]) shown++ }
    }
    // Гравия на виду не меньше трёх десятков блоков: россыпи 3x3 на суше недалеко от старта.
    for (let t = 0; t < 400 && shown < 30; t++) {
      const a = hash(seed + 631, t, 1) * 6.283, d = 6 + hash(seed + 631, t, 2) * 22, x = Math.round(sx + Math.cos(a) * d), z = Math.round(sz + Math.sin(a) * d)
      if (x < 4 || z < 4 || x >= W - 4 || z >= D - 4 || nearRelic(x, z) || !reach[z * W + x] || hgt[z * W + x] <= sea + 1) continue
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const c = (z + dz) * W + x + dx, h = hgt[c], i = idx(x + dx, h, z + dz)
        if (!reach[c] || h <= sea || nearStart(x + dx, z + dz, 2) || data[i + W * D] || !firm(data[i]) || !firm(data[i - W * D]) || data[i] === GR || data[i] === ID.relic || own(data[i]) || BLOCKS[data[i]].light) continue
        data[i] = GR; shown++
      }
    }
  }
  // ---------- дома (world.houses) ----------
  let houses = []
  if (o.houses > 0) {
    const tree = new Uint8Array(256)
    for (const b of biomes) for (const t of [b.tree, b.tree2]) if (t) { tree[ID[t.trunk]] = 1; tree[ID[t.crown]] = 1 }
    houses = placeHouses({ W, D, H, data, hgt, reach, sea, idx }, Math.min(8, o.houses | 0), { seed, sx, sz, ID, BLOCKS, relics, biome: Array.isArray(o.biomes) ? o.biomes[0] : '', tree })
  }
  for (let i = 0; i < data.length; i++) { const k = BLOCKS[data[i]]; if (k && data[i]) counts[k.key] = (counts[k.key] || 0) + (k.key.endsWith('_ore') ? 0 : 1) }
  // Что за краем мира: гладь жидкости или ровная земля на высоте кромки.
  const rimY = liquid ? sea : hgt[0]
  return { seed, W, D, H, sea, data, hgt, reach, roof, liquid, spawn: [sx + 0.5, hgt[sz * W + sx] + 1, sz + 0.5], relics, counts, trees: planted, houses, rim: { y: rimY, id: liquid || data[idx(0, hgt[0], 0)] }, get, idx }
}
