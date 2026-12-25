/*
 * genre-blocks-hand.js: the first person hand of the block world engine (genre-blocks.js).
 *
 *   const hand = makeHand(L, T, sim, A, atlasTex, tileOf, { iconPixels, touch, light })
 *   hand.sync(dt, time)    every frame, after the camera is placed
 *   hand.swing(kind)       'dig' | 'break' | 'hit' | 'place' | 'eat'
 *   hand.reset()           after a new world
 *
 * What is held: nothing (a forearm in the hero sleeve colour with a skin colour fist), a block (a small cube with
 * the block tiles, faces shaded top 1, sides 0.8 and 0.62) or an item (the icon as a solid pixel plate held like a
 * tool in a fist). The hand bobs with steps, lags behind a turn of the head, swings in time with dig ticks, pushes
 * forward when a block is placed, goes to the mouth to eat, and dips down to change the item.
 *
 * It never sinks into a wall or water: its depth is squeezed into the near slice of the depth buffer, the same way
 * the first person guns of the kit do it (look3d-guns.js, HAND_DEPTH). On a phone the hand sits left of and above
 * the buttons; in portrait it is smaller. An empty hand on a phone rests below the frame (its sleeve would lie
 * under the buttons) and comes out only to strike.
 */
import { spriteQuads } from './genre-blocks-fx.js'
import { HAND_DEPTH } from './look3d-post.js'

// Seconds per motion.
const DUR = { dig: 0.24, break: 0.28, hit: 0.3, place: 0.14, eat: 0.5 }
const DIST = 0.62
// Phone, empty hand: seconds without a strike before it goes down, seconds to go down and to come back.
const REST_AFTER = 0.5, REST_DOWN = 0.22, REST_UP = 0.06
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// Face shades of a held cube and of the forearm: BoxGeometry order +x -x +y -y +z -z.
const FACE = [0.8, 0.8, 1, 0.5, 0.62, 0.62]

export function makeHand(L, T, sim, A, atlasTex, tileOf, o = {}) {
  const THREE = L.THREE, cam = L.camera, BL = T.reg.blocks
  const rig = new THREE.Group()
  rig.rotation.order = 'YXZ'
  cam.add(rig)
  const gl = L.renderer && L.renderer.getContext ? L.renderer.getContext() : null
  const near = () => { if (gl) gl.depthRange(0, HAND_DEPTH) }, far = () => { if (gl) gl.depthRange(0, 1) }
  // No scene light on the hand: faces are shaded in vertex colours, the brightness follows the day and the roof.
  const matCol = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  const matTex = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.4, fog: false })
  const ready = (m) => { m.onBeforeRender = near; m.onAfterRender = far; m.renderOrder = -5; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.visible = false; rig.add(m); return m }
  const shadeFaces = (g, tint) => {
    const n = g.attributes.position.count, col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { const k = FACE[(i / 4) | 0] || 1; col[i * 3] = tint.r * k; col[i * 3 + 1] = tint.g * k; col[i * 3 + 2] = tint.b * k }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }

  // ---------- what the hand can hold ----------
  // Empty hand: sleeve and fist in one mesh. The sleeve is long: its far end must stay out of the frame in a swing.
  const look = T.hero.look || {}
  const sleeve = shadeFaces(new THREE.BoxGeometry(0.086, 0.086, 0.8).translate(0, 0, 0.45), new THREE.Color(look.color || L.palette.hero || '#3d7bd9'))
  const fist = shadeFaces(new THREE.BoxGeometry(0.1, 0.1, 0.12).translate(0, 0, -0.01), new THREE.Color(look.skin || '#e8b890'))
  const armGeo = new THREE.BufferGeometry(), ap = new Float32Array(48 * 3), ac = new Float32Array(48 * 3), ai = []
  ;[sleeve, fist].forEach((g, n) => { ap.set(g.attributes.position.array, n * 72); ac.set(g.attributes.color.array, n * 72); for (const i of g.index.array) ai.push(i + n * 24) })
  armGeo.setAttribute('position', new THREE.BufferAttribute(ap, 3)); armGeo.setAttribute('color', new THREE.BufferAttribute(ac, 3)); armGeo.setIndex(ai)
  const arm = ready(new THREE.Mesh(armGeo, matCol))
  // From the bottom right corner up and to the middle, rolled a little: the top and the inner side are both seen.
  arm.rotation.order = 'YXZ'; arm.rotation.set(0.55, 0.54, 0.45); arm.position.set(-0.16, 0.02, -0.07)
  const white = new THREE.Color(1, 1, 1)
  function cubeOf(id) {
    const g = shadeFaces(new THREE.BoxGeometry(0.18, 0.18, 0.18), white), uv = g.attributes.uv, R = A.rects
    for (let f = 0; f < 6; f++) { const t = tileOf[id * 3 + (f === 2 ? 0 : f === 3 ? 2 : 1)]; for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, k % 2 ? R[t * 4 + 2] : R[t * 4], k < 2 ? R[t * 4 + 3] : R[t * 4 + 1]) }
    const m = ready(new THREE.Mesh(g, matTex))
    m.rotation.set(0.16, 0.72, 0); m.position.set(0, -0.02, 0)
    return m
  }
  // An item: the icon as a plate. The picture has its handle at the bottom left; in a right hand it is seen from the
  // back side, so the handle goes to the bottom right corner of the screen and the head points up and away.
  function plateOf(k) {
    const q = spriteQuads(o.iconPixels(k), 1 / 16), g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(q.col, 3)); g.setIndex(new THREE.BufferAttribute(q.idx, 1))
    const tool = /^(pick|sword|axe|stick)/.test(k) || ['pick', 'sword', 'axe'].includes((T.reg.items[k] || {}).kind)
    // Move the grip (lower left part of the picture) to the origin of the plate.
    g.translate(tool ? 0.3 : 0.12, tool ? 0.24 : 0.2, 0)
    const m = ready(new THREE.Mesh(g, matCol))
    m.rotation.order = 'YXZ'; m.rotation.set(tool ? -0.18 : 0.05, Math.PI - (tool ? 0.62 : 0.5), tool ? 0.5 : -0.25)
    m.scale.setScalar(tool ? 0.37 : 0.28); m.position.set(0, tool ? -0.1 : -0.04, 0)
    return m
  }
  const meshes = new Map()
  function meshOf(k) {
    if (!k) return arm
    let m = meshes.get(k)
    if (!m) { const id = sim.idOf[k]; m = id !== undefined && BL[id].see !== 3 ? cubeOf(id) : plateOf(k); meshes.set(k, m) }
    return m
  }

  // ---------- motion ----------
  let shown = null, held = arm, drop = 1, kind = '', t = 0, bright = 1, phase = 0, lagX = 0, lagY = 0, lagV = 0, yaw0 = 0, pitch0 = 0, fresh = true
  const base = new THREE.Vector3()
  // below: how far down the grip goes to leave the frame; tuck: 1 while an empty hand rests out of the frame.
  let scale = 1, below = 0.5, tuck = o.touch ? 1 : 0, idle = 9
  // Where the grip sits on the screen (sx from the left, sy from the top, 0..1) and how big the hand is.
  // Portrait is narrow: a full size tool would cover the crosshair, so the hand is small and sits at the right edge.
  // Touch: the grip stays above the hotbar (portrait) or low at the left edge of the buttons (landscape).
  function seat() {
    const tanV = Math.tan(cam.fov * Math.PI / 360), a = cam.aspect || 1, V = globalThis.Golem && globalThis.Golem.view, tall = a < 0.8
    let sx = 0.8, sy = 0.82
    scale = 1
    if (tall) { scale = 0.38; sx = 0.84; sy = 0.84 }
    if (o.touch && V && V.w > 1) {
      const pr = V.pads && V.pads.right ? V.pads.right : { w: 0, h: 0 }, pl = V.pads && V.pads.left ? V.pads.left : { w: 0, h: 0 }
      if (tall) sy = clamp(1 - (Math.max(pr.h, pl.h) + 120) / V.h, 0.45, 0.84)
      // Landscape: the buttons take most of the height, so the grip does not sit above them (it hung in the middle of
      // the screen): it goes low, left of the buttons and above the hotbar, a little smaller.
      else { scale = 0.6; sx = clamp(1 - (pr.w + 50) / V.w, 0.55, 0.8); sy = 0.7 }
    }
    base.set((sx * 2 - 1) * tanV * a * DIST, (1 - sy * 2) * tanV * DIST, -DIST)
    below = base.y + tanV * DIST + 0.34 * scale
  }
  function swing(k) {
    if (!DUR[k]) return
    // A dig tick must not cut a stronger motion that is still playing.
    if (k === 'dig' && kind && kind !== 'dig' && t < 0.7) return
    kind = k; t = 0; idle = 0
  }
  function sync(dt, time) {
    const S = sim.S, H = S.hero, slot = S.slots[S.hot], want = slot ? slot.k : ''
    // Change of the item: the hand goes down, takes the new thing and comes back.
    if (want !== shown) {
      drop = Math.min(1, drop + dt / (fresh ? 0.001 : 0.09))
      if (drop >= 1) { held.visible = false; held = meshOf(want); held.visible = true; shown = want; fresh = false }
    } else if (drop > 0) drop = Math.max(0, drop - dt / 0.13)
    seat()
    idle = kind ? 0 : idle + dt
    tuck = o.touch && held === arm && idle > REST_AFTER ? Math.min(1, tuck + dt / REST_DOWN) : Math.max(0, tuck - dt / REST_UP)
    if (held === arm) arm.visible = tuck < 1
    // Steps, turn of the head, jump and fall.
    const walk = H.ground && !H.fly ? Math.min(1, H.sp / 4.3) : 0
    phase += dt * (4 + H.sp * 1.5) * (walk > 0.05 ? 1 : 0)
    let dy = H.yaw - yaw0
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2
    const k = Math.exp(-9 * dt)
    lagX = clamp(lagX * k + dy * 0.07, -0.06, 0.06); lagY = clamp(lagY * k + (H.pitch - pitch0) * 0.07, -0.05, 0.05)
    lagV += (clamp(H.ground || H.fly ? 0 : H.vy * 0.005, -0.04, 0.04) - lagV) * Math.min(1, dt * 10)
    yaw0 = H.yaw; pitch0 = H.pitch
    // Offsets below are for a full size hand; a smaller hand moves less.
    let x = lagX + Math.sin(phase) * 0.014 * walk, y = -lagY - lagV - Math.abs(Math.cos(phase)) * 0.016 * walk, z = 0
    let rx = 0, ry = 0, rz = 0
    if (kind) {
      t += dt / DUR[kind]
      if (t >= 1) kind = ''
      else if (kind === 'eat') {
        // To the mouth, a few bites, back.
        const e = Math.min(1, t / 0.22) * Math.min(1, (1 - t) / 0.2), u = e * e * (3 - 2 * e)
        x += ((0.04 - base.x) / scale - x) * u; y += ((-0.2 - base.y) / scale - y) * u + Math.sin(t * 44) * 0.012 * u; z += 0.22 * u; rx = 0.5 * u; rz = 0.3 * u
      } else if (kind === 'place') {
        const s = Math.sin(t * Math.PI)
        z -= 0.17 * s; y += 0.02 * s; rx = -0.3 * s
      } else {
        // A fast strike and a slower return: an arc down and to the middle of the screen.
        const u = t < 0.36 ? t / 0.36 * 0.5 : 0.5 + (t - 0.36) / 0.64 * 0.5, s = Math.sin(u * Math.PI), big = kind === 'hit' ? 1.3 : kind === 'break' ? 1.15 : 1
        rx = -1.05 * s * big; ry = 0.3 * s * big; rz = kind === 'hit' ? 0.35 * s : 0
        x -= 0.1 * s * big; y -= 0.045 * s * big; z -= 0.11 * s * big
      }
    }
    // Down and out of the frame: to change the item, or an empty hand at rest on a phone.
    const down = Math.min(1, drop * drop + tuck * tuck) * below
    rig.position.set(base.x + x * scale, base.y + y * scale - down, base.z + z * scale); rig.rotation.set(rx, ry, rz); rig.scale.setScalar(scale)
    // Brightness: daylight and the roof over the hero.
    const W = sim.world, xi = Math.floor(H.x), zi = Math.floor(H.z), roof = xi >= 0 && zi >= 0 && xi < W.W && zi < W.D && W.top[zi * W.W + xi] > H.y + 1.7
    // At night the hand is as dark as the leaves around it and takes the cold tint of the moon (it shone in the dark).
    const lit = clamp(o.light ? o.light() : 1, 0, 1), want2 = (roof ? (0.24 + 0.76 * lit) * 0.66 : 0.13 + 0.87 * lit * lit)
    bright += (want2 - bright) * Math.min(1, dt * 6)
    const cold = roof ? 0 : 1 - lit
    matCol.color.setRGB(bright * (1 - 0.22 * cold), bright * (1 - 0.12 * cold), bright); matTex.color.copy(matCol.color)
  }
  function reset() { kind = ''; t = 0; drop = 1; fresh = true; shown = null; lagX = lagY = lagV = 0; idle = 9; tuck = o.touch ? 1 : 0; yaw0 = sim.S.hero.yaw; pitch0 = sim.S.hero.pitch }
  reset()
  return { sync, swing, reset, group: rig, get held() { return shown } }
}
