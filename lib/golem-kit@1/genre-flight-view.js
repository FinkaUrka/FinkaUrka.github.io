/*
 * genre-flight-view.js: вид движка полётов genre-flight.js: мир (genre-flight-world.js), машины F.plane
 * (look3d-plane.js) с рулями, винтами, форсажем и дымом повреждений, ракеты со следом, бомбы, ловушки, трассеры,
 * зенитки и цели на земле, кольца гонки, взрывы и брызги (genre-flight-fx.js), камера.
 *
 * Камера: за машиной с мягкой задержкой и смотрит туда, куда ведёт мышь (машина доворачивает сама, как в
 * авиасимуляторах с «инструктором»); обзор (V или средняя кнопка) крутит только камеру; кабина (C); колесо
 * отводит камеру от 1 до 2,5 обычного расстояния. Чувство скорости: линии ветра, лёгкая дрожь, на форсаже
 * шире угол обзора.
 *
 *   const view = makeFlightView(L, T, sim, W)
 *   view.sync(dt); view.camera(dt, rig); view.screen([x, y, z]) -> { x, y, on }; view.reset()
 *   view.kill(e) view.impact(e) view.hit(e) view.shake(k) view.cloud -> 0..1
 */
import * as THREE from 'three'
import { makePlane } from './look3d-plane.js'
import { makeFlightWorld, groundModel, ringMesh } from './genre-flight-world.js'
import { makeFlightFx } from './genre-flight-fx.js'
import { SPEC, clamp, fwdOf, upOf, dirOf, len, qRot } from './genre-flight-math.js'

// Камера за машиной: расстояние и высота по виду.
const CAM = { jet: [24, 5.2], prop: [17, 4], heli: [24, 7], ship: [24, 5], creature: [22, 5.5] }
const BIG = { escort: 1.9 }

export function makeFlightView(L, T, sim, W) {
  const scene = L.scene, cam = L.camera
  if (L.sun) L.sun.castShadow = false
  const world = makeFlightWorld(L, T, W)
  const gq = globalThis.Golem && globalThis.Golem.quality
  const tier = () => (gq && gq.tier) || L.quality || 'high'
  const fx = makeFlightFx(L, { fogFar: world.fogFar, tier: tier() })
  if (gq && gq.onChange) gq.onChange(() => fx.setTier(tier()))
  const TEAM = [T.teams.us.color, T.teams.them.color]
  const laserCol = [new THREE.Color(TEAM[0]).multiplyScalar(2.2).toArray(), new THREE.Color(TEAM[1]).multiplyScalar(2.2).toArray()]

  // ---------- машины ----------
  const planes = new Map()
  function planeOf(a) {
    let v = planes.get(a.id)
    if (v && v.kind === a.kind && v.seed === a.seed) return v
    if (v) drop(v)
    const m = makePlane({ kind: a.kind, seed: a.seed, camo: a.camo, color: a.color, accent: a.role === 'escort' ? '#f2f2f2' : TEAM[a.team], style: T.style, quality: tier() }, THREE)
    const s = BIG[a.role] || 1
    m.root.scale.setScalar(s)
    scene.add(m.root)
    v = { m, kind: a.kind, seed: a.seed, smokeT: 0, trailT: 0, s, gone: false }
    planes.set(a.id, v)
    return v
  }
  function drop(v) { try { v.m.dispose() } catch (_) {} if (v.m.root.parent) v.m.root.parent.remove(v.m.root) }
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion()
  // Точка машины в мире (pt: точка в осях машины три.js).
  function worldPt(a, pt, s = 1) { const r = qRot(a.q, [pt.x * s, pt.y * s, pt.z * s]); return [a.pos[0] + r[0], a.pos[1] + r[1], a.pos[2] + r[2]] }

  let clock = 0
  function syncPlane(a, dt, camPos) {
    const v = planeOf(a)
    const root = v.m.root
    if (a.gone && !a.alive) { root.visible = false; return }
    root.visible = true
    root.position.set(a.pos[0], a.pos[1], a.pos[2])
    root.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3])
    const speed = len(a.vel)
    v.m.set({ pitch: a.ctl.pitch, roll: a.ctl.roll, yaw: a.ctl.yaw, throttle: a.alive ? a.thr : 0, boost: a.boosting && a.alive, gear: a.gear, t: clock, dt, speed, dead: !a.alive, fire: a.firing && a.alive })
    v.m.stores(a.missiles + (SPEC[a.kind].bombR >= 40 ? 0 : 0))
    const d = Math.hypot(a.pos[0] - camPos.x, a.pos[1] - camPos.y, a.pos[2] - camPos.z)
    if (d > 6000) return
    // Дым повреждений: серый ниже 60 %, чёрный с огнём ниже 30 %, горящие обломки.
    const hp = a.hp / a.maxHp
    v.smokeT -= dt
    if ((!a.alive || hp < 0.6) && v.smokeT <= 0) {
      const ex = v.m.exhaust[0] || new THREE.Vector3(0, 0, 4)
      const at = worldPt(a, ex, v.s)
      const back = a.vel.map((x) => x * 0.1)
      if (!a.alive) { fx.emit('fire', at, { vel: back, size: 1.8, spread: 6 }); fx.emit('black', at, { vel: back, size: 0.7 }); v.smokeT = 0.03 }
      else if (hp < 0.3) { fx.emit('black', at, { vel: back, size: 0.5 }); if (Math.random() < 0.6) fx.emit('fire', at, { vel: back, size: 0.8 }); v.smokeT = 0.05 }
      else { fx.emit('smoke', at, { vel: back, size: 0.35 }); v.smokeT = 0.08 }
    }
    if (!a.alive) return
    // Белые следы с законцовок на рывке ручки и инверсионный след на высоте.
    v.trailT -= dt
    if (v.trailT <= 0 && speed > 90 && a.kind !== 'heli' && a.kind !== 'creature') {
      v.trailT = 0.035
      const pull = Math.abs(a.ctl.pitch)
      if (pull > 0.55 && d < 1500) for (const tip of v.m.tips) fx.emit('vapor', worldPt(a, tip, v.s), { size: 0.6 + pull * 0.4 })
      if (!W.space && a.pos[1] > 2600) for (const ex of v.m.exhaust) fx.emit('trail', worldPt(a, ex, v.s), { size: 0.5, life: 1.6 })
    }
    // Брызги над водой и пыль под вертолётом.
    if (!W.space) {
      const fl = W.floor(a.pos[0], a.pos[2]), h = a.pos[1] - fl
      if (h < 40 && Math.random() < dt * (a.kind === 'heli' ? 30 : speed > 60 ? 40 : 0)) {
        const water = W.isWater(a.pos[0], a.pos[2])
        fx.emit(water ? 'spray' : 'dust', [a.pos[0] + (Math.random() - 0.5) * 16, fl + 1, a.pos[2] + (Math.random() - 0.5) * 16], { vel: [a.vel[0] * 0.3, 8 + Math.random() * 10, a.vel[2] * 0.3], size: 0.8 + (40 - h) / 30 })
      }
    }
  }

  // ---------- ракеты, бомбы, ловушки ----------
  const mslGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8).rotateX(Math.PI / 2)
  const mslMat = new THREE.MeshStandardMaterial({ color: '#d9dde0', roughness: 0.5, metalness: 0.3 })
  const bombGeo = new THREE.CapsuleGeometry(0.28, 1.6, 4, 8).rotateX(Math.PI / 2)
  const bombMat = new THREE.MeshStandardMaterial({ color: '#3f4636', roughness: 0.7 })
  const shells = new Map()
  function shellOf(key, geo, mat) {
    let m = shells.get(key)
    if (!m) { m = new THREE.Mesh(geo, mat); scene.add(m); shells.set(key, m) }
    m.userData.seen = true
    return m
  }
  const vz = new THREE.Vector3(0, 0, -1)
  function syncShells(dt) {
    const S = sim.S
    for (const m of shells.values()) m.userData.seen = false
    for (const m of S.missiles) {
      const o = shellOf('m' + m.id, mslGeo, mslMat)
      o.position.set(m.pos[0], m.pos[1], m.pos[2])
      tmpV.set(m.dir[0], m.dir[1], m.dir[2])
      o.quaternion.setFromUnitVectors(vz, tmpV)
      fx.emit('glow', [m.pos[0] - m.dir[0] * 2, m.pos[1] - m.dir[1] * 2, m.pos[2] - m.dir[2] * 2], { size: 1 })
      m.tT = (m.tT || 0) - dt
      if (m.tT <= 0) { m.tT = 0.025; fx.emit('trail', [m.pos[0] - m.dir[0] * 3, m.pos[1] - m.dir[1] * 3, m.pos[2] - m.dir[2] * 3], { size: 0.8 }) }
    }
    let i = 0
    for (const b of S.bombs) {
      const o = shellOf('b' + (b.n || (b.n = ++bombN)), bombGeo, bombMat)
      o.position.set(b.pos[0], b.pos[1], b.pos[2])
      tmpV.set(b.vel[0], b.vel[1], b.vel[2]).normalize()
      o.quaternion.setFromUnitVectors(vz, tmpV)
      if (b.kind === 'rocket') { fx.emit('glow', b.pos, { size: 0.8 }); if ((i++ & 1) === 0) fx.emit('trail', b.pos, { size: 0.5, life: 0.6 }) }
    }
    for (const f of S.flares) {
      fx.emit('flare', f.pos, { size: 1 + Math.random() * 0.5 })
      if (Math.random() < 0.5) fx.emit('trail', f.pos, { size: 0.6, life: 0.8 })
    }
    for (const [k, m] of shells) if (!m.userData.seen) { scene.remove(m); shells.delete(k) }
  }
  let bombN = 0

  // ---------- земля ----------
  const grounds = new Map()
  function syncGround(dt) {
    for (const g of sim.S.ground) {
      let v = grounds.get(g.id)
      if (!v) {
        const m = groundModel(L, g.sub, { team: g.team, seed: g.id * 13, color: g.role === 'escort' ? TEAM[0] : null })
        scene.add(m)
        v = { m, gun: m.getObjectByName('gun') || m.getObjectByName('turret'), rack: m.getObjectByName('rack'), dish: m.getObjectByName('dish'), yaw: (g.id * 2.39) % 6.28, dead: false, smokeT: 0 }
        m.rotation.y = v.yaw
        grounds.set(g.id, v)
      }
      const y0 = g.pos[1] - (g.sub === 'ship' || g.sub === 'boat' ? 4 : 2)
      v.m.position.set(g.pos[0], y0, g.pos[2])
      if (g.yaw !== undefined) { v.yaw = g.yaw; v.m.rotation.y = g.yaw }
      if (g.alive) {
        const aim = v.gun || v.rack
        if (aim && g.aimT) { aim.rotation.y = g.aimYaw - v.yaw; if (aim.rotation.order !== 'YXZ') aim.rotation.order = 'YXZ'; aim.rotation.x = clamp(g.aimPitch, 0, 1.3) }
        if (v.dish) v.dish.rotation.y += dt * 1.4
      } else if (!v.dead) {
        v.dead = true
        v.m.rotation.z = 0.25; v.m.position.y -= 0.6
        v.m.traverse((o) => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25) } })
      }
      if (v.dead && (v.smokeT -= dt) <= 0) { v.smokeT = 0.18; fx.emit('black', [g.pos[0], y0 + 3, g.pos[2]], { vel: [3, 6, 0], size: 0.7 }) }
    }
  }

  // ---------- кольца ----------
  let ringMeshes = []
  function syncRings() {
    const S = sim.S
    if (ringMeshes.length !== S.rings.length) {
      for (const m of ringMeshes) scene.remove(m)
      ringMeshes = S.rings.map((r) => {
        const m = ringMesh(L, r.r)
        m.position.set(r.x, r.y, r.z)
        m.lookAt(r.x + r.n[0], r.y + r.n[1], r.z + r.n[2])
        scene.add(m)
        return m
      })
    }
    ringMeshes.forEach((m, i) => m.userData.setState(i < S.ringI ? 'done' : i === S.ringI ? 'next' : i === S.ringI + 1 ? 'later' : 'later'))
  }

  // ---------- кадр ----------
  function sync(dt) {
    clock += dt
    const S = sim.S
    const seen = new Set()
    const cp = cam.position
    for (const a of S.air) { seen.add(a.id); syncPlane(a, dt, cp) }
    for (const [id, v] of planes) if (!seen.has(id)) { drop(v); planes.delete(id) }
    syncShells(dt)
    syncGround(dt)
    syncRings()
    fx.tracers(S.shots, cp, laserCol)
    fx.update(dt, cp)
  }

  // ---------- камера ----------
  const off = new THREE.Vector3(), offWant = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  let fov = 62, shakeK = 0, first = true, deadT = 0
  const shakeV = new THREE.Vector3()
  let cloud = 0
  function camera(dt, rig) {
    const p = sim.player
    const [D0, H0] = CAM[p.kind] || CAM.jet
    const aimDir = dirOf(rig.yaw, rig.pitch)
    const viewDir = rig.free ? dirOf(rig.yaw + rig.fyaw, clamp(rig.pitch + rig.fpitch, -1.45, 1.45)) : aimDir
    const speed = len(p.vel), sp = SPEC[p.kind]
    const spK = clamp(speed / Math.max(60, sp.max), 0, 1.4)
    if (!p.alive && p.gone) deadT += dt; else deadT = 0
    if (rig.cockpit && p.alive) {
      // Кабина: глаз пилота, взгляд по носу (обзор поворачивает голову).
      const v = planes.get(p.id)
      const eye = v ? v.m.eye : new THREE.Vector3(0, 1, -3)
      const e = worldPt(p, eye, v ? v.s : 1)
      cam.position.set(e[0], e[1], e[2])
      tmpQ.set(p.q[0], p.q[1], p.q[2], p.q[3])
      cam.quaternion.copy(tmpQ)
      if (rig.free) { cam.rotateY(rig.fyaw); cam.rotateX(rig.fpitch) }
      if (v) v.m.root.visible = true
      first = true
    } else {
      const far = rig.far * (p.alive ? 1 : 2.2)
      offWant.set(-viewDir[0] * D0 * far, -viewDir[1] * D0 * far + H0 * far, -viewDir[2] * D0 * far)
      const k = first ? 1 : 1 - Math.exp(-(rig.free ? 10 : 6) * dt)
      off.lerp(offWant, k)
      first = false
      // Камера на месте машины + отставание (машина чуть уходит вперёд на разгоне).
      cam.position.set(p.pos[0] + off.x, p.pos[1] + off.y, p.pos[2] + off.z)
      if (!p.alive) { const a = deadT * 0.4; cam.position.x += Math.cos(a) * 30; cam.position.z += Math.sin(a) * 30 }
      if (!W.space) { const fl = W.floor(cam.position.x, cam.position.z) + 2; if (cam.position.y < fl) cam.position.y = fl }
      // Верх камеры чуть заваливается с креном машины.
      const u = upOf(p.q)
      up.set(u[0] * 0.14, 1, u[2] * 0.14).normalize()
      cam.up.copy(up)
      look.set(cam.position.x + viewDir[0] * 100, cam.position.y + viewDir[1] * 100 + H0 * 0.4, cam.position.z + viewDir[2] * 100)
      if (!p.alive) look.set(p.pos[0], p.pos[1], p.pos[2])
      cam.lookAt(look)
    }
    // Тряска: удары, форсаж, большая скорость, облако.
    cloud = W.space ? 0 : world.inCloud(cam.position.x, cam.position.y, cam.position.z)
    const base = (p.boosting ? 0.25 : 0) + Math.max(0, spK - 0.75) * 0.3 + cloud * 0.25
    const amp = shakeK + base * 0.25
    shakeK = Math.max(0, shakeK - dt * 2.2)
    shakeV.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp)
    cam.position.add(shakeV)
    // Угол обзора: шире на скорости и на форсаже.
    const want = (rig.cockpit ? 72 : 60) + spK * 6 + (p.boosting ? 7 : 0)
    fov += (want - fov) * Math.min(1, dt * 3)
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix() }
    const pv = planes.get(p.id)
    if (pv && rig.cockpit && p.alive) pv.m.root.visible = false
    // Полосы ветра только быстрее крейсерской: на форсаже и в пике.
    fx.wind(cam.position, p.vel, clamp((speed - sp.cruise * 0.95) / Math.max(30, sp.max - sp.cruise * 0.95), 0, 1) * (rig.cockpit ? 0.5 : 1))
    world.update(dt, clock, cam.position, p.alive ? { pos: p.pos, speed } : null)
  }
  function shake(k) { shakeK = Math.min(3, Math.max(shakeK, k)) }
  const ndc = new THREE.Vector3()
  function screen(p) {
    ndc.set(p[0], p[1], p[2]).project(cam)
    const on = ndc.z < 1 && ndc.z > -1 && Math.abs(ndc.x) <= 1.05 && Math.abs(ndc.y) <= 1.05
    // За спиной: точка зеркалится, для стрелок у края берём её с обратным знаком.
    const behind = ndc.z >= 1
    return { x: (ndc.x * (behind ? -1 : 1) + 1) / 2, y: (1 - ndc.y * (behind ? -1 : 1)) / 2, on: on && !behind, behind }
  }

  // ---------- отклик ----------
  function kill(e) {
    const a = e.a
    if (a.type === 'ground') { fx.boom(e.at, a.sub === 'hangar' || a.sub === 'ship' || a.sub === 'fuel' ? 3.4 : 2.2, { ground: true, debris: true }); return }
    fx.boom(e.at, a.role === 'escort' ? 3 : 1.8, { debris: true })
  }
  function impact(e) {
    const s = { missile: 1.2, bomb: 3.2, rocket: 1.4, wreck: 2.6, splash: 2.4, fire: 0.8, pop: 0.5 }[e.kind] || 1
    const water = e.water || e.kind === 'splash'
    fx.boom(e.at, s, { water, ground: !W.space && e.at[1] < W.floor(e.at[0], e.at[2]) + 8, debris: e.kind === 'wreck' })
  }
  function hit(e) {
    const at = e.at || e.a.pos
    for (let i = 0; i < 4; i++) fx.emit('spark', at, { vel: [(Math.random() - 0.5) * 50, Math.random() * 30, (Math.random() - 0.5) * 50], size: 1 })
    if (e.how === 'missile') fx.boom(at, 1)
  }
  function flak(at) { fx.emit('flak', at, { size: 1, spread: 4 }); fx.emit('flash', at, { size: 0.35 }) }
  function puff(e) { fx.emit(e.water ? 'spray' : 'dust', e.at, { vel: [0, e.water ? 14 : 6, 0], size: e.water ? 0.6 : 0.4, life: 0.6 }) }
  function reset() {
    for (const v of planes.values()) drop(v)
    planes.clear()
    for (const v of grounds.values()) scene.remove(v.m)
    grounds.clear()
    for (const m of shells.values()) scene.remove(m)
    shells.clear()
    for (const m of ringMeshes) scene.remove(m)
    ringMeshes = []
    fx.clear()
    first = true
    sync(0)
  }
  // Где на экране нос (куда уйдут пули): точка сведения по носу или по турели вертолёта.
  function noseAt() {
    const p = sim.player, sp = SPEC[p.kind]
    const f = sp.hover && p.gunDir ? p.gunDir : fwdOf(p.q)
    return [p.pos[0] + f[0] * sp.conv * 2, p.pos[1] + f[1] * sp.conv * 2, p.pos[2] + f[2] * sp.conv * 2]
  }
  return { sync, camera, screen, shake, kill, impact, hit, flak, puff, reset, noseAt, world, fx, get cloud() { return cloud }, get fov() { return fov }, planes }
}
