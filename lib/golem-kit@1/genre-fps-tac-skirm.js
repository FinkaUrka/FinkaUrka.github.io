/*
 * genre-fps-tac-skirm.js: the bots of tdm and hold on the tactical map (theme tactical, mode tdm or hold).
 * No three, no DOM. genre-fps-team.js plays the match (score, respawn, points); this file only writes e.order
 * (genre-fps-tac-orders.js carries it out), so the fighters play the map and not a run at the nearest enemy.
 *
 *   const sk = makeSkirm(C, { cap, me })  // cap(): the points of hold (team-zones.js) or null; me: base of side 0
 *   sk.think(dt)                          // every step of the fight; orders four times a second
 *   sk.state(e) -> { lane, k, stage, job } of a bot (tests)
 *
 * Lanes: three ways from one base to the other, built from the routes of the map (long through site A, the middle,
 * short through site B). tdm: a side spreads 2-1-2 over the lanes. A fighter walks its lane by bounds: to the next
 * place, then holds it a few seconds crouched and looking along the lane, then on. At the last place before the
 * enemy base it holds longer and turns back to the middle of its lane: the lanes stay held, nobody camps a base.
 * A fighter that sees an enemy calls it: up to two free mates within SUPPORT metres come to the place before it.
 * Nobody knows where an unseen enemy is. hold: the three points stand on the three lanes where the walk from both
 * bases is the most even (tacHoldCells: the sites of a bomb map lie near the defence base). The nearest point of a
 * side gets two fighters; a point of the side is held from a ring around it, a point not held is walked to and
 * taken, a point of the side being taken pulls the two nearest fighters, and every REPLAN seconds the guards of a
 * quiet point go to help a point that is not held. The only point of a side keeps two guards and the others go on
 * in pairs. A side that holds no point GROUP seconds into the fight (four bots against five while the hero stands)
 * goes together along the lane to one point: the one with the fewest enemies near it, then the nearer one.
 */
import { bfs, walk } from './genre-fps-level.js'

const TICK = 0.25, SUPPORT = 35, FRESH = 3, HELP = 8, REPLAN = 3
// Seconds a fighter holds a place of its lane by level: [min, spread]; the far end is held FAR times longer.
const PAUSE = { easy: [4, 3], normal: [2, 3], hard: [1.5, 2] }, FAR = 2.5
// How many mates answer a call by level.
const CALL = { easy: 1, normal: 2, hard: 2 }
const SPLIT = [0, 1, 2, 0, 2]
// hold: the k-th fighter of a side goes to the point of this rank by distance from its base (0 the nearest).
const RANK = [0, 1, 0, 2, 1], PULL = 35, SHIFT = 9
// hold: seconds of the fight without a point before a side groups on one; enemies within CROWD metres of a point
const GROUP = 24, CROWD = 14
// hold, a grouping side: a fighter back at its base waits there (up to MUSTER seconds) until MATES are with it
const MUSTER = 9, MATES = 3, BASE_NEAR = 18
// hold point: a cell with at least OPEN walkable cells of the 5 x 5 around it (room for the circle of 4 m)
const OPEN = 17
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)

// Lanes as lists of area ids from the attack base (baseA) to the defence base (baseD). Exported for tests.
export function tacLanes(map) {
  const ids = new Set(map.nodes.map((n) => n.id))
  const join = (go, back) => {
    if (!go || !back) return null
    const meet = go.findIndex((id) => back.includes(id))
    if (meet < 0) return null
    const tail = back.slice(0, back.indexOf(go[meet])).reverse()
    const out = go.slice(0, meet + 1).concat(tail)
    return out.every((id) => ids.has(id)) && out.length >= 3 ? out : null
  }
  const R = map.routes || {}, B = map.retake || {}
  const long = join(R.A && R.A[0], B.A && B.A[0])
  const mid = join(R.A && R.A[1], B.A && B.A[2])
  const short = join(R.B && R.B[0], B.B && B.B[0])
  const fall = ['baseA', 'mid', 'baseD'].filter((id) => ids.has(id))
  return [long || fall, mid || fall, short || fall]
}

// The cells of the three hold points (long lane, middle, short lane): on each lane, among the areas of that lane
// only, the open cell with the most even walk from both bases. Falls back to lv.points. Exported for tests.
export function tacHoldCells(lv) {
  const tac = lv.tac, W = lv.W, lanes = tacLanes(tac)
  const d0 = bfs(lv, tac.spawn[0].c, walk), d1 = bfs(lv, tac.spawn[1].c, walk)
  const idx = new Map(tac.nodes.map((n, i) => [n.id, i + 1]))
  return lanes.map((l, i) => {
    const own = new Set(l.filter((id) => !id.startsWith('base') && lanes.every((q, j) => j === i || !q.includes(id))).map((id) => idx.get(id)))
    let best = null
    for (let z = 2; z < lv.H - 2; z++) for (let x = 2; x < W - 2; x++) {
      const k = z * W + x
      if (!own.has(tac.zone[k]) || !walk(lv.g[k]) || !(d0[k] >= 0) || !(d1[k] >= 0)) continue
      let open = 0
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (walk(lv.g[k + dz * W + dx])) open++
      if (open < OPEN) continue
      const sc = Math.abs(d0[k] - d1[k]) * 2 - open * 0.2
      if (!best || sc < best.sc) best = { sc, c: [x, z] }
    }
    return best ? best.c : lv.points[i]
  })
}

export function makeSkirm(C, o = {}) {
  const T = C.T, lv = C.lv, Wd = C.Wd, map = lv.tac, type = T.objective.type, level = T.tac.difficulty
  const pt = (c) => { const p = Wd.near(Wd.wx(c[0]), Wd.wz(c[1])); return { x: p[0], z: p[1] } }
  const nodes = new Map(map.nodes.map((n) => [n.id, { id: n.id, ...pt(n.c) }]))
  // Lanes of side 0 run from its base; side 1 walks them back.
  const fwd = tacLanes(map).map((l) => l.map((id) => nodes.get(id)))
  const lanes = [o.me === 1 ? fwd.map((l) => l.slice().reverse()) : fwd, o.me === 1 ? fwd : fwd.map((l) => l.slice().reverse())]
  const st = new Map()
  let S = null, t = 0, planT = 0, replanT = 0, holdCells = null
  // hold: the last time a side held a point and the point it groups on (-1: none)
  const heldT = [0, 0], focus = [-1, -1]
  const calls = [[], []]
  const plan = [new Map(), new Map()]   // hold: tid -> point index
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const R = () => C.R()
  const pause = (far) => { const p = PAUSE[level] || PAUSE.normal; return (p[0] + R() * p[1]) * (far ? FAR : 1) }
  const set = (e, kind, p, extra) => {
    const q = e.order
    if (q && q.kind === kind && q.x === p.x && q.z === p.z) { if (extra) Object.assign(q, extra); return q }
    e.wpT = 0
    return (e.order = { kind, x: p.x, z: p.z, r: 1.2, yaw: p.yaw, ...extra })
  }
  const sideOf = (team) => (team === 0 ? S.allies : S.enemies)
  const nearest = (lane, e) => { let bi = 1, bd = 1e9; lane.forEach((n, i) => { const d = dist(n, e); if (i > 0 && d < bd) { bd = d; bi = i } }); return bi }

  // A new body (start or respawn): its lane from the base, the first bound at once.
  function stateOf(e, team, i) {
    const id = e.tid || e.id
    let s = st.get(id)
    if (s && s.u === e) return s
    const lane = SPLIT[(i + (team ? 1 : 0)) % SPLIT.length]
    s = { u: e, team, lane, k: 1, dir: 1, stage: 'go', until: 0, help: null, helpT: 0, job: 'lane' }
    // a fighter back in the fight away from its base (the enemy stood there) goes on from the nearest place of its
    // lane instead of walking back to the first place, into the enemy at the base
    const L = lanes[team][lane]
    if (L && dist(e, L[0]) > 12) s.k = nearest(L, e)
    st.set(id, s)
    return s
  }

  // ---------- calls: what a fighter sees, its mates learn ----------
  function look(team) {
    const list = calls[team]
    for (let i = list.length - 1; i >= 0; i--) if (t - list[i].t > FRESH) list.splice(i, 1)
    const seen = (x, z) => { const c = list.find((q) => Math.hypot(q.x - x, q.z - z) < 8); if (c) { c.x = x; c.z = z; c.t = t } else list.push({ x, z, t, n: 0 }) }
    for (const e of sideOf(team)) if (e.vis && e.tg && e.tg.team !== team && e.tg.hp > 0) seen(e.tg.x, e.tg.z)
    // the hero is a fighter of side 0: an enemy that shoots at the hero is heard by the squad
    if (team === 0 && !S.hero.dead) for (const e of S.enemies) if (e.vis && e.tg === S.hero) seen(e.x, e.z)
  }
  function answer(team, zs) {
    // hold: a grouping side does not split for calls, a fighter near its point stays on the point
    if (zs && focus[team] >= 0) return
    const busy = (e) => { if (!zs) return false; const z = zs[plan[team].get(e.tid || e.id)]; return !!z && Math.hypot(e.x - z.x, e.z - z.z) < CROWD }
    for (const c of calls[team]) {
      if (c.n >= (CALL[level] || 2)) continue
      let best = null, bd = SUPPORT
      for (const e of sideOf(team)) {
        const s = st.get(e.tid || e.id)
        if (!s || s.help || e.alert || busy(e)) continue
        const d = Math.hypot(e.x - c.x, e.z - c.z)
        if (d < bd) { bd = d; best = s }
      }
      if (!best) continue
      // to the place 6 m short of the call, from where the bot came
      const e = best.u, d = Math.max(1, bd), k = Math.max(0, (d - 6) / d)
      best.help = { x: e.x + (c.x - e.x) * k, z: e.z + (c.z - e.z) * k }
      best.helpT = t + HELP
      c.n++
    }
  }

  // ---------- tdm: bounds along a lane ----------
  function bound(s) {
    const e = s.u, lane = lanes[s.team][s.lane], last = lane.length - 2, n = lane[Math.max(0, Math.min(lane.length - 1, s.k))]
    const next = lane[Math.max(0, Math.min(lane.length - 1, s.k + s.dir))] || n
    if (s.stage === 'go') {
      set(e, 'move', n, { r: 3.5 })
      if (dist(e, n) < 4.5) { s.stage = 'hold'; s.until = t + pause(s.k >= last) }
      return
    }
    set(e, 'hold', { x: n.x, z: n.z, yaw: yawTo(next.x - n.x, next.z - n.z) }, { r: 3, crouch: true, edge: 0.8 })
    if (t < s.until) return
    s.k += s.dir
    if (s.k >= last) { s.k = last; s.dir = -1 }
    if (s.dir < 0 && s.k <= Math.floor(lane.length / 2)) s.dir = 1
    s.stage = 'go'
  }

  // ---------- hold: points of the map ----------
  function points() { const cap = o.cap ? o.cap() : null; return cap ? cap.snap() : [] }
  function replan(team, zs) {
    const list = sideOf(team)
    const mine = (z) => z.owner === team, threat = (z) => mine(z) && z.capturing === 1 - team && z.progress > 0
    // first plan: the nearest point to the base of the side gets two fighters (the bomb maps keep A and B near
    // the defence base, so the attack side starts on the middle and the defence side on A and B)
    const base = lanes[team][1][0], byNear = zs.map((z, i) => i).sort((a, b) => dist(zs[a], base) - dist(zs[b], base))
    for (const [i, e] of list.entries()) { stateOf(e, team, i); if (!plan[team].has(e.tid || e.id)) plan[team].set(e.tid || e.id, byNear[RANK[i % RANK.length]] ?? 1) }
    const key = (e) => e.tid || e.id, far = (z) => (a, b) => Math.hypot(a.x - z.x, a.z - z.z) - Math.hypot(b.x - z.x, b.z - z.z)
    // no point for GROUP seconds: the whole side goes to one point (kept until it is taken)
    const nHeld = zs.filter(mine).length
    if (nHeld) { heldT[team] = t; focus[team] = -1 }
    else if (t - heldT[team] > GROUP) {
      if (focus[team] < 0 || !zs[focus[team]]) {
        const foes = sideOf(1 - team).filter((e) => e.hp > 0)
        const cost = (z) => foes.filter((e) => Math.hypot(e.x - z.x, e.z - z.z) < CROWD).length * 40 + dist(z, base)
        focus[team] = zs.map((z, i) => i).sort((a, b) => cost(zs[a]) - cost(zs[b]))[0]
      }
      for (const e of list) plan[team].set(key(e), focus[team])
      return
    }
    // the only point of a side keeps two guards; a group on its way to a point keeps its pair
    const keep = nHeld < 2 ? 2 : 1
    // a point of the side being taken: the two nearest within PULL metres go there (the far ones keep their point)
    for (const z of zs.filter(threat)) {
      const near = list.filter((e) => e.hp > 0 && Math.hypot(e.x - z.x, e.z - z.z) < PULL).sort(far(z)).slice(0, 2)
      for (const e of near) plan[team].set(key(e), zs.indexOf(z))
    }
    // all held by this side or none to help: the plan stays
    const open = zs.filter((z) => !mine(z))
    if (!open.length) return
    const count = zs.map((z, i) => list.filter((e) => plan[team].get(key(e)) === i).length)
    // a point not held that nobody goes to: the nearest fighters of the biggest group go (two when it can spare two)
    for (const z of open) {
      const i = zs.indexOf(z), big = count.indexOf(Math.max(...count))
      const spare = count[big] - (mine(zs[big]) ? keep : keep > 1 ? 2 : 1)
      if (count[i] > 0 || spare < 1) continue
      for (const e of list.filter((q) => plan[team].get(key(q)) === big).sort(far(z)).slice(0, Math.min(2, spare))) { plan[team].set(key(e), i); count[big]--; count[i]++ }
    }
    zs.forEach((z, i) => {
      if (!mine(z) || threat(z) || count[i] <= keep) return
      const goTo = zs.indexOf(open.slice().sort((a, b) => Math.hypot(a.x - z.x, a.z - z.z) - Math.hypot(b.x - z.x, b.z - z.z))[0])
      const e = list.find((q) => plan[team].get(q.tid || q.id) === i)
      if (e) plan[team].set(e.tid || e.id, goTo)
    })
  }
  // the way to a point goes along its lane without the stops of tdm: the other side does not wait either
  function walk(s, lane, at) {
    if (dist(s.u, lane[s.k]) < 4.5 && s.k < at) s.k++
    set(s.u, 'move', lane[s.k], { r: 3.5 })
  }
  function holdPoint(s, zs) {
    const e = s.u, i = plan[s.team].get(e.tid || e.id), z = zs[i]
    if (!z) return bound(s)
    if (focus[s.team] >= 0 && muster(s, z)) return
    if (z.owner !== s.team || z.capturing === 1 - s.team) {
      // walk the lane of the point while it is far, then into the circle
      const lane = lanes[s.team][i] || lanes[s.team][1]
      const at = lane.reduce((bi, n, j) => (j > 0 && dist(n, z) < dist(lane[bi], z) ? j : bi), 1)
      if (s.lane !== i) { s.lane = i; s.dir = 1; s.stage = 'go'; s.k = nearest(lane, e) }
      if (dist(e, z) > 16 && at > 0 && s.k < at) return walk(s, lane, at)
      // a grouping side takes the circle as a post: in a fight it walks on into the circle and shoots from there
      set(e, focus[s.team] >= 0 ? 'hold' : 'push', { x: z.x, z: z.z }, { r: Math.max(1.2, z.r - 1.5) })
      return
    }
    // held: a spot of a ring of 5 m around it, crouched, the face to the enemy base; every SHIFT seconds the next spot
    const n = [...st.values()].filter((q) => q.team === s.team && plan[s.team].get(q.u.tid || q.u.id) === i).indexOf(s)
    const k = (s.team * 3 + n * 3 + Math.floor((t + n * 4) / SHIFT)) % 8
    const far = lanes[s.team][1][lanes[s.team][1].length - 1]
    const p = Wd.near(z.x + Math.cos(k * 0.785) * 5, z.z + Math.sin(k * 0.785) * 5)
    set(e, 'hold', { x: p[0], z: p[1], yaw: yawTo(far.x - p[0], far.z - p[1]) }, { r: 2.5, crouch: true, edge: 0.8 })
  }

  // A grouping side does not run out one by one: at the base a fighter waits for its mates, then they go together.
  function muster(s, z) {
    const e = s.u, base = lanes[s.team][1][0]
    if (dist(e, base) > BASE_NEAR) { s.musterT = 0; return false }
    if (!s.musterT) s.musterT = t
    const alive = sideOf(s.team).filter((q) => q.hp > 0), near = alive.filter((q) => dist(q, base) < BASE_NEAR).length
    if (near >= Math.min(MATES, alive.length) || t - s.musterT > MUSTER) return false
    set(e, 'hold', { x: base.x, z: base.z, yaw: yawTo(z.x - base.x, z.z - base.z) }, { r: 4, crouch: false })
    return true
  }

  function think(dt) {
    S = C.S
    t += dt
    if ((planT -= dt) > 0 && t > TICK) return
    planT = TICK
    const zs = type === 'domination' ? points() : null
    if (zs && (replanT -= TICK) <= 0) { replanT = REPLAN; replan(0, zs); replan(1, zs) }
    for (const team of [0, 1]) {
      look(team)
      answer(team, zs)
      sideOf(team).forEach((e, i) => {
        const s = stateOf(e, team, i)
        if (e.hp <= 0) return
        if (s.help && t < s.helpT && dist(e, s.help) > 3) { set(e, 'move', s.help, { r: 3 }); return }
        s.help = null
        if (zs) holdPoint(s, zs)
        else bound(s)
      })
    }
  }
  return {
    think,
    reset() { st.clear(); calls[0].length = calls[1].length = 0; plan[0].clear(); plan[1].clear(); t = 0; planT = 0; replanT = 0; heldT[0] = heldT[1] = 0; focus[0] = focus[1] = -1 },
    state: (e) => { const s = st.get(e.tid || e.id); return s ? { lane: s.lane, k: s.k, stage: s.stage, job: s.help ? 'help' : 'lane' } : null },
    lanes,
    // the cells of the hold points (genre-fps-team.js builds the capture from them)
    holdCells: () => holdCells || (holdCells = tacHoldCells(lv)),
  }
}
