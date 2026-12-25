/*
 * genre-flight-props.js: наземные цели и мелочи мира движка полётов genre-flight.js: техника, ангары, радар,
 * топливные баки, корабли, зенитка (узел gun), ракетная установка (узел rack), кольцо гонки и россыпь деревьев и
 * домов (сразу простые фигуры, потом модели golem-world@1 и golem-city@1, если они пришли).
 *
 *   groundModel(L, sub, { color, team, seed }) -> Group в метрах, стоит на y = 0, смотрит на −z
 *   ringMesh(L, r) -> Mesh кольца радиуса r в плоскости xy (смотрит вдоль +z); mesh.userData.setState('next'|'later'|'done')
 *   makeScatter(L, T, W, tier) -> { group, setTier(tier), dispose() }
 */
import * as THREE from 'three'
import { loadWorldLib } from './look3d-world-lib.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
function rngOf(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function h2(x, z, s = 0) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 982451653); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz)
  const a = h2(ix, iz, s), b = h2(ix + 1, iz, s), c = h2(ix, iz + 1, s), d = h2(ix + 1, iz + 1, s)
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

// ---------- материалы ----------
const mats = new Map()
function mat(color, o = {}) {
  const key = color + JSON.stringify(o)
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0.2, flatShading: !!o.flat, ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}) }))
  return mats.get(key)
}
const TEAM = ['#5b6b45', '#8a7a55']
function part(g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, m)
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz)
  mesh.castShadow = true; mesh.receiveShadow = true
  g.add(mesh)
  return mesh
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const cyl = (r1, r2, h, s = 12) => new THREE.CylinderGeometry(r1, r2, h, s)

// ---------- наземные модели ----------
export function groundModel(L, sub, o = {}) {
  const g = new THREE.Group()
  g.name = 'ground-' + sub
  const team = o.team === 0 ? 0 : 1
  const main = o.color || TEAM[team]
  const M = mat(main, { rough: 0.8 }), D = mat('#2b2f33', { rough: 0.6, metal: 0.5 }), G = mat('#3a3f36', { rough: 0.9 })
  switch (sub) {
    case 'tank': {
      part(g, box(3.6, 1.3, 7), M, 0, 1.2, 0)
      part(g, box(4, 0.9, 7.4), G, 0, 0.55, 0)
      const tur = new THREE.Group(); tur.name = 'turret'; tur.position.set(0, 2.2, 0.4); g.add(tur)
      part(tur, box(2.6, 0.9, 3.2), M, 0, 0, 0)
      part(tur, cyl(0.16, 0.2, 5, 8), D, 0, 0.1, -3.6, Math.PI / 2)
      break
    }
    case 'convoy':
    case 'truck': {
      part(g, box(2.5, 2.2, 2.4), M, 0, 1.7, -2.8)
      part(g, box(2.5, 0.5, 8), D, 0, 0.8, 0)
      part(g, box(2.6, 2.6, 5.2), sub === 'convoy' ? mat('#6d6a52') : M, 0, 2.3, 1.2)
      for (const z of [-2.8, 0.6, 2.6]) for (const x of [-1.25, 1.25]) part(g, cyl(0.55, 0.55, 0.4, 10), D, x, 0.55, z, 0, 0, Math.PI / 2)
      part(g, box(2.3, 0.9, 0.1), mat('#9fb6c4', { rough: 0.1, metal: 0.6 }), 0, 2.2, -4.01)
      break
    }
    case 'hangar': {
      // Полуцилиндр: ось вдоль z, свод сверху.
      const h = new THREE.CylinderGeometry(11, 11, 34, 16, 1, false, Math.PI / 2, Math.PI)
      part(g, h, mat('#7b8078', { rough: 0.7, metal: 0.35 }), 0, 0, 0, Math.PI / 2, 0, 0)
      part(g, box(20, 10, 0.4), D, 0, 5, -17.1)
      part(g, box(24, 0.3, 40), mat('#55574f'), 0, 0.15, 0)
      break
    }
    case 'radar': {
      part(g, box(6, 3, 6), M, 0, 1.5, 0)
      part(g, cyl(0.5, 0.8, 9, 8), D, 0, 7.5, 0)
      const dish = new THREE.Group(); dish.name = 'dish'; dish.position.set(0, 12.4, 0); g.add(dish)
      part(dish, new THREE.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), mat('#d9dde0', { rough: 0.4, metal: 0.3 }), 0, 0, 0, -Math.PI / 2 - 0.35)
      part(dish, box(0.3, 0.3, 3), D, 0, 0, -1.6)
      break
    }
    case 'fuel': {
      const W = mat('#cfd3cf', { rough: 0.45, metal: 0.4 })
      for (const [x, z, r] of [[-7, 0, 5], [5, -4, 4], [5, 7, 3.6]]) { part(g, cyl(r, r, r * 1.3, 20), W, x, r * 0.65, z); part(g, cyl(r * 1.02, r * 1.02, 0.4, 20), mat('#b04a3a'), x, r * 1.3, z) }
      part(g, box(26, 0.3, 24), mat('#5d5e58'), 0, 0.15, 0)
      break
    }
    case 'boat':
    case 'ship': {
      const big = sub === 'ship', L0 = big ? 64 : 18, B = big ? 10 : 4
      const hull = new THREE.Shape()
      hull.moveTo(-B / 2, L0 / 2); hull.lineTo(B / 2, L0 / 2); hull.lineTo(B / 2, -L0 * 0.25); hull.lineTo(0, -L0 / 2); hull.lineTo(-B / 2, -L0 * 0.25); hull.closePath()
      const hg = new THREE.ExtrudeGeometry(hull, { depth: big ? 6 : 2.4, bevelEnabled: false })
      hg.rotateX(-Math.PI / 2)
      part(g, hg, mat(o.color || '#5f6a73', { rough: 0.6, metal: 0.35 }), 0, -1.6, 0)
      part(g, box(B * 0.6, big ? 6 : 2, L0 * 0.25), mat('#7d8790', { rough: 0.6 }), 0, big ? 7 : 1.8, L0 * 0.08)
      if (big) {
        part(g, cyl(0.4, 0.9, 10, 6), D, 0, 14, L0 * 0.05)
        const gun = new THREE.Group(); gun.name = 'gun'; gun.rotation.order = 'YXZ'; gun.position.set(0, 5.4, -L0 * 0.28); g.add(gun)
        part(gun, box(3, 1.4, 3.4), M, 0, 0, 0)
        part(gun, cyl(0.18, 0.18, 5, 8), D, 0, 0.2, -2.8, Math.PI / 2)
      }
      break
    }
    case 'aa': {
      part(g, cyl(3.2, 3.6, 1, 10), G, 0, 0.5, 0)
      const ring = mat('#6b6a5a')
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; part(g, box(2.2, 1.2, 1.2), ring, Math.cos(a) * 4.2, 0.6, Math.sin(a) * 4.2, 0, -a) }
      const gun = new THREE.Group(); gun.name = 'gun'; gun.rotation.order = 'YXZ'; gun.position.set(0, 2.1, 0); g.add(gun)
      part(gun, box(1.8, 1.2, 1.8), M, 0, 0, 0)
      for (const x of [-0.45, 0.45]) part(gun, cyl(0.09, 0.11, 3.6, 6), D, x, 0.2, -2, Math.PI / 2)
      break
    }
    case 'sam': {
      part(g, box(2.8, 1.4, 8), M, 0, 1.3, 0)
      for (const z of [-2.8, 0, 2.8]) for (const x of [-1.4, 1.4]) part(g, cyl(0.6, 0.6, 0.5, 10), D, x, 0.6, z, 0, 0, Math.PI / 2)
      const rack = new THREE.Group(); rack.name = 'rack'; rack.rotation.order = 'YXZ'; rack.position.set(0, 2.4, 1); g.add(rack)
      part(rack, box(2.4, 0.4, 1), D, 0, 0, 0)
      const tube = mat('#c8ccc4', { rough: 0.5 })
      for (const x of [-0.6, 0.6]) for (const y of [0.5, 1.2]) part(rack, cyl(0.28, 0.28, 5.4, 8), tube, x, y, -2.2, Math.PI / 2)
      break
    }
    default:
      part(g, box(4, 3, 6), M, 0, 1.5, 0)
  }
  g.userData.sub = sub
  return g
}

// ---------- кольцо гонки ----------
export function ringMesh(L, r) {
  const tor = new THREE.TorusGeometry(r, Math.max(0.6, r * 0.07), 10, 48)
  const disc = new THREE.CircleGeometry(r * 0.96, 40)
  // Две части одной сетки: обод (материал 0) и мягкий диск внутри (материал 1).
  const g = new THREE.BufferGeometry()
  const merge = [tor.toNonIndexed(), disc.toNonIndexed()]
  const n0 = merge[0].attributes.position.count, n1 = merge[1].attributes.position.count
  const pos = new Float32Array((n0 + n1) * 3), nrm = new Float32Array((n0 + n1) * 3)
  pos.set(merge[0].attributes.position.array, 0); pos.set(merge[1].attributes.position.array, n0 * 3)
  nrm.set(merge[0].attributes.normal.array, 0); nrm.set(merge[1].attributes.normal.array, n0 * 3)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  g.addGroup(0, n0, 0); g.addGroup(n0, n1, 1)
  tor.dispose(); disc.dispose(); merge.forEach((m) => m.dispose())
  const accent = new THREE.Color((L.palette && L.palette.gold) || '#ffcc33')
  const rim = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.1, transparent: true, opacity: 1 })
  const fill = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(g, [rim, fill])
  mesh.name = 'ring'
  const later = new THREE.Color('#e8f2ff'), done = new THREE.Color('#4ee07a')
  mesh.userData.setState = (s) => {
    const c = s === 'next' ? accent : s === 'done' ? done : later
    rim.color.copy(c); rim.emissive.copy(c)
    rim.emissiveIntensity = s === 'next' ? 2.2 : s === 'done' ? 0.6 : 0.45
    rim.opacity = s === 'done' ? 0.25 : s === 'next' ? 1 : 0.6
    fill.color.copy(c)
    fill.opacity = s === 'next' ? 0.12 : 0
  }
  mesh.userData.setState('later')
  return mesh
}

// ---------- россыпь деревьев и домов ----------
// Простые фигуры с цветами вершин (пока модели не пришли или если их нет).
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  if (g !== geo) geo.dispose()
  return g
}
function joinGeo(list) {
  let n = 0
  for (const g of list) n += g.attributes.position.count
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3)
  let o = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3)
    o += g.attributes.position.count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.computeBoundingBox(); out.computeBoundingSphere()
  return out
}
const at = (g, x, y, z) => { g.translate(x, y, z); return g }
const FALLBACK = {
  pine: () => joinGeo([colored(at(cyl(0.3, 0.4, 2, 5), 0, 1, 0), '#5a3d26'), colored(at(new THREE.ConeGeometry(2.2, 6.5, 7), 0, 5, 0), '#2f5a32')]),
  round: () => joinGeo([colored(at(cyl(0.3, 0.45, 2.6, 5), 0, 1.3, 0), '#5a3d26'), colored(at(new THREE.IcosahedronGeometry(2.6, 0), 0, 4.4, 0), '#4f7a36')]),
  palm: () => joinGeo([colored(at(cyl(0.25, 0.4, 7, 5), 0, 3.5, 0), '#7a5a3a'), colored(at(new THREE.ConeGeometry(3.4, 1.4, 6), 0, 7.2, 0), '#3f7a32')]),
  house: () => { const r = new THREE.ConeGeometry(6.2, 3, 4); r.rotateY(Math.PI / 4); r.scale(1, 1, 0.85); return joinGeo([colored(at(box(8, 5, 7), 0, 2.5, 0), '#d8cdb8'), colored(at(r, 0, 6.5, 0), '#9a4a3a')]) },
  tower: () => joinGeo([colored(at(box(12, 1, 12), 0, 0.5, 0), '#6d7680'), colored(at(box(11, 1, 11), 0, 1, 0), '#9aa7b4')]),
  block: () => joinGeo([colored(at(box(16, 1, 12), 0, 0.5, 0), '#b8b2a6')]),
}
// Высота, к которой приводим модель (м): с воздуха мелкое не видно, деревья чуть крупнее жизни.
const TARGET = { pine: 15, round: 13, palm: 13, house: 9, tower: 1, block: 1 }
const LIB = {
  pine: ['pine_tall', 'pine_round', 'pine_b'], round: ['tree_oak', 'tree_a', 'tree_round', 'tree_fat'], palm: ['c:palm', 'c:palm_short'],
  house: ['cottage_a', 'cottage_c', 'cottage_e', 'cottage_g', 'cottage_k'], tower: ['c:far_a', 'c:far_b', 'c:far_d', 'c:far_f', 'c:far_h'], block: ['c:far_wide_a', 'c:far_wide_b'],
}
const TREES = { high: 5200, mid: 2800, low: 1100 }
const HOUSES = { high: 1600, mid: 900, low: 420 }

export function makeScatter(L, T, W, tier = 'high') {
  const group = new THREE.Group()
  group.name = 'flight-scatter'
  if (W.space) return { group, setTier() {}, dispose() {} }
  const rnd = rngOf((T.seed | 0) * 31 + 17)
  const items = { pine: [], round: [], palm: [], house: [], tower: [], block: [] }
  const kindTree = W.kind === 'snow' || W.kind === 'mountains' ? 'pine' : W.kind === 'islands' || W.kind === 'ocean' ? 'palm' : 'round'
  const RW = W.runway, CR = W.R * 0.6
  const clear = (x, z) => !(RW && Math.abs(x - RW.x) < RW.wid * 3 && Math.abs(z - RW.z) < RW.len * 0.7)
  const slopeOk = (x, z, h, lim) => Math.abs(W.height(x + 10, z) - h) < lim && Math.abs(W.height(x, z + 10) - h) < lim
  const okLand = (x, z, h) => h > 3 && !(W.sea && h < 4) && clear(x, z)
  // Деревья: лесные пятна по шуму, в каньоне редко и наверху.
  const nTrees = Math.round(TREES.high * (T.world.trees || 0))
  const isles = W.sea && W.isles ? W.isles : null
  for (let tries = 0, made = 0; made < nTrees && tries < nTrees * 8; tries++) {
    let x, z
    if (isles && isles.length) { const I = isles[Math.floor(rnd() * isles.length)]; const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * I.r * 1.1; x = I.x + Math.cos(a) * d; z = I.z + Math.sin(a) * d }
    else { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * CR; x = Math.cos(a) * d; z = Math.sin(a) * d }
    if (!isles && vnoise(x / 700, z / 700, T.seed) < 0.48) continue
    const h = W.height(x, z)
    if (!okLand(x, z, h) || !slopeOk(x, z, h, 7)) continue
    if (kindTree === 'pine' && h > 1250) continue
    const kind = kindTree === 'palm' && h > 60 ? 'round' : kindTree === 'round' && h > 520 ? 'pine' : kindTree
    items[kind].push({ x, y: h - 0.3, z, r: rnd() * Math.PI * 2, s: 0.75 + rnd() * 0.6 })
    made++
  }
  // Дома: город кварталами, у полей хутора, на островах посёлки у берега.
  const cityK = T.world.city || 0
  const nHouses = Math.round(HOUSES.high * cityK)
  if (W.kind === 'city') {
    const core = W.R * 0.38, cell = 64
    for (let gx = -core; gx <= core; gx += cell) for (let gz = -core; gz <= core; gz += cell) {
      if (items.tower.length + items.block.length + items.house.length >= nHouses) break
      const d = Math.hypot(gx, gz)
      if (d > core || rnd() > 0.85 - d / core * 0.35) continue
      const x = gx + (rnd() - 0.5) * 14, z = gz + (rnd() - 0.5) * 14, h = W.height(x, z)
      if (!clear(x, z) || !slopeOk(x, z, h, 4)) continue
      const down = 1 - d / core
      if (down > 0.55 && rnd() < down) items.tower.push({ x, y: h, z, r: Math.floor(rnd() * 4) * Math.PI / 2, s: 1, hgt: 30 + down * down * 120 * (0.6 + rnd() * 0.8) })
      else if (rnd() < 0.55) items.block.push({ x, y: h, z, r: Math.floor(rnd() * 4) * Math.PI / 2, s: 1, hgt: 10 + rnd() * 18 })
      else items.house.push({ x, y: h, z, r: Math.floor(rnd() * 4) * Math.PI / 2, s: 0.9 + rnd() * 0.3 })
    }
  } else if (nHouses > 0) {
    const villages = Math.max(1, Math.round(nHouses / 9))
    for (let v = 0; v < villages; v++) {
      let cx, cz
      if (isles && isles.length) { const I = isles[v % isles.length]; const a = rnd() * Math.PI * 2; cx = I.x + Math.cos(a) * I.r * 0.75; cz = I.z + Math.sin(a) * I.r * 0.75 }
      else { const a = rnd() * Math.PI * 2, d = 300 + Math.sqrt(rnd()) * CR; cx = Math.cos(a) * d; cz = Math.sin(a) * d }
      const n = 5 + Math.floor(rnd() * 8)
      for (let i = 0; i < n; i++) {
        const x = cx + (rnd() - 0.5) * 160, z = cz + (rnd() - 0.5) * 160, h = W.height(x, z)
        if (!okLand(x, z, h) || !slopeOk(x, z, h, 3)) continue
        items.house.push({ x, y: h - 0.2, z, r: rnd() * Math.PI * 2, s: 0.85 + rnd() * 0.4 })
      }
    }
  }

  // Пачки: по одной на вид; геометрия сначала простая, матрицы пересобираются при смене модели.
  const packs = []
  const mat0 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: T.style !== 'real' })
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  function fill(pk) {
    const g = pk.mesh.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    const bb = g.boundingBox, gh = Math.max(0.01, bb.max.y - bb.min.y), gw = Math.max(0.01, bb.max.x - bb.min.x), gd = Math.max(0.01, bb.max.z - bb.min.z)
    pk.list.forEach((it, i) => {
      q.setFromAxisAngle(up, it.r)
      if (pk.kind === 'tower' || pk.kind === 'block') s3.set((pk.kind === 'tower' ? 12 : 18) / gw, it.hgt / gh, (pk.kind === 'tower' ? 12 : 12) / gd)
      else { const k = (TARGET[pk.kind] / gh) * it.s; s3.set(k, k, k) }
      p3.set(it.x, it.y - bb.min.y * s3.y, it.z)
      pk.mesh.setMatrixAt(i, m4.compose(p3, q, s3))
    })
    pk.mesh.instanceMatrix.needsUpdate = true
    pk.mesh.computeBoundingSphere()
  }
  for (const kind of Object.keys(items)) {
    const list = items[kind]
    if (!list.length) continue
    const mesh = new THREE.InstancedMesh(FALLBACK[kind](), mat0, list.length)
    mesh.castShadow = false; mesh.receiveShadow = true
    mesh.name = 'scatter-' + kind
    const pk = { kind, list, mesh }
    fill(pk)
    // Оттенок домов: лёгкий разброс.
    if (kind !== 'pine' && kind !== 'round' && kind !== 'palm') {
      const c = new THREE.Color()
      list.forEach((_, i) => { const k = 0.82 + h2(i, 7) * 0.28; c.setRGB(k, k * (0.96 + h2(i, 3) * 0.06), k * (0.94 + h2(i, 5) * 0.08)); mesh.setColorAt(i, c) })
    }
    packs.push(pk)
    group.add(mesh)
  }
  function setTier(t) {
    const k = { high: 1, mid: 0.55, low: 0.22 }[t] || 0.55
    for (const pk of packs) pk.mesh.count = Math.max(1, Math.round(pk.list.length * k))
  }
  setTier(tier)
  let dead = false
  // Модели из библиотек: одна случайная модель вида на пачку (разнообразие даёт поворот и масштаб).
  if (packs.length && typeof document !== 'undefined' && typeof fetch === 'function') {
    const wp = new Set(), cp = new Set()
    for (const pk of packs) for (const n of LIB[pk.kind]) { if (n.startsWith('c:')) cp.add(n === 'c:palm' || n === 'c:palm_short' ? 'props' : 'far'); else wp.add(pk.kind === 'house' ? 'village' : 'nature') }
    Promise.resolve(loadWorldLib([...wp], [...cp])).then((lib) => {
      if (!lib || dead) return
      for (const pk of packs) {
        const names = LIB[pk.kind].filter((n) => lib.has(n))
        if (!names.length) continue
        const src = lib.geo(names[Math.floor(h2(T.seed, pk.list.length) * names.length)])
        if (!src) continue
        const old = pk.mesh.geometry
        pk.mesh.geometry = src
        pk.shared = true
        old.dispose()
        fill(pk)
      }
    }).catch(() => {})
  }
  return {
    group, setTier,
    counts: () => Object.fromEntries(packs.map((p) => [p.kind, p.list.length])),
    dispose() { dead = true; for (const pk of packs) if (!pk.shared) pk.mesh.geometry.dispose(); mat0.dispose() },
  }
}
