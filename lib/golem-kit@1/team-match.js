/*
 * team-match.js: ход командного матча (две команды 0 и 1), общий для боя на технике (genre-behind, mode: 'battle')
 * и шутера (genre-fps): фазы, время, очки, запас (tickets), лента подбитых, помощь, серии, итоговая таблица.
 * Без DOM и three, без случайности.
 *
 * Фазы: count (отсчёт до боя, count секунд) → fight → overtime (если включено и время вышло вничью) → over.
 * Очки стороны — её подбитые враги (плюс score(team, n) от игры). Запас (tickets > 0): гибель стоит стороне loss,
 * а сторона, у которой меньше точек, теряет bleed в секунду за каждую точку разницы (step(dt, heldDiff), heldDiff =
 * held(0) − held(1)). Конец:
 *   - score: сторона набрала scoreLimit;
 *   - tickets: запас стороны кончился;
 *   - time: время вышло, у одной стороны больше запаса (с запасом) или очков (без него); поровну без овертайма —
 *     ничья (winner −1);
 *   - overtime: время вышло поровну, первый подбитый в овертайме решает; овертайм ограничен (overtime секунд,
 *     true — 60), дальше ничья.
 * Игра может закончить сама: finish(winner, reason) (например, база взята: reason 'base').
 *
 * kill(killer, victim, t, dmgLog, how) → { feed, assist: [id], multi, streak } | null:
 *   - assist — кто ранил жертву за ASSIST_WINDOW (10 с) до гибели, кроме убийцы и союзников жертвы;
 *   - multi — сколько подбитых подряд с промежутком не больше MULTI_WINDOW (3 с), 1 — одиночный;
 *   - streak — подбитые без своей гибели, отдаётся только на 3, 5, 7… (иначе 0); гибель её сбрасывает.
 * damage(from, to, amount, t) пополняет журнал урона (если игра не ведёт свой dmgLog: [{ from, to, amount, t }]).
 *
 *   const m = makeMatch({ limit: 300, scoreLimit: 0, tickets: 0, bleed: 0, overtime: true })
 *   m.join(u); const ev = m.step(dt, cap.held(0) - cap.held(1)); m.damage(a, b, 30, t); m.kill(a, b, t)
 *   m.board(cap.credit); m.result(cap.credit); m.snap()
 */

export const ASSIST_WINDOW = 10
export const MULTI_WINDOW = 3
export const OVERTIME_MAX = 60

const idOf = (u) => (u && typeof u === 'object' ? u.id : u)

export function makeMatch(opts = {}) {
  const limit = Math.max(1, opts.limit ?? 300)
  const scoreLimit = Math.max(0, opts.scoreLimit ?? 0)
  const tickets0 = Math.max(0, opts.tickets ?? 0)
  const bleed = Math.max(0, opts.bleed ?? 0)
  const loss = opts.loss ?? 1
  const overMax = opts.overtime === true ? OVERTIME_MAX : Math.max(0, +opts.overtime || 0)
  const countT = Math.max(0, opts.count ?? 3)

  const S = {
    phase: countT > 0 ? 'count' : 'fight', count: countT, time: limit, over: 0,
    score: [0, 0], tickets: [tickets0, tickets0], winner: null, reason: '', clock: 0,
  }
  const units = new Map()
  const log = []
  const unit = (u) => {
    const id = idOf(u)
    if (id === undefined || id === null) return null
    let s = units.get(id)
    if (!s) {
      s = { id, team: -1, name: '', kills: 0, deaths: 0, assists: 0, damage: 0, streak: 0, best: 0, chain: 0, lastKill: -Infinity }
      units.set(id, s)
    }
    if (u && typeof u === 'object') {
      if (u.team === 0 || u.team === 1) s.team = u.team
      if (u.name) s.name = String(u.name)
    }
    return s
  }
  const live = () => S.phase === 'fight' || S.phase === 'overtime'

  function end(winner, reason, ev) {
    if (S.phase === 'over') return
    S.phase = 'over'; S.winner = winner; S.reason = reason
    if (ev) ev.push({ type: 'over', winner, reason })
  }

  // Кто впереди по времени: с запасом — по запасу, без него — по очкам; −1 поровну.
  function leader() {
    const a = tickets0 > 0 ? S.tickets : S.score
    return a[0] > a[1] ? 0 : a[1] > a[0] ? 1 : -1
  }

  function checkTickets(ev) {
    if (tickets0 <= 0) return
    const dry = [S.tickets[0] <= 0, S.tickets[1] <= 0]
    if (dry[0] || dry[1]) end(dry[0] && dry[1] ? -1 : dry[0] ? 1 : 0, 'tickets', ev)
  }

  function step(dt, heldDiff = 0) {
    dt = Math.max(0, dt || 0)
    const ev = []
    if (S.phase === 'over') return ev
    S.clock += dt
    if (S.phase === 'count') {
      if ((S.count -= dt) > 0) return ev
      S.count = 0; S.phase = 'fight'
      ev.push({ type: 'phase', phase: 'fight' })
      return ev
    }
    if (tickets0 > 0 && bleed > 0 && heldDiff) {
      const loser = heldDiff > 0 ? 1 : 0
      S.tickets[loser] = Math.max(0, S.tickets[loser] - bleed * Math.abs(heldDiff) * dt)
      checkTickets(ev)
      if (S.phase === 'over') return ev
    }
    if (S.phase === 'fight') {
      S.time = Math.max(0, S.time - dt)
      if (S.time > 0) return ev
      const w = leader()
      if (w >= 0) end(w, 'time', ev)
      else if (overMax > 0) { S.phase = 'overtime'; S.over = overMax; ev.push({ type: 'phase', phase: 'overtime' }) }
      else end(-1, 'time', ev)
      return ev
    }
    // Овертайм: ждём первого подбитого; не дождались — ничья.
    if ((S.over -= dt) <= 0) { S.over = 0; end(-1, 'overtime', ev) }
    return ev
  }

  function damage(from, to, amount, t) {
    const a = unit(from), b = unit(to)
    if (!b || !(amount > 0)) return
    const at = Number.isFinite(t) ? t : S.clock
    if (a && a !== b && (a.team < 0 || a.team !== b.team)) a.damage += amount
    if (a && a !== b) log.push({ from: a.id, to: b.id, amount, t: at })
    // Журнал держим коротким: старше окна помощи он не нужен.
    while (log.length && log[0].t < at - ASSIST_WINDOW) log.shift()
  }

  function kill(killer, victim, t, dmgLog, how) {
    if (!live()) return null
    const v = unit(victim)
    if (!v) return null
    const k = unit(killer)
    const at = Number.isFinite(t) ? t : S.clock
    const own = !!k && k !== v && k.team >= 0 && k.team === v.team
    const counts = !!k && k !== v && !own
    v.deaths++; v.streak = 0; v.chain = 0; v.lastKill = -Infinity
    if (tickets0 > 0 && v.team >= 0) S.tickets[v.team] = Math.max(0, S.tickets[v.team] - loss)
    // Помощь: кто ранил жертву в окне, кроме убийцы и её союзников.
    const assist = []
    for (const e of dmgLog || log) {
      const from = idOf(e.from)
      if (idOf(e.to) !== v.id || !(e.amount > 0) || e.t < at - ASSIST_WINDOW || e.t > at) continue
      if (from === v.id || (k && from === k.id) || assist.includes(from)) continue
      const f = unit(from)
      if (f && f.team >= 0 && f.team === v.team) continue
      assist.push(from)
    }
    for (const id of assist) unit(id).assists++
    let multi = 0, streak = 0
    if (counts) {
      k.kills++; k.streak++; k.best = Math.max(k.best, k.streak)
      k.chain = at - k.lastKill <= MULTI_WINDOW ? k.chain + 1 : 1
      k.lastKill = at
      multi = k.chain
      streak = k.streak >= 3 && k.streak % 2 === 1 ? k.streak : 0
      if (k.team >= 0) S.score[k.team]++
    }
    const feed = { killer: k ? k.id : null, victim: v.id, kname: k ? k.name : '', vname: v.name, kteam: k ? k.team : -1, vteam: v.team, assist, how: how || '', own, t: at }
    const ev = []
    if (S.phase === 'overtime' && counts && k.team >= 0) end(k.team, 'overtime', ev)
    else if (counts && scoreLimit > 0 && k.team >= 0 && S.score[k.team] >= scoreLimit) end(k.team, 'score', ev)
    else checkTickets(ev)
    return { feed, assist, multi, streak, over: ev[0] || null }
  }

  function rows(capOf) {
    const out = []
    for (const s of units.values()) {
      out.push({ id: s.id, team: s.team, name: s.name, kills: s.kills, deaths: s.deaths, assists: s.assists, damage: Math.round(s.damage), cap: capOf ? Math.round(capOf(s.id) || 0) : 0, best: s.best })
    }
    return out.sort((a, b) => a.team - b.team || b.kills - a.kills || b.assists - a.assists || b.damage - a.damage)
  }

  return {
    step, damage, kill,
    join(u) { const s = unit(u); return s ? s.id : null },
    score(team, n = 1) { if (team === 0 || team === 1) { S.score[team] += n; if (scoreLimit > 0 && live() && S.score[team] >= scoreLimit) end(team, 'score') } },
    finish(winner, reason) { end(winner, reason || 'game') },
    board: rows,
    result(capOf) {
      return { winner: S.winner, reason: S.reason, over: S.phase === 'over', time: limit - S.time, score: S.score.slice(), tickets: S.tickets.map((x) => Math.ceil(x)), board: rows(capOf) }
    },
    snap() {
      return { phase: S.phase, count: S.count, time: S.time, overtime: S.over, score: S.score.slice(), tickets: S.tickets.map((x) => Math.ceil(x)), winner: S.winner, reason: S.reason }
    },
    get phase() { return S.phase },
    get time() { return S.time },
    // Сеть, новый хозяин: матч с того же места по снимку прежнего (snap() и строки board()), бой идёт дальше.
    restore(o) {
      if (!o || typeof o !== 'object') return
      const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
      if (o.phase === 'fight' || o.phase === 'overtime') { S.phase = o.phase; S.count = 0 }
      S.time = Math.max(0, Math.min(limit, num(o.time, S.time)))
      S.over = Math.max(0, num(o.overtime, S.over))
      if (Array.isArray(o.score)) S.score = [num(o.score[0], 0), num(o.score[1], 0)]
      if (Array.isArray(o.tickets)) S.tickets = [num(o.tickets[0], S.tickets[0]), num(o.tickets[1], S.tickets[1])]
      for (const r of Array.isArray(o.board) ? o.board : []) {
        const s = r && unit({ id: r.id, team: r.team, name: r.name })
        if (!s) continue
        s.kills = num(r.kills, 0); s.deaths = num(r.deaths, 0); s.assists = num(r.assists, 0); s.damage = num(r.damage, 0); s.best = num(r.best, 0)
      }
    },
  }
}
