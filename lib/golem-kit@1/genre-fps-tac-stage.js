/*
 * genre-fps-tac-stage.js: the set of the tactical lobby (golem-title.js layout 'hangar'). Instead of the dark vehicle
 * hangar the fighter stands in a corner of the chosen map: town (brick and plaster, paving, crates, sandbags, the
 * letter of site A) or depot (ribbed metal over concrete, containers, drums, pallets, the letter of site B), the far
 * street dissolving in haze. A warm key light, a cold rim light from the street behind (the silhouette reads), a lamp
 * over the letter, a soft contact shadow. The gun cards are drawn on a clean lit plate.
 *
 *   const st = tacStage(L, { map, fallback, onFrame, paintKey })   // the scene contract of golem-title.js hangar:
 *   st.hangar, st.fallback, st.start(), st.stop(), st.show(key, make), st.thumb(key, make, cb), st.frame(el),
 *   st.turn(dx), st.hold(on), st.model
 *   st.setMap(id)    another corner (the map tile of the lobby changed)
 *   st.repaint()     the fighter and the cards again (the paint looked at changed): keys carry paintKey()
 *
 * make() of show gives the fighter (genre-fps-tac-menu.js): an Object3D standing at the origin, facing +z, with
 * userData.tick(dt, camera) called every frame. make() of thumb gives a gun (or null while its model loads: the
 * card is asked again a moment later).
 */
import * as THREE from 'three'
import { stagePaint } from './genre-fps-tac-stage-paint.js'

// The fighter turns slowly around this view (radians, 0: face to the camera); a drag turns it, it comes back.
const BASE_YAW = -0.12, SWAY = 0.22, SWAY_T = 9
// The camera: from the front right, low, looking a little up (the sky over the roofs); the fighter fills FILL of the height of its place.
const CAM_DIR = new THREE.Vector3(0.36, -0.06, 1).normalize(), FILL = 0.7, FOV = 30
// a place lower than this (CSS px) frames the fighter smaller (phones)
const SMALL_H = 420
// upright phone: a place narrower than NARROW_AT (width / height) widens the view and moves it toward the sign (m)
const NARROW_AT = 1.5, NARROW_ZOOM = 0.18, NARROW_SHIFT = 0.8
const THUMB_W = 256, THUMB_H = 144, RETRY = 0.5, RETRY_MAX = 40
const now = () => (globalThis.performance ? performance.now() : Date.now())

// The two corners: colours of the light and the fog, the surfaces, the letter.
const SETS = {
  town: { sky: 'skyTown', fog: '#b49a7e', near: 14, far: 80, hemi: ['#ffe6c4', '#4a3b2e', 1.1], key: ['#ffd7a8', 2.6], rim: ['#a9c8ff', 3.2], lamp: '#ffc886', letter: 'A', ground: 'paving' },
  depot: { sky: 'skyDepot', fog: '#7f8b90', near: 12, far: 70, hemi: ['#cfe0f0', '#3a3a38', 1.0], key: ['#e6eeff', 2.4], rim: ['#ffb066', 3.4], lamp: '#ffb25e', letter: 'B', ground: 'concrete' },
}

function buildSet(L, map, tier, P) {
  const R = L.renderer, low = tier === 'low', K = SETS[map] || SETS.town, town = map !== 'depot'
  const S = new THREE.Scene()
  S.background = P.tex(K.sky) || new THREE.Color(K.fog)
  S.fog = new THREE.Fog(K.fog, K.near, K.far)
  if (L.scene && L.scene.environment) { S.environment = L.scene.environment; if ('environmentIntensity' in S) S.environmentIntensity = 0.35 }
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.05, ...o })
  const box = (w, h, d, mat, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; S.add(m); return m }
  const plane = (w, h, mat, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.receiveShadow = true; S.add(m); return m }
  const shadows = !!(R.shadowMap && R.shadowMap.enabled) && !low

  // light: sky and ground, a warm key from the front left, a cold rim from the street behind, a lamp over the letter
  S.add(new THREE.HemisphereLight(K.hemi[0], K.hemi[1], K.hemi[2]))
  const key = new THREE.DirectionalLight(K.key[0], K.key[1])
  key.position.set(-4.5, 7, 6.5)
  S.add(key, key.target)
  if (shadows) {
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02
    const c = key.shadow.camera; c.left = -5; c.right = 5; c.top = 6; c.bottom = -2; c.near = 1; c.far = 22
  }
  const rim = new THREE.DirectionalLight(K.rim[0], K.rim[1])
  rim.position.set(5, 4.5, -6)
  S.add(rim, rim.target)
  const fill = new THREE.DirectionalLight('#ffffff', 0.35)
  fill.position.set(6, 2, 5)
  S.add(fill, fill.target)

  // The corner: a building of the site on the left (its letter by the door), a street going away behind the fighter
  // between it and the right side (houses or stacked containers), far fronts in the haze and the sky over them.
  plane(90, 90, std({ map: P.tex(K.ground, 22, 22), color: '#ffffff', roughness: 0.95 }), 0, 0, -10, -Math.PI / 2)
  const metal = std({ color: town ? '#4b4a47' : '#5b6670', metalness: 0.7, roughness: 0.45 })
  const H0 = town ? 3.9 : 5.2, FZ = -7, EX = -3.4
  const wall = std({ map: town ? P.tex('brick', 4.5, 1.6) : P.tex('rib', 8, 1.6), color: '#ffffff', roughness: town ? 0.92 : 0.6, metalness: town ? 0.02 : 0.35 })
  const side = std({ map: town ? P.tex('brick', 3.5, 1.6) : P.tex('rib', 6, 1.6), color: town ? '#e8e0d6' : '#d6dde2', roughness: town ? 0.92 : 0.6, metalness: town ? 0.02 : 0.35 })
  const band = std({ map: town ? P.tex('plaster', 4, 0.35) : P.tex('slab', 5, 0.5), color: '#ffffff' })
  box(12.8, H0, 0.5, wall, EX - 6.4, H0 / 2, FZ)
  box(0.5, H0, 6, side, EX, H0 / 2, FZ - 2.75)
  box(12.9, 1.1, 0.6, band, EX - 6.4, 0.55, FZ + 0.02)
  box(13.1, 0.32, 0.8, band, EX - 6.4, H0 + 0.16, FZ)
  // the letter of the site on its plate by the corner, a little lamp over it
  const SX = EX - 1.7, SY = 2.35, SZ = FZ + 0.27
  const sign = plane(1.25, 1.25, new THREE.MeshStandardMaterial({ map: P.letter(K.letter, '#ffd23a'), roughness: 0.7 }), SX, SY, SZ)
  sign.castShadow = false
  box(0.7, 0.08, 0.26, std({ color: '#2b2e33', metalness: 0.6, roughness: 0.4 }), SX, SY + 0.78, SZ + 0.1)
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.16), new THREE.MeshBasicMaterial({ color: '#fff1d0' }))
  bulb.position.set(SX, SY + 0.72, SZ + 0.14); S.add(bulb)
  const lamp = new THREE.PointLight(K.lamp, 9, 7, 1.6)
  lamp.position.set(SX, SY + 0.5, SZ + 0.6); S.add(lamp)
  const glowMat = (c, o) => new THREE.SpriteMaterial({ map: P.tex('glow'), color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })
  const halo = new THREE.Sprite(glowMat(K.lamp, 0.55)); halo.position.set(SX, SY + 0.66, SZ + 0.2); halo.scale.set(1.6, 0.9, 1); S.add(halo)
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, H0, 10), metal); pipe.position.set(EX - 0.45, H0 / 2, FZ + 0.32); pipe.castShadow = true; S.add(pipe)
  const dark = std({ color: '#17181b', roughness: 1 }), frame = std({ color: town ? '#cfc4b2' : '#3a3f45', roughness: 0.8 })
  if (town) {
    // a doorway and two windows with frames: the wall is a house, not a backdrop
    box(1.3, 2.3, 0.08, dark, EX - 4.4, 1.15, FZ + 0.26)
    box(1.5, 0.14, 0.16, band, EX - 4.4, 2.38, FZ + 0.3)
    for (const x of [EX - 7.2, EX - 9.8]) { box(1.1, 1.3, 0.08, dark, x, 2.7, FZ + 0.26); box(1.3, 0.12, 0.2, frame, x, 2.0, FZ + 0.3) }
  } else {
    // a roller door and hazard stripes along the concrete band
    box(3.4, 3.6, 0.1, std({ map: P.tex('rib', 4, 1), color: '#7c8590', metalness: 0.5, roughness: 0.55 }), EX - 6.2, 1.8, FZ + 0.27)
    box(3.7, 0.2, 0.3, metal, EX - 6.2, 3.7, FZ + 0.3)
    const cv = globalThis.document && globalThis.document.createElement('canvas')
    if (cv) {
      cv.width = 256; cv.height = 32
      const g = cv.getContext('2d')
      g.fillStyle = '#d9a91f'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#1b1b1b'
      for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill() }
      const t = new THREE.CanvasTexture(cv); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(9, 1)
      plane(12.8, 0.22, std({ map: t, color: '#ffffff' }), EX - 6.4, 1.3, FZ + 0.32)
    }
  }

  // the street behind: the right side, far fronts in the haze, street lamps
  const far = std({ map: town ? P.tex('window', 2, 3) : P.tex('ribBlue', 3, 2), color: town ? '#d9cbb5' : '#ffffff', roughness: 0.9 })
  const far2 = std({ map: town ? P.tex('window', 3, 2) : P.tex('rib', 4, 2), color: town ? '#c9b49a' : '#b8c0c8', roughness: 0.9 })
  if (town) {
    box(0.6, 7, 22, far2, 7.2, 3.5, -17)
    box(9, 9, 9, far, -8.5, 4.5, -19)
    for (const [x, z, w, h] of [[0.5, -40, 11, 11], [11, -36, 8, 8], [-12, -38, 10, 14]]) box(w, h, 3, far, x, h / 2, z)
    // a skip and a low wall on the right of the street
    box(1.8, 1.1, 1.1, std({ color: '#3f6b4a', metalness: 0.4, roughness: 0.6 }), 4.6, 0.55, -12.5, 0.1)
    box(3.2, 1.0, 0.35, band, 5.2, 0.5, -6.2)
  } else {
    // containers stacked two high on the right, a tall shed behind the depot, a mast
    const red = std({ map: P.tex('ribRed', 3, 1), color: '#ffffff', metalness: 0.4, roughness: 0.6 })
    const blue = std({ map: P.tex('ribBlue', 3, 1), color: '#ffffff', metalness: 0.4, roughness: 0.6 })
    box(2.4, 2.6, 6, red, 6.2, 1.3, -9.5, 0.04)
    box(2.4, 2.6, 6, blue, 6.3, 3.9, -9.8, -0.03)
    box(2.4, 2.6, 6, blue, 6.4, 1.3, -16.5, 0.02)
    box(2.4, 2.6, 6, red, 9.0, 1.3, -13, 0.05)
    box(10, 8, 10, far, -9, 4, -20)
    for (const [x, z, w, h] of [[1, -40, 13, 9], [12, -36, 8, 7], [-12, -38, 9, 11]]) box(w, h, 3, far2, x, h / 2, z)
    box(1.0, 16, 1.0, metal, 11, 8, -24)
    box(9, 0.8, 0.8, metal, 7.5, 15.6, -24)
  }
  const glowR = glowMat(K.rim[0], 0.9)
  for (const z of [-9, -19]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), metal); post.position.set(3.4, 2.1, z); S.add(post)
    const sg = new THREE.Sprite(glowR); sg.position.set(3.4, 4.2, z); sg.scale.setScalar(1.8); S.add(sg)
  }
  const hazeMat = (o) => new THREE.MeshBasicMaterial({ map: P.tex('haze'), color: K.fog, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })
  plane(16, 6, hazeMat(0.35), 2, 2.6, -15)
  plane(40, 12, hazeMat(0.5), 0, 5, -27)

  // cover by the fighter: crates and sandbags in the town; steel cases, a pallet and drums at the depot
  if (town) {
    const crate = std({ map: P.tex('crate'), color: '#d9d2c8', roughness: 0.9 })
    box(1.15, 1.15, 1.15, crate, -4.3, 0.575, -2.2, 0.12)
    box(0.8, 0.8, 0.8, crate, -4.2, 1.55, -2.25, -0.35)
    box(1.15, 1.15, 1.15, crate, -5.55, 0.575, -2.5, -0.08)
    const sack = new THREE.SphereGeometry(1, 10, 6), cloth = std({ map: P.tex('sack'), color: '#ffffff', roughness: 1 })
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
      const m = new THREE.Mesh(sack, cloth)
      m.scale.set(0.34, 0.14, 0.22); m.position.set(1.7 + i * 0.62 + row * 0.31, 0.13 + row * 0.24, -2.5 + (row % 2) * 0.05); m.rotation.y = (i % 2 ? 0.08 : -0.06)
      m.castShadow = m.receiveShadow = true; S.add(m)
    }
  } else {
    const steel = std({ map: P.tex('slab', 1, 1), color: '#a7b394', metalness: 0.3, roughness: 0.6 })
    box(1.3, 0.75, 0.8, steel, -4.3, 0.375, -2.2, 0.1)
    box(1.3, 0.75, 0.8, steel, -4.4, 1.125, -2.15, -0.06)
    box(1.2, 0.14, 1.0, std({ map: P.tex('crate', 1, 0.2), color: '#cdb38a' }), -5.8, 0.07, -2.6, 0.2)
    box(1.0, 0.6, 0.8, std({ map: P.tex('sack'), color: '#c9bfa6', roughness: 1 }), -5.8, 0.44, -2.6, 0.15)
    const drumG = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 18), drum = std({ map: P.tex('drum'), color: '#ffffff', metalness: 0.45, roughness: 0.55 })
    for (const [x, z, r] of [[2.0, -2.5, 0], [2.65, -2.7, 0.6], [2.3, -1.95, 1.2]]) { const m = new THREE.Mesh(drumG, drum); m.position.set(x, 0.45, z); m.rotation.y = r; m.castShadow = m.receiveShadow = true; S.add(m) }
  }

  // the contact shadow under the feet (the real shadow comes on top when the device draws shadows)
  const blob = plane(1.7, 1.7, new THREE.MeshBasicMaterial({ map: P.tex('shade'), transparent: true, depthWrite: false, opacity: 0.85 }), 0, 0.012, 0, -Math.PI / 2)
  blob.receiveShadow = false

  const pivot = new THREE.Group()
  S.add(pivot)
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120)
  return { scene: S, cam, pivot, key, tier, map }
}

// The scene of the gun cards: a lit plate, a key, a fill and a rim, an orthographic camera side on.
function buildPlate(L, P) {
  const S = new THREE.Scene()
  S.background = P.tex('plate') || new THREE.Color('#3f4753')
  if (L.scene && L.scene.environment) { S.environment = L.scene.environment; if ('environmentIntensity' in S) S.environmentIntensity = 0.8 }
  S.add(new THREE.HemisphereLight('#f4f7ff', '#3b3f46', 1.6))
  const key = new THREE.DirectionalLight('#ffffff', 2.6); key.position.set(-2, 5, 6); S.add(key, key.target)
  const rim = new THREE.DirectionalLight('#bcd6ff', 2.2); rim.position.set(3, 3, -6); S.add(rim, rim.target)
  const hold = new THREE.Group(); S.add(hold)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
  cam.position.set(0, 0.25, 10); cam.lookAt(0, 0, 0)
  return { scene: S, cam, hold }
}

export function tacStage(L, o = {}) {
  const G = globalThis.Golem, doc = globalThis.document
  const P = stagePaint(THREE)
  let W = null, plate = null, map = o.map === 'depot' ? 'depot' : 'town', on = null, orig = null, wrap = null, last = 0
  let cur = null, curKey = '', lastShow = null, stageEl = null, yaw = 0, vel = 0, held = false, t = 0, dist = 0
  const objs = new Map(), shots = new Map(), queue = [], asks = new Map()
  const v2 = new THREE.Vector2(), v4 = new THREE.Vector4(), s4 = new THREE.Vector4()
  const paintKey = () => (typeof o.paintKey === 'function' ? String(o.paintKey() || '') : '')

  function put(obj) {
    if (cur === obj) return
    if (cur && cur.parent) cur.parent.remove(cur)
    cur = obj
    if (obj && W) W.pivot.add(obj)
  }
  function holder(key, make) {
    if (objs.has(key)) return objs.get(key)
    let ob = null
    try { const r = make(); if (r && r.isObject3D) ob = r } catch (e) { console.warn('[fps] lobby fighter', e) }
    if (ob) ob.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true } })
    objs.set(key, ob)
    return ob
  }
  // A card: the gun alone side on, the barrel to the right, as long as 84 % of the card.
  function shoot(make) {
    let ob = null
    try { ob = make() } catch (e) { console.warn('[fps] lobby card', e) }
    if (!ob || !ob.isObject3D || !doc) return null
    if (!plate) plate = buildPlate(L, P)
    const R = L.renderer, gl = R.domElement, pr = R.getPixelRatio(), h = plate.hold
    while (h.children.length) h.remove(h.children[0])
    h.add(ob)
    ob.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(ob), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3())
    ob.position.sub(c)
    const aspect = THUMB_W / THUMB_H, half = Math.max(sz.x / 0.84, (sz.y / 0.7) * aspect) / 2
    const cam = plate.cam
    cam.left = -half; cam.right = half; cam.top = half / aspect; cam.bottom = -half / aspect
    cam.position.set(0, half * 0.12, 10); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix()
    R.getViewport(v4); R.getScissor(s4)
    const st = R.getScissorTest()
    let out = null
    try {
      R.setViewport(0, 0, THUMB_W, THUMB_H); R.setScissor(0, 0, THUMB_W, THUMB_H); R.setScissorTest(true)
      R.render(plate.scene, cam)
      out = doc.createElement('canvas')
      out.width = Math.round(THUMB_W * pr); out.height = Math.round(THUMB_H * pr)
      out.getContext('2d').drawImage(gl, 0, gl.height - out.height, out.width, out.height, 0, 0, out.width, out.height)
    } catch (e) { console.warn('[fps] lobby card', e); out = null }
    R.setViewport(v4); R.setScissor(s4); R.setScissorTest(st)
    h.remove(ob)
    return out
  }
  // The camera: the fighter in the middle of its place (the stage element), FILL of its height.
  function aim(dt) {
    const R = L.renderer, cam = W.cam, size = R.getSize(v2), Wd = size.x || 1, Hd = size.y || 1
    let cx = Wd / 2, cy = Hd / 2, sw = Wd, sh = Hd, cssH = 999
    if (stageEl && stageEl.getBoundingClientRect && R.domElement.getBoundingClientRect) {
      const a = stageEl.getBoundingClientRect(), b = R.domElement.getBoundingClientRect()
      const kx = b.width ? Wd / b.width : 1, ky = b.height ? Hd / b.height : 1
      // the start button over the middle of the place: the fighter stands below it (phone landscape)
      let top = a.top
      const play = stageEl.parentNode && stageEl.parentNode.querySelector ? stageEl.parentNode.querySelector('.gt-play') : null
      const pr = play && play.getBoundingClientRect ? play.getBoundingClientRect() : null
      const mid = a.left + a.width / 2
      if (pr && pr.width && pr.left < mid + 60 && pr.right > mid - 60 && pr.bottom > a.top && pr.bottom < a.top + a.height * 0.4) top = pr.bottom + 4
      const ah = a.bottom - top
      if (a.width > 40 && ah > 40) { cx = (mid - b.left) * kx; cy = (top + ah / 2 - b.top) * ky; sw = a.width * kx; sh = ah * ky; cssH = ah }
    }
    const tall = 1.95, tan = Math.tan((FOV * Math.PI) / 360)
    // the fighter fits the height and (on a narrow place) the width of its place
    // a low place (a phone): the fighter a little smaller and lower, the site sign above and beside him stays in view
    const small = Math.min(1, Math.max(0, (SMALL_H - cssH) / 120))
    // a phone held upright (the place on top of the screen): a little wider view, the fighter right of the middle, the sign whole
    const narrow = Hd > Wd * 1.2 ? Math.min(1, Math.max(0, (NARROW_AT - sw / Math.max(1, sh)) / 0.5)) : 0
    const need = Math.max(tall / (FILL + 0.08 * small), ((1.3 / 0.62) * sh) / Math.max(1, sw)) * (1 + NARROW_ZOOM * narrow)
    const d = Math.max(2.6, Math.min(14, ((need / 2) * Hd) / (sh * tan)))
    dist = dist ? dist + (d - dist) * Math.min(1, dt * 4) : d
    const look = new THREE.Vector3(-0.35 * small - NARROW_SHIFT * narrow, 0.98 + 0.3 * small, 0)
    cam.position.copy(look).addScaledVector(CAM_DIR, dist)
    cam.lookAt(look)
    cam.aspect = Wd / Hd
    cam.setViewOffset(Wd, Hd, Wd / 2 - cx, Hd / 2 - cy, Wd, Hd)
    cam.updateProjectionMatrix()
  }
  function step(dt) {
    t += dt
    if (lastShow && !cur) { const ob = holder(lastShow.k, lastShow.make); if (ob) put(ob) }
    // one card a frame; a gun still loading is asked again a moment later
    const due = queue.findIndex((j) => j.at <= t)
    if (due >= 0) {
      const j = queue[due], cv = shoot(j.make)
      if (cv || j.tries >= RETRY_MAX) {
        queue.splice(due, 1)
        if (cv) shots.set(j.key, cv)
        j.cbs.forEach((cb) => { try { cb(cv) } catch (e) { console.warn('[fps] lobby card', e) } })
      } else { j.tries++; j.at = t + RETRY }
    }
    if (!held) { vel *= Math.pow(0.04, dt); yaw *= Math.pow(0.55, dt) }
    yaw += vel * dt
    W.pivot.rotation.y = BASE_YAW + yaw + SWAY * Math.sin((t * 2 * Math.PI) / SWAY_T)
    aim(dt)
    if (cur && cur.userData.tick) cur.userData.tick(dt, W.cam)
  }
  function build() {
    const tier = (G && G.quality && G.quality.tier) || 'mid'
    if (W && W.tier === tier && W.map === map) return
    const keep = cur
    if (keep && keep.parent) keep.parent.remove(keep)
    W = buildSet(L, map, tier, P)
    cur = null
    if (keep) put(keep)
  }

  return {
    hangar: true,
    fallback: o.fallback || null,
    start() {
      if (orig || !L || !L.renderer || typeof L.render !== 'function') return
      build()
      const base = L.render, live = { v: true }, R = L.renderer
      orig = base; on = live; last = 0
      wrap = L.render = function () {
        if (!live.v) return base.apply(this, arguments)
        const n = now(), dt = last ? Math.min(0.05, (n - last) / 1000) : 1 / 60
        last = n
        try { step(dt) } catch (e) { console.warn('[fps] lobby', e) }
        return R.render(W.scene, W.cam)
      }
    },
    stop() {
      if (!orig) return
      if (on) on.v = false
      if (L.render === wrap) L.render = orig
      orig = null; wrap = null; on = null
    },
    // The fighter: make() once per key and paint; put on the stand in the next frame.
    show(key, make) {
      const k = String(key) + '|' + paintKey()
      lastShow = { key: String(key), k, make }
      if (k === curKey && cur) return
      curKey = k
      const ob = W ? holder(k, make) : null
      if (ob) put(ob); else { put(null) }
    },
    // A card: the key of golem-title.js ends in the side, the gun does not depend on it.
    thumb(key, make, cb) {
      const id = String(key).replace(/^t\|/, '').split('|')[0], k = id + '|' + paintKey()
      asks.set(id, { make, cb })
      if (shots.has(k)) { cb(shots.get(k)); return }
      const j = queue.find((q) => q.key === k)
      if (j) j.cbs.push(cb)
      else queue.push({ key: k, make, cbs: [cb], at: 0, tries: 0 })
    },
    frame(el) {
      stageEl = el || null
      if (typeof o.onFrame === 'function') { try { o.onFrame(stageEl) } catch (e) { console.warn('[fps] lobby frame', e) } }
    },
    turn(dx) { const a = (+dx || 0) * 0.01; yaw += a; vel = Math.max(-4, Math.min(4, a * 60)) },
    hold(v) { held = !!v },
    get model() { return cur },
    setMap(id) {
      const m = id === 'depot' ? 'depot' : 'town'
      if (m === map) return
      map = m
      if (orig) build()
    },
    repaint() {
      if (lastShow) this.show(lastShow.key, lastShow.make)
      for (const [id, a] of asks) this.thumb(id, a.make, a.cb)
    },
  }
}
