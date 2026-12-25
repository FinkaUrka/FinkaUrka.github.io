/*
 * genre-behind-models.js: модели движка genre-behind.js из деталей look3d (L.parts, обводка и материал стиля).
 *
 *   ride(L, { kind, color, driver })  ->  Group: машина, карт, грузовик, мотоцикл (L.vehicle), повозка с лошадью,
 *                                          лодка, ховер. userData.tick(dt, speed, steer) оживляет свои: ноги
 *                                          лошади и колёса, качка лодки, парение ховера; userData.ride для
 *                                          L.fx.boost (пламя из выхлопа) и L.fx.smoke (дым из-под колёс).
 *   platformParts(block, p, C)          ->  детали платформы уровня по виду (трава, камень, дерево, металл,
 *                                          облако, кристалл, лёд, песок), низ острова конусом.
 *   cone(), canister(), spring(), door() ->  мелкие предметы трассы и уровня.
 */
import { P, mix, shade, tag } from './look3d-base.js'

const DARK = '#22252e', GLASS = '#2b3a55'

function wheel(L, r, w, rim) {
  const THREE = L.THREE, g = new THREE.Group()
  g.add(L.parts.mesh([P('cyl', DARK, [r, w, r], [0, 0, 0], [0, 0, Math.PI / 2]), P('cyl', rim, [r * 0.62, w * 1.1, r * 0.62], [0, 0, 0], [0, 0, Math.PI / 2])], { key: 'gbw' + r + w + rim }))
  for (let k = 0; k < 4; k++) g.add(L.parts.mesh([P('box', rim, [w * 0.6, r * 0.9, 0.04], [0, 0, 0], [(k * Math.PI) / 4, 0, 0])], { key: 'gbs' + r + w + rim + k }))
  return g
}

// Свой транспорт: повозка, лодка, ховер. Нос в -z, как у L.vehicle.
function custom(L, kind, color, driverLook) {
  const THREE = L.THREE, C = L.palette, root = new THREE.Group(), body = new THREE.Group()
  root.add(body)
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  let driver = null
  const seat = (x, y, z, s) => {
    driver = L.character({ color: '#e8443a', ...driverLook, add: false })
    driver.scale.setScalar(s); driver.position.set(x, y, z)
    const R = driver.userData.rig
    if (R) { for (const l of R.legs) l.rotation.x = 1.4; for (const a of R.arms) a.rotation.x = 1.1 }
    body.add(driver)
  }
  const anim = { t: Math.random() * 9 }
  if (kind === 'wagon') {
    const wood = mix(color, C.wood, 0.35)
    body.add(L.parts.mesh([
      P('box', wood, [0.85, 0.32, 1.05], [0, 0.95, 0.75]), P('box', shade(wood, -0.25), [0.9, 0.06, 1.1], [0, 1.27, 0.75]),
      P('box', shade(wood, 0.15), [0.8, 0.08, 0.3], [0, 1.4, 0.2]),
      P('cyl', shade(C.wood, -0.2), [0.04, 1.05, 0.04], [-0.45, 0.9, -0.85], [Math.PI / 2 + 0.12, 0, 0]),
      P('cyl', shade(C.wood, -0.2), [0.04, 1.05, 0.04], [0.45, 0.9, -0.85], [Math.PI / 2 + 0.12, 0, 0]),
      P('box', color, [0.88, 0.05, 1.08], [0, 1.0, 0.75]),
    ], { key: 'gbwagon' + color }))
    // Лошадь: тело, шея, голова, грива, хвост; ноги отдельно (машут на ходу).
    const coat = '#8a5a34', mane = '#3a2414'
    const horse = new THREE.Group()
    horse.position.set(0, 0, -1.95)
    horse.add(L.parts.mesh([
      P('ball', coat, [0.36, 0.36, 0.78], [0, 1.2, 0]), P('ball', coat, [0.2, 0.42, 0.2], [0, 1.6, -0.62], [0.55, 0, 0]),
      P('ball', coat, [0.17, 0.2, 0.34], [0, 1.88, -0.92], [0.25, 0, 0]), P('box', mane, [0.05, 0.3, 0.22], [0, 1.82, -0.55], [0.55, 0, 0]),
      P('cone', mane, [0.08, 0.36, 0.08], [0, 1.15, 0.85], [-2.3, 0, 0]), P('ball', '#ffffff', [0.05, 0.05, 0.05], [0.11, 1.95, -1.05]), P('ball', '#ffffff', [0.05, 0.05, 0.05], [-0.11, 1.95, -1.05]),
      P('cone', coat, [0.06, 0.12, 0.06], [0.1, 2.1, -0.86]), P('cone', coat, [0.06, 0.12, 0.06], [-0.1, 2.1, -0.86]),
    ], { key: 'gbhorse' }))
    const legs = []
    for (const [x, z] of [[-0.18, -0.48], [0.18, -0.48], [-0.18, 0.48], [0.18, 0.48]]) {
      const pv = new THREE.Group(); pv.position.set(x, 1.05, z)
      pv.add(L.parts.mesh([P('cyl', coat, [0.07, 0.48, 0.07], [0, -0.48, 0]), P('cyl', '#2a1a10', [0.08, 0.06, 0.08], [0, -0.96, 0])], { key: 'gbleg' }))
      horse.add(pv); legs.push(pv)
    }
    body.add(horse)
    const wheels = [[-0.95, 0.55, 0.75], [0.95, 0.55, 0.75]].map(([x, y, z]) => { const w = wheel(L, 0.55, 0.08, mix(C.wood, '#f3d9a8', 0.3)); w.position.set(x, y, z); body.add(w); return w })
    seat(0, 1.32, 0.15, 0.62)
    anim.tick = (dt, v) => {
      anim.t += dt * (0.6 + Math.abs(v) * 0.35)
      legs.forEach((l, i) => { l.rotation.x = Math.sin(anim.t * 2.4 + (i % 2 ? Math.PI : 0) + (i > 1 ? 1.2 : 0)) * Math.min(0.7, Math.abs(v) * 0.05) })
      horse.position.y = Math.abs(Math.sin(anim.t * 2.4)) * Math.min(0.12, Math.abs(v) * 0.008)
      for (const w of wheels) w.rotation.x -= (v * dt) / 0.55
    }
    root.userData.ride = { body, rear: [V(-0.95, 0.08, 0.75), V(0.95, 0.08, 0.75)], exhaust: [{ at: V(0, 0.9, 1.9), dir: V(0, 0, 1) }] }
  } else if (kind === 'boat') {
    const hull = color, deck = mix(color, '#ffffff', 0.75)
    body.add(L.parts.mesh([
      P('box', hull, [0.95, 0.32, 1.55], [0, 0.32, 0.35]), P('cone', hull, [0.95, 0.85, 0.32], [0, 0.32, -1.62], [-Math.PI / 2, 0, 0]),
      P('box', deck, [0.88, 0.05, 1.5], [0, 0.66, 0.35]), P('flat', '#ffffff', [0.96, 0.04, 1.56], [0, 0.42, 0.35]),
      P('box', GLASS, [0.6, 0.2, 0.06], [0, 0.95, -0.35], [-0.5, 0, 0]), P('box', shade(hull, -0.3), [0.35, 0.3, 0.25], [0, 0.6, 1.9]),
    ], { key: 'gbboat' + color }))
    seat(0, 0.7, 0.3, 0.6)
    anim.tick = (dt, v, steer) => {
      anim.t += dt
      body.position.y = Math.sin(anim.t * 2.1) * 0.07 + Math.min(0.25, Math.abs(v) * 0.01)
      body.rotation.x = -Math.min(0.14, Math.abs(v) * 0.006) + Math.sin(anim.t * 1.7) * 0.03
      body.rotation.z += ((steer || 0) * 0.18 - body.rotation.z) * Math.min(1, dt * 5)
    }
    root.userData.ride = { body, rear: [V(-0.6, 0.1, 1.9), V(0.6, 0.1, 1.9)], exhaust: [{ at: V(0, 0.55, 2.15), dir: V(0, 0, 1) }], wake: V(0, 0.15, 2.1) }
  } else {
    // Ховер: приплюснутый корпус, кабина, кили, свечение снизу.
    const glow = C.accent
    body.add(L.parts.mesh([
      P('ball', color, [1.0, 0.32, 1.95], [0, 0.55, 0]), P('dome', GLASS, [0.5, 0.36, 0.7], [0, 0.78, -0.2]),
      P('box', shade(color, -0.25), [0.06, 0.35, 0.5], [-0.72, 0.85, 1.3], [0, 0, -0.35]), P('box', shade(color, -0.25), [0.06, 0.35, 0.5], [0.72, 0.85, 1.3], [0, 0, 0.35]),
      P('flat', glow, [0.75, 0.02, 1.5], [0, 0.24, 0], null, 1), P('cyl', '#3a3f4f', [0.22, 0.3, 0.22], [0, 0.6, 1.85], [Math.PI / 2, 0, 0]),
      P('flat', glow, [0.05, 0.06, 1.6], [-0.98, 0.58, 0], null, 1), P('flat', glow, [0.05, 0.06, 1.6], [0.98, 0.58, 0], null, 1),
    ], { key: 'gbhover' + color + glow }))
    seat(0, 0.62, -0.1, 0.5)
    anim.tick = (dt, v, steer) => {
      anim.t += dt
      body.position.y = 0.35 + Math.sin(anim.t * 3) * 0.06
      body.rotation.z += ((steer || 0) * 0.3 - body.rotation.z) * Math.min(1, dt * 5)
    }
    root.userData.ride = { body, rear: [V(-0.5, 0.25, 1.6), V(0.5, 0.25, 1.6)], exhaust: [{ at: V(0, 0.6, 2.15), dir: V(0, 0, 1) }] }
  }
  root.userData.tick2 = anim.tick
  root.userData.driver = driver
  root.traverse((n) => { if (n.isMesh && !n.userData.hull) n.castShadow = true })
  return root
}

// Транспорт из деталей темы (model, нос в -z): корпус в body, задние точки и выхлоп по рамке деталей
// (дым и пламя ускорения L.fx), водитель в деталях.
function modelRide(L, parts) {
  const THREE = L.THREE, root = new THREE.Group(), body = new THREE.Group()
  root.add(body)
  const m = L.model(parts, { add: false })
  body.add(m)
  const box = new THREE.Box3().setFromObject(m), ok = !box.isEmpty()
  const back = ok ? box.max.z : 1.8, side = ok ? Math.max(0.3, Math.min(Math.abs(box.min.x), box.max.x) * 0.7) : 0.6, mid = ok ? Math.max(0.3, box.min.y + (box.max.y - box.min.y) * 0.35) : 0.5
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  root.userData.ride = { body, rear: [V(-side, 0.08, back), V(side, 0.08, back)], exhaust: [{ at: V(0, mid, back + 0.05), dir: V(0, 0, 1) }] }
  root.userData.model = true
  root.traverse((n) => { if (n.isMesh && !n.userData.hull) n.castShadow = true })
  return root
}
// Водитель из деталей (driver.model) на место водителя набора: начало деталей на сиденье, масштаб водителя.
function seatModel(L, v, parts) {
  const R = v.userData.ride, d = (R && R.driver) || v.userData.driver
  if (!d || !d.parent) return
  const m = L.model(parts, { add: false })
  m.position.set(d.position.x, d.position.y + (d.userData.hipY || 0.28) * d.scale.y, d.position.z)
  m.scale.copy(d.scale)
  d.parent.add(m)
  d.parent.remove(d)
  if (R && R.driver) R.driver = m
  if (v.userData.driver) v.userData.driver = m
}

// Транспорт гонки: свои виды набора (L.vehicle), повозка, лодка, ховер или свой из деталей (model).
// driverModel: водитель из деталей на транспорте набора. Сломалась сборка деталей: вид набора.
export function ride(L, o) {
  if (o.model) {
    try { const v = modelRide(L, o.model); v.rotation.order = 'YXZ'; L.scene.add(v); return v } catch (err) { console.warn('[behind] vehicle model: ' + (err && err.message) + ', default look used') }
  }
  const k = o.kind
  let v
  if (k === 'car' || k === 'kart' || k === 'truck' || k === 'bike') v = L.vehicle({ kind: k, color: o.color, stripes: o.stripes, spoiler: k === 'car' && o.body !== 'pickup', body: o.body, driver: Object.keys(o.driver || {}).length ? o.driver : undefined })
  else { v = custom(L, k, o.color, o.driver || {}); L.scene.add(v) }
  v.rotation.order = 'YXZ'
  if (o.driverModel) { try { seatModel(L, v, o.driverModel) } catch (err) { console.warn('[behind] driver model: ' + (err && err.message) + ', default driver used') } }
  return v
}

// Детали платформы уровня (в осях платформы, верх на y = 0): вид по блоку темы.
// tint: свой цвет верха (тема level.color); mark: [цвет, доля] подмешать к верху (контрольная точка, падающая).
export function platformParts(block, p, C, tint, mark) {
  const round = p.shape === 'round', w = round ? p.r : p.w / 2, d = round ? p.r : p.d / 2, h = p.h
  let top = tint || { grass: C.ground, stone: mix(C.rock, '#ffffff', 0.15), wood: mix(C.wood, '#f3d9a8', 0.25), metal: '#9aa3b5', cloud: '#ffffff', crystal: mix(C.accent, '#ffffff', 0.35), ice: '#cdeefa', sand: C.path }[block] || C.ground
  if (mark) top = mix(top, mark[0], mark[1])
  const side = { grass: mix(C.rock, C.wood, 0.4), stone: C.rock, wood: C.wood, metal: '#5d6577', cloud: '#e6eef7', crystal: mix(C.scenery, C.accent, 0.4), ice: '#8fcbe6', sand: mix(C.path, C.rock, 0.4) }[block] || C.rock
  const shape = round ? 'cyl' : 'box', out = []
  if (block === 'cloud') {
    out.push(P(shape, top, [w, h * 0.5, d], [0, -h * 0.5, 0]))
    const n = Math.max(3, Math.round((w + d) * 1.2))
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rx = Math.cos(a) * w * 0.85, rz = Math.sin(a) * d * 0.85; out.push(P('ball', i % 2 ? '#ffffff' : '#eef3fa', [0.55, 0.4, 0.55], [rx, -h * 0.55, rz])) }
    return out
  }
  // Бок платформы: кладка, дерево или металл библиотеки текстур (look3d-texlib.js), верх своим цветом.
  const surf = block === 'wood' ? 'wood' : block === 'metal' ? 'metal' : block === 'crystal' || block === 'ice' ? null : 'wall'
  const body = [P(shape, side, [w, h * 0.5 - 0.06, d], [0, -h * 0.5 - 0.06, 0])]
  out.push(...(surf ? tag(body, surf) : body), P(shape, top, [w + 0.04, 0.09, d + 0.04], [0, -0.07, 0]))
  if (block === 'grass') out.push(P(shape, shade(C.ground, -0.12), [w + 0.06, 0.05, d + 0.06], [0, -0.17, 0]))
  if (block === 'wood' && !round) for (let k = -1; k <= 1; k += 2) out.push(P('box', shade(C.wood, -0.3), [w + 0.02, 0.03, 0.04], [0, 0.005, k * d * 0.5]))
  if (block === 'metal' || block === 'crystal') out.push(P(shape, C.accent, [w + 0.07, 0.035, d + 0.07], [0, -0.2, 0], null, 0.9))
  // Низ: у островов и травы конус скалы, у кристалла острые грани.
  if (round || block === 'grass' || block === 'sand') out.push(P('cone', shade(side, -0.15), [w * 0.9, Math.max(1.2, w * 1.1), d * 0.9], [0, -h - Math.max(1.2, w * 1.1) + 0.05, 0], [Math.PI, 0, 0]))
  if (block === 'crystal') out.push(P('oct', mix(C.accent, C.scenery, 0.5), [w * 0.6, 1.3, d * 0.6], [0, -h - 1, 0], null, 0.3))
  return out
}

export const cone = (C) => [P('cone', '#ff7a1a', [0.32, 0.55, 0.32], [0, 0.55, 0]), P('flat', '#ffffff', [0.22, 0.06, 0.22], [0, 0.6, 0]), P('box', '#2a2d35', [0.4, 0.04, 0.4], [0, 0.04, 0])]
export const canister = (C) => [P('cyl', C.accent, [0.28, 0.42, 0.28], [0, 0, 0], null, 0.5), P('cyl', '#ffffff', [0.3, 0.06, 0.3], [0, 0.18, 0], null, 0.6), P('cyl', '#3a3f4f', [0.1, 0.1, 0.1], [0, 0.5, 0])]
export const spring = (C) => [P('cyl', '#3a3f4f', [1.05, 0.12, 1.05], [0, -0.12, 0]), P('cyl', C.accent, [0.95, 0.08, 0.95], [0, 0.02, 0], null, 0.4), P('torus', '#c8ccd6', [0.5, 0.5, 0.12], [0, -0.35, 0], [Math.PI / 2, 0, 0])]
// Выход уровня: портал-рамка со свечением.
export const door = (C) => [
  P('box', C.rock, [0.25, 1.6, 0.3], [-1.1, 1.6, 0]), P('box', C.rock, [0.25, 1.6, 0.3], [1.1, 1.6, 0]), P('box', C.rock, [1.35, 0.25, 0.32], [0, 3.3, 0]),
  P('flat', C.accent, [0.85, 1.45, 0.03], [0, 1.55, 0], null, 1), P('ball', C.gold, [0.18, 0.18, 0.18], [0, 3.62, 0], null, 0.6),
]
