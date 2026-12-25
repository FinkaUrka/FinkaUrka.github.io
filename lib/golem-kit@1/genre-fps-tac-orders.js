/*
 * genre-fps-tac-orders.js: how a bot of the tactical mode carries out its order. No three, no DOM.
 *
 *   e.order = { kind, x, z, r, yaw, crouch, quiet, sure }   // written by the team brain (genre-fps-tac-brain.js)
 *   orderStep(e, dt, C, K) -> true when the order moved the bot this step (genre-fps-ai.js think then returns)
 *   leash(e, dt, C, K)     -> true when a fighter that lost its target stays inside its order (genre-fps-tactics.js)
 *
 * Kinds: move (walk to the point; an enemy in sight: fight from the nearest cover; lost for LOST seconds: walk on),
 * hold (stay within r of the post, look along yaw, crouch behind cover; in a fight the post is not left),
 * push (as move, and a lost target is not waited for), plant and defuse (walk to the point and hold the action:
 * e.act, no shooting while holding; an enemy close in sight breaks it unless order.sure), retreat (walk away, the
 * fight only when the enemy is in sight), follow (as move: the brain keeps the point next to the hero).
 * The main rule: an alerted bot does not run across the map after the place where it saw the enemy. It fights
 * inside the order and goes back to it.
 */
// LOST: seconds without the enemy in sight after which the alert ends; NEAR: an enemy this close breaks an action.
export const LOST = 2.5, NEAR = 14
// RUN: a calm walk to a point farther than RUN_FAR metres goes at a run (a walk across the big map took 25..35 s).
export const RUN = 1.5, RUN_FAR = 10
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)

function calm(e) { e.alert = false; e.st = 'idle'; e.cover = null; e.crouch = false; e.peeks = 0; e.fled = false }

export function orderStep(e, dt, C, K) {
  const o = e.order
  if (!o) return false
  const S = C.S, d = Math.hypot(o.x - e.x, o.z - e.z), job = o.kind === 'plant' || o.kind === 'defuse'
  if (e.alert && !e.vis && e.lost > LOST && e.st !== 'aim') calm(e)
  if (job && d <= (o.r || 0.9)) {
    const F = e.tg, near = e.vis && F && Math.hypot(F.x - e.x, F.z - e.z) < NEAR
    if (!near || o.sure) { K.brake(e, dt); e.act = o.kind; e.crouch = true; if (e.st === 'aim' || e.st === 'cover') e.st = 'hunt'; e.cover = null; return true }
  }
  e.act = ''
  if (e.alert) {
    // a must-do walk goes on while nobody is in sight
    if ((job || o.kind === 'retreat') && !e.vis) { e.crouch = false; e.cover = null; if (e.st === 'cover') e.st = 'hunt'; K.steer(e, o.x, o.z, dt, C, 1); return true }
    // a post is not left in a fight: back inside the radius, the face stays on the enemy
    if (o.kind === 'hold' && d > (o.r || 2.5) + 1.5 && e.st !== 'aim') { e.crouch = false; e.cover = null; if (e.st === 'cover') e.st = 'hunt'; K.steer(e, o.x, o.z, dt, C, 1, e.vis); return true }
    return false
  }
  if (d > (o.r || 1)) {
    e.crouch = false
    K.steer(e, o.x, o.z, dt, C, o.quiet ? 0.55 : d > RUN_FAR ? RUN : d > 3 ? 1 : 0.7)
    return true
  }
  K.brake(e, dt)
  e.crouch = !!o.crouch
  // on the spot: toward the last sound, else along the given direction with a slow sweep
  if (e.hearT > S.t) e.face = yawTo(e.hx - e.x, e.hz - e.z)
  else if (o.yaw !== undefined) { if (e.t <= 0) { e.t = 1.4 + C.R() * 2; e.lk = (C.R() - 0.5) * 0.9 } e.face = o.yaw + (e.lk || 0) }
  else if (e.t <= 0) { e.t = 2 + C.R() * 2; e.face += (C.R() - 0.5) * 1.6 }
  return true
}

// A fighter in a fight has no enemy in sight: no chase of the last seen place across the map.
export function leash(e, dt, C, K) {
  const o = e.order
  if (!o) return false
  const d = Math.hypot(o.x - e.x, o.z - e.z)
  if (o.kind === 'hold') {
    if (d > (o.r || 2.5)) K.steer(e, o.x, o.z, dt, C, 1)
    else { K.brake(e, dt); e.face = yawTo(e.lx - e.x, e.lz - e.z); e.crouch = !!o.crouch && e.lost > 0.8 }
    return true
  }
  if (o.kind === 'push' || o.kind === 'retreat') { if (d > (o.r || 1)) K.steer(e, o.x, o.z, dt, C, 1); else { K.brake(e, dt); e.face = yawTo(e.lx - e.x, e.lz - e.z) } return true }
  // move, follow, plant, defuse: watch the place for a moment, then go on by the order (orderStep ends the alert)
  if (e.lost > 1.2 && d > (o.r || 1)) K.steer(e, o.x, o.z, dt, C, 0.7)
  else { K.brake(e, dt); e.face = yawTo(e.lx - e.x, e.lz - e.z) }
  return true
}
