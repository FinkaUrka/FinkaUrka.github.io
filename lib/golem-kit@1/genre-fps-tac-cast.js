/*
 * genre-fps-tac-cast.js: the fighters of the tactical match wear the soldier of genre-fps-tac-figure.js and carry the
 * library gun of their weapon (look3d-guns.js), the same figure and guns as the lobby.
 *
 *   const cast = humanCast(L, { ...base, ...(T.tac ? TAC_CAST : {}) })
 *   const tac = T.tac ? tacCast(L, T, sim, cast) : null
 *   actor opts: tacFigureOn(T, look) ? tacActorOpts() : old opts
 *   every frame, per unit: tac.dress(o, e, ally); after cast.update(dt): tac.draw()
 *
 * The kit follows the side: the allies wear the kit of the hero's side, the enemies the other one (the halves swap
 * at the side change); the team colour is the mark (armband, patch, helmet stripe). The generic gear of the people
 * (look3d-human-gear.js) is hidden: every person of the match carries a library gun, one instanced mesh per model.
 */
import * as THREE from 'three'
import { gunsOf } from './look3d-guns.js'
import { gunFor, gunMode } from './genre-guns.js'
import { TAC_BODIES, TAC_PERSON, tacDress, gunHold, heldGun, holdFore } from './genre-fps-tac-figure.js'

const K = 25 // mesh units of look3d-guns.js per metre
const CAP = 16 // guns of one model at once (5 v 5 and the bodies that still lie)

// The skeleton and bodies of the cast in a tactical match (humanCast options).
export const TAC_CAST = { style: 'real', bodies: TAC_BODIES }

// The soldier replaces the stock fighter of the theme (no look, a soldier or armour); an own look of a theme stays.
export const tacFigureOn = (T, look) => !!(T && T.tac) && (!look || !look.kind || look.kind === 'armored' || look.kind === 'soldier')

// Options of an actor in the soldier body (genre-humans.js actor opts).
export const tacActorOpts = () => ({ ...TAC_PERSON, bottom: 'pants', backpack: false })

// The side of the hero: the tactical match says it (it swaps at half time), the team fight keeps the lobby pick.
export function heroSide(T, sim) {
  try {
    const s = sim && sim.team && typeof sim.team.snap === 'function' ? sim.team.snap() : null
    if (s && (s.side === 'attack' || s.side === 'defend')) return s.side
  } catch (_) {}
  return T && T.tac && T.tac.side === 'defend' ? 'defend' : 'attack'
}

// The kit a unit wears: an ally the hero's side, an enemy the other side.
export const kitOf = (side, ally) => (ally ? side : side === 'defend' ? 'attack' : 'defend')

export function tacCast(L, T, sim, cast) {
  const hand = gunsOf(L), on = gunMode()
  const US = (T.teams && T.teams.us && T.teams.us.color) || '#3b82f6'
  const THEM = (T.teams && T.teams.them && T.teams.them.color) || '#ef4444'
  const group = new THREE.Group()
  group.name = 'tac-fighter-guns'
  if (L.scene) L.scene.add(group)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.38 })
  const sets = new Map(), asked = new Set(), units = new Set(), _m = new THREE.Matrix4()

  function setOf(model) {
    if (!model) return null
    if (!hand.ready(model)) {
      if (!asked.has(model) && typeof hand.preload === 'function') { asked.add(model); try { hand.preload([model]) } catch (_) {} }
      return null
    }
    let s = sets.get(model)
    if (s) return s
    const v = hand.view(model)
    if (!v || !v.geometry) return null
    const im = new THREE.InstancedMesh(v.geometry, mat, CAP)
    im.name = 'tac-gun-' + model
    im.frustumCulled = false
    im.castShadow = true
    im.count = 0
    group.add(im)
    s = { im, n: 0 }
    sets.set(model, s)
    return s
  }

  return {
    group,
    // Kit by side and the gun of the weapon (cheap: work only when the side or the weapon changes).
    dress(o, e, ally) {
      const p = o && o.person, H = cast && cast.humans
      if (!p || !H || !o.userData.tac) return
      units.add(o)
      const kit = kitOf(heroSide(T, sim), ally), key = kit + (ally ? '|us' : '|them')
      if (o.userData.kit !== key) { tacDress(H, p, kit, ally ? US : THEM); o.userData.kit = key }
      const g = e && e.gun
      if (g && o.userData.gunDef !== g) {
        o.userData.gunDef = g
        const pick = gunFor(g, T.era, on)
        o.userData.gunModel = pick ? pick.model : ''
        const hold = gunHold(pick && pick.model)
        o.userData.hold = hold
        p.hold = hold.pistol ? 'pistol' : 'rifle'
        holdFore(p, hold)
      }
    },
    // The guns in the hands, after the people moved (cast.update).
    draw() {
      if (cast && cast.humans && cast.humans.gear && cast.humans.gear.group) cast.humans.gear.group.visible = false
      for (const s of sets.values()) s.n = 0
      for (const o of units) {
        const p = o.person
        if (!p || !p.visible || !o.userData.gunModel) continue
        const s = setOf(o.userData.gunModel)
        if (!s || s.n >= CAP) continue
        heldGun(p, o.userData.hold, K, _m)
        s.im.setMatrixAt(s.n++, _m)
      }
      for (const s of sets.values()) { s.im.count = s.n; s.im.instanceMatrix.needsUpdate = true }
    },
    forget(o) { units.delete(o) },
  }
}
