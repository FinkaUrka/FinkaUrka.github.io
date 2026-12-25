/*
 * genre-topdown-city-fx.js: машины города в кадре (genre-topdown-city-view.js): мягкий дым (look3d-smoke.js), следы
 * шин, искры и осколки удара, сбитый прохожий отлетает. Дима 01.12: «дым очень странный», «у машин нет физики».
 *
 *   const cf = makeCityFx(L, { touch })
 *   cf.car(car, dt, near)    // каждый кадр на машину в кадре: дым горящей и побитой, шины в заносе (near: рядом с камерой)
 *   cf.crash(e, mine)        // событие crash (x, z, k, prop): искры по удару, осколки и пыль на сильном
 *   cf.fling(m, e, dt)       // тело сбитого прохожего без рэгдолла: дуга по скорости машины, кувырок; true пока летит
 *   cf.update(dt)            // дым и следы
 * L.fx.smoke у этой сцены тоже мягкий (взрывы и выстрелы look3d-boom.js зовут его): гранёных клубов в городе нет.
 */
import * as THREE from 'three'
import { makeSmoke } from './look3d-smoke.js'

// Сколько клубов в секунду: горит (дым и огонь), мотор побит, мотор совсем плох, шины на снос (на 1 м/с сноса).
const RATE = { burn: 7, fire: 12, engine: 4, bad: 6, tire: 2.2, smolder: 3, spray: 14 }
const SKID = 3.2

export function makeCityFx(L, o = {}) {
  const sm = makeSmoke(L)
  // Взрывы, выстрелы и пыль набора (L.fx.smoke) в городе мягким дымом.
  if (L.fx) L.fx.smoke = sm.smoke
  const J = L.juice
  // Следы шин: тёмные полосы на асфальте одной пачкой, старые уступают место новым.
  const NS = o.touch ? 120 : 260
  const sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const smat = new THREE.MeshBasicMaterial({ color: '#0c0c0e', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const skids = new THREE.InstancedMesh(sg, smat, NS)
  skids.frustumCulled = false; skids.count = 0; skids.renderOrder = 1; skids.name = 'golem-skids'; skids.visible = false
  L.scene.add(skids)
  let sn = 0
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  function mark(x0, z0, x1, z1) {
    const l = Math.hypot(x1 - x0, z1 - z0)
    if (l < 0.05 || l > 3) return
    q.setFromAxisAngle(up, -Math.atan2(z1 - z0, x1 - x0))
    skids.setMatrixAt(sn % NS, m4.compose(ps.set((x0 + x1) / 2, 0.025, (z0 + z1) / 2), q, sc.set(l + 0.05, 1, 0.24)))
    sn++
    skids.count = Math.min(NS, sn); skids.visible = true
    skids.instanceMatrix.needsUpdate = true
  }
  const st = new WeakMap()
  const stOf = (car) => { let s = st.get(car); if (!s) st.set(car, (s = { burn: 0, fire: 0, eng: 0, tire: 0, w: null })); return s }
  function car(c, dt, near) {
    const s = stOf(c), fx = Math.cos(c.a), fz = Math.sin(c.a), hood = c.hl * 0.7
    // Остов тлеет, пока пожар не потушен (genre-topdown-city-fire.js).
    if (c.dead) { if (c.smolder) for (s.burn += dt * RATE.smolder; s.burn >= 1; s.burn--) sm.puff([c.x + (Math.random() - 0.5) * 1.5, 0.9, c.z + (Math.random() - 0.5) * 1.5], 'burn', { k: 0.85 }); return }
    // Пожарная у огня: струя воды водяной пылью.
    const g = c.ctl === 'fire' && c.goal
    if (g && c.spray > 0) for (s.eng += dt * RATE.spray; s.eng >= 1; s.eng--) { const dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz) || 1; sm.puff([c.x + fx * c.hl * 0.6, 2.6, c.z + fz * c.hl * 0.6], 'spray', { vx: dx / d * 7, vz: dz / d * 7 }) }
    if (c.burn > 0) {
      for (s.burn += dt * RATE.burn; s.burn >= 1; s.burn--) sm.puff([c.x + fx * hood * 0.5 + (Math.random() - 0.5), 1.3, c.z + fz * hood * 0.5 + (Math.random() - 0.5)], 'burn', { k: 1 })
      for (s.fire += dt * RATE.fire; s.fire >= 1; s.fire--) sm.puff([c.x + fx * hood + (Math.random() - 0.5) * 1.2, 0.8, c.z + fz * hood + (Math.random() - 0.5) * 1.2], 'fire')
      // Реализм: огонь светит на машины и асфальт (вспышка пула ламп, мерцает).
      if (L.real && L.real.flash && Math.random() < dt * 8) L.real.flash([c.x + fx * hood, 1.3, c.z + fz * hood], '#ff8a3a', 9 + Math.random() * 6, 0.2, 11)
      if (Math.random() < dt * 4) L.fx.burst([c.x + fx * hood, 1, c.z + fz * hood], { colors: ['#ffd23a', '#ff8a2a'], count: 2, speed: 1.5, up: 3, life: 0.6, size: 0.12, gravity: -2, shape: 'spark' })
    } else if (c.hp < c.max * 0.35) {
      const bad = c.hp < c.max * 0.18
      for (s.eng += dt * (bad ? RATE.bad : RATE.engine); s.eng >= 1; s.eng--) sm.puff([c.x + fx * hood, 1.05, c.z + fz * hood], bad ? 'burn' : 'engine', { k: bad ? 0.6 : 1, vx: fx * c.v * 0.3, vz: fz * c.v * 0.3 })
    }
    // Занос: дым из-под задних колёс и следы на асфальте (у ближних к камере). У машины героя ещё юз и пробуксовка
    // без сноса (c.skid, genre-topdown-city-drive.js): ручник, тормоз в пол на скорости, газ в пол с места.
    const slip = Math.max(Math.abs(c.s || 0), c.ctl === 'hero' ? (c.skid || 0) * 5.5 : 0), sp = Math.hypot(c.v, c.s || 0)
    const rx = c.x - fx * c.hl * 0.62, rz = c.z - fz * c.hl * 0.62, wx = -fz * c.hw * 0.78, wz = fx * c.hw * 0.78
    if (near && slip > SKID && sp > (c.skid > 0.3 ? 1.5 : 4)) {
      for (s.tire += dt * RATE.tire * slip; s.tire >= 1; s.tire--) { const k = Math.random() < 0.5 ? 1 : -1; sm.puff([rx + wx * k, 0.25, rz + wz * k], 'tire', { vx: fx * c.v * 0.2, vz: fz * c.v * 0.2 }) }
      if (s.w) { mark(s.w[0], s.w[1], rx + wx, rz + wz); mark(s.w[2], s.w[3], rx - wx, rz - wz) }
      s.w = [rx + wx, rz + wz, rx - wx, rz - wz]
    } else s.w = null
  }
  function crash(e, mine) {
    const k = e.k || 0, at = [e.x, 0.7, e.z]
    if (J && J.sparks) J.sparks(at, null, { count: Math.min(16, 4 + k), colors: ['#fff3c0', '#ffc84a', '#ffffff'], life: 0.35 })
    if (k > 7 && J && J.debris) J.debris(at, { count: mine ? 6 : 3, colors: ['#1c1d22', '#3a3d44', '#bfd6e6'], speed: 3 + k * 0.25, size: 0.09, up: 2.5 })
    if (k > 5) sm.puff([e.x, 0.5, e.z], 'dust', { k: Math.min(1.6, k / 8) })
  }
  // Тело без рэгдолла: летит по скорости удара, кувыркается, ложится.
  function fling(m, e, dt) {
    const f = m.userData.fling || (m.userData.fling = { vx: e.vx * 0.75, vz: e.vz * 0.75, vy: 2 + Math.hypot(e.vx, e.vz) * 0.22, t: 0, spin: 6 + Math.random() * 4 })
    f.t += dt
    if (m.position.y <= 0.16 && f.t > 0.1) { f.vx *= Math.exp(-6 * dt); f.vz *= Math.exp(-6 * dt); m.rotation.x += (-Math.PI / 2 - m.rotation.x) * Math.min(1, dt * 10) }
    else { f.vy -= 14 * dt; m.rotation.x -= f.spin * dt }
    m.position.x += f.vx * dt; m.position.z += f.vz * dt; m.position.y = Math.max(0.16, m.position.y + f.vy * dt)
    return f.t < 1.2
  }
  return { car, crash, fling, update: (dt) => sm.update(dt), smoke: sm }
}
