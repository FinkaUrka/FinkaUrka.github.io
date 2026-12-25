/*
 * look3d-plane.js: летающая машина, собранная кодом, для движка полётов genre-flight.js (и F.plane кузницы):
 * реактивный истребитель, винтовой, вертолёт, звездолёт и дракон. Форма из сечений и профилей крыла, краска на
 * холсте, подвижные рули на шарнирах, сопла с факелом форсажа (look3d-plane-geo.js).
 * Силуэты выдуманные: ни знаков, ни надписей, ни названий настоящих машин; сторона видна по цвету accent.
 *
 *   const pl = makePlane({ kind: 'jet', seed: 7, camo: 'sea', color: null, accent: '#2f7de1', style: 'real', quality: 'high' }, THREE)
 *   scene.add(pl.root)     // нос в −z, y вверх, метры; центр масс около нуля
 *   pl.set({ pitch, roll, yaw, throttle, boost, gear, t, dt, speed, dead, fire })   // каждый кадр
 *   pl.stores(n)           // видно только первые n ракет или бомб (пущенные пропадают)
 *   pl.muzzles, pl.hard, pl.exhaust, pl.tips, pl.eye   // точки в координатах pl.root
 *   pl.size                // { len, span, height }
 *   pl.dispose()
 *
 * THREE вторым параметром или полем o.THREE (как look3d-tank.js: файл грузится и в тестах на node).
 * kind: jet | prop | heli | ship | creature; зерно меняет силуэт (тип фюзеляжа, крыло, кили, сопла, число лопастей).
 * gear по умолчанию 0 (убрано); у вертолёта полозья и колёса не убираются, у дракона шасси нет.
 */
import { rng, loftBody, loftWing, loftFin, fan, burnerMaterial, vaporMaterial, nozzle, materials, paintColors } from './look3d-plane-geo.js'

export const PLANE_KINDS = ['jet', 'prop', 'heli', 'ship', 'creature']
const FLAT = ['lowpoly', 'voxel', 'minimal', '8bit', '16bit', '32bit']
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lerp = (a, b, t) => a + (b - a) * t
const pickOf = (r, list) => list[Math.floor(r() * list.length) % list.length]

// ---------- общие помощники сборки ----------
function kit(c) {
  const { THREE } = c
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = c.body) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }
  const group = (x = 0, y = 0, z = 0, parent = c.body) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g }
  // Цилиндр вдоль оси z.
  const tube = (r1, r2, len, seg) => { const g = new THREE.CylinderGeometry(r1, r2, len, seg || c.S.cyl); g.rotateX(Math.PI / 2); return g }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const fx = (m) => { m.userData.fx = true; return m }
  // Огонёк: точка-лампа (навигационные огни, мигалки).
  const lamp = (color, x, y, z, rad = 0.085, parent = c.body) => fx(mesh(new THREE.SphereGeometry(rad, 6, 6), c.M.light(color), x, y, z, parent))
  return { mesh, group, tube, V, fx, lamp }
}
// Сечение тела в точке z (между соседними сечениями).
function stAt(st, z) {
  let i = 0
  while (i < st.length - 2 && st[i + 1].z < z) i++
  const a = st[i], b = st[i + 1], t = clamp((z - a.z) / (b.z - a.z || 1), 0, 1)
  const o = { z }
  for (const k of ['rx', 'ryTop', 'ryBot', 'yOff', 'chine', 'spine', 'bellyFlat', 'twinSplit']) o[k] = lerp(a[k] || 0, b[k] || 0, t)
  return o
}
const grow = (s, k) => ({ ...s, rx: s.rx * k, ryTop: s.ryTop * k, ryBot: s.ryBot * k })
// Пропеллер: кок и лопасти в группе (крутить rotation.z) и полупрозрачный диск размытия.
function propeller(c, k, x, y, z, rad, blades, spinR, parent) {
  const { THREE, M } = c
  const g = k.group(x, y, z, parent || c.body)
  const spin = k.group(0, 0, 0, g)
  const sp = new THREE.ConeGeometry(spinR, spinR * 2.4, c.S.cyl); sp.rotateX(-Math.PI / 2)
  k.mesh(sp, M.hull2, 0, 0, -spinR * 0.9, spin)
  for (let i = 0; i < blades; i++) {
    const b = new THREE.Group(); b.rotation.z = (i / blades) * Math.PI * 2; spin.add(b)
    const bl = k.mesh(new THREE.BoxGeometry(0.2, rad, 0.05), M.dark, 0, rad * 0.5 + spinR * 0.3, 0, b)
    bl.rotation.y = 0.35
    k.mesh(new THREE.BoxGeometry(0.21, 0.14, 0.06), M.accent, 0, rad + spinR * 0.25, 0, b)
  }
  const disc = k.fx(k.mesh(new THREE.CircleGeometry(rad + spinR * 0.3, 28), new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), 0, 0, -0.04, g))
  c.M.list.push(disc.material)
  c.P.props.push({ spin, disc, dir: c.r() < 0.5 ? 1 : -1 })
  return g
}
// Бомба или ракета подвески (группа, ось вдоль z).
function store(c, k, kind, x, y, z) {
  const { THREE, M } = c
  const g = k.group(x, y, z)
  if (kind === 'bomb') {
    k.mesh(loftBody(THREE, [{ z: -0.95, rx: 0.03, ryTop: 0.03, ryBot: 0.03 }, { z: -0.6, rx: 0.2, ryTop: 0.2, ryBot: 0.2 }, { z: 0.45, rx: 0.2, ryTop: 0.2, ryBot: 0.2 }, { z: 0.95, rx: 0.05, ryTop: 0.05, ryBot: 0.05 }], 10), M.hull2, 0, 0, 0, g)
    for (const a of [0, Math.PI / 2]) { const f = k.mesh(new THREE.BoxGeometry(0.5, 0.02, 0.3), M.dark, 0, 0, 0.85, g); f.rotation.z = a }
  } else if (kind === 'pod') {
    k.mesh(k.tube(0.26, 0.26, 1.6, 10), M.hull2, 0, 0, 0, g)
    k.mesh(new THREE.CircleGeometry(0.22, 10), M.dark, 0, 0, -0.81, g).rotation.y = Math.PI
  } else {
    const len = kind === 'long' ? 3.35 : 2.85, rad = kind === 'long' ? 0.088 : 0.074
    k.mesh(k.tube(rad, rad, len, 8), M.white, 0, 0, 0, g)
    const nose = new THREE.ConeGeometry(rad, 0.38, 8); nose.rotateX(-Math.PI / 2)
    k.mesh(nose, M.dark, 0, 0, -len / 2 - 0.19, g)
    k.mesh(k.tube(rad * 1.04, rad * 1.04, 0.14, 8), M.accent, 0, 0, -len * 0.28, g)
    for (const [fz, span] of [[len * 0.42, 0.48], [-len * 0.32, 0.34]]) {
      k.mesh(new THREE.BoxGeometry(span, 0.025, 0.32), M.dark, 0, 0, fz, g)
      k.mesh(new THREE.BoxGeometry(0.025, span, 0.32), M.dark, 0, 0, fz, g)
    }
  }
  c.P.stores.push(g)
  return g
}
// Стойка шасси с колесом.
function leg(c, k, x, z, h, rad, parent) {
  const { THREE, M } = c
  k.mesh(new THREE.CylinderGeometry(0.068, 0.058, h, 8), M.metal, x, -h * 0.5 - 0.14, z, parent)
  const w = new THREE.CylinderGeometry(rad, rad, 0.24, c.S.cyl); w.rotateZ(Math.PI / 2)
  k.mesh(w, M.tire, x, -h - 0.1, z, parent)
}
// Сопло реактивное (жар и факел) в точке; ось назад (+z).
function jetNozzle(c, k, shape, rad, x, y, z, burner) {
  const n = nozzle(c.THREE, shape, rad, c.M, burner, c.lo)
  n.g.position.set(x, y, z)
  c.body.add(n.g)
  for (const p of n.plumes) { p.userData.fx = true; c.P.plumes.push(p) }
  c.M.list.push(n.glow)
  c.P.exhaust.push(k.V(x, y, z + 1.4))
}

// ---------- реактивный истребитель ----------
// Пять семейств фюзеляжа (без имён): A, C, D, E с двумя двигателями, B с одним.
const FUSE = [
  [[-10.5, 0.015, 0.015, 0.015, -0.05], [-9.8, 0.24, 0.22, 0.2, -0.04], [-8.6, 0.52, 0.48, 0.44, -0.02], [-7.1, 0.76, 0.68, 0.56, 0.02], [-5.4, 0.88, 0.76, 0.62, 0.06, 0, 0.08], [-3.5, 1.12, 0.78, 0.64, 0.08, 0, 0.28, 0.4], [-1.4, 1.65, 0.78, 0.64, 0.08, 0, 0.34, 0.55], [1.4, 1.72, 0.76, 0.62, 0.08, 0, 0.26, 0.55, 0.25], [4.2, 1.66, 0.72, 0.58, 0.06, 0, 0.14, 0, 0.62], [6.4, 1.54, 0.66, 0.54, 0.04, 0, 0, 0, 0.85], [7.05, 1.44, 0.6, 0.5, 0.04, 0, 0, 0, 0.92]],
  [[-9.6, 0.015, 0.015, 0.015, -0.04], [-8.9, 0.22, 0.2, 0.19, -0.03], [-7.7, 0.48, 0.44, 0.4, 0], [-6.2, 0.7, 0.62, 0.5, 0.04, 0.32], [-4.4, 0.88, 0.66, 0.54, 0.06, 0.45], [-2.2, 1.18, 0.68, 0.62, 0.06, 0.55, 0.24], [0.6, 1.24, 0.68, 0.66, 0.05, 0.52, 0.28], [3.4, 1.06, 0.64, 0.62, 0.05, 0.35, 0.22], [5.6, 0.82, 0.6, 0.58, 0.04, 0, 0.1], [6.7, 0.68, 0.64, 0.6, 0.04]],
  [[-10.4, 0.015, 0.015, 0.015, -0.04], [-9.6, 0.3, 0.2, 0.16, -0.02, 0.85], [-8.1, 0.66, 0.42, 0.3, 0.02, 0.92, 0, 0.75], [-6.3, 0.96, 0.6, 0.42, 0.06, 0.95, 0, 0.85], [-4.2, 1.26, 0.68, 0.48, 0.08, 0.9, 0, 0.85], [-1.6, 1.82, 0.74, 0.52, 0.08, 0.82, 0.22, 0.88], [1.4, 1.92, 0.74, 0.52, 0.08, 0.78, 0.2, 0.88, 0.25], [4.4, 1.78, 0.68, 0.48, 0.06, 0.72, 0, 0.8, 0.55], [6.7, 1.56, 0.56, 0.42, 0.05, 0.65, 0, 0, 0.75]],
  [[-9.8, 0.015, 0.015, 0.015, -0.04], [-9.0, 0.23, 0.21, 0.2, -0.02], [-7.6, 0.5, 0.46, 0.42, 0.01], [-5.8, 0.78, 0.64, 0.54, 0.05], [-3.6, 1.1, 0.72, 0.58, 0.06, 0, 0.22], [-1.0, 1.48, 0.74, 0.6, 0.06, 0, 0.26, 0.45], [2.0, 1.56, 0.72, 0.58, 0.06, 0, 0.2, 0, 0.35], [4.8, 1.44, 0.64, 0.54, 0.05, 0, 0, 0, 0.7], [6.7, 1.32, 0.58, 0.5, 0.04, 0, 0, 0, 0.85]],
  [[-10.6, 0.015, 0.015, 0.015, -0.06], [-9.7, 0.32, 0.22, 0.16, -0.04, 0.88], [-8.1, 0.72, 0.44, 0.3, 0.02, 0.92, 0, 0.8], [-6.0, 1.1, 0.62, 0.4, 0.06, 0.95, 0, 0.85], [-3.2, 1.65, 0.66, 0.44, 0.06, 0.92, 0.22, 0.9], [0.2, 2.15, 0.66, 0.46, 0.06, 0.85, 0.18, 0.9, 0.45], [3.6, 2.12, 0.62, 0.46, 0.05, 0.75, 0, 0.85, 0.78], [6.7, 1.92, 0.56, 0.44, 0.04, 0, 0, 0, 0.95]],
].map((list) => list.map(([z, rx, ryTop, ryBot, yOff = 0, chine = 0, spine = 0, bellyFlat = 0, twinSplit = 0]) => ({ z, rx, ryTop, ryBot, yOff, chine, spine, bellyFlat, twinSplit })))
// Крылья: пять по семействам и дельта; [x, y, zLead, chord, thick] от корня к концу.
const WINGS = [
  [[1.45, 0.26, -2.9, 6.9, 0.44], [3.4, 0.22, -1.1, 4.9, 0.3], [6.75, 0.14, 1.5, 2.0, 0.13]],
  [[0.95, 0.06, -2.4, 5.5, 0.36], [2.85, 0.04, -0.6, 3.7, 0.24], [5.35, 0.02, 1.5, 1.5, 0.11]],
  [[1.55, 0.08, -3.1, 7.4, 0.42], [4.1, 0.05, -0.8, 4.6, 0.26], [6.95, 0.01, 1.8, 1.6, 0.11]],
  [[1.3, 0.1, -1.9, 5.0, 0.38], [3.7, 0.04, -0.6, 3.5, 0.25], [6.45, -0.02, 0.9, 1.65, 0.12]],
  [[1.75, 0.08, -3.5, 8.0, 0.42], [4.4, 0.04, -0.8, 4.9, 0.26], [7.25, 0.0, 2.0, 1.7, 0.11]],
  [[1.2, 0.06, -5.2, 10.6, 0.42], [3.8, 0.03, -1.6, 6.4, 0.26], [6.1, 0.0, 2.6, 1.4, 0.1]],
].map((w) => w.map(([x, y, zLead, chord, thick]) => ({ x, y, zLead, chord, thick })))
const FINS = [
  { x: 1.44, cant: 0.03, h: 3.35, z: 5.05, root: 3.25, tip: 1.05, sweep: 1.65 },
  { x: 0, cant: 0, h: 3.45, z: 4.9, root: 3.45, tip: 1.0, sweep: 1.95 },
  { x: 1.48, cant: 0.48, h: 2.95, z: 5.15, root: 3.3, tip: 1.1, sweep: 1.75 },
  { x: 1.26, cant: 0.34, h: 2.95, z: 4.75, root: 3.05, tip: 1.0, sweep: 1.55 },
  { x: 1.72, cant: 0.48, h: 2.45, z: 5.35, root: 3.15, tip: 1.15, sweep: 1.65 },
]

function buildJet(c) {
  const { THREE, r, M, S, P } = c
  const k = kit(c)
  const ti = Math.floor(r() * 5), twin = ti !== 1
  const kw = 0.9 + r() * 0.2, kh = 0.92 + r() * 0.16
  const st = FUSE[ti].map((s) => ({ ...s, rx: s.rx * kw, ryTop: s.ryTop * kh, ryBot: s.ryBot * kh }))
  const sL = 0.9 + r() * 0.16
  c.body.scale.setScalar(sL)
  c.scale = sL
  const zEnd = st[st.length - 1].z
  k.mesh(loftBody(THREE, st, S.rad), M.hull)
  // Обтекатель локатора темнее и полоса стороны за ним.
  k.mesh(loftBody(THREE, st.slice(0, 4).map((s) => grow(s, 1.012)), S.rad), M.hull2)
  const bz = st[3].z + 0.4
  k.mesh(loftBody(THREE, [grow(stAt(st, bz), 1.02), grow(stAt(st, bz + 0.45), 1.02)], S.rad), M.accent)
  if (!c.lo) k.mesh(k.tube(0.012, 0.032, 0.92, 6), M.metal, 0, -0.04, st[0].z - 0.42)
  if (twin) { const g = new THREE.ConeGeometry(0.24, 2.2, 8); g.rotateX(Math.PI / 2); k.mesh(g, M.hull, 0, 0.05, zEnd + 0.55) }

  // Воздухозаборники: подбородочный у однодвигательных (чаще) или боковые короба.
  const chin = !twin && r() < 0.75
  if (chin) {
    k.mesh(loftBody(THREE, [{ z: -4.95, rx: 0.56, ryTop: 0.24, ryBot: 0.3, yOff: -0.58, bellyFlat: 0.2 }, { z: -4.35, rx: 0.62, ryTop: 0.3, ryBot: 0.34, yOff: -0.55, bellyFlat: 0.3 }, { z: -2.0, rx: 0.68, ryTop: 0.32, ryBot: 0.34, yOff: -0.48, bellyFlat: 0.4 }, { z: 0.8, rx: 0.52, ryTop: 0.24, ryBot: 0.24, yOff: -0.34 }], Math.max(10, S.rad - 12)), M.hull)
    const mouth = k.mesh(new THREE.CircleGeometry(0.46, 14), M.duct, 0, -0.59, -4.96); mouth.scale.set(1.12, 0.58, 1); mouth.rotation.y = Math.PI
  } else {
    const iX = (ti === 0 ? 1.38 : ti === 4 ? 1.18 : twin ? 1.24 : 1.02) * kw, iY = ti === 4 ? -0.32 : ti === 0 ? 0.02 : -0.08
    const cant = ti === 2 || ti === 4 ? 0.3 : ti === 3 ? 0.16 : 0.04
    for (const side of [-1, 1]) {
      const g = k.group(side * iX, iY, 0)
      g.rotation.z = side * cant
      k.mesh(loftBody(THREE, [{ z: -4.15, rx: 0.44, ryTop: 0.4, ryBot: 0.34, chine: 0.35 }, { z: -3.2, rx: 0.49, ryTop: 0.44, ryBot: 0.38, chine: 0.35 }, { z: -0.6, rx: 0.52, ryTop: 0.44, ryBot: 0.38, chine: 0.3 }, { z: 2.8, rx: 0.38, ryTop: 0.36, ryBot: 0.3, yOff: 0.02 }], Math.max(10, S.rad - 16)), M.hull, 0, 0, 0, g)
      const lip = k.mesh(new THREE.BoxGeometry(0.86, 0.08, 0.65), M.accent, 0, 0.38, -4.32, g); lip.rotation.x = 0.16
      k.mesh(new THREE.PlaneGeometry(0.74, 0.62), M.duct, 0, 0, -4.16, g).rotation.y = Math.PI
      k.mesh(new THREE.BoxGeometry(0.06, 0.72, 1.05), M.dark, -side * 0.46, 0.02, -4.15, g)
    }
  }

  // Фонарь каплей, кресло и лётчик (на низком качестве без мелочей).
  const cg = k.group(0, 0.62, -4.25)
  k.mesh(new THREE.BoxGeometry(0.92, 0.34, 3.5), M.duct, 0, -0.06, 0.1, cg)
  if (!c.lo) {
    const seat = k.mesh(new THREE.BoxGeometry(0.46, 0.7, 0.22), M.dark, 0, 0.3, 0.62, cg); seat.rotation.x = -0.22
    k.mesh(new THREE.SphereGeometry(0.22, 12, 10), M.white, 0, 0.42, 0.18, cg)
    const visor = k.mesh(new THREE.SphereGeometry(0.228, 12, 8, 0, Math.PI, 0, Math.PI * 0.56), M.dark, 0, 0.42, 0.18, cg); visor.rotation.set(-0.35, Math.PI, 0)
    k.mesh(new THREE.BoxGeometry(0.62, 0.06, 0.24), M.dark, 0, 0.26, -0.96, cg)
  }
  k.mesh(loftBody(THREE, [{ z: -1.95, rx: 0.06, ryTop: 0.06, ryBot: 0.02, yOff: 0.02 }, { z: -1.35, rx: 0.4, ryTop: 0.44, ryBot: 0.05, yOff: 0.02 }, { z: -0.45, rx: 0.56, ryTop: 0.68, ryBot: 0.05, yOff: 0.02 }, { z: 0.55, rx: 0.55, ryTop: 0.66, ryBot: 0.05, yOff: 0.02 }, { z: 1.55, rx: 0.44, ryTop: 0.44, ryBot: 0.05, yOff: 0.02 }, { z: 2.35, rx: 0.14, ryTop: 0.12, ryBot: 0.02, yOff: 0.02 }], Math.max(12, S.rad - 8)), M.glass, 0, 0, 0, cg)
  if (r() < 0.5) { const bow = k.mesh(new THREE.TorusGeometry(0.55, 0.03, 6, 16, Math.PI), M.dark, 0, 0.06, -0.62, cg); bow.scale.set(1, 1.18, 1) }
  c.P.eye = k.V(0, 1.2, -4.1)

  // Крыло: своё семейства, дельта или чужое; размах и стреловидность по зерну.
  const wi = r() < 0.3 ? 5 : r() < 0.55 ? ti : Math.floor(r() * 5)
  const sw = 0.9 + r() * 0.22, dz = (r() - 0.5) * 0.7
  const ws = WINGS[wi].map((s) => ({ ...s, x: s.x * (s.x > 2 ? sw : 1), zLead: s.zLead + dz }))
  const tip = ws[ws.length - 1], tipX = tip.x, tipY = tip.y, tipZ = tip.zLead + tip.chord * 0.45
  for (const side of [-1, 1]) {
    k.mesh(loftWing(THREE, ws, side, S.chord), M.hull)
    const mid = ws[1]
    const piv = k.group(side * (mid.x + 1.0), mid.y, mid.zLead + mid.chord - 0.35)
    k.mesh(loftWing(THREE, [{ x: 0, y: 0, zLead: 0, chord: 0.62, thick: 0.12 }, { x: Math.min(1.95, tipX - mid.x - 1.1), y: -0.04, zLead: 0.15, chord: 0.45, thick: 0.08 }], side, Math.max(4, S.chord >> 1)), M.hull, 0, 0, 0, piv)
    P.ailerons.push({ pivot: piv, side })
  }
  // Наплывы у корня крыла.
  if (ti !== 0 || wi === 5) for (const side of [-1, 1]) k.mesh(loftWing(THREE, [{ x: 0.72, y: 0.12, zLead: -5.5, chord: 3.9, thick: 0.16 }, { x: 1.52, y: 0.08, zLead: -3.0, chord: 1.8, thick: 0.09 }], side, Math.max(4, S.chord - 4)), M.hull)
  // Переднее горизонтальное оперение (утка): чаще у дельты.
  const canards = wi === 5 ? r() < 0.7 : r() < 0.12
  if (canards) for (const side of [-1, 1]) {
    const piv = k.group(side * 0.95, 0.16, -4.6)
    k.mesh(loftWing(THREE, [{ x: 0, y: 0, zLead: -0.6, chord: 1.6, thick: 0.12 }, { x: 1.5, y: 0.04, zLead: 0.25, chord: 0.7, thick: 0.06 }], side, Math.max(4, S.chord - 4)), M.hull, 0, 0, 0, piv)
    P.canards.push({ pivot: piv, side })
  }
  // Цельноповоротный стабилизатор (у бесхвостой дельты с уткой его нет).
  const tailless = wi === 5 && canards && r() < 0.5
  if (!tailless) for (const side of [-1, 1]) {
    const piv = k.group(side * (twin ? 1.38 : 0.78) * kw, 0.04, zEnd - 1.3)
    k.mesh(loftWing(THREE, [{ x: 0, y: 0, zLead: -1.15, chord: 2.65, thick: 0.18 }, { x: 1.45, y: -0.02, zLead: -0.2, chord: 1.85, thick: 0.12 }, { x: 2.68, y: -0.05, zLead: 0.65, chord: 0.95, thick: 0.07 }], side, Math.max(4, S.chord - 4)), M.hull, 0, 0, 0, piv)
    P.elevators.push({ pivot: piv, side })
  }
  // Кили: один прямой или два с развалом; верх килей цветом стороны.
  const F0 = FINS[ti], fh = F0.h * (0.85 + r() * 0.3)
  const fins = twin ? [-1, 1] : r() < 0.12 ? [-1, 1] : [0]
  const cant = fins.length === 1 ? 0 : twin ? F0.cant * 0.5 + r() * 0.3 : 0.4
  const fx0 = fins.length === 1 ? 0 : twin ? F0.x * kw : 0.7
  for (const s of fins) {
    const g = k.group(s * fx0, 0.42, F0.z + (zEnd - 6.9))
    g.rotation.z = -s * cant
    const sec = (y) => { const t = y / fh; return { y, zLead: -F0.root * 0.5 + F0.sweep * t, chord: lerp(F0.root, F0.tip, t), thick: lerp(0.24, 0.09, t) } }
    k.mesh(loftFin(THREE, [sec(0), sec(fh * 0.5), sec(fh * 0.78)], Math.max(4, S.chord - 2)), M.hull, 0, 0, 0, g)
    k.mesh(loftFin(THREE, [sec(fh * 0.78), sec(fh)], Math.max(4, S.chord - 2)), M.accent, 0, 0, 0, g)
    const rp = k.group(0, fh * 0.42, F0.root * 0.48, g)
    k.mesh(new THREE.BoxGeometry(0.06, fh * 0.62, 0.42), M.hull, 0, 0, 0.18, rp)
    P.rudders.push(rp)
  }
  if (ti === 1 || ti === 4 || r() < 0.2) for (const side of [-1, 1]) { const v = k.mesh(new THREE.BoxGeometry(0.05, 0.58, 1.95), M.hull, side * 0.62, -0.58, zEnd - 1.9); v.rotation.z = side * 0.35 }

  // Сопла с факелом: круглые с лепестками или плоские (у двухдвигательных).
  const hot = r() < 0.25 ? ['#dfe8ff', '#4f7dff'] : ['#ffd9a0', '#ff6a20']
  const burner = burnerMaterial(THREE, hot[0], hot[1]); P.burners.push(burner); M.list.push(burner)
  const shape = twin && r() < 0.35 ? 'rect' : 'round'
  const offs = twin ? (ti === 4 ? [-1.06, 1.06] : [-0.76, 0.76]).map((x) => x * kw) : [0], nr = twin ? 0.58 : 0.64
  for (const nx of offs) {
    k.mesh(shape === 'rect' ? new THREE.BoxGeometry(1.18, 0.74, 1.35) : k.tube(nr * 1.12, nr * 1.18, 1.42), M.metal, nx, 0.04, zEnd - 0.75)
    jetNozzle(c, k, shape, nr, nx, 0.04, zEnd - 0.1, burner)
  }

  // Подвеска: ракеты под крылом парами (слева, справа), у части ещё пара под фюзеляжем.
  const outer = Math.min(4.45, tipX * 0.68), inner = Math.min(2.85, tipX * 0.44)
  const pyl = [[-outer, -0.26, 1.35 + dz, 'short'], [outer, -0.26, 1.35 + dz, 'short'], [-inner, -0.34, 0.75 + dz, 'long'], [inner, -0.34, 0.75 + dz, 'long']]
  if (r() < 0.5) pyl.push([-0.9, -0.78, -1.2, 'long'], [0.9, -0.78, -1.2, 'long'])
  for (const [x, y, z, kind] of pyl) {
    if (Math.abs(x) > 2) k.mesh(new THREE.BoxGeometry(0.11, 0.44, 1.75), M.hull, x, y + 0.24, z)
    store(c, k, kind, x, y - 0.14, z)
    P.hard.push(k.V(x, y - 0.2, z))
  }
  if (!twin || r() < 0.3) k.mesh(loftBody(THREE, [{ z: -2.2, rx: 0.02, ryTop: 0.02, ryBot: 0.02, yOff: -0.92 }, { z: -1.3, rx: 0.3, ryTop: 0.3, ryBot: 0.3, yOff: -0.92 }, { z: 1.4, rx: 0.32, ryTop: 0.32, ryBot: 0.32, yOff: -0.92 }, { z: 2.7, rx: 0.03, ryTop: 0.03, ryBot: 0.03, yOff: -0.92 }], 12), M.hull2)
  k.mesh(new THREE.BoxGeometry(0.035, 0.38, 0.42), M.dark, 0, 0.96, -1.35).rotation.x = -0.35

  // Шасси (по умолчанию убрано), огни, мигалки, вспышка пушки, конус пара.
  const gear = k.group(0, 0, 0)
  for (const [x, z, h, rad] of [[0, -5.45, 1.48, 0.3], [-1.88, 1.55, 1.48, 0.42], [1.88, 1.55, 1.48, 0.42]]) leg(c, k, x, z, h, rad, gear)
  P.gear = gear
  k.lamp(new THREE.Color(2.6, 0.25, 0.25), -tipX, tipY + 0.04, tipZ)
  k.lamp(new THREE.Color(0.25, 2.6, 0.55), tipX, tipY + 0.04, tipZ)
  P.strobes.push(k.lamp(new THREE.Color(2.6, 0.3, 0.25), 0, 0.76, 1.85), k.lamp(new THREE.Color(2.4, 2.5, 2.6), 0, -0.46, 0.65))
  const gx = (r() < 0.5 ? -1 : 1) * 0.95
  flash(c, k, gx, 0.28, -3.6)
  P.muzzles.push(k.V(gx, 0.28, -4.4))
  if (!c.lo) {
    const vm = vaporMaterial(THREE); M.list.push(vm); P.vapor = vm
    const vg = new THREE.ConeGeometry(4.15, 6.2, 24, 8, true); vg.rotateX(-Math.PI / 2)
    const v = k.fx(k.mesh(vg, vm, 0, 0.14, 0.55)); v.castShadow = false; v.visible = false; P.vaporMesh = v
  }
  P.tips.push(k.V(-tipX, tipY + 0.02, tipZ + 0.45), k.V(tipX, tipY + 0.02, tipZ + 0.45))
}
// Вспышка у пушки: три скрещённые плоскости, видна при стрельбе.
function flash(c, k, x, y, z, parent) {
  const { THREE } = c
  const g = k.group(x, y, z, parent || c.body)
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.6, 0.85), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  c.M.list.push(mat)
  for (let i = 0; i < 3; i++) { const p = k.fx(k.mesh(new THREE.PlaneGeometry(0.6, 1.8), mat, 0, 0, -0.6, g)); p.rotation.set(Math.PI / 2, (i * Math.PI) / 3, 0); p.castShadow = false }
  g.visible = false
  c.P.flash.push(g)
}

// ---------- винтовой истребитель ----------
function buildProp(c) {
  const { THREE, r, M, S, P } = c
  const k = kit(c)
  const L = 9.2 + r() * 1.6, zn = -L * 0.42, zt = L * 0.58
  const layout = r() < 0.15 ? 'boom' : r() < 0.25 ? 'twin' : 'single'
  const radial = layout === 'single' && r() < 0.5
  const nr = radial ? 0.74 + r() * 0.08 : 0.56 + r() * 0.08
  const podEnd = layout === 'boom' ? 1.8 : zt
  const st = [
    { z: zn, rx: radial ? nr * 0.86 : 0.28, ryTop: radial ? nr * 0.86 : 0.28, ryBot: radial ? nr * 0.86 : 0.28 },
    { z: zn + 0.5, rx: nr, ryTop: nr, ryBot: nr },
    { z: zn + 1.9, rx: nr * 0.98, ryTop: nr * 1.02, ryBot: nr * 0.98 },
    { z: -0.6, rx: 0.62, ryTop: 0.72, ryBot: 0.7, spine: 0.12 },
    { z: Math.min(1.6, podEnd - 0.4), rx: 0.5, ryTop: 0.6, ryBot: 0.6 },
    { z: podEnd - 1.0, rx: 0.24, ryTop: 0.36, ryBot: 0.3, yOff: 0.12 },
    { z: podEnd, rx: 0.06, ryTop: 0.08, ryBot: 0.06, yOff: 0.18 },
  ]
  if (layout === 'boom') st.splice(5, 2, { z: podEnd - 0.3, rx: 0.35, ryTop: 0.4, ryBot: 0.4 }, { z: podEnd, rx: 0.12, ryTop: 0.12, ryBot: 0.12 })
  k.mesh(loftBody(THREE, st, S.rad), M.hull)
  if (radial) k.mesh(loftBody(THREE, [grow(st[0], 1.03), grow(st[1], 1.03), grow(stAt(st, zn + 1.0), 1.03)], S.rad), M.accent)
  else k.mesh(loftBody(THREE, [grow(stAt(st, zn + 0.2), 1.03), grow(stAt(st, zn + 0.75), 1.03)], S.rad), M.accent)
  // Фонарь: каплей или с переплётом.
  const bubble = r() < 0.55
  const cz = -0.9
  k.mesh(loftBody(THREE, [{ z: cz - 1.1, rx: 0.08, ryTop: 0.05, ryBot: 0.02 }, { z: cz - 0.6, rx: 0.38, ryTop: 0.4, ryBot: 0.04 }, { z: cz + 0.4, rx: 0.44, ryTop: 0.5, ryBot: 0.04 }, { z: cz + (bubble ? 1.3 : 2.6), rx: bubble ? 0.12 : 0.2, ryTop: bubble ? 0.12 : 0.22, ryBot: 0.02 }].map((s) => ({ ...s, yOff: 0.62 })), Math.max(10, S.rad - 10)), M.glass)
  if (!bubble) for (const z of [cz - 0.55, cz + 0.4, cz + 1.3]) k.mesh(new THREE.TorusGeometry(0.44, 0.025, 4, 12, Math.PI), M.dark, 0, 0.64, z).scale.set(1, 1.1, 1)
  P.eye = k.V(0, 1.12, cz + 0.2)

  // Крыло: эллиптическое, трапеция или обратная чайка; низкоплан.
  const plan = pickOf(r, ['elliptic', 'straight', 'gull'])
  const span = 5.0 + r() * 0.9, root = 2.3 + r() * 0.3, wy = -0.32, wz = -1.2
  const ws = []
  if (plan === 'elliptic') for (const f of [0.1, 0.3, 0.5, 0.7, 0.86, 0.97]) { const ch = root * Math.sqrt(1 - f * f) + 0.15; ws.push({ x: span * f + 0.5, y: wy + f * 0.35, zLead: wz + root * 0.25 - ch * 0.25, chord: ch, thick: 0.34 - f * 0.18 }) }
  else if (plan === 'straight') for (const f of [0, 0.55, 1]) { const ch = lerp(root, root * 0.48, f); ws.push({ x: span * f + 0.5, y: wy + f * 0.4, zLead: wz + f * 0.35, chord: ch, thick: 0.34 - f * 0.18 }) }
  else for (const [f, y] of [[0, 0], [0.3, -0.32], [1, 0.42]]) { const ch = lerp(root, root * 0.52, f); ws.push({ x: span * f + 0.5, y: wy + y, zLead: wz + f * 0.4, chord: ch, thick: 0.34 - f * 0.18 }) }
  const tip = ws[ws.length - 1], tipX = tip.x, tipZ = tip.zLead + tip.chord * 0.5
  for (const side of [-1, 1]) {
    k.mesh(loftWing(THREE, ws, side, S.chord), M.hull)
    const a = ws[Math.floor(ws.length * 0.5)]
    const piv = k.group(side * a.x, a.y, a.zLead + a.chord - 0.05)
    k.mesh(loftWing(THREE, [{ x: 0, y: 0, zLead: 0, chord: 0.45, thick: 0.08 }, { x: Math.max(0.8, tipX - a.x - 0.5), y: tip.y - a.y, zLead: 0, chord: 0.35, thick: 0.06 }], side, 4), M.hull2, 0, 0, 0, piv)
    P.ailerons.push({ pivot: piv, side })
    // Полоса стороны у конца крыла.
    k.mesh(new THREE.BoxGeometry(0.42, 0.05, tip.chord * 1.05), M.accent, side * (tipX - 0.9), tip.y + 0.06, tip.zLead + tip.chord * 0.5)
  }
  // Хвост: у балочной схемы на двух балках, иначе на фюзеляже.
  const tails = layout === 'boom' ? [-2.3, 2.3] : [0]
  const tz = layout === 'boom' ? L * 0.5 : zt - 0.9
  if (layout === 'boom') for (const bx of tails) {
    k.mesh(loftBody(THREE, [{ z: -3.2, rx: 0.42, ryTop: 0.44, ryBot: 0.44 }, { z: -1.6, rx: 0.48, ryTop: 0.5, ryBot: 0.5 }, { z: 0.5, rx: 0.3, ryTop: 0.32, ryBot: 0.32 }, { z: tz + 0.7, rx: 0.16, ryTop: 0.2, ryBot: 0.16 }], Math.max(10, S.rad - 12)), M.hull, bx, wy + 0.1, 0)
    propeller(c, k, bx, wy + 0.1, -3.3, 1.55, r() < 0.5 ? 3 : 4, 0.24)
    P.exhaust.push(k.V(bx, wy + 0.5, -1.6))
  }
  if (layout === 'twin') for (const bx of [-2.4, 2.4]) {
    k.mesh(loftBody(THREE, [{ z: -2.6, rx: 0.42, ryTop: 0.44, ryBot: 0.44 }, { z: -1.4, rx: 0.5, ryTop: 0.52, ryBot: 0.52 }, { z: 0.6, rx: 0.36, ryTop: 0.36, ryBot: 0.4 }, { z: 1.8, rx: 0.08, ryTop: 0.08, ryBot: 0.1 }], Math.max(10, S.rad - 12)), M.hull, bx, wy + 0.12, 0)
    propeller(c, k, bx, wy + 0.12, -2.7, 1.5, 3, 0.24)
    P.exhaust.push(k.V(bx, wy + 0.55, -1.2))
  }
  if (layout === 'single') {
    propeller(c, k, 0, 0, zn - 0.08, 1.55 + r() * 0.2, r() < 0.5 ? 3 : 4, radial ? 0.36 : 0.3)
    for (const s of [-1, 1]) P.exhaust.push(k.V(s * nr * 0.95, radial ? 0 : 0.2, zn + (radial ? 1.1 : 1.3)))
  } else {
    // Нос без винта: остеклённая кабина штурмана.
    k.mesh(loftBody(THREE, [{ z: zn - 0.02, rx: 0.2, ryTop: 0.2, ryBot: 0.2 }, { z: zn + 0.6, rx: nr * 0.8, ryTop: nr * 0.8, ryBot: nr * 0.8 }], 12), M.glass)
  }
  // Стабилизатор и киль с рулями.
  const sp = layout === 'boom' ? 2.3 : 1.9 + r() * 0.4
  for (const side of [-1, 1]) {
    k.mesh(loftWing(THREE, [{ x: layout === 'boom' ? 0 : 0.2, y: 0.15, zLead: tz - 0.6, chord: 1.2, thick: 0.14 }, { x: sp, y: 0.18, zLead: tz - 0.3, chord: 0.7, thick: 0.08 }], side, Math.max(4, S.chord - 4)), M.hull)
    const piv = k.group(0, 0.15, tz + 0.55)
    k.mesh(loftWing(THREE, [{ x: 0.2, y: 0, zLead: 0, chord: 0.38, thick: 0.06 }, { x: sp - 0.1, y: 0.03, zLead: 0, chord: 0.3, thick: 0.05 }], side, 4), M.hull2, 0, 0, 0, piv)
    P.elevators.push({ pivot: piv, side })
  }
  const fh = 1.35 + r() * 0.35
  for (const bx of tails) {
    const g = k.group(bx, 0.2, tz)
    k.mesh(loftFin(THREE, [{ y: 0, zLead: -0.9, chord: 1.6, thick: 0.16 }, { y: fh * 0.75, zLead: -0.2, chord: 0.95, thick: 0.1 }], Math.max(4, S.chord - 4)), M.hull, 0, 0, 0, g)
    k.mesh(loftFin(THREE, [{ y: fh * 0.75, zLead: -0.2, chord: 0.95, thick: 0.1 }, { y: fh, zLead: 0.05, chord: 0.6, thick: 0.07 }], 4), M.accent, 0, 0, 0, g)
    const rp = k.group(0, fh * 0.4, 0.72, g)
    k.mesh(new THREE.BoxGeometry(0.05, fh * 0.75, 0.32), M.hull2, 0, 0, 0.14, rp)
    P.rudders.push(rp)
  }
  // Оружие: пулемёты в крыле или в носу; бомбы под крылом и под фюзеляжем.
  if (layout !== 'single' || r() < 0.6) for (const s of [-1, 1]) for (const gx of [1.9, 2.4]) P.muzzles.push(k.V(s * gx, wy + 0.05, wz - 0.2))
  else for (const s of [-1, 1]) P.muzzles.push(k.V(s * 0.24, 0.5, zn - 0.2))
  for (const m of P.muzzles.slice(0, 2)) flash(c, k, m.x, m.y, m.z + 0.5)
  for (const [x, y, z] of [[0, -0.95, -0.4], [-2.0, wy - 0.42, -0.7], [2.0, wy - 0.42, -0.7]]) {
    if (layout === 'boom' && x === 0) continue
    store(c, k, 'bomb', x, y, z); P.hard.push(k.V(x, y - 0.1, z))
  }
  // Шасси: две основные стойки и хвостовое колесо.
  const gear = k.group(0, 0, 0)
  for (const s of [-1, 1]) leg(c, k, s * 1.5, -0.9, 1.25, 0.36, gear)
  if (layout !== 'boom') leg(c, k, 0, tz - 0.4, 0.45, 0.16, gear)
  else leg(c, k, 0, -2.4, 1.3, 0.26, gear)
  P.gear = gear
  k.lamp(new THREE.Color(2.6, 0.25, 0.25), -tipX, tip.y + 0.04, tipZ)
  k.lamp(new THREE.Color(0.25, 2.6, 0.55), tipX, tip.y + 0.04, tipZ)
  P.tips.push(k.V(-tipX, tip.y, tipZ + 0.3), k.V(tipX, tip.y, tipZ + 0.3))
}

// ---------- вертолёт ----------
function buildHeli(c) {
  const { THREE, r, M, S, P } = c
  const k = kit(c)
  const attack = r() < 0.5
  const R = 5.8 + r() * 1.6, blades = attack ? pickOf(r, [4, 4, 5, 2]) : pickOf(r, [2, 3, 4, 5])
  const pod = attack
    ? [{ z: -4.6, rx: 0.12, ryTop: 0.14, ryBot: 0.18, yOff: -0.3 }, { z: -3.9, rx: 0.48, ryTop: 0.55, ryBot: 0.55, yOff: -0.15 }, { z: -2.2, rx: 0.66, ryTop: 0.85, ryBot: 0.72 }, { z: -0.2, rx: 0.78, ryTop: 1.0, ryBot: 0.75, spine: 0.1 }, { z: 1.4, rx: 0.68, ryTop: 0.9, ryBot: 0.6, yOff: 0.1 }, { z: 2.4, rx: 0.42, ryTop: 0.5, ryBot: 0.35, yOff: 0.35 }]
    : [{ z: -4.0, rx: 0.3, ryTop: 0.4, ryBot: 0.45, yOff: -0.2 }, { z: -3.4, rx: 1.0, ryTop: 0.95, ryBot: 0.9, yOff: -0.05 }, { z: -2.0, rx: 1.25, ryTop: 1.15, ryBot: 1.0 }, { z: 0.8, rx: 1.3, ryTop: 1.2, ryBot: 1.0, bellyFlat: 0.6 }, { z: 2.2, rx: 1.0, ryTop: 1.0, ryBot: 0.7, yOff: 0.15 }, { z: 3.0, rx: 0.45, ryTop: 0.5, ryBot: 0.3, yOff: 0.55 }]
  for (const s of pod) Object.assign(s, { rx: s.rx * (0.92 + r() * 0.16) })
  k.mesh(loftBody(THREE, pod, S.rad), M.hull)
  const z0 = pod[pod.length - 1].z, tl = 5.0 + r() * 1.0, tz = z0 + tl
  c.spanMin = R * 2 + 0.4
  k.mesh(loftBody(THREE, [{ z: z0 - 0.3, rx: 0.42, ryTop: 0.45, ryBot: 0.4, yOff: pod[pod.length - 1].yOff }, { z: z0 + tl * 0.5, rx: 0.26, ryTop: 0.28, ryBot: 0.26, yOff: 0.65 }, { z: tz, rx: 0.16, ryTop: 0.18, ryBot: 0.16, yOff: 0.85 }], Math.max(10, S.rad - 10)), M.hull)
  k.mesh(loftBody(THREE, [grow(stAt(pod, pod[1].z + 0.25), 1.02), grow(stAt(pod, pod[1].z + 0.6), 1.02)], S.rad), M.accent)
  // Кабина: тандем двумя горбами или широкое остекление.
  if (attack) {
    for (const [z, y, s] of [[-3.0, 0.62, 0.92], [-1.4, 0.95, 1]]) k.mesh(loftBody(THREE, [{ z: z - 1.0, rx: 0.08, ryTop: 0.05, ryBot: 0.02 }, { z: z - 0.5, rx: 0.45 * s, ryTop: 0.45 * s, ryBot: 0.04 }, { z: z + 0.5, rx: 0.48 * s, ryTop: 0.48 * s, ryBot: 0.04 }, { z: z + 0.9, rx: 0.12, ryTop: 0.1, ryBot: 0.02 }].map((q) => ({ ...q, yOff: y })), Math.max(10, S.rad - 12)), M.glass)
    P.eye = k.V(0, 1.55, -1.4)
  } else {
    k.mesh(loftBody(THREE, [{ z: -3.95, rx: 0.3, ryTop: 0.35, ryBot: 0.1 }, { z: -3.4, rx: 1.02, ryTop: 0.92, ryBot: 0.1 }, { z: -2.4, rx: 1.22, ryTop: 1.1, ryBot: 0.1 }].map((q) => ({ ...q, yOff: 0.05 })), Math.max(10, S.rad - 10)), M.glass)
    for (const s of [-1, 1]) k.mesh(new THREE.BoxGeometry(0.04, 0.9, 1.6), M.glass, s * 1.28, 0.2, -0.4)
    P.eye = k.V(-0.45, 0.85, -3.1)
  }
  // Двигатели на крыше, мачта и несущий винт (наклон диска по ручке).
  const top = attack ? 1.0 : 1.2
  for (const s of [-1, 1]) {
    k.mesh(loftBody(THREE, [{ z: -1.2, rx: 0.08, ryTop: 0.08, ryBot: 0.08 }, { z: -0.8, rx: 0.34, ryTop: 0.34, ryBot: 0.34 }, { z: 1.2, rx: 0.34, ryTop: 0.34, ryBot: 0.34 }, { z: 1.6, rx: 0.24, ryTop: 0.24, ryBot: 0.24 }], 12), M.hull2, s * 0.6, top + 0.05, 0)
    P.exhaust.push(k.V(s * 0.6, top + 0.1, 1.8))
  }
  const tilt = k.group(0, top + 0.35, -0.2)
  k.mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 10), M.dark, 0, 0.3, 0, tilt)
  const rotor = k.group(0, 0.75, 0, tilt)
  k.mesh(new THREE.SphereGeometry(0.32, 10, 8), M.dark, 0, 0, 0, rotor)
  for (let i = 0; i < blades; i++) {
    const b = new THREE.Group(); b.rotation.y = (i / blades) * Math.PI * 2; rotor.add(b)
    k.mesh(new THREE.BoxGeometry(0.42, 0.06, R), M.dark, 0, 0, -R / 2 - 0.2, b)
    k.mesh(new THREE.BoxGeometry(0.43, 0.065, 0.3), M.accent, 0, 0, -R + 0.05, b)
  }
  const disc = k.fx(k.mesh(new THREE.RingGeometry(0.6, R + 0.2, 36), new THREE.MeshBasicMaterial({ color: 0x8a9098, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), 0, 0.02, 0, rotor))
  disc.rotation.x = -Math.PI / 2; M.list.push(disc.material)
  P.rotors.push({ g: rotor, disc, dir: r() < 0.5 ? 1 : -1 }); P.tilt = tilt
  // Хвост: киль, стабилизатор, рулевой винт сбоку или в кольце.
  const fg = k.group(0, 0.85, tz - 0.4)
  k.mesh(loftFin(THREE, [{ y: 0, zLead: -0.9, chord: 1.4, thick: 0.16 }, { y: 1.5, zLead: -0.1, chord: 0.8, thick: 0.1 }], 6), M.hull, 0, 0, 0, fg)
  P.rudders.push(k.group(0, 0, 0, fg))
  for (const side of [-1, 1]) k.mesh(loftWing(THREE, [{ x: 0.1, y: 0, zLead: -0.5, chord: 0.8, thick: 0.1 }, { x: 1.2, y: 0.05, zLead: -0.4, chord: 0.55, thick: 0.07 }], side, 4), M.hull, 0, 0.6, z0 + tl * 0.62)
  if (r() < 0.7) {
    const tr = k.group(0.32, 1.0, 0, fg)
    const n = pickOf(r, [2, 3, 4])
    for (let i = 0; i < n; i++) { const b = new THREE.Group(); b.rotation.x = (i / n) * Math.PI * 2; tr.add(b); k.mesh(new THREE.BoxGeometry(0.05, 1.15, 0.22), M.dark, 0, 0.6, 0, b) }
    P.tailRotors.push(tr)
  } else {
    const ring = k.mesh(new THREE.TorusGeometry(0.62, 0.16, 6, 18), M.hull, 0, 0.6, 0.1, fg); ring.rotation.y = Math.PI / 2
    const fanG = k.group(0, 0.6, 0.1, fg)
    for (let i = 0; i < 8; i++) { const b = new THREE.Group(); b.rotation.x = (i / 8) * Math.PI * 2; fanG.add(b); k.mesh(new THREE.BoxGeometry(0.03, 0.55, 0.12), M.dark, 0, 0.3, 0, b) }
    P.tailRotors.push(fanG)
  }
  // Крылышки с блоками ракет (у ударного всегда).
  let tipX = 1.4
  if (attack || r() < 0.5) {
    tipX = attack ? 2.6 : 2.2
    for (const side of [-1, 1]) k.mesh(loftWing(THREE, [{ x: 0.5, y: -0.1, zLead: -0.6, chord: 1.2, thick: 0.18 }, { x: tipX, y: -0.15, zLead: -0.4, chord: 0.8, thick: 0.12 }], side, 4), M.hull, 0, 0, 0)
    for (const x of [-1.6, 1.6, -tipX + 0.15, tipX - 0.15]) { const ib = Math.abs(x) < 2; store(c, k, ib ? 'pod' : 'short', x, -0.6, -0.2); P.hard.push(k.V(x, -0.6, -1.0)) }
  } else for (const x of [-1.4, 1.4]) { store(c, k, 'pod', x, -0.7, 0); P.hard.push(k.V(x, -0.7, -0.8)) }
  P.tips.push(k.V(-tipX, -0.12, -0.1), k.V(tipX, -0.12, -0.1))
  // Пушка: под носом у ударного, в дверях у транспортного.
  if (attack) {
    k.mesh(new THREE.SphereGeometry(0.28, 10, 8), M.dark, 0, -0.75, -3.4)
    k.mesh(k.tube(0.05, 0.05, 1.2, 6), M.metal, 0, -0.8, -4.0)
    P.muzzles.push(k.V(0, -0.8, -4.65)); flash(c, k, 0, -0.8, -4.3)
  } else for (const s of [-1, 1]) { k.mesh(k.tube(0.05, 0.05, 1.0, 6), M.metal, s * 1.35, 0.05, -1.2); P.muzzles.push(k.V(s * 1.35, 0.05, -1.75)) }
  // Полозья или колёса (не убираются).
  if (r() < 0.55) for (const s of [-1, 1]) {
    k.mesh(k.tube(0.07, 0.07, 4.2, 6), M.metal, s * 1.05, -1.45, -0.6)
    for (const z of [-1.8, 0.6]) { const st = k.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), M.metal, s * 0.92, -1.1, z); st.rotation.z = s * 0.35 }
  } else { for (const [x, z] of [[-1.0, 0.4], [1.0, 0.4], [0, tz - 0.6]]) leg(c, k, x, z, z > 3 ? 0.4 : 0.7, 0.26, c.body) }
  P.strobes.push(k.lamp(new THREE.Color(2.6, 0.3, 0.25), 0, top + 0.1, 1.9))
}

// ---------- звездолёт ----------
const GLOWS = ['#38d0ff', '#ff4fd8', '#7dff6a', '#ffb238', '#9b7dff']
function buildShip(c) {
  const { THREE, r, M, S, P } = c
  const k = kit(c)
  const shape = pickOf(r, ['wedge', 'quad', 'ring', 'forward'])
  const glow = pickOf(r, GLOWS)
  const burner = burnerMaterial(THREE, '#f4fbff', glow); P.burners.push(burner); M.list.push(burner); P.shipGlow = true
  const glowMat = M.light(new THREE.Color(glow).multiplyScalar(2.2))
  const L = 12.5 + r() * 3, zn = -L * 0.55, zt = L * 0.45
  const wedge = shape === 'wedge'
  const st = wedge
    ? [{ z: zn, rx: 0.05, ryTop: 0.03, ryBot: 0.03 }, { z: zn + 2, rx: 0.9, ryTop: 0.32, ryBot: 0.22, chine: 0.95, bellyFlat: 0.9 }, { z: 0, rx: 2.1, ryTop: 0.62, ryBot: 0.35, chine: 0.95, bellyFlat: 0.9, spine: 0.25 }, { z: zt - 1, rx: 2.6, ryTop: 0.7, ryBot: 0.4, chine: 0.9, bellyFlat: 0.9 }, { z: zt, rx: 2.4, ryTop: 0.6, ryBot: 0.38, chine: 0.9 }]
    : [{ z: zn, rx: 0.04, ryTop: 0.04, ryBot: 0.04 }, { z: zn + 1.6, rx: 0.5, ryTop: 0.45, ryBot: 0.4, chine: 0.6 }, { z: zn + 4.5, rx: 0.85, ryTop: 0.75, ryBot: 0.6, chine: 0.5, spine: 0.15 }, { z: zt - 2, rx: 0.95, ryTop: 0.8, ryBot: 0.7 }, { z: zt, rx: 0.8, ryTop: 0.7, ryBot: 0.6 }]
  k.mesh(loftBody(THREE, st, S.rad), M.hull)
  k.mesh(loftBody(THREE, [grow(stAt(st, zn + 0.8), 1.03), grow(stAt(st, zn + 1.3), 1.03)], S.rad), M.accent)
  // Фонарь.
  const cz = zn + (wedge ? 4 : 3.4), cy = wedge ? 0.45 : 0.55
  k.mesh(loftBody(THREE, [{ z: cz - 1.4, rx: 0.06, ryTop: 0.05, ryBot: 0.02 }, { z: cz - 0.6, rx: 0.46, ryTop: 0.42, ryBot: 0.04 }, { z: cz + 0.6, rx: 0.5, ryTop: 0.46, ryBot: 0.04 }, { z: cz + 1.5, rx: 0.1, ryTop: 0.08, ryBot: 0.02 }].map((q) => ({ ...q, yOff: cy })), Math.max(10, S.rad - 10)), M.glass)
  P.eye = k.V(0, cy + 0.55, cz)
  // Двигатель: тёмный ствол, светящийся срез, факел.
  const engine = (x, y, z, rad) => {
    k.mesh(k.tube(rad, rad * 1.1, 2.4), M.dark, x, y, z)
    k.fx(k.mesh(new THREE.CircleGeometry(rad * 0.85, 16), glowMat, x, y, z + 1.22))
    const g = k.group(x, y, z + 1.2)
    for (const [cr, cl, ct] of [[rad * 0.86, 7, 4.4], [rad * 0.5, 4.5, 3.0]]) {
      const pg = new THREE.ConeGeometry(cr, cl, c.lo ? 8 : 16, 2, true); pg.rotateX(Math.PI / 2); pg.translate(0, 0, ct)
      const m = k.fx(k.mesh(pg, burner, 0, 0, 0, g)); m.frustumCulled = false; m.castShadow = false; P.plumes.push(m)
    }
    P.exhaust.push(k.V(x, y, z + 1.6))
  }
  let tipX = 4, tipY = 0, tipZ = 1
  const wingPlate = (secs, side, rotZ, y) => { const g = k.group(0, y || 0, 0); g.rotation.z = rotZ; k.mesh(loftWing(THREE, secs, side, Math.max(4, S.chord - 4)), M.hull, 0, 0, 0, g); return g }
  if (shape === 'wedge') {
    for (const side of [-1, 1]) {
      wingPlate([{ x: 2.0, y: 0, zLead: -1.5, chord: 5.5, thick: 0.2 }, { x: 4.8, y: -0.1, zLead: 1.8, chord: 2.0, thick: 0.1 }], side, 0)
      const fin = k.group(side * 1.6, 0.5, zt - 1.8); fin.rotation.z = -side * 0.5
      k.mesh(loftFin(THREE, [{ y: 0, zLead: -0.8, chord: 2.0, thick: 0.14 }, { y: 1.6, zLead: 0.3, chord: 0.8, thick: 0.08 }], 4), M.accent, 0, 0, 0, fin)
      P.rudders.push(fin)
    }
    tipX = 4.8; tipY = -0.1; tipZ = 2.8
    for (const x of r() < 0.5 ? [-1.2, 1.2] : [-1.4, 0, 1.4]) engine(x, 0.05, zt - 0.4, 0.55)
    for (const s of [-1, 1]) P.muzzles.push(k.V(s * 4.6, -0.1, 0.5))
  } else if (shape === 'quad') {
    const ang = 0.28 + r() * 0.2
    for (const side of [-1, 1]) for (const ud of [-1, 1]) {
      wingPlate([{ x: 0.7, y: 0, zLead: 0.5, chord: 3.0, thick: 0.18 }, { x: 5.2, y: 0, zLead: 1.6, chord: 1.2, thick: 0.1 }], side, side * ud * ang, ud * 0.15)
      const ex = side * 1.25 * Math.cos(ang), ey = ud * (0.15 + 1.25 * Math.sin(ang))
      engine(ex, ey, zt - 1.6, 0.42)
      const tx = side * 5.2 * Math.cos(ang), ty = ud * (0.15 + 5.2 * Math.sin(ang))
      k.mesh(k.tube(0.06, 0.08, 3.2, 6), M.metal, tx, ty, 0.6)
      k.mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), M.accent, tx, ty + 0.05 * ud, 2.0)
      P.muzzles.push(k.V(tx, ty, -1.0))
    }
    tipX = 5.2 * Math.cos(ang); tipY = 0.15 + 5.2 * Math.sin(ang); tipZ = 2.2
  } else if (shape === 'ring') {
    const rr = 3.0 + r() * 0.6, rz = zt - 1.6
    k.mesh(new THREE.TorusGeometry(rr, 0.22, c.lo ? 4 : 8, c.lo ? 16 : 36), M.hull, 0, 0, rz)
    k.mesh(new THREE.TorusGeometry(rr + 0.02, 0.08, 4, c.lo ? 16 : 36), M.accent, 0, 0, rz + 0.25)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const s = k.mesh(new THREE.BoxGeometry(0.12, rr, 1.4), M.hull2, Math.cos(a) * rr / 2, Math.sin(a) * rr / 2, rz); s.rotation.z = a - Math.PI / 2 }
    engine(0, 0, zt - 0.6, 0.7)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; P.muzzles.push(k.V(Math.cos(a) * rr, Math.sin(a) * rr, rz - 1)) }
    tipX = rr; tipY = 0; tipZ = rz
    for (const side of [-1, 1]) { const g = wingPlate([{ x: 0.6, y: 0, zLead: -2.5, chord: 1.4, thick: 0.1 }, { x: 1.8, y: 0, zLead: -2.0, chord: 0.6, thick: 0.06 }], side, 0); P.canards.push({ pivot: g, side }) }
  } else {
    for (const side of [-1, 1]) {
      wingPlate([{ x: 0.8, y: 0, zLead: 0.6, chord: 3.4, thick: 0.2 }, { x: 5.0, y: 0.2, zLead: -1.6, chord: 1.5, thick: 0.1 }], side, 0)
      const cn = wingPlate([{ x: 0.6, y: 0.1, zLead: zn + 2.6, chord: 1.6, thick: 0.1 }, { x: 2.2, y: 0.15, zLead: zn + 3.0, chord: 0.8, thick: 0.06 }], side, 0)
      P.canards.push({ pivot: cn, side })
      const fin = k.group(side * 0.7, 0.5, zt - 1.6); fin.rotation.z = -side * 0.3
      k.mesh(loftFin(THREE, [{ y: 0, zLead: -0.9, chord: 1.9, thick: 0.14 }, { y: 1.5, zLead: 0, chord: 0.8, thick: 0.08 }], 4), M.accent, 0, 0, 0, fin)
      engine(side * 0.75, -0.05, zt - 0.6, 0.5)
      P.muzzles.push(k.V(side * 5.0, 0.2, -2.2))
    }
    tipX = 5.0; tipY = 0.2; tipZ = -0.8
  }
  // Ракеты на подвеске под корпусом.
  for (const x of [-1.5, 1.5, -2.4, 2.4]) { store(c, k, 'short', x, -0.6, 0.2); P.hard.push(k.V(x, -0.62, -1.2)) }
  for (const m of P.muzzles.slice(0, 2)) flash(c, k, m.x, m.y, m.z + 0.5)
  // Посадочные опоры (по умолчанию убраны).
  const gear = k.group(0, 0, 0)
  for (const [x, z] of [[0, zn + 3], [-1.4, zt - 2.5], [1.4, zt - 2.5]]) { k.mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), M.metal, x, -0.9, z, gear); k.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), M.dark, x, -1.5, z, gear) }
  P.gear = gear
  P.strobes.push(k.lamp(new THREE.Color(glow).multiplyScalar(2.4), 0, 0.8, zt - 2), k.lamp(new THREE.Color(2.4, 2.5, 2.6), 0, -0.5, 0))
  P.tips.push(k.V(-tipX, tipY, tipZ), k.V(tipX, tipY, tipZ))
}

// ---------- дракон ----------
const BEAST = ['#7a2a2a', '#2f5a3a', '#2d3f6b', '#6b4a1f', '#3b2b55', '#5f6b70', '#8a3a12']
function buildCreature(c) {
  const { THREE, r, M, S, P, o } = c
  const k = kit(c)
  const base = o.color || (o.camo === 'plain' || !o.camo ? pickOf(r, BEAST) : paintColors(o.camo, null)[1])
  const tc = new THREE.Color(base), belly = '#' + tc.clone().lerp(new THREE.Color('#e8d3a2'), 0.55).getHexString()
  const mem = o.accent ? '#' + tc.clone().lerp(new THREE.Color(o.accent), 0.55).getHexString() : '#' + tc.clone().multiplyScalar(0.7).getHexString()
  const skin = M.solid(base, { rough: 0.75, metal: 0.05 }), under = M.solid(belly, { rough: 0.8, metal: 0 })
  const memMat = M.solid(mem, { rough: 0.85, metal: 0 }); memMat.side = THREE.DoubleSide
  if (memMat.transparent !== undefined && M.style === 'real') { memMat.transparent = true; memMat.opacity = 0.92 }
  const bone = M.solid('#d9cfb4', { rough: 0.6, metal: 0 }), spike = o.accent ? M.accent : M.solid('#2b2522', { rough: 0.6, metal: 0 })
  const eyeMat = M.light(new THREE.Color(2.6, 1.6, 0.3))
  const ks = 0.8 + r() * 0.16
  c.body.scale.setScalar(ks); c.scale = ks
  // Туловище и брюхо.
  const bodySt = [{ z: -2.4, rx: 0.5, ryTop: 0.5, ryBot: 0.55 }, { z: -1.4, rx: 0.95, ryTop: 0.85, ryBot: 1.0 }, { z: 0.6, rx: 1.0, ryTop: 0.9, ryBot: 1.05, spine: 0.12 }, { z: 2.2, rx: 0.7, ryTop: 0.65, ryBot: 0.7 }, { z: 2.9, rx: 0.5, ryTop: 0.5, ryBot: 0.5 }]
  k.mesh(loftBody(THREE, bodySt, S.rad), skin)
  k.mesh(loftBody(THREE, bodySt.map((s) => ({ ...s, rx: s.rx * 0.75, ryTop: 0.05, ryBot: s.ryBot * 1.02, yOff: -0.02 })), Math.max(10, S.rad - 10)), under)
  // Шея и голова (шея приподнята).
  const neck = k.group(0, 0.35, -2.2); neck.rotation.x = 0.32
  k.mesh(loftBody(THREE, [{ z: 0.2, rx: 0.55, ryTop: 0.5, ryBot: 0.55 }, { z: -1.4, rx: 0.42, ryTop: 0.4, ryBot: 0.42 }, { z: -2.7, rx: 0.34, ryTop: 0.34, ryBot: 0.36 }], Math.max(10, S.rad - 10)), skin, 0, 0, 0, neck)
  const head = k.group(0, 0.05, -2.7, neck); head.rotation.x = -0.35
  const horned = r() < 0.75
  k.mesh(loftBody(THREE, [{ z: 0.3, rx: 0.36, ryTop: 0.36, ryBot: 0.32 }, { z: -0.4, rx: 0.42, ryTop: 0.4, ryBot: 0.3 }, { z: -1.3, rx: 0.26, ryTop: 0.22, ryBot: 0.2, yOff: -0.06 }, { z: -1.9, rx: 0.14, ryTop: 0.12, ryBot: 0.1, yOff: -0.1 }], Math.max(10, S.rad - 12)), skin, 0, 0, 0, head)
  k.mesh(loftBody(THREE, [{ z: 0.1, rx: 0.28, ryTop: 0.04, ryBot: 0.18, yOff: -0.22 }, { z: -1.6, rx: 0.12, ryTop: 0.03, ryBot: 0.08, yOff: -0.24 }], 10), under, 0, 0, 0, head)
  for (const s of [-1, 1]) {
    k.fx(k.mesh(new THREE.SphereGeometry(0.07, 6, 6), eyeMat, s * 0.3, 0.18, -0.55, head))
    if (horned) { const h = new THREE.ConeGeometry(0.09, 0.9, 6); h.translate(0, 0.45, 0); const m = k.mesh(h, bone, s * 0.22, 0.25, 0.2, head); m.rotation.set(-1.1, 0, -s * 0.35) }
  }
  // Хвост (покачивается) и шипы по спине цветом стороны.
  const tail = k.group(0, 0.1, 2.8)
  const tl = 5.5 + r() * 1.5
  k.mesh(loftBody(THREE, [{ z: 0, rx: 0.52, ryTop: 0.5, ryBot: 0.5 }, { z: tl * 0.4, rx: 0.3, ryTop: 0.28, ryBot: 0.28, yOff: -0.1 }, { z: tl, rx: 0.04, ryTop: 0.04, ryBot: 0.04, yOff: -0.25 }], Math.max(10, S.rad - 12)), skin, 0, 0, 0, tail)
  const fin = new THREE.ConeGeometry(0.45, 0.9, 4); fin.rotateX(Math.PI / 2); fin.scale(0.2, 1, 1)
  k.mesh(fin, spike, 0, -0.25, tl - 0.2, tail)
  for (let i = 0; i < 9; i++) {
    const z = -2.0 + i * 0.75, on = z > 2.6 ? tail : c.body, zz = z > 2.6 ? z - 2.8 : z
    const sz = 0.32 - Math.abs(i - 3) * 0.025
    const g = new THREE.ConeGeometry(sz * 0.5, sz * 1.4, 4); g.translate(0, sz * 0.7, 0)
    k.mesh(g, spike, 0, z > 2.6 ? 0.42 - (z - 2.8) * 0.05 : 0.85 + (i < 3 ? 0.05 : 0), zz, on).rotation.x = 0.5
  }
  // Лапы поджаты под брюхом; передние с когтями (точки для «бомб»).
  for (const [x, z, s] of [[-0.6, -1.3, 0.8], [0.6, -1.3, 0.8], [-0.7, 1.6, 1], [0.7, 1.6, 1]]) {
    const lg = k.group(x, -0.7, z)
    lg.rotation.x = 1.1
    k.mesh(new THREE.CapsuleGeometry(0.18 * s, 0.7 * s, 3, 8), skin, 0, -0.35 * s, 0, lg)
    for (const cx of [-0.08, 0.08]) { const cl = new THREE.ConeGeometry(0.04, 0.22, 5); k.mesh(cl, bone, cx, -0.85 * s, 0.05, lg).rotation.x = -0.6 }
  }
  P.hard.push(k.V(-0.6, -1.35, -1.0), k.V(0.6, -1.35, -1.0))
  // Крылья: плечо (взмах), локоть (догоняет), пальцы с перепонкой.
  const span = 1.02 + r() * 0.2
  for (const side of [-1, 1]) {
    const sh = k.group(side * 0.72, 0.62, -1.0)
    const E = [side * 2.6 * span, 0.25, 0.5]
    k.mesh(capsuleBetween(THREE, [0, 0, 0], E, 0.16), skin, 0, 0, 0, sh)
    const el = k.group(E[0], E[1], E[2], sh)
    const Wr = [side * 2.3 * span, 0.05, -0.35]
    k.mesh(capsuleBetween(THREE, [0, 0, 0], Wr, 0.11), skin, 0, 0, 0, el)
    // Концы трёх пальцев от запястья: вбок, назад-вбок, назад.
    const tipsF = [[3.4, -0.15, 0.9], [2.6, -0.25, 2.5], [1.4, -0.3, 3.4]].map((p) => [Wr[0] + side * p[0] * span, Wr[1] + p[1], Wr[2] + p[2]])
    for (const t of tipsF) k.mesh(capsuleBetween(THREE, Wr, t, 0.06), bone, 0, 0, 0, el)
    const outerPts = [[0, 0, 0], Wr, ...tipsF, [side * 0.2, -0.2, 3.1]]
    k.mesh(fan(THREE, outerPts), memMat, 0, 0, 0, el).castShadow = true
    k.mesh(fan(THREE, [[0, 0, 0], E, [E[0] + side * 0.2, E[1] - 0.2, E[2] + 3.1], [side * 0.1, -0.2, 3.2]]), memMat, 0, 0, 0, sh)
    k.mesh(new THREE.ConeGeometry(0.06, 0.35, 5), bone, Wr[0], Wr[1] + 0.15, Wr[2], el)
    P.wings.push({ sh, el, side })
    P.tips.push(k.V(side * 0.72 + E[0] + tipsF[0][0], 0.62 + E[1] + tipsF[0][1], -1.0 + E[2] + tipsF[0][2]))
  }
  P.tailG = tail; P.neck = neck
  // Пасть: огонь вперёд из головы (точка в осях тела по позе покоя).
  P.muzzles.push(k.V(0, 0.35 + Math.sin(0.32) * 2.7 + 0.1, -2.2 - Math.cos(0.32) * 2.7 - 1.9))
  P.exhaust.push(k.V(0, 0.3, 2.6))
  P.eye = k.V(0, 1.6, -2.2)
}
// Кость или сустав: капсула между двумя точками.
function capsuleBetween(THREE, a, b, rad) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length()
  const g = new THREE.CapsuleGeometry(rad, Math.max(0.01, len - rad * 2), 3, 8)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  return g
}

const BUILD = { jet: buildJet, prop: buildProp, heli: buildHeli, ship: buildShip, creature: buildCreature }

/** Летающая машина: { root, kind, size, muzzles, hard, exhaust, tips, eye, set(c), stores(n), dispose() }. */
export function makePlane(o = {}, THREE0) {
  const THREE = THREE0 || o.THREE
  if (!THREE || !THREE.Group) throw new Error('makePlane: THREE is required (second argument or o.THREE)')
  const kind = PLANE_KINDS.includes(o.kind) ? o.kind : 'jet'
  const seed = Math.abs(Math.round(+o.seed || 1)) || 1
  const style = typeof o.style === 'string' ? o.style : 'real'
  const quality = ['high', 'mid', 'low'].includes(o.quality) ? o.quality : 'high'
  const flat = FLAT.includes(style)
  const lo = quality === 'low' || flat
  const S = flat ? { rad: 10, chord: 4, cyl: 8 } : quality === 'low' ? { rad: 14, chord: 6, cyl: 10 } : quality === 'mid' ? { rad: 24, chord: 9, cyl: 14 } : { rad: 34, chord: 12, cyl: 18 }
  const M = materials(THREE, { style, camo: o.camo || 'plain', color: o.color || null, accent: o.accent || null, seed, quality })
  M.style = style
  const root = new THREE.Group()
  root.name = 'plane_' + kind
  const body = new THREE.Group()
  root.add(body)
  const P = { ailerons: [], elevators: [], canards: [], rudders: [], props: [], rotors: [], tailRotors: [], burners: [], plumes: [], stores: [], strobes: [], flash: [], wings: [], muzzles: [], hard: [], exhaust: [], tips: [], gear: null, eye: new THREE.Vector3(0, 1, -3) }
  const c = { THREE, r: rng(seed * 9973 + kind.length * 131), M, S, lo, root, body, P, o, scale: 1 }
  BUILD[kind](c)
  // Точки в осях root (с масштабом тела).
  const sc = (v) => v.multiplyScalar(c.scale)
  for (const k of ['muzzles', 'hard', 'exhaust', 'tips']) P[k].forEach(sc)
  sc(P.eye)
  // Размер по деталям корпуса (без факелов, пара и вспышек).
  root.updateMatrixWorld(true)
  const box = new THREE.Box3(), tmp = new THREE.Box3()
  root.traverse((m) => {
    if (!m.isMesh || m.userData.fx) return
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)
    box.union(tmp)
  })
  const sz = box.getSize(new THREE.Vector3())
  const size = { len: +sz.z.toFixed(2), span: +Math.max(sz.x, c.spanMin || 0).toFixed(2), height: +sz.y.toFixed(2) }
  if (P.gear) { P.gear.visible = false }

  // ---------- движение ----------
  const sm = { p: 0, r: 0, y: 0, flapA: 0, gear: 0 }
  let last = null, spinP = 0, spinR = 0, spinT = 0, phase = 0
  function set(cc = {}) {
    const t = Number.isFinite(cc.t) ? cc.t : (last ?? 0) + 1 / 60
    const dt = Number.isFinite(cc.dt) ? clamp(cc.dt, 0, 0.1) : last == null ? 1 / 60 : clamp(t - last, 0, 0.1)
    last = t
    const dead = !!cc.dead
    const kk = Math.min(1, dt * 14)
    sm.p += ((dead ? 0 : clamp(+cc.pitch || 0, -1, 1)) - sm.p) * kk
    sm.r += ((dead ? 0 : clamp(+cc.roll || 0, -1, 1)) - sm.r) * kk
    sm.y += ((dead ? 0 : clamp(+cc.yaw || 0, -1, 1)) - sm.y) * kk
    for (const a of P.ailerons) a.pivot.rotation.x = sm.r * a.side * 0.42
    for (const e of P.elevators) e.pivot.rotation.x = -sm.p * 0.38 + sm.r * e.side * 0.1
    for (const e of P.canards) e.pivot.rotation.x = sm.p * 0.3
    for (const rd of P.rudders) rd.rotation.y = sm.y * 0.35
    const thr = dead ? 0 : clamp(Number.isFinite(cc.throttle) ? cc.throttle : 0.6, 0, 1.35)
    const ab = dead ? 0 : cc.boost ? 1 : clamp((thr - 1) / 0.35, 0, 1)
    // Факел: у реактивного виден на форсаже (на тяге слабый), у звездолёта всегда по тяге.
    const I = dead ? 0 : P.shipGlow ? clamp(0.25 + thr * 0.6 + ab * 0.4, 0, 1.2) : clamp(Math.max(ab, (thr - 0.55) * 0.35), 0, 1)
    for (const b of P.burners) { b.uniforms.uTime.value = t; b.uniforms.uIntensity.value = I }
    for (const m of P.plumes) { m.visible = I > 0.02; m.scale.z = 0.4 + 0.7 * I }
    // Винты: скорость по тяге; диск размытия на оборотах.
    const pw = dead ? 3 : 14 + thr * 60
    spinP += dt * pw
    for (const p of P.props) { p.spin.rotation.z = spinP * p.dir; p.disc.material.opacity = clamp((pw - 18) / 50, 0, 1) * 0.2 }
    spinR += dt * (dead ? 4 : 24 + thr * 6)
    spinT += dt * (dead ? 8 : 70)
    for (const rt of P.rotors) { rt.g.rotation.y = spinR * rt.dir; rt.disc.visible = !dead }
    for (const tr of P.tailRotors) tr.rotation.x = spinT
    if (P.tilt) { P.tilt.rotation.x = -sm.p * 0.09; P.tilt.rotation.z = -sm.r * 0.09 }
    // Мигалки, шасси, вспышка пушки, конус пара.
    P.strobes.forEach((s, i) => { s.visible = ((t * 0.83 + i * 0.37) % 1) < 0.08 })
    if (P.gear) {
      sm.gear += (clamp(Number.isFinite(cc.gear) ? cc.gear : 0, 0, 1) - sm.gear) * Math.min(1, dt * 3)
      P.gear.visible = sm.gear > 0.04
      P.gear.position.y = (1 - sm.gear) * 1.3
      P.gear.scale.y = 0.3 + 0.7 * sm.gear
    }
    const firing = !!cc.fire && !dead
    for (const f of P.flash) { f.visible = firing && ((t * 40) | 0) % 2 === 0; if (f.visible) f.rotation.z = t * 37 }
    if (P.vapor) {
      const sp = Number.isFinite(cc.speed) ? cc.speed : 0
      const vI = dead ? 0 : clamp((sp - 300) / 30, 0, 1) * clamp((420 - sp) / 50, 0, 1) * (0.4 + 0.6 * Math.abs(sm.p))
      P.vapor.uniforms.uIntensity.value = vI; P.vapor.uniforms.uTime.value = t
      P.vaporMesh.visible = vI > 0.01
    }
    // Дракон: взмахи по тяге, на малой тяге парит, на рывке бьёт чаще, на крутом наборе прижимает крылья.
    if (P.wings.length) {
      const glide = thr < 0.25 && !cc.boost
      const freq = dead ? 0 : glide ? 0.25 : 0.8 + Math.min(1.35, thr) * 1.2 + (cc.boost ? 0.9 : 0)
      const ampT = dead ? 0 : glide ? 0.06 : 0.42 + Math.min(1, thr) * 0.22 + (cc.boost ? 0.12 : 0)
      sm.flapA += (ampT - sm.flapA) * Math.min(1, dt * 3)
      phase += dt * freq * Math.PI * 2
      const fold = clamp(sm.p, 0, 1) * 0.6
      for (const w of P.wings) {
        const s = w.side
        if (dead) { w.sh.rotation.set(0, 0, s * 0.9); w.el.rotation.set(0, 0, s * 0.4); continue }
        w.sh.rotation.z = s * (sm.flapA * Math.sin(phase) + 0.08 - sm.r * s * 0.15)
        w.el.rotation.z = s * (sm.flapA * 0.6 * Math.sin(phase - 0.7) + (glide ? 0.05 : 0))
        w.sh.rotation.y = -s * fold * 0.5
      }
      if (P.tailG) P.tailG.rotation.y = Math.sin(t * 1.3) * 0.08 - sm.y * 0.25
      if (P.tailG) P.tailG.rotation.x = -sm.p * 0.12
      if (P.neck) P.neck.rotation.x = 0.32 + Math.sin(phase) * sm.flapA * 0.06
    }
  }
  function stores(n) {
    const k = Math.max(0, Math.floor(+n || 0))
    P.stores.forEach((s, i) => { s.visible = i < k })
  }
  function dispose() {
    root.traverse((m) => { if (m.isMesh) m.geometry.dispose() })
    for (const m of M.list) m.dispose()
    if (root.parent) root.parent.remove(root)
  }
  set({ t: 0, dt: 0 })
  return {
    root, kind, size,
    muzzles: P.muzzles, hard: P.hard, exhaust: P.exhaust, tips: P.tips, eye: P.eye,
    set, stores, dispose,
  }
}
