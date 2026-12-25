/*
 * genre-fps-tac-knife-sim.js: the keys and the knife of the hero of the tactical match (Dima 11.12: the pistol and the
 * knife are always at hand, 1 the main gun, 2 the pistol, 3 the knife). The view of the knife is genre-fps-tac-knife.js.
 *
 *   tacKeys(guns, gunOf, inp, H)   -> the gun id to take for the number keys (or undefined); sets H.knife
 *   makeStab({ S, cast, eye, dirOf, damage, emit })   -> stab(): a short ray of the aim line, damage like a shot
 *   KNIFE                          damage, head multiplier, reach (m), time between swings (s)
 */
import { ZONE_DMG, headMul } from './genre-fps-zones.js'

export const KNIFE = { dmg: 45, head: 1.5, range: 2.4, rate: 0.55 }

// A number key gives 0 (main), 1 (pistol); the knife comes as inp.knife. A gun key (the pistol may be id 0) or Q puts the knife away; the right button stabs too, it has no aim with a knife.
export function tacKeys(guns, gunOf, inp, H) {
  let slot = inp.slot
  if (typeof slot === 'number') {
    const pistol = guns.list.find((id) => (gunOf(id) || {}).cls === 'pistol'), main = guns.list.find((id) => (gunOf(id) || {}).cls !== 'pistol')
    slot = slot === 0 ? main || pistol : slot === 1 ? pistol : undefined
  }
  if (inp.knife) H.knife = true
  else if (typeof slot === 'number' || inp.next) H.knife = false
  return slot
}

export function makeStab({ S, cast, eye, dirOf, damage, emit }) {
  return function stab() {
    const H = S().hero, o = [H.x, eye(), H.z], d = dirOf(H.yaw, H.pitch), c = cast(o, d, KNIFE.range, 0)
    let hit = false
    for (const h of c.hits) {
      if (h.barrel || !h.e) continue
      hit = true
      const dmg = KNIFE.dmg * (h.zone ? (h.head ? headMul(KNIFE.head) : ZONE_DMG[h.zone]) : h.head ? KNIFE.head : 1)
      damage(h.e, dmg, h.head, [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t], d, h.zone || '')
    }
    if (hit) S().hits++
    else if (c.kind === 'wall' || c.kind === 'crate') emit('impact', { at: [o[0] + d[0] * c.end, o[1] + d[1] * c.end, o[2] + d[2] * c.end], n: c.n, kind: c.kind })
    emit('knife', { hit })
    H.calm = 0
  }
}

// A bot that opens fire after a pause of more than 1.2 s (a new meeting) first aims for 0.18-0.26 s (Dima 11.12: they turn and
// shoot at once). Returns true while the shot must wait.
export function aimHold(e, t, rnd) {
  if (t - (e.lastFire === undefined ? -9 : e.lastFire) > 1.2) {
    if (!(e.aimUntil > t)) e.aimUntil = t + 0.18 + ((e.id || 0) % 3) * 0.04
    if (t < e.aimUntil) return true
  }
  e.lastFire = t
  return false
}
