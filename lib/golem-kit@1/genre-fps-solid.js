/*
 * genre-fps-solid.js: шутер (genre-fps.js) на настоящей геометрии уровня (look3d-collide.js, Octree + Capsule).
 *
 *   fpsSolid(L, T, sim, stage)   // -> Promise<solid | null>: пол, стены, ящики, потолок, лестницы и пандусы уровня
 *
 * Герой ходит капсулой (genre-fps-sim.js setSolid): въезжает по лестнице и пандусу на ящик, сбегает с них, не
 * сползает со склона; враги идут по верху лестницы, если путь лежит через неё; пуля бьёт в ступени. Обломки и
 * гильзы (look3d-boom.js) отскакивают от стен, ящиков и ступеней (L.solid). Лестницы и пандусы рисуются только
 * вместе с геометрией: без аддона Octree (нет файла на сервере) уровень остаётся прежним, на сетке.
 * Выключатель: ?gsolid=0 в адресе. Лестницы задаёт T.level.ramps (genre-fps-level.js rampsOf).
 */
import { P } from './look3d-base.js'
import { loadCollide, makeSolid } from './look3d-collide.js'
import { CS, WALL_H, CRATE_H, WALL, CRATE } from './genre-fps-level.js'

// Высота стен для геометрии: под крышей до потолка, снаружи выше прыжка (вид рисует дома выше, это не важно).
const OUT_H = 4.4
export const solidOn = () => !(typeof location !== 'undefined' && /[?&]gsolid=0\b/.test(location.search || ''))

export function fpsSolid(L, T, sim, stage) {
  if (!solidOn()) return Promise.resolve(null)
  const G = globalThis.Golem
  const p = loadCollide().then((mods) => {
    if (!mods) return null
    const S = buildSolid(L.THREE, mods, sim.level)
    drawRamps(L, T, sim.level, (stage && stage.kit) || {})
    sim.setSolid(S)
    L.solid = S
    return S
  }).catch((e) => { console.warn('[fps] solid:', e && e.message); return null })
  return G && typeof G.loading === 'function' ? G.loading(p) : p
}

// Геометрия уровня: пол, стены полосами по строкам, ящики во всю клетку (как их держит сетка), потолок, лестницы.
export function buildSolid(THREE, mods, lv) {
  const S = makeSolid(THREE, mods), { W, H, g } = lv, half = CS / 2
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  const wallH = lv.roof ? WALL_H + 0.2 : OUT_H
  // Пол и потолок плоскостями (дешевле треугольников во всех кубах дерева).
  S.flat(0, lv.roof ? WALL_H + 0.2 : Infinity)
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      if (g[z * W + x] !== WALL) continue
      let x1 = x
      while (x1 + 1 < W && g[z * W + x1 + 1] === WALL) x1++
      S.box((wx(x) + wx(x1)) / 2, 0, wz(z), (x1 - x + 1) * half, wallH, half)
      x = x1
    }
    for (let x = 0; x < W; x++) if (g[z * W + x] === CRATE) S.box(wx(x), 0, wz(z), half, CRATE_H, half)
  }
  for (const r of lv.ramps || []) S.ramp(wx(r.cx), 0, wz(r.cz), half * 0.86, CRATE_H, half, Math.atan2(r.dx, r.dz))
  // Крыши домов тактической карты (genre-fps-tac-map.js): плита над комнатой, граната от неё отскакивает.
  for (const s of lv.slabs || []) S.box(s.x, s.y, s.z, s.hw, s.h, s.hd)
  return S.build()
}

// Лестница: четыре ступени с кромкой; пандус: наклонная плита с полосами и опорой. Цвета ящиков уровня.
// Ни одна грань не лежит в плоскости другой (Дима 04.12: «модель лестницы дрожит и моргает»): кромка ступени выше её
// верха и впереди подступенка на GAP, бортики отступают от боков ступеней, опора пандуса уже плиты.
const GAP = 0.008
export function drawRamps(L, T, lv, K) {
  const list = lv.ramps || []
  if (!list.length || !L.parts || !L.parts.mesh) return null
  const { W, H } = lv, half = CS / 2, wd = half * 0.86, len = CS + 0.14, n = 4
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  const wood = K.crate || '#b07a46', band = K.band || '#5a3a22', trim = K.trim || '#6b6258', future = T.era === 'future'
  const pieces = []
  for (const r of list) {
    const ox = wx(r.cx) - r.dx * half, oz = wz(r.cz) - r.dz * half
    // Точка на расстоянии t от низа вдоль подъёма; размеры вдоль и поперёк в оси x / z.
    const at = (t, y) => [ox + r.dx * t, y, oz + r.dz * t]
    const size = (a, y, c) => (r.dx ? [a, y, c] : [c, y, a])
    if (r.kind === 'stairs') {
      for (let i = 0; i < n; i++) {
        const d = i === n - 1 ? (len - (CS / n) * i) / 2 : CS / n / 2, t = (CS / n) * i + d, h = CRATE_H * (i + 1) / n
        pieces.push(P('flat', wood, size(d, h / 2, wd), at(t, h / 2)))
        pieces.push(P('flat', band, size(0.04 + GAP / 2, 0.03, wd + 0.01), at((CS / n) * i + 0.04 - GAP / 2, h - 0.03 + GAP), null, future ? 0.8 : 0))
      }
      for (const s of [-1, 1]) {
        const side = r.dx ? [0, 0, s * (wd + 0.03 + GAP)] : [s * (wd + 0.03 + GAP), 0, 0], slope = Math.atan2(CRATE_H, CS)
        const c = at(CS / 2, CRATE_H / 2 + 0.05)
        pieces.push(P('flat', trim, size(Math.hypot(CS, CRATE_H) / 2, 0.05, 0.03), [c[0] + side[0], c[1], c[2] + side[2]], r.dx ? [0, 0, r.dx * slope] : [-r.dz * slope, 0, 0]))
      }
    } else {
      const slope = Math.atan2(CRATE_H, len), l = Math.hypot(len, CRATE_H) / 2, th = 0.06
      const c = at(len / 2, CRATE_H / 2 - th)
      const rot = r.dx ? [0, 0, r.dx * slope] : [-r.dz * slope, 0, 0]
      pieces.push(P('flat', future ? trim : wood, size(l, th, wd), c, rot))
      for (let k = 1; k < 4; k++) pieces.push(P('flat', future ? (L.palette && L.palette.accent) || band : band, size(0.05, th + 0.01, wd + 0.01), at(len * k / 4, CRATE_H * k / 4 - th * 0.2), rot, future ? 0.8 : 0))
      // Опора под верхним краем и бортики по бокам.
      pieces.push(P('flat', trim, size(0.06, CRATE_H / 2 - 0.05, wd - 0.03), at(len - 0.2, CRATE_H / 2 - 0.05)))
    }
  }
  const m = L.parts.mesh(pieces)
  m.receiveShadow = true; m.castShadow = L.quality !== 'low'
  L.scene.add(m)
  return m
}
