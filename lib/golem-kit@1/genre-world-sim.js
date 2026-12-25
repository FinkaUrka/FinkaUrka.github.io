/*
 * genre-world-sim.js: игра движка «3D-мир из-за спины» без вида (genre-world.js рисует, тесты и бот гоняют на node).
 *
 *   const sim = createSim(T, W, { seed })
 *   sim.reset(seed)
 *   const evs = sim.step(dt, inp)   // inp: { mx, mz (направление в мире, длина до 1), run, crouch, jump, act, hit }
 *   sim.S                           // состояние: t, hero, people, items, gi (шаг цели), lives, timeLeft, won, lost, stars
 *   sim.goalNow()                   // { g, n, text, target: [x, z] | null }
 *   sim.near()                      // что рядом для подсказки: { kind: take | drop | talk | use, name } | null
 *   sim.snapshot()                  // состояние для бота, теста и своего кода
 *   sim.act                         // действия своего кода: say, give, spawn, teleport, lives, alarm, win, lose, item
 * События: pick, carry, drop, deliver, talk, use, locked, spotted, caught, lost, aggro, hurt, hit, kill, down, swing,
 * shot, jump, land, goal, sneakFail, life, timeUp, win, lose, say.
 */
import { HERO, PEOPLE, rnd } from './genre-world-data.js'
import { makePeople, stepPerson, move } from './genre-world-ai.js'
import { goalText } from './genre-world-theme.js'

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
const GUN = /gun|pistol|rifle|blaster|ружь|пистол/i

export function createSim(T, W, o = {}) {
  const sim = { T, W, S: null }
  let R = rnd(o.seed || 1), evs = []
  const ev = (e) => { evs.push(e); return e }
  const zoneOf = (id) => {
    const z = T.zones.find((q) => q.id === id)
    if (!z) return null
    const p = W.spots[z.at] || W.spots.drop
    return { id, x: p[0], z: p[1], r: z.r, name: z.name }
  }
  sim.zoneOf = zoneOf

  sim.reset = (seed) => {
    R = rnd(seed || 1)
    const sp = W.spots.spawn
    const hero = {
      x: sp[0], z: sp[1], a: sp[2], y: 0, vy: 0, crouch: false, run: false, moving: false, dx: 0, dz: 0, carry: null, hp: T.hero.hp, hpMax: T.hero.hp,
      inv: {}, keys: new Set(), dmg: 1, gun: T.hero.gun ? { ...T.hero.gun } : null, swingT: 0, hurtT: 0, hidden: false, respawnT: 0, speed: 0,
    }
    const people = makePeople(T, W, R)
    // Предметы по точкам мира: ноша дальше от зоны доставки, ключи и сундуки подальше от входа.
    const spots = W.spots.items.slice()
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]] }
    const items = []
    let uid = 1
    const drop = W.spots.drop
    for (const d of T.items) {
      for (let k = 0; k < d.count; k++) {
        let best = 0
        if (d.kind === 'carry' || d.kind === 'drag' || d.kind === 'key' || d.kind === 'use' || d.kind === 'find') {
          let bs = -1
          for (let i = 0; i < Math.min(spots.length, 12); i++) { const s = spots[i], v = Math.hypot(s[0] - drop[0], s[1] - drop[1]) + Math.hypot(s[0] - sp[0], s[1] - sp[1]) * 0.5; if (v > bs) { bs = v; best = i } }
        }
        const p = spots.splice(best, 1)[0] || W.near(drop[0] + R() * 8 - 4, drop[1] + R() * 8 - 4)
        items.push({ uid: uid++, id: d.id, def: d, x: p[0], z: p[1], y: 0, a: R() * 6.28, state: 'ground' })
      }
    }
    sim.S = {
      t: 0, hero, people, items, gi: 0, gT: 0, sneakOk: true, gStart: [sp[0], sp[1]], lives: T.lives, livesLost: 0, timeLeft: T.timer || 0,
      won: false, lost: false, stars: 0, score: 0, collected: {}, delivered: {}, kills: {}, talked: new Set(), used: new Set(), found: new Set(), spotted: 0, alarm: 0, uidNext: uid,
      dialog: null, endWhy: '',
    }
    evs = []
    return sim.S
  }

  // ---------- цели ----------
  sim.goalNow = () => {
    const S = sim.S, g = T.goals[S.gi]
    if (!g) return { g: null, n: 0, text: '', target: null }
    const n = progress(g)
    return { g, n, text: goalText(T, g, g.type === 'survive' ? S.gT : n), target: targetOf(g) }
  }
  function progress(g) {
    const S = sim.S
    switch (g.type) {
      case 'collect': return Math.min(g.count, S.collected[g.item] || 0)
      case 'deliver': return Math.min(g.count, S.delivered[g.item] || 0)
      case 'defeat': return Math.min(g.count, S.kills[g.who] || 0)
      case 'talk': return S.talked.has(g.who) ? 1 : 0
      case 'use': return S.used.has(g.item) ? 1 : 0
      case 'find': return S.found.has(g.item) ? 1 : 0
      case 'survive': return S.gT
      default: return 0
    }
  }
  const nearestItem = (id, from) => { let b = null, bd = 1e9; for (const it of sim.S.items) if (it.id === id && it.state === 'ground') { const d = Math.hypot(it.x - from.x, it.z - from.z); if (d < bd) { bd = d; b = it } } return b }
  const personOf = (id, from) => { let b = null, bd = 1e9; for (const p of sim.S.people) if (p.id === id && p.state !== 'dead') { const d = Math.hypot(p.x - from.x, p.z - from.z); if (d < bd) { bd = d; b = p } } return b }
  function targetOf(g) {
    const H = sim.S.hero
    switch (g.type) {
      case 'collect': case 'find': case 'use': { const it = nearestItem(g.item, H); return it ? [it.x, it.z] : null }
      case 'deliver': {
        if (H.carry && H.carry.id === g.item) { const z = zoneOf(g.to); if (z) return [z.x, z.z]; const p = personOf(g.to, H); return p ? [p.x, p.z] : null }
        const it = nearestItem(g.item, H); return it ? [it.x, it.z] : null
      }
      case 'talk': case 'defeat': { const p = personOf(g.who, H); return p ? [p.x, p.z] : null }
      case 'sneak': case 'exit': { const z = zoneOf(g.zone || 'exit'); return z ? [z.x, z.z] : null }
      default: return null
    }
  }
  sim.targetOf = targetOf
  function checkGoal() {
    const S = sim.S, g = T.goals[S.gi]
    if (!g || S.won || S.lost) return
    let done = false
    const H = S.hero
    if (g.type === 'sneak' || g.type === 'exit') { const z = zoneOf(g.zone || 'exit'); done = z && Math.hypot(H.x - z.x, H.z - z.z) < z.r && (g.type === 'exit' || S.sneakOk) }
    else if (g.type === 'survive') done = S.gT >= g.time
    else done = progress(g) >= (g.type === 'talk' || g.type === 'use' || g.type === 'find' ? 1 : g.count)
    if (!done) return
    ev({ type: 'goal', i: S.gi, g })
    S.gi++; S.gT = 0; S.sneakOk = true; S.gStart = [H.x, H.z]
    S.score += 100
    if (S.gi >= T.goals.length) finish(true, 'goals')
  }
  function finish(won, why) {
    const S = sim.S
    if (S.won || S.lost) return
    S.won = won; S.lost = !won; S.endWhy = why
    S.stars = !won ? 0 : S.livesLost === 0 && (!T.timer || S.timeLeft > T.timer * 0.25) ? 3 : S.livesLost <= 1 ? 2 : 1
    S.score += won ? S.stars * 100 + Math.round(S.timeLeft) : 0
    ev({ type: won ? 'win' : 'lose', why })
  }

  // ---------- жизни ----------
  function loseLife(why) {
    const S = sim.S, H = S.hero
    if (S.won || S.lost || H.respawnT > 0) return
    S.lives--; S.livesLost++
    ev({ type: 'life', why, lives: S.lives })
    if (H.carry) dropCarry(true)
    if (S.lives <= 0) { finish(false, why); return }
    H.respawnT = 1.2
  }
  function respawn() {
    const S = sim.S, H = S.hero, sp = W.spots.spawn
    H.x = sp[0]; H.z = sp[1]; H.a = sp[2]; H.hp = H.hpMax; H.y = 0; H.vy = 0
    for (const p of S.people) if (p.role === 'patrol' || p.role === 'chase' || p.role === 'enemy') { p.sus = 0; if (p.state === 'alert' || p.state === 'search') { p.state = 'walk'; p.path = null } }
    S.alarm = 0
    ev({ type: 'respawn' })
  }

  // ---------- предметы и действия ----------
  const lockedBy = (it) => T.items.find((k) => k.kind === 'key' && k.opens === it.id)
  function dropCarry(silent) {
    const H = sim.S.hero, it = H.carry
    if (!it) return
    const n = W.near(H.x + Math.cos(H.a) * 0.9, H.z + Math.sin(H.a) * 0.9, 3)
    it.x = n[0]; it.z = n[1]; it.state = 'ground'; H.carry = null
    if (!silent) ev({ type: 'drop', it })
  }
  function deliverAt(it, to) {
    const S = sim.S
    it.state = 'done'; S.hero.carry = null
    const z = zoneOf(to)
    if (z) { const k = S.delivered[it.id] || 0; it.x = z.x + Math.cos(k * 2.1) * Math.min(z.r - 0.6, 0.8 + k * 0.35); it.z = z.z + Math.sin(k * 2.1) * Math.min(z.r - 0.6, 0.8 + k * 0.35) }
    S.delivered[it.id] = (S.delivered[it.id] || 0) + 1
    S.score += 25
    ev({ type: 'deliver', it, to })
  }
  // Куда доставлять эту ношу: цель доставки этого предмета (шаг цепочки) или поле to предмета.
  const deliverTo = (it) => { const g = T.goals.find((q) => q.type === 'deliver' && q.item === it.id); return g ? g.to : it.def.to || 'drop' }
  function atTarget(it) {
    const to = deliverTo(it), H = sim.S.hero
    if (!to) return false
    const z = zoneOf(to)
    if (z) return Math.hypot(H.x - z.x, H.z - z.z) < z.r
    const p = personOf(to, H)
    return p && Math.hypot(H.x - p.x, H.z - p.z) < 2.2
  }
  function pick(it) {
    const S = sim.S, H = S.hero, k = it.def.kind
    if (k === 'carry' || k === 'drag') { if (H.carry) dropCarry(); it.state = 'held'; H.carry = it; ev({ type: 'carry', it }); return }
    if (k === 'use') {
      const key = lockedBy(it)
      if (key && !H.keys.has(key.id)) { ev({ type: 'locked', it }); return }
      it.state = 'used'; S.used.add(it.id); S.score += 20
      ev({ type: 'use', it })
      if (it.def.gives) give(it.def.gives, 1, it.x + 1, it.z)
      return
    }
    it.state = 'gone'
    S.collected[it.id] = (S.collected[it.id] || 0) + 1
    if (k === 'key') H.keys.add(it.id)
    if (k === 'find') S.found.add(it.id)
    if (k === 'weapon') { if (GUN.test(it.def.model + ' ' + it.def.name)) H.gun = { name: it.def.name, ammo: 30, damage: 1 }; else H.dmg = 2 }
    S.score += 10
    ev({ type: 'pick', it })
  }
  function give(id, n, x, z) {
    const d = T.items.find((q) => q.id === id)
    if (!d) return
    const S = sim.S
    for (let k = 0; k < n; k++) { const p = W.near(x + k * 0.7, z); S.items.push({ uid: S.uidNext++, id, def: d, x: p[0], z: p[1], y: 0, a: 0, state: 'ground' }) }
  }
  // Что рядом с героем: подсказка экрана и действие по E.
  sim.near = () => {
    const S = sim.S, H = S.hero
    if (S.won || S.lost) return null
    if (H.carry) return { kind: atTarget(H.carry) ? 'deliver' : 'drop', name: H.carry.def.name }
    let best = null, bd = 2.3
    for (const p of S.people) {
      if (p.state === 'dead' || p.state === 'down' || p.role === 'enemy' || (p.state === 'alert')) continue
      if (!(p.def.lines.length || p.role === 'quest' || p.role === 'talk')) continue
      const d = Math.hypot(p.x - H.x, p.z - H.z)
      if (d < bd) { bd = d; best = { kind: 'talk', name: p.def.name, p } }
    }
    for (const it of S.items) {
      if (it.state !== 'ground' || !['carry', 'drag', 'use', 'weapon'].includes(it.def.kind)) continue
      const d = Math.hypot(it.x - H.x, it.z - H.z)
      if (d < Math.min(bd, 1.9)) { bd = d; best = { kind: it.def.kind === 'use' ? 'use' : 'take', name: it.def.name, it } }
    }
    return best
  }
  function action() {
    const S = sim.S, H = S.hero, n = sim.near()
    if (!n) return
    if (n.kind === 'deliver') { deliverAt(H.carry, deliverTo(H.carry)); return }
    if (n.kind === 'drop') { dropCarry(); return }
    if (n.kind === 'talk') {
      const p = n.p, lines = p.def.lines.length ? p.def.lines : ['…']
      p.line = lines[p.talkI % lines.length]; p.talkI++; p.lineT = 4; p.talking = 2.5
      S.dialog = { who: p.def.name, text: p.line, t: 4, uid: p.uid }
      if (!S.talked.has(p.id)) S.score += 15
      S.talked.add(p.id)
      ev({ type: 'talk', p, line: p.line })
      return
    }
    pick(n.it)
  }
  function strike() {
    const S = sim.S, H = S.hero
    if (H.swingT > 0) return
    H.swingT = 0.5
    if (H.gun && H.gun.ammo > 0) {
      H.gun.ammo--
      let best = null, bk = 1e9
      for (const p of S.people) {
        if (p.state === 'dead' || !(p.role === 'enemy' || p.role === 'patrol' || p.role === 'chase')) continue
        const dx = p.x - H.x, dz = p.z - H.z, d = Math.hypot(dx, dz), da = Math.abs(wrap(Math.atan2(dz, dx) - H.a))
        if (d > 24 || da > 0.4 || !W.sees(H.x, H.z, p.x, p.z)) continue
        if (da * d + d * 0.1 < bk) { bk = da * d + d * 0.1; best = p }
      }
      ev({ type: 'shot', p: best })
      if (best) damage(best, H.gun.damage)
      return
    }
    ev({ type: 'swing' })
    for (const p of S.people) {
      if (p.state === 'dead' || p.role === 'follow') continue
      const dx = p.x - H.x, dz = p.z - H.z, d = Math.hypot(dx, dz)
      if (d > 1.8 || Math.abs(wrap(Math.atan2(dz, dx) - H.a)) > 1.1) continue
      damage(p, H.dmg, dx / (d || 1), dz / (d || 1))
    }
  }
  function damage(p, dmg, nx = 0, nz = 0) {
    const S = sim.S
    move(p, nx * 0.8, nz * 0.8, W)
    if (p.role === 'enemy') {
      p.hp -= dmg
      ev({ type: 'hit', p })
      p.state = 'alert'; p.seenT = 0
      if (p.hp <= 0) { p.state = 'dead'; p.deadT = 0; S.kills[p.id] = (S.kills[p.id] || 0) + 1; S.score += 30; ev({ type: 'kill', p }) }
      return
    }
    // Не враг: сбит с ног (охранник со спины без тревоги — надолго).
    const quiet = (p.role === 'patrol' || p.role === 'chase') && p.state !== 'alert'
    p.hp -= dmg
    if (p.hp <= 0 && (p.role === 'patrol' || p.role === 'chase')) { S.kills[p.id] = (S.kills[p.id] || 0) + 1; p.hp = p.def.hp }
    p.state = 'down'; p.downT = quiet ? 9 : 3; p.sus = 0; p.talking = 0
    ev({ type: 'down', p })
  }

  // ---------- шаг ----------
  const night = T.world.time === 'night' ? 0.72 : T.world.time === 'dusk' ? 0.88 : 1
  const fog = T.world.weather === 'fog' ? 0.72 : T.world.weather === 'rain' || T.world.weather === 'snow' ? 0.88 : 1
  sim.sightK = (p) => { const H = sim.S.hero; return night * fog * T.alarm.sight * (H.crouch ? 0.55 : 1) * (p && p.state === 'alert' ? 1.4 : 1) }
  sim.step = (dt, inp = {}) => {
    const S = sim.S
    if (!S) sim.reset(1)
    evs = []
    dt = Math.min(0.1, dt)
    if (S.won || S.lost) return evs
    S.t += dt; S.gT += dt
    const H = S.hero
    if (S.dialog && (S.dialog.t -= dt) <= 0) S.dialog = null
    if (T.timer) { S.timeLeft = Math.max(0, S.timeLeft - dt); if (S.timeLeft <= 0) { ev({ type: 'timeUp' }); finish(false, 'time'); return evs } }
    if (S.sneakT > 0 && (S.sneakT -= dt) <= 0) sim.restartSneak()
    if (H.respawnT > 0) { H.respawnT -= dt; H.moving = false; if (H.respawnT <= 0) respawn() }
    else {
      // Движение героя.
      const drag = H.carry && H.carry.def.kind === 'drag'
      H.crouch = !!inp.crouch && (solid ? H.ground : H.y <= 0)
      H.run = !!inp.run && !H.crouch && !drag
      const m = Math.min(1, Math.hypot(inp.mx || 0, inp.mz || 0))
      const sp = (H.crouch ? HERO.crouch : H.run ? HERO.run : HERO.walk) * T.hero.speed * (H.carry ? (drag ? HERO.drag : HERO.carry) : 1)
      H.moving = m > 0.12
      if (solid) stepSolid(H, inp, m, sp, drag, dt)
      else if (H.moving) {
        const dx = inp.mx / m, dz = inp.mz / m
        H.dx = dx; H.dz = dz
        const px = H.x, pz = H.z
        H.x += dx * sp * m * dt; H.z += dz * sp * m * dt
        pushOut(H)
        H.speed = Math.hypot(H.x - px, H.z - pz) / dt
        H.a = wrap(H.a + wrap(Math.atan2(dz, dx) - H.a) * Math.min(1, dt * 12))
      } else H.speed = 0
      if (!solid && inp.jump && H.y <= 0 && !drag) { H.vy = HERO.jump; ev({ type: 'jump' }) }
      if (!solid && (H.y > 0 || H.vy > 0)) { H.y += H.vy * dt; H.vy -= HERO.gravity * dt; if (H.y <= 0) { H.y = 0; H.vy = 0; ev({ type: 'land' }) } }
      // Укрытие: присел в кусте.
      H.hidden = H.crouch && W.spots.hides.some((h) => Math.hypot(H.x - h.x, H.z - h.z) < h.r)
      if (inp.act) action()
      if (inp.hit) strike()
      // Касанием: собрать, ключ, найти; ноша в зону — сама.
      for (const it of S.items) if (it.state === 'ground' && (it.def.kind === 'collect' || it.def.kind === 'key' || it.def.kind === 'find') && Math.hypot(it.x - H.x, it.z - H.z) < 1.15) pick(it)
      if (H.carry && atTarget(H.carry)) deliverAt(H.carry, deliverTo(H.carry))
      if (H.carry) { const b = H.carry, back = b.def.kind === 'drag' ? -1.1 : 0.55; b.x = H.x + Math.cos(H.a) * back; b.z = H.z + Math.sin(H.a) * back; b.a = H.a }
    }
    H.swingT -= dt; H.hurtT -= dt
    // Жители.
    const ctx = { S, W, T, hero: H, ev: onPerson, sight: sim.sightK, R, safe: S.t < 3 ? [H.x, H.z] : W.spots.spawn }
    let alarm = 0
    for (const p of S.people) { stepPerson(p, dt, ctx); if (p.role === 'patrol' || p.role === 'chase') alarm = Math.max(alarm, p.state === 'alert' ? 1 : p.sus) }
    S.alarm = alarm
    // Жители не стоят друг в друге.
    for (let i = 0; i < S.people.length; i++) for (let j = i + 1; j < S.people.length; j++) {
      const a = S.people[i], b = S.people[j]
      if (a.state === 'dead' || b.state === 'dead') continue
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
      if (d > 0 && d < 0.7) { const k = (0.7 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k }
    }
    // Павшие враги уходят; на шаге «продержись» враги возвращаются.
    const g = T.goals[S.gi]
    for (const p of S.people) if (p.role === 'enemy' && p.state === 'dead' && p.deadT > 6 && g && g.type === 'survive') { const sp = W.spots.enemies[Math.floor(R() * W.spots.enemies.length)]; p.x = sp[0]; p.z = sp[1]; p.hp = p.def.hp; p.state = 'idle'; p.deadT = 0 }
    checkGoal()
    return evs
  }
  function onPerson(e) {
    const S = sim.S, H = S.hero
    if (e.type === 'spotted') {
      S.spotted++
      ev(e)
      const g = T.goals[S.gi]
      if (g && g.type === 'sneak' && S.sneakOk) { S.sneakOk = false; S.sneakT = 1.3; ev({ type: 'sneakFail' }); return }
      if (T.alarm.mode === 'lose') finish(false, 'spotted')
      else if (T.alarm.mode === 'penalty') loseLife('spotted')
      return
    }
    if (e.type === 'caught') { ev(e); loseLife('caught'); return }
    if (e.type === 'hurt') {
      if (H.respawnT > 0 || H.hurtT > 0) return
      H.hp -= e.dmg; H.hurtT = 0.6
      const dx = H.x - e.p.x, dz = H.z - e.p.z, d = Math.hypot(dx, dz) || 1
      H.x += dx / d * 0.7; H.z += dz / d * 0.7; pushOut(H)
      ev(e)
      if (H.hp <= 0) loseLife('hurt')
      return
    }
    ev(e)
  }
  // Шаг «проберись незамеченным»: замечен — начать шаг заново с его начала.
  sim.restartSneak = () => { const S = sim.S, H = S.hero; H.x = S.gStart[0]; H.z = S.gStart[1]; S.sneakOk = true; for (const p of S.people) if (p.state === 'alert') { p.state = 'walk'; p.sus = 0 } }
  // Настоящая геометрия (genre-world-solid.js -> setSolid): капсула героя по твёрдому мира своей высоты; null — как раньше.
  let solid = o.solid || null
  sim.setSolid = (s) => { solid = s || null; if (sim.S) { sim.S.hero.ground = true; sim.S.hero.vx = sim.S.hero.vz = 0 } }
  Object.defineProperty(sim, 'solid', { get: () => solid })
  function stepSolid(H, inp, m, sp, drag, dt) {
    const px = H.x, pz = H.z
    if (H.moving) {
      const dx = inp.mx / m, dz = inp.mz / m
      H.dx = dx; H.dz = dz
      H.vx = dx * sp * m; H.vz = dz * sp * m
      H.a = wrap(H.a + wrap(Math.atan2(dz, dx) - H.a) * Math.min(1, dt * 12))
    } else { H.vx = 0; H.vz = 0 }
    if (inp.jump && H.ground !== false && !drag) { H.vy = HERO.jump; H.ground = false; ev({ type: 'jump' }) }
    const was = H.ground !== false
    solid.move(H, dt, { r: HERO.r, h: H.crouch ? 1.1 : 1.75, grav: HERO.gravity })
    // Вода: как раньше, кругом по краю.
    for (const w of W.water) { const dx = H.x - w.x, dz = H.z - w.z, d = Math.hypot(dx, dz) || 1e-3, rr = w.r * 0.92 + HERO.r; if (d < rr) { H.x = w.x + dx / d * rr; H.z = w.z + dz / d * rr } }
    if (H.ground && !was) ev({ type: 'land' })
    H.speed = H.moving ? Math.hypot(H.x - px, H.z - pz) / dt : 0
  }
  function pushOut(H) {
    const r = HERO.r
    for (const s of W.solidAt(H.x, H.z, r)) {
      if (H.y > 0.15 && s.h < H.y + 0.2) continue
      if (s.r != null) { const dx = H.x - s.x, dz = H.z - s.z, d = Math.hypot(dx, dz) || 1e-3, pen = s.r + r - d; if (pen > 0) { H.x += dx / d * pen; H.z += dz / d * pen } }
      else { const ox = s.hw + r - Math.abs(H.x - s.x), oz = s.hd + r - Math.abs(H.z - s.z); if (ox > 0 && oz > 0) { if (ox < oz) H.x += Math.sign(H.x - s.x || 1) * ox; else H.z += Math.sign(H.z - s.z || 1) * oz } }
    }
    for (const w of W.water) { const dx = H.x - w.x, dz = H.z - w.z, d = Math.hypot(dx, dz) || 1e-3, rr = w.r * 0.92 + r; if (d < rr) { H.x = w.x + dx / d * rr; H.z = w.z + dz / d * rr } }
  }

  // ---------- снимок и действия своего кода ----------
  sim.snapshot = () => {
    const S = sim.S, H = S.hero, gn = sim.goalNow()
    return {
      t: S.t, won: S.won, lost: S.lost, stars: S.stars, score: S.score, lives: S.lives, hp: H.hp, timeLeft: S.timeLeft, alarm: S.alarm, spotted: S.spotted,
      goal: S.gi, goals: T.goals.length, goalType: gn.g ? gn.g.type : null, goalText: gn.text, target: gn.target,
      hero: { x: H.x, z: H.z, a: H.a, carry: H.carry ? H.carry.id : null, crouch: H.crouch, hidden: H.hidden, run: H.run },
      people: S.people.map((p) => ({ uid: p.uid, id: p.id, role: p.role, x: p.x, z: p.z, a: p.a, state: p.state, sus: p.sus, hp: p.hp })),
      items: S.items.filter((i) => i.state === 'ground').map((i) => ({ uid: i.uid, id: i.id, kind: i.def.kind, x: i.x, z: i.z })),
      collected: { ...S.collected }, delivered: { ...S.delivered }, kills: { ...S.kills },
    }
  }
  sim.act = {
    say: (text) => ev({ type: 'say', text: String(text || '').slice(0, 160) }),
    give: (id, n = 1) => { const H = sim.S.hero; give(id, n, H.x + 1, H.z) },
    item: (id, x, z) => give(id, 1, x, z),
    teleport: (x, z) => { const n = W.near(x, z); sim.S.hero.x = n[0]; sim.S.hero.z = n[1] },
    lives: (n) => { sim.S.lives = Math.max(0, Math.min(99, sim.S.lives + n)); if (sim.S.lives <= 0) finish(false, 'lives') },
    heal: (n) => { const H = sim.S.hero; H.hp = Math.min(H.hpMax, H.hp + n) },
    alarm: (who) => { for (const p of sim.S.people) if ((p.role === 'patrol' || p.role === 'chase') && (!who || p.id === who)) { p.sus = 1 } },
    calm: () => { for (const p of sim.S.people) { p.sus = 0; if (p.state === 'alert') p.state = 'walk' } },
    time: (sec) => { sim.S.timeLeft = Math.max(0, sim.S.timeLeft + sec) },
    nextGoal: () => { const S = sim.S; ev({ type: 'goal', i: S.gi, g: T.goals[S.gi] }); S.gi++; S.gT = 0; if (S.gi >= T.goals.length) finish(true, 'goals') },
    win: () => finish(true, 'code'), lose: () => finish(false, 'code'),
  }
  sim.finish = finish
  sim.reset(o.seed || 1)
  return sim
}

/** Жители, что считаются стражей (полоса тревоги над головой). */
export const isWatcher = (p) => p.role === 'patrol' || p.role === 'chase'
export { PEOPLE }
