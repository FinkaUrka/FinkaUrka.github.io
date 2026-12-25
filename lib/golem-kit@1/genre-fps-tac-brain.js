/*
 * genre-fps-tac-brain.js: the team brain of the bots of the tactical mode (genre-fps-tac.js). No three, no DOM.
 *
 *   const brain = makeBrain(C, A)     // C: the core of the fight, A: the round module (phase, seats, charge, sites ...)
 *   brain.reset(); brain.round(); brain.live(); brain.think(dt); brain.end(winner, why)
 *   brain.heard(team, x, z, range, site, who)   // a sound made by `team`: the other side hears it
 *   brain.planOf(team) / brain.siteOf(team) / brain.postOf(team)
 *
 * Four times a second each side reads the round (phase, time, who is alive, the charge, contacts) and writes an
 * order e.order to every bot (genre-fps-tac-orders.js carries it out). A side remembers what any of its fighters saw
 * or heard for KEEP seconds (contacts).
 * Attack: a plan for the round (rush, split, slow, fake on A or B; not the same three rounds in a row), jobs (entry,
 * second, support, lurker; the carrier plants), gathering before the entry, a grenade of the support, the entry in
 * turns, the plant when the site is quiet, posts after the plant, the retreat before the blast.
 * Defence: a setup (2A-1M-2B, 3A-2B, 2A-3B), posts of the sites, the rotation of the middle fighter at once and of one
 * anchor after the delay of the level, the retake after the plant by two ways with a short wait for a partner, the
 * defuse by the one with a kit or the nearest. The last fighter against three saves the weapon (normal and hard).
 * Lines of the allies of the hero go out as tacSay events, not more often than once in SAY seconds.
 */
const KEEP = 6, SAY = 2.5, FRESH = 4, EDGE = 0.6
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)
const SETUPS = { '2A-1M-2B': ['A', 'B', 'M', 'A', 'B'], '3A-2B': ['A', 'B', 'A', 'B', 'A'], '2A-3B': ['B', 'A', 'B', 'A', 'B'] }
// Seconds after the start of the entry when a job goes in.
const ENTRY = { entry: 0, second: 1.2, support: 1.8, lurker: 3.2 }

export function makeBrain(C, A) {
  const T = C.T, tac = T.tac, lv = C.lv, Wd = C.Wd, map = lv.tac, X = T.texts
  const pt = (c) => { const p = Wd.near(Wd.wx(c[0]), Wd.wz(c[1])); return { x: p[0], z: p[1] } }
  const nodes = new Map(map.nodes.map((n, i) => [n.id, { id: n.id, key: n.key, zi: i + 1, ...pt(n.c) }]))
  const siteOf = (id) => A.sites.find((s) => s.id === id) || A.sites[0]
  const other = (id) => (id === 'A' ? 'B' : 'A')
  // Which site a place of the map belongs to: the site, its entries and the lane before the main entry.
  const near = new Map()
  for (const s of A.sites) {
    near.set(s.zi, s.id)
    for (const id of s.enter) if (nodes.has(id)) near.set(nodes.get(id).zi, s.id)
    const r = map.routes[s.id][0], lane = nodes.get(r[r.length - 3])
    if (lane && !near.has(lane.zi) && lane.id !== 'baseA') near.set(lane.zi, s.id)
  }
  const spawn = (team) => pt(map.spawn[team === A.atk ? 0 : 1].c)
  let S = null, mem = [], sites2 = []   // sites2: sites the attack went to, round by round

  const mk = () => ({ contacts: [], plan: null, hist: [], sayT: -9, q: [], posts: new Map(), rot: { site: '', t: 0 }, fit: false, t0: 0, order: null })
  const bots = (team) => { const out = []; for (const s of A.seats) if (s.team === team && s.alive && !s.hero && s.unit) out.push(s); return out }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const set = (e, kind, p, o) => {
    const q = e.order
    if (q && q.kind === kind && q.x === p.x && q.z === p.z) { if (o) Object.assign(q, o); return q }
    e.wpT = 0
    return (e.order = { kind, x: p.x, z: p.z, r: 1.2, yaw: p.yaw, ...o })
  }

  // ---------- what a side knows ----------
  function note(m, id, x, z, seen, site, carrier) {
    let c = m.contacts.find((k) => k.id === id)
    if (!c) { c = { id, x, z, t: 0, seen: false, site: '', first: S.t }; m.contacts.push(c) }
    if (!seen && c.seen && S.t - c.t < 1.5) return c
    c.x = x; c.z = z; c.t = S.t; c.seen = !!seen; c.carrier = !!carrier
    c.site = site || near.get(A.zoneAt(x, z)) || ''
    return c
  }
  function look(team, m) {
    for (let i = m.contacts.length - 1; i >= 0; i--) if (S.t - m.contacts[i].t > KEEP) m.contacts.splice(i, 1)
    for (const s of bots(team)) {
      const e = s.unit, F = e.tg
      if (!e.vis || !F || !F.who || F.who.team === team) continue
      const was = m.contacts.find((k) => k.id === F.who.id), fresh = !was || !was.seen
      note(m, F.who.id, F.x, F.z, true, '', A.charge.state === 'carried' && A.charge.by === F.who)
      if (team === 0 && fresh) { const n = map.nodes[A.zoneAt(F.x, F.z) - 1]; if (n) say(m, e, 'tacSee', { place: X[n.key] || '' }) }
    }
    // the hero is a fighter of side 0: what the player has in sight, the side knows
    const H = S.hero
    if (team === 0 && !H.dead) for (const e of S.enemies) if (e.who && Math.hypot(e.x - H.x, e.z - H.z) < 40 && Math.abs(angle(yawTo(e.x - H.x, e.z - H.z) - H.yaw)) < 0.7 && Wd.los(H.x, H.y + 1.5, H.z, e.x, 1.4, e.z)) note(m, e.who.id, e.x, e.z, true, '', A.charge.by === e.who && A.charge.state === 'carried')
  }
  const angle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
  // A sound of `team` at a point: fighters of the other side in range turn to it and the side remembers the place.
  function heard(team, x, z, range, site, who) {
    if (!S) return
    const m = mem[1 - team]
    let any = range >= 900
    for (const s of bots(1 - team)) {
      const e = s.unit, d = Math.hypot(e.x - x, e.z - z)
      if (d > range * A.levelOf(1 - team).hear) continue
      any = true
      if (!e.vis) { e.hx = x; e.hz = z; e.hearT = S.t + 2.5 }
    }
    if (any) { const c = note(m, who ? who.id : 'snd', x, z, false, site || ''); if (site) c.plant = true }
  }
  function steps(team) {
    for (const s of A.seats) {
      if (s.team !== team || !s.alive) continue
      const u = A.bodyOf(s)
      if (u && (s.hero ? u.run && u.moving : !u.crouch && Math.hypot(u.vx, u.vz) > 3.1)) heard(team, u.x, u.z, 12, '', s)
    }
  }
  function say(m, e, key, args) {
    if (m !== mem[0] || S.t - m.sayT < SAY) return false
    m.sayT = S.t
    C.emit('tacSay', { who: e.name, key, args: args || {} })
    return true
  }

  // ---------- attack ----------
  function planAttack(team, m) {
    const k = A.levelOf(team)
    let list = []
    for (const kind of k.plans) for (const s of ['A', 'B']) list.push(kind + s)
    const h = m.hist, n = h.length
    if (n >= 2 && h[n - 1] === h[n - 2]) list = list.filter((p) => p !== h[n - 1])
    const name = list[Math.floor(C.R() * list.length)] || 'rushA'
    h.push(name)
    const kind = name.slice(0, -1), site = name.slice(-1)
    // fake: two fighters show up at the other site first; slow: everybody holds the map, then the quieter site
    m.plan = { name, kind, site, stage: kind === 'slow' || kind === 'fake' ? 'wait' : 'go', until: kind === 'slow' ? 25 + C.R() * 10 : kind === 'fake' ? 14 : 0, t1: 0, t2: 0, nade: false, ok: 0 }
    const jobs = ['entry', 'second', 'support', 'lurker', 'second']
    let i = 0
    for (const s of A.seats) if (s.team === team && !s.hero) { s.job = jobs[i++ % jobs.length]; s.sniper = false; s.lane = kind === 'split' ? (i % 2 ? 0 : 1) : s.job === 'lurker' ? 1 : 0; s.show = kind === 'fake' && i <= 2 }
  }
  // Where a fighter gathers before the entry: some cells before the entry of its lane.
  const gatherOf = (site, lane) => (site.nade[lane] || site.nade[0] || { from: site }).from
  function attack(team, m) {
    const p = m.plan, list = bots(team), c = A.charge, site = siteOf(p.site), H = S.hero
    if (!list.length) return
    if (A.phase === 'planted') return afterPlant(team, m, list, site)
    const left = A.time, foes = A.aliveOf(1 - team)
    // the last one against three: keep the weapon
    if (A.levelOf(team).save && A.aliveOf(team) === 1 && foes >= 3) { set(list[0].unit, 'retreat', spawn(team), { r: 3 }); return }
    if (p.stage === 'wait') {
      const mid = nodes.get('mid') || site
      list.forEach((s, i) => {
        const r = map.routes[s.show ? other(p.site) : i % 2 ? 'A' : 'B'][0], n = p.kind === 'fake' && !s.show ? mid : s.show ? gatherOf(siteOf(other(p.site)), 0) : i === 4 ? mid : nodes.get(r[r.length - 3]) || mid
        // waiting reads as holding an angle: crouched, the face toward the site of the plan (not an idle stand)
        const to = siteOf(s.show ? other(p.site) : p.site)
        if (Math.hypot(s.unit.x - n.x, s.unit.z - n.z) > 4) set(s.unit, 'move', n, { r: 3.5, quiet: p.kind === 'slow' })
        else set(s.unit, 'hold', { x: n.x, z: n.z, yaw: yawTo(to.x - n.x, to.z - n.z) }, { r: 3.5, crouch: true })
      })
      if (c.state === 'dropped') set(list.slice().sort((a, b) => dist(a.unit, c) - dist(b.unit, c))[0].unit, 'move', c, { r: 0.4 })
      if (A.liveT < p.until && left > 45) return
      if (p.kind === 'slow') { const a = m.contacts.filter((k) => k.site === 'A').length, b = m.contacts.filter((k) => k.site === 'B').length; if (a !== b) p.site = a < b ? 'A' : 'B' }
      p.stage = 'go'
      return attack(team, m)
    }
    // the charge lies on the ground: the nearest fighter takes it
    let fetch = null
    if (c.state === 'dropped') { let bd = 1e9; for (const s of list) { const d = dist(s.unit, c); if (d < bd) { bd = d; fetch = s } } }
    if (p.stage === 'go') {
      let near = 0, main = 0
      for (const s of list) {
        const g = gatherOf(site, s.lane)
        if (s !== fetch) set(s.unit, 'move', g, { r: 3 })
        if (s.lane === 0 || p.kind === 'split') { main++; if (dist(s.unit, g) < 6) near++ }
      }
      if (team === 0 && !H.dead && dist(H, gatherOf(site, 0)) < 8) near++
      if (near && !p.t1) p.t1 = S.t
      if (near >= Math.min(3, main) || (p.t1 && S.t - p.t1 > (p.kind === 'rush' ? 2.5 : 6)) || left < 40) { p.stage = 'entry'; p.t2 = S.t }
    }
    if (p.stage === 'entry') {
      const dt = S.t - p.t2
      // a grenade of the support before the first one goes in
      if (!p.nade) {
        p.nade = true
        const s = list.find((q) => q.job === 'support' && q.unit.nades > 0) || list.find((q) => q.unit.nades > 0)
        if (s && C.R() < A.levelOf(team).nade) { const nd = site.nade[s.lane] || site.nade[0]; if (nd && A.lob(s.unit, nd.to.x, nd.to.z)) say(m, s.unit, 'tacCover') }
      }
      // the plant: the site has been quiet for 2 s, or the time presses
      const hot = m.contacts.some((k) => k.seen && S.t - k.t < 2 && A.zoneAt(k.x, k.z) === site.zi)
      const may = dt > 2.5 && (!hot || left < 30 || dt > 14)
      list.forEach((s, i) => {
        if (s === fetch) return
        const e = s.unit, carry = c.state === 'carried' && c.by === s
        if (carry) {
          if (may) { const spot = site.plant.slice().sort((a, b) => dist(e, a) - dist(e, b))[0] || site; set(e, 'plant', spot, { r: 0.9, sure: left < 12 }) }
          else set(e, dt > 2.2 ? 'push' : 'move', dt > 2.2 ? site.plant[0] || site : gatherOf(site, s.lane), { r: 3 })
          return
        }
        if (dt < (ENTRY[s.job] || 0)) return
        set(e, 'push', site.post[i % Math.max(1, site.post.length)] || site, { r: 1.5 })
      })
    }
    if (fetch) set(fetch.unit, 'move', c, { r: 0.4 })
  }
  function afterPlant(team, m, list, site0) {
    const c = A.charge, site = siteOf(c.site || site0.id), left = A.time
    const hot = m.contacts.some((k) => S.t - k.t < 3 && Math.hypot(k.x - c.x, k.z - c.z) < 16)
    const leave = left < (hot ? 5 : 10)
    list.forEach((s, i) => {
      const e = s.unit
      if (leave) {
        // away from the blast: the nearest gathering place farther than 13 m from the charge
        let best = null, bd = 1e9
        for (const g of [gatherOf(site, 0), gatherOf(site, 1), spawn(team)]) { const d = dist(e, g); if (Math.hypot(g.x - c.x, g.z - c.z) > 13 && d < bd) { bd = d; best = g } }
        set(e, 'retreat', best || spawn(team), { r: 2 })
        return
      }
      const p = site.post[i % Math.max(1, site.post.length)] || site
      set(e, 'hold', p, { r: 2.5, crouch: true })
    })
  }

  // ---------- defence ----------
  function planDefence(team, m) {
    const n2 = sites2.length, stack = n2 >= 2 && sites2[n2 - 1] === sites2[n2 - 2] && C.R() < 0.5 ? sites2[n2 - 1] : ''
    const r = C.R(), name = stack ? (stack === 'A' ? '3A-2B' : '2A-3B') : r < 0.6 ? '2A-1M-2B' : r < 0.8 ? '3A-2B' : '2A-3B'
    m.plan = { name, kind: 'hold', site: '', stage: 'hold' }
    m.posts.clear(); m.rot = { site: '', t: 0 }; m.fit = false
    const slots = SETUPS[name], count = { A: 0, B: 0, M: 0 }
    let i = 0
    for (const s of A.seats) {
      if (s.team !== team || s.hero) continue
      const at = slots[i++ % slots.length]
      s.job = at === 'M' ? 'rotator' : 'anchor'; s.sniper = false
      m.posts.set(s.id, postAt(at, count[at]++))
    }
    // one long gun on the long lane of the defence
    const far = A.seats.find((s) => s.team === team && !s.hero && m.posts.get(s.id).site === 'A')
    if (far && C.R() < 0.5) far.sniper = true
  }
  function postAt(at, k) {
    if (at === 'M') { const mid = nodes.get('mid'), to = nodes.get('midS') || spawn(A.atk); return { site: 'M', k, x: mid.x, z: mid.z, yaw: yawTo(to.x - mid.x, to.z - mid.z) } }
    const s = siteOf(at), h = s.hold[k % Math.max(1, s.hold.length)] || s
    return { site: at, k, x: h.x, z: h.z, yaw: h.yaw }
  }
  // The hero defends too: after 6 s two bots stand at the site where the hero is not.
  function refit(team, m) {
    const H = S.hero, at = near.get(A.zoneAt(H.x, H.z))
    if (!at || H.dead) return
    const list = bots(team), want = { [at]: 1, [other(at)]: 2, M: 1 }, count = { A: 0, B: 0, M: 0 }
    list.sort((a, b) => (m.posts.get(a.id).site === other(at) ? 0 : 1) - (m.posts.get(b.id).site === other(at) ? 0 : 1))
    for (const s of list) {
      const p = m.posts.get(s.id), to = count[p.site] < (want[p.site] || 0) ? p.site : ['A', 'B', 'M'].find((q) => count[q] < (want[q] || 0)) || p.site
      m.posts.set(s.id, postAt(to, count[to]++))
      s.job = to === 'M' ? 'rotator' : 'anchor'
    }
  }
  function hotSite(m) {
    let best = '', bn = 0
    for (const id of ['A', 'B']) {
      let n = 0, sure = false
      for (const k of m.contacts) if (k.site === id && S.t - k.t < FRESH) { n++; if (k.carrier || k.plant) sure = true }
      if ((n >= 2 || sure) && n + (sure ? 5 : 0) > bn) { bn = n + (sure ? 5 : 0); best = id }
    }
    return best
  }
  function defence(team, m) {
    const list = bots(team), c = A.charge
    if (!list.length) return
    if (A.phase === 'planted') return retake(team, m, list)
    // a radio order of the hero: everybody holds the named site till the end of the round
    if (m.order && m.order.site) { for (const s of list) set(s.unit, 'hold', m.posts.get(s.id), { r: 2.5, crouch: true, edge: EDGE }); return }
    if (team === 0 && !m.fit && A.liveT > 6) { m.fit = true; refit(team, m) }
    const hot = hotSite(m)
    if (hot && m.rot.site !== hot) {
      m.rot = { site: hot, t: S.t, who: null }
      const mover = list.find((s) => m.posts.get(s.id).site === 'M') || list.find((s) => m.posts.get(s.id).site !== hot)
      if (mover) say(m, mover.unit, 'tacRotate', { site: hot })
    }
    // the middle one goes at once, the anchors of the other site one by one every `rotate` seconds, the last one
    // stays; the plant has started: everybody goes
    const delay = A.levelOf(team).rotate, on = m.rot.site
    const all = !!on && m.contacts.some((q) => q.plant && q.site === on && S.t - q.t < FRESH)
    const may = on ? Math.floor((S.t - m.rot.t) / delay) : 0
    let k = 2, sent = 0, far = 0
    for (const s of list) { const p = m.posts.get(s.id); if (p.site !== 'M' && p.site !== on) far++ }
    for (const s of list) {
      let p = m.posts.get(s.id)
      if (on && p.site !== on) {
        const anchor = p.site !== 'M' && (all || (sent < may && sent < far - 1))
        if (p.site === 'M' || anchor) { if (anchor) sent++; p = postAt(on, k++) }
      }
      // a defender on its post has the angle ready: it reacts and aims better there (EDGE)
      set(s.unit, 'hold', p, { r: 2.5, crouch: true, edge: EDGE })
    }
  }
  function retake(team, m, list) {
    const c = A.charge, left = A.time, routes = map.retake[c.site] || map.retake.A, H = S.hero
    const hot = m.contacts.some((k) => S.t - k.t < 2.5 && Math.hypot(k.x - c.x, k.z - c.z) < 12)
    // nobody can make it: the last one saves the weapon
    if (A.levelOf(team).save && A.aliveOf(team) === 1 && A.aliveOf(1 - team) >= 3) { set(list[0].unit, 'retreat', spawn(team), { r: 3 }); return }
    let doer = null, bd = 1e9
    for (const s of list) { const d = dist(s.unit, c) - (s.w.kit ? 6 : 0); if (d < bd) { bd = d; doer = s } }
    list.forEach((s, i) => {
      const e = s.unit, need = s.w.kit ? A.TAC.defuseKit : A.TAC.defuse, d = dist(e, c)
      if (s === doer && (!hot || left < need + 3) && (d < 14 || left < need + 8)) { set(e, 'defuse', c, { r: 1.3, sure: left < need + 3 }); return }
      const rt = s.rt || (s.rt = { stage: d < 14 ? 'in' : 'go', t: 0 })
      const r = routes[i % 2 ? 2 : 0] || routes[0], wp = nodes.get(r[r.length - 2]) || c
      if (rt.stage === 'go') {
        set(e, 'move', wp, { r: 3 })
        if (dist(e, wp) < 4 || d < 14) { rt.stage = 'wait'; rt.t = S.t }
      } else if (rt.stage === 'wait') {
        // a partner is near, or 4 s passed, or the time presses: in
        const mate = list.some((q) => q !== s && dist(q.unit, e) < 10) || (team === 0 && !H.dead && dist(H, e) < 10)
        if (mate || S.t - rt.t > 4 || left < need + 12) rt.stage = 'in'
      }
      if (rt.stage === 'in') set(e, 'push', c, { r: s === doer ? 1.3 : 3.5 })
    })
  }

  // ---------- the round ----------
  function round() {
    S = C.S
    for (const team of [0, 1]) {
      const m = mem[team]
      m.contacts.length = 0; m.q.length = 0; m.sayT = -9; m.order = null
      for (const s of A.seats) if (s.team === team) { s.rt = null; s.job = ''; s.lane = 0; s.show = false }
      if (team === A.atk) planAttack(team, m); else planDefence(team, m)
    }
  }
  function live() {
    const m = mem[0], list = bots(0)
    if (!list.length) return
    const p = m.plan
    m.sayT = -9
    say(m, list[0].unit, A.atk === 0 && p.kind !== 'slow' ? (p.site === 'A' ? 'tacPlanA' : 'tacPlanB') : 'tacHoldPos')
    const car = list.find((s) => A.charge.by === s)
    if (car) m.q.push({ t: S.t + 3, e: car.unit, key: 'tacCarry', ok: () => A.charge.state === 'carried' && A.charge.by === car })
  }
  function think() {
    S = C.S
    for (const team of [0, 1]) {
      const m = mem[team]
      look(team, m)
      steps(1 - team)
      if (A.phase === 'end') { for (const s of bots(team)) set(s.unit, 'hold', { x: s.unit.x, z: s.unit.z }, { r: 4 }); continue }
      if (team === A.atk) attack(team, m); else defence(team, m)
      if (m.order && m.order.kind === 'follow') follow(team)
    }
    const q = mem[0].q
    if (q.length && S.t >= q[0].t) { const k = q.shift(); if (k.e.hp > 0 && (!k.ok || k.ok())) say(mem[0], k.e, k.key, k.args) }
  }

  // Radio of the hero (Z, 1 2 3): 'A' or 'B' sends the squad to that site (attack: a rush there; defence: every post
  // there), 'follow' keeps the bots behind the hero. Till the end of the round; the charge and a defuse go on as before.
  function order(team, kind) {
    const m = mem[team], list = bots(team), H = S.hero
    if (!m || !m.plan || (kind !== 'A' && kind !== 'B' && kind !== 'follow')) return false
    m.order = kind === 'follow' ? { kind } : { kind: 'site', site: kind }
    if (kind !== 'follow' && A.phase !== 'planted') {
      if (team === A.atk) {
        m.plan = { ...m.plan, name: 'rush' + kind, kind: 'rush', site: kind, stage: 'go', until: 0 }
        for (const s of list) { s.lane = s.job === 'lurker' ? 1 : 0; s.show = false; s.rt = null }
      } else {
        let k = 0
        for (const s of list) m.posts.set(s.id, postAt(kind, k++))
      }
    }
    // the line of the hero and the answer of a bot go out with the next think (events live inside a step)
    const first = list[0]
    m.sayT = -9
    if (first) m.q.unshift({ t: S.t + SAY + 0.2, e: first.unit, key: kind === 'follow' ? 'tacCover' : 'tacRotate', args: { site: kind } })
    m.q.unshift({ t: S.t, e: H, key: kind === 'A' ? 'tacPlanA' : kind === 'B' ? 'tacPlanB' : 'tacFollow' })
    return true
  }
  // Behind the hero in a short line; the carrier inside a site and a defuser keep their own work.
  function follow(team) {
    const H = S.hero, list = bots(team), c = A.charge
    if (H.dead) return
    const fx = Math.sin(H.yaw), fz = Math.cos(H.yaw), rx = Math.cos(H.yaw), rz = -Math.sin(H.yaw)
    let i = 0
    for (const s of list) {
      const e = s.unit, o = e.order
      if (o && (o.kind === 'plant' || o.kind === 'defuse')) continue
      if (c.by === s && A.siteAt(e.x, e.z)) continue
      const back = 2.5 + Math.floor(i / 2) * 1.8, side = (i % 2 ? 1 : -1) * 1.2
      i++
      set(e, 'follow', { x: H.x + fx * back + rx * side, z: H.z + fz * back + rz * side, yaw: H.yaw }, { r: 1.6 })
    }
  }

  return {
    order,
    reset() { S = C.S; mem = [mk(), mk()]; sites2 = [] },
    round, live, think, heard,
    end() { const p = mem[A.atk].plan; if (p) sites2.push(A.charge.site || p.site) },
    down() {},
    planOf: (team) => (mem[team] && mem[team].plan ? mem[team].plan.name : ''),
    siteOf: (team) => (mem[team] && mem[team].plan && mem[team].plan.site ? siteOf(mem[team].plan.site) : null),
    // where the hero is expected on defence: the site with fewer bots
    postOf(team) {
      const m = mem[team]
      if (!m) return null
      let a = 0, b = 0
      for (const p of m.posts.values()) { if (p.site === 'A') a++; if (p.site === 'B') b++ }
      const s = siteOf(a <= b ? 'A' : 'B')
      return s.hold[s.hold.length - 1] || s
    },
    get mem() { return mem },
  }
}
