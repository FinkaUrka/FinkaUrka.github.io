/*
 * genre-flight-combat.js: оружие и попадания движка полётов genre-flight.js: пушки с трассерами и сведением,
 * ракеты с захватом (конус, время захвата, сигнал цели), тепловые ловушки, бомбы и НУРС по земле, зенитки (aa)
 * и ракетные установки (sam) врага. Без three и DOM.
 *
 *   const C = makeCombat(S, W, ctx)   // S: состояние игры, W: makeLand(T), ctx: { rng, diff, ev(e), kill(v, by, how), hit(v, by, dmg) }
 *   C.gun(a, dir); C.missile(a); C.ord(a); C.flare(a); C.lockStep(a, dt); C.step(dt); C.damage(v, dmg, by, at, how)
 *
 * Пули, ракеты, бомбы и ловушки лежат в S.shots, S.missiles, S.bombs, S.flares: вид рисует их по этим спискам.
 */
import { SPEC, clamp, add, sub, mul, dot, norm, len, dist, madd, turnToward, qRot, fwdOf, leadPoint } from './genre-flight-math.js'

const MAX_SHOTS = 700
const FLARE_LIFE = 3.6, MISSILE_LIFE = 11
// Урон ракеты и бомб; радиус подрыва ракеты у цели.
const MSL_DMG = 70, MSL_FUSE = 20, BOMB_DMG = 160, ROCKET_DMG = 70
// Зенитки: дальность, очередь, пауза; ракетная установка: дальность, захват, перезарядка.
const AA_R = 1500, SAM_R = 4300, SAM_LOCK = 2.6, SAM_RELOAD = 9
// Под землёй цель не видно: луч от зенитки к самолёту не должен упираться в рельеф.
function clear(W, a, b) {
  if (W.space) return true
  for (let i = 1; i < 8; i++) {
    const k = i / 8, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k
    if (y < W.floor(x, z) - 2) return false
  }
  return true
}

export function makeCombat(S, W, ctx) {
  const rng = ctx.rng
  const foesOf = (a) => S.air.filter((u) => u.alive && u.team !== a.team).concat(S.ground.filter((g) => g.alive && g.team !== a.team && g.role !== 'scenery'))
  const isAir = (v) => v && v.type === 'air'

  // ---------- пушки ----------
  // Выстрел из каждого ствола по очереди; пули сходятся на conv метрах по направлению dir (у самолёта нос).
  function gun(a, dir) {
    const sp = SPEC[a.kind]
    if (a.gunLock > 0 || a.gunT > 0) return false
    a.gunT += 1 / sp.rof
    a.heat = Math.min(1, a.heat + sp.heat)
    if (a.heat >= 1) { a.gunLock = 2.2; if (a.role === 'player') ctx.ev({ type: 'overheat', a }) }
    const m = sp.muzzles[a.gunI++ % sp.muzzles.length]
    const at = add(a.pos, qRot(a.q, m))
    const conv = madd(a.pos, dir, sp.conv)
    let d = norm(sub(conv, at))
    const s = sp.spread * (a.ai ? a.ai.spread : 1)
    d = norm([d[0] + (rng() - 0.5) * s, d[1] + (rng() - 0.5) * s, d[2] + (rng() - 0.5) * s])
    if (S.shots.length < MAX_SHOTS) S.shots.push({ pos: at, prev: at.slice(), vel: madd(a.vel, d, sp.bulletV), life: sp.tracer === 'fire' ? 3 : 2.2, owner: a, team: a.team, dmg: sp.dmg * (a.dmgK || 1), kind: sp.tracer, splash: sp.splash || 0, n: S.shotN++ })
    if (a.shield) a.shield = 0
    return true
  }

  // ---------- захват ----------
  // Цель в конусе у носа (для вертолёта у прицела) и в дальности: прогресс копится за lockT, иначе тает.
  function lockStep(a, dt, aimDir) {
    const sp = SPEC[a.kind], L = a.lock
    const look = aimDir || fwdOf(a.q)
    const cone = a.role === 'player' ? 0.94 : 0.95
    let best = null, bs = cone
    for (const v of foesOf(a)) {
      if (v.role === 'escort' && v.team === a.team) continue
      // Боты не захватывают только что появившегося (a.calm после возрождения).
      if (a.ai && v.calm > 0) continue
      const to = sub(v.pos, a.pos), d = len(to)
      if (d < 150 || d > sp.lockR) continue
      const c = dot(look, mul(to, 1 / d))
      if (c > bs && clear(W, a.pos, v.pos)) { bs = c; best = v }
    }
    const lockT = sp.lockT * (a.ai ? a.ai.lockMul : 1)
    if (best && best === L.target) L.p = Math.min(1, L.p + dt / lockT)
    else if (best && (!L.target || L.p < 0.15)) { L.target = best; L.p = dt / lockT }
    else { L.p = Math.max(0, L.p - dt * 1.9); if (L.p <= 0) L.target = null }
    const was = L.locked
    L.locked = !!L.target && L.p >= 1
    if (L.locked && !was && a.role === 'player') ctx.ev({ type: 'lock', a, target: L.target })
    if (L.target && L.p > 0 && !was && L.p <= dt / lockT + 1e-6 && a.role === 'player') ctx.ev({ type: 'locking', a, target: L.target })
    // Тот, на кого наводятся: знает, что его ведут (сигнал у игрока).
    if (L.target && isAir(L.target) && L.p > 0.35) L.target.lockedBy = Math.max(L.target.lockedBy, L.p)
  }

  // ---------- ракеты ----------
  function missile(a, target) {
    const sp = SPEC[a.kind]
    if (a.missiles <= 0 || a.mslT > 0) return null
    a.missiles--
    a.mslT = 0.6
    const t = target || (a.lock.locked ? a.lock.target : null)
    const side = a.missiles % 2 ? 1 : -1
    const at = add(a.pos, qRot(a.q, [side * 2.4, -1.2, 0]))
    const f = a.kind === 'heli' && a.aim ? a.aim : fwdOf(a.q)
    const m = { id: S.mslN++, pos: at, dir: f.slice(), speed: Math.max(60, len(a.vel)) + 30, owner: a, team: a.team, target: t, guided: !!t, life: MISSILE_LIFE, maxV: sp.mslV, turn: sp.mslTurn * (a.ai ? 0.78 : 1), ground: !!t && t.type === 'ground', trail: [] }
    S.missiles.push(m)
    if (a.shield) a.shield = 0
    a.calm = 0
    a.lock.p = 0; a.lock.locked = false; a.lock.target = null
    ctx.ev({ type: 'missile', a, m, target: t })
    return m
  }
  function moveMissile(m, dt) {
    m.life -= dt
    m.speed = Math.min(m.maxV, m.speed + 340 * dt)
    const t = m.target
    if (m.guided && t && (t.alive || t.flare)) {
      const tv = t.vel || [0, 0, 0]
      const aimAt = leadPoint(m.pos, mul(m.dir, m.speed), t.pos, tv, m.speed)
      const want = norm(sub(aimAt, m.pos))
      // Цель ушла из поля зрения головки (больше ~80°): ракета теряет её.
      if (dot(m.dir, want) < 0.18) m.guided = false
      else m.dir = turnToward(m.dir, want, m.turn * dt)
    } else if (m.guided) m.guided = false
    m.pos = madd(m.pos, m.dir, m.speed * dt)
    // Подрыв у цели (ловушка гасит ракету без вреда).
    if (t && m.guided && dist(m.pos, t.pos) < (t.flare ? 14 : MSL_FUSE + (t.r || 0) * 0.5)) {
      if (t.flare) { boom(m.pos, 'missile', 0, null); return false }
      damage(t, MSL_DMG * (m.owner.dmgK || 1), m.owner, m.pos, 'missile')
      boom(m.pos, 'missile', 0, null)
      return false
    }
    // Проходя рядом с чужим самолётом без захвата, тоже рвётся (неконтактный взрыватель).
    if (!m.guided) for (const v of S.air) {
      if (!v.alive || v.team === m.team || dist(v.pos, m.pos) > MSL_FUSE) continue
      damage(v, MSL_DMG * 0.8, m.owner, m.pos, 'missile'); boom(m.pos, 'missile', 0, null); return false
    }
    if (!W.space && m.pos[1] < W.floor(m.pos[0], m.pos[2])) { boom([m.pos[0], W.floor(m.pos[0], m.pos[2]), m.pos[2]], 'missile', 30, m.owner, 90); return false }
    if (W.space && W.rockAt(m.pos[0], m.pos[1], m.pos[2])) { boom(m.pos, 'missile', 0, null); return false }
    if (m.life <= 0) { boom(m.pos, 'pop', 0, null); return false }
    return true
  }

  // ---------- ловушки ----------
  // Пачка из двух ловушек; каждая ведомая на этого игрока ракета в 1600 м с вероятностью уходит на ловушку.
  function flare(a) {
    if (a.flares <= 0 || a.flareT > 0) return false
    a.flares--
    a.flareT = 0.75
    const back = mul(fwdOf(a.q), -1)
    const made = []
    for (const s of [-1, 1]) {
      const r = qRot(a.q, [s, -0.4, 0.3])
      const f = { flare: true, pos: a.pos.slice(), vel: add(mul(a.vel, 0.55), add(mul(r, 28), mul(back, 12))), life: FLARE_LIFE, team: a.team, owner: a }
      S.flares.push(f); made.push(f)
    }
    const chance = a.role === 'player' || a.team === 0 ? 0.86 : ctx.diff.decoy
    for (const m of S.missiles) {
      if (m.target !== a || !m.guided || dist(m.pos, a.pos) > 1600) continue
      if (rng() < chance) m.target = made[(rng() * 2) | 0]
    }
    ctx.ev({ type: 'flare', a })
    return true
  }

  // ---------- бомбы и НУРС ----------
  function ord(a) {
    if (a.bombs <= 0 || a.ordT > 0) return null
    a.bombs--
    const kind = SPEC[a.kind].bombR >= 40 ? 'bomb' : 'rocket'
    a.ordT = kind === 'bomb' ? 0.45 : 0.18
    const f = a.kind === 'heli' && a.aim ? a.aim : fwdOf(a.q)
    const side = a.bombs % 2 ? 1 : -1
    const at = add(a.pos, qRot(a.q, kind === 'bomb' ? [0, -1.8, 0] : [side * 2.2, -1, -1]))
    const b = { kind, pos: at, vel: kind === 'bomb' ? a.vel.slice() : madd(a.vel, f, 280), owner: a, team: a.team, life: 30 }
    S.bombs.push(b)
    if (a.shield) a.shield = 0
    ctx.ev({ type: 'ord', a, kind })
    return b
  }
  // Куда упадёт бомба, если сбросить сейчас (прицел на экране).
  function bombImpact(a) {
    let p = a.pos.slice(), v = a.vel.slice()
    for (let i = 0; i < 400; i++) {
      v = [v[0] * 0.999, v[1] - 9.81 * 0.05, v[2] * 0.999]
      p = madd(p, v, 0.05)
      if (W.space || p[1] < W.floor(p[0], p[2])) return W.space ? null : [p[0], W.floor(p[0], p[2]), p[2]]
    }
    return null
  }

  // ---------- урон ----------
  function damage(v, dmg, by, at, how) {
    if (!v || !v.alive || dmg <= 0) return
    if (v.shield > 0) return
    // Свои не бьют своих (кроме совсем случайного осколка бомбы: тоже нет, проще для игрока).
    if (by && by.team === v.team) return
    const k = v.role === 'player' ? ctx.hurtK : v.role === 'escort' ? 0.6 : 1
    v.hp = Math.max(0, v.hp - dmg * k)
    v.lastHitBy = by; v.lastHitT = S.t
    if (v.ai) v.ai.hurt = S.t
    ctx.hit(v, by, dmg * k, at, how)
    if (v.hp <= 0) ctx.kill(v, by, how)
  }
  // Взрыв: событие для вида и звука; r > 0 бьёт всех в радиусе (кроме своих хозяина).
  function boom(at, kind, r, owner, dmg = BOMB_DMG) {
    const water = W.sea && !W.space && at[1] < 2 && W.isWater(at[0], at[2])
    ctx.ev({ type: 'impact', at, kind, r, water })
    if (!(r > 0)) return
    for (const v of S.air.concat(S.ground)) {
      if (!v.alive || (owner && v.team === owner.team)) continue
      const d = dist(v.pos, at) - (v.r || 0) * 0.6
      if (d < r) damage(v, dmg * (1 - Math.max(0, d) / r) * (owner && owner.dmgK ? owner.dmgK : 1), owner, at, kind)
    }
  }

  // ---------- земля врага: зенитки и ракетные установки ----------
  function groundStep(g, dt) {
    if (!g.alive || g.role === 'target' || g.role === 'escort' || S.phase !== 'fight') return
    const foes = S.air.filter((u) => u.alive && u.team !== g.team)
    let tgt = null, td = Infinity
    for (const u of foes) { const d = dist(u.pos, g.pos); if (d < td) { td = d; tgt = u } }
    const R = g.role === 'aa' ? AA_R : SAM_R
    if (!tgt || td > R || !clear(W, add(g.pos, [0, 6, 0]), tgt.pos)) { g.lockP = Math.max(0, g.lockP - dt); g.aimT = null; return }
    const muzzle = add(g.pos, [0, 4, 0])
    const sp = 760
    const lp = leadPoint(muzzle, [0, 0, 0], tgt.pos, tgt.vel, sp)
    const d = norm(sub(lp, muzzle))
    g.aimYaw = Math.atan2(-d[0], -d[2]); g.aimPitch = Math.asin(clamp(d[1], -1, 1)); g.aimT = tgt
    if (g.role === 'aa') {
      g.burst -= dt
      if (g.burst < -2.2) g.burst = 1.0
      if (g.burst > 0 && (g.gunT -= dt) <= 0) {
        g.gunT = 1 / 5
        const err = (1 - ctx.diff.aa) * 0.08 + 0.022
        const dd = norm([d[0] + (rng() - 0.5) * err, d[1] + (rng() - 0.5) * err, d[2] + (rng() - 0.5) * err])
        if (S.shots.length < MAX_SHOTS) S.shots.push({ pos: muzzle, prev: muzzle.slice(), vel: mul(dd, sp), life: td / sp + 0.2, owner: g, team: g.team, dmg: 1.8, kind: 'flak', splash: 0, flak: true, n: S.shotN++ })
      }
      return
    }
    // Ракетная установка: ведёт цель SAM_LOCK секунд (цель слышит сигнал), пускает одну ракету, перезарядка.
    g.reload -= dt
    if (g.reload > 0) return
    g.lockP = Math.min(1, g.lockP + dt / SAM_LOCK)
    if (g.lockP > 0.3) tgt.lockedBy = Math.max(tgt.lockedBy, g.lockP)
    if (g.lockP >= 1) {
      g.lockP = 0; g.reload = SAM_RELOAD
      const m = { id: S.mslN++, pos: add(g.pos, [0, 5, 0]), dir: [0, 1, 0], speed: 120, owner: g, team: g.team, target: tgt, guided: true, life: MISSILE_LIFE, maxV: 520, turn: 2.3, ground: false, sam: true, trail: [] }
      S.missiles.push(m)
      ctx.ev({ type: 'missile', a: g, m, target: tgt })
    }
  }

  // ---------- шаг снарядов ----------
  function shotHits(s, a, b) {
    // Отрезок a→b против сфер машин; самая близкая цель.
    const ab = sub(b, a), L2 = dot(ab, ab) || 1
    let best = null, bt = 2
    const test = (v, r) => {
      if (!v.alive || v === s.owner || v.team === s.team) return
      const t = clamp(dot(sub(v.pos, a), ab) / L2, 0, 1)
      const c = madd(a, ab, t)
      if (dist(c, v.pos) < r && t < bt) { bt = t; best = v }
    }
    for (const v of S.air) test(v, v.r)
    for (const g of S.ground) test(g, g.r)
    return best
  }
  function step(dt) {
    for (const a of S.air) {
      a.gunT = Math.max(0, a.gunT - dt); a.mslT = Math.max(0, a.mslT - dt); a.flareT = Math.max(0, a.flareT - dt); a.ordT = Math.max(0, a.ordT - dt)
      if (a.gunLock > 0) { a.gunLock -= dt; if (a.gunLock <= 0) a.heat = 0.55 }
      if (!a.firing) a.heat = Math.max(0, a.heat - dt * 0.34)
    }
    // Пули: отрезок за шаг; попадание, земля, вода.
    let n = 0
    for (const s of S.shots) {
      s.life -= dt
      s.prev = s.pos
      if (s.kind === 'fire') s.vel = [s.vel[0], s.vel[1] - 9.81 * 0.35 * dt, s.vel[2]]
      s.pos = madd(s.pos, s.vel, dt)
      let keep = s.life > 0
      if (keep) {
        const v = shotHits(s, s.prev, s.pos)
        if (v) {
          if (s.splash) boom(v.pos, 'fire', s.splash, s.owner, s.dmg)
          else damage(v, s.dmg, s.owner, s.pos.slice(), s.flak ? 'flak' : 'gun')
          keep = false
        } else if (!W.space && s.pos[1] < W.floor(s.pos[0], s.pos[2])) {
          ctx.ev({ type: 'puff', at: [s.pos[0], W.floor(s.pos[0], s.pos[2]), s.pos[2]], water: W.isWater(s.pos[0], s.pos[2]), kind: s.kind })
          if (s.splash) boom(s.pos, 'fire', s.splash, s.owner, s.dmg)
          keep = false
        } else if (s.flak && s.life < 0.25) {
          // Зенитный снаряд рвётся облачком у цели: осколки рядом.
          for (const v of S.air) if (v.alive && v.team !== s.team && dist(v.pos, s.pos) < 16) damage(v, 1.6, s.owner, s.pos.slice(), 'flak')
          ctx.ev({ type: 'flak', at: s.pos.slice() })
          keep = false
        }
      }
      if (keep) S.shots[n++] = s
    }
    S.shots.length = n
    S.missiles = S.missiles.filter((m) => moveMissile(m, dt))
    S.flares = S.flares.filter((f) => { f.life -= dt; f.vel = [f.vel[0] * 0.985, f.vel[1] - 9.81 * 0.4 * dt, f.vel[2] * 0.985]; f.pos = madd(f.pos, f.vel, dt); return f.life > 0 })
    S.bombs = S.bombs.filter((b) => {
      b.life -= dt
      if (b.kind === 'bomb') b.vel = [b.vel[0] * (1 - 0.02 * dt), b.vel[1] - 9.81 * dt, b.vel[2] * (1 - 0.02 * dt)]
      else b.vel = [b.vel[0], b.vel[1] - 9.81 * 0.15 * dt, b.vel[2]]
      const prev = b.pos
      b.pos = madd(b.pos, b.vel, dt)
      // НУРС рвётся и от прямого попадания.
      if (b.kind === 'rocket') { const v = shotHits({ owner: b.owner, team: b.team }, prev, b.pos); if (v) { boom(b.pos, 'rocket', SPEC[b.owner.kind || 'heli'].bombR, b.owner, ROCKET_DMG); return false } }
      if (!W.space && b.pos[1] <= W.floor(b.pos[0], b.pos[2])) {
        const y = W.floor(b.pos[0], b.pos[2])
        boom([b.pos[0], y, b.pos[2]], b.kind, b.kind === 'bomb' ? SPEC[b.owner.kind || 'jet'].bombR : SPEC[b.owner.kind || 'heli'].bombR, b.owner, b.kind === 'bomb' ? BOMB_DMG : ROCKET_DMG)
        return false
      }
      return b.life > 0
    })
    for (const g of S.ground) groundStep(g, dt)
  }

  return { gun, lockStep, missile, flare, ord, step, damage, boom, bombImpact, foesOf }
}
