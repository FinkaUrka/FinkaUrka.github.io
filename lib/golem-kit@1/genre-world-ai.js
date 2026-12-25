/*
 * genre-world-ai.js: жители мира движка «3D-мир из-за спины» (genre-world-sim.js). Без three и DOM.
 *
 *   const P = makePeople(T, W, R)          // список жителей по теме: роли, места, маршруты
 *   stepPerson(p, dt, ctx)                 // шаг одного: ctx { S, W, T, hero, ev(e), sight(p) }
 *   visionOf(p, hero, W, k)                // { d, inCone, clear, sees, rate } — видит ли героя
 *
 * Роли: walk (гуляет по точкам), stand (стоит), group (кучка, лицом друг к другу), patrol (маршрут с остановками,
 * конус обзора, тревога), chase (гонится, если увидит), flee (убегает от героя), follow (спутник), quest и talk
 * (стоят у места задания и говорят), enemy (нападает, урон по сердцам героя).
 * Состояния: idle, walk, wait, alert (заметил, гонится), search (потерял, ищет), flee, down (сбит с ног), dead.
 */
import { PEOPLE } from './genre-world-data.js'

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
let RND = Math.random
const BEASTS = /^(Wolf|Zombie|Skeleton|Ghost|Goblin|Orc|Spider|Bat|Demon|Yeti|Giant|Rat|Alien|Robot|Dragon|Mushnub|Pink_Slime|Green_Blob)/

export function makePeople(T, W, R) {
  const S = W.spots, out = []
  let uid = 1
  const pickFrom = (list, used) => { for (let k = 0; k < 30; k++) { const p = list[Math.floor(R() * list.length)]; if (p && !used.has(p)) { used.add(p); return p } } return list[Math.floor(R() * list.length)] || S.center }
  const used = new Set(), spot = (at) => (at && S[at] && !Array.isArray(S[at][0]) ? S[at] : null)
  let route = 0, group = 0, quest = 0, enemy = 0
  for (const d of T.people) {
    const g = d.role === 'group' ? S.groups[group++ % S.groups.length] : null
    for (let k = 0; k < d.count; k++) {
      let home
      if (spot(d.at)) home = W.near(spot(d.at)[0] + (k ? (R() - 0.5) * 4 : 0), spot(d.at)[1] + (k ? (R() - 0.5) * 4 : 0))
      else if (d.role === 'quest' || d.role === 'talk') home = quest++ ? W.near(S.quest[0] + (R() - 0.5) * 10, S.quest[1] + (R() - 0.5) * 10) : S.quest
      else if (d.role === 'group') { const a = k / d.count * 6.283; home = W.near(g[0] + Math.cos(a) * 1.1, g[1] + Math.sin(a) * 1.1, 2) }
      else if (d.role === 'enemy' || d.role === 'chase') home = S.enemies[enemy++ % S.enemies.length]
      else if (d.role === 'follow') home = W.near(S.spawn[0] + 1.6, S.spawn[1] + 1)
      else if (d.role === 'patrol') home = null
      else home = pickFrom(d.role === 'stand' ? S.stands : S.items, used)
      const p = {
        uid: uid++, id: d.id, def: d, role: d.role, beast: BEASTS.test(d.model), x: 0, z: 0, a: R() * 6.28, v: 0, state: 'idle', wait: R() * 3,
        hp: d.hp, sus: 0, path: null, pi: 0, pathT: 0, seenT: 0, last: null, cool: 0, strikeT: 0, downT: 0, talkI: 0, line: '', lineT: 0, route: null, ri: 0, look0: 0,
      }
      if (d.role === 'patrol') {
        const r = S.routes[route++ % S.routes.length]
        p.route = r; p.ri = Math.floor(R() * r.length) % r.length; home = r[p.ri]
      }
      if (d.role === 'group') p.a = Math.atan2(g[1] - home[1], g[0] - home[0]), p.center = g
      p.home = home; p.x = home[0]; p.z = home[1]
      out.push(p)
    }
  }
  return out
}

/** Видит ли житель героя: расстояние, конус, прямая видимость; k — множитель дальности (ночь, туман, присед, тема). */
export function visionOf(p, hero, W, k) {
  const dx = hero.x - p.x, dz = hero.z - p.z, d = Math.hypot(dx, dz)
  const range = PEOPLE.sight * p.def.sight * k
  const inCone = Math.abs(wrap(Math.atan2(dz, dx) - p.a)) < PEOPLE.cone * (p.state === 'alert' ? 1.6 : 1)
  const near = d < range
  const clear = near && W.sees(p.x, p.z, hero.x, hero.z)
  const heard = d < PEOPLE.hear * (hero.run && hero.moving ? 2 : hero.crouch || !hero.moving ? 0 : 1) && clear
  const sees = !hero.hidden && clear && (inCone || heard)
  return { d, inCone, clear, sees, range, rate: sees ? (inCone ? 0.55 + 2.2 * (1 - d / range) : 1.1) : 0 }
}

// Идти к точке (по пути сетки, если прямо нельзя); speed м/с. -> true, если дошёл.
function goTo(p, tx, tz, speed, dt, W, refresh = 1.2) {
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz)
  if (d < 0.35) { p.v = 0; p.path = null; return true }
  p.pathT -= dt
  if (!p.path || p.pathT <= 0 || (p.goal && Math.hypot(p.goal[0] - tx, p.goal[1] - tz) > 1.5)) {
    p.path = W.path(p.x, p.z, tx, tz); p.pi = 0; p.pathT = refresh; p.goal = [tx, tz]
    if (!p.path) { p.path = [[tx, tz]] }
  }
  let w = p.path[p.pi] || [tx, tz]
  if (Math.hypot(w[0] - p.x, w[1] - p.z) < 0.45 && p.pi < p.path.length - 1) { p.pi++; w = p.path[p.pi] }
  const wx = w[0] - p.x, wz = w[1] - p.z, wd = Math.hypot(wx, wz) || 1
  const step = Math.min(wd, speed * dt)
  move(p, wx / wd * step, wz / wd * step, W)
  turn(p, Math.atan2(wz, wx), dt, 7)
  p.v = speed
  return false
}
// Шаг с выталкиванием из твёрдого (жители не проходят сквозь дома).
export function move(p, mx, mz, W) {
  p.x += mx; p.z += mz
  for (const s of W.solidAt(p.x, p.z, PEOPLE.r)) {
    if (s.r != null) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-3, pen = s.r + PEOPLE.r - d; if (pen > 0) { p.x += dx / d * pen; p.z += dz / d * pen } }
    else {
      const ox = s.hw + PEOPLE.r - Math.abs(p.x - s.x), oz = s.hd + PEOPLE.r - Math.abs(p.z - s.z)
      if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(p.x - s.x || 1) * ox; else p.z += Math.sign(p.z - s.z || 1) * oz }
    }
  }
  for (const w of W.water) { const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz) || 1e-3, r = w.r * 0.92 + PEOPLE.r; if (d < r) { p.x = w.x + dx / d * r; p.z = w.z + dz / d * r } }
}
const turn = (p, a, dt, k = 6) => { p.a = wrap(p.a + wrap(a - p.a) * Math.min(1, dt * k)) }

export function stepPerson(p, dt, ctx) {
  const { S, W, T, hero, ev } = ctx
  p.cool -= dt; p.lineT -= dt
  if (p.state === 'dead') { p.v = 0; p.deadT = (p.deadT || 0) + dt; return }
  if (p.state === 'down') { p.v = 0; if ((p.downT -= dt) <= 0) { p.state = 'idle'; p.sus = 0; ev({ type: 'up', p }) } return }
  if (p.talking > 0) { p.talking -= dt; p.v = 0; turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt); return }
  const dHero = Math.hypot(hero.x - p.x, hero.z - p.z)
  const alive = !S.won && !S.lost && !hero.respawnT
  const R = RND = ctx.R || Math.random
  switch (p.role) {
    case 'patrol': case 'chase': {
      const vis = visionOf(p, hero, W, ctx.sight(p))
      p.vis = vis
      if (p.state !== 'alert') {
        const safe = ctx.safe && Math.hypot(hero.x - ctx.safe[0], hero.z - ctx.safe[1]) < 6
        if (vis.sees && alive && !safe) p.sus = Math.min(1, p.sus + vis.rate * dt * (p.role === 'chase' ? 1.6 : 1))
        else p.sus = Math.max(0, p.sus - dt * 0.35)
        if (p.sus > 0.35 && vis.sees) turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 3)
        if (p.sus >= 1) { p.state = 'alert'; p.seenT = 0; p.last = [hero.x, hero.z]; ev({ type: 'spotted', p }) }
      }
      if (p.state === 'alert') {
        if (vis.sees) { p.seenT = 0; p.last = [hero.x, hero.z] } else p.seenT += dt
        if (T.alarm.mode !== 'chase' && p.role === 'patrol') { p.state = 'wait'; p.wait = 2; p.sus = 0.6; break }
        if (p.seenT > 4 || !alive) { p.state = 'search'; p.wait = 3; ev({ type: 'lost', p }); break }
        goTo(p, p.last[0], p.last[1], PEOPLE.chase * p.def.speed, dt, W, 0.4)
        if (dHero < 1.05 && alive) { ev({ type: 'caught', p }); p.state = 'wait'; p.wait = 2.5; p.sus = 0 }
        break
      }
      if (p.state === 'search') {
        if (goTo(p, p.last[0], p.last[1], PEOPLE.walk * 1.4, dt, W)) { p.a += dt * 1.8; if ((p.wait -= dt) <= 0) { p.state = 'walk'; p.sus = 0.3 } }
        break
      }
      if (p.role === 'chase') { wander(p, dt, W, S, 0.8); break }
      // Обход маршрута: точка, остановка с осмотром, следующая.
      if (p.state === 'wait') {
        p.v = 0; p.wait -= dt
        p.a = p.look0 + Math.sin(p.wait * 1.6) * 0.9
        if (p.wait <= 0) { p.state = 'walk'; p.ri = (p.ri + 1) % p.route.length }
      } else {
        const w = p.route[p.ri]
        if (goTo(p, w[0], w[1], PEOPLE.patrol * p.def.speed, dt, W)) { p.state = 'wait'; p.wait = 1.4 + R() * 1.6; p.look0 = p.a }
      }
      break
    }
    case 'enemy': {
      const vis = visionOf(p, hero, W, ctx.sight(p) * 1.1)
      if (p.strikeT > 0) { p.strikeT -= dt; p.v = 0; turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 8); if (p.strikeT <= 0 && dHero < 1.9 && alive) ev({ type: 'hurt', p, dmg: p.def.damage }); break }
      if (alive && (vis.sees || (p.state === 'alert' && p.seenT < 5))) {
        if (p.state !== 'alert') { p.state = 'alert'; ev({ type: 'aggro', p }) }
        p.seenT = vis.sees ? 0 : p.seenT + dt
        if (dHero < 1.45) { p.v = 0; turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 8); if (p.cool <= 0) { p.cool = 1.4; p.strikeT = 0.45; ev({ type: 'swingE', p }) } }
        else goTo(p, hero.x, hero.z, PEOPLE.enemy * p.def.speed, dt, W, 0.5)
      } else { if (p.state === 'alert') p.state = 'idle'; wander(p, dt, W, S, 0.6, 9) }
      break
    }
    case 'flee': {
      if (dHero < 7 && alive) {
        const ax = p.x - hero.x, az = p.z - hero.z, d = Math.hypot(ax, az) || 1
        const tx = p.x + ax / d * 5, tz = p.z + az / d * 5
        if (W.blocked(tx, tz)) { p.path = null; const side = W.near(tx, tz, 5); goTo(p, side[0], side[1], PEOPLE.flee * p.def.speed, dt, W, 0.4) } else goTo(p, tx, tz, PEOPLE.flee * p.def.speed, dt, W, 0.4)
        p.state = 'flee'
      } else wander(p, dt, W, S, 0.7)
      break
    }
    case 'follow': {
      if (dHero > 25) { const n = W.near(hero.x + 1, hero.z + 1); p.x = n[0]; p.z = n[1] }
      if (dHero > 2.6) goTo(p, hero.x, hero.z, dHero > 6 ? PEOPLE.follow * 1.3 : PEOPLE.follow, dt, W, 0.5)
      else { p.v = 0; turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 3) }
      break
    }
    case 'group': { p.v = 0; turn(p, Math.atan2(p.center[1] - p.z, p.center[0] - p.x), dt, 2); if (dHero < 3) turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 2); break }
    case 'quest': case 'talk': case 'stand': {
      if (Math.hypot(p.x - p.home[0], p.z - p.home[1]) > 0.6) goTo(p, p.home[0], p.home[1], PEOPLE.walk, dt, W)
      else { p.v = 0; if (dHero < 5) turn(p, Math.atan2(hero.z - p.z, hero.x - p.x), dt, 3) }
      break
    }
    default: wander(p, dt, W, S, 1)
  }
}

// Прогулка: точка из мест мира не дальше far метров от дома, пауза, следующая.
function wander(p, dt, W, S, k = 1, far = 22) {
  if (p.state === 'wait' || p.state === 'idle') {
    p.v = 0
    if ((p.wait -= dt) > 0) return
    const list = S.items.concat(S.stands)
    let t = null
    for (let i = 0; i < 8 && !t; i++) { const c = list[Math.floor(RND() * list.length)]; if (c && Math.hypot(c[0] - p.home[0], c[1] - p.home[1]) < far) t = c }
    p.dest = t || p.home; p.state = 'walk'; p.path = null
    return
  }
  if (!p.dest) p.dest = p.home
  if (goTo(p, p.dest[0], p.dest[1], PEOPLE.walk * k * p.def.speed, dt, W, 3)) { p.state = 'wait'; p.wait = 1.5 + RND() * 4 }
}
