/*
 * genre-blocks-atlas.js: текстуры блоков и значки предметов движка genre-blocks.js, нарисованные кодом по точкам.
 * Без three и DOM: на выходе массивы точек RGBA; в текстуру three их кладёт вид, в картинки экрана — genre-blocks-hud.js.
 *
 *   const A = makeAtlas(tiles, colors, { style, seed })   // tiles: [{ name, pattern, color, color2 }]
 *   A.size (сторона в точках), A.data (RGBA, строки снизу вверх, как ждёт DataTexture), A.mips, A.rects (u0 v0 u1 v1 на плитку)
 *   A.index.get(name) -> номер плитки; A.tile(name) -> RGBA 16x16 сверху вниз (для значков экрана)
 *   icon(kind, color) -> RGBA 16x16 значка предмета (stick coal ingot gem apple berry meat pick sword axe)
 *
 * Плитка 16x16 точек. Стиль набора меняет рисунок: у voxel и ретро зерно заметное, у toon, anime, lowpoly и minimal
 * плитки чище, у neon тёмные с яркой кромкой. Уровни уменьшения (mips) считаются в границах плитки: соседние
 * плитки на расстоянии не смешиваются.
 */
import { hash } from './genre-blocks-gen.js'

export const TILE = 16, COLS = 8
// Рисунок плитки по её имени, когда блок его не назвал.
export const PATTERN = {
  grass: 'grass', grass_side: 'turf', dirt: 'soil', stone: 'rock', sand: 'sand', water: 'water', log_top: 'rings', log: 'bark', wood: 'bark', leaves: 'leaves', planks: 'planks', brick: 'brick',
  coal_ore: 'ore', iron_ore: 'ore', gold_ore: 'ore', gem_ore: 'ore', bedrock: 'bedrock', snow: 'snow', snow_side: 'turf', ice: 'ice', glass: 'glass', lava: 'lava', cactus_top: 'rings', cactus: 'cactus',
  lamp: 'lamp', relic: 'relic', flower: 'flower', tallgrass: 'blades', sandstone: 'layers', darkrock: 'rock', metal: 'panel', bush: 'bush', crystal: 'crystal',
  white: 'flat', red: 'flat', yellow: 'flat', green: 'flat', blue: 'flat', black: 'flat', gravel: 'gravel', keg: 'keg', keg_top: 'keg_top',
  bench: 'bench', bench_top: 'bench_top', furnace: 'furnace', furnace_top: 'furnace_top', torch: 'torch',
}
export const PATTERNS = ['grass', 'turf', 'soil', 'rock', 'sand', 'water', 'rings', 'bark', 'leaves', 'cap', 'planks', 'brick', 'ore', 'bedrock', 'snow', 'ice', 'glass', 'lava', 'cactus', 'lamp', 'relic', 'flower', 'blades', 'layers', 'panel', 'bush', 'crystal', 'flat', 'gravel', 'keg', 'keg_top', 'bench', 'bench_top', 'furnace', 'furnace_top', 'torch']
// Стиль: зерно (сила шума), кромка (затемнение края плитки), neon (тёмная плитка с яркой кромкой).
export const STYLE = {
  voxel: { grain: 1, edge: 0 }, '8bit': { grain: 1.15, edge: 0, steps: 4 }, '16bit': { grain: 1, edge: 0, steps: 6 }, '32bit': { grain: 0.9, edge: 0 }, pixel: { grain: 1, edge: 0 },
  toon: { grain: 0.5, edge: 0.1 }, clay: { grain: 0.35, edge: 0.04, light: 0.05 }, anime: { grain: 0.4, edge: 0.07, light: 0.06 }, lowpoly: { grain: 0.3, edge: 0.05 }, minimal: { grain: 0.18, edge: 0.04, light: 0.1 }, neon: { grain: 0.5, edge: 0, neon: 0.6 },
}

export const rgb = (hex) => { let h = String(hex || '#888888').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const lit = (c, k) => mixc(c, k < 0 ? [0, 0, 0] : [255, 255, 255], Math.abs(k))
const NONE = null

// Точка плитки: (x, y сверху вниз, r и r2 случайные 0..1, c цвет, c2 второй цвет, g сила зерна) -> цвет или NONE (пусто).
const DRAW = {
  flat: (x, y, r, r2, c, c2, g) => lit(c, (r - 0.5) * 0.12 * g),
  soil: (x, y, r, r2, c, c2, g) => lit(c, (r - 0.5) * 0.3 * g + (r2 > 0.93 ? -0.25 : r2 < 0.05 ? 0.18 : 0)),
  grass: (x, y, r, r2, c, c2, g) => lit(c, (r - 0.5) * 0.34 * g + (r2 > 0.88 ? 0.16 : r2 < 0.1 ? -0.16 : 0)),
  turf: (x, y, r, r2, c, c2, g, s) => (y < 3 + Math.floor(hash(s, x, 77) * 3) ? lit(c, (r - 0.5) * 0.3 * g + (y === 0 ? 0.08 : 0)) : lit(c2, (r - 0.5) * 0.3 * g + (r2 > 0.93 ? -0.25 : 0))),
  rock: (x, y, r, r2, c, c2, g, s) => { const b = hash(s + 3, x >> 2, (y + (x >> 3)) >> 1); return lit(c, (b - 0.5) * 0.26 * g + (r - 0.5) * 0.12 * g + (r2 > 0.95 ? -0.22 : 0)) },
  sand: (x, y, r, r2, c, c2, g) => lit(c, (r - 0.5) * 0.16 * g + (r2 > 0.94 ? -0.12 : 0)),
  water: (x, y, r, r2, c, c2, g, s) => lit(c, ((y + Math.floor(hash(s, x >> 2, 5) * 4)) % 5 === 0 ? 0.22 : 0) + (r - 0.5) * 0.08 * g),
  rings: (x, y, r, r2, c, c2, g) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? lit(c2, -0.1) : lit(c, (Math.floor(d) % 2 ? -0.14 : 0.04) + (r - 0.5) * 0.1 * g) },
  bark: (x, y, r, r2, c, c2, g, s) => lit(c, (hash(s, x, 9) - 0.5) * 0.3 + (r - 0.5) * 0.14 * g + (hash(s, x, y >> 2) > 0.86 ? -0.2 : 0)),
  leaves: (x, y, r, r2, c, c2, g, s) => (hash(s + 1, x, y) < 0.2 ? NONE : lit(c, (r - 0.5) * 0.4 * g + (r2 > 0.85 ? 0.2 : r2 < 0.2 ? -0.18 : 0))),
  cap: (x, y, r, r2, c, c2, g, s) => { const dot = hash(s, x >> 2, y >> 2) > 0.72 && (x & 3) > 0 && (x & 3) < 3 && (y & 3) > 0 && (y & 3) < 3; return dot ? [245, 240, 232] : lit(c, (r - 0.5) * 0.14 * g) },
  planks: (x, y, r, r2, c, c2, g, s) => { const row = y >> 2, seam = y % 4 === 3 || (x + row * 5) % 16 === 0; return seam ? lit(c, -0.3) : lit(c, (hash(s, row, 3) - 0.5) * 0.14 + (r - 0.5) * 0.12 * g) },
  brick: (x, y, r, r2, c, c2, g, s) => { const row = y >> 2, mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7; return mortar ? [196, 188, 176] : lit(c, (hash(s, (x + (row % 2) * 4) >> 3, row) - 0.5) * 0.24 + (r - 0.5) * 0.1 * g) },
  ore: (x, y, r, r2, c, c2, g, s) => { const n = hash(s + 9, (x + 1) >> 1, (y + 1) >> 1) > 0.6 && hash(s + 4, (x + 2) >> 2, (y + 1) >> 2) > 0.35 && x > 0 && y > 0 && x < 15 && y < 15; return n ? lit(c, (r - 0.5) * 0.3 + (r2 > 0.7 ? 0.25 : 0)) : DRAW.rock(x, y, r, r2, c2, c2, g, s) },
  bedrock: (x, y, r, r2, c, c2, g, s) => lit(c, (hash(s, x >> 1, y >> 1) - 0.5) * 0.7 + (r - 0.5) * 0.2),
  // Снег: пятна голубой тени (наносы по 4 точки), редкие искры и мелкое зерно, чтобы глазу было за что зацепиться.
  snow: (x, y, r, r2, c, c2, g, s) => { const b = hash(s + 5, (x + ((y >> 2) & 1) * 2) >> 2, y >> 2), sh = b < 0.32 ? 0.5 : b < 0.55 ? 0.26 : 0; return lit(mixc(c, [178, 200, 234], r2 < 0.1 ? 0.6 : sh), (r - 0.5) * 0.14 * g + (r2 > 0.965 ? 0.3 : 0) + (b > 0.85 ? 0.05 : 0)) },
  ice: (x, y, r, r2, c, c2, g) => lit(c, ((x + y) % 7 === 0 ? 0.3 : (x - y + 16) % 9 === 0 ? -0.12 : 0) + (r - 0.5) * 0.06 * g),
  glass: (x, y, r, r2, c) => (x === 0 || y === 0 || x === 15 || y === 15 ? lit(c, -0.25) : (x + y === 6 || x + y === 7 || x + y === 20) && x > 1 && y > 1 && x < 14 ? lit(c, 0.6) : NONE),
  lava: (x, y, r, r2, c, c2, g, s) => { const b = hash(s, x >> 2, y >> 2); return b > 0.72 ? [255, 226, 110] : b < 0.2 ? lit(c, -0.45) : lit(c, (r - 0.5) * 0.2) },
  cactus: (x, y, r, r2, c, c2, g) => lit(c, (x % 4 === 0 ? -0.22 : 0) + (x % 4 === 2 && y % 4 === 1 ? 0.5 : 0) + (r - 0.5) * 0.1 * g),
  lamp: (x, y, r, r2, c) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? [92, 66, 40] : d > 6 ? [140, 104, 60] : lit(c, d < 3 ? 0.55 : d < 5 ? 0.25 : 0) },
  relic: (x, y, r, r2, c, c2) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5), e = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return e > 7 ? lit(c, -0.45) : d < 4 ? lit(c2, d < 2 ? 0.6 : 0.15) : d < 5 ? lit(c, -0.35) : lit(c, (r - 0.5) * 0.14 + (e > 6 ? 0.2 : 0)) },
  flower: (x, y, r, r2, c, c2) => { const d = Math.abs(x - 7.5) + Math.abs(y - 4.5); return d < 1.2 ? [255, 236, 130] : d < 3.6 ? lit(c, (r - 0.5) * 0.2) : (x === 7 || x === 8) && y > 6 ? lit(c2, x === 7 ? 0 : -0.15) : (y === 11 && (x === 5 || x === 6)) || (y === 9 && (x === 9 || x === 10)) ? c2 : NONE },
  blades: (x, y, r, r2, c, c2, g, s) => { const h = 4 + Math.floor(hash(s, x, 31) * 11), on = hash(s, x, 32) > 0.38; return on && y >= 16 - h ? lit(c, (r - 0.5) * 0.3 + (y < 18 - h ? 0.2 : 0)) : NONE },
  layers: (x, y, r, r2, c, c2, g, s) => lit(c, (hash(s, 1, y >> 1) - 0.5) * 0.22 + (y % 5 === 4 ? -0.14 : 0) + (r - 0.5) * 0.08 * g),
  panel: (x, y, r, r2, c, c2, g) => { const e = x === 0 || y === 0 || x === 15 || y === 15, riv = (x === 2 || x === 13) && (y === 2 || y === 13); return e ? lit(c, -0.3) : riv ? lit(c, 0.35) : lit(c, (x === 8 || y === 8 ? -0.12 : 0) + (r - 0.5) * 0.06 * g) },
  bush: (x, y, r, r2, c, c2, g, s) => { const d = Math.hypot(x - 7.5, (y - 9.5) * 1.15); return d > 6.6 || (d > 5.4 && r > 0.5) ? (x > 6 && x < 9 && y > 13 ? [110, 78, 46] : NONE) : hash(s + 2, x >> 1, y >> 1) > 0.84 ? c2 : lit(c, (r - 0.5) * 0.36 + (y < 8 ? 0.12 : -0.05)) },
  crystal: (x, y, r, r2, c) => lit(c, ((x + y * 2) % 8 < 2 ? 0.45 : (x * 2 - y + 32) % 9 < 2 ? -0.2 : 0.05) + (r - 0.5) * 0.06),
  // Галька двух тонов с тёмными щелями между камнями.
  gravel: (x, y, r, r2, c, c2, g, s) => { const k = hash(s + 5, (x + (y >> 2)) >> 2, y >> 2), gap = (y & 3) === 3 || ((x + (y >> 2)) & 3) === 3; return gap && r > 0.3 ? lit(c, -0.34) : lit(c, (k - 0.5) * 0.5 + (r - 0.5) * 0.14 * g + (k > 0.8 ? 0.1 : 0)) },
  // Бочонок: клёпки вдоль, два тёмных обруча с заклёпками, красная полоса посередине.
  keg: (x, y, r, r2, c, c2, g, s) => { const hoop = y === 2 || y === 3 || y === 12 || y === 13, band = y > 5 && y < 10; return hoop ? ((x & 3) === 1 && (y === 2 || y === 12) ? [150, 150, 158] : [58, 54, 60]) : band ? lit([196, 58, 44], (y === 6 ? 0.18 : y === 9 ? -0.2 : 0) + (r - 0.5) * 0.1) : lit(c, ((x & 3) === 3 ? -0.3 : (hash(s, x >> 2, 7) - 0.5) * 0.18) + (r - 0.5) * 0.1 * g) },
  // Крышка бочонка: обод, доски и фитиль в середине.
  keg_top: (x, y, r, r2, c, c2, g) => { const d = Math.hypot(x - 7.5, y - 7.5), e = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d < 1.2 ? [44, 40, 44] : d < 2.4 ? [232, 220, 196] : e > 6.6 ? [58, 54, 60] : lit(c, ((y & 3) === 3 ? -0.26 : 0) + (r - 0.5) * 0.12 * g) },
  // Верстак сбоку: светлая столешница, тёмные ножки, на стенке висит молоток.
  bench: (x, y, r, r2, c, c2, g, s) => {
    if (y < 3) return lit(c2, (y === 2 ? -0.3 : 0.08) + (r - 0.5) * 0.1 * g)
    if (x < 2 || x > 13) return lit(c, -0.36 + (r - 0.5) * 0.08)
    if (y > 5 && y < 8 && x > 4 && x < 11) return x === 5 || y === 7 ? [104, 106, 116] : [150, 152, 162]
    if ((x === 7 || x === 8) && y > 7 && y < 13) return x === 7 ? [92, 62, 36] : [70, 48, 28]
    return lit(c, ((y & 3) === 2 ? -0.22 : (hash(s, y >> 2, 5) - 0.5) * 0.14) + (r - 0.5) * 0.1 * g)
  },
  // Столешница верстака: рамка и сетка три на три.
  bench_top: (x, y, r, r2, c, c2, g) => { const e = x === 0 || y === 0 || x === 15 || y === 15, line = x === 5 || x === 10 || y === 5 || y === 10; return e ? lit(c, -0.38) : line ? lit(c, -0.2) : lit(c, 0.05 + (r - 0.5) * 0.12 * g) },
  // Печь сбоку: камень, щель тяги, тёмное устье с углями понизу.
  furnace: (x, y, r, r2, c, c2, g, s) => {
    if (x > 3 && x < 12 && y > 7 && y < 14) return y > 11 ? (r > 0.5 ? [255, 196, 78] : [236, 104, 42]) : y === 11 && r > 0.55 ? [196, 72, 30] : [34, 30, 34]
    if (x > 4 && x < 11 && (y === 3 || y === 4)) return [48, 44, 50]
    const rim = x === 0 || y === 0 || x === 15 || y === 15 || (x > 2 && x < 13 && y > 6 && y < 15)
    return rim ? lit(c, -0.26 + (r - 0.5) * 0.06) : DRAW.rock(x, y, r, r2, c, c2, g, s)
  },
  furnace_top: (x, y, r, r2, c, c2, g, s) => (Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) > 6.6 ? lit(c, -0.24) : DRAW.rock(x, y, r, r2, c, c2, g, s)),
  // Факел: палка и пламя наверху (светлая сердцевина, цвет блока, красная кромка).
  torch: (x, y, r, r2, c) => { const d = Math.abs(x - 7.5) + Math.abs(y - 4) * 0.8; return y < 7 ? (d < 1.3 ? [255, 246, 196] : d < 2.9 ? lit(c, (r - 0.5) * 0.2) : d < 3.7 && r > 0.4 ? [232, 96, 40] : NONE) : x === 7 || x === 8 ? lit([122, 84, 48], x === 8 ? -0.2 : 0) : NONE },
}

// Одна плитка: RGBA 16x16 сверху вниз. t: { name, pattern, color, color2 }.
export function paintTile(t, o = {}) {
  const st = STYLE[o.style] || STYLE.voxel, s = ((o.seed | 0) || 1) * 131 + (t.n | 0) * 17, draw = DRAW[t.pattern] || DRAW.flat
  const cut = t.pattern === 'glass' || t.pattern === 'flower' || t.pattern === 'blades' || t.pattern === 'bush' || t.pattern === 'leaves' || t.pattern === 'torch'
  let c = rgb(t.color), c2 = rgb(t.color2 || t.color)
  if (st.light) { c = lit(c, st.light); c2 = lit(c2, st.light) }
  if (st.neon && !t.glow) { c = mixc(c, [10, 8, 26], st.neon); c2 = mixc(c2, [10, 8, 26], st.neon) }
  const out = new Uint8Array(TILE * TILE * 4)
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    let p = draw(x, y, hash(s, x, y), hash(s + 7, x, y), c, c2, st.grain, s)
    const i = (y * TILE + x) * 4
    if (!p) continue
    const rim = x === 0 || y === 0 || x === 15 || y === 15
    if (st.edge && !cut && (x === 15 || y === 15)) p = lit(p, -st.edge * 2)
    else if (st.edge && !cut && (x === 0 || y === 0)) p = lit(p, st.edge)
    if (st.neon && rim && !cut && !t.glow) p = mixc(p, rgb(t.color), 0.75)
    if (st.steps) { const q = 255 / st.steps; p = [Math.round(p[0] / q) * q, Math.round(p[1] / q) * q, Math.round(p[2] / q) * q] }
    out[i] = Math.max(0, Math.min(255, Math.round(p[0]))); out[i + 1] = Math.max(0, Math.min(255, Math.round(p[1]))); out[i + 2] = Math.max(0, Math.min(255, Math.round(p[2]))); out[i + 3] = 255
  }
  return out
}

// Атлас плиток. tiles: [{ name, pattern, color, color2, glow }].
export function makeAtlas(tiles, o = {}) {
  const rows = Math.max(1, Math.ceil(tiles.length / COLS)), size = Math.max(COLS * TILE, 1 << Math.ceil(Math.log2(rows * TILE)))
  const data = new Uint8Array(size * size * 4), index = new Map(), rects = new Float32Array(tiles.length * 4), raw = []
  const pad = 0.02 / TILE
  tiles.forEach((t, n) => {
    const img = paintTile({ ...t, n }, o), tx = (n % COLS) * TILE, ty = Math.floor(n / COLS) * TILE
    raw.push(img); index.set(t.name, n)
    // Строки текстуры идут снизу вверх: верх плитки выше по v.
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const s = (y * TILE + x) * 4, d = ((ty + TILE - 1 - y) * size + tx + x) * 4; data[d] = img[s]; data[d + 1] = img[s + 1]; data[d + 2] = img[s + 2]; data[d + 3] = img[s + 3] }
    rects[n * 4] = tx / size + pad; rects[n * 4 + 1] = ty / size + pad; rects[n * 4 + 2] = (tx + TILE) / size - pad; rects[n * 4 + 3] = (ty + TILE) / size - pad
  })
  // Уровни уменьшения: среднее четырёх точек; прозрачные не красят соседей, плитка не выходит за свои границы.
  const mips = []
  for (let w = size, src = data; w > 1; w >>= 1) {
    const h = w >> 1, dst = new Uint8Array(h * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let k = 0; k < 4; k++) { const i = ((y * 2 + (k >> 1)) * w + x * 2 + (k & 1)) * 4, al = src[i + 3]; r += src[i] * al; g += src[i + 1] * al; b += src[i + 2] * al; a += al }
      const d = (y * h + x) * 4
      if (a) { dst[d] = r / a; dst[d + 1] = g / a; dst[d + 2] = b / a }
      dst[d + 3] = a >= 510 ? 255 : a >= 255 ? 160 : 0
    }
    mips.push({ data: dst, width: h, height: h })
    src = dst
  }
  return { size, data, mips, rects, index, count: tiles.length, tile: (name) => raw[index.get(name)] || null }
}

// ---------- значки предметов ----------
const ICON = {
  stick: ['', '', '............##..', '...........##...', '..........##....', '.........##.....', '........##......', '.......##.......', '......##........', '.....##.........', '....##..........', '...##...........', '..##............'],
  // A lump of coal: a broken chunk with a flat base and straight edges, lighter facets (m) and a glint (s); its outline
  // has corners and a notch, so it never reads as a round stone or a ring.
  coal: ['', '', '.......##.......', '......####......', '.....##mm#......', '....##mmms##....', '...###mmm####...', '..####m#######..', '..#####m###mm##.', '.######m##mmm##.', '.#####mm###m###.', '.####m#########.', '.##############.', '.##########.....', '', ''],
  ingot: ['', '', '', '', '....#########...', '...#oooooooo##..', '..#oooooooo###..', '.############...', '.############...', '.###########....', '', '', ''],
  gem: ['', '', '....########....', '...#oo#####o#...', '..#oo#######o#..', '.##############.', '..############..', '...##########...', '....########....', '.....######.....', '......####......', '.......##.......'],
  apple: ['', '........=.......', '.......==.......', '....###=####....', '...#oo#######...', '..#oo#########..', '..############..', '..############..', '..############..', '...##########...', '....########....', '.....##..##.....'],
  berry: ['', '......=.........', '.....=.=........', '....=...=.......', '...###..###.....', '..#o###.#o###...', '..#####.#####...', '...###...###....', '......###.......', '.....#o###......', '.....#####......', '......###.......'],
  meat: ['', '', '...........==...', '..........=oo=..', '.....#####.==...', '...#########=...', '..####ooo####...', '..###ooooo###...', '..###ooooo###...', '...###ooo###....', '....#######.....', '......###.......'],
  pick: ['', '..oooooooo......', '.oo######ooo....', '.o##...=###oo...', '......===..##o..', '.....===....#o..', '....===.....#o..', '...===.......o..', '..===...........', '.===............', '.==.............'],
  axe: ['', '.........###....', '........#ooo#...', '.......=#oo###..', '......===#####..', '.....===.####...', '....===...##....', '...===..........', '..===...........', '.===............', '.==.............'],
  sword: ['', '............###.', '...........#oo#.', '..........#oo#..', '.........#oo#...', '........#oo#....', '..=....#oo#.....', '..==..#oo#......', '...==#oo#.......', '....===#........', '...=====........', '..==..==........', '.==....==.......'],
}
// Значок 16x16: # цвет, o светлее, = цвет рукояти (дерево). kind из ICON или ключ предмета (pick_wood -> pick).
export function icon(kind, color, handle = '#8a5a34') {
  const rows = ICON[kind] || ICON[String(kind).split('_')[0]] || ICON.gem, c = rgb(color), h = rgb(handle), out = new Uint8Array(TILE * TILE * 4)
  // Тёмный предмет (уголь) на тёмной панели не виден: блик ярче и светлая кайма в одну точку по контуру.
  const dark = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 70
  for (let y = 0; y < TILE; y++) { const row = rows[y] || ''; for (let x = 0; x < TILE; x++) { const ch = row[x]; if (!ch || ch === '.') continue; const p = ch === 'o' ? lit(c, dark ? 0.6 : 0.4) : ch === 'm' ? lit(c, 0.24) : ch === 's' ? lit(c, 0.82) : ch === '=' ? h : c, i = (y * TILE + x) * 4; out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2]; out[i + 3] = 255 } }
  if (dark) {
    const full = (x, y) => x >= 0 && y >= 0 && x < TILE && y < TILE && out[(y * TILE + x) * 4 + 3] === 255
    const rim = []
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (!full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1))) rim.push((y * TILE + x) * 4)
    // A mid grey rim on the lit side only (top and left): a rim all round made the lump look like a ring.
    for (const i of rim) { const x = (i >> 2) % TILE, y = (i >> 2) / TILE | 0; if (!full(x + 1, y) && !full(x, y + 1)) continue; out[i] = 104; out[i + 1] = 106; out[i + 2] = 116; out[i + 3] = 254 }
  }
  return out
}
export const ICON_OF = { stick: 'stick', coal: 'coal', iron: 'ingot', gold: 'ingot', gem: 'gem', apple: 'apple', berry: 'berry', meat: 'meat' }
