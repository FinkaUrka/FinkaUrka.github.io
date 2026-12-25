/*
 * genre-world-bot.js: бот-проверщик движка «3D-мир из-за спины»: проходит цепочку целей темы. Без three и DOM:
 * тест гоняет его на node (sim.step), в браузере genre-world.js превращает решение в клавиши (как у игрока).
 *
 *   const bot = makeBot(sim)
 *   const inp = bot.decide(dt)   // { mx, mz, run, crouch, act, hit, jump } — направление в мире
 *
 * Скрытность: путь по сетке с ценой клеток в конусе обзора стражи (обходит взгляды), рядом со стражей присел,
 * следующая клетка под взглядом — ждёт. Враги рядом — бьёт. Ноша не та — кладёт. Застрял — шаг в сторону.
 */
import { PEOPLE } from './genre-world-data.js'
import { isWatcher } from './genre-world-sim.js'

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

export function makeBot(sim) {
  const { W, T } = sim
  let path = null, pi = 0, planT = 0, planTo = null, stuckT = 0, lastX = 0, lastZ = 0, side = 0, sideT = 0, waitT = 0, actT = 0, hitT = 0
  // Клетка под взглядом стражи (с запасом): цена для пути и повод подождать.
  const watched = (x, z, S, pad = 1.15) => {
    for (const p of S.people) {
      if (!isWatcher(p) || p.state === 'down' || p.state === 'dead' || p.state === 'alert') continue
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), range = PEOPLE.sight * p.def.sight * sim.sightK(p) / (S.hero.crouch ? 0.55 : 1) * 0.55 * pad
      if (d < 2.2) return 2
      if (d < range && Math.abs(wrap(Math.atan2(dz, dx) - p.a)) < PEOPLE.cone * 1.25 && W.sees(p.x, p.z, x, z)) return 1
    }
    return 0
  }
  // Сетка опасности на план пути: клетки под взглядом стражи (с запасом) дороже; считается раз на план.
  let danger = null
  function dangerGrid(S) {
    const N = W.N, H = W.half
    if (!danger) danger = new Float32Array(N * N)
    danger.fill(0)
    for (const p of S.people) {
      if (!isWatcher(p) || p.state === 'down' || p.state === 'dead' || p.state === 'alert') continue
      const range = PEOPLE.sight * p.def.sight * sim.sightK(p) / (S.hero.crouch ? 0.55 : 1) * 0.55 * 1.3
      const i0 = Math.max(1, Math.floor(p.x - range + H)), i1 = Math.min(N - 2, Math.floor(p.x + range + H)), j0 = Math.max(1, Math.floor(p.z - range + H)), j1 = Math.min(N - 2, Math.floor(p.z + range + H))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i - H + 0.5, z = j - H + 0.5, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz)
        if (d < 2.2) { danger[j * N + i] += 50; continue }
        if (d < range && Math.abs(wrap(Math.atan2(dz, dx) - p.a)) < PEOPLE.cone * 1.25 && W.sees(p.x, p.z, x, z)) danger[j * N + i] += 25
      }
    }
    return danger
  }
  function decide(dt) {
    const S = sim.S, H = S.hero, out = { mx: 0, mz: 0, run: false, crouch: false, act: false, hit: false, jump: false }
    if (S.won || S.lost || H.respawnT > 0) return out
    actT -= dt; hitT -= dt; planT -= dt
    const gn = sim.goalNow(), g = gn.g
    let target = gn.target
    // Враг рядом: бить (и на шаге «победи» идти к нему).
    let foe = null, fd = 1e9
    for (const p of S.people) if (p.role === 'enemy' && p.state !== 'dead') { const d = Math.hypot(p.x - H.x, p.z - H.z); if (d < fd) { fd = d; foe = p } }
    if (foe && (fd < 2.4 || (g && g.type === 'defeat' && foe.id === g.who) || (g && g.type === 'survive' && fd < 9))) {
      if (fd < 1.7 || (H.gun && H.gun.ammo > 0 && fd < 16)) {
        const da = wrap(Math.atan2(foe.z - H.z, foe.x - H.x) - H.a)
        if (Math.abs(da) > 0.3) { out.mx = Math.cos(H.a + da) * 0.2; out.mz = Math.sin(H.a + da) * 0.2 }
        if (hitT <= 0 && Math.abs(da) < 0.5) { out.hit = true; hitT = 0.35 }
        return out
      }
      if (g && (g.type === 'defeat' || g.type === 'survive')) target = [foe.x, foe.z]
    }
    if (!target) { // «продержись» без врагов рядом: стоять в укрытии у входа
      const h = W.spots.hides[0]
      target = h ? [h.x, h.z] : W.spots.spawn
    }
    // Ноша не для этой цели — положить.
    if (H.carry && !(g && g.type === 'deliver' && g.item === H.carry.id) && actT <= 0) { out.act = true; actT = 0.5; return out }
    // Действие рядом с целью: взять ношу, открыть, поговорить.
    const n = sim.near()
    if (n && actT <= 0 && g) {
      const want = (n.kind === 'take' && g.type === 'deliver' && n.it.id === g.item && !H.carry) || (n.kind === 'take' && n.it.def.kind === 'weapon') || (n.kind === 'use' && n.it.id === g.item) || (n.kind === 'talk' && g.type === 'talk' && n.p.id === g.who) || n.kind === 'deliver'
      if (want) { out.act = true; actT = 0.6; return out }
    }
    // Стража рядом: присесть; бег — только когда стражи нет вблизи.
    let watchNear = 1e9, chased = false
    for (const p of S.people) if (isWatcher(p) && p.state !== 'down') { const d = Math.hypot(p.x - H.x, p.z - H.z); watchNear = Math.min(watchNear, d); if (p.state === 'alert') chased = true }
    const sneaky = !chased && watchNear < 15
    // Путь: заново раз в 0,5 с или при новой цели; около стражи с ценой клеток под её взглядом.
    const far = !planTo || Math.hypot(planTo[0] - target[0], planTo[1] - target[1]) > 1
    if (!path || planT <= 0 || far) {
      path = W.path(H.x, H.z, target[0], target[1], sneaky ? dangerGrid(S) : null) || [target]
      pi = 0; planT = sneaky ? 0.4 : 1.2; planTo = target
    }
    while (pi < path.length - 1 && Math.hypot(path[pi][0] - H.x, path[pi][1] - H.z) < 0.6) pi++
    const w = path[pi] || target
    let dx = w[0] - H.x, dz = w[1] - H.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) return out
    dx /= d; dz /= d
    // Следующий шаг под взглядом: подождать (до 3 с), присев.
    if (sneaky && watched(H.x + dx * 1.2, H.z + dz * 1.2, S, 1) && !watched(H.x, H.z, S, 1) && waitT < 3) { waitT += dt; out.crouch = true; return out }
    if (!watched(H.x + dx * 1.2, H.z + dz * 1.2, S, 1)) waitT = Math.max(0, waitT - dt * 2)
    // Застрял: шаг в сторону.
    const moved = Math.hypot(H.x - lastX, H.z - lastZ)
    lastX = H.x; lastZ = H.z
    stuckT = moved < 0.3 * dt ? stuckT + dt : Math.max(0, stuckT - dt)
    if (stuckT > 1.2) { side = Math.random() < 0.5 ? 1 : -1; sideT = 0.6; stuckT = 0; path = null }
    if (sideT > 0) { sideT -= dt; const a = Math.atan2(dz, dx) + side * 1.3; dx = Math.cos(a); dz = Math.sin(a) }
    out.mx = dx; out.mz = dz
    out.crouch = sneaky && watchNear < 13
    out.run = !sneaky && !out.crouch
    return out
  }
  return { decide, reset() { path = null; waitT = 0; stuckT = 0 } }
}

/** Прогон без браузера: бот играет тему до конца. -> { won, lost, t, stars, spotted, goal } */
export function runBot(sim, { seconds = 600, dt = 1 / 30, seed } = {}) {
  if (seed != null) sim.reset(seed)
  const bot = makeBot(sim)
  for (let t = 0; t < seconds; t += dt) {
    sim.step(dt, bot.decide(dt))
    if (sim.S.won || sim.S.lost) break
  }
  const S = sim.S
  return { won: S.won, lost: S.lost, t: Math.round(S.t), stars: S.stars, spotted: S.spotted, goal: S.gi, lives: S.lives, why: S.endWhy }
}
