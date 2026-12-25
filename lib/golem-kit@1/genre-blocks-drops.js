/*
 * genre-blocks-drops.js: dropped items of the block world engine (genre-blocks.js). No three, no DOM: the same code
 * runs in the browser and in node tests (tests/golemBlocksFeel.test.mjs).
 *
 *   const drops = makeDrops(T, sim, { touch })
 *   drops.spawn(key, n, x, y, z, { own })   // a body pops out of the point; own: the hero earned it himself
 *   drops.step(dt)                           // fall, rest, float, merge, fly to the hero, get picked up
 *   drops.list                               // live bodies { id, k, n, x, y, z, vx, vy, vz, t, own, rest, pull }
 *   drops.near() -> { k, x, y, z, d } | null // the nearest body that is not flying to the hero yet
 *
 * The rule the player feels: what he broke or hunted himself flies into the backpack after a short pop, from up
 * to DROP.pull blocks. A body that is not his own lies and waits for the hero to come within DROP.magnet; with a
 * full backpack every body waits. Events `pickup` and the goal count happen at the moment of the pickup. Bodies
 * are not saved.
 */
import { GRAV } from './genre-blocks-data.js'
import { rng } from './genre-blocks-gen.js'

export const DROP = { cap: 48, wait: 0.35, magnet: 2.6, magnetTouch: 3.2, pull: 6.5, pullAfter: 0.45, take: 0.55, speed: 9, life: 240, merge: 0.9, half: 0.125 }

const CHEST = 0.9, FULL_EVERY = 3, FULL_NEAR = 1.5, MERGE_EVERY = 0.25
const r2 = (v) => Math.round(v * 100) / 100 + 0

export function makeDrops(T, sim, opt = {}) {
  const list = []
  const magnet = opt.touch ? DROP.magnetTouch : DROP.magnet
  let uid = 1, R = rng(1), fullT = -99, mergeT = 0, clock = 0

  function clear() { list.length = 0; uid = 1; fullT = -99; mergeT = 0; clock = 0; R = rng(T.seed * 13 + 7) }

  // The nearest body of the same kind within r, or null.
  function sameNear(d, r, restOnly) {
    let best = null, bd = r * r
    for (const o of list) {
      if (o === d || o.k !== d.k || o.pull || (restOnly && !o.rest)) continue
      const q = (o.x - d.x) ** 2 + (o.y - d.y) ** 2 + (o.z - d.z) ** 2
      if (q < bd) { bd = q; best = o }
    }
    return best
  }
  function remove(d) { const i = list.indexOf(d); if (i >= 0) list.splice(i, 1) }

  function spawn(key, n, x, y, z, o = {}) {
    if (!key || !(n > 0)) return null
    const H = sim.S.hero
    let a = R() * 6.283
    if (o.own) { const dx = H.x - x, dz = H.z - z; if (dx * dx + dz * dz > 0.04) a = Math.atan2(dz, dx) + (R() - 0.5) * 1.6 }
    const d = { id: uid++, k: key, n, x, y, z, vx: Math.cos(a), vy: 3.6 + R() * 1.2, vz: Math.sin(a), t: 0, own: !!o.own, rest: false, pull: false, sp: 0 }
    if (list.length >= DROP.cap) {
      // Over the cap: join the nearest body of the same kind, else the oldest one goes.
      const to = sameNear(d, 64, false)
      if (to) { to.n += n; to.own = to.own || d.own; return to }
      list.shift()
    }
    list.push(d)
    return d
  }

  function fall(d, dt, W) {
    const h = DROP.half
    const cx = Math.floor(d.x), cz = Math.floor(d.z)
    // A block was put over the body: it pops up.
    if (W.solid(cx, Math.floor(d.y), cz)) { d.y = Math.floor(d.y) + 1 + h; d.vy = 0; d.rest = false; return }
    const wet = W.liquid(cx, Math.floor(d.y), cz)
    if (d.rest) {
      if (wet || !W.solid(cx, Math.floor(d.y - h - 0.02), cz)) d.rest = false
      else return
    }
    if (wet) { const t = Math.min(1, 4 * dt); d.vy += (1.2 - d.vy) * t; d.vx -= d.vx * t; d.vz -= d.vz * t }
    else d.vy -= GRAV * 0.8 * T.world.gravity * dt
    if (d.vy < -30) d.vy = -30
    const nx = d.x + d.vx * dt
    if (W.solid(Math.floor(nx + Math.sign(d.vx) * h), Math.floor(d.y), cz)) d.vx = -d.vx * 0.25
    else d.x = nx
    const nz = d.z + d.vz * dt
    if (W.solid(Math.floor(d.x), Math.floor(d.y), Math.floor(nz + Math.sign(d.vz) * h))) d.vz = -d.vz * 0.25
    else d.z = nz
    const ny = d.y + d.vy * dt, fx = Math.floor(d.x), fz = Math.floor(d.z)
    if (d.vy <= 0 && W.solid(fx, Math.floor(ny - h), fz)) {
      d.y = Math.floor(ny - h) + 1 + h
      if (d.vy < -2.5) { d.vy = -d.vy * 0.25; d.vx *= 0.6; d.vz *= 0.6 }
      else { d.vy = 0; d.vx = 0; d.vz = 0; d.rest = true }
    } else if (d.vy > 0 && W.solid(fx, Math.floor(ny + h), fz)) d.vy = 0
    else d.y = ny
  }

  function pickup(d) {
    const fit = Math.min(d.n, sim.room(d.k))
    if (fit <= 0) { d.pull = false; return }
    sim.give(d.k, fit)
    sim.emit('pickup', { key: d.k, n: fit, x: r2(d.x), y: r2(d.y), z: r2(d.z) })
    sim.goal.got(d.k, fit)
    d.n -= fit
    if (d.n <= 0) remove(d)
    else { d.pull = false; d.vx = d.vy = d.vz = 0 }
  }

  function step(dt) {
    if (!list.length) return
    const S = sim.S, W = sim.world, H = S.hero, alive = !S.lost
    const hx = H.x, hy = H.y + CHEST, hz = H.z
    clock += dt
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i]
      d.t += dt
      if (d.t > DROP.life || d.y < -4) { list.splice(i, 1); continue }
      const dx = hx - d.x, dy = hy - d.y, dz = hz - d.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const reach = d.own && d.t >= DROP.pullAfter ? DROP.pull : d.t >= DROP.wait ? magnet : 0
      if (alive && dist < reach) {
        if (sim.room(d.k) > 0) { if (!d.pull) { d.pull = true; d.rest = false; d.sp = 3 } }
        else {
          d.pull = false
          if (dist < FULL_NEAR && clock - fullT >= FULL_EVERY) { fullT = clock; sim.emit('full', { key: d.k }) }
        }
      } else d.pull = false
      if (!d.pull) { fall(d, dt, W); continue }
      if (dist < DROP.take) { pickup(d); continue }
      // Flies straight to the chest, through blocks: the hero never loses what is already his.
      d.sp = Math.min(DROP.speed, d.sp + 30 * dt)
      const k = Math.min(1, d.sp * dt / dist)
      d.x += dx * k; d.y += dy * k; d.z += dz * k
      d.vx = d.vy = d.vz = 0
      if (dist * (1 - k) < DROP.take) pickup(d)
    }
    if ((mergeT -= dt) > 0) return
    mergeT = MERGE_EVERY
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i]
      if (!d.rest || d.pull) continue
      const to = sameNear(d, DROP.merge, true)
      if (!to) continue
      to.n += d.n; to.own = to.own || d.own; to.t = Math.min(to.t, d.t)
      list.splice(i, 1)
    }
  }

  function near() {
    const H = sim.S.hero
    let best = null, bd = Infinity
    for (const d of list) {
      if (d.pull) continue
      const q = Math.hypot(d.x - H.x, d.y - H.y - CHEST, d.z - H.z)
      if (q < bd) { bd = q; best = d }
    }
    return best ? { k: best.k, x: r2(best.x), y: r2(best.y), z: r2(best.z), d: r2(bd) } : null
  }

  clear()
  return { list, spawn, step, clear, near }
}
