/*
 * genre-flight-bot.js: пилоты-боты движка полётов genre-flight.js и бот проверки. Без three и DOM.
 *
 * Бой в воздухе: выбор цели, погоня с упреждением (lead pursuit) и огонь, когда нос на упреждении; на малой
 * скорости разгон (энергию не теряют), обгон цели вплотную: уход и разворот; попали: отворот (break) с
 * форсажем; ракета на хвосте: ловушки и резкий вираж; земля близко или край зоны: выход. Ведомые держатся у
 * крыла игрока и бьют тех, кто на него сел. В escort часть врагов охотится за подопечными.
 * Вертолёт-бот висит в стороне от цели на своей высоте и стреляет с места.
 *
 *   airBrain(sim, a, dt) -> ввод того же вида, что у игрока ({ aim, thrSet, boost, fire, missile, flare, ... })
 *   autoPilot(sim, dt)   -> ввод игрока от того же мозга (тесты на node: бой ботов до конца)
 */
import { SPEC, clamp, add, sub, mul, dot, norm, len, dist, madd, fwdOf, rightOf, upOf, leadPoint, yawOf, wrap } from './genre-flight-math.js'

const NEAR_GROUND = 140
// Сколько врагов разом гонится за игроком (остальные ждут поодаль или бьют союзников): иначе пятеро на одного.
const ON_PLAYER = { easy: 1, normal: 2, hard: 3 }
function pickTarget(sim, a) {
  const S = sim.S, G = sim.T.goal
  let best = null, bs = Infinity
  // Охотник за подопечными (escort): сначала они.
  const pool = a.ai.raider ? S.air.filter((u) => u.alive && u.role === 'escort').concat(S.ground.filter((g) => g.alive && g.role === 'escort')) : []
  const list = pool.length ? pool : S.air.filter((u) => u.alive && u.team !== a.team)
  for (const u of list) {
    if (u.team === a.team) continue
    let d = dist(u.pos, a.pos)
    if (u === a.ai.target) d *= 0.7
    // Только что появился: сначала другие цели.
    if (u.calm > 0) d *= 2.5
    // Не наваливаться всем на одного: за кем уже двое, тот дальше.
    const on = S.air.filter((x) => x !== a && x.alive && x.ai && x.ai.target === u).length
    if (u === sim.player && u !== a.ai.target && on >= (ON_PLAYER[sim.T.difficulty] || 2)) continue
    d *= 1 + Math.max(0, on - 1) * 0.6
    if (G.type === 'strike' && u.type === 'ground') d *= 3
    if (d < bs) { bs = d; best = u }
  }
  return best
}

// Скорость цели глазами бота: догоняет настоящую за ai.lag с (сложность). Резкий вираж или горка сбивает
// упреждение, нос бота уходит мимо, и от его очереди можно увернуться; по прямой он попадает.
function seenVel(ai, T, dt) {
  const v = T.vel || [0, 0, 0]
  if (!ai.tv || ai.tvOf !== T) { ai.tv = v.slice(); ai.tvOf = T; return ai.tv }
  const k = Math.min(1, dt / Math.max(0.05, ai.lag || 0.6))
  for (let i = 0; i < 3; i++) ai.tv[i] += (v[i] - ai.tv[i]) * k
  return ai.tv
}

// Предсказанная высота над землёй через t секунд (боты не врезаются в горы).
function clearance(sim, a, t) {
  const W = sim.W
  if (W.space) return 1e9
  let lo = 1e9
  for (const k of [0, t * 0.5, t]) {
    const p = madd(a.pos, a.vel, k)
    lo = Math.min(lo, p[1] - W.floor(p[0], p[2]))
  }
  return lo
}

export function airBrain(sim, a, dt) {
  const S = sim.S, W = sim.W, ai = a.ai, sp = SPEC[a.kind]
  const out = { aim: null, thrSet: 0.85, boost: false, fire: false, missile: false, flare: false, bomb: false, fwd: 0, strafe: 0, lift: 0 }
  const f = fwdOf(a.q)
  ai.noise += dt
  // Подопечный-бомбардировщик: летит по пути.
  if (a.role === 'escort') return escortFly(sim, a, out)
  // Отсчёт до боя: прямо.
  if (S.phase !== 'fight') { out.thrSet = 0.8; out.aim = guard(sim, a, norm([f[0], 0, f[2]]), out); return heliOr(a, out, null) }
  // Цель раз в ~1.2 с.
  if ((ai.pickT -= dt) <= 0 || !ai.target || !ai.target.alive) { ai.pickT = 1.2 + ai.rnd() * 0.6; ai.target = pickTarget(sim, a) }
  const T = ai.target
  // Ракета на хвосте: ловушки (раз на ракету, с вероятностью сложности) и вираж.
  for (const m of S.missiles) {
    if (m.target !== a || !m.guided) continue
    const d = dist(m.pos, a.pos)
    if (d < 1300 && !ai.flared.has(m.id)) { ai.flared.add(m.id); if (ai.rnd() < ai.flareP) out.flare = true; ai.state = 'evade'; ai.until = S.t + 2.2; ai.side = ai.rnd() < 0.5 ? -1 : 1 }
  }
  // Попали: отворот.
  if (ai.hurt && S.t - ai.hurt < 0.15 && ai.state !== 'evade' && ai.rnd() < 0.55) { ai.state = 'evade'; ai.until = S.t + 1.4 + ai.rnd() * 1.2; ai.side = ai.rnd() < 0.5 ? -1 : 1 }
  if (ai.state !== 'engage' && S.t > ai.until) ai.state = 'engage'

  if (a.kind === 'heli') return heliBrain(sim, a, out, T, dt)

  let aim = null
  const sp0 = len(a.vel)
  // Ведомый: строй у крыла игрока, пока рядом нет врагов.
  const P = sim.player
  if (a.role === 'ally' && P && P.alive && (!T || dist(T.pos, P.pos) > 2600) && ai.state === 'engage') {
    const pr = rightOf(P.q), pf = fwdOf(P.q)
    const slot = madd(madd(madd(P.pos, pr, ai.wing * (40 + ai.slot * 35)), pf, -30 - ai.slot * 25), [0, 1, 0], 6 * ai.slot)
    const want = madd(slot, P.vel, 1.2)
    aim = norm(sub(want, a.pos))
    const d = dist(slot, a.pos), ahead = dot(sub(slot, a.pos), f)
    out.thrSet = clamp(P.thr / 1.0 + (ahead > 0 ? d / 400 : -d / 300), 0.2, 1)
    out.boost = ahead > 600
  } else if (T) {
    const to = sub(T.pos, a.pos), d = len(to), dir = mul(to, 1 / (d || 1))
    const lead = leadPoint(a.pos, a.vel, T.pos, seenVel(ai, T, dt), sp.bulletV)
    // Ошибка прицела бота: медленно гуляет.
    const e = ai.aimErr * d
    const wob = [Math.sin(ai.noise * 0.9 + ai.seed) * e, Math.sin(ai.noise * 1.3 + ai.seed * 2) * e * 0.6, Math.cos(ai.noise * 0.7 + ai.seed) * e]
    const leadAt = add(lead, wob)
    const behindMe = dot(dir, f) < -0.3
    if (ai.state === 'evade') {
      const r = rightOf(a.q)
      aim = norm(add(add(f, mul(r, ai.side * 1.6)), [0, 0.15, 0]))
      out.boost = true; out.thrSet = 1
    } else if (ai.state === 'extend') {
      aim = norm([f[0], Math.max(-0.05, f[1] * 0.3), f[2]]); out.boost = true; out.thrSet = 1
    } else {
      // Обогнал вплотную: уйти и развернуться; скорость упала: разгон пологим снижением.
      if (d < 170 && dot(sub(T.vel || [0, 0, 0], a.vel), dir) < -20) { ai.state = 'extend'; ai.until = S.t + 2.2 }
      else if (sp.min > 0 && sp0 < sp.min * 1.3 && !W.space) { ai.state = 'extend'; ai.until = S.t + 1.6 }
      else if (behindMe && d < 900 && T.type === 'air' && ai.rnd() < dt * 1.5) { ai.state = 'evade'; ai.until = S.t + 1.8; ai.side = ai.rnd() < 0.5 ? -1 : 1 }
      aim = d < 1600 ? norm(sub(leadAt, a.pos)) : dir
      // Энергия: у сильных ботов горка, если цель выше и скорости хватает.
      if (ai.energy && T.pos[1] > a.pos[1] + 200 && sp0 > sp.cruise) aim = norm(add(aim, [0, 0.3, 0]))
      const closing = -dot(sub(T.vel || [0, 0, 0], a.vel), dir)
      out.thrSet = d > 1400 ? 1 : closing > 70 ? 0.55 : 0.92
      out.boost = d > 2600 && a.boostHeat < 0.7
      const aimDot = dot(f, norm(sub(leadAt, a.pos)))
      out.fire = d < ai.fire && aimDot > ai.gunDot && T.alive
      const inAir = S.missiles.filter((m) => m.target === T && m.team === a.team && m.guided).length
      if (a.lock.locked && a.lock.target === T && d > 400 && a.missiles > 0 && S.t > ai.mslAt && inAir < (T.role === 'player' ? ai.inbound : 2)) {
        ai.mslAt = S.t + 6 + ai.rnd() * 6
        if (ai.rnd() < ai.mslP) out.missile = true
      }
    }
  } else {
    // Целей нет: патруль к центру.
    aim = norm([-a.pos[0], (W.alt0 || 600) - a.pos[1], -a.pos[2]])
  }
  out.aim = guard(sim, a, aim || f, out)
  return out
}

// Край зоны: домой; земля близко: вверх (главнее всего); в космосе мимо астероидов.
export function guard(sim, a, aim, out, near = NEAR_GROUND) {
  const W = sim.W, sp = SPEC[a.kind]
  if (sp.hover) return aim
  if (Math.hypot(a.pos[0], a.pos[2]) > W.R * 0.92) aim = norm(add(aim, mul(norm([-a.pos[0], 0, -a.pos[2]]), 1.5)))
  // В космосе край и по высоте (половина радиуса).
  if (W.space && Math.abs(a.pos[1]) > W.R * 0.42) aim = norm(add(aim, [0, -Math.sign(a.pos[1]) * 1.5, 0]))
  const c = clearance(sim, a, 3.2)
  if (c < near) {
    const up = clamp((near - c) / near, 0, 1)
    aim = norm(add([aim[0], Math.max(aim[1], 0), aim[2]], [0, 0.4 + up * 1.6, 0]))
    out.fire = false
    if (c < 60) { out.thrSet = 1; out.boost = sp.min > 0 }
  }
  if (W.space) { const k = W.rockAt(a.pos[0] + a.vel[0] * 2, a.pos[1] + a.vel[1] * 2, a.pos[2] + a.vel[2] * 2, 30); if (k) aim = norm(add(aim, mul(norm(sub(a.pos, [k.x, k.y, k.z])), 2))) }
  return aim
}

// Вертолёт-бот: держится на 500..900 м от цели, на высоте 80..140 м над землёй, бортом не подставляется.
function heliBrain(sim, a, out, T, dt) {
  const W = sim.W, ai = a.ai
  const hf = [-Math.sin(a.hy), 0, -Math.cos(a.hy)]
  const ground = W.floor(a.pos[0], a.pos[2])
  const altWant = ground + 90 + (ai.seed % 5) * 12
  out.lift = clamp((altWant - a.pos[1]) / 30, -1, 1)
  if (!T) { out.aim = hf; return out }
  const to = sub(T.pos, a.pos), d = len(to)
  const lead = leadPoint(a.pos, a.vel, T.pos, seenVel(ai, T, dt), SPEC.heli.bulletV)
  const e = ai.aimErr * d
  out.aim = norm(add(sub(lead, a.pos), [Math.sin(ai.noise) * e, 0, Math.cos(ai.noise * 1.1) * e]))
  out.fwd = d > 900 ? 1 : d < 450 ? -0.6 : 0
  out.strafe = Math.sin(ai.noise * 0.4 + ai.seed) > 0 ? 0.7 : -0.7
  if (ai.state === 'evade') { out.strafe = ai.side; out.lift = 1 }
  out.fire = d < 1100 && dot(hf, norm([to[0], 0, to[2]])) > 0.93
  if (a.lock.locked && d > 300 && a.missiles > 0 && sim.S.t > ai.mslAt) { ai.mslAt = sim.S.t + 7; out.missile = ai.rnd() < ai.mslP }
  return out
}
function heliOr(a, out) { if (a.kind === 'heli') { out.fwd = 0.3; out.aim = [-Math.sin(a.hy), 0, -Math.cos(a.hy)] } return out }

// Бомбардировщик подопечный: по точкам пути, ровно, ловушки от ракет.
function escortFly(sim, a, out) {
  const S = sim.S, ai = a.ai
  const path = S.escortPath
  const pts = path.pts
  let k = pts.findIndex((p) => p.z < a.pos[2] - 50)
  if (k < 0) k = pts.length - 1
  const p = pts[k]
  out.aim = norm([p.x - a.pos[0] + (ai.slot || 0) * 60, p.y + (ai.slot || 0) * 15 - a.pos[1], p.z - a.pos[2]])
  // Газ под скорость пути (прогресс считается по нему).
  const P = SPEC[a.kind], lo = P.space ? 0 : P.min * 0.85
  out.thrSet = clamp((path.speed - lo) / Math.max(1, P.max - lo), 0.05, 1)
  for (const m of S.missiles) if (m.target === a && m.guided && dist(m.pos, a.pos) < 1000 && !ai.flared.has(m.id)) { ai.flared.add(m.id); out.flare = ai.rnd() < 0.5 }
  return out
}

// Игрок под управлением того же мозга (тесты и проверка движка без браузера).
export function autoPilot(sim, dt) {
  const P = sim.player
  if (!P.ai) { P.ai = sim.newBrain(P, 'normal'); P.ai.flareP = 1 }
  const o = airBrain(sim, P, dt)
  if (sim.T.goal.type === 'race') {
    const r = sim.S.rings[sim.S.ringI]
    if (r) o.aim = norm(sub([r.x, r.y, r.z], P.pos))
    o.fire = false
  }
  if (sim.T.goal.type === 'strike') {
    const g = sim.S.ground.find((x) => x.alive && x.role === 'target')
    if (g && (!o.fire || dist(g.pos, P.pos) < 2500)) {
      const to = sub(g.pos, P.pos), d = len(to)
      const heli = P.kind === 'heli'
      o.aim = heli || d < 1800 ? norm(to) : norm(sub([g.pos[0], g.pos[1] + 500, g.pos[2]], P.pos))
      const at = sim.bombImpact(P)
      o.bomb = P.bombs > 0 && (heli ? d < 900 && dot(P.gunDir || fwdOf(P.q), norm(to)) > 0.97 : !!at && dist(at, g.pos) < 60)
      o.fire = d < 1100 && dot(heli ? P.gunDir || fwdOf(P.q) : fwdOf(P.q), norm(to)) > 0.985
      if (P.lock.locked && P.lock.target === g) o.missile = true
      if (heli) { o.fwd = d > 650 ? 1 : d < 350 ? -0.5 : 0; o.lift = clamp((sim.W.floor(P.pos[0], P.pos[2]) + 110 - P.pos[1]) / 30, -1, 1) }
    }
  }
  o.aim = guard(sim, P, o.aim || fwdOf(P.q), o, sim.T.goal.type === 'race' ? 35 : NEAR_GROUND)
  return o
}
export { yawOf, wrap, upOf }
