/*
 * genre-fps-team.js: командный бой шутера genre-fps.js без three и DOM. Стороны: герой и союзники — сторона 0, враги —
 * сторона 1 (S.units). Общие модули набора: ход матча, лента и серии (team-match.js), возвращение выбитых и защита после
 * него (team-respawn.js), захват кругов (team-zones.js).
 *
 *   const team = teamOn(T) ? makeTeam(C) : null   // C: ядро боя genre-fps-sim.js
 *   team.reset(focus); team.pre(dt); team.step(dt); team.kill(e, by, why); team.hurtAlly(a, dmg, from)
 *   team.heroDown(from); team.shielded(o); team.fired(o); team.dmg(from, to, n); team.shotHits(s); team.goal(focus)
 *
 * Цели: tdm — сторона до objective.score подбитых за objective.time, поровну — овертайм до первого подбитого;
 * domination — три точки 1 2 3 (круг 4 м, один боец берёт за 8 с, двое и больше вдвое быстрее, спор стоит), каждая
 * своя точка даёт стороне очко в секунду; capture — круг базы на месте объекта, его берут свои (один за objective.time
 * секунд), защитники возвращаются волнами, не взяли за 5 минут — поражение. У старых целей с союзниками (allies) матч
 * без счёта: лента подбитых и серии, союзники идут за героем и бьют врагов, гибель героя — поражение, как было.
 * Боты (свои и чужие) без цели на виду идут к своей точке (e.goTo): защищают свою точку, которую берут, остальные к
 * ближней не своей; потеряв цель из вида больше 2,5 с, снова к точке. Приёмы по мотивам MIT-игры о танках и
 * Karen Warfare (идеи, не код).
 */
import { makeCapture } from './team-zones.js'
import { makeRespawn, RESPAWN_SAFE } from './team-respawn.js'
import { makeMatch } from './team-match.js'
import { isTeamGoal } from './genre-fps-theme.js'
import { body } from './genre-fps-ai.js'
import { makeSkirm } from './genre-fps-tac-skirm.js'
import { orderStep, leash } from './genre-fps-tac-orders.js'
import { gunPlay, TAC_SKILL } from './genre-fps-tac-shop.js'

export const POINT_R = 4, POINT_TIME = 8, BASE_R = 5, SHIELD = 2, STACK = 2
// Tactical map (tdm, hold): a fighter back in the fight is untouchable this long or till its first shot, and comes
// back out of sight of the enemy (a base cell, else the first places of the lanes behind it).
export const TAC_SHIELD = 3
// Союзник по оружию: урон выстрела и вид снаряда (бойцы обеих сторон бьют примерно поровну).
// Tactical map (tdm, hold): a bot fights with a gun of the shop, as in the rounds with a charge (genre-fps-tac.js):
// damage, rate, burst, distance and aim of its level. The k-th fighter of a side takes the class TAC_MAINS[k];
// TAC_SHOT: speed of a bot bullet (m/s). With the weak bullets of the old team fight nine bots killed one another
// once in 90 s and a hero at the enemy base took 27 kills without a death.
const TAC_MAINS = ['rifle', 'smg', 'rifle', 'sniper', 'rifle'], TAC_SHOT = 30
const ALLY_GUN = { pistol: [6, 'bullet'], rifle: [7, 'bullet'], shotgun: [10, 'bullet'], sniper: [16, 'bullet'], plasma: [7, 'orb'], bow: [12, 'arrow'], crossbow: [14, 'arrow'], magic: [10, 'orb'] }
export const teamOn = (T) => !!T && (isTeamGoal(T.objective.type) || (T.allies || []).length > 0)
export const allyDef = (a) => { const g = ALLY_GUN[a.weapon] || ALLY_GUN.rifle; return { id: a.id, role: 'shooter', name: a.name, look: a.look, model: a.model, hp: 100, speed: 3.4, damage: g[0], size: 1, shot: g[1], ally: true } }

export function makeTeam(C) {
  const T = C.T, G = T.objective, type = G.type, own = isTeamGoal(type), Wd = C.Wd, lv = C.lv
  const defs = new Map(T.allies.map((a) => [a.id, allyDef(a)]))
  let S = null, H = null, match = null, rs = null, cap = null, places = null, dom = [0, 0], clock = 0, ended = false, goT = 0, cnt = -1, nFoe = 0
  // Tactical map (tdm, hold): the bots play lanes and points by orders (genre-fps-tac-skirm.js), not a run at the
  // nearest enemy; the order of a bot is carried out by genre-fps-tac-orders.js, as in the rounds with a charge.
  const SK = own && lv.tac && T.tac && (type === 'tdm' || type === 'domination') ? makeSkirm(C, { cap: () => cap, me: T.tac.side === 'defend' ? 1 : 0 }) : null
  if (SK) { C.order = (e, dt, K) => orderStep(e, dt, C, K); C.leash = (e, dt, K) => leash(e, dt, C, K) }
  const shieldT = SK ? TAC_SHIELD : SHIELD
  if (SK) {
    const shoot0 = C.shoot
    C.shoot = (e, aim, look, dmg, speed, size) => {
      const g = e.gun
      if (!g) return shoot0(e, aim, look, dmg, speed, size)
      const F = e.tg || H, d = F ? Math.hypot(F.x - e.x, F.z - e.z) : 0
      // a shotgun shell flies as one bullet with the damage of all pellets, weaker with the distance
      shoot0(e, aim, look, g.pellets > 1 ? g.dmg * g.pellets * Math.max(0.2, Math.min(1, 1.2 - d / 15)) : g.dmg, TAC_SHOT, 1)
    }
  }
  // The gun of the k-th fighter of a side on the tactical map (kept for its comebacks).
  function tacGun(k) {
    const W = T.weapons, cls = TAC_MAINS[k % TAC_MAINS.length]
    return W.find((g) => g.slot === 'main' && g.cls === cls) || W.find((g) => g.id === T.tac.loadout.main) || W.find((g) => g.slot === 'main') || W[0]
  }
  function tacArm(e, k) {
    const g = tacGun(k), p = gunPlay(g), lvl = TAC_SKILL[e.team === 0 ? 'normal' : T.tac.difficulty] || TAC_SKILL.normal
    if (!g) return
    e.gun = g; e.hold = p.hold; e.gap = Math.max(0.07, 1 / g.rate); e.every = p.every; e.keep = p.keep; e.wind = p.wind
    e.bn = Math.max(1, p.bn[0] + Math.floor(C.R() * (p.bn[1] - p.bn[0] + 1)) + (p.bn[1] > 1 ? lvl.burst : 0))
    e.err = lvl.err * p.err * (C.touch && e.team === 1 ? 1.2 : 1); e.rx = lvl.rx; e.sight = p.sight
  }
  const armNo = (tid) => { const m = /(\d+)$/.exec(String(tid)); return m ? +m[1] : 0 }
  const guard = new Map() // tid -> the time the shield of a fighter back in the fight ends (the bubble and the HUD)
  // The hero's shield does not run out under the weapon window after a respawn (holdShield): it ends this time.
  let heroHold = 0
  const info = new Map() // tid -> { kind, name } врага для возвращения
  const live = [], foeBuf = []
  const tidOf = (o) => o.tid || (o.tid = 'e' + o.id)
  const U = (o) => ({ id: tidOf(o), team: o.team === 0 ? 0 : 1, name: o.name || (o === H ? T.hero.name : C.defOf(o).name) })
  const at = (c) => ({ x: Wd.wx(c[0]), z: Wd.wz(c[1]) })

  // Места возвращения: клетки пола в 1..5 клетках от базы стороны (своя база — старт, чужая — дальняя клетка; у штурма
  // защитники у круга базы, но не в нём), разнесённые друг от друга.
  function ring(c, min, max, team, n) {
    const f = Wd.field(c[0], c[1]), cand = []
    for (let i = 0; i < f.length; i++) if (f[i] >= min && f[i] <= max && lv.g[i] === 0) cand.push(i)
    cand.sort((a, b) => f[a] - f[b] || a - b)
    const out = []
    for (const i of cand) {
      const x = i % lv.W, z = Math.floor(i / lv.W)
      if (out.some((p) => Math.abs(p.cx - x) + Math.abs(p.cz - z) < 2)) continue
      out.push({ cx: x, cz: z, x: Wd.wx(x), z: Wd.wz(z), team })
      if (out.length >= n) break
    }
    return out.length ? out : [{ cx: c[0], cz: c[1], ...at(c), team }]
  }
  function basePlaces() {
    // Tactical map (lv.tac): the cells of the two bases; the side of the hero's team is the lobby pick (T.tac.side).
    if (lv.tac && lv.tac.spawn && T.tac) {
      const me = T.tac.side === 'defend' ? 1 : 0
      const cells = (sp, team) => sp.cells.map((c) => ({ cx: c[0], cz: c[1], ...at(c), team }))
      return cells(lv.tac.spawn[me], 0).concat(cells(lv.tac.spawn[1 - me], 1))
    }
    const them = type === 'capture' && lv.obj ? ring(lv.obj, 4, 7, 1, 10) : ring(lv.base || lv.spawns[0], 0, 5, 1, 10)
    return ring(lv.start, 0, 5, 0, 10).concat(them)
  }
  // Точки захвата как места возвращения: своя точка, если она не закрыта (cap.closed).
  function placesOf(team) {
    const list = places.filter((p) => p.team === team)
    if (type === 'domination' && cap) for (const z of cap.snap()) if (z.owner === team && !cap.closed(z.id, team)) list.push({ x: z.x + 2.5, z: z.z + 1.5, team })
    return list
  }
  // The place of a return: a free place of the base; on the tactical map, when the enemy stands at the base or sees
  // all of it, the first places of the lanes behind the base out of sight; nothing free: the farthest from the enemy.
  function spawnAt(team) {
    const seen = seenBy(team), base = placesOf(team)
    const p = rs[team].pick(team, base, live, C.R, seen) || places[0]
    if (!SK || freeAt(p, team, seen)) return p
    const back = SK.lanes[team].flatMap((l) => l.slice(1, 3)).map((n) => ({ x: n.x, z: n.z, team }))
    const q = rs[team].pick(team, back, live, C.R, seen)
    if (q && freeAt(q, team, seen)) return q
    const all = base.concat(back), d = (o) => Math.min(...live.filter((f) => f.team !== team).map((f) => Math.hypot(f.x - o.x, f.z - o.z)), 1e9)
    return all.sort((a, b) => d(b) - d(a))[0] || p
  }
  function freeAt(p, team, seen) {
    return !seen(p) && live.every((f) => f.team === team || Math.hypot(f.x - p.x, f.z - p.z) >= RESPAWN_SAFE)
  }
  // On the tactical map: seconds left of the shield of a fighter back in the fight (0: none).
  function shieldLeft(o) {
    if (!SK || !o || !shielded(o)) return 0
    const t = guard.get(o.tid)
    return t ? Math.max(0, t - S.t) : 0
  }
  // На виду у живого чужого (не ближе 30 м): место не годится для возвращения.
  function seenBy(team) {
    const eyes = team === 0 ? S.enemies : [...(H.dead ? [] : [H]), ...S.allies]
    return (p) => eyes.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 30 && Wd.los(o.x, 1.5, o.z, p.x, 1.2, p.z))
  }

  function addAlly(def, p) {
    const a = C.makeUnit(def, p)
    a.team = 0; a.ally = true; a.tid = def.id; a.name = def.name; a.goR = 1.4
    if (SK) tacArm(a, T.allies.findIndex((q) => q.id === def.id) + 1)
    S.allies.push(a); match.join(U(a))
    return a
  }
  function addFoe(kind, tid, name, p) {
    const e = C.spawn(kind, p, {})
    if (!e) return null
    e.team = 1; e.tid = tid; e.name = name; e.goR = 1.4
    // В командном бою бойцы сторон равны: у врага не меньше здоровья союзника.
    e.hp = e.max = Math.max(e.max, 100)
    if (SK) tacArm(e, armNo(tid) - 1)
    info.set(tid, { kind, name }); match.join(U(e))
    return e
  }
  const pickKind = () => {
    const ids = Object.keys(T.mix)
    let r = C.R() * ids.reduce((s, id) => s + T.mix[id], 0)
    for (const id of ids) if ((r -= T.mix[id]) <= 0) return id
    return ids[0]
  }

  function reset(focus) {
    S = C.S; H = S.hero; ended = false; goT = 0; cnt = -1; dom = [0, 0]; nFoe = 0; heroHold = 0; info.clear()
    if (SK) SK.reset()
    H.team = 0; H.tid = 'h'; H.name = T.hero.name; H.dead = false
    match = makeMatch(own ? { limit: type === 'tdm' ? G.time : 1e6, scoreLimit: type === 'tdm' ? G.score : 0, overtime: type === 'tdm', count: focus ? 0 : 3 } : { count: 0, limit: 1e9 })
    match.join(U(H))
    rs = own ? [makeRespawn({ delay: G.respawn, wave: type === 'capture' ? 0 : G.wave, shield: shieldT }), makeRespawn({ delay: G.respawn, wave: G.wave, shield: shieldT })] : null
    guard.clear()
    places = own ? basePlaces() : null
    cap = null
    // Tactical map: the points stand on the lane of site A, the middle and the lane of site B (SK.holdCells: where the
    // walk from both bases is even) and carry these letters.
    const mark = (i) => (lv.tac && lv.points.length === 3 ? ['A', String((T.texts && T.texts.tacMid) || 'M').slice(0, 1).toUpperCase(), 'B'][i] : String(i + 1))
    if (type === 'domination') cap = makeCapture((SK ? SK.holdCells() : lv.points).map((c, i) => ({ id: i + 1, ...at(c), r: POINT_R, owner: -1, time: POINT_TIME, label: mark(i), flips: true })), { maxStack: STACK })
    if (type === 'capture') cap = makeCapture([{ id: 1, ...at(lv.obj), r: BASE_R, owner: 1, time: G.time, label: G.name, flips: false }], { maxStack: STACK })
    clock = type === 'capture' ? G.limit : type === 'domination' ? G.time : 0
    // Союзники рядом с героем (у старых целей — за его спиной).
    const p0 = own ? places.filter((p) => p.team === 0) : null
    T.allies.forEach((a, i) => {
      const ang = H.yaw + Math.PI + (i - (T.allies.length - 1) / 2) * 0.7, q = Wd.near(H.x - Math.sin(ang) * 2.2, H.z - Math.cos(ang) * 2.2)
      addAlly(defs.get(a.id), own ? p0[(i + 1) % p0.length] : { x: q[0], z: q[1] })
    })
    if (!own) return
    C.giveGuns(4)
    // Tactical map: the hero stands at its base and holds the favourite gun of the lobby.
    if (lv.tac && T.tac) {
      const p = p0[0], o = places.find((q) => q.team === 1) || p
      H.x = p.x; H.z = p.z; H.yaw = Math.atan2(-(o.x - H.x), -(o.z - H.z)); H.pitch = 0
      pick(T.tac.fav)
    }
    const p1 = places.filter((p) => p.team === 1)
    // В тактическом режиме (T.tac) у бойцов противника позывные из темы.
    for (let i = 0; i < G.size; i++) { const kind = pickKind(); addFoe(kind, 'e' + ++nFoe, T.tac ? T.tac.names.them[(nFoe - 1) % 5] : C.T.enemies[kind].name + ' ' + nFoe, p1[i % p1.length]) }
    if (focus === 'danger') {
      const e = S.enemies[0], c = e ? Wd.near(e.x + 6, e.z) : null
      if (c) { H.x = c[0]; H.z = c[1]; H.yaw = Math.atan2(-(e.x - H.x), -(e.z - H.z)); for (const o of S.enemies) C.alert(o, 'focus') }
    }
    if (focus === 'last') {
      if (type === 'tdm') { const s = match.snap(); match.score(0, G.score - 3 - s.score[0]); match.score(1, G.score - 4 - s.score[1]) }
      if (type === 'domination') dom = [G.score - 15, G.score - 25]
      clock = Math.min(clock, 40)
    }
  }

  // Своя точка бота: куда идти, когда цель не на виду.
  function goalFor(o, i) {
    if (!own) {
      if (!o.ally || H.dead) return null
      const ang = H.yaw + Math.PI + ((i % 3) - 1) * 0.8, q = Wd.near(H.x - Math.sin(ang) * 2.6, H.z - Math.cos(ang) * 2.6)
      return q
    }
    const team = o.team, foes = team === 0 ? S.enemies : [...(H.dead ? [] : [H]), ...S.allies]
    if (type === 'capture') {
      const z = cap.snap()[0]
      if (team === 0) return [z.x + Math.cos(i * 2.1) * 1.5, z.z + Math.sin(i * 2.1) * 1.5]
      const a = i * 1.3 + 0.4
      return Wd.near(z.x + Math.cos(a) * (z.r + 1.5), z.z + Math.sin(a) * (z.r + 1.5))
    }
    if (type === 'domination') {
      const zs = cap.snap(), d = (z) => Math.hypot(z.x - o.x, z.z - o.z)
      // Свою точку берут: туда двое ближних, остальные к ближней не своей.
      const threat = zs.filter((z) => z.owner === team && z.capturing === 1 - team && z.progress > 0).sort((a, b) => d(a) - d(b))[0]
      if (threat && i % 3 !== 2) return [threat.x, threat.z]
      const open = zs.filter((z) => z.owner !== team).sort((a, b) => d(a) - d(b))
      const z = open[i % 2 && open[1] ? 1 : 0] || zs[i % zs.length]
      return [z.x + Math.cos(i * 2.1) * 1.4, z.z + Math.sin(i * 2.1) * 1.4]
    }
    // tdm: к ближнему чужому (охота), союзники через одного держатся героя.
    if (o.ally && i % 2 && !H.dead) { const q = Wd.near(H.x + Math.cos(i) * 2.5, H.z + Math.sin(i) * 2.5); return q }
    let best = null, bd = Infinity
    for (const f of foes) { const dd = Math.hypot(f.x - o.x, f.z - o.z); if (dd < bd) { bd = dd; best = f } }
    return best ? [best.x, best.z] : null
  }

  // Перед шагом врагов: список сторон, свои точки ботов, отбой потерявшим цель.
  function pre(dt) {
    live.length = 0
    if (!H.dead) live.push({ id: 'h', team: 0, x: H.x, z: H.z, alive: true, weight: 1 })
    for (const a of S.allies) live.push({ id: a.tid, team: 0, x: a.x, z: a.z, alive: true, weight: 1 })
    if (own) for (const e of S.enemies) live.push({ id: tidOf(e), team: 1, x: e.x, z: e.z, alive: true, weight: 1 })
    if (SK && match.phase !== 'count') SK.think(dt)
    if ((goT -= dt) > 0) return
    goT = 0.4
    const bots = SK ? [] : own ? [...S.allies, ...S.enemies] : S.allies
    bots.forEach((o, i) => {
      o.goTo = goalFor(o, i)
      if (o.ally && o.alert && !o.tg) o.alert = false
      if (o.alert && !o.vis && o.lost > 2.5 && o.goTo) { o.alert = false; o.st = 'idle'; o.cover = null; o.crouch = false }
    })
    // Замеченный союзником враг 2 с виден на мини-карте героя (по мотивам засвета в танковых играх).
    for (const a of S.allies) if (a.vis && a.tg && a.tg.team === 1) a.tg.seen = S.t + 2
  }

  function end(winner, reason) {
    if (ended) return
    ended = true
    if (match.phase !== 'over') match.finish(winner, reason)
    const res = match.result(cap ? (id) => cap.credit(id) : null)
    S.result = { winner, reason, score: own && type !== 'tdm' ? dom.map(Math.floor) : res.score, board: res.board }
    C.emit('matchOver', S.result)
    if (winner === 0) C.win(false)
    else C.lose(winner === 1 ? 'match' : 'draw')
  }
  function onMatch(evs) {
    for (const ev of evs) {
      if (ev.type === 'phase') C.emit(ev.phase === 'fight' ? 'fight' : 'overtime', {})
      if (ev.type === 'over') end(ev.winner, ev.reason)
    }
  }

  function step(dt) {
    if (S.won || S.lost) return
    if (!own) return
    const ph = match.phase
    if (ph === 'count') { const n = Math.ceil(match.snap().count); if (n !== cnt) { cnt = n; C.emit('count', { n }) } }
    // Захват → матч → возвращение (порядок общих модулей).
    if (cap && ph !== 'count') {
      for (const ev of cap.step(dt, live)) {
        if (ev.type === 'taken') { C.emit('point', { id: ev.zone, team: ev.team, from: ev.from, label: cap.snap().find((z) => z.id === ev.zone).label }); if (type === 'capture' && ev.team === 0) return end(0, 'base') }
        if (ev.type === 'start') C.emit('pointStart', { id: ev.zone, team: ev.team, label: cap.snap().find((z) => z.id === ev.zone).label })
      }
      S.points = cap.snap()
    }
    onMatch(match.step(dt, cap ? cap.held(0) - cap.held(1) : 0))
    if (ended) return
    if (match.phase === 'fight' && type !== 'tdm') {
      clock = Math.max(0, clock - dt)
      if (type === 'domination') {
        for (const t of [0, 1]) dom[t] += cap.held(t) * dt
        const w = dom[0] >= G.score ? 0 : dom[1] >= G.score ? 1 : -2
        if (w >= 0) return end(w, 'score')
        if (clock <= 0) return end(dom[0] > dom[1] ? 0 : dom[1] > dom[0] ? 1 : -1, 'time')
      } else if (clock <= 0) return end(1, 'time')
    }
    for (const team of [0, 1]) {
      for (const u of rs[team].step(dt)) {
        const p = spawnAt(team)
        if (SK) guard.set(u.id, S.t + shieldT)
        if (u.id === 'h') {
          const q = Wd.near(p.x, p.z)
          Object.assign(H, { x: q[0], z: q[1], y: 0, vx: 0, vy: 0, vz: 0, hp: H.max, armor: T.hero.armor, dead: false, inv: 0, calm: 0 })
          const far = lv.tac && T.tac ? places.find((q) => q.team === 1) : null
          H.yaw = far ? Math.atan2(-(far.x - H.x), -(far.z - H.z)) : Math.atan2(-(Wd.wx(lv.base[0]) - H.x), -(Wd.wz(lv.base[1]) - H.z)); H.pitch = 0
          C.refill()
          C.emit('heroBack', {})
        } else if (team === 0) addAlly(defs.get(u.id), p)
        else { const k = info.get(u.id); if (k) addFoe(k.kind, u.id, k.name, p) }
      }
    }
  }

  // Подбитый: лента, несколько подряд и серия героя, возвращение (командная цель).
  function kill(v, by, why) {
    const k = by || H
    if (v.team === 1 && own) rs[1].died(U(v), S.t)
    for (const a of S.allies) if (a.tg === v) a.tg = null
    const r = match.kill(U(k), U(v), S.t, null, why === 'head' ? 'head' : '')
    if (!r) return null
    C.emit('feed', { a: U(k).name, at: k.team === 0 ? 0 : 1, b: U(v).name, bt: v.team === 0 ? 0 : 1, head: why === 'head', mine: k === H || r.assist.includes('h'), assist: r.assist.length })
    if (k === H) { if (r.multi >= 2) C.emit('multi', { n: r.multi }); if (r.streak) C.emit('streak', { n: r.streak }) }
    if (r.over) end(r.over.winner, r.over.reason)
    return r
  }
  function down(v, from) {
    for (const e of S.enemies) if (e.tg === v) e.tg = null
    if (own && !rs[0].died(U(v), S.t)) return
    return kill(v, from && from.hp > 0 ? from : null, '')
  }
  // Урон союзнику: защита после возвращения, тревога и ответ стрелявшему, гибель.
  function hurtAlly(a, dmg, from) {
    if (a.hp <= 0 || S.won || S.lost || shielded(a)) return false
    a.hp -= dmg; a.last = dmg
    if (from) { dmgLog(from, a, dmg); if (from.hp > 0) { a.tg = from; a.lx = from.x; a.lz = from.z; a.lost = 0; if (!a.alert) { a.alert = true; a.st = 'hunt' } } }
    C.emit('allyHit', { e: a, dmg })
    if (a.hp <= 0) {
      const i = S.allies.indexOf(a)
      if (i >= 0) S.allies.splice(i, 1)
      C.emit('allyDown', { e: a, dir: from ? [a.x - from.x, 0, a.z - from.z] : [0, 0, 0] })
      down(a, from)
    }
    return true
  }
  // Герой выбит в командной цели: «вернёшься через N» вместо поражения. Старые цели: false (поражение, как было).
  function heroDown(from) {
    if (!own) return false
    H.hp = 0; H.dead = true; H.vx = H.vz = 0
    for (const e of S.enemies) if (e.tg === H) e.tg = null
    rs[0].died(U(H), S.t)
    kill(H, from && from.tid && from.hp > 0 ? from : null, '')
    C.emit('heroDown', { wait: rs[0].waitOf({ id: 'h' }) })
    return true
  }
  const shielded = (o) => !!rs && !!o && !!o.tid && (o.team === 0 || o.team === 1) && (rs[o.team].shielded({ id: o.tid }) || (o === H && S.t < heroHold))
  function dmgLog(from, to, n) { if (!from) return; from.hurtT = S.t; match.damage(U(from), U(to), n, S.t) }
  // Снаряд бойца: союзный бьёт врагов, вражеский — союзников (героя проверяет ядро боя).
  function shotHits(s) {
    const list = s.team === 0 ? S.enemies : S.allies
    for (const u of list) {
      const b = body(u)
      if (Math.hypot(s.x - u.x, s.z - u.z) < b.r + 0.1 + 0.12 * s.size && s.y > u.y - 0.1 && s.y < b.top + 0.35) { C.hurtUnit(u, s.dmg, s.by && s.by.hp > 0 ? s.by : null); return true }
    }
    return false
  }
  function blast(x, z, r, dmg) {
    for (const a of S.allies.slice()) { const d = Math.hypot(a.x - x, a.z - z); if (d < r + a.r) hurtAlly(a, dmg * (1 - 0.45 * d / (r + a.r)), null) }
  }

  function snap() {
    const m = match.snap(), sc = own && type !== 'tdm' ? dom.map(Math.floor) : m.score
    return {
      phase: m.phase, count: Math.ceil(m.count), time: Math.ceil(type === 'tdm' ? (m.phase === 'overtime' ? m.overtime : m.time) : clock),
      us: sc[0], them: sc[1], limit: G.score || 0, points: cap ? cap.snap() : null, dead: !!H.dead, wait: H.dead && rs ? Math.ceil(rs[0].waitOf({ id: 'h' }) || 0) : 0,
      allies: S.allies.length, foes: S.enemies.length,
    }
  }
  // Цель для бота-проходчика и строки экрана: точка и снимок.
  function goal() {
    return {
      step() {},
      anchor() {
        if (H.dead) return [H.x, H.z, 4]
        const g = goalFor(H, 0)
        return g ? [g[0], g[1], type === 'tdm' ? 3 : 2] : [H.x, H.z, 4]
      },
      snap,
    }
  }

  // The weapon of the hero in tdm and hold on the tactical map: the free pistol and one catalog gun (any, free).
  function pick(id) {
    if (!T.tac) return false
    const side = T.tac.loadout.side, g = T.weapons.find((w) => w.id === id) || T.weapons.find((w) => w.id === T.tac.loadout.main)
    const ids = g && g.id !== side ? [side, g.id] : [side]
    C.regun(ids, ids[ids.length - 1])
    return true
  }
  return {
    own, reset, pre, step, kill, skirm: SK, hurtAlly, heroDown, shielded, shieldLeft, dmg: dmgLog, shotHits, blast, snap, goal, pick,
    fired(o) { if (rs && o && o.tid) { rs[o.team === 0 ? 0 : 1].fired({ id: o.tid }); guard.delete(o.tid); if (o === H) heroHold = 0 } },
    // Tactical map: while the weapon window covers the screen after a respawn the hero's shield stays full and starts
    // to run when the window closes (a window opened later, without a shield, gives none).
    holdShield(on) {
      if (!SK || !on || !H || H.dead || !shielded(H)) return
      heroHold = S.t + shieldT
      guard.set(H.tid, heroHold)
    },
    foesOf(e) {
      if (e.ally) return S.enemies
      foeBuf.length = 0
      if (!H.dead) foeBuf.push(H)
      for (const a of S.allies) foeBuf.push(a)
      return foeBuf
    },
    board() { return match.board(cap ? (id) => cap.credit(id) : null).map((r) => ({ ...r, me: r.id === 'h' })) },
    get frozen() { return own && match.phase === 'count' },
    get match() { return match },
    get cap() { return cap },
    waitOf: () => (rs && H.dead ? rs[0].waitOf({ id: 'h' }) : null),
  }
}
