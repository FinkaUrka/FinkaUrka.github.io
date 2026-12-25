/*
 * genre-fps-tac.js: rounds of the tactical team mode of the first-person shooter (theme field tactical, mode 'bomb').
 * No three, no DOM. It takes the place of genre-fps-team.js in genre-fps-sim.js and has the same interface.
 *
 *   const tac = makeTac(C)        // C: the core of the fight (genre-fps-sim.js)
 *   tac.reset(focus); tac.pre(dt, inp) -> inp for the hero; tac.step(dt); tac.snap(); tac.goal(); tac.board()
 *   tac.buy(id) / tac.quick()     // the hero buys (genre-fps-tac-shop.js): { ok, why, id, price } / ids bought
 *   tac.next()                    // a fallen hero watches the next living ally
 *   tac.shop, tac.wallet, tac.sites, tac.seats, tac.charge, tac.phase, tac.plan
 *
 * A match: rounds until one side has T.tac.rounds wins; after rounds - 1 played rounds the sides swap roles (swap:
 * true) and the money and weapons start over. A round: buy (buyTime, nobody moves) -> live (roundTime) -> planted
 * (fuse) -> end (5 s). The attack wins when every defender is out or the charge goes off; the defence wins when every
 * attacker is out before the plant, the time runs out without a plant or the charge is defused. After the plant a
 * wiped attack does not end the round. Nobody comes back until the next round, there is no friendly fire.
 * The charge starts with one attacker; a fallen carrier drops it, any attacker takes it by walking over it. Plant:
 * inside a site, hold the action TAC.plant seconds standing still. Defuse: within TAC.reach of the charge, hold
 * TAC.defuse seconds (TAC.defuseKit with a kit). The blast hurts everybody within TAC.blast metres.
 *
 * Fighters (seats) keep their money and loadout between rounds: seats[0] is the hero, then the allies (S.allies,
 * team 0), then the other side (S.enemies, team 1). The units are rebuilt every round. A bot plays its weapon:
 * damage, rate, burst and distance come from the gun in its hands (gunPlay), the level from TAC_SKILL.
 *
 * Events (C.emit): tacPhase { phase, round, time }, tacBuy { who, item, price }, tacCarrier { who, name, mine },
 * tacDrop { x, z }, tacPlantStart { who, site }, tacPlanted { site, x, z, who }, tacDefuseStart { who, kit },
 * tacDefused { who }, tacBlast { x, z }, tacRoundEnd { winner, why, score, rewards }, tacSwap { side },
 * tacSay { who, key, args } (genre-fps-tac-brain.js), and the old feed, allyHit, allyDown, heroDown, matchOver.
 */
import { body } from './genre-fps-ai.js'
import { headMul } from './genre-fps-zones.js'
import { lobPitch } from './genre-fps-nade.js'
import { makeShop, gunPlay, TAC_SKILL, ARMOR_SOAK, HELMET_HEAD } from './genre-fps-tac-shop.js'
import { makeBrain } from './genre-fps-tac-brain.js'
import { orderStep, leash } from './genre-fps-tac-orders.js'

// plant, defuse, defuseKit: seconds of the held action; reach: how close to the charge a defuser stands; pick: how
// close an attacker takes a dropped charge; blast: radius, blastDmg: damage in the middle; end: pause after a round;
// buyZone, buyLate: the shop works this close to the own base for the first seconds of a round; heroCarry: chance
// that the hero starts with the charge; shot: speed of a bot bullet (m/s).
export const TAC = { plant: 3.2, defuse: 7, defuseKit: 3.5, reach: 1.6, pick: 1.2, blast: 10, blastDmg: 260, end: 5, buyZone: 14, buyLate: 10, heroCarry: 0.4, shot: 30 }
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)

export function makeTac(C) {
  const T = C.T, tac = T.tac, lv = C.lv, Wd = C.Wd, map = lv.tac, M = tac.money, X = T.texts
  const shop = makeShop(T)
  const at = (c) => ({ x: Wd.wx(c[0]), z: Wd.wz(c[1]) })
  // Sites in metres: the middle, plant spots, posts of the defence (hold) and of the attack after the plant (post).
  const sites = map.sites.map((s) => ({
    id: s.id, key: s.key, zi: map.nodes.findIndex((n) => n.rect === s.rect) + 1, ...at(s.c),
    plant: s.plant.map(at), hold: s.hold.map((h) => ({ ...at(h.c), yaw: h.yaw })), post: s.post.map((h) => ({ ...at(h.c), yaw: h.yaw })),
    enter: s.enter, back: s.back, nade: s.nade.map((n) => ({ from: at(n.from), to: at(n.to) })),
  }))
  const zoneAt = (x, z) => { const cx = lv.cellX(x), cz = lv.cellZ(z); return cx < 0 || cz < 0 || cx >= lv.W || cz >= lv.H ? 0 : map.zone[cz * lv.W + cx] }
  const siteAt = (x, z) => { const zi = zoneAt(x, z); return (zi && sites.find((s) => s.zi === zi)) || null }
  const unitDef = (a) => ({ id: a.id, role: 'shooter', name: a.name, look: a.look, model: a.model, hp: 100, speed: 3.4, damage: 7, size: 1, shot: 'bullet', ally: true })
  const levelOf = (team) => TAC_SKILL[team === 0 ? 'normal' : tac.difficulty] || TAC_SKILL.normal

  let S = null, H = null, seats = [], phase = 'buy', t = 0, liveT = 0, round = 0, score = [0, 0], lossRun = [0, 0], atk = 0, half = 0, ended = false
  let charge = { state: 'none', by: null, x: 0, z: 0, site: '', sx: 0, sz: 0 }, act = { who: null, kind: '', p: 0, site: null }
  let world = false, head = false, last = null, lastLoser = -1, watch = null, heroUse = false, heroBusy = false, brainT = 0, spyT = 0
  const own = {}, foeBuf = []
  const roleOf = (team) => (team === atk ? 'attack' : 'defend')
  const bodyOf = (s) => (s.hero ? H : s.unit)
  const aliveOf = (team) => { let n = 0; for (const s of seats) if (s.team === team && s.alive) n++; return n }
  const gain = (s, n) => { const got = shop.pay(s.w, n); s.earn += got; return got }

  const api = {
    own: true, noDrops: true, shop, sites, zoneAt, siteAt, TAC,
    get phase() { return phase }, get time() { return t }, get liveT() { return liveT }, get round() { return round }, get atk() { return atk }, get seats() { return seats },
    get charge() { return charge }, get act() { return act }, get score() { return score }, get wallet() { return seats[0].w }, get plan() { return brain.planOf(0) }, get last() { return last },
    roleOf, bodyOf, aliveOf, levelOf,
    get frozen() { return phase === 'buy' && !ended }, get match() { return null }, get cap() { return null }, waitOf: () => null,
  }
  const brain = makeBrain(C, api)
  // Hooks of the old bot code (genre-fps-ai.js, genre-fps-tactics.js): the order of a bot and the leash of a fighter
  // that lost its target; a bot bullet takes the damage of the gun in the hands.
  C.order = (e, dt, K) => orderStep(e, dt, C, K)
  C.leash = (e, dt, K) => leash(e, dt, C, K)
  const shoot0 = C.shoot
  C.shoot = (e, aim, look, dmg, speed, size) => {
    const g = e.gun
    if (!g) return shoot0(e, aim, look, dmg, speed, size)
    const F = e.tg || H, d = Math.hypot(F.x - e.x, F.z - e.z)
    // a shotgun shell flies as one bullet with the damage of all pellets, weaker with the distance
    shoot0(e, aim, look, g.pellets > 1 ? g.dmg * g.pellets * clamp(1.2 - d / 15, 0.2, 1) : g.dmg, TAC.shot, 1)
  }

  // ---------- fighters ----------
  // The gun in the hands of a bot sets how it fights (genre-fps-tactics.js reads these fields).
  function arm(e, s) {
    const g = shop.gun(s.w.main || s.w.side), p = gunPlay(g), k = levelOf(s.team)
    e.gun = g; e.hold = p.hold; e.gap = Math.max(0.07, 1 / g.rate); e.every = p.every; e.keep = p.keep; e.wind = p.wind
    e.bn = Math.max(1, p.bn[0] + Math.floor(C.R() * (p.bn[1] - p.bn[0] + 1)) + (p.bn[1] > 1 ? k.burst : 0))
    e.err = k.err * p.err * (C.touch && s.team === 1 ? 1.2 : 1); e.rx = k.rx; e.sight = p.sight
    if (s.def && s.def.damage) e.dmg = s.def.damage * k.dmg
    e.ar = s.w.armor; e.helm = s.w.helmet; e.nades = s.w.nades; e.kit = s.w.kit
  }
  function addUnit(s, c, yaw) {
    const e = C.makeUnit(s.def, c)
    e.team = s.team; e.ally = s.team === 0; e.tid = s.id; e.name = s.name; e.who = s; e.yaw = e.face = yaw
    e.hp = e.max = 100; e.order = null; e.act = ''; e.hearT = -9
    arm(e, s)
    ;(s.team === 0 ? S.allies : S.enemies).push(e)
    s.unit = e
    return e
  }
  // The hero takes the armor, the grenades and the guns of its wallet; cur: the gun to hold.
  function syncHero(cur) {
    const w = seats[0].w
    H.armor = w.armor; H.nades = w.nades
    C.regun(shop.guns(w), cur && shop.guns(w).includes(cur) ? cur : w.main || w.side)
  }

  function reset(focus) {
    S = C.S; H = S.hero; ended = false; round = 0; score = [0, 0]; lossRun = [0, 0]; half = 0; last = null; lastLoser = -1; brainT = 0
    atk = tac.side === 'attack' ? 0 : 1
    H.team = 0; H.tid = 'h'; H.name = T.hero.name; H.dead = false
    const seat = (id, team, name, def) => ({ id, team, name, def, hero: !def, w: shop.fresh(), alive: true, unit: null, job: '', k: 0, d: 0, a: 0, dmg: 0, earn: 0, hits: new Map() })
    seats = [seat('h', 0, T.hero.name, null)]
    for (const a of T.allies) seats.push(seat(a.id, 0, a.name, unitDef(a)))
    for (let i = 0; i < tac.team; i++) seats.push(seat('e' + (i + 1), 1, tac.names.them[i % 5], T.enemies.foe))
    H.who = seats[0]
    brain.reset()
    if (focus === 'last') score = [tac.rounds - 1, tac.rounds - 1]
    startRound()
    if (focus === 'danger') t = 0.05
  }

  function startRound() {
    round++
    const hs = seats[0]
    for (const s of seats) {
      // a survivor keeps what is left of the armor and the grenades
      const u = bodyOf(s)
      if (s.alive && u && round > 1) { s.w.armor = Math.round(s.hero ? H.armor : u.ar); s.w.nades = s.hero ? H.nades : u.nades }
      shop.carry(s.w, s.alive)
      s.alive = true; s.unit = null; s.earn = 0; s.hits.clear()
    }
    S.enemies.length = 0; S.allies.length = 0; S.shots.length = 0; S.drops.length = 0
    if (C.nades) C.nades.reset()
    for (const team of [0, 1]) {
      const sp = map.spawn[team === atk ? 0 : 1]
      let i = 0
      for (const s of seats) {
        if (s.team !== team) continue
        const c = sp.cells[i++ % sp.cells.length] || sp.c
        if (!s.hero) { addUnit(s, c, sp.yaw); continue }
        Object.assign(H, { hp: 100, max: 100, dead: false, y: 0, vy: 0, pitch: 0, inv: 0, crouch: false, slide: false, ads: 0, aim: false, bloom: 0, ground: true })
        C.placeHero(c, sp.yaw)
      }
    }
    syncHero()
    const att = seats.filter((s) => s.team === atk), bots = att.filter((s) => !s.hero)
    const carrier = hs.team === atk && (C.R() < TAC.heroCarry || !bots.length) ? hs : bots[Math.floor(C.R() * bots.length)]
    charge = { state: 'carried', by: carrier, x: 0, z: 0, site: '', sx: 0, sz: 0 }
    act = { who: null, kind: '', p: 0, site: null }
    watch = null; phase = 'buy'; t = tac.buyTime; liveT = 0
    brain.round()
    for (const s of seats) {
      if (s.hero) continue
      for (const id of shop.botBuy(s.w, { role: roleOf(s.team), job: s.job, lost: lastLoser === s.team, sniper: !!s.sniper, R: C.R })) C.emit('tacBuy', { who: s.id, item: id, price: shop.price(s.w, id) })
      arm(s.unit, s)
    }
    C.emit('tacPhase', { phase, round, time: t, side: roleOf(0), last: score[0] === tac.rounds - 1 && score[1] === tac.rounds - 1 })
    C.emit('tacCarrier', { who: carrier.id, name: carrier.name, mine: carrier === hs })
  }
  function go(next, time) { phase = next; t = time; C.emit('tacPhase', { phase, round, time }) }

  function endRound(w, why) {
    const lose = 1 - w, pay = [0, 0]
    score[w]++
    lossRun[w] = 0; lossRun[lose]++; lastLoser = lose
    pay[w] = M.win; pay[lose] = M.lose + M.streak * Math.min(3, lossRun[lose] - 1)
    for (const s of seats) gain(s, pay[s.team])
    act = { who: null, kind: '', p: 0, site: null }
    last = { winner: w, why, score: score.slice(), rewards: { win: pay[w], lose: pay[lose], mine: seats[0].earn } }
    brain.end(w, why)
    C.emit('tacRoundEnd', last)
    go('end', TAC.end)
  }
  function nextRound() {
    if (score[0] >= tac.rounds || score[1] >= tac.rounds) return finish(score[0] > score[1] ? 0 : 1)
    if (tac.swap && !half && round === tac.rounds - 1) {
      half = 1; atk = 1 - atk; lossRun = [0, 0]; lastLoser = -1
      for (const s of seats) { s.w = shop.fresh(); s.alive = true; s.unit = null }
      H.armor = 0; H.nades = 0
      C.emit('tacSwap', { side: roleOf(0) })
    }
    startRound()
  }
  function finish(winner) {
    if (ended) return
    ended = true; phase = 'over'
    S.result = { winner, reason: 'rounds', score: score.slice(), board: board() }
    C.emit('matchOver', S.result)
    if (winner === 0) C.win(false)
    else C.lose('match')
  }

  // ---------- the charge ----------
  function planted(s, site) {
    const u = bodyOf(s)
    charge = { state: 'planted', by: s, x: u.x, z: u.z, site: site.id, sx: site.x, sz: site.z }
    gain(s, M.plant)
    act = { who: null, kind: '', p: 0, site: null }
    C.emit('tacPlanted', { site: site.id, x: u.x, z: u.z, who: s.id })
    brain.heard(atk, u.x, u.z, 999)
    go('planted', tac.fuse)
  }
  function blast() {
    const x = charge.x, z = charge.z, R = TAC.blast
    C.emit('tacBlast', { x, z })
    C.emit('explode', { x, y: 0.4, z, r: R, src: 'charge' })
    charge.state = 'none'
    const hit = (u) => { const d = Math.hypot(u.x - x, u.z - z); return d < R ? TAC.blastDmg * (1 - d / R) * (Wd.los(x, 0.6, z, u.x, 1.1, u.z) ? 1 : 0.4) : 0 }
    world = true
    for (const e of S.enemies.slice()) { const n = hit(e); if (n > 0) { e.hp -= n; if (e.hp <= 0) C.kill(e, [e.x - x, 0, e.z - z], 'blast') } }
    for (const a of S.allies.slice()) { const n = hit(a); if (n > 0) hurtAlly(a, n, null) }
    if (!H.dead) { const n = hit(H); if (n > 0) C.hurt(n, x, z, null) }
    world = false
  }
  function stepCharge(dt) {
    const c = charge
    if (c.state === 'dropped') {
      for (const s of seats) {
        const u = s.team === atk && s.alive ? bodyOf(s) : null
        if (u && Math.hypot(u.x - c.x, u.z - c.z) < TAC.pick) { c.state = 'carried'; c.by = s; C.emit('tacCarrier', { who: s.id, name: s.name, mine: s.hero }); break }
      }
    }
    let who = null, kind = '', site = null
    if (phase === 'live' && c.state === 'carried' && c.by.alive) {
      const s = c.by, u = bodyOf(s)
      site = siteAt(u.x, u.z)
      if (site && (s.hero ? heroUse && !heroBusy && H.ground : u.act === 'plant')) { who = s; kind = 'plant' }
    } else if (phase === 'planted') {
      for (const s of seats) {
        const u = s.team !== atk && s.alive ? bodyOf(s) : null
        if (u && Math.hypot(u.x - c.x, u.z - c.z) <= TAC.reach && (s.hero ? heroUse && !heroBusy : u.act === 'defuse')) { who = s; kind = 'defuse'; break }
      }
    }
    if (who !== act.who || kind !== act.kind) {
      act = { who, kind, p: 0, site }
      if (who && kind === 'plant') { const u = bodyOf(who); C.emit('tacPlantStart', { who: who.id, site: site.id }); brain.heard(atk, u.x, u.z, 999, site.id) }
      if (who && kind === 'defuse') { C.emit('tacDefuseStart', { who: who.id, kit: !!who.w.kit }); brain.heard(1 - atk, c.x, c.z, 12) }
    }
    if (!who) return false
    act.p += dt / (kind === 'plant' ? TAC.plant : who.w.kit ? TAC.defuseKit : TAC.defuse)
    if (act.p < 1) return false
    if (kind === 'plant') { planted(who, site); return false }
    gain(who, M.defuse)
    charge.state = 'none'
    C.emit('tacDefused', { who: who.id })
    endRound(1 - atk, 'defuse')
    return true
  }

  // ---------- step ----------
  // Before the hero and the bots: the action key of the hero, the plans of the sides, the frozen hero of the buy time.
  function pre(dt, inp = {}) {
    heroUse = !!inp.use && !H.dead
    heroBusy = Math.hypot(inp.ax || 0, inp.ay || 0) > 0.25 || !!inp.fire
    if ((brainT -= dt) <= 0) { brainT = 0.25; if (!ended && phase !== 'buy') brain.think(0.25) }
    if ((spyT -= dt) <= 0) { spyT = 0.3; for (const a of S.allies) if (a.vis && a.tg && a.tg.team === 1) a.tg.seen = S.t + 2 }
    const w = seats[0].w, slot = typeof inp.slot === 'number' ? (inp.slot === 0 ? w.main || w.side : inp.slot === 1 ? w.side : null) : inp.slot
    for (const k in own) own[k] = undefined
    if (phase === 'buy' && !ended) { own.ax = own.ay = 0; own.fire = own.jump = own.run = own.nade = own.aim = false; own.crouch = false; own.dyaw = inp.dyaw; own.dpitch = inp.dpitch; own.reload = inp.reload; own.next = inp.next; own.slot = slot || undefined; return own }
    if (inp.slot === undefined) return undefined
    return Object.assign(own, inp, { slot: slot || undefined })
  }
  function step(dt) {
    if (ended || S.won || S.lost) return
    t -= dt
    if (H.dead) spectate(dt)
    if (phase === 'buy') { if (t <= 0) { go('live', tac.roundTime); brain.live() } return }
    if (phase === 'end') { if (t <= 0) nextRound(); return }
    liveT += dt
    if (stepCharge(dt)) return
    const a = aliveOf(atk), d = aliveOf(1 - atk)
    if (phase === 'live') {
      if (!a) return endRound(1 - atk, 'elim')
      if (!d) return endRound(atk, 'elim')
      if (t <= 0) return endRound(1 - atk, 'time')
    } else if (phase === 'planted') {
      if (t <= 0) { blast(); return endRound(atk, 'blast') }
      if (!d) return endRound(atk, 'elim')
    }
  }
  // A fallen hero watches a living ally over the shoulder (2.6 m behind, eyes at 1.9 m, kept off the walls); all
  // allies out: a high view of the charge, or of the middle of the map.
  const EYE = 1.62, BACK = 2.6, SIDE = 0.45
  function spectate(dt) {
    if (!watch || watch.hp <= 0 || !S.allies.includes(watch)) watch = S.allies[0] || null
    const k = Math.min(1, dt * 6)
    let x, z, y, yaw, pitch
    if (watch) {
      const a = watch, bx = Math.sin(a.yaw), bz = Math.cos(a.yaw), w = Wd.ray(a.x, 1.6, a.z, bx, 0, bz, BACK + 0.4)
      const back = Math.max(0.6, Math.min(BACK, w.t - 0.4))
      x = a.x + bx * back; z = a.z + bz * back; y = 1.9 - EYE; yaw = a.yaw; pitch = -0.16
      // A wall at the side: the camera steps away from it.
      for (const sd of [1, -1]) {
        const rx = Math.cos(a.yaw) * sd, rz = -Math.sin(a.yaw) * sd, r = Wd.ray(x, 1.9, z, rx, 0, rz, SIDE)
        if (r.t < SIDE) { x -= rx * (SIDE - r.t); z -= rz * (SIDE - r.t) }
      }
    } else {
      const c = charge.state === 'planted' ? { x: charge.x, z: charge.z } : at(map.mid)
      const t2 = (S.t || 0) * 0.12
      x = c.x + Math.sin(t2) * 9; z = c.z + Math.cos(t2) * 9; y = 7.5 - EYE; yaw = t2; pitch = -0.62
    }
    H.x += (x - H.x) * k; H.z += (z - H.z) * k; H.y = y; H.vx = H.vz = H.vy = 0; H.crouch = false
    let dy = yaw - H.yaw
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    H.yaw += dy * k; H.pitch += (pitch - H.pitch) * k
  }
  // The next living ally to watch.
  function next() {
    if (!H.dead || !S.allies.length) return
    watch = S.allies[(S.allies.indexOf(watch) + 1) % S.allies.length]
  }

  // ---------- damage and losses ----------
  // The armor of a bot soaks half as much of the hero's hits: with full armor a bot took about ten hits of a SMG.
  const BOT_ARMOR_SOFT = 0.5
  // What is left of the damage after the armor (body) or the helmet (head); the armor wears off by what it took.
  function soakOf(arm, helm, n, isHead, g, soft) {
    if (isHead) return { n: helm ? n * HELMET_HEAD / headMul(g ? g.head : 2) : n, arm }
    const took = Math.min(arm, n * ARMOR_SOAK * (soft ? BOT_ARMOR_SOFT : 1))
    return { n: n - took, arm: arm - took }
  }
  // A bot bullet: the head by the level of the shooter (a roll on the hit), then the armor of the target.
  const rollHead = (from) => !!from && !!from.who && !from.boom && C.R() < levelOf(from.team).head
  const headDmg = (from) => headMul(from.gun ? from.gun.head : 2)
  // The hero is hit (genre-fps-sim.js hurt): returns the damage that goes to the health.
  function soak(o, n, from) {
    if (o !== H) return n
    const hd = rollHead(from), r = hd ? { n: n * (seats[0].w.helmet ? HELMET_HEAD : headDmg(from)), arm: H.armor } : soakOf(H.armor, false, n, false, null)
    H.armor = r.arm
    return r.n
  }
  // A fighter of the other side is hit (genre-fps-sim.js damage has taken n already): the armor gives a part back.
  function dmg(from, to, n, isHead) {
    const fs = from === H ? seats[0] : from && from.who
    if (to !== H && to.who) {
      const g = from === H ? C.guns.def : from && from.gun
      if (head && !isHead) { const k = to.helm ? HELMET_HEAD : headDmg(from); to.hp -= n * (k - 1); n *= k }
      else { const r = soakOf(to.ar || 0, to.helm, n, isHead, g, from === H); to.hp += n - r.n; to.ar = r.arm; n = r.n }
      if (fs) to.who.hits.set(fs.id, S.t)
    }
    if (fs && fs.team !== (to === H ? 0 : to.team)) { fs.dmg += n; if (from) from.hurtT = S.t }
  }
  function down(s, k, isHead) {
    if (!s.alive) return
    const v = bodyOf(s), ks = world || !k ? null : k === H ? seats[0] : k.who || null
    s.alive = false; s.d++
    for (const u of S.enemies) if (u.tg === v) u.tg = null
    for (const u of S.allies) if (u.tg === v) u.tg = null
    let assist = 0
    if (ks && ks.team !== s.team) {
      ks.k++
      const g = ks.hero ? shop.gun(C.guns.cur) : k.gun
      gain(ks, g ? g.reward : M.kill)
      for (const [id, at0] of s.hits) if (id !== ks.id && S.t - at0 < 6) { const o = seats.find((q) => q.id === id); if (o && o.team === ks.team) { o.a++; assist++ } }
    }
    // No killer: the blast of the charge is named as the charge, anything else (the own grenade) as the fighter itself.
    C.emit('feed', { a: ks ? ks.name : world ? X.tacCharge : s.name, at: ks ? ks.team : world ? atk : s.team, b: s.name, bt: s.team, head: !!isHead, mine: !!(ks && ks.hero), assist })
    if (charge.state === 'carried' && charge.by === s) { charge.state = 'dropped'; charge.x = v.x; charge.z = v.z; C.emit('tacDrop', { x: v.x, z: v.z }) }
    brain.down(s, ks)
  }
  // genre-fps-sim.js kill: a fighter of the other side is out (by: an ally of the hero, nobody: the hero).
  function kill(v, by, why) { if (v.who) down(v.who, by || H, why === 'head') }
  function hurtAlly(a, n, from) {
    if (a.hp <= 0 || S.won || S.lost || shielded(a)) return false
    const hd = rollHead(from), r = hd ? { n: n * (a.helm ? HELMET_HEAD : headDmg(from)), arm: a.ar } : soakOf(a.ar || 0, false, n, false, null)
    a.ar = r.arm; a.hp -= r.n; a.last = r.n
    if (from && from.who) { from.who.dmg += r.n; a.who.hits.set(from.who.id, S.t); from.hurtT = S.t }
    if (from && from.hp > 0 && !a.vis) { a.tg = from; a.lx = from.x; a.lz = from.z; a.lost = 0; if (!a.alert) { a.alert = true; a.st = 'hunt' } }
    C.emit('allyHit', { e: a, dmg: r.n })
    if (a.hp <= 0) {
      const i = S.allies.indexOf(a)
      if (i >= 0) S.allies.splice(i, 1)
      C.emit('allyDown', { e: a, dir: from ? [a.x - from.x, 0, a.z - from.z] : [0, 0, 0], head: hd })
      down(a.who, from && from.who ? from : null, hd)
    }
    return true
  }
  function heroDown(from) {
    H.hp = 0; H.dead = true; H.vx = H.vz = 0
    down(seats[0], from && from.who ? from : null, false)
    C.emit('heroDown', { wait: 0 })
    return true
  }
  // Nobody is hurt in the buy time and after the round is decided.
  const shielded = () => phase === 'buy' || phase === 'end' || ended
  // A bot bullet: a bullet of the hero's side hits the other side and the other way round (the hero is checked by the sim).
  function shotHits(s) {
    const list = s.team === 0 ? S.enemies : S.allies
    for (const u of list) {
      const b = body(u)
      if (Math.hypot(s.x - u.x, s.z - u.z) >= b.r + 0.1 + 0.12 * s.size || s.y < u.y - 0.1 || s.y > b.top + 0.35) continue
      const from = s.by && s.by.hp > 0 ? s.by : null
      head = !u.ally && rollHead(s.by)
      C.hurtUnit(u, s.dmg, from)
      head = false
      return true
    }
    return false
  }
  // Sounds: a shot is heard by the other side (genre-fps-tac-brain.js keeps what a side knows).
  function fired(o) {
    if (phase === 'buy' || !o || S.t - (o.fireT || -9) < 0.6) return
    o.fireT = S.t
    brain.heard(o === H || o.team === 0 ? 0 : 1, o.x, o.z, 40, '', o === H ? seats[0] : o.who)
  }

  // ---------- the hero in the shop ----------
  function canBuy() {
    if (ended || H.dead) return false
    if (phase === 'buy') return true
    const sp = map.spawn[atk === 0 ? 0 : 1].c
    return phase === 'live' && liveT < TAC.buyLate && Math.hypot(H.x - Wd.wx(sp[0]), H.z - Wd.wz(sp[1])) < TAC.buyZone
  }
  function heroWallet() { const w = seats[0].w; w.armor = Math.round(H.armor); w.nades = H.nades; return w }
  function buy(id) {
    if (!canBuy()) return { ok: false, why: 'time', id, price: 0 }
    const r = shop.buy(heroWallet(), id, roleOf(0))
    if (r.ok) { syncHero(shop.gun(id) ? id : C.guns.cur); C.emit('tacBuy', { who: 'h', item: id, price: r.price }) }
    return r
  }
  function quick() {
    if (!canBuy()) return []
    const w = heroWallet(), was = w.money, got = shop.quick(w, roleOf(0))
    if (got.length) { syncHero(got.find((id) => shop.gun(id)) || C.guns.cur); C.emit('tacBuy', { who: 'h', item: 'quick', price: was - w.money, items: got }) }
    return got
  }
  function canPlant() { return phase === 'live' && !H.dead && charge.state === 'carried' && charge.by === seats[0] && !!siteAt(H.x, H.z) }
  function canDefuse() { return phase === 'planted' && !H.dead && atk !== 0 && Math.hypot(H.x - charge.x, H.z - charge.z) <= TAC.reach }

  // ---------- state ----------
  function snap() {
    const hs = seats[0], c = charge, u = c.state === 'carried' && c.by ? bodyOf(c.by) : null
    return {
      phase, round, time: Math.max(0, Math.ceil(t)), us: score[0], them: score[1], limit: tac.rounds, side: roleOf(0), money: hs.w.money,
      alive: [aliveOf(0), aliveOf(1)],
      charge: { state: c.state, x: r1(u ? u.x : c.x), z: r1(u ? u.z : c.z), site: c.site, t: phase === 'planted' ? r1(Math.max(0, t)) : 0, mine: c.state === 'carried' && c.by === hs },
      can: { buy: canBuy(), plant: canPlant(), defuse: canDefuse() }, use: act.who === hs ? r2(Math.min(1, act.p)) : 0,
      plan: brain.planOf(0), dead: !!H.dead, watch: H.dead && watch ? watch.name : '',
      armor: Math.round(H.armor), helmet: hs.w.helmet, kit: hs.w.kit, main: hs.w.main || '', pistol: hs.w.side,
    }
  }
  // Where the walker bot goes: the charge, the site of the plan, the carrier, the post of the defence.
  function anchor() {
    const hs = seats[0], c = charge
    if (H.dead || phase === 'buy' || phase === 'end') return [H.x, H.z, 4]
    if (atk === 0) {
      if (c.state === 'dropped') return [c.x, c.z, 0.6]
      if (c.state === 'planted') return [c.x, c.z, 7]
      if (c.by === hs) { const s = siteAt(H.x, H.z); if (s) return [H.x, H.z, 2]; const p = brain.siteOf(0) || sites[0]; return [p.plant[0].x, p.plant[0].z, 0.8] }
      const u = bodyOf(c.by)
      return u ? [u.x, u.z, 5] : [H.x, H.z, 4]
    }
    if (c.state === 'planted') return [c.x, c.z, 1]
    const p = brain.postOf(0) || sites[0].hold[0] || sites[0]
    return [p.x, p.z, 3]
  }
  function goal() { return { step() {}, anchor, snap } }
  function board() {
    return seats.map((s) => ({ id: s.id, name: s.name, team: s.team, kills: s.k, deaths: s.d, assists: s.a, damage: Math.round(s.dmg), cap: s.w.money, alive: s.alive, me: s.hero }))
      .sort((a, b) => a.team - b.team || b.kills - a.kills || a.deaths - b.deaths)
  }
  // A bot throws a grenade to a point (genre-fps-nade.js lob): the look by the distance.
  function lob(e, x, z) {
    if (!C.nades || !C.nades.lob || !(e.nades > 0)) return false
    const d = Math.hypot(x - e.x, z - e.z)
    if (d < 5 || d > 30 || !C.nades.lob(e, yawTo(x - e.x, z - e.z), lobPitch(d, 1.4))) return false
    e.nades--; e.who.w.nades = e.nades
    return true
  }

  return Object.assign(api, {
    reset, pre, step, kill, hurtAlly, heroDown, shielded, soak, dmg, shotHits, blast() {}, snap, goal, fired, board, buy, quick, next, lob, brain,
    // radio of the hero: 'A' | 'B' | 'follow' (genre-fps-tac-brain.js order); not in the buy time and not when fallen
    order: (kind) => (phase === 'live' || phase === 'planted') && !H.dead && brain.order(0, kind),
    foesOf(e) {
      if (e.ally) return S.enemies
      foeBuf.length = 0
      if (!H.dead) foeBuf.push(H)
      for (const a of S.allies) foeBuf.push(a)
      return foeBuf
    },
  })
}
