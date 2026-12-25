/*
 * genre-fps-tac-knife.js: the knife in the hand of the hero of the tactical match (key 3, Dima 11.12: the knife and the
 * pistol are always at hand). Drawn by code: a gloved right hand in the sleeve of the side, a steel blade with a dark
 * handle and a guard, a thin forearm from the lower right. Like the guns it hangs on the camera.
 *
 *   const k = tacKnife(THREE, camera, kit)       // kit: 'attack' | 'defend'
 *   k.update(dt, { on, down, speed, bob })       // on: the knife is chosen, down: the gun is lowered (the knife may rise)
 *   k.swing()                                    // a slash (the sim event 'knife')
 *   k.shown                                      // the knife is in the view now
 */
import { TAC_KITS } from './genre-fps-tac-figure.js'

const GLOVE = { attack: '#5e5040', defend: '#41464e' }
const SWING = 0.34, RISE = 7

export function tacKnife(THREE, camera, kit) {
  const k = TAC_KITS[kit] || TAC_KITS.attack
  const mat = (color, metal = 0, rough = 0.7) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, flatShading: true })
  const steel = mat('#cdd3da', 0.7, 0.35), edge = mat('#eef1f4', 0.8, 0.25), dark = mat('#26282d', 0.1, 0.8), glove = mat(GLOVE[kit] || GLOVE.attack, 0, 0.9), sleeve = mat(k.top, 0, 0.9)
  const rig = new THREE.Group(), blade = new THREE.Group()
  const box = (g, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m)
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = -4
    g.add(o)
    return o
  }
  // the knife points forward (-z), the edge down; almost no hand: a short glove over the rear of the handle, no forearm
  box(blade, steel, 0.008, 0.044, 0.22, 0, 0.002, -0.17)           // the blade
  box(blade, edge, 0.003, 0.01, 0.22, 0, -0.022, -0.17)            // the sharp edge
  box(blade, steel, 0.008, 0.026, 0.04, 0, 0.008, -0.295, 0.35)    // the point
  box(blade, dark, 0.009, 0.012, 0.2, 0, 0.026, -0.16)             // the spine
  box(blade, dark, 0.016, 0.056, 0.012, 0, 0, -0.04)               // the guard
  box(blade, dark, 0.022, 0.03, 0.12, 0, 0, 0.02)                  // the handle
  box(blade, glove, 0.034, 0.036, 0.05, 0, 0, 0.05)                // the glove over the rear of the handle, a small fist
  rig.add(blade)
  rig.position.set(0.17, -0.15, -0.36)
  rig.rotation.set(0.3, 0.3, 0.15)
  rig.visible = false
  camera.add(rig)
  const state = { up: 0, t: -1, bobT: 0 }
  return {
    get shown() { return rig.visible },
    swing() { state.t = 0 },
    update(dt, o) {
      const want = o.on && o.down ? 1 : 0
      state.up += (want - state.up) * Math.min(1, dt * RISE)
      rig.visible = state.up > 0.02
      if (!rig.visible) return
      state.bobT += dt * (1 + 1.6 * Math.min(1, (o.speed || 0) / 5))
      const walk = Math.min(1, (o.speed || 0) / 5), bx = Math.sin(o.bob || state.bobT * 5) * 0.006 * walk, by = Math.abs(Math.cos(o.bob || state.bobT * 5)) * 0.006 * walk
      let sx = 0, sy = 0, sz = 0, rx = 0, ry = 0, rz = 0
      if (state.t >= 0) {
        state.t += dt
        const u = Math.min(1, state.t / SWING), s = Math.sin(u * Math.PI), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)
        // a slash from the lower right across to the upper left and back
        sx = -0.22 * s; sy = 0.1 * s; sz = -0.05 * s
        rx = 0.5 * s; ry = 0.9 * (e < 0.5 ? e : 1 - e) * 2 - 0.1; rz = -0.9 * s
        if (u >= 1) state.t = -1
      }
      rig.position.set(0.17 + bx + sx, -0.15 + by + sy - (1 - state.up) * 0.35, -0.36 + sz)
      rig.rotation.set(0.3 + rx, 0.3 + ry, 0.15 + rz)
    },
  }
}
