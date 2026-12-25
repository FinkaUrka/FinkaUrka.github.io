/*
 * genre-behind-battle-match.js: правила командного матча боя на технике (mode: 'battle') поверх общих модулей
 * team-match.js (время, очки, запас, лента, помощь, серии), team-zones.js (круги захвата) и team-respawn.js
 * (возвращение с щитом). Без DOM и three; случайность только через io.rnd.
 *
 *   const M = makeBattleMatch(T, A, io)   // io: { S, emit(e), end(won, why), revive(u, at), rnd() }
 *   M.reset(); M.step(h); M.damage(w, by, dmg); M.kill(w, by) → true, если w вернётся; M.fired(u); M.shielded(u)
 *   M.prio(f) множитель цели в think (0.45 у берущего круг), M.job(u, target) → { goal } | null (задача бота)
 *   M.zones() круги для вида и радара, M.snap() время, запас, ожидание игрока, M.board() итоговая таблица
 *
 * Лента подбитых, помощь (+50, кто ранил жертву за 10 с), «несколько подряд» и серии идут во всех целях (только
 * события, ход боя прежний). Остальное включают только новые поля цели (goal.match: limit, overtime, respawn,
 * tickets, repair, hitReset, both, radius) и цель domination; темы без них играют как раньше.
 *   - время: limit секунд; кончилось: побеждает сторона с большим запасом (с запасом) или счётом, при равенстве с
 *     большим числом живых; поровну: овертайм 30 с (overtime: true, первый подбитый решает) или ничья;
 *   - возвращение: respawn секунд, на своей базе (в domination и на своей неоспоренной точке), щит 3 с или до
 *     первого выстрела; tickets: запас стороны, кончился: поражение;
 *   - захват базы через круги: time прежний смысл (секунды одного среднего), hitReset 0..1 попадание по берущему
 *     срезает долю, both: враг тоже берёт нашу базу, radius 10..25;
 *   - domination: точки A..C, около 25 с на один танк, запас уходит 0.4 в секунду за каждую точку разницы,
 *     подбитый стоит 6;
 *   - ремонт (repair): на своей базе 2 % брони в секунду через 3 с без урона, пока техника почти стоит;
 *   - задачи ботов раз в 1,5 с: базу берут, едут ближние двое и ещё по одному на каждого лишнего врага (до трёх),
 *     берущий круг важная цель, в круге не отступают и не прячутся, за 60 с до конца все едут к кругам.
 */
import { makeMatch } from './team-match.js'
import { makeCapture, weightOfClass } from './team-zones.js'
import { makeRespawn } from './team-respawn.js'
import { yawTo } from './genre-behind-battle-nav.js'

export const ASSIST_SCORE = 50
export const SHIELD_SEC = 3
export const OVERTIME_SEC = 30
export const DOM_BLEED = 0.4
export const DOM_LOSS = 6
export const TASK_EVERY = 1.5
export const LAST_CALL = 60
export const REPAIR_RATE = 0.02
export const REPAIR_CALM = 3
export const CAPTURER_PRIO = 0.45
const FIGHT_NEAR = 45
const NO_LIMIT = 1e9

export function makeBattleMatch(T, A, io) {
  const G = T.goal, X = T.texts || {}
  const on = !!G.match || G.type === 'domination'
  const dom = G.type === 'domination'
  const capMatch = on && G.type === 'capture'
  const limit = on && G.limit ? G.limit : 0
  let match, cap, rs, taskT = 0
  const S = () => io.S

  function zonesOf() {
    if (dom) return A.points.map((p) => ({ id: p.id, label: p.label, x: p.x, z: p.z, r: G.radius || p.r, owner: -1, time: G.time || 25, flips: true }))
    if (!capMatch) return []
    const b = A.bases, r = (k) => G.radius || b[k].r
    const list = [{ id: 'them', label: '', x: b.them.x, z: b.them.z, r: r('them'), owner: 1, time: G.time, flips: false }]
    if (G.both) list.push({ id: 'us', label: '', x: b.us.x, z: b.us.z, r: r('us'), owner: 0, time: G.time, flips: false })
    return list
  }

  function reset() {
    const tickets = dom ? G.tickets : on && G.tickets ? G.tickets : 0
    match = makeMatch({ limit: limit || NO_LIMIT, count: 0, overtime: on && G.overtime ? OVERTIME_SEC : 0, tickets, bleed: dom ? DOM_BLEED : 0, loss: dom ? DOM_LOSS : 1 })
    const zs = zonesOf()
    cap = zs.length ? makeCapture(zs, { hitReset: G.hitReset || 0 }) : null
    rs = on && G.respawn ? makeRespawn({ delay: G.respawn, shield: SHIELD_SEC }) : null
    taskT = 0
    for (const u of S().units) meet(u)
  }

  const nameOf = (u) => u.name || (u.role === 'player' ? T.vehicle.name || X.you || '' : '#' + u.id)
  const meet = (u) => (u ? match.join({ id: u.id, team: u.team, name: nameOf(u) }) : null)
  const unitById = (id) => S().units.find((u) => u.id === id) || null
  // Свой танк (по сети у каждого свой: io.player), иначе первый.
  const player = () => (io.player ? io.player() : S().units[0])

  function finish(o) {
    if (!o || S().over) return
    if (o.winner === 0) io.end(true, o.reason)
    else if (o.winner === 1) io.end(false, o.reason)
    else { S().draw = true; io.end(false, 'draw') }
  }

  function damage(w, by, dmg) {
    if (!(dmg > 0)) return
    meet(w); meet(by)
    match.damage(by, w, dmg, S().t)
    if (cap && by && by.team !== w.team && cap.hit(w.id) > 0) io.emit({ type: 'zoneHit', u: w, by })
  }

  function kill(w, by) {
    meet(w); meet(by)
    const r = match.kill(by, w, S().t, null, '')
    if (r) {
      const assist = r.assist.map(unitById).filter(Boolean)
      io.emit({ type: 'feed', killer: by || null, victim: w, assist })
      // Помощь каждому человеку (по сети их несколько), счёт общий.
      for (const a of assist) if (a.role === 'player') { S().score += ASSIST_SCORE; io.emit({ type: 'assist', u: a, victim: w }) }
      if (by && r.multi >= 2) io.emit({ type: 'multi', u: by, n: r.multi })
      if (by && r.streak) io.emit({ type: 'streak', u: by, n: r.streak })
    }
    const back = !!rs && rs.died(w, S().t)
    if (back) io.emit({ type: 'down', u: w, by: by || null, wait: G.respawn })
    if (r && r.over) finish(r.over)
    return back
  }

  // ---------- шаг ----------
  const capUnits = []
  function capStep(h) {
    const units = S().units
    capUnits.length = units.length
    units.forEach((u, i) => { capUnits[i] = { id: u.id, team: u.team, x: u.x, z: u.z, alive: u.alive, weight: weightOfClass(u.kind === 'tank' ? u.cls : 'medium') } })
    for (const e of cap.step(h, capUnits)) {
      const z = cap.zones.find((q) => q.id === e.zone)
      io.emit({ type: 'zone', ev: e.type, zone: e.zone, label: z ? z.label : '', team: e.team, from: e.from, p: e.p, by: e.by, base: !!z && !z.flips })
      // Прежнее событие захвата базы (ход в процентах) для своего кода и экрана.
      if (z && !z.flips && e.type === 'progress') io.emit({ type: 'capture', team: e.team, p: Math.round(e.p * 100) / 100 })
      if (e.type === 'taken' && z && !z.flips) return io.end(e.team === 0, 'capture')
    }
  }

  // Время вышло поровну по счёту или запасу: решает число живых.
  function timeTie(h) {
    if (!limit || match.phase !== 'fight' || match.time > h) return
    const m = match.snap(), a = G.tickets || dom ? m.tickets : m.score
    if (a[0] !== a[1]) return
    const alive = [0, 1].map((t) => S().units.filter((u) => u.alive && u.team === t).length)
    if (alive[0] !== alive[1]) { match.finish(alive[0] > alive[1] ? 0 : 1, 'time'); finish({ winner: alive[0] > alive[1] ? 0 : 1, reason: 'time' }) }
  }

  function step(h) {
    const s = S()
    if (s.over || s.phase !== 'fight') return
    if (cap) { capStep(h); if (s.over) return }
    if (!on) return
    timeTie(h)
    if (s.over) return
    for (const e of match.step(h, dom ? cap.held(0) - cap.held(1) : 0)) {
      if (e.type === 'phase' && e.phase === 'overtime') io.emit({ type: 'overtime' })
      if (e.type === 'over') return finish(e)
    }
    if (rs) for (const u of rs.step(h)) back(u)
    if (G.repair) repair(h)
    if ((taskT -= h) <= 0) { taskT = TASK_EVERY; tasks() }
  }

  // Вернуть выбитого: на своей базе (места старта стороны), в domination ещё на своей неоспоренной точке.
  function back(u) {
    const places = A.spawns[u.team ? 'them' : 'us'].slice(0, 8).map((p) => ({ x: p.x, z: p.z }))
    if (dom) for (const z of cap.zones) if (z.owner === u.team && !cap.closed(z.id, u.team)) places.push({ x: z.x + Math.sin(u.id) * z.r * 0.5, z: z.z + Math.cos(u.id) * z.r * 0.5 })
    const p = rs.pick(u.team, places, S().units, io.rnd) || places[0]
    const q = A.push(p.x, p.z, u.body.r)
    io.revive(u, { x: q.x, z: q.z, yaw: yawTo(-q.x, -q.z) })
    io.emit({ type: 'respawn', u })
  }

  const repairOn = new Set()
  function repair(h) {
    const s = S()
    for (const u of s.units) {
      const b = A.bases[u.team ? 'them' : 'us']
      const ok = u.alive && u.hp < u.maxHp && Math.abs(u.speed) < 2 && s.t - u.hitT > REPAIR_CALM && Math.hypot(u.x - b.x, u.z - b.z) < b.r
      u.repairing = ok
      if (!ok) continue
      u.fix = (u.fix || 0) + u.maxHp * REPAIR_RATE * h
      const n = Math.floor(u.fix)
      if (n > 0) { u.fix -= n; u.hp = Math.min(u.maxHp, u.hp + n) }
      if (!repairOn.has(u.id)) { repairOn.add(u.id); io.emit({ type: 'repairing', u }) }
    }
    for (const id of repairOn) { const u = unitById(id); if (!u || !u.repairing) repairOn.delete(id) }
  }

  // ---------- задачи ботов ----------
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const threatened = (z, team) => z.owner === team && !z.done && z.capturing === 1 - team && (z.points > 0 || z.inIds[1 - team].length > 0)
  function tasks() {
    const s = S()
    for (const u of s.units) if (u.ai) u.ai.task = null
    if (!cap) return
    const late = limit && match.time <= LAST_CALL
    for (const team of [0, 1]) {
      const bots = s.units.filter((u) => u.alive && u.ai && u.team === team)
      const free = new Set(bots)
      // Базу или точку берут: ближние двое и по одному на каждого лишнего врага в круге, всего до трёх.
      for (const z of cap.zones) {
        if (!threatened(z, team)) continue
        const n = Math.max(2, Math.min(3, 1 + z.inIds[1 - team].length))
        const near = [...free].sort((a, b) => dist(a, z) - dist(b, z)).slice(0, n)
        for (const u of near) { u.ai.task = { x: z.x, z: z.z, r: z.r, urgent: true }; free.delete(u) }
      }
      const targets = cap.zones.filter((z) => !z.done && z.owner !== team)
      const own = cap.zones.filter((z) => !z.done && z.owner === team)
      for (const u of free) {
        if (!dom) {
          // Захват базы: враги-защитники стоят у себя (прежнее ai.defend), свои через одного едут брать.
          if (u.ai.defend) continue
          if (team === 0 && u.id % 2 && !late) continue
        }
        const list = targets.length ? targets : late || dom ? own : []
        if (!list.length) continue
        const sorted = list.slice().sort((a, b) => dist(a, u) - dist(b, u))
        const z = sorted[dom && sorted.length > 1 ? u.id % 2 : 0]
        u.ai.task = { x: z.x, z: z.z, r: z.r, urgent: !!late }
      }
    }
  }

  // Круг, который бот u берёт или держит от врага сейчас (в нём не отступает и не прячется).
  function zoneOf(u) {
    if (!cap || !u.alive) return null
    for (const z of cap.zones) {
      if (z.done || dist(u, z) >= z.r) continue
      if (z.owner !== u.team || z.capturing === 1 - u.team) return z
    }
    return null
  }

  function job(u, target) {
    if (!on || !cap || !u.ai) return null
    const z = zoneOf(u)
    if (z && target) return { goal: null }
    const task = u.ai.task
    if (!task) return z ? { goal: null } : null
    if (target && !task.urgent && dist(target, u) < FIGHT_NEAR) return null
    if (dist(u, task) < task.r * 0.55) return { goal: null }
    const a = u.id * 2.3
    return { goal: [task.x + Math.sin(a) * task.r * 0.35, task.z + Math.cos(a) * task.r * 0.35] }
  }

  function prio(f) {
    if (!cap) return 1
    for (const z of cap.zones) if (!z.done && z.capturing === f.team && z.capIds.includes(f.id)) return CAPTURER_PRIO
    return 1
  }

  // ---------- для экрана ----------
  function zones() {
    if (cap) return cap.snap().map((z) => ({ ...z, base: !z.flips }))
    if (G.type !== 'capture') return []
    const s = S(), b = A.bases
    return [
      { id: 'them', label: '', x: b.them.x, z: b.them.z, r: b.them.r, owner: 1, base: true, progress: s.base, capturing: s.base > 0 ? 0 : null, contested: false },
      { id: 'us', label: '', x: b.us.x, z: b.us.z, r: b.us.r, owner: 0, base: true, progress: 0, capturing: null, contested: false },
    ]
  }
  function snap() {
    const m = match.snap(), pl = player()
    return {
      on, limit, time: limit ? m.time : null, phase: m.phase, overtime: m.overtime, score: m.score,
      tickets: dom || (on && G.tickets) ? m.tickets : null, wait: rs ? rs.waitOf(pl) : null, shield: !!rs && rs.shielded(pl),
      held: cap ? [cap.held(0), cap.held(1)] : null,
    }
  }
  function board() {
    const pl = player()
    return match.board(cap ? cap.credit : null).map((r) => ({ ...r, me: r.id === pl.id }))
  }

  return {
    on, reset, step, damage, kill, job, prio, zones, snap, board,
    fired(u) { if (rs) rs.fired(u) },
    shielded(u) { return !!rs && rs.shielded(u) },
    waiting(u) { return !!rs && rs.waitOf(u) !== null },
    waitOf(u) { return rs ? rs.waitOf(u) : null },
    // Сеть, новый хозяин: выбитый до смены снова ждёт возвращения (очередь прежнего хозяина не пришла).
    requeue(u) { if (rs && u && !u.alive) rs.died(u, S().t) },
    // Сеть, новый хозяин: время, счёт, запас, таблица и круги с последнего снимка прежнего.
    restore(o) { if (!o) return; match.restore({ ...(o.ms || {}), board: o.bd }); if (cap && o.zs) cap.restore(o.zs) },
    get respawn() { return !!rs },
  }
}
