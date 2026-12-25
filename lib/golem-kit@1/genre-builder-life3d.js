/*
 * genre-builder-life3d.js: жизнь на улицах 3D-вида стройки (genre-builder-view.js): жители, бойцы, толпа безумцев и
 * тела — одна склейка на всех (туловище и голова, InstancedMesh, рубашка и кожа копией); машины — модели набора
 * look3d-cars.js, склеенные в один вызов отрисовки на тип (genre-builder-life3d-mesh.js, мигалки служб в нём), пока
 * тип не пришёл или в стилях без машин — коробочки; кровь — следы juice (stain, тают сами, предел набора); выстрелы
 * бойцов — одна линия на всех. Игра улиц — genre-builder-life.js, одна с 2D.
 * Скорость (01.12, телефон, ЦП ×4): кадр стройки — в основном вызовы отрисовки three, поэтому всё по одному вызову,
 * пустое вне отрисовки (у three пустая InstancedMesh всё равно ставит программу и униформы), life: false — ничего.
 *
 *   const LV = makeLife3d(L, T, sim, life, { wx, wz, CS })   LV.sync(dt, time)   LV.reset()
 */
import { loadCarType, carsOn } from './look3d-cars.js'
import { peopleMesh, carMesh } from './genre-builder-life3d-mesh.js'

const SHIRTS = ['#d64541', '#3a7bd5', '#f0a030', '#e8e4da', '#2c3e50', '#16a085', '#8e5bb0', '#d35400']
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524']
const CRAZY = ['#5a1a1a', '#3d3d3d', '#6b2a2a']
const CARS = ['#b8322a', '#2e6fc4', '#e0b020', '#e8e8e4', '#2d3436', '#2f8f55', '#7f8c8d']
const UNIT = { police: '#1f3f8f', army: '#56693a' }
// Тип машины набора на службу; поток жителей по ступени (каждый тип — свой вызов отрисовки).
const SVC_CAR = { police: 'police', medic: 'ambulance', fire: 'firetruck', army: 'truck' }
const SC = 0.3 // машина 4,3 м -> 1,3 единицы (клетка 2 единицы)

export function makeLife3d(L, T, sim, life, o) {
  // life: false — ни одной склейки в сцене.
  if (!life.enabled) return { sync() {}, reset() { life.reset() } }
  const THREE = L.THREE, scene = L.scene, J = L.juice, { wx, wz, CS } = o
  const phone = !!(L.soft || (globalThis.Golem && (globalThis.Golem.isTouch || L.quality === 'low'))) // и бот без видеокарты
  const real = T.style === 'real'
  const traffic = phone ? ['sedan'] : ['sedan', 'suv', 'taxi']
  const mat = () => (real ? new THREE.MeshStandardMaterial({ roughness: 0.8 }) : new THREE.MeshLambertMaterial())
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3()
  // Цвета один раз (col.set('#rrggbb') разбирает строку на каждого человека 30 раз в секунду).
  const cols = new Map(), C3 = (h) => { let c = cols.get(h); if (!c) cols.set(h, (c = new THREE.Color(h))); return c }

  // ---------- люди: туловище и голова одной склейкой на всех ----------
  const NP = 112, P = peopleMesh(THREE, mat(), NP)
  P.mesh.castShadow = !phone
  scene.add(P.mesh)
  let n = 0
  function human(x, z, yaw, shirt, skin, sc, lie, bob) {
    if (n >= NP) return
    if (lie) e3.set(0, yaw, Math.PI / 2); else e3.set(0, yaw, 0)
    q.setFromEuler(e3)
    m4.compose(v3.set(wx(x), 0.05 + (lie ? 0.17 * sc : bob), wz(z)), q, s3.setScalar(sc))
    P.set(n++, m4, C3(shirt), C3(skin))
  }
  const yawOf = (a) => -a - Math.PI / 2 // угол хода (x, z) -> поворот фигуры (лицом в -z)

  // ---------- машины: тип набора одной склейкой, коробки до загрузки и в стилях без машин ----------
  // Без видеокарты (бот проверки на SwiftShader) машины коробками: модели там дороже всего.
  const useFleet = carsOn(L.look) && T.era !== 'old' && !L.soft
  const fleets = {}, wanted = {}
  // Тип грузится один раз; рисуется только занятая часть (count), пустой тип вне отрисовки.
  function fleet(kind, cap) {
    if (!useFleet) return null
    if (fleets[kind] || wanted[kind]) return fleets[kind] || null
    wanted[kind] = true
    loadCarType(L, kind).then((tpl) => {
      const F = tpl && carMesh(THREE, tpl, cap, { shadows: !phone })
      if (!F) return
      scene.add(F.mesh)
      fleets[kind] = F
    }).catch(() => {})
    return null
  }
  const boxN = 40, boxG = new THREE.BoxGeometry(1.2, 0.36, 0.56).translate(0, 0.3, 0), cabG = new THREE.BoxGeometry(0.62, 0.28, 0.5).translate(-0.05, 0.6, 0)
  const boxes = new THREE.InstancedMesh(boxG, mat(), boxN), cabs = new THREE.InstancedMesh(cabG, mat(), boxN)
  for (const m of [boxes, cabs]) { m.frustumCulled = false; m.castShadow = !phone; m.count = 0; m.visible = false; for (let i = 0; i < boxN; i++) m.setColorAt(i, C3('#ffffff')); scene.add(m) }
  let nb = 0
  const BOX = { police: '#f2f2f2', medic: '#f6f6f2', fire: '#c8161e', army: '#5b6b3c' }
  function vehicle(kind, x, z, a, color, svc, flash) {
    const fk = svc ? SVC_CAR[svc] : kind, F = fleet(fk, svc ? 4 : 32)
    if (F && F.used < F.cap) { F.set(F.used++, wx(x), wz(z), Math.atan2(-Math.cos(a), -Math.sin(a)), svc ? undefined : C3(color), 0.02, SC); return }
    if (nb >= boxN) return
    q.setFromAxisAngle(v3.set(0, 1, 0), -a)
    m4.compose(v3.set(wx(x), 0.02, wz(z)), q, s3.setScalar(svc === 'fire' || svc === 'army' ? 1.15 : 1))
    boxes.setMatrixAt(nb, m4); cabs.setMatrixAt(nb, m4)
    boxes.setColorAt(nb, C3(svc ? BOX[svc] : color)); cabs.setColorAt(nb, C3(svc ? (flash ? '#ff3030' : '#3060ff') : '#9fb8c8'))
    nb++
  }

  // ---------- выстрелы: одна линия на всех ----------
  const NT = 24, tpos = new Float32Array(NT * 6), tg = new THREE.BufferGeometry()
  tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3))
  const lines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0.9, toneMapped: false }))
  lines.frustumCulled = false; lines.visible = false; scene.add(lines)
  let tracers = []
  const BLOOD = real ? '#4e070c' : T.style === 'neon' ? '#ff2a55' : '#a50f26'

  function hideAll() {
    n = nb = 0; P.done(0)
    for (const m of [boxes, cabs]) { m.count = 0; m.visible = false }
    for (const k in fleets) { fleets[k].used = 0; fleets[k].done(0, false) }
    lines.visible = false
  }
  // Улицы считаются и перекладываются 30 раз в секунду (на 60 к/с через кадр), выстрелы гаснут каждый кадр.
  let acc = 1
  function sync(dt, time) {
    if (life.hidden) { hideAll(); return }
    if ((acc += dt) >= 1 / 31) { const h = Math.min(0.25, acc); acc = 0; update(h, time) }
    shots(dt)
  }
  let pre = 0
  function update(dt, time) {
    // Машины служб грузятся, как только есть станция (не в первый выезд: без заминки посреди набега).
    if ((pre -= dt) <= 0) { pre = 2; for (const b of sim.S.b) if (b.def.service && b.prog >= 1 && SVC_CAR[b.def.service]) fleet(SVC_CAR[b.def.service], 4) }
    life.step(dt * Math.max(1, Math.min(4, sim.S.speed || 1)))
    const out = life.drain()
    for (const b of out.blood) { try { J.stain([wx(b.x), 0.02, wz(b.z)], 'paint', { color: b.oil ? '#24201c' : BLOOD, size: b.s * CS * (real ? 0.9 : 1.1), life: 45, alpha: real ? 0.85 : 0.9 }) } catch (_) {} }
    for (const f of out.fx) {
      if (f.type === 'shot') tracers.push({ ...f, t: 0 })
      else if (L.fx && Math.random() < 0.5) L.fx.burst([wx(f.tx), 1.2, wz(f.tz)], { colors: ['#cfe8ff', '#ffffff'], count: 3, speed: 2, up: 2, life: 0.5, gravity: -6, size: 0.25 })
    }
    n = 0; nb = 0
    for (const k in fleets) fleets[k].used = 0
    for (const a of life.people) human(a.x, a.z, yawOf(a.a), SHIRTS[a.look % 8], SKINS[a.look % 4], 1, false, a.v ? Math.abs(Math.sin(a.t * 10)) * 0.05 : 0)
    for (const u of life.units) human(u.x, u.z, yawOf(u.a), UNIT[u.kind] || UNIT.police, SKINS[1], 1.05, false, u.v ? Math.abs(Math.sin(u.t * 10)) * 0.05 : 0)
    for (const c of life.crowd) human(c.x, c.z, yawOf(c.a), CRAZY[c.look % 3], '#cdb8a0', 1.12, false, Math.abs(Math.sin(c.t * 12)) * 0.08)
    for (const b of life.bodies) human(b.x, b.z, b.a, b.kind === 'walk' ? SHIRTS[b.look % 8] : '#5a1a1a', b.kind === 'walk' ? SKINS[b.look % 4] : '#cdb8a0', 1, true, 0)
    P.done(n)
    const flash = Math.floor(time * 6) % 2 === 0
    for (const c of life.parked) vehicle(traffic[c.look % traffic.length], c.x, c.z, c.a, CARS[c.look % 7])
    for (const c of life.cars) vehicle(traffic[c.look % traffic.length], c.x, c.z, c.a, CARS[c.look % 7])
    for (const v of life.vehicles) if (!v.foot) vehicle('', v.x, v.z, v.a, '', v.kind, flash)
    for (const m of [boxes, cabs]) { if (!nb && !m.count) continue; m.count = nb; m.visible = nb > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
    for (const k in fleets) fleets[k].done(fleets[k].used, flash)
  }
  function shots(dt) {
    if (!tracers.length && !tg.drawRange.count) return
    let k = 0
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i]
      t.t += dt
      if (t.t > 0.12 || k >= NT) { tracers.splice(i, 1); continue }
      tpos.set([wx(t.x), 0.75, wz(t.z), wx(t.tx), 0.8, wz(t.tz)], k * 6); k++
    }
    tg.setDrawRange(0, k * 2); tg.attributes.position.needsUpdate = true; lines.visible = k > 0
  }
  return { sync, reset() { life.reset(); tracers = []; hideAll() } }
}
