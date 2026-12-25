/*
 * genre-builder-sim.js: игра движка «стройка и управление» без DOM и three: карта клеток, правила постройки,
 * экономика (ресурсы, жители, работники, энергия, выпуск по циклам), события (заказ, наплыв жителей, набег,
 * бедствие), цели уровня, победа и поражение. Тот же код в браузере (genre-builder.js) и в тестах на node.
 *
 *   const sim = createSim(T, Golem.mech, { seed })   // T из normalizeTheme (genre-builder-theme.js)
 *   sim.place(id, x, z, rot) -> '' или причина ('money:gold', 'blocked', 'coast', 'locked', 'max', 'out')
 *   sim.step(dt) -> события [{ type, ... }] для отклика (вид, звук, надписи); sim.snapshot() для бота и Golem.test.state
 *
 * Приёмы Kenney Starter Kit City Builder (MIT, (c) 2025 Kenney): клетка по округлению точки на плоскости,
 * постройка заменяет клетку и списывает цену, снос освобождает клетку, поворот на 90 градусов.
 */
import { rng } from './look3d-base.js'
import { starterTown } from './genre-builder-town.js'

// Клетки местности: суша, вода, лес, скалы.
export const LAND = 0, WATER = 1, TREE = 2, ROCK = 3
const CH = ['.', '~', 'T', 'R']
// Флаги постройки в снимке: нет дороги, не хватает ресурса, повреждена, нет работников, нет потока (энергии), строится.
export const F = { road: 1, short: 2, dmg: 4, staff: 8, flow: 16, build: 32 }
const DMG_TIME = 25, GROW = 1.0, SHRINK = 0.7, WARN = 2.2

// Карта по зерну: вода у края, лес и скалы пятнами, ратуша посередине, начальная дорога под ней.
export function makeMap(T, seed) {
  const W = T.map.w, H = T.map.h, t = new Uint8Array(W * H), r = rng(seed * 7919 + 13)
  const hallDef = T.defs.find((d) => d.role === 'hall'), hs = hallDef.size
  const side = T.map.water
  if (side) {
    const along = side === 'north' || side === 'south' ? W : H, across = side === 'north' || side === 'south' ? H : W
    let depth = 2
    for (let i = 0; i < along; i++) {
      depth = Math.max(2, Math.min(3, depth + (r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0)))
      for (let k = 0; k < depth; k++) {
        const a = across - 1 - k
        const [x, z] = side === 'south' ? [i, a] : side === 'north' ? [i, k] : side === 'east' ? [a, i] : [k, i]
        t[z * W + x] = WATER
      }
    }
  }
  const shift = side === 'south' ? -1 : side === 'north' ? 1 : 0, shiftX = side === 'east' ? -1 : side === 'west' ? 1 : 0
  const hall = { x: Math.floor(W / 2) - Math.floor(hs / 2) + shiftX, z: Math.floor(H / 2) - Math.floor(hs / 2) + shift }
  const near = (x, z, d) => x >= hall.x - d && x < hall.x + hs + d && z >= hall.z - d && z < hall.z + hs + d
  // Пятна леса и скал: n пятен радиуса rad, у ратуши (2 клетки вокруг) свободно.
  const blob = (kind, share, rad) => {
    const n = Math.round((W * H * share) / 5)
    for (let k = 0; k < n; k++) {
      let cx = 0, cz = 0, tries = 0
      do { cx = Math.floor(r() * W); cz = Math.floor(r() * H) } while ((t[cz * W + cx] !== LAND || near(cx, cz, 3)) && ++tries < 12)
      if (tries >= 12) continue
      for (let z = cz - rad; z <= cz + rad; z++) for (let x = cx - rad; x <= cx + rad; x++) {
        if (x < 0 || z < 0 || x >= W || z >= H || near(x, z, 2) || t[z * W + x] !== LAND) continue
        if (Math.hypot(x - cx, z - cz) <= rad + 0.3 && (x === cx && z === cz || r() < 0.72)) t[z * W + x] = kind
      }
    }
  }
  blob(TREE, T.map.trees, 1)
  blob(ROCK, T.map.rocks, 1)
  const roads = []
  for (let x = hall.x - 2; x < hall.x + hs + 2; x++) {
    const z = hall.z + hs
    if (x >= 0 && x < W && z < H) { t[z * W + x] = LAND; roads.push([x, z]) }
  }
  return { W, H, t, hall, roads }
}

// Клетки вдоль сторон квадрата size с углом (x, z), без углов: соседи по дороге.
export const sides = (x, z, s) => {
  const out = []
  for (let k = 0; k < s; k++) out.push([x - 1, z + k], [x + s, z + k], [x + k, z - 1], [x + k, z + s])
  return out
}

// Можно ли поставить def с углом в (x, z): '' или причина. get(x, z) -> знак клетки ('.', '~', 'T', 'R', '#', 'b', 'H').
export function placeReason(get, def, x, z, W, H) {
  const s = def.size
  if (x < 0 || z < 0 || x + s > W || z + s > H) return 'out'
  for (let j = z; j < z + s; j++) for (let i = x; i < x + s; i++) if (get(i, j) !== '.') return 'blocked'
  if (def.place === 'land') return ''
  const want = def.place === 'coast' ? '~' : def.place === 'forest' ? 'T' : 'R'
  return sides(x, z, s).some(([i, j]) => i >= 0 && j >= 0 && i < W && j < H && get(i, j) === want) ? '' : def.place
}

export function createSim(T, M, opts = {}) {
  const defs = T.defs, byId = {}
  defs.forEach((d, i) => { byId[d.id] = d; d.index = i })
  const hallDef = defs.find((d) => d.role === 'hall'), roadDef = defs.find((d) => d.role === 'road')
  const flows = T.res.filter((r) => r.flow).map((r) => r.id), stocks = T.res.filter((r) => !r.flow).map((r) => r.id)
  const meterOf = () => (M && M.balance && M.balance.meter ? M.balance.meter() : { update() {}, end() {}, state: () => ({}) })
  let S, map, W, H, occ, roadOn, uid, queue, rnd, meter, dirty, nextEv
  const emit = (e) => { queue.push(e); return e }
  const at = (x, z) => (x >= 0 && z >= 0 && x < W && z < H ? S.b.find((b) => b.uid === occ[z * W + x]) || null : null)
  const cell = (x, z) => {
    if (x < 0 || z < 0 || x >= W || z >= H) return 'x'
    const u = occ[z * W + x]
    if (u) { const b = S.byUid.get(u); return b.def.role === 'road' ? '#' : b.def.role === 'hall' ? 'H' : 'b' }
    return CH[map.t[z * W + x]]
  }
  const center = (b) => [b.x + b.def.size / 2, b.z + b.def.size / 2]
  const count = (id, done) => S.b.reduce((n, b) => n + (b.def.id === id && (!done || b.prog >= 1) ? 1 : 0), 0)
  const afford = (cost) => { for (const [k, v] of Object.entries(cost)) if ((S.res[k] || 0) < v) return k; return '' }

  function add(def, x, z, rot, done) {
    const b = { uid: ++uid, def, x, z, rot: rot || 0, prog: done ? 1 : 0, dmg: 0, timer: (uid * 0.37) % def.every, acc: {}, staff: 0, eff: 0, fed: true, roadOk: true, active: false, flags: 0, cd: 0, shortT: 0 }
    for (let j = z; j < z + def.size; j++) for (let i = x; i < x + def.size; i++) occ[j * W + i] = b.uid
    S.b.push(b); S.byUid.set(b.uid, b)
    dirty = true
    return b
  }
  function remove(b) {
    for (let j = b.z; j < b.z + b.def.size; j++) for (let i = b.x; i < b.x + b.def.size; i++) occ[j * W + i] = 0
    S.b.splice(S.b.indexOf(b), 1); S.byUid.delete(b.uid)
    dirty = true
  }

  function reset(seed) {
    rnd = rng((seed || opts.seed || 1) * 31 + 7)
    map = makeMap(T, T.seed + (opts.mapSeed || 0)); W = map.W; H = map.H
    occ = new Int32Array(W * H); roadOn = new Uint8Array(W * H); uid = 0; queue = []; dirty = true; meter = meterOf()
    S = { t: 0, speed: 1, day: 1, days: T.goals.days, won: false, lost: false, res: {}, made: {}, pop: 0, cap: 0, jobs: 0, workers: 0, b: [], byUid: new Map(), foes: [], strikes: [], order: null, danger: false,
      unlocked: new Set(), done: new Set(), supply: {}, demand: {}, ratio: {}, net: {}, growT: 0, score: 0, bonus: 0, built: 0 }
    for (const r of T.res) { S.res[r.id] = r.flow ? 0 : r.start; S.made[r.id] = 0 }
    add(hallDef, map.hall.x, map.hall.z, 0, true)
    for (const [x, z] of map.roads) add(roadDef, x, z, 0, true)
    // Стартовый посёлок (genre-builder-town.js): дома, улицы, стоянка; town: false — пустая карта, как прежде.
    S.lots = T.town === false ? [] : starterTown(T, { W, H, hall: S.b[0], ok: (d, x, z) => !placeReason(cell, d, x, z, W, H), add: (d, x, z) => add(d, x, z, 0, true) })
    S.pop = Math.min(4, hallDef.pop)
    for (const d of defs) if (!d.unlock) S.unlocked.add(d.id)
    nextEv = T.events.map((e) => e.day)
    status()
    queue = []
  }

  // Сеть дорог от главного здания (обход в ширину), кто работает, работники по местам, потоки, радость.
  function status() {
    if (dirty) {
      roadOn.fill(0)
      const hall = S.b.find((b) => b.def.role === 'hall')
      const q = sides(hall.x, hall.z, hall.def.size).filter(([i, j]) => cell(i, j) === '#' && at(i, j).prog >= 1)
      for (const [i, j] of q) roadOn[j * W + i] = 1
      while (q.length) {
        const [i, j] = q.pop()
        for (const [a, c] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
          if (cell(a, c) !== '#' || roadOn[c * W + a]) continue
          const b = at(a, c)
          if (b.prog < 1) continue
          roadOn[c * W + a] = 1; q.push([a, c])
        }
      }
      for (const b of S.b) b.roadOk = !b.def.needs.road || sides(b.x, b.z, b.def.size).some(([i, j]) => { const c = cell(i, j); return c === 'H' || (c === '#' && roadOn[j * W + i]) })
      dirty = false
    }
    let cap = 0, jobs = 0
    for (const b of S.b) {
      b.active = b.prog >= 1 && !b.dmg && b.roadOk && b.def.role !== 'road'
      if (!b.active) continue
      if (b.def.pop) cap += b.def.pop * (b.fed ? 1 : 0.5)
      jobs += b.def.jobs
    }
    S.cap = Math.floor(cap); S.jobs = jobs; S.workers = Math.min(S.pop, jobs)
    let free = S.workers
    const order = { power: 0, defense: 1, hall: 2, work: 3, house: 4, decor: 5, road: 6 }
    for (const b of S.b.slice().sort((a, c) => order[a.def.role] - order[c.def.role] || a.uid - c.uid)) {
      b.staff = b.active ? Math.min(free, b.def.jobs) : 0
      free -= b.staff
    }
    for (const f of flows) { S.supply[f] = 0; S.demand[f] = 0 }
    for (const b of S.b) {
      if (!b.active) continue
      const sr = b.def.jobs ? b.staff / b.def.jobs : 1
      for (const f of flows) { if (b.def.makes[f] && b.fed) S.supply[f] += b.def.makes[f] * sr; if (b.def.needs[f]) S.demand[f] += b.def.needs[f] }
    }
    for (const f of flows) S.ratio[f] = S.demand[f] > 0 ? Math.min(1, S.supply[f] / S.demand[f]) : 1
    const decor = S.b.filter((b) => b.active && b.def.joy)
    for (const r of stocks) S.net[r] = 0
    for (const b of S.b) {
      let fr = 1
      for (const f of flows) if (b.def.needs[f]) fr = Math.min(fr, S.ratio[f])
      b.eff = b.active ? (b.def.jobs ? b.staff / b.def.jobs : 1) * fr : 0
      b.joy = 0
      if (b.def.pop && b.def.role !== 'hall') {
        const [cx, cz] = center(b)
        for (const d of decor) { const [dx, dz] = center(d); if (Math.max(Math.abs(dx - cx), Math.abs(dz - cz)) <= d.def.joy + 0.5) b.joy += 0.5 }
        b.joy = Math.min(1, b.joy)
      }
      b.flags = (b.prog < 1 ? F.build : 0) | (b.def.needs.road && !b.roadOk ? F.road : 0) | (b.dmg ? F.dmg : 0) | (!b.fed || b.shortT > 0 ? F.short : 0) |
        (b.active && b.def.jobs && b.staff < b.def.jobs ? F.staff : 0) | (b.active && fr < 1 ? F.flow : 0)
      if (!b.active) continue
      const k = mult(b) / b.def.every
      for (const [r, v] of Object.entries(b.def.makes)) if (S.net[r] !== undefined) S.net[r] += v * k
      for (const [r, v] of Object.entries(b.def.uses)) S.net[r] -= v / b.def.every
    }
  }
  // Сколько от выпуска даёт постройка: работники и поток, у жилья заселённость и радость.
  function mult(b) {
    if (b.def.pop && b.def.role !== 'hall') return b.eff * Math.min(1, S.pop / Math.max(1, S.cap)) * (1 + b.joy)
    return b.eff
  }

  function cycle(b) {
    if (b.eff <= 0) return
    const short = Object.entries(b.def.uses).find(([r, v]) => S.res[r] < v)
    if (short) {
      if (b.fed || b.shortT <= 0) emit({ type: 'short', b, r: short[0] })
      b.fed = false; b.shortT = b.def.every * 1.5
      return
    }
    for (const [r, v] of Object.entries(b.def.uses)) S.res[r] -= v
    b.fed = true
    const gains = {}, k = mult(b)
    for (const [r, v] of Object.entries(b.def.makes)) {
      if (!stocks.includes(r)) continue
      b.acc[r] = (b.acc[r] || 0) + v * k
      const n = Math.floor(b.acc[r] + 1e-9)
      if (n > 0) { b.acc[r] -= n; S.res[r] += n; S.made[r] += n; gains[r] = n }
    }
    if (Object.keys(gains).length) emit({ type: 'income', b, gains })
  }

  function startEvent(e) {
    const X = T.texts
    if (e.type === 'order') {
      if (S.order) emit({ type: 'orderFail', order: S.order })
      S.order = { ask: { ...e.ask }, reward: { ...e.reward }, left: e.days * T.day, time: e.days * T.day, text: e.text }
      emit({ type: 'order', order: S.order })
    } else if (e.type === 'influx') {
      const moved = Math.max(0, Math.min(e.people, S.cap - S.pop))
      S.pop += moved
      emit({ type: 'influx', n: e.people, moved, text: e.text || X.influx.replace('{n}', e.people) })
    } else if (e.type === 'raid') {
      const sides = ['north', 'south', 'east', 'west'].filter((s) => s !== T.map.water)
      for (let i = 0; i < e.foes; i++) {
        const s = sides[Math.floor(rnd() * sides.length)], u = rnd()
        const [x, z] = s === 'north' ? [u * W, -1.5] : s === 'south' ? [u * W, H + 1.5] : s === 'west' ? [-1.5, u * H] : [W + 1.5, u * H]
        S.foes.push({ id: ++uid, x, z, hp: e.hp, max: e.hp, target: 0, delay: i * 0.8, speed: 1.25 })
      }
      S.danger = true
      emit({ type: 'raid', n: e.foes, text: e.text || X.raid })
    } else {
      for (let i = 0; i < e.hits; i++) S.strikes.push({ at: S.t + WARN + i * 1.4, kind: e.kind, target: 0, warned: false })
      S.danger = true
      emit({ type: 'disaster', kind: e.kind, text: e.text || X.disaster })
    }
  }
  const victims = () => S.b.filter((b) => b.def.role !== 'road' && b.prog >= 1 && !b.dmg)
  const guardOf = (b) => {
    const [x, z] = center(b)
    return S.b.find((d) => d.active && d.def.guard && d.staff >= (d.def.jobs ? 1 : 0) && Math.hypot(center(d)[0] - x, center(d)[1] - z) <= d.def.guard + 0.5) || null
  }
  function damage(b, why) { b.dmg = DMG_TIME; dirty = true; emit({ type: 'damaged', b, why }) }

  function danger(h) {
    for (let i = S.foes.length - 1; i >= 0; i--) {
      const f = S.foes[i]
      if (f.delay > 0) { f.delay -= h; continue }
      let tb = S.byUid.get(f.target)
      if (!tb || tb.dmg) {
        const list = victims()
        tb = list.length ? list.reduce((a, c) => (Math.hypot(center(c)[0] - f.x, center(c)[1] - f.z) < Math.hypot(center(a)[0] - f.x, center(a)[1] - f.z) ? c : a)) : null
        f.target = tb ? tb.uid : 0
        if (!tb) { S.foes.splice(i, 1); continue }
      }
      const [tx, tz] = center(tb), dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz)
      f.face = Math.atan2(dz, dx)
      if (d < 0.75) { damage(tb, 'raid'); S.foes.splice(i, 1); emit({ type: 'foeHit', f, b: tb }); continue }
      f.x += (dx / d) * f.speed * h; f.z += (dz / d) * f.speed * h
    }
    for (const b of S.b) {
      if (!b.active || !b.def.guard || !S.foes.length) continue
      b.cd -= h
      if (b.cd > 0) continue
      const [x, z] = center(b)
      let best = null, bd = b.def.guard + 0.6
      for (const f of S.foes) { const d = Math.hypot(f.x - x, f.z - z); if (f.delay <= 0 && d < bd) { bd = d; best = f } }
      if (!best) continue
      b.cd = 1.1 / Math.max(0.35, b.eff)
      best.hp--
      emit({ type: 'shot', b, f: best })
      if (best.hp <= 0) { S.foes.splice(S.foes.indexOf(best), 1); emit({ type: 'foeDown', f: best, b }) }
    }
    for (let i = S.strikes.length - 1; i >= 0; i--) {
      const s = S.strikes[i]
      if (!s.warned && S.t >= s.at - WARN) {
        const list = victims(), b = list.length ? list[Math.floor(rnd() * list.length)] : null
        s.target = b ? b.uid : 0
        const [x, z] = b ? center(b) : [rnd() * W, rnd() * H]
        s.x = x; s.z = z; s.warned = true
        emit({ type: 'warn', s })
      }
      if (S.t < s.at) continue
      S.strikes.splice(i, 1)
      const b = S.byUid.get(s.target), g = b ? guardOf(b) : null
      if (g) emit({ type: 'shield', s, b, g })
      else { emit({ type: 'strike', s, b }); if (b && !b.dmg) damage(b, s.kind) }
    }
    if (S.danger && !S.foes.length && !S.strikes.length) { S.danger = false; emit({ type: 'calm' }) }
  }

  function goals() {
    const G = T.goals, out = []
    if (G.pop) out.push(['pop', S.pop, G.pop])
    for (const [r, n] of Object.entries(G.stock)) out.push([r, Math.floor(S.res[r]), n])
    for (const [id, n] of Object.entries(G.have)) out.push([id, count(id, true), n])
    return out
  }

  function tick(h) {
    S.t += h
    meter.update(h)
    const day = Math.floor(S.t / T.day) + 1
    if (day > S.day) {
      S.day = day
      if (day > S.days) { end(false); return }
      emit({ type: 'day', n: day })
    }
    T.events.forEach((e, i) => { if (nextEv[i] && S.day >= nextEv[i] && S.t - (nextEv[i] - 1) * T.day >= 1) { nextEv[i] = e.every ? nextEv[i] + e.every : 0; startEvent(e) } })
    for (const b of S.b) {
      if (b.prog < 1) { b.prog = Math.min(1, b.prog + h / b.def.time); if (b.prog >= 1) { dirty = true; S.built++; emit({ type: 'built', b }) } }
      if (b.dmg > 0 && (b.dmg -= h) <= 0) { b.dmg = 0; dirty = true; emit({ type: 'repaired', b, auto: true }) }
      if (b.shortT > 0) b.shortT -= h
    }
    status()
    if (S.pop < S.cap) { if ((S.growT += h) >= GROW) { S.growT = 0; S.pop++; emit({ type: 'grow', n: 1 }) } } else if (S.pop > S.cap) { if ((S.growT += h) >= SHRINK) { S.growT = 0; S.pop--; emit({ type: 'leave', n: 1 }) } } else S.growT = 0
    for (const b of S.b) {
      if (!b.active || (!Object.keys(b.def.makes).some((r) => stocks.includes(r)) && !Object.keys(b.def.uses).length)) continue
      if ((b.timer += h) >= b.def.every) { b.timer -= b.def.every; cycle(b) }
    }
    for (const d of defs) if (d.unlock && !S.unlocked.has(d.id) && S.pop >= d.unlock) { S.unlocked.add(d.id); emit({ type: 'unlock', def: d }) }
    if (S.order) {
      const o = S.order
      if (Object.entries(o.ask).every(([r, v]) => S.res[r] >= v)) {
        for (const [r, v] of Object.entries(o.ask)) S.res[r] -= v
        for (const [r, v] of Object.entries(o.reward)) S.res[r] += v
        S.order = null; emit({ type: 'orderDone', order: o })
      } else if ((o.left -= h) <= 0) { S.order = null; emit({ type: 'orderFail', order: o }) }
    }
    danger(h)
    const g = goals()
    for (const [k, have, need] of g) if (have >= need && !S.done.has(k)) { S.done.add(k); emit({ type: 'goal', key: k }) }
    if (g.every(([, have, need]) => have >= need)) end(true)
  }
  // Конец игры: цели выполнены (или победа и поражение своим кодом, game.act.win / lose). Очки победы: жители,
  // деньги, оставшиеся дни и очки своего кода (S.bonus).
  function end(won) {
    if (S.won || S.lost) return false
    if (won) {
      S.won = true
      S.score = Math.max(0, S.pop * 10 + Math.floor((S.res[T.money] || 0) / 5) + Math.max(0, S.days - S.day) * 100 + S.bonus)
    } else S.lost = true
    meter.end(!!won)
    emit({ type: won ? 'won' : 'lost' })
    return true
  }

  function step(dt) {
    if (!S.won && !S.lost) {
      let left = Math.max(0, Math.min(1, dt)) * S.speed
      while (left > 1e-6 && !S.won && !S.lost) { const h = Math.min(0.1, left); tick(h); left -= h }
    }
    const out = queue
    queue = []
    return out
  }

  // Действия игрока: '' удалось, иначе причина.
  function check(id, x, z) {
    const def = own(id)
    if (!def || def.role === 'hall') return 'blocked'
    if (!S.unlocked.has(id)) return 'locked'
    if (def.max && count(id) >= def.max) return 'max'
    const p = placeReason(cell, def, x, z, W, H)
    if (p) return p
    const short = afford(def.cost)
    return short ? 'money:' + short : ''
  }
  function place(id, x, z, rot) {
    if (S.won || S.lost) return 'over'
    const why = check(id, x, z)
    if (why) { emit({ type: 'deny', why, id, x, z }); return why }
    const def = byId[id]
    for (const [k, v] of Object.entries(def.cost)) S.res[k] -= v
    const b = add(def, x, z, rot)
    emit({ type: 'placed', b })
    return ''
  }
  function demolish(x, z) {
    const b = at(x, z)
    if (!b) return 'empty'
    if (b.def.role === 'hall') { emit({ type: 'deny', why: 'hall', x, z }); return 'hall' }
    const back = {}
    for (const [k, v] of Object.entries(b.def.cost)) { const n = b.prog < 1 ? v : Math.floor(v / 2); if (n) { S.res[k] += n; back[k] = n } }
    remove(b)
    S.foes.forEach((f) => { if (f.target === b.uid) f.target = 0 })
    emit({ type: 'demolished', b, back })
    return ''
  }
  const repairCost = (b) => ({ [T.money]: Math.max(5, Math.ceil((b.def.cost[T.money] || 20) * 0.3)) })
  function repair(x, z) {
    const b = at(x, z)
    if (!b || !b.dmg) return 'empty'
    const c = repairCost(b), short = afford(c)
    if (short) { emit({ type: 'deny', why: 'money:' + short, x, z }); return 'money:' + short }
    S.res[T.money] -= c[T.money]
    b.dmg = 0; dirty = true
    emit({ type: 'repaired', b, cost: c })
    return ''
  }

  // ---------- свой код игры (game.act в genre-builder-hooks.js) ----------
  // Событие темы сейчас (ev из eventOf темы): заказ, наплыв, набег, бедствие.
  function trigger(ev) {
    if (!ev || S.won || S.lost) return false
    startEvent(ev)
    return true
  }
  // Ресурс (запасной) или жители ('pop', не больше мест в домах): прибавить n или (set) поставить n. null: нет такого.
  function give(id, n, set) {
    if (S.won || S.lost || typeof n !== 'number' || !isFinite(n)) return null
    if (id === 'pop') {
      const want = Math.max(0, Math.round(set ? n : S.pop + n)), next = want > S.pop ? Math.min(want, Math.max(S.pop, S.cap)) : want, k = next - S.pop
      S.pop = next
      if (k) emit({ type: k > 0 ? 'grow' : 'leave', n: Math.abs(k) })
      return S.pop
    }
    if (!stocks.includes(id)) return null
    S.res[id] = Math.max(0, Math.min(1e9, Math.round(set ? n : S.res[id] + n)))
    return S.res[id]
  }
  // Свободное место для постройки id: по правилам места, у дороги до главного здания (если ей нужна дорога),
  // ближе к центру, мимо решётки дорог бота (genre-builder-bot.js), чтобы не отнять у него дорогу.
  const own = (id) => (Object.prototype.hasOwnProperty.call(byId, id) ? byId[id] : null)
  function spot(id) {
    const def = own(id)
    if (!def) return null
    if (dirty) status() // дорога, поставленная в этом же кадре, уже ведёт к главному зданию
    const hall = S.b.find((b) => b.def.role === 'hall'), [hx, hz] = center(hall), z0 = hall.z + hall.def.size, x0 = hall.x - 1
    const lattice = (x, z) => ((z - z0) % 3 + 3) % 3 === 0 || ((x - x0) % 4 + 4) % 4 === 0
    const roadNear = (x, z) => !def.needs.road || sides(x, z, def.size).some(([i, j]) => { const c = cell(i, j); return c === 'H' || (c === '#' && roadOn[j * W + i]) })
    let best = null, bd = 1e9
    for (let pass = 0; pass < 2 && !best; pass++) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      if (placeReason(cell, def, x, z, W, H) || !roadNear(x, z)) continue
      if (!pass && def.role !== 'road' && lattice(x, z)) continue
      const d = Math.hypot(x + def.size / 2 - hx, z + def.size / 2 - hz)
      if (d < bd) { bd = d; best = [x, z] }
    }
    return best
  }
  // Постройка в подарок: без цены и замка, сразу готова. Без места: spot(id). '' или причина, как у place.
  function gift(id, x, z, rot) {
    const def = own(id)
    if (!def || def.role === 'hall') return 'blocked'
    if (S.won || S.lost) return 'over'
    if (!Number.isFinite(x) || !Number.isFinite(z)) { const p = spot(id); if (!p) return 'blocked'; [x, z] = p }
    x = Math.round(x); z = Math.round(z)
    const why = placeReason(cell, def, x, z, W, H)
    if (why) return why
    const b = add(def, x, z, rot, true)
    S.built++
    emit({ type: 'placed', b }); emit({ type: 'built', b })
    return ''
  }

  function snapshot() {
    let grid = ''
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) grid += cell(x, z)
    const flowsOut = {}
    for (const f of flows) flowsOut[f] = [Math.round(S.supply[f] * 10) / 10, Math.round(S.demand[f] * 10) / 10]
    const net = {}
    for (const r of stocks) net[r] = Math.round(S.net[r] * T.day * 10) / 10
    return {
      t: Math.round(S.t * 10) / 10, day: S.day, days: S.days, speed: S.speed, won: S.won, lost: S.lost, score: S.score,
      pop: S.pop, cap: S.cap, jobs: S.jobs, workers: S.workers, money: Math.floor(S.res[T.money]),
      res: Object.fromEntries(Object.entries(S.res).filter(([k]) => stocks.includes(k)).map(([k, v]) => [k, Math.floor(v)])), flows: flowsOut, net,
      W, H, grid, b: S.b.map((b) => [b.def.index, b.x, b.z, Math.round(b.prog * 100) / 100, b.flags]),
      goals: goals(), order: S.order ? { ask: S.order.ask, left: Math.round(S.order.left) } : null,
      foes: S.foes.length, strikes: S.strikes.length, unlocked: [...S.unlocked], balance: meter.state(),
    }
  }

  // Точки проверки: перед первым набегом или бедствием, к середине срока (город строит политика бота).
  const firstDanger = T.events.find((e) => e.type === 'raid' || e.type === 'disaster')
  const focusNames = [...(firstDanger ? ['danger'] : []), 'half']
  function focus(name, policy) {
    if (!focusNames.includes(name) || typeof policy !== 'function') return false
    reset(opts.seed || 1)
    const until = name === 'danger' ? (firstDanger.day - 1) * T.day - 2 : Math.floor(S.days / 2) * T.day
    for (let k = 0; k < 4000 && S.t < until && !S.won && !S.lost; k++) { policy(snapshot(), sim); for (let i = 0; i < 3; i++) tick(0.1) }
    S.speed = 1
    queue = []
    return !S.won && !S.lost
  }

  const sim = {
    get S() { return S }, get map() { return map }, defs, byId, flows, stocks,
    reset, step, place, check, demolish, repair, repairCost, snapshot, focus, focusNames, cell, at, center, count, goals,
    end, trigger, give, spot, gift,
    setSpeed(v) { S.speed = [1, 2, 4].includes(v) ? v : 1; return S.speed },
    roadOn: (x, z) => !!roadOn[z * W + x],
  }
  reset(opts.seed || 1)
  return sim
}
