/*
 * genre-flight-sim.js: игра движка полётов genre-flight.js без three и DOM (тесты на голом node).
 *
 * Модель полёта аркадная, но честная: тяга задаёт скорость, подъёмная сила от скорости (ниже скорости сваливания
 * машина проседает и опускает нос), пикирование разгоняет, горка тормозит, резкий рывок ручки съедает скорость,
 * крен сам заворачивает (координированный вираж), форсаж греет двигатель. Вертолёт висит и ходит боком,
 * звездолёт без сваливания и тяжести, дракон машет крыльями (та же модель, свой вид). Земля и вода: разбился;
 * полоса и палуба с выпущенным шасси: посадка. Предупреждение «вверх», если до земли меньше 4 с.
 *
 *   const sim = createFlight(T, W, { seed })   // T: normalizeTheme, W: makeLand(T)
 *   const ev = sim.step(dt, inp)                // inp: { aim, pitch, roll, yaw, thrUp, thrSet, boost, fire, missile, flare, bomb, gear, fwd, strafe, lift }
 *   sim.S, sim.player, sim.events, sim.snapshot(), sim.focus(name), sim.focusNames, sim.reset(seed), sim.ext
 *
 * Цели (T.goal.type): dogfight, team (team-match.js и team-respawn.js), escort, strike, race, free, carrier.
 */
import { SPEC, DIFF, clamp, lerp, smooth, add, sub, mul, dot, norm, len, dist, madd, qMul, qAxis, qNorm, qRot, qConj, qEuler, qLook, fwdOf, upOf, rightOf, steerTo, yawOf, pitchOf, wrap } from './genre-flight-math.js'
import { makeCombat } from './genre-flight-combat.js'
import { airBrain } from './genre-flight-bot.js'
import { rngOf } from './genre-flight-land.js'
import { makeMatch } from './team-match.js'
import { makeRespawn } from './team-respawn.js'

const COUNT = 3
const CLEAR = 2.2
const CALM = 7
const r1 = (v) => Math.round(v * 10) / 10 + 0
const PLAYER_HURT = { easy: 0.5, normal: 0.7, hard: 1 }

export function createFlight(T, W, opts = {}) {
  const G = T.goal, D = DIFF[T.difficulty]
  let rng = rngOf(opts.seed || 1)
  let S = null, events = [], player = null, match = null, respawn = null, combat = null, nextId = 1
  let craftNow = T.craft
  const grav = W.space ? 0 : 9.81
  const ev = (e) => { events.push(e); return e }

  // ---------- машины ----------
  function newBrain(a, level) {
    const d = DIFF[level] || D
    const r = rngOf((a.id * 7919 + (opts.seed || 1)) >>> 0)
    return { state: 'engage', until: 0, target: null, pickT: 0, noise: r() * 10, seed: a.id * 1.7, rnd: r, flared: new Set(), hurt: 0, side: 1, mslAt: 4 + r() * 4,
      aimErr: d.aimErr, gunDot: d.gunDot, fire: d.fire, lockMul: d.lockMul, lag: d.lag || 0.6, tv: null, tvOf: null, flareP: d.flare, mslP: d.msl, spread: d.spread, inbound: d.inbound, energy: level === 'hard', raider: false, wing: a.id % 2 ? 1 : -1, slot: 0 }
  }
  function makeAir(c, team, role, at) {
    const sp = SPEC[c.kind]
    const id = nextId++
    const yaw = at.yaw || 0
    const a = {
      type: 'air', id, team, role, name: c.name || '', kind: c.kind, craft: c, seed: c.seed, camo: c.camo, color: c.color, accent: c.accent,
      pos: [at.x, at.y, at.z], q: qEuler(yaw, 0, 0), vel: [0, 0, 0], hy: yaw, aim: null,
      thr: 0.75, thrT: 0.75, boosting: false, boostHeat: 0, boostLock: false, ctl: { pitch: 0, roll: 0, yaw: 0 },
      hp: c.hp, maxHp: c.hp, alive: true, dead: false, deadT: 0, gone: false, spin: 0, r: sp.r, shield: 0, calm: 0,
      gunT: 0, gunI: 0, heat: 0, gunLock: 0, firing: false, missiles: c.missiles, bombs: c.bombs, flares: c.flares, mslT: 0, flareT: 0, ordT: 0,
      lock: { target: null, p: 0, locked: false }, lockedBy: 0, gear: 0, onGround: false, stall: false, pullUp: false, out: 0,
      speedK: c.speed || 1, turnK: 1, dmgK: 1, lastHitBy: null, lastHitT: -99, kills: 0, deaths: 0, ai: null, smoke: 0,
    }
    const s0 = sp.hover ? 20 : sp.space ? sp.cruise * 0.8 : sp.cruise * 0.85 * a.speedK
    a.vel = mul(fwdOf(a.q), s0)
    if (role !== 'player') {
      const level = role === 'ally' ? 'normal' : c.ace ? 'hard' : T.difficulty
      a.ai = newBrain(a, level)
      const d = DIFF[level]
      a.turnK = d.turn * (c.ace ? 1.05 : 1)
      if (role === 'enemy') { a.maxHp = a.hp = Math.round(c.hp * d.hp * (c.ace ? 1.5 : 1)); a.speedK *= d.speed }
      // Союзники бьют слабее: сбивать игроку.
      if (role === 'ally') a.dmgK = 0.6
    }
    return a
  }
  function sp(a) {
    const s = SPEC[a.kind], k = a.speedK
    return { ...s, min: s.min * Math.min(1, k), cruise: s.cruise * k, max: s.max * k, boost: s.boost * k }
  }

  // ---------- полёт самолёта, звездолёта, дракона ----------
  function flyPlane(a, c, dt) {
    const P = sp(a)
    const canStall = grav > 0 && a.kind !== 'ship'
    a.thrT = c.thrSet != null ? clamp(c.thrSet, 0, 1) : clamp(a.thrT + (c.thrUp || 0) * 0.6 * dt, 0, 1)
    boostStep(a, c.boost, dt)
    // Обороты догоняют ручку газа плавно: звук без скачков.
    const thrWant = a.boosting ? 1.35 : a.thrT
    a.thr += clamp(thrWant - a.thr, -dt * 0.9, dt * 0.9)
    let ctl = { pitch: 0, roll: 0, yaw: 0 }
    if (c.aim) ctl = steerTo(a.q, c.aim)
    if (c.pitch) ctl.pitch = c.pitch
    if (c.roll) ctl.roll = c.roll
    if (c.yaw) ctl.yaw = c.yaw
    const kk = Math.min(1, dt * 9)
    a.ctl.pitch += (ctl.pitch - a.ctl.pitch) * kk; a.ctl.roll += (ctl.roll - a.ctl.roll) * kk; a.ctl.yaw += (ctl.yaw - a.ctl.yaw) * kk
    let s = len(a.vel)
    const L = canStall ? smooth(P.min * 0.72, P.min * 1.02, s) : 1
    let auth = (a.kind === 'ship' ? 1 : clamp(s / (P.min * 1.7), 0.28, 1)) * a.turnK
    if (s > P.max * 1.08) auth *= 0.85
    const r = rightOf(a.q)
    let dP = a.ctl.pitch * P.pitch * auth * (0.35 + 0.65 * L) * dt
    const dR = a.ctl.roll * P.roll * auth * dt
    let dY = a.ctl.yaw * P.yaw * auth * dt
    // Крен сам заворачивает вокруг вертикали мира (координированный вираж без потери высоты).
    const bankTurn = canStall && !a.onGround ? -r[1] * 0.22 * auth * L * dt : 0
    // Флюгер: нос идёт за вектором скорости, на малой скорости сильнее (свалился: нос вниз).
    if (s > 3) {
      const lv = qRot(qConj(a.q), mul(a.vel, 1 / s))
      const wv = (1 - L) * 1.7 + 0.1
      dP += Math.atan2(lv[1], -lv[2]) * wv * dt
      dY += Math.atan2(lv[0], -lv[2]) * wv * dt
    }
    a.q = qNorm(qMul(qAxis([0, 1, 0], -bankTurn), qMul(qMul(qMul(a.q, qAxis([1, 0, 0], dP)), qAxis([0, 1, 0], -dY)), qAxis([0, 0, 1], -dR))))
    const f = fwdOf(a.q)
    const vd = s > 0.5 ? mul(a.vel, 1 / s) : f
    // Скорость: тяга, тяжесть вдоль пути, потеря на рывке ручки; выше потолка тяга слабеет.
    let tgt = a.boosting ? P.boost : a.kind === 'ship' ? lerp(0, P.max, a.thrT) : lerp(P.min * 0.85, P.max, Math.min(1, a.thr))
    tgt *= 1 - 0.6 * smooth(P.ceil, P.ceil * 1.15, a.pos[1])
    const pull = Math.abs(a.ctl.pitch) + Math.abs(a.ctl.yaw) * 0.3
    let ds = (tgt - s) * P.acc * (a.kind === 'ship' ? 1.6 : 1) - grav * vd[1] * P.gK - pull * P.drag * clamp(s / P.cruise, 0.3, 1.3) * (0.3 + 0.7 * auth)
    if (a.onGround) ds -= c.thrSet === 0 || a.thrT < 0.05 ? 9 : 0
    s = Math.max(0, s + ds * dt)
    const g = 1 - Math.exp(-P.grip * clamp(s / Math.max(P.min, 20), 0.2, 1.2) * dt)
    const nd = norm([vd[0] + (f[0] - vd[0]) * g, vd[1] + (f[1] - vd[1]) * g, vd[2] + (f[2] - vd[2]) * g])
    a.vel = mul(nd, s)
    a.vel[1] -= grav * (1 - L) * dt
    const stall = canStall && L < 0.55 && !a.onGround
    if (stall && !a.stall) ev({ type: 'stall', a })
    a.stall = stall || (a.stall && L < 0.9)
    a.pos = madd(a.pos, a.vel, dt)
  }
  function boostStep(a, want, dt) {
    if (a.boostLock && a.boostHeat < 0.35) a.boostLock = false
    const was = a.boosting
    // Форсаж от своего кода (act.boost): без нагрева, пока не выйдет время.
    if (a.extraBoost > S.t) { a.boosting = true; if (!was && a.role === 'player') ev({ type: 'boost', a }); return }
    a.boosting = !!want && !a.boostLock && a.boostHeat < 1
    if (a.boosting) { a.boostHeat = Math.min(1, a.boostHeat + dt * 0.14); if (a.boostHeat >= 1) a.boostLock = true }
    else a.boostHeat = Math.max(0, a.boostHeat - dt * 0.09)
    if (a.boosting && !was && a.role === 'player') ev({ type: 'boost', a })
  }

  // ---------- вертолёт ----------
  // Мышь: курс и прицел (пулемёт и ракеты идут туда, куда смотрит прицел); W и S: вперёд и назад, A и D: вбок,
  // Shift и E вверх, Ctrl и Q вниз (lift). Без подъёма высота держится сама.
  function flyHeli(a, c, dt) {
    const P = sp(a)
    if (c.aim) {
      const want = yawOf(c.aim)
      a.hy = wrap(a.hy + clamp(wrap(want - a.hy), -P.yaw * a.turnK * dt, P.yaw * a.turnK * dt))
      a.aim = norm(c.aim)
    }
    if (c.yaw) a.hy = wrap(a.hy - c.yaw * P.yaw * dt)
    const hf = [-Math.sin(a.hy), 0, -Math.cos(a.hy)], hr = [Math.cos(a.hy), 0, -Math.sin(a.hy)]
    const fwd = clamp(c.fwd || 0, -1, 1), str = clamp(c.strafe || 0, -1, 1), lift = clamp(c.lift || 0, -1, 1)
    const fast = !!c.boost && fwd > 0
    const vf = fwd > 0 ? fwd * (fast ? P.boost : P.max) : fwd * P.back
    const want = add(mul(hf, vf), mul(hr, str * P.side))
    const acc = 10 * dt
    const vx = a.vel[0] + clamp(want[0] - a.vel[0], -acc, acc), vz = a.vel[2] + clamp(want[2] - a.vel[2], -acc, acc)
    const vy = a.vel[1] + clamp(lift * P.climb - a.vel[1], -8 * dt, 8 * dt)
    const old = a.vel
    a.vel = [vx, vy, vz]
    a.pos = madd(a.pos, a.vel, dt)
    a.boosting = fast
    // Тело: нос вниз на разгоне, крен вбок по движению.
    const sf = dot(a.vel, hf) / P.max, sr = dot(a.vel, hr) / P.side
    const af = dot(sub(a.vel, old), hf) / Math.max(dt, 1e-3)
    const pitch = -clamp(sf, -0.5, 1.1) * 0.24 - clamp(af, -10, 10) * 0.012
    const roll = clamp(sr, -1, 1) * 0.28
    a.q = qEuler(a.hy, pitch, roll)
    a.ctl.pitch = -pitch; a.ctl.roll = roll; a.ctl.yaw = 0
    const thrWant = 0.5 + Math.abs(fwd) * 0.3 + lift * 0.18 + (fast ? 0.2 : 0)
    a.thr += clamp(thrWant - a.thr, -dt * 0.8, dt * 0.8)
    if (!a.aim) a.aim = hf
    // Пулемёт на турели: не дальше 75° от курса, от −70° до +20° по высоте.
    const ay = yawOf(a.aim), ap = pitchOf(a.aim)
    const dy = clamp(wrap(ay - a.hy), -1.3, 1.3), pp = clamp(ap, -1.2, 0.35)
    const cp = Math.cos(pp)
    a.gunDir = [-Math.sin(a.hy + dy) * cp, Math.sin(pp), -Math.cos(a.hy + dy) * cp]
  }

  // ---------- земля, посадка, крушение ----------
  function surface(a) {
    if (W.space) return { y: -1e9, strip: false, deck: false }
    const deck = W.deckAt(a.pos[0], a.pos[2])
    const fl = W.floor(a.pos[0], a.pos[2])
    if (deck !== null && deck > fl) return { y: deck, strip: true, deck: true }
    const R = W.runway
    const strip = !!R && Math.abs(a.pos[0] - R.x) < R.wid / 2 && Math.abs(a.pos[2] - R.z) < R.len / 2
    return { y: fl, strip, deck: false }
  }
  function groundStep(a, dt) {
    const s = surface(a)
    const alt = a.pos[1] - s.y
    const P = SPEC[a.kind]
    // Шасси: само выходит у полосы или палубы на малой высоте и скорости (G переключает вручную).
    const nearStrip = (W.runway && Math.hypot(a.pos[0] - W.runway.x, a.pos[2] - W.runway.z) < 4500) || (W.carrier && Math.hypot(a.pos[0] - W.carrier.x, a.pos[2] - W.carrier.z) < 4500)
    const auto = !P.hover && a.kind !== 'creature' && a.kind !== 'ship' && nearStrip && alt < 320 && len(a.vel) < sp(a).min * 2.3
    const want = a.gearForce === undefined ? (auto || a.onGround ? 1 : 0) : a.gearForce
    a.gear += clamp(want - a.gear, -dt / 1.2, dt / 1.2)
    // До земли меньше 4 с (или прямо впереди склон): «вверх!».
    if (!W.space && a.role === 'player') {
      const ahead = madd(a.pos, a.vel, 2.5)
      const tAhead = ahead[1] - W.floor(ahead[0], ahead[2])
      const sink = -a.vel[1]
      a.pullUp = !a.onGround && !(a.gear > 0.8 && s.strip) && ((sink > 5 && alt / sink < 4 && alt < 900) || tAhead < 25) && !P.hover
    }
    if (W.space) {
      const k = W.rockAt(a.pos[0], a.pos[1], a.pos[2], a.r * 0.6)
      if (k && a.alive) {
        const n = norm(sub(a.pos, [k.x, k.y, k.z]))
        a.pos = madd([k.x, k.y, k.z], n, k.r + a.r * 0.6 + 0.5)
        a.vel = add(mul(a.vel, 0.35), mul(n, 30))
        if ((a.bumpT || 0) < S.t) { a.bumpT = S.t + 0.6; ev({ type: 'crash', a, by: 'rock', soft: true }); combat.damage(a, 30, null, a.pos.slice(), 'rock') }
      }
      return
    }
    if (alt > CLEAR) { a.onGround = false; return }
    const sink = -a.vel[1], q = a.q
    const pitch = pitchOf(fwdOf(q)), bank = Math.asin(clamp(-rightOf(q)[1], -1, 1))
    const spd = len(a.vel)
    const soft = sink < 7.5 && Math.abs(bank) < 0.42 && pitch > -0.14 && pitch < 0.45
    let ok = false
    if (P.hover) ok = sink < 7 && Math.hypot(a.vel[0], a.vel[2]) < 16
    else ok = s.strip && a.gear > 0.75 && soft && spd < sp(a).min * 1.75
    if (ok) {
      a.pos[1] = s.y + CLEAR
      if (a.vel[1] < 0) a.vel[1] = 0
      if (!a.onGround) {
        a.onGround = true
        ev({ type: 'landed', a, speed: r1(spd), deck: s.deck })
        if (s.deck && a.role === 'player' && G.type === 'carrier') a.hook = true
      }
      // Трос на палубе: резкое торможение.
      if (a.hook) a.vel = mul(a.vel, Math.max(0, 1 - dt * 1.6))
      return
    }
    crash(a, W.isWater(a.pos[0], a.pos[2]) && !s.deck ? 'water' : 'ground')
  }
  function crash(a, by) {
    if (!a.alive) return
    ev({ type: 'crash', a, by })
    const killer = a.lastHitBy && S.t - a.lastHitT < 8 ? a.lastHitBy : null
    a.hp = 0
    kill(a, killer, 'crash')
    a.dead = false; a.gone = true
    combat.boom(a.pos.slice(), by === 'water' ? 'splash' : 'wreck', 0, null)
  }

  // ---------- гибель и итог ----------
  function hit(v, by, dmg, at, how) {
    ev({ type: 'hit', a: v, by, dmg, at, how })
    if (match && v.type === 'air' && by && by.type === 'air') match.damage(by, v, dmg, S.t)
    if (v.role === 'escort') ev({ type: 'escort', hit: true, alive: escortsAlive(), of: S.escortN })
  }
  function kill(v, by, how) {
    if (!v.alive) return
    v.alive = false
    v.lock = { target: null, p: 0, locked: false }
    if (v.type === 'air') { v.dead = true; v.deadT = 0; v.spin = (v.id % 2 ? 1 : -1) * (1.2 + (v.id % 3) * 0.5); v.deaths++ }
    if (by && by.type === 'air') by.kills++
    const mine = by === player
    if (mine && v.type === 'air') { S.kills++; S.score += v.craft && v.craft.ace ? 250 : 100 }
    if (mine && v.type === 'ground') S.score += v.role === 'target' ? 80 : 50
    const e = ev({ type: 'kill', a: v, by, how, at: v.pos.slice(), mine })
    if (match && v.type === 'air') {
      const r = match.kill(by && by.type === 'air' ? by : null, v, S.t, null, how)
      if (r) { e.feed = r.feed; e.multi = r.multi; e.streak = r.streak; if (r.over) end(r.over.winner === 0, r.over.reason) }
      if (respawn.died(v, S.t)) v.respawnAt = true
    }
    if (v.role === 'target') {
      S.targetsLeft = S.ground.filter((g) => g.alive && g.role === 'target').length
      ev({ type: 'target', g: v, n: S.targetsTotal - S.targetsLeft, of: S.targetsTotal })
    }
    if (v.role === 'escort') ev({ type: 'escort', hit: false, alive: escortsAlive(), of: S.escortN, lost: true })
    if (v === player) {
      S.lives--
      if (!match) {
        if (S.lives > 0 || G.type === 'free') S.respawnT = 3
        else if (G.type !== 'free') end(false, 'shot')
      }
    }
    if (v.role === 'enemy' && G.type === 'dogfight') {
      const left = S.air.filter((u) => u.alive && u.role === 'enemy').length
      if (left === 1 && S.kills + 1 >= G.kills) ev({ type: 'last' })
    }
  }
  const escortsAlive = () => S.air.filter((u) => u.alive && u.role === 'escort').length + S.ground.filter((g) => g.alive && g.role === 'escort').length
  function end(won, why) {
    if (S.won || S.lost) return
    if (won) S.won = true; else S.lost = true
    S.why = why
    S.phase = 'over'
    if (won) S.score += Math.max(0, Math.round((player.hp / player.maxHp) * 100))
    ev({ type: won ? 'won' : 'lost', why })
  }

  // ---------- старт ----------
  function reset(seed) {
    rng = rngOf(seed || opts.seed || 1)
    nextId = 1
    events = []
    S = {
      t: 0, phase: 'count', count: COUNT, air: [], ground: [], shots: [], missiles: [], bombs: [], flares: [], shotN: 0, mslN: 0,
      kills: 0, score: 0, won: false, lost: false, why: '', lives: T.lives, respawnT: 0, timeLeft: G.time || 0,
      rings: [], ringI: 0, lap: 1, targetsTotal: 0, targetsLeft: 0, escortN: 0, escortPath: null, escortD: 0, waves: 0, out: 0, lastN: 0,
    }
    combat = makeCombat(S, W, { rng: () => rng(), diff: D, ev, kill, hit, hurtK: PLAYER_HURT[T.difficulty] })
    const c0 = craftNow
    const team = G.type === 'team'
    const nUs = 1 + T.allies.length
    const us = W.spawnUs(nUs), them = W.spawnThem(Math.max(1, T.enemies.length))
    player = makeAir({ ...c0, name: c0.name || T.teams.us.name }, 0, 'player', us[0])
    S.air.push(player)
    T.allies.forEach((c, i) => { const a = makeAir(c, 0, 'ally', us[i + 1]); a.ai.slot = Math.floor(i / 2) + 1; a.ai.wing = i % 2 ? 1 : -1; S.air.push(a) })
    T.enemies.forEach((c, i) => S.air.push(makeAir(c, 1, 'enemy', them[i])))
    // Земля врага.
    if (!W.space) {
      if (G.type === 'strike') {
        const tg = W.targets(G.targets)
        for (const p of tg) addGround(p.sub, 1, 'target', p)
        S.targetsTotal = S.targetsLeft = tg.length
      }
      for (const p of W.defenses(T.ground.aa, T.ground.sam)) addGround(p.sub, 1, p.sub, p)
    }
    if (G.type === 'escort') setupEscort()
    if (G.type === 'race') setupRace()
    if (G.type === 'carrier') setupCarrier()
    if (team) {
      match = makeMatch({ limit: G.time, scoreLimit: G.score, count: COUNT })
      respawn = makeRespawn({ delay: G.respawn, shield: 3 })
      for (const a of S.air) match.join(a)
    } else { match = null; respawn = null }
    if (G.type === 'race' || G.type === 'free' || G.type === 'carrier') { S.phase = 'fight'; S.count = 0 }
    events.push({ type: S.phase === 'count' ? 'count' : 'go', n: COUNT })
    return S
  }
  function addGround(sub, team, role, p) {
    const HP = { tank: 140, truck: 80, hangar: 260, radar: 120, fuel: 90, ship: 320, aa: 110, sam: 140, convoy: 160, boat: 220 }
    const R = { tank: 7, truck: 6, hangar: 22, radar: 8, fuel: 9, ship: 40, aa: 6, sam: 8, convoy: 7, boat: 24 }
    const g = { type: 'ground', id: nextId++, sub, team, role, name: '', pos: [p.x, (p.y || 0) + (sub === 'ship' || sub === 'boat' ? 4 : 2), p.z], vel: [0, 0, 0], hp: HP[sub] || 100, maxHp: HP[sub] || 100, alive: true, r: R[sub] || 8, gunT: 0, burst: 0, lockP: 0, reload: 4 + rng() * 4, aimYaw: 0, aimPitch: 0, shield: 0, lockedBy: 0 }
    S.ground.push(g)
    return g
  }
  function setupEscort() {
    const path = W.escortPath(G.escort, G.time)
    S.escortPath = path
    S.escortN = G.count
    for (let i = 0; i < G.count; i++) {
      if (G.escort === 'bomber') {
        const p0 = path.pts[0]
        const kind = T.craft.kind === 'ship' ? 'ship' : T.craft.kind === 'jet' ? 'jet' : 'prop'
        const a = makeAir({ kind, seed: 900 + i * 17, camo: T.craft.camo, color: null, name: (T.lang === 'ru' ? 'Груз ' : T.lang === 'pt' ? 'Carga ' : 'Cargo ') + (i + 1), hp: 420, missiles: 0, bombs: 0, flares: 8, speed: 1 }, 0, 'escort', { x: p0.x + (i % 2 ? 70 : -70) * Math.ceil(i / 2), y: p0.y + i * 12, z: p0.z + i * 60, yaw: 0 })
        a.ai.slot = i % 2 ? Math.ceil(i / 2) : -Math.ceil(i / 2)
        a.vel = mul(fwdOf(a.q), path.speed)
        a.bomber = true
        S.air.push(a)
      } else {
        const p0 = path.pts[0]
        const g = addGround(G.escort === 'ships' ? 'boat' : 'convoy', 0, 'escort', { x: p0.x, y: p0.y, z: p0.z + i * (G.escort === 'ships' ? 160 : 40) })
        g.along = -i * (G.escort === 'ships' ? 160 : 40)
      }
    }
    // Часть врагов охотится за подопечными.
    S.air.filter((u) => u.role === 'enemy').forEach((u, i) => { if (i % 2 === 0) u.ai.raider = true })
  }
  function setupRace() {
    const n = G.rings
    S.rings = W.rings(n).map((r, i) => ({ ...r, i }))
    const r0 = S.rings[0]
    const back = mul(r0.n, -450)
    const bx = r0.x + back[0], bz = r0.z + back[2]
    // В каньоне 450 м назад может быть стена: тогда старт выше неё.
    player.pos = [bx, W.space ? r0.y : Math.max(r0.y, W.floor(bx, bz) + 60), bz]
    player.q = qLook([r0.n[0], 0, r0.n[2]])
    player.hy = yawOf(r0.n)
    player.vel = mul(fwdOf(player.q), SPEC[player.kind].hover ? 20 : sp(player).cruise * 0.8)
  }
  function setupCarrier() {
    const C = W.carrier || W.runway
    if (!C) return
    const deckY = W.carrier ? W.carrier.deck : W.runway.y
    const P = sp(player)
    player.pos = [C.x, deckY + 380, C.z + (W.carrier ? 3400 : 3800)]
    player.q = qEuler(0, -0.05, 0)
    player.vel = mul(fwdOf(player.q), P.min * 1.9)
    player.thrT = player.thr = 0.35
  }

  // ---------- шаг ----------
  function stepAir(a, c, dt) {
    if (a.gone) return
    if (!a.alive) {
      // Обломки: падают с вращением и дымом, о землю взрываются.
      a.deadT += dt
      a.vel = [a.vel[0] * (1 - 0.15 * dt), a.vel[1] - grav * 0.9 * dt, a.vel[2] * (1 - 0.15 * dt)]
      a.q = qNorm(qMul(a.q, qMul(qAxis([0, 0, 1], a.spin * dt), qAxis([1, 0, 0], -0.25 * dt))))
      a.pos = madd(a.pos, a.vel, dt)
      const hitGround = !W.space && a.pos[1] < W.floor(a.pos[0], a.pos[2]) + 1
      if (hitGround || a.deadT > (W.space ? 2.6 : 14)) {
        a.gone = true; a.dead = false
        combat.boom(a.pos.slice(), W.isWater(a.pos[0], a.pos[2]) && !W.space ? 'splash' : 'wreck', 0, null)
      }
      return
    }
    if (a.shield > 0) a.shield = Math.max(0, a.shield - dt)
    if (a.calm > 0) a.calm = Math.max(0, a.calm - dt)
    if (SPEC[a.kind].hover) flyHeli(a, c, dt); else flyPlane(a, c, dt)
    groundStep(a, dt)
    if (!a.alive) return
    // Край зоны: игрок слышит предупреждение, через 12 с вне зоны получает урон.
    const far = Math.hypot(a.pos[0], a.pos[2]) > W.R || (W.space && Math.abs(a.pos[1]) > W.R * 0.5)
    if (a === player) {
      if (far) { if (!a.out) ev({ type: 'out', a }); a.out += dt; if (a.out > 12) combat.damage(a, 6 * dt, null, a.pos.slice(), 'area') } else a.out = 0
    }
    if (S.phase !== 'fight') { a.firing = false; return }
    const sp0 = SPEC[a.kind]
    const gunDir = sp0.hover ? a.gunDir || fwdOf(a.q) : fwdOf(a.q)
    a.firing = !!c.fire && a.gunLock <= 0
    if (a.firing) {
      // Несколько выстрелов за шаг при большой скорострельности.
      let n = 0
      while (a.gunT <= 0 && n++ < 4 && combat.gun(a, gunDir)) {}
      if (a === player && !a.wasFiring) ev({ type: 'fire', a, weapon: 'gun' })
    }
    a.wasFiring = a.firing
    combat.lockStep(a, dt, sp0.hover ? a.gunDir : null)
    if (c.missile && combat.missile(a) && a === player) ev({ type: 'fire', a, weapon: 'missile' })
    if (c.flare) combat.flare(a)
    if (c.bomb) { const b = combat.ord(a); if (b && a === player) ev({ type: 'fire', a, weapon: b.kind }) }
  }

  function stepEscort(dt) {
    if (G.type !== 'escort') return
    const path = S.escortPath
    S.escortD += path.speed * dt
    // Наземные подопечные едут по точкам пути.
    for (const g of S.ground) {
      if (g.role !== 'escort' || !g.alive) continue
      const d = clamp(S.escortD + g.along, 0, path.len)
      const k = d / path.len * (path.pts.length - 1), i = Math.min(path.pts.length - 2, Math.floor(k)), f = k - i
      const a = path.pts[i], b = path.pts[i + 1]
      const x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f)
      const y = G.escort === 'ships' ? 4 : W.height(x, z) + 2
      g.vel = [(x - g.pos[0]) / Math.max(dt, 1e-3), 0, (z - g.pos[2]) / Math.max(dt, 1e-3)]
      g.pos = [x, y, z]
      g.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z))
    }
    const alive = escortsAlive()
    if (!alive) return end(false, 'escort')
    if (S.escortD >= path.len) end(true, 'escort')
    // Подкрепление врага: когда в небе меньше половины, ещё волна (до трёх).
    const foes = S.air.filter((u) => u.alive && u.role === 'enemy').length
    if (foes < Math.ceil(T.enemies.length / 2) && S.waves < 3 && S.t > 20) {
      S.waves++
      reinforce(T.enemies.length - foes, true)
    }
  }
  function reinforce(n, raid) {
    const at = W.spawnThem(n)
    const ahead = G.type === 'escort' ? (S.air.find((u) => u.role === 'escort' && u.alive) || S.ground.find((g) => g.role === 'escort' && g.alive)) : player
    for (let i = 0; i < n; i++) {
      const c = T.enemies[i % T.enemies.length]
      const p = at[i]
      const base = ahead ? ahead.pos : [0, 0, 0]
      const spot = { x: base[0] + p.x * 0.5, y: Math.max(p.y, (base[1] || 0) + 200), z: base[2] - W.gap * 0.9 + (p.z - at[0].z), yaw: Math.PI }
      if (!W.space) spot.y = Math.max(spot.y, W.floor(spot.x, spot.z) + 300)
      const a = makeAir(c, 1, 'enemy', spot)
      if (raid) a.ai.raider = i % 3 !== 2
      S.air.push(a)
      if (match) match.join(a)
    }
    ev({ type: 'reinforce', n })
  }

  function stepGoal(dt) {
    if (S.phase !== 'fight') return
    if (G.time && G.type !== 'team' && G.type !== 'escort') {
      S.timeLeft = Math.max(0, G.time - S.t)
      if (S.timeLeft <= 0) {
        if (G.type === 'dogfight' && !G.kills) return end(true, 'time')
        return end(false, 'time')
      }
    }
    if (G.type === 'escort') S.timeLeft = Math.max(0, (S.escortPath.len - S.escortD) / S.escortPath.speed)
    if (G.type === 'dogfight' && G.kills) {
      if (S.kills >= G.kills) return end(true, 'kills')
      const foes = S.air.filter((u) => u.alive && u.role === 'enemy').length
      // Сбил всех, а цель больше: подкрепление.
      if (!foes && S.kills < G.kills) reinforce(Math.min(T.enemies.length, G.kills - S.kills), false)
    }
    if (G.type === 'dogfight' && !G.kills && !S.air.some((u) => u.alive && u.role === 'enemy')) reinforce(T.enemies.length, false)
    if (G.type === 'strike' && S.targetsTotal && !S.targetsLeft) return end(true, 'targets')
    if (G.type === 'race') ringStep()
    // Посадка: на полосе сразу, на палубе когда трос остановил машину.
    if (G.type === 'carrier' && player.alive && player.onGround && (!player.hook || len(player.vel) < 6)) return end(true, 'landed')
  }
  // Кольцо пройдено: отрезок пути за шаг пересёк его плоскость внутри радиуса.
  function ringStep() {
    const r = S.rings[S.ringI]
    if (!r || !player.alive) return
    const p1 = player.pos, p0 = player.prev || p1
    const c = [r.x, r.y, r.z]
    const d0 = dot(sub(p0, c), r.n), d1 = dot(sub(p1, c), r.n)
    if (d0 < 0 && d1 >= 0) {
      const k = d0 / (d0 - d1)
      const x = madd(p0, sub(p1, p0), k)
      if (dist(x, c) < r.r) {
        S.score += 50
        S.ringI++
        ev({ type: 'ring', n: S.ringI + (S.lap - 1) * S.rings.length, of: S.rings.length * G.laps, lap: S.lap })
        if (S.ringI >= S.rings.length) {
          if (S.lap >= G.laps) return end(true, 'rings')
          S.lap++; S.ringI = 0
          ev({ type: 'lap', n: S.lap, of: G.laps })
        }
      }
    }
  }
  function respawnPlayer() {
    const at = W.spawnUs(1)[0]
    if (G.type === 'race' && S.rings.length) { const r = S.rings[Math.max(0, S.ringI - 1)]; Object.assign(at, { x: r.x - r.n[0] * 300, y: r.y, z: r.z - r.n[2] * 300, yaw: yawOf(r.n) }) }
    revive(player, at)
    if (G.type === 'carrier') setupCarrier()
    ev({ type: 'respawn', a: player, lives: S.lives })
  }
  function revive(a, at) {
    const c = a.craft
    a.alive = true; a.dead = false; a.gone = false; a.deadT = 0
    a.hp = a.maxHp; a.pos = [at.x, at.y, at.z]; a.hy = at.yaw || 0; a.q = qEuler(a.hy, 0, 0)
    a.vel = mul(fwdOf(a.q), SPEC[a.kind].hover ? 20 : sp(a).cruise * 0.85)
    a.missiles = c.missiles; a.bombs = c.bombs; a.flares = c.flares; a.heat = 0; a.gunLock = 0; a.boostHeat = 0
    a.lock = { target: null, p: 0, locked: false }; a.onGround = false; a.hook = false; a.stall = false; a.shield = 3; a.out = 0
    // Только что появился: боты не берут его в захват ракетой CALM с (иначе сбивают сразу после появления).
    a.calm = CALM
    a.thr = a.thrT = 0.75
  }

  function step(dt, inp = {}) {
    events = []
    dt = clamp(dt || 0, 0, 0.05)
    if (S.phase === 'over') { for (const a of S.air) if (!a.alive) stepAir(a, {}, dt); combat.step(dt); return events }
    S.t += dt
    if (match) {
      for (const e of match.step(dt)) {
        if (e.type === 'phase' && e.phase === 'fight') { S.phase = 'fight'; events.push({ type: 'go' }) }
        if (e.type === 'over') end(e.winner === 0, e.reason === 'time' && e.winner < 0 ? 'draw' : e.reason)
      }
      S.timeLeft = match.time
      if (S.phase === 'count') { const n = Math.ceil(match.snap().count); if (n !== S.count && n > 0) { S.count = n; events.push({ type: 'count', n }) } }
    } else if (S.phase === 'count') {
      const was = Math.ceil(S.count)
      S.count -= dt
      if (S.count <= 0) { S.phase = 'fight'; events.push({ type: 'go' }) }
      else if (Math.ceil(S.count) !== was) events.push({ type: 'count', n: Math.ceil(S.count) })
    }
    for (const a of S.air) a.lockedBy = 0
    for (const g of S.ground) g.lockedBy = 0
    player.prev = player.pos.slice()
    if (inp.gear && player.alive) player.gearForce = player.gear > 0.5 ? 0 : 1
    for (const a of S.air) {
      const c = a === player ? (player.alive ? inp : {}) : a.ai && a.alive ? airBrain(sim, a, dt) : {}
      stepAir(a, c, dt)
    }
    combat.step(dt)
    // Сигналы игроку: его ведут (захват) или к нему идёт ракета.
    const pl = player
    const inbound = S.missiles.filter((m) => m.target === pl && m.guided).reduce((d, m) => Math.min(d, dist(m.pos, pl.pos)), Infinity)
    const warn = inbound < 3500 ? 'missile' : pl.lockedBy > 0.35 ? 'lock' : ''
    if (warn && warn !== S.warn) events.push({ type: 'warn', kind: warn })
    S.warn = warn; S.inbound = inbound
    // Возвращение: игрок в одиночных режимах, все в командном.
    if (!match && !pl.alive && S.respawnT > 0 && (S.respawnT -= dt) <= 0) { S.respawnT = 0; respawnPlayer() }
    if (match) for (const u of respawn.step(dt)) {
      const places = (u.team === 0 ? W.spawnUs(6) : W.spawnThem(6)).map((p) => ({ ...p, team: u.team, x: p.x, z: p.z }))
      const foes = S.air.filter((x) => x.alive).map((x) => ({ x: x.pos[0], z: x.pos[2], team: x.team, alive: true }))
      const p = respawn.pick(u.team, places, foes, () => rng())
      if (p) { revive(u, p); u.ai && (u.ai.state = 'engage'); events.push({ type: 'respawn', a: u, lives: Infinity }) }
    }
    // Ушедшие обломки убираем из списка (кроме игрока и командного боя: они вернутся).
    if (!match) S.air = S.air.filter((a) => !a.gone || a === player || a.role === 'escort')
    stepEscort(dt)
    stepGoal(dt)
    return events
  }

  // ---------- снимок, точки проверки ----------
  function unit(u) { return { i: u.id, name: u.name, kind: u.kind || u.sub, x: r1(u.pos[0]), y: r1(u.pos[1]), z: r1(u.pos[2]), hp: Math.round(u.hp), team: u.team } }
  function snapshot() {
    const p = player, f = fwdOf(p.q)
    const alt = W.space ? p.pos[1] : p.pos[1] - W.floor(p.pos[0], p.pos[2])
    return {
      mode: 'flight', goal: G.type, phase: S.phase, t: r1(S.t), won: S.won, lost: S.lost, why: S.why, score: S.score, kills: S.kills, lives: S.lives,
      hero: { x: r1(p.pos[0]), y: r1(p.pos[1]), z: r1(p.pos[2]), alive: p.alive, speed: Math.round(len(p.vel)), alt: Math.round(alt), hp: Math.round(p.hp), maxHp: p.maxHp, throttle: r1(p.thr), heat: r1(p.heat), boostHeat: r1(p.boostHeat),
        missiles: p.missiles, bombs: p.bombs, flares: p.flares, kind: p.kind, yaw: r1(yawOf(f)), pitch: r1(pitchOf(f)), stall: p.stall, pullUp: p.pullUp, onGround: p.onGround, gear: r1(p.gear),
        locked: p.lock.locked, lockP: r1(p.lock.p), lockOn: p.lock.target ? p.lock.target.id : 0 },
      enemies: S.air.filter((u) => u.alive && u.team === 1).map(unit),
      allies: S.air.filter((u) => u.alive && u.team === 0 && u !== p).map(unit),
      ground: S.ground.filter((g) => g.alive).map((g) => ({ ...unit(g), sub: g.sub, role: g.role })),
      rings: { passed: S.ringI + (S.lap - 1) * S.rings.length, total: S.rings.length * (G.laps || 1), next: S.rings[S.ringI] ? { x: r1(S.rings[S.ringI].x), y: r1(S.rings[S.ringI].y), z: r1(S.rings[S.ringI].z) } : null },
      targets: { left: S.targetsLeft, total: S.targetsTotal },
      escort: { alive: G.type === 'escort' ? escortsAlive() : 0, total: S.escortN, progress: S.escortPath ? r1(S.escortD / S.escortPath.len) : 0 },
      timeLeft: r1(S.timeLeft), warn: S.warn || '', team: match ? { us: match.snap().score[0], them: match.snap().score[1] } : null,
      missilesInAir: S.missiles.length,
    }
  }
  // Точки проверки: начать с нужного места (бот проверки и агент смотрят отдельный кусок игры).
  const FOCUS = {
    // Враг прямо по курсу в 900 м.
    fight() { const e = S.air.find((u) => u.alive && u.role === 'enemy'); if (!e) return false; placeAhead(e, 900); S.phase = 'fight'; return true },
    lock() { const e = S.air.find((u) => u.alive && u.role === 'enemy'); if (!e) return false; placeAhead(e, 1600); S.phase = 'fight'; return true },
    // Медленно, нос вверх, газ убран: сваливание.
    stall() { if (SPEC[player.kind].hover) return false; player.q = qEuler(player.hy, 0.5, 0); player.vel = mul(fwdOf(player.q), sp(player).min * 1.1); player.thr = player.thrT = 0; S.phase = 'fight'; return true },
    ring() { if (!S.rings.length) return false; const r = S.rings[S.ringI]; player.pos = [r.x - r.n[0] * 400, r.y - r.n[1] * 400, r.z - r.n[2] * 400]; player.q = qLook(r.n); player.vel = mul(r.n, Math.max(30, sp(player).cruise * 0.7)); return true },
    land() { if (!W.carrier && !W.runway) return false; setupCarrier(); player.pos[2] -= 2400; player.pos[1] -= 250; return true },
    strike() { const g = S.ground.find((x) => x.alive && x.role === 'target'); if (!g) return false; player.pos = [g.pos[0], g.pos[1] + (SPEC[player.kind].hover ? 120 : 600), g.pos[2] + 1800]; player.q = qLook(norm(sub(g.pos, player.pos))); player.hy = yawOf(fwdOf(player.q)); player.vel = mul(fwdOf(player.q), SPEC[player.kind].hover ? 15 : sp(player).cruise); S.phase = 'fight'; return true },
  }
  function placeAhead(e, d) {
    const f = fwdOf(player.q)
    e.pos = madd(player.pos, f, d)
    e.q = player.q.slice(); e.hy = player.hy
    e.vel = mul(f, len(player.vel) * 0.9 + 1)
  }
  function focus(name) {
    const fn = FOCUS[name]
    if (!fn) return false
    reset(opts.seed || 1)
    return fn() !== false
  }

  // ---------- для своего кода ----------
  const ext = {
    heal(n) { if (!player.alive) return false; player.hp = Math.min(player.maxHp, player.hp + n); return true },
    // Урон от своего кода: его события (hit, kill) помечены extra и к своему коду не возвращаются.
    damage(n) {
      if (!player.alive) return false
      const k = events.length, sh = player.shield
      player.shield = 0; combat.damage(player, n, null, player.pos.slice(), 'extra'); player.shield = sh
      for (let i = k; i < events.length; i++) if (events[i].type !== 'won' && events[i].type !== 'lost') events[i].extra = true
      return true
    },
    give(id) {
      const c = player.craft
      if (id === 'missiles') player.missiles = Math.min(12, player.missiles + Math.max(2, Math.ceil(c.missiles / 2)))
      else if (id === 'flares') player.flares = Math.min(40, player.flares + 10)
      else if (id === 'bombs') player.bombs = Math.min(12, player.bombs + Math.max(2, Math.ceil(c.bombs / 2)))
      else if (id === 'repair') player.hp = player.maxHp
      else return false
      return true
    },
    spawn(side, p) {
      const team = side === 'ally' ? 0 : 1
      const c = team ? T.enemies[0] || T.craft : T.allies[0] || T.craft
      const base = p || (team ? W.spawnThem(1)[0] : W.spawnUs(1)[0])
      const y = p && p.y !== undefined ? p.y : W.space ? 0 : Math.max(W.floor(base.x, base.z) + 300, W.alt0)
      const a = makeAir({ ...c }, team, team ? 'enemy' : 'ally', { x: base.x, y, z: base.z, yaw: team ? Math.PI : 0 })
      S.air.push(a)
      if (match) match.join(a)
      return a.id
    },
    win() { if (S.phase === 'over') return false; end(true, 'extra'); return true },
    lose() { if (S.phase === 'over') return false; end(false, 'extra'); return true },
    speed(k) { player.speedK = (player.craft.speed || 1) * k; return k },
    boost(sec) { player.boostHeat = 0; player.boostLock = false; player.extraBoost = S.t + sec; return true },
    score(n) { S.score = Math.max(0, S.score + Math.round(n)); return S.score },
  }

  const sim = {
    T, W,
    get S() { return S },
    get player() { return player },
    get events() { return events },
    get match() { return match },
    get respawn() { return respawn },
    get combat() { return combat },
    step, reset, snapshot, focus, focusNames: Object.keys(FOCUS), ext, newBrain,
    // Выбор машины до старта (меню): следующая reset летит на ней.
    setCraft(c) { craftNow = c || T.craft },
    bombImpact: (a) => combat.bombImpact(a || player),
  }
  reset(opts.seed || 1)
  return sim
}
