/*
 * genre-fps-tac-hands.js: first-person hands of the tactical match. Gloved hands and sleeved forearms are children of
 * the library gun (look3d-guns.js), so sway, recoil, aim, sprint and the weapon change move them with the gun.
 * The right hand holds the grip, the left the fore-end (both hands on a pistol grip). While reloading the left hand
 * goes to the moving magazine (shell) and back, on the same reload progress as the parts and cues; on a pistol it
 * goes down to the belt, brings the new magazine up into the grip, seats it and racks the slide (pistolPath).
 * The sleeve takes the kit colour of the hero's side (genre-fps-tac-figure.js TAC_KITS).
 *
 *   const hands = tacHands(L, HAND)                // HAND: gunsOf(L)
 *   after HAND.equip(gun, pick, ...) succeeded:    hands.fit(gun, pick.model)   (anything else: hands.fit(null))
 *   every frame:                                   hands.update(side)            // 'attack' | 'defend'
 *
 * Other engines and the old stands never call it: no hands there.
 */
import * as THREE from 'three'
import { RELOAD, reloadPose } from './look3d-guns-reload.js'
import { gunHold, TAC_KITS } from './genre-fps-tac-figure.js'

const K = 25 // mesh units of look3d-guns.js per metre
const SKIN = '#d9a089'
const GLOVE = { attack: '#5e5040', defend: '#41464e' }
const CUFF = { attack: '#5c5b40', defend: '#3c403d' }
// How far a pump gun's fore-end goes back when racked (m).
const PUMP = 0.08
// Reload path of the left hand (share of the reload): to the magazine, with it out, down to the pouch, up with the
// new one, seat, bolt, back to the fore-end.
export const HAND_PATH = { grab: [0.05, 0.15], pull: 0.3, pouch: 0.42, seat: 0.76, bolt: [0.78, 0.86], back: [0.9, 1] }

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler()
const _qi = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _ex = new THREE.Euler()

const add = (a, d, k) => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return [a[0] + (d[0] / l) * k, a[1] + (d[1] / l) * k, a[2] + (d[2] / l) * k] }
// A box from point a along direction dir (metres): half width w, length len (a cuff along the arm).
function along(color, a, dir, len, w) {
  const q = limb(color, a, dir, len, w)
  return ['box', color, [w, len * 0.5, w], q[3], q[4]]
}

// A sleeve (cylinder) from point a along direction dir (metres), radius r, length len: a part of L.model.
function limb(color, a, dir, len, r) {
  _d.set(dir[0], dir[1], dir[2]).normalize()
  _q.setFromUnitVectors(_y, _d)
  _e.setFromQuaternion(_q)
  const c = [a[0] + _d.x * len * 0.5, a[1] + _d.y * len * 0.5, a[2] + _d.z * len * 0.5]
  return ['cyl', color, [r, len * 0.5, r], c, [_e.x, _e.y, _e.z]]
}

// A square bar from a along dir (like limb, but a box): the bare hand goes on straight along the arm.
function slab(color, a, dir, len, w) {
  const l = limb(color, a, dir, len, w * 0.5)
  return ['box', color, [w, len * 0.5, w], l[3], l[4]]
}

/** Parts of the right hand on a grip at (0, -up, 0) (metres, gun view axes: barrel -z, up +y, right +x). */
export function rightParts(up, kit) {
  const g = GLOVE[kit] || GLOVE.attack, s = (TAC_KITS[kit] || TAC_KITS.attack).top, c = CUFF[kit] || CUFF.attack, y = -up
  return [
    ['box', g, [0.03, 0.046, 0.044], [0.004, y - 0.004, 0.006], [0.28, 0, 0]],          // fist round the grip
    ['box', g, [0.031, 0.036, 0.012], [-0.002, y - 0.012, -0.036], [0.28, 0, 0]],      // fingers in front
    ['box', g, [0.012, 0.042, 0.04], [0.03, y + 0.002, 0.012], [0.28, 0, 0.05]],       // back of the hand
    ['box', g, [0.009, 0.009, 0.03], [-0.022, y + 0.036, -0.016], [0, 0.1, 0]],        // thumb over the top
    ['box', g, [0.008, 0.008, 0.026], [0.022, y + 0.03, -0.05], [0, 0, 0]],           // finger along the frame
    ['box', c, [0.038, 0.03, 0.03], [0.012, y - 0.036, 0.064], [0.5, 0, 0]],           // cuff
    limb(s, [0.014, y - 0.05, 0.075], [0.18, -0.42, 1], 0.34, 0.038),                  // forearm
  ]
}

/** Parts of the left hand, palm centre at the origin under a fore-end (metres). The palm cups the fore-end from
 * below, the thumb runs along the near side, the finger tips show over the far edge; the wrist bends and the
 * forearm goes out to the lower left (the elbow out to the side), so it reads as an arm, not a post under the gun. */
export function leftParts(kit) {
  const g = GLOVE[kit] || GLOVE.attack, s = (TAC_KITS[kit] || TAC_KITS.attack).top, c = CUFF[kit] || CUFF.attack
  // The wrist bends: the glove cuff turns the hand up to the fore-end, the forearm drops steeply to the lower left, and
  // a second sleeve piece (the elbow going out to the side) leaves the frame, so the arm is not one straight post.
  const wrist = [-0.03, -0.034, 0.02], arm = [-0.55, -0.8, 0.34], elbow = [-1, -0.25, 0.3]
  const a1 = add(wrist, arm, 0.1), a2 = add(a1, arm, 0.17)
  return [
    limb(s, a1, arm, 0.17, 0.031),                                                  // forearm, steeply down
    limb(s, a2, elbow, 0.3, 0.033),                                                 // elbow out to the side
    along(c, wrist, arm, 0.1, 0.037),                                                 // dark glove cuff at the wrist
    slab(SKIN, wrist, [-arm[0], -arm[1], -arm[2]], 0.045, 0.026),                    // the bare hand: a plain pinkish square bar, thinner than the sleeve, straight on along the arm, it only touches the fore-end
  ]
}

/** Parts of the support hand on a pistol: the palm round the fist from the left, the origin at the grip point; the
 * forearm goes to the lower left, so the two forearms make a V under the gun. */
export function supportParts(kit) {
  const g = GLOVE[kit] || GLOVE.attack, s = (TAC_KITS[kit] || TAC_KITS.attack).top, c = CUFF[kit] || CUFF.attack
  const wrist = [-0.044, -0.046, 0.05], arm = [-0.85, -0.5, 0.32]
  return [
    limb(s, add(wrist, arm, 0.05), arm, 0.36, 0.037),                                // forearm to the lower left
    ['box', g, [0.013, 0.044, 0.044], [-0.036, -0.004, 0.006], [0.28, 0, 0]],          // palm on the left of the grip
    ['box', g, [0.03, 0.03, 0.011], [-0.008, -0.016, -0.05], [0.28, 0, 0]],            // fingers over the fingers
    ['box', g, [0.008, 0.008, 0.028], [-0.026, 0.03, -0.038], [0, -0.05, 0]],          // thumb forward
    along(c, wrist, arm, 0.07, 0.034),                                                // glove cuff at the wrist
  ]
}

/** Parts of the support hand racking a pistol slide: the origin on the top of the slide near its rear; the palm on the
 * near side, the fingers over the top and down the far side, the forearm down to the lower left (clear of the view). */
export function rackParts(kit) {
  const g = GLOVE[kit] || GLOVE.attack, s = (TAC_KITS[kit] || TAC_KITS.attack).top, c = CUFF[kit] || CUFF.attack
  const wrist = [-0.044, -0.054, 0.024], arm = [-0.42, -0.9, 0.12]
  return [
    limb(s, add(wrist, arm, 0.05), arm, 0.3, 0.039),                                // forearm to the lower left
    ['box', g, [0.012, 0.03, 0.036], [-0.03, -0.014, 0.004], [0, 0, 0.1]],             // palm on the near side
    ['box', g, [0.028, 0.009, 0.03], [-0.004, 0.012, 0.002], [0, 0, 0]],               // fingers over the top
    ['box', g, [0.008, 0.016, 0.028], [0.026, 0.0, 0.002], [0, 0, -0.1]],              // finger tips down the far side
    ['box', g, [0.013, 0.03, 0.034], [-0.044, -0.03, 0.012], [0, 0, 0.35]],            // back of the hand
    along(c, wrist, arm, 0.07, 0.034),                                                // glove cuff at the wrist
  ]
}

const scaled = (parts, u) => parts.map(([sh, col, h, at, r]) => [sh, col, h.map((v) => v * u), at.map((v) => v * u), r])

/** The fore-end under the barrel of a view geometry (mesh units): the lowest point near the barrel at depth z. */
export function foreBottom(geometry, z, k = K) {
  const pos = geometry && geometry.attributes && geometry.attributes.position
  if (!pos) return -0.03 * k
  const idx = geometry.index, n = idx ? idx.count : pos.count, half = 0.025 * k, deep = -0.085 * k
  let low = Infinity
  for (let i = 0; i < n; i++) {
    const v = idx ? idx.getX(i) : i, y = pos.getY(v)
    if (Math.abs(pos.getZ(v) - z) > half || Math.abs(pos.getX(v)) > 0.04 * k || y < deep || y > 0.01 * k) continue
    if (y < low) low = y
  }
  return low === Infinity ? -0.03 * k : low
}

/** Where the left hand is during a reload (share p of the reload, -1: none): weights of fore-end, part, pouch, bolt. */
export function handPath(p) {
  if (!(p >= 0 && p <= 1)) return { part: 0, pouch: 0, bolt: 0 }
  const P = HAND_PATH
  const toPart = smooth(P.grab[0], P.grab[1], p) * (1 - smooth(P.pull, P.pouch, p)) + smooth(P.pouch + 0.02, RELOAD.cues[1][0] - 0.06, p) * (1 - smooth(P.seat, P.bolt[0], p))
  const pouch = smooth(P.pull, P.pouch, p) * (1 - smooth(P.pouch + 0.02, RELOAD.cues[1][0] - 0.06, p))
  const bolt = smooth(P.seat, P.bolt[0], p) * (1 - smooth(P.back[0], P.back[1], p))
  return { part: toPart, pouch, bolt }
}

// Reload path of the support hand on a pistol (share of the reload): off the grip and down to the belt while the old
// magazine drops, up with the new one under the grip, the palm seats it at the grip, the hand racks the slide, back.
export const PISTOL_PATH = { off: [0.08, 0.26], up: [0.38, 0.47], seat: [0.64, 0.7], rack: [0.72, 0.77], back: [0.88, 0.95] }

/** Where the support hand is on a pistol during a reload (share p, -1: none): weights of pouch, magazine and slide. */
export function pistolPath(p) {
  if (!(p >= 0 && p <= 1)) return { pouch: 0, part: 0, rack: 0 }
  const P = PISTOL_PATH
  const pouch = smooth(P.off[0], P.off[1], p) * (1 - smooth(P.up[0], P.up[1], p))
  const part = smooth(P.up[0], P.up[1], p) * (1 - smooth(P.seat[0], P.seat[1], p))
  const rack = smooth(P.rack[0], P.rack[1], p) * (1 - smooth(P.back[0], P.back[1], p))
  return { pouch, part, rack }
}

/** The top of a pistol slide and its rear end (mesh units): the highest point near the grip and the last point above
 * the barrel axis. */
export function slideOf(geometry, k = K) {
  const pos = geometry && geometry.attributes && geometry.attributes.position
  if (!pos) return { top: 0.02 * k, rear: 0.04 * k }
  let top = -Infinity, rear = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    if (Math.abs(x) > 0.03 * k) continue
    if (z > -0.06 * k && z < 0.08 * k && y > top) top = y
    if (y > -0.004 * k && z > rear) rear = z
  }
  return { top: Number.isFinite(top) ? top : 0.02 * k, rear: Number.isFinite(rear) ? rear : 0.04 * k }
}

export function tacHands(L, HAND) {
  const mats = new WeakMap(), geos = new Map()
  let gun = null, right = null, left = null, rack = null, kit = '', model = '', size = 1, fore = null, pistol = false, pump = false
  const slide = new THREE.Vector3()
  const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _o = new THREE.Vector3()
  // The material of the gun without its metal shine: gloves and cloth are matte.
  const cloth = (m) => {
    if (!m || !m.isMaterial) return m
    let c = mats.get(m)
    if (!c) {
      c = m.clone()
      c.onBeforeCompile = m.onBeforeCompile
      if (m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey
      if ('metalness' in c) c.metalness = 0
      if ('roughness' in c) c.roughness = 0.85
      if ('envMapIntensity' in c) c.envMapIntensity = 0.4
      mats.set(m, c)
    }
    return c
  }
  const geo = (key, parts) => {
    let g = geos.get(key)
    if (!g) { g = L.model(parts, { add: false }).geometry; geos.set(key, g) }
    return g
  }
  const mesh = (g) => {
    const m = new THREE.Mesh(g, cloth(gun.mesh.material))
    m.userData.tacHands = true
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = -5
    m.onBeforeRender = gun.mesh.onBeforeRender; m.onAfterRender = gun.mesh.onAfterRender
    gun.mesh.add(m)
    return m
  }
  function clear() {
    if (gun && gun.mesh) for (const ch of [...gun.mesh.children]) if (ch.userData.tacHands) gun.mesh.remove(ch)
    right = left = rack = null
  }
  function build() {
    clear()
    if (!gun || !model) return
    const hold = gunHold(model), u = K / size
    pistol = hold.pistol
    pump = /^Shotgun(?!_Sawed)/.test(model)
    right = mesh(geo('r|' + kit + '|' + hold.up.toFixed(3) + '|' + size, scaled(rightParts(hold.up, kit), u)))
    // long guns (Dima 11.12): only the left arm shows, the right hand and its forearm stay out of the frame
    if (!pistol) right.visible = false
    left = mesh(geo((pistol ? 's|' : 'l|') + kit + '|' + size, scaled(pistol ? supportParts(kit) : leftParts(kit), u)))
    if (pistol) {
      fore = new THREE.Vector3(0, -hold.up * K, 0)
      rack = mesh(geo('k|' + kit + '|' + size, scaled(rackParts(kit), u)))
      rack.visible = false
      // the rack hand pinches the slide 2 cm ahead of its rear end
      const sl = slideOf(gun.mesh.geometry)
      slide.set(0, sl.top, sl.rear - 0.02 * K)
    }
    else {
      const z = -Math.min(0.38, Math.max(0.15, hold.len * 0.55)) * K
      fore = new THREE.Vector3(0, foreBottom(gun.mesh.geometry, z) - 0.002 * K, z)
    }
    left.position.copy(fore)
  }
  // Centre of a reload part (mesh units of the gun).
  function partAt(m, out) {
    if (!m || !m.geometry) return null
    const g = m.geometry
    if (!g.userData.tacCentre) {
      // the part's own triangles (the magazine shares its vertices with the body)
      const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count, c = new THREE.Vector3()
      for (let i = 0; i < n; i++) { const v = idx ? idx.getX(i) : i; c.x += pos.getX(v); c.y += pos.getY(v); c.z += pos.getZ(v) }
      g.userData.tacCentre = n ? c.multiplyScalar(1 / n) : c
    }
    m.updateMatrix()
    return out.copy(g.userData.tacCentre).applyMatrix4(m.matrix)
  }
  // Turns hand mesh m back from the turn of the gun by share k (0: with the gun, 1: in the camera axes), then tips it
  // by rx around its own x.
  function level(m, k, rx) {
    _qi.copy(gun.mesh.quaternion).invert()
    m.quaternion.identity().slerp(_qi, k).multiply(_qx.setFromEuler(_ex.set(rx, 0, 0)))
  }
  // The support hand on a pistol: on the grip, down to the belt, up with the new magazine, seat it, rack the slide.
  function pistolHand(p, R) {
    const w = pistolPath(p), u = K / size
    _v.copy(fore)
    if (w.pouch > 0) _v.lerp(_t.copy(fore).add(_o.set(-0.06 * u, -0.15 * u, 0.06 * u)), w.pouch)
    if (w.part > 0) {
      const m = R && R.code && R.code.visible ? partAt(R.code, _c) : null
      // the palm low on the side of the new magazine (no magazine part: just under the grip)
      _v.lerp(m ? _t.copy(m).add(_o.set(0, -0.025 * u, 0.004 * u)) : _t.copy(fore).add(_o.set(0, -0.06 * u, 0)), w.part)
    }
    if (w.rack > 0) _v.lerp(slide, w.rack)
    left.position.copy(_v)
    // the gun rolls and turns while reloading; the support arm keeps hanging down to the lower left of the view
    const lv = reloadPose(p).w
    level(left, lv, -0.4 * w.pouch)
    level(rack, lv * 0.6, 0)
    const racking = w.rack > 0.5
    left.visible = !racking
    rack.visible = racking
    // the slide goes back under the fingers (the bolt cue of the reload) and springs forward
    const pull = p >= 0 ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (p - RELOAD.cues[2][0] + 0.03) / 0.1)))) : 0
    rack.position.copy(slide).add(_o.set(0, 0, 0.025 * u * pull))
  }
  return {
    // fit(gun, model): hands on this library gun (null or no model: none).
    fit(g, name) {
      if (gun && gun !== g) clear()
      gun = g && g.mesh ? g : null
      model = gun && name ? name : ''
      const st = HAND && HAND.state
      size = st && st.hold && st.hold.size > 0 ? st.hold.size : 1
      build()
    },
    // update(side): kit colours of the side, the material of the gun, the left hand on the reload path.
    update(side) {
      if (!gun || !model || !right) return
      const k = side === 'defend' ? 'defend' : 'attack'
      if (k !== kit) { kit = k; build() }
      if (!right) return
      const mat = cloth(gun.mesh.material)
      if (right.material !== mat) { right.material = mat; left.material = mat; if (rack) rack.material = mat }
      const S = HAND && HAND.state, R = S && S.rl
      const p = gun.rd && gun.rt > 0 ? 1 - gun.rt / gun.rd : -1
      if (pistol) { pistolHand(p, R); return }
      const w = handPath(p)
      _v.copy(fore)
      if (p >= 0 && R) {
        const u = K / size
        const part = R.shell && R.shell.visible ? R.shell : R.mag || R.code
        let target = part ? partAt(part, _c) : null
        if (!target && R.v && R.v.port) target = _c.set(0, R.v.port.y - 0.03 * u, R.v.port.z)
        // the palm just under the centre of the part
        if (target) _v.lerp(_t.copy(target).add(_o.set(0, -0.03 * u, 0.01 * u)), Math.min(1, w.part))
        if (w.pouch > 0) _v.lerp(_t.set(-0.05 * u, -0.3 * u, 0.1 * u), w.pouch)
        // the bolt: a pump gun racks its fore-end back, a rifle the handle on the right
        if (w.bolt > 0) _v.lerp(pump ? _t.copy(fore).add(_o.set(0, 0, PUMP * u)) : _t.set(0.04 * u, 0.01 * u, -0.02 * u), w.bolt)
      }
      left.position.copy(_v)
      left.rotation.set(-0.5 * (w.pouch || 0), 0, 0.35 * w.part)
    },
    get meshes() { return right ? (rack ? [right, left, rack] : [right, left]) : [] },
    // a pistol in the hands (the engine lifts it a little so both hands show)
    get pistol() { return !!right && pistol },
    clear() { clear(); gun = null; model = '' },
  }
}
