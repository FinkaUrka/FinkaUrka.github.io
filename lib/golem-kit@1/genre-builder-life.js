/*
 * genre-builder-life.js: жизнь на улицах движка «стройка» (genre-builder.js) без DOM и three, одна на 2D и 3D
 * (Дима 01.12.2026: игрок просил город сверху с жителями, машинами, службами и кровью, а получил поле с домами).
 * Только картинка: правила, экономика, набеги и бот прежние (стреляют и гибнут налётчики по-прежнему в sim).
 *
 *   const life = makeLife(T, sim, { phone, seed })   // T из normalizeTheme: life, gore (кровь только при true), defs[].service
 *   life.step(dt)            // dt секунд игры (с ускорением), до отрисовки кадра
 *   life.on(e)               // события игры (foeDown, foeHit) для крови, тел и толпы
 *   life.people cars parked units crowd bodies vehicles   // списки для вида: { x, z (клетки), a (угол), kind, look, t }
 *   life.drain()             // { blood: [{ x, z, s, a }], fx: [{ type: 'shot' | 'spray', x, z, tx, tz }] } новое за кадр
 *   life.shooter(b, f)       // { x, z } бойца службы b рядом с налётчиком f (выстрел вида от него) или null
 *
 * Жители идут по тротуарам (край клетки дороги), машины по полосам, стоят на стоянках (S.lots стартового посёлка).
 * Службы по T.defs[].service: полиция и армия едут к безумцам и высаживают бойцов, пожарные к горящему, скорая к
 * раненым; в эпохе old пешие стражники, машин нет. За каждым налётчиком толпа безумцев (видимость орды), они ранят
 * прохожих, бойцы служб их отстреливают. Предел числа по ступени (телефон меньше), появление плавное.
 */
import { rng } from './look3d-base.js'
import { sides } from './genre-builder-sim.js'

export const LIFE_MAX = {
  pc: { people: 40, cars: 14, parked: 18, crowd: 24, units: 12, bodies: 12 },
  phone: { people: 16, cars: 6, parked: 8, crowd: 9, units: 6, bodies: 5 },
}
const SPEED = { walk: 0.55, run: 1.5, car: 1.3, svc: 2.4, crazy: 1.25, unit: 1.4 }
const LANE = 0.16, WALK = 0.38, BLOOD_RATE = 8
const angTo = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, k) }

export function makeLife(T, sim, o = {}) {
  // Кровь только по просьбе игрока (Дима 01.12 вечером): gore: true в теме; масло роботов не кровь, оно всегда.
  const on = T.life !== false, gore = T.gore === true, era = T.era
  const lim = o.max || LIFE_MAX[o.phone ? 'phone' : 'pc']
  // Машины в городе: не в старине, не на Луне и не под водой.
  const wheels = era !== 'old' && T.setting !== 'space' && T.setting !== 'underwater'
  const robots = !!(T.foe && T.foe.look && T.foe.look.kind === 'robot')
  const people = [], cars = [], parked = [], units = [], crowd = [], bodies = [], vehicles = []
  let blood = [], fx = []
  let W = 0, H = 0, road = null, roadList = [], roadKey = '', rnd = rng(o.seed || 7), nid = 0, clock = 0, bloodBudget = BLOOD_RATE, recheck = 0
  const doors = new Map()

  // ---------- сеть дорог ----------
  // road: 1 улица, 2 стоянка (по ней только пешком), 0 нет; streets — клетки улиц (машины, выезды служб).
  const isRoad = (i, j, walk) => i >= 0 && j >= 0 && i < W && j < H && (walk ? road[j * W + i] > 0 : road[j * W + i] === 1)
  let streets = []
  const cx = (c) => (c % W) + 0.5, cz = (c) => Math.floor(c / W) + 0.5
  let lastS = null
  function syncRoads() {
    const S = sim.S
    // Дороги меняются только постройкой, сносом и новой игрой: счётчики вместо обхода каждый кадр.
    const key = S.b.length + ':' + S.built + ':' + (S.lots ? S.lots.length : 0)
    if (key === roadKey && lastS === S) return
    roadKey = key; lastS = S
    W = sim.map.W; H = sim.map.H
    road = new Uint8Array(W * H); roadList = []
    for (const b of S.b) if (b.def.role === 'road' && b.prog >= 1) { road[b.z * W + b.x] = 1; roadList.push(b.z * W + b.x) }
    for (const c of S.lots || []) if (road[c] === 1) road[c] = 2
    streets = roadList.filter((c) => road[c] === 1)
    doors.clear()
    parked.length = 0
    // Стоянки: две машины на клетку поперёк, заполнены не все (по зерну клетки).
    if (wheels && on) for (const c of S.lots || []) {
      if (road[c] !== 2) continue
      for (const s of [-0.22, 0.22]) if (parked.length < lim.parked && ((c * 7 + (s > 0 ? 3 : 0)) % 10) < 7) parked.push({ id: ++nid, x: cx(c) + s, z: cz(c), a: (c % 2 ? 1 : -1) * Math.PI / 2, kind: 'car', look: (c * 3 + (s > 0 ? 1 : 0)) % 7 })
    }
  }
  const near4 = (c, w) => { const i = c % W, j = Math.floor(c / W), out = []; if (isRoad(i + 1, j, w)) out.push(c + 1); if (isRoad(i - 1, j, w)) out.push(c - 1); if (isRoad(i, j + 1, w)) out.push(c + W); if (isRoad(i, j - 1, w)) out.push(c - W); return out }
  function nearestRoad(x, z) {
    let best = -1, bd = 1e9
    for (const c of streets) { const d = (cx(c) - x) ** 2 + (cz(c) - z) ** 2; if (d < bd) { bd = d; best = c } }
    return best
  }
  // Клетка дороги у постройки (выезд службы), -1 если постройка без дороги.
  function doorOf(b) {
    if (doors.has(b.uid)) return doors.get(b.uid)
    let d = -1
    for (const [i, j] of sides(b.x, b.z, b.def.size)) if (isRoad(i, j)) { d = j * W + i; break }
    // У главного здания (дорога игры через него): ближняя улица в паре клеток.
    if (d < 0) { const c = nearestRoad(b.x + b.def.size / 2, b.z + b.def.size / 2); if (c >= 0 && (cx(c) - b.x - b.def.size / 2) ** 2 + (cz(c) - b.z - b.def.size / 2) ** 2 < 7) d = c }
    doors.set(b.uid, d)
    return d
  }
  function closest(from, st) {
    const seen = new Uint8Array(W * H), q = [from], x = st.x + st.def.size / 2, z = st.z + st.def.size / 2
    let best = from, bd = 1e9
    seen[from] = 1
    while (q.length) { const c = q.shift(), d = (cx(c) - x) ** 2 + (cz(c) - z) ** 2; if (d < bd) { bd = d; best = c } for (const n of near4(c)) if (!seen[n]) { seen[n] = 1; q.push(n) } }
    return best
  }
  function path(from, to) {
    if (from < 0 || to < 0) return null
    if (from === to) return []
    const prev = new Int32Array(W * H).fill(-1), q = [from]
    prev[from] = from
    while (q.length) { const c = q.shift(); if (c === to) break; for (const n of near4(c)) if (prev[n] < 0) { prev[n] = c; q.push(n) } }
    if (prev[to] < 0) return null
    const out = []
    for (let c = to; c !== from; c = prev[c]) out.push(c)
    return out.reverse()
  }

  // ---------- ход по дороге: цель — середина следующей клетки со сдвигом вбок (полоса, тротуар) ----------
  function lanePoint(c, n, off) {
    const dx = (n % W) - (c % W), dz = Math.floor(n / W) - Math.floor(c / W)
    return [cx(n) - dz * off, cz(n) + dx * off]
  }
  function pickNext(a, away) {
    if (a.path && a.pi < a.path.length) { a.n = a.path[a.pi++]; return }
    if (a.path) { a.n = -1; return }
    const ns = near4(a.c, a.walk)
    if (!ns.length) { a.n = -1; return }
    let list = ns.length > 1 ? ns.filter((n) => n !== a.p) : ns
    if (away) list = [list.reduce((p, n) => ((cx(n) - away.x) ** 2 + (cz(n) - away.z) ** 2 > (cx(p) - away.x) ** 2 + (cz(p) - away.z) ** 2 ? n : p))]
    a.n = list[Math.floor(rnd() * list.length)]
  }
  // false: дорога кончилась (путь пройден или клетка не дорога).
  function stepRoad(a, dt, speed, off, away) {
    if (!road[a.c]) return false
    if (a.n < 0 || !road[a.n] || (!a.walk && road[a.n] !== 1)) pickNext(a, away)
    if (a.n < 0) return false
    const [tx, tz] = lanePoint(a.c, a.n, off), dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), s = speed * dt
    a.v = speed
    if (d > 1e-4) a.a = angTo(a.a, Math.atan2(dz, dx), dt * 9)
    if (d <= s) { a.x = tx; a.z = tz; a.p = a.c; a.c = a.n; a.n = -1 } else { a.x += (dx / d) * s; a.z += (dz / d) * s }
    return true
  }
  function moveTo(a, tx, tz, speed, dt, stop = 0) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz)
    if (d > 1e-4) a.a = angTo(a.a, Math.atan2(dz, dx), dt * 10)
    if (d <= stop + 1e-3) { a.v = 0; return true }
    const s = Math.min(d - stop, speed * dt)
    a.x += (dx / d) * s; a.z += (dz / d) * s; a.v = speed
    return d - s <= stop + 1e-3
  }
  const spawnOnRoad = (kind, extra, list = streets) => {
    const c = list[Math.floor(rnd() * list.length)]
    return { id: ++nid, kind, x: cx(c), z: cz(c), a: rnd() * 6.28, c, n: -1, p: -1, v: 0, t: rnd() * 10, look: Math.floor(rnd() * 64), age: 0, ...extra }
  }

  // ---------- угрозы: налётчики игры и их толпа ----------
  const foesNow = () => sim.S.foes.filter((f) => f.delay <= 0)
  function threatNear(x, z, r) {
    let best = null, bd = r * r
    for (const f of sim.S.foes) { if (f.delay > 0) continue; const d = (f.x - x) ** 2 + (f.z - z) ** 2; if (d < bd) { bd = d; best = f } }
    for (const c of crowd) { if (c.dead) continue; const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; best = c } }
    return best
  }
  function splat(x, z, s, oil) {
    if ((!gore && !oil) || bloodBudget < 1) return
    bloodBudget--
    blood.push({ x, z, s, a: rnd() * 6.28, oil: !!oil })
  }
  function body(a, kind, hurt) {
    if (bodies.length >= lim.bodies) { const k = bodies.findIndex((b) => !b.hurt || b.age > 20); bodies.splice(k < 0 ? 0 : k, 1) }
    bodies.push({ id: ++nid, kind, x: a.x, z: a.z, a: rnd() * 6.28, look: a.look || 0, age: 0, hurt: !!hurt })
    splat(a.x, a.z, hurt ? 0.35 : 0.55, robots && kind !== 'walk') // у роботов масло, не кровь
  }

  // ---------- жители ----------
  function stepPeople(dt) {
    const want = on && roadList.length >= 2 ? Math.min(lim.people, Math.round(sim.S.pop * 0.6), Math.round(roadList.length * 1.2)) : 0
    if (people.length < want && rnd() < dt * 4) people.push(spawnOnRoad('walk', { walk: true, side: rnd() < 0.5 ? -1 : 1, life: 20 + rnd() * 40 }, roadList))
    for (let i = people.length - 1; i >= 0; i--) {
      const a = people[i]
      a.age += dt; a.t += dt
      const th = threatNear(a.x, a.z, 3)
      if (th && (th.x - a.x) ** 2 + (th.z - a.z) ** 2 < 0.2 && th.bite !== undefined && th.bite <= 0) { th.bite = 2.5; body(a, 'walk', true); people.splice(i, 1); continue }
      const ok = stepRoad(a, dt, th ? SPEED.run : SPEED.walk, WALK * a.side, th)
      a.run = !!th
      if (!ok || (a.age > a.life && !th) || people.length > want + 2) people.splice(i, 1)
    }
  }

  // ---------- машины ----------
  function stepCars(dt) {
    const nb = sim.S.b.reduce((n, b) => n + (b.active && b.def.role !== 'road' ? 1 : 0), 0)
    const want = on && wheels && streets.length >= 3 ? Math.min(lim.cars, Math.floor(streets.length / 3) + Math.floor(nb / 4)) : 0
    if (cars.length < want && rnd() < dt * 2) cars.push(spawnOnRoad('car', { look: Math.floor(rnd() * 7) }))
    for (let i = cars.length - 1; i >= 0; i--) {
      const a = cars[i]
      // Впереди своя или чужая машина на той же клетке и по пути: тише.
      let sp = SPEED.car
      for (const b of cars) if (b !== a && b.c === a.n && Math.cos(b.a - a.a) > 0.5 && (b.x - a.x) ** 2 + (b.z - a.z) ** 2 < 0.36) { sp *= 0.3; break }
      if (!stepRoad(a, dt, sp, LANE) || cars.length > want + 1) cars.splice(i, 1)
    }
  }

  // ---------- службы ----------
  const stations = () => sim.S.b.filter((b) => b.def.service && b.active && b.prog >= 1)
  function dispatch() {
    const foes = foesNow(), busy = new Set(vehicles.map((v) => v.job && v.job.fire).filter(Boolean))
    const burning = sim.S.b.filter((b) => b.dmg > 0 && b.def.role !== 'road' && !busy.has(b.uid))
    for (const st of stations()) {
      if (vehicles.some((v) => v.home === st.uid) || vehicles.length >= lim.units / 2) continue
      const s = st.def.service, foot = !wheels || doorOf(st) < 0
      let door = doorOf(st)
      if (foot && (s === 'fire' || s === 'medic')) continue // пешком только стражники
      let goal = -1, job = null, hurtB = null
      if ((s === 'police' || s === 'army') && foes.length) {
        const f = foes.reduce((p, q) => ((q.x - st.x) ** 2 + (q.z - st.z) ** 2 < (p.x - st.x) ** 2 + (p.z - st.z) ** 2 ? q : p))
        goal = nearestRoad(Math.max(0, Math.min(W - 1, f.x)), Math.max(0, Math.min(H - 1, f.z))); job = 'fight'
      } else if (s === 'fire' && burning.length) {
        const b = burning.shift(); goal = doorOf(b) >= 0 ? doorOf(b) : nearestRoad(b.x + 0.5, b.z + 0.5); job = { fire: b.uid }
      } else if (s === 'medic' && bodies.some((b) => b.hurt && !b.taken)) {
        hurtB = bodies.find((b) => b.hurt && !b.taken); goal = nearestRoad(hurtB.x, hurtB.z); hurtB.taken = true; job = 'pick'
      }
      if (!job) continue
      // Улицы у станции и у цели не связаны (сеть игры идёт через главное здание): выезд с ближней к станции улицы той части.
      if (!foot && goal >= 0 && !path(door, goal)) door = closest(goal, st)
      const p = foot ? [] : path(door, goal)
      if (!p) { if (hurtB) hurtB.taken = false; continue }
      const v = { id: ++nid, kind: s, home: st.uid, door, job, foot, state: 'go', path: p, pi: 0, c: door, n: -1, p: -1, x: foot ? st.x + st.def.size / 2 : cx(door), z: foot ? st.z + st.def.size : cz(door), a: 0, v: 0, t: 0, wait: 0, crew: [], look: 0 }
      vehicles.push(v)
      if (foot) deploy(v)
    }
  }
  const drop = (list, x) => { const k = list.indexOf(x); if (k >= 0) list.splice(k, 1) }
  function deploy(v) {
    const n = Math.min(v.kind === 'army' ? 3 : 2, lim.units - units.length)
    for (let k = 0; k < n; k++) { const u = { id: ++nid, kind: v.kind, x: v.x + (rnd() - 0.5) * 0.4, z: v.z + (rnd() - 0.5) * 0.4, a: v.a, v: 0, t: rnd() * 5, look: k, cd: rnd(), veh: v, back: false }; units.push(u); v.crew.push(u) }
  }
  function stepVehicles(dt) {
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i]
      v.t += dt
      const home = sim.S.byUid.get(v.home)
      if (v.state === 'go' || v.state === 'back') {
        if (v.foot) { v.state = 'on' } else if (!stepRoad(v, dt, SPEED.svc, LANE)) {
          if (v.state === 'back' || !home) { vehicles.splice(i, 1); for (const u of v.crew) drop(units, u); continue }
          v.state = 'on'; v.v = 0; v.wait = 0
          if (v.kind === 'police' || v.kind === 'army') deploy(v)
        }
        continue
      }
      // На месте: пожарные поливают, скорая забирает, бойцы воюют; дело кончилось — назад той же дорогой.
      v.wait += dt
      let done = false
      if (v.job && v.job.fire) {
        const b = sim.S.byUid.get(v.job.fire)
        if (!b || !b.dmg) done = true
        else if (v.wait % 0.3 < dt) fx.push({ type: 'spray', x: v.x, z: v.z, tx: b.x + b.def.size / 2, tz: b.z + b.def.size / 2 })
      } else if (v.job === 'pick') {
        if (v.wait > 1.4) { for (let k = bodies.length - 1; k >= 0; k--) if (bodies[k].hurt && (bodies[k].x - v.x) ** 2 + (bodies[k].z - v.z) ** 2 < 6.5) bodies.splice(k, 1); done = true }
      } else {
        const any = foesNow().length || crowd.some((c) => !c.dead)
        if (!any) v.calm = (v.calm || 0) + dt; else v.calm = 0
        if (v.calm > 2) { for (const u of v.crew) u.back = true; done = v.crew.every((u) => u.gone) }
      }
      if (done) {
        for (const u of v.crew) drop(units, u)
        v.crew = []
        if (v.foot || !home) { vehicles.splice(i, 1); continue }
        const p = path(v.c, v.door)
        if (!p) { vehicles.splice(i, 1); continue }
        Object.assign(v, { state: 'back', path: p, pi: 0, n: -1, job: null })
      }
    }
  }
  function stepUnits(dt) {
    for (const u of units) {
      u.t += dt; u.cd -= dt
      if (u.back) { u.gone = moveTo(u, u.veh.x, u.veh.z, SPEED.unit * 1.3, dt, 0.15); continue }
      const th = threatNear(u.x, u.z, 7)
      if (!th) { moveTo(u, u.veh.x + Math.cos(u.look * 2.1) * 0.6, u.veh.z + Math.sin(u.look * 2.1) * 0.6, SPEED.unit, dt, 0.05); continue }
      const there = moveTo(u, th.x, th.z, SPEED.unit, dt, 1.3)
      if (there && u.cd <= 0) {
        u.cd = 0.6 + rnd() * 0.5; u.a = Math.atan2(th.z - u.z, th.x - u.x)
        fx.push({ type: 'shot', x: u.x, z: u.z, tx: th.x, tz: th.z, kind: u.kind })
        // По толпе бойцы попадают сами (толпа только картинка); налётчика валит игра (sim), здесь только выстрел.
        if (th.leader !== undefined && rnd() < 0.45) { th.dead = true; body(th, 'crazy') }
      }
    }
  }

  // ---------- толпа безумцев за налётчиками ----------
  function stepCrowd(dt) {
    const foes = foesNow()
    const per = foes.length ? Math.min(3, Math.floor(lim.crowd / foes.length)) : 0
    for (const f of on ? foes : []) {
      let n = 0
      for (const c of crowd) if (c.leader === f.id && !c.dead) n++
      for (; n < per && crowd.length < lim.crowd; n++) { const r = 0.35 + rnd() * 0.55, q = rnd() * 6.28; crowd.push({ id: ++nid, kind: 'crazy', leader: f.id, ox: Math.cos(q) * r, oz: Math.sin(q) * r, x: f.x + Math.cos(q) * r, z: f.z + Math.sin(q) * r, a: f.face || 0, v: 0, t: rnd() * 5, look: Math.floor(rnd() * 64), bite: rnd() * 2, age: 0 }) }
    }
    for (let i = crowd.length - 1; i >= 0; i--) {
      const c = crowd[i]
      c.t += dt; c.age += dt; c.bite -= dt
      if (c.dead) { crowd.splice(i, 1); continue }
      const f = sim.S.foes.find((q) => q.id === c.leader)
      if (f) { const w = Math.sin(c.t * 2 + c.look) * 0.15; moveTo(c, f.x + c.ox + w, f.z + c.oz - w, SPEED.crazy * 1.6, dt, 0.02); continue }
      // Вожака нет: идут к ближнему жителю или расходятся и пропадают.
      c.lost = (c.lost || 0) + dt
      const prey = people.find((p) => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 9)
      if (prey && c.lost < 8) moveTo(c, prey.x, prey.z, SPEED.crazy, dt)
      else if (c.lost > 3) crowd.splice(i, 1)
    }
  }

  // ---------- кадр ----------
  function step(dt) {
    if (!sim.S || !(dt > 0)) return
    dt = Math.min(0.25, dt)
    clock += dt
    bloodBudget = Math.min(BLOOD_RATE, bloodBudget + dt * BLOOD_RATE)
    syncRoads()
    if (!roadList.length) return
    stepPeople(dt)
    stepCars(dt)
    if ((recheck -= dt) <= 0) { recheck = 0.5; if (on) dispatch() }
    stepVehicles(dt)
    stepCrowd(dt)
    stepUnits(dt)
    for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; b.age += dt; if (b.age > (b.hurt ? 30 : 14)) bodies.splice(i, 1) }
  }
  function onEvent(e) {
    if (!on || !e) return
    if (e.type === 'foeDown' && e.f) {
      body(e.f, 'foe')
      for (const c of crowd) if (c.leader === e.f.id && rnd() < 0.5) { c.dead = true; body(c, 'crazy') }
    } else if (e.type === 'foeHit' && e.f && e.b) {
      splat(e.f.x, e.f.z, 0.45)
      const victim = people.find((p) => (p.x - e.f.x) ** 2 + (p.z - e.f.z) ** 2 < 6)
      if (victim) { body(victim, 'walk', true); people.splice(people.indexOf(victim), 1) }
    }
  }
  function reset() {
    for (const l of [people, cars, parked, units, crowd, bodies, vehicles]) l.length = 0
    blood = []; fx = []; roadKey = ''; doors.clear(); rnd = rng(o.seed || 7); clock = 0
  }
  return {
    // hidden: улицы не считаются и не рисуются (свой код игры на время сцены; замер «с жизнью и без» в одной вкладке).
    hidden: false,
    step, on: onEvent, reset, people, cars, parked, units, crowd, bodies, vehicles, get enabled() { return on }, gore,
    drain() { const out = { blood, fx }; blood = []; fx = []; return out },
    shooter(b, f) {
      let best = null, bd = 16
      for (const u of units) { const v = u.veh; if (!v || v.home !== b.uid || u.back) continue; const d = (u.x - f.x) ** 2 + (u.z - f.z) ** 2; if (d < bd) { bd = d; best = u } }
      return best ? { x: best.x, z: best.z } : null
    },
    stat() {
      const svc = {}
      for (const v of vehicles) svc[v.kind] = (svc[v.kind] || 0) + 1
      return { people: people.length, cars: cars.length, parked: parked.length, units: units.length, crowd: crowd.length, bodies: bodies.length, vehicles: svc }
    },
  }
}
