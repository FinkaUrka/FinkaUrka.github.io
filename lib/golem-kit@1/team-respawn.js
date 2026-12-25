/*
 * team-respawn.js: возвращение выбитых бойцов в командном бою (две команды 0 и 1), общее для боя на технике
 * (genre-behind, mode: 'battle') и шутера (genre-fps). Без DOM и three; случайность только через переданный rng.
 *
 * Два порядка:
 *   - wave: 0 — каждый возвращается сам через delay секунд после гибели;
 *   - wave > 0 — волнами: часы стороны пускаются с её первой потери и дальше тикают каждые wave секунд до конца
 *     боя; все, кто выбыл с прошлой волны, возвращаются вместе. Выбитый за миг до волны вернётся с ней.
 * tickets: 0 — возвращений без счёта; иначе у каждой стороны запас, гибель берёт из него одно возвращение, а кто
 * погиб при пустом запасе, остаётся вне боя (died вернёт false).
 * Вернувшийся неуязвим shield секунд или до своего первого выстрела (fired).
 * Место (pick): не ближе safe (15 м) к живому врагу и не на виду у него (seen — по желанию игры); если такого нет,
 * самое дальнее от врагов. Место с полем team чужой стороны не берётся.
 *
 *   const rs = makeRespawn({ delay: 5, wave: 0, shield: 3, tickets: 0 })
 *   rs.died(u, t)                      // u: { id, team } → true, если вернётся
 *   for (const u of rs.step(dt)) { const p = rs.pick(u.team, places, units, rng, seen); ... }
 *   rs.shielded(u); rs.fired(u); rs.left(team); rs.waitOf(u); rs.pending(team)
 */

export const RESPAWN_SAFE = 15

export function makeRespawn(opts = {}) {
  const delay = Math.max(0, opts.delay ?? 5)
  const wave = Math.max(0, opts.wave ?? 0)
  const shield = Math.max(0, opts.shield ?? 3)
  const tickets = Math.max(0, Math.floor(opts.tickets ?? 0))
  const safe = opts.safe ?? RESPAWN_SAFE
  let now = 0
  const pool = [tickets, tickets]
  // Часы волн каждой стороны: секунды до следующей волны, null до первой потери.
  const clock = [null, null]
  // Ждущие: id → { u, team, left } (left — свой отсчёт при wave: 0).
  const waiting = new Map()
  const shieldTill = new Map()
  const out = new Set()

  function died(u, t) {
    if (!u || (u.team !== 0 && u.team !== 1)) return false
    shieldTill.delete(u.id)
    if (waiting.has(u.id)) return true
    if (tickets > 0) {
      if (pool[u.team] <= 0) { out.add(u.id); return false }
      pool[u.team]--
    }
    if (wave > 0 && clock[u.team] === null) clock[u.team] = wave
    waiting.set(u.id, { u, team: u.team, at: Number.isFinite(t) ? t : now, left: delay })
    return true
  }

  function step(dt) {
    dt = Math.max(0, dt || 0)
    now += dt
    const due = []
    const came = [false, false]
    if (wave > 0) {
      for (const team of [0, 1]) {
        if (clock[team] === null) continue
        clock[team] -= dt
        if (clock[team] <= 0) { came[team] = true; clock[team] += wave }
      }
    }
    for (const [id, w] of waiting) {
      if (wave > 0) { if (!came[w.team]) continue }
      else if ((w.left -= dt) > 0) continue
      waiting.delete(id)
      shieldTill.set(id, now + shield)
      due.push(w.u)
    }
    return due
  }

  // Ближайший живой враг к месту: квадрат расстояния (Infinity, если врагов нет).
  function nearestFoe(p, team, foes) {
    let best = Infinity
    for (const f of foes || []) {
      if (!f || !f.alive || f.team === team) continue
      const d = (f.x - p.x) ** 2 + (f.z - p.z) ** 2
      if (d < best) best = d
    }
    return best
  }

  function pick(team, places, foes, rng, seen) {
    const list = (places || []).filter((p) => p && (p.team === undefined || p.team === null || p.team === team))
    if (!list.length) return null
    const free = list.filter((p) => nearestFoe(p, team, foes) >= safe * safe && !(seen && seen(p)))
    if (free.length) {
      const r = typeof rng === 'function' ? rng() : 0
      return free[Math.min(free.length - 1, Math.floor(r * free.length))]
    }
    // Безопасного нет: самое дальнее от врагов (при равенстве — первое по списку).
    let best = list[0], bestD = -1
    for (const p of list) {
      const d = nearestFoe(p, team, foes)
      if (d > bestD) { bestD = d; best = p }
    }
    return best
  }

  return {
    died, step, pick,
    shielded(u) { const till = u && shieldTill.get(u.id); return !!till && till > now },
    fired(u) { if (u) shieldTill.delete(u.id) },
    // Сколько возвращений осталось у стороны (Infinity — без счёта).
    left(team) { return tickets > 0 ? pool[team] : Infinity },
    // Секунды до возвращения (для экрана); null — не ждёт (в бою или выбыл совсем).
    waitOf(u) {
      const w = u && waiting.get(u.id)
      if (!w) return null
      return Math.max(0, wave > 0 ? clock[w.team] ?? 0 : w.left)
    },
    // Сколько бойцов стороны ждут возвращения; isOut — выбыл без возвращения (запас кончился).
    pending(team) { let n = 0; for (const w of waiting.values()) if (w.team === team) n++; return n },
    isOut(u) { return !!u && out.has(u.id) },
    get time() { return now },
  }
}
