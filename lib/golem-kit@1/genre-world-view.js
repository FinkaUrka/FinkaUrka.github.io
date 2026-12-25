/*
 * genre-world-view.js: вид движка «3D-мир из-за спины» на look3d: неподвижный мир (genre-world-scene.js), герой
 * и жители моделями бестиария (Human, Woman, монстры; перекраска, разброс роста), предметы мира, конусы обзора
 * стражи, зона и маяк цели, камера: behind — за плечом (genre-topdown-city-eye.js: пружина у стен, управление от
 * камеры), three4 / top / iso — сверху за героем.
 *
 *   const V = makeWorldView(L, T, sim, lib, { touch })
 *   V.sync(dt, t)          // каждый кадр
 *   V.yaw()                // угол камеры для стика (stickToWorld)
 *   V.rig                  // камера behind: look(dx, dy), turn(dir, dt), base()
 *   V.feel(e)              // отклик на события боя (вспышки, тряска)
 *   V.screenOf(x, y, z)    // точка мира -> пиксели окна (подписи, полосы тревоги) или null за камерой
 */
import * as THREE from 'three'
import { makeWorldScene } from './genre-world-scene.js'
import { makeEyeRig } from './genre-topdown-city-eye.js'
import { shadeFrame, shadeAt } from './look3d-camera.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { styleMaterial } from './look3d-parts.js'
import { PEOPLE } from './genre-world-data.js'

// Поворот модели к курсу a (ход по cos a, sin a): модели набора смотрят в −Z.
export const faceY = (a) => -Math.PI / 2 - a
const CAMS = { three4: { off: [0, 13, 10.5], fov: 44 }, top: { off: [0, 22, 5], fov: 44 }, iso: { off: [12, 14, 12], fov: 36 } }
const CLOTHES = [['#e8e4da', '#3a4a6a'], ['#2a2d33', '#4a4f58'], ['#b0473a', '#2f3340'], ['#6b7b4a', '#c9b8a3'], ['#3f5f8f', '#2a2a33'], ['#d8c3a5', '#5a4a3a'], ['#8a3a5a', '#30343c'], ['#7fa8c8', '#e8e4da']]

export function makeWorldView(L, T, sim, lib, o = {}) {
  const scene = L.scene, cam = L.camera, W = sim.W, touch = !!o.touch, mode = T.camera
  const sc = makeWorldScene(L, T, W, lib, { touch })
  const BEAST = bestiaryOf(L)
  const night = T.world.time === 'night'
  // ---------- камера ----------
  const tall = W.solids.filter((s) => s.h > 2.2 && !s.edge && s.r == null), poles = W.solids.filter((s) => s.h > 2.2 && s.r != null)
  const H = W.half
  const solid = (x, z) => { if (Math.abs(x) > H + 6 || Math.abs(z) > H + 6) return true; for (const s of tall) if (Math.abs(x - s.x) < s.hw + 0.25 && Math.abs(z - s.z) < s.hd + 0.25) return true; for (const s of poles) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 0.35) ** 2) return true; return false }
  const rig = mode === 'behind' ? makeEyeRig({ solid, touch }) : null
  const fog = scene.fog, wx = T.world.weather
  const fogK = wx === 'fog' ? 0.45 : wx === 'rain' || wx === 'snow' ? 0.7 : wx === 'cloudy' ? 0.9 : 1
  if (fog && fog.isFog) {
    if (mode === 'behind') { fog.near = (touch ? 18 : 28) * fogK; fog.far = (touch ? 70 : 105) * fogK }
    else { fog.near = 30 * fogK; fog.far = 110 * fogK }
  }
  cam.fov = mode === 'behind' ? (touch ? 66 : 60) : CAMS[mode].fov; cam.near = 0.15; cam.far = (fog && fog.isFog ? fog.far : 120) + 20; cam.updateProjectionMatrix()
  const SH = mode === 'behind' ? (touch ? 20 : 26) : 30
  shadeFrame(L, SH)
  const tmp = new THREE.Vector3()
  // ---------- люди ----------
  const fig = (look) => () => L.character({ color: look.color, pants: look.color2, skin: look.skin, hairStyle: 'short' })
  function person(model, look, size) {
    const a = BEAST.actor(model, { color: look.color, color2: look.color2, own: look.skin ? { skin: look.skin } : undefined, size: size || 1, fallback: fig(look) })
    scene.add(a)
    return a
  }
  const Hd = T.hero
  const hero = person(Hd.model, Hd, Hd.size)
  const actors = new Map()
  const R0 = (k) => { const x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x) }
  for (const p of sim.S.people) {
    const d = p.def, k = p.uid, cl = CLOTHES[k % CLOTHES.length], many = d.count > 1 && (p.role === 'walk' || p.role === 'group' || p.role === 'stand')
    const look = { color: many && R0(k) < 0.5 ? cl[0] : d.color, color2: many && R0(k) < 0.5 ? cl[1] : d.color2, skin: p.beast ? null : d.skin }
    const model = many && (d.model === 'Human' || d.model === 'Woman') && R0(k + 7) < 0.4 ? (d.model === 'Human' ? 'Woman' : 'Human') : d.model
    const a = person(model, look, d.size * (p.beast ? 1 : 0.94 + R0(k + 3) * 0.12))
    actors.set(p.uid, { a, cone: null, died: false })
  }
  // Конусы обзора стражи: веер на земле, жёлтый, к тревоге красный.
  const coneGeo = (r) => { const g = new THREE.CircleGeometry(r, 18, -PEOPLE.cone, PEOPLE.cone * 2); g.rotateX(-Math.PI / 2); return g }
  for (const p of sim.S.people) {
    if (p.role !== 'patrol' && p.role !== 'chase') continue
    const m = new THREE.Mesh(coneGeo(1), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }))
    m.renderOrder = 2
    scene.add(m); actors.get(p.uid).cone = m
  }
  // ---------- предметы ----------
  const imat = styleMaterial(L.look)
  const items = new Map()
  const ensureItem = (it) => {
    if (items.has(it.uid)) return items.get(it.uid)
    let obj
    if (it.def.model === 'body') {
      const cl = CLOTHES[it.uid % CLOTHES.length]
      obj = person(it.uid % 2 ? 'Human' : 'Woman', { color: it.def.color || cl[0], color2: cl[1], skin: '#e8b890' }, 0.95)
      obj.play('die')
      obj.userData.body = true
    } else {
      const g = sc.geoOf(it.def.model === 'key' ? 'p:key' : it.def.model) || sc.procGeometry('p:key')
      const mesh = new THREE.Mesh(it.def.model === 'key' ? sc.procGeometry('key') : g, imat)
      mesh.castShadow = !touch
      obj = new THREE.Group(); obj.add(mesh)
      if (it.def.kind === 'collect' || it.def.kind === 'key' || it.def.kind === 'find') {
        const gl = sparkle(); gl.position.y = 0.9; obj.add(gl)
        const sz = mesh.geometry.boundingSphere ? mesh.geometry.boundingSphere.radius : 0.3
        mesh.scale.setScalar(Math.min(2.2, Math.max(1, 0.32 / Math.max(0.05, sz))))
      }
      scene.add(obj)
    }
    items.set(it.uid, obj)
    return obj
  }
  let sparkTex = null
  function sparkle() {
    if (!sparkTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,230,140,.6)'); g.addColorStop(1, 'rgba(255,220,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); sparkTex = new THREE.CanvasTexture(cv) }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: '#ffe9a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    s.scale.setScalar(0.9)
    return s
  }
  // ---------- зона и маяк цели ----------
  const ringM = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }))
  ringM.renderOrder = 3; scene.add(ringM)
  const beamG = new THREE.CylinderGeometry(0.35, 0.6, 9, 16, 1, true); beamG.translate(0, 4.5, 0)
  { const n = beamG.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = beamG.attributes.position.getY(i) / 9; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 1 - y } beamG.setAttribute('color', new THREE.BufferAttribute(c, 3)) }
  const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: '#ffe27a', vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }))
  scene.add(beam)
  // Свет у героя ночью: видно дорогу перед собой.
  let heroLight = null
  if (night) { heroLight = new THREE.PointLight('#cfd8ff', 10, 11, 1.4); scene.add(heroLight) }
  // ---------- кадр ----------
  const REACH = touch ? 30 : 44
  let crouchK = 0
  function sync(dt, t) {
    const S = sim.S, Hs = S.hero
    // Герой.
    crouchK += ((Hs.crouch ? 1 : 0) - crouchK) * Math.min(1, dt * 10)
    hero.position.set(Hs.x, Hs.y - crouchK * 0.22, Hs.z)
    // курс a: ход по (cos a, sin a); модели и фигуры набора смотрят в −Z (look3d-gltf.js, L.character), поэтому −π/2 − a
    // (Дима 04.12: было π/2 − a — по «вперёд» бежал задом, по «назад» передом)
    hero.rotation.y = faceY(Hs.a)
    hero.scale.y = Hd.size * (1 - crouchK * 0.2)
    if (!Hs.respawnT) hero.move(Hs.moving ? Hs.speed : 0)
    hero.visible = !(Hs.respawnT > 0 && Math.floor(t * 10) % 2)
    if (heroLight) heroLight.position.set(Hs.x, 2.6, Hs.z)
    // Жители.
    for (const p of S.people) {
      const A = actors.get(p.uid), a = A.a
      const d2 = (p.x - Hs.x) ** 2 + (p.z - Hs.z) ** 2, far = d2 > REACH * REACH
      if (p.state === 'dead' && p.deadT > 3) { if (a.parent) scene.remove(a); if (A.cone) A.cone.visible = false; continue }
      // Дальние жители вне дерева сцены: three не обходит их каждый кадр.
      if (far) { if (a.parent) scene.remove(a); if (A.cone) A.cone.visible = false; continue }
      if (!a.parent) scene.add(a)
      a.visible = true
      a.position.set(p.x, p.state === 'dead' && p.deadT > 2 ? -(p.deadT - 2) * 0.8 : 0, p.z)
      a.rotation.y = faceY(p.a)
      const down = p.state === 'down' || p.state === 'dead'
      if (down && !A.died) { a.play('die'); A.died = true }
      else if (!down) { if (A.died) { A.died = false; a.play('idle') } a.move(p.v) }
      if (p.strikeT > 0.4 && !A.swing) { a.strike ? a.strike(0.42) : a.play('attack'); A.swing = true } else if (p.strikeT <= 0) A.swing = false
      if (A.cone) {
        const on = p.state !== 'down' && !S.won && !S.lost
        A.cone.visible = on
        if (on) {
          const r = PEOPLE.sight * p.def.sight * sim.sightK(p)
          A.cone.scale.set(r, 1, r); A.cone.position.set(p.x, 0.07, p.z); A.cone.rotation.y = -p.a
          const k = p.state === 'alert' ? 1 : p.sus
          A.cone.material.color.setRGB(1, 0.85 - k * 0.65, 0.3 - k * 0.2)
          A.cone.material.opacity = 0.32 + k * 0.3
        }
      }
    }
    // Предметы.
    for (const it of S.items) {
      const obj = ensureItem(it)
      const show = it.state === 'ground' || it.state === 'held' || (it.state === 'done' && (it.def.kind === 'drag' || it.def.kind === 'carry')) || it.state === 'used'
      obj.visible = show && (it.x - Hs.x) ** 2 + (it.z - Hs.z) ** 2 < REACH * REACH
      if (!obj.visible) continue
      if (obj.userData.body) {
        obj.position.set(it.x, 0.02, it.z)
        obj.rotation.y = it.state === 'held' ? Math.PI / 2 - it.a + Math.PI : it.a
        continue
      }
      if (it.state === 'held') { obj.position.set(it.x, 0.95 + Hs.y - crouchK * 0.2, it.z); obj.rotation.y = Math.PI / 2 - it.a }
      else if (it.def.kind === 'collect' || it.def.kind === 'key' || it.def.kind === 'find') { obj.position.set(it.x, 0.35 + Math.sin(t * 2.4 + it.uid) * 0.12, it.z); obj.rotation.y = t * 1.6 + it.uid }
      else { obj.position.set(it.x, 0, it.z); obj.rotation.y = it.a; if (it.state === 'used') obj.children[0].rotation.z = 0.25 }
    }
    // Цель: кольцо зоны или маяк над целью.
    const gn = sim.goalNow(), g = gn.g
    let zone = null
    if (g && (g.type === 'sneak' || g.type === 'exit')) zone = sim.zoneOf(g.zone || 'exit')
    if (g && g.type === 'deliver' && Hs.carry) zone = sim.zoneOf(g.to)
    ringM.visible = !!zone
    if (zone) { const k = zone.r * (1 + Math.sin(t * 3) * 0.04); ringM.scale.set(k, 1, k); ringM.position.set(zone.x, 0.08, zone.z) }
    beam.visible = !!gn.target && !S.won && !S.lost
    if (gn.target) beam.position.set(gn.target[0], 0, gn.target[1])
    beam.material.opacity = 0.28 + Math.sin(t * 2.5) * 0.08
    // Камера.
    if (rig) {
      rig.update(dt, { x: Hs.x, z: Hs.z, car: null, mx: Hs.moving ? Hs.dx : 0, mz: Hs.moving ? Hs.dz : 0 })
      cam.position.set(rig.cam.x, rig.cam.y - crouchK * 0.35 + Hs.y * 0.5, rig.cam.z)
      cam.lookAt(tmp.set(rig.at.x, rig.at.y - crouchK * 0.35 + Hs.y * 0.5, rig.at.z))
      shadeAt(L, rig.at.x + rig.fwd[0] * SH * 0.45, rig.at.z + rig.fwd[1] * SH * 0.45)
    } else {
      const c = CAMS[mode]
      tmp.set(Hs.x + c.off[0], c.off[1], Hs.z + c.off[2])
      if (!sync.init) { cam.position.copy(tmp); sync.init = true } else cam.position.lerp(tmp, Math.min(1, dt * 5))
      cam.lookAt(Hs.x, 0.8, Hs.z)
      shadeAt(L, Hs.x, Hs.z)
    }
    sc.update(dt, cam, Hs)
  }
  const proj = new THREE.Vector3()
  return {
    sync, rig, scene: sc, hero,
    yaw: () => (rig ? rig.base() : mode === 'iso' ? Math.PI / 4 : 0),
    reset() { const Hs = sim.S.hero; if (rig) rig.reset(Hs.x, Hs.z, Hs.a); sync.init = false; for (const A of actors.values()) A.died = false; for (const [, ob] of items) { if (ob.userData.body) continue } },
    feel(e) {
      const S = sim.S, Hs = S.hero, at = (x, y, z) => new THREE.Vector3(x, y, z)
      switch (e.type) {
        case 'pick': L.fx.burst(at(e.it.x, 0.6, e.it.z), { color: ['#ffe27a', '#ffffff'], count: 14 }); break
        case 'deliver': L.fx.burst(at(Hs.x, 1, Hs.z), { color: ['#7dff9a', '#ffffff', '#ffe27a'], count: 22 }); L.fx.ring && L.fx.ring(at(Hs.x, 0.1, Hs.z), { color: '#7dff9a' }); break
        case 'swing': hero.play('attack'); break
        case 'shot': hero.play('attack'); L.fx.shake(0.06, 0.1); break
        case 'hit': case 'down': L.fx.burst(at(e.p.x, 1.1, e.p.z), { color: ['#ffffff', '#ffd27a'], count: 10 }); L.fx.shake(0.12, 0.15); break
        case 'kill': L.fx.burst(at(e.p.x, 0.8, e.p.z), { color: ['#8a3a3a', '#3a2a2a', '#ffffff'], count: 20 }); break
        case 'hurt': hero.play('hit'); L.fx.shake(0.3, 0.25); break
        case 'life': hero.play('die'); L.fx.shake(0.4, 0.4); break
        case 'respawn': hero.play('idle'); if (rig) rig.reset(Hs.x, Hs.z, Hs.a); break
        case 'use': L.fx.burst(at(e.it.x, 0.8, e.it.z), { color: ['#ffe27a', '#ffffff'], count: 18 }); break
        case 'goal': L.fx.burst(at(Hs.x, 1.4, Hs.z), { color: ['#ffe27a', '#7dd8ff', '#ffffff'], count: 26 }); break
      }
    },
    screenOf(x, y, z) {
      proj.set(x, y, z).project(cam)
      if (proj.z > 1 || proj.z < -1) return null
      const r = L.renderer.domElement.getBoundingClientRect()
      return { x: r.left + (proj.x + 1) / 2 * r.width, y: r.top + (1 - proj.y) / 2 * r.height }
    },
  }
}
