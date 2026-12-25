/*
 * genre-lane2d-sim.js: игра движка «дорога сверху» (genre-lane2d.js) без DOM и Phaser: тесты и бот гоняют её на node.
 *
 * Мир: дорога из T.road.lanes полос шириной 1, x поперёк (0..lanes), y вперёд (растёт по ходу). Слева T.road.oncoming
 * полос встречки. Своя машина сама держит ход (газ ↑ быстрее, ↓ тормоз), руль влево и вправо, нитро рывком. Трафик
 * попутный (держит дистанцию, перестраивается с поворотником) и встречный, полиция догоняет и таранит, ставит заслоны;
 * подборы (нитро, бензин, ремонт, деньги), препятствия (конусы, масло, блоки), обломки после аварий. Угон (T.steal):
 * поравнялся с машиной на близкой скорости, E, и ты в ней (новая машина целая, розыск ниже). Сложность растёт с этапом и
 * пройденным путём. События шага: { type, ... } (crash scrape pickup nitro steal lost nearMiss checkpoint cop copDown
 * copHit roadblock heat oil cone block fuelLow won over).
 *
 *   const sim = createSim(T, stageIndex, { seed })   sim.step(dt, { steer, gas, nitro, steal, aimX })   sim.S  sim.snapshot()
 */
import { carLen, carName, stageGoal, M_PER_UNIT } from './genre-lane2d-theme.js'

export const CAR_W = 0.62
// Свойства машин: множитель скорости и прочности (угнанный автобус крепкий, но медленный; полицейская быстрая).
export const CAR_STATS = {
  sedan: [1, 1], hatchback: [0.97, 0.9], suv: [0.95, 1.25], coupe: [1.12, 0.85], minivan: [0.9, 1.1], pickup: [0.95, 1.2], taxi: [1, 1],
  van: [0.88, 1.25], police: [1.15, 1.1], ambulance: [1.02, 1.15], firetruck: [0.85, 1.7], jeep: [0.98, 1.3], bus: [0.75, 2], truck: [0.8, 1.8],
}
const DENS = { low: 0.6, normal: 0.85, high: 1.15 }
const DIFF = { easy: 0.8, normal: 1, hard: 1.25 }
const SIDE = 0.34 // обочина за крайней полосой
const GAP = 2.4 // разрыв между попутными машинами в полосе: своя машина встаёт между ними
export const BASE = { cruise: 11, top: 15, nitro: 21, brake: 3.5, lat: 4.4 }

function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const toward = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d))

export function createSim(T, stage = 0, o = {}) {
  const R = rng((o.seed || T.seed || 7) * 131 + stage * 977)
  const N = T.road.lanes, ON = T.road.oncoming, goal = stageGoal(T, stage)
  // В дождь и снег водители осторожнее: машин меньше (баланс 04.12).
  const diff = DIFF[T.difficulty] || 1, dens = (DENS[T.traffic.density] || 0.85) * (T.weather === 'rain' || T.weather === 'snow' ? 0.85 : 1)
  const wet = T.weather === 'rain' ? 0.78 : T.weather === 'snow' ? 0.62 : 1
  const fuelOn = T.pickups.includes('fuel')
  let uid = 1
  const stat = (k) => CAR_STATS[k] || CAR_STATS.sedan
  const maxHp = (k) => Math.round(T.car.hp * stat(k)[1])
  const P = { x: N - 0.5 - (N - ON > 1 ? 1 : 0), y: 0, v: BASE.cruise * 0.6, vx: 0, kind: T.car.kind, color: T.car.color, name: T.car.name, hp: 0, max: 0, nitro: T.pickups.includes('nitro') ? 1 : 0, boost: 0, fuel: 100, inv: 0, spin: 0, slow: 0, stealCd: 0, len: carLen(T.car.kind) }
  P.max = P.hp = maxHp(P.kind)
  const S = {
    P, cars: [], cops: [], picks: [], obst: [], t: 0, dist: 0, score: 0, cash: 0, stolen: 0, heat: T.police.on ? T.police.heat : 0, heatT: 0,
    timeLeft: goal.type === 'time' ? goal.time : 0, goal, stage, over: false, won: false, why: '', combo: 0, comboT: 0, bust: 0, best: 0,
    nextCar: 6, nextPick: 30, nextObst: 60, nextBlock: 0, copWait: 3, nextCheck: 0, checks: 0, fuelWarn: false, lowFuelPick: 0, nextPark: 40,
  }
  const evs = []
  const ev = (e) => { evs.push(e) }
  const isOn = (x) => x < ON // встречка слева
  const laneOf = (x) => clamp(Math.floor(x), 0, N - 1)
  const laneSpeed = (l) => {
    if (isOn(l)) return -(6.5 + (l / Math.max(1, ON)) * 1.2) * T.traffic.speed
    const k = N - ON > 1 ? (N - 1 - l) / (N - ON - 1) : 0.5 // правая полоса медленнее
    return (5 + k * 3.2) * T.traffic.speed
  }
  // Накал: этап и пройденный путь (баланс 04.12: был stage * 0.5 + до 2,2, поздние этапы и так длиннее).
  const lvl = () => stage * 0.35 + Math.min(1.6, S.dist / 2000)
  if (goal.type === 'time') S.nextCheck = goal.distance / 4
  S.nextBlock = T.police.roadblocks ? 900 / M_PER_UNIT : 0

  // ---------- трафик ----------
  function blockedRow(y, skipLane) {
    let n = 0
    for (let l = 0; l < N; l++) { if (l === skipLane) { n++; continue } if (S.cars.some((c) => c.lane === l && Math.abs(c.y - y) < 2.4) || S.obst.some((b) => b.lane === l && Math.abs(b.y - y) < 2.4)) n++ }
    return n >= N
  }
  function spawnCar(y, lane, o2) {
    const kinds = T.traffic.kinds, kind = (o2 && o2.kind) || kinds[Math.floor(R() * kinds.length)]
    const cols = T.traffic.colors, len = carLen(kind)
    if (S.cars.some((c) => c.lane === lane && Math.abs(c.y - y) < (c.len + len) / 2 + GAP)) return null
    const c = { id: uid++, kind, color: cols.length ? cols[Math.floor(R() * cols.length)] : null, x: lane + 0.5, y, lane, v: laneSpeed(lane) * (0.92 + R() * 0.16), base: 0, len, dir: isOn(lane) ? -1 : 1, state: 'drive', vx: 0, rot: 0, spin: 0, blink: 0, laneTo: lane, cd: 2 + R() * 4, passed: false, hp: 1 }
    c.base = c.v
    if (o2 && o2.parked) { c.state = 'parked'; c.v = 0; c.base = 0 }
    S.cars.push(c)
    return c
  }
  function feedTraffic() {
    const ahead = P.y + 42
    while (S.nextCar < ahead) {
      const y = S.nextCar
      // На узкой дороге реже; встречка не даёт обгонять, поэтому считаются попутные полосы (баланс 04.12).
      S.nextCar += (2.6 + R() * 2.6) * Math.pow(4 / (N - ON * 0.4), 0.7) / (dens * diff * (1 + 0.2 * lvl()))
      // Встречка реже: на ней и так страшно.
      let lane = Math.floor(R() * N)
      if (isOn(lane) && R() < 0.45) lane = ON + Math.floor(R() * (N - ON))
      if (y < P.y + 9 || blockedRow(y, lane)) continue
      spawnCar(y, lane)
    }
    // Брошенная машина на правой полосе: её можно угнать, сбавив ход (только с угоном).
    if (T.steal && S.nextPark < ahead) { const y = S.nextPark; S.nextPark += 70 + R() * 60; if (y > P.y + 12 && !blockedRow(y, N - 1)) spawnCar(y, N - 1, { parked: true }) }
    S.cars = S.cars.filter((c) => c.y > P.y - 16 && c.y < P.y + 52)
  }
  function driveCars(dt) {
    const all = S.cars
    for (const c of all) {
      if (c.state === 'hit') { c.v = toward(c.v, 0, 6 * dt); c.rot += c.spin * dt; c.spin = toward(c.spin, 0, 4 * dt); c.x = clamp(c.x + c.vx * dt, -SIDE, N + SIDE); c.vx = toward(c.vx, 0, 3 * dt); if (Math.abs(c.v) < 1.5 && Math.abs(c.spin) < 0.6) { c.state = 'wreck'; c.edge = c.x < N / 2 ? -0.12 : N + 0.12 } }
      else if (c.state === 'wreck') { c.v = toward(c.v, 0, 6 * dt); c.x = toward(c.x, c.edge, 2.4 * dt); c.rot = toward(c.rot, c.edge < 0 ? -0.35 : 0.35, 1.5 * dt) } // разбитая сползает на обочину
      else if (c.state === 'drive') {
        // Попутная держит дистанцию до того, кто впереди в её полосе (машина, ты, полиция, блок).
        if (c.dir > 0) {
          let gap = 99, gv = c.base
          const front = (o2, len) => { const d = o2.y - c.y - (len + c.len) / 2; if (d > -0.2 && d < gap && Math.abs(o2.x - c.x) < 0.8) { gap = d; gv = o2.v } }
          for (const o2 of all) if (o2 !== c) front(o2, o2.len)
          front(P, P.len)
          for (const k of S.cops) front(k, k.len)
          // Разрыв за машиной впереди такой, чтобы встать между ними (баланс 04.12: был 1,6, машина игрока 1,4).
          c.v = toward(c.v, gap < GAP ? Math.min(c.base, Math.max(0, gv - 0.5)) : c.base, (gap < 0.8 ? 14 : 5) * dt)
          // Перестроение с поворотником (со второго этапа или на «сложно»).
          if ((c.cd -= dt) <= 0) {
            c.cd = 3 + R() * 5
            if (R() < 0.18 * (lvl() + (diff > 1 ? 1 : 0)) && c.laneTo === c.lane) {
              const to = c.lane + (R() < 0.5 ? -1 : 1)
              if (to >= ON && to < N && !all.some((o2) => o2 !== c && o2.lane === to && Math.abs(o2.y - c.y) < 3) && !(laneOf(P.x) === to && Math.abs(P.y - c.y) < 3.5)) { c.laneTo = to; c.blink = 0.9 }
            }
          }
          if (c.laneTo === c.lane) c.x = toward(c.x, c.lane + 0.5, 0.8 * dt) // после толчка назад в свою полосу
          if (c.laneTo !== c.lane) {
            if (c.blink > 0) c.blink -= dt
            else { const tx = c.laneTo + 0.5; c.x = toward(c.x, tx, 1.5 * dt); if (Math.abs(c.x - tx) < 0.02) c.lane = c.laneTo }
          }
        } else {
          // Встречная: видит тебя или аварию на своей полосе, сигналит и тормозит в пол.
          let gap = 99
          const front = (o2, len) => { const d = c.y - o2.y - (len + c.len) / 2; if (d > -0.2 && d < gap && Math.abs(o2.x - c.x) < 0.8) gap = d }
          front(P, P.len)
          for (const o2 of all) if (o2 !== c && o2.state !== 'drive') front(o2, o2.len)
          // Встречная впереди в той же полосе (едет медленнее): держит разрыв, а не въезжает в неё (04.12).
          let gapF = 99, gvF = c.base
          for (const o2 of all) if (o2 !== c && o2.dir < 0 && o2.state === 'drive' && Math.abs(o2.x - c.x) < 0.8) { const d = c.y - o2.y - (o2.len + c.len) / 2; if (d > -0.2 && d < gapF) { gapF = d; gvF = o2.v } }
          if (gap < 5) { if (!c.honk && gap < 4) { c.honk = true; ev({ type: 'honk', x: c.x, y: c.y, id: c.id }) } c.v = toward(c.v, 0, 9 * dt) }
          else if (gapF < GAP) c.v = toward(c.v, Math.max(c.base, gvF + 0.5), (gapF < 0.8 ? 14 : 5) * dt)
          else c.v = toward(c.v, c.base, 3 * dt)
        }
      }
      c.y += c.v * dt
    }
  }

  // ---------- полиция ----------
  function spawnCop() {
    const lane = laneOf(P.x), y = P.y - 11 - R() * 3
    const x = clamp(lane + 0.5 + (R() < 0.5 ? -1 : 1) * (R() < 0.5 ? 1 : 0), ON + 0.5, N - 0.5)
    const k = { id: uid++, kind: T.police.kind, color: T.police.color, x, y, v: P.v + 3, vx: 0, len: carLen(T.police.kind), state: 'chase', hit: 0, rot: 0, spin: 0, siren: R() }
    S.cops.push(k)
    ev({ type: 'cop', x: k.x, y: k.y })
  }
  function driveCops(dt) {
    const want = T.police.on ? Math.min(5, Math.floor(S.heat)) : 0
    const live = S.cops.filter((k) => k.state === 'chase').length
    if (live < want && (S.copWait -= dt) <= 0) { spawnCop(); S.copWait = 4 + R() * 3 }
    const top = BASE.top * 1.08 + S.heat * 0.4
    for (const k of S.cops) {
      if (k.state !== 'chase') { k.v = toward(k.v, 0, (k.state === 'block' ? 0 : 7) * dt); k.rot += k.spin * dt; k.spin = toward(k.spin, 0, 3 * dt); k.y += k.v * dt; continue }
      const dy = P.y - k.y
      // Объезд трафика впереди, иначе к твоей полосе; рядом с тобой давит вбок.
      let tx = P.x
      // Своя же полиция впереди тоже помеха: иначе две машины ехали одна в другой (04.12).
      const block = S.cars.find((c) => Math.abs(c.x - k.x) < 0.75 && c.y > k.y && c.y - k.y < 4.5 && (c.v < k.v - 1 || c.state !== 'drive')) ||
        S.cops.find((o2) => o2 !== k && Math.abs(o2.x - k.x) < 0.75 && o2.y > k.y && o2.y - k.y < 2.6)
      if (block) { const l = laneOf(k.x), alt = [l - 1, l + 1].filter((a) => a >= 0 && a < N).sort((a, b) => Math.abs(a + 0.5 - P.x) - Math.abs(b + 0.5 - P.x)); const free = alt.find((a) => !S.cars.some((c) => c.lane === a && Math.abs(c.y - k.y - 2) < 3) && !S.cops.some((o2) => o2 !== k && Math.abs(o2.x - a - 0.5) < 0.6 && Math.abs(o2.y - k.y) < 2.2)); tx = free !== undefined ? free + 0.5 : k.x }
      // В дождь и снег полиция тоже скользит: руль медленнее (баланс 04.12).
      k.vx = toward(k.vx, clamp((tx - k.x) * 2.4, -3.2 * wet, 3.2 * wet), 9 * wet * dt)
      k.x = clamp(k.x + k.vx * dt, 0.31, N - 0.31)
      const tv = dy > 2 ? Math.min(top, P.v + 4 + Math.min(4, dy * 0.3)) : dy < -3 ? Math.max(4, P.v - 3) : P.v + 0.6
      k.v = toward(k.v, tv, 7 * dt)
      k.y += k.v * dt
      k.hit = Math.max(0, k.hit - dt)
      // Отстал совсем: уходит (вернётся новым).
      if (dy > 26) k.state = 'gone'
    }
    S.cops = S.cops.filter((k) => k.state !== 'gone' && k.y > P.y - 30 && k.y < P.y + 40)
  }
  // Заслон: полицейские поперёк дороги, одна полоса свободна.
  function feedBlocks() {
    if (!T.police.on || !T.police.roadblocks || S.heat < 2 || !S.nextBlock || S.nextBlock > P.y + 32) return
    const y = S.nextBlock, gap = ON + Math.floor(R() * (N - ON))
    S.nextBlock += (700 + R() * 400) / M_PER_UNIT
    for (let l = 0; l < N; l++) {
      if (l === gap) continue
      S.cars = S.cars.filter((c) => !(c.lane === l && Math.abs(c.y - y) < 3))
      // Поперёк стоят ступенькой (через одну на корпус дальше): поперёк машина длиннее полосы, вровень они
      // налезали друг на друга (04.12).
      S.cops.push({ id: uid++, kind: T.police.kind, color: T.police.color, x: l + 0.5, y: y + (l % 2) * (CAR_W + 0.1), v: 0, vx: 0, len: carLen(T.police.kind), state: 'block', hit: 0, rot: Math.PI / 2 * (l % 2 ? 1 : -1), spin: 0, siren: R() })
    }
    S.cars = S.cars.filter((c) => !(c.lane === gap && Math.abs(c.y - y) < 4))
    ev({ type: 'roadblock', y, gap })
  }

  // Машины не проходят друг сквозь друга (04.12: разбитые сползали на обочину сквозь попутные, встречные догоняли
  // друг друга насквозь, полиция ехала одна в другой). Налезли: расталкиваем по меньшему перекрытию; кто нагонял,
  // тот сбавляет до скорости другого. Стоящие в заслоне и брошенные не двигаются.
  const boxW = (c) => (c.state === 'block' ? c.len : CAR_W), boxL = (c) => (c.state === 'block' ? CAR_W : c.len)
  const still = (c) => c.state === 'block' || c.state === 'parked'
  function separate() {
    const all = []
    for (const c of S.cars) if (Math.abs(c.y - P.y) < 24) all.push(c)
    for (const k of S.cops) if (Math.abs(k.y - P.y) < 24) all.push(k)
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j]
        const ox = (boxW(a) + boxW(b)) / 2 - Math.abs(a.x - b.x), oy = (boxL(a) + boxL(b)) / 2 - Math.abs(a.y - b.y)
        if (ox <= 0.02 || oy <= 0.02) continue
        const fa = still(a), fb = still(b)
        if (fa && fb) continue
        const wa = fa ? 0 : fb ? 1 : 0.5, wb = 1 - wa
        if (oy * 0.8 < ox) {
          const lo = a.y < b.y ? a : b, hi = lo === a ? b : a, wl = lo === a ? wa : wb, wh = 1 - wl
          lo.y -= oy * wl; hi.y += oy * wh
          // Нагонял: сбавить до скорости того, в кого упёрся (быстрее по модулю тот, кто догонял).
          if (lo.v > hi.v) { if (Math.abs(lo.v) >= Math.abs(hi.v) && !still(lo)) lo.v = hi.v; else if (!still(hi)) hi.v = lo.v }
        } else {
          const s = a.x < b.x ? -1 : 1
          a.x += s * ox * wa; b.x -= s * ox * wb
          // Попутная, которую толкнули вбок, возвращается в свою полосу, а не перестраивается дальше.
          for (const c of [a, b]) if (c.lane !== undefined && c.state === 'drive') c.laneTo = c.lane
        }
      }
    }
  }

  // ---------- подборы и препятствия ----------
  function feedPicks() {
    const kinds = T.pickups.filter((k) => k !== 'fuel' || fuelOn)
    if (!kinds.length) return
    while (S.nextPick < P.y + 30) {
      const y = S.nextPick
      S.nextPick += 26 + R() * 30
      let kind = kinds[Math.floor(R() * kinds.length)]
      if (fuelOn && P.fuel < 55 && R() < 0.6) kind = 'fuel'
      if (P.hp < P.max * 0.5 && kinds.includes('repair') && R() < 0.5) kind = 'repair'
      const lane = Math.floor(R() * N)
      if (S.cars.some((c) => c.lane === lane && Math.abs(c.y - y) < 2) || S.obst.some((b) => b.lane === lane && Math.abs(b.y - y) < 2)) continue
      S.picks.push({ id: uid++, kind, x: lane + 0.5, y, lane, taken: false })
    }
    S.picks = S.picks.filter((p) => !p.taken && p.y > P.y - 6)
  }
  function feedObst() {
    if (!T.obstacles.length) return
    while (S.nextObst < P.y + 32) {
      const y = S.nextObst
      S.nextObst += (55 + R() * 55) / Math.min(1.6, 0.8 + lvl() * 0.25)
      const kind = { cones: 'cone', oil: 'oil', blocks: 'block' }[T.obstacles[Math.floor(R() * T.obstacles.length)]]
      const lane = ON + Math.floor(R() * (N - ON))
      if (blockedRow(y, lane)) continue
      S.cars = S.cars.filter((c) => !(c.lane === lane && Math.abs(c.y - y) < 3))
      if (kind === 'cone') for (let k = 0; k < 3; k++) S.obst.push({ id: uid++, kind, x: lane + 0.2 + k * 0.3, y: y - k * 0.6, lane, w: 0.2, h: 0.2, hit: false })
      else S.obst.push({ id: uid++, kind, x: lane + 0.5, y, lane, w: kind === 'oil' ? 0.55 : 0.42, h: kind === 'oil' ? 0.7 : 0.4, hit: false })
    }
    S.obst = S.obst.filter((b) => b.y > P.y - 8)
  }

  // ---------- столкновения ----------
  const over = (a, aw, al, b, bw, bl) => Math.abs(a.x - b.x) < (aw + bw) / 2 && Math.abs(a.y - b.y) < (al + bl) / 2
  function hurt(n, why) {
    if (S.over) return
    P.hp = Math.max(0, P.hp - Math.round(n * diff))
    if (P.hp <= 0) end(false, why || 'wreck')
  }
  function crashCar(c) {
    if (P.inv > 0 || c.state === 'parked' && P.v < 3) return
    const rel = P.v - c.v, side = Math.abs(P.x - c.x) > CAR_W * 0.7 && Math.abs(P.y - c.y) < (P.len + c.len) / 2 - 0.25
    const boost = P.boost > 0
    if (side) {
      // Боком: скрежет, расталкивает.
      const s = Math.sign(P.x - c.x) || 1
      P.vx = s * 2.6; if (c.state === 'drive') c.x -= s * 0.12
      hurt(boost ? 2 : 4, 'wreck'); P.inv = 0.35
      ev({ type: 'scrape', x: (P.x + c.x) / 2, y: (P.y + c.y) / 2, side: s })
      return
    }
    const ahead = c.y > P.y
    const power = Math.abs(rel)
    // Удар в зад: три подряд на полной скорости ещё не конец (баланс 04.12: было 9 + 2,4 на скорость, до 42).
    const dmg = boost ? Math.min(14, 4 + power * 0.8) : Math.min(c.dir < 0 ? 38 : 32, 8 + power * 2)
    hurt(dmg, 'wreck')
    c.state = 'hit'; c.spin = (R() < 0.5 ? -1 : 1) * (2 + power * 0.4); c.vx = (R() - 0.5) * 2.2
    if (ahead) { c.v = Math.max(c.v, P.v * (boost ? 0.9 : 0.6)); P.v = Math.max(0, boost ? P.v * 0.85 : Math.min(P.v, c.v) - 2); P.y = Math.min(P.y, c.y - (P.len + c.len) / 2 - 0.02) }
    else { c.v = P.v * 0.5 }
    P.inv = 0.6; S.combo = 0
    ev({ type: 'crash', x: (P.x + c.x) / 2, y: (P.y + c.y) / 2, power, dmg: Math.round(dmg * diff), head: c.dir < 0, boost, id: c.id })
  }
  function collide() {
    for (const c of S.cars) if (over(P, CAR_W, P.len, c, CAR_W, c.len)) crashCar(c)
    for (const k of S.cops) {
      if (!over(P, CAR_W, P.len, k, k.state === 'block' ? k.len : CAR_W, k.state === 'block' ? CAR_W : k.len)) continue
      if (k.state === 'block') { if (P.inv <= 0) { hurt(P.boost > 0 ? 10 : 30, 'wreck'); P.v *= 0.35; P.inv = 0.8; k.state = 'wreck'; k.spin = 3; k.v = P.v + 3; ev({ type: 'crash', x: k.x, y: k.y, power: 12, dmg: 30, cop: true, id: k.id }) } continue }
      if (k.hit > 0) continue
      const s = Math.sign(P.x - k.x) || 1
      k.hit = 0.8; P.vx = s * 2.8; k.vx = -s * 2
      if (P.boost > 0) { k.state = 'wreck'; k.spin = 4 * s; ev({ type: 'copDown', x: k.x, y: k.y, id: k.id }); S.score += 300; S.heat = Math.min(5, S.heat + 0.25); continue }
      hurt(7, 'wreck'); P.v = Math.max(0, P.v - 2)
      ev({ type: 'copHit', x: (P.x + k.x) / 2, y: (P.y + k.y) / 2, side: s })
    }
    // Полиция в трафик: разбита (очки, розыск выше).
    for (const k of S.cops) {
      if (k.state !== 'chase') continue
      for (const c of S.cars) if (over(k, CAR_W, k.len, c, CAR_W, c.len)) { k.state = 'wreck'; k.spin = (R() < 0.5 ? -3 : 3); c.state = 'hit'; c.spin = 2; ev({ type: 'copDown', x: k.x, y: k.y, id: k.id }); S.score += 250; S.heat = Math.min(5, S.heat + 0.2); break }
    }
    for (const b of S.obst) {
      if (b.hit || !over(P, CAR_W, P.len, b, b.w, b.h)) continue
      b.hit = true
      if (b.kind === 'oil') { P.spin = 0.9; P.vx = (R() < 0.5 ? -1 : 1) * 1.6; ev({ type: 'oil', x: b.x, y: b.y }) }
      else if (b.kind === 'cone') { hurt(2, 'wreck'); P.v *= 0.94; ev({ type: 'cone', x: b.x, y: b.y, id: b.id }) }
      else { hurt(P.boost > 0 ? 8 : 22, 'wreck'); P.v *= 0.4; P.inv = 0.6; ev({ type: 'block', x: b.x, y: b.y, id: b.id }) }
    }
    for (const p of S.picks) {
      if (p.taken || Math.abs(p.x - P.x) > 0.62 || Math.abs(p.y - P.y) > P.len / 2 + 0.3) continue
      p.taken = true
      if (p.kind === 'nitro') P.nitro = Math.min(3, P.nitro + 1)
      if (p.kind === 'fuel') P.fuel = Math.min(100, P.fuel + 40)
      if (p.kind === 'repair') P.hp = Math.min(P.max, P.hp + Math.round(P.max * 0.35))
      if (p.kind === 'cash') { S.cash += 100; S.score += 100 }
      ev({ type: 'pickup', kind: p.kind, x: p.x, y: p.y, id: p.id })
    }
  }
  // Впритирку: обогнал на скорости рядом с машиной.
  function nearMiss() {
    for (const c of S.cars) {
      if (c.passed || c.state !== 'drive' || c.y > P.y) continue
      c.passed = true
      const dx = Math.abs(c.x - P.x) - CAR_W
      if (dx < 0.3 && dx > -0.05 && P.v - c.v > 4) {
        S.combo = S.comboT > 0 ? S.combo + 1 : 1; S.comboT = 3
        const add = 50 * S.combo * (c.dir < 0 ? 2 : 1)
        S.score += add
        ev({ type: 'nearMiss', x: (c.x + P.x) / 2, y: c.y, n: S.combo, add })
      }
    }
  }
  // Угон: машина рядом на близкой скорости (стоящую берёшь, почти остановившись).
  function stealable() {
    if (!T.steal || P.stealCd > 0) return null
    let best = null, bd = 9
    for (const c of S.cars) {
      if (c.dir < 0 || (c.state !== 'drive' && c.state !== 'parked')) continue
      const dx = Math.abs(c.x - P.x), dy = Math.abs(c.y - P.y)
      if (dx > 1.35 || dx < 0.45 || dy > 1.1 || Math.abs(c.v - P.v) > 4.5) continue
      if (dx + dy < bd) { bd = dx + dy; best = c }
    }
    return best
  }
  function steal(c) {
    const old = { id: uid++, kind: P.kind, color: P.color, x: P.x, y: P.y, lane: laneOf(P.x), v: P.v * 0.5, base: 0, len: P.len, dir: 1, state: 'hit', vx: 0, rot: 0, spin: 0.6, blink: 0, laneTo: laneOf(P.x), cd: 99, passed: true, hp: 1 }
    S.cars = S.cars.filter((x) => x !== c)
    S.cars.push(old)
    P.kind = c.kind; P.color = c.color; P.len = c.len; P.name = (n => n.charAt(0).toUpperCase() + n.slice(1))(carName(c.kind, T.lang)); P.x = c.x; P.y = c.y; P.v = Math.max(c.v, 4); P.vx = 0
    P.max = P.hp = maxHp(c.kind); P.stealCd = 1.5; P.inv = 0.8
    if (fuelOn) P.fuel = Math.max(P.fuel, 70)
    S.stolen++; S.score += 150
    ev({ type: 'steal', kind: c.kind, name: carName(c.kind, T.lang), x: P.x, y: P.y, n: S.stolen })
    if (T.police.on) {
      S.heat = Math.max(1, S.heat - 1)
      const before = S.cops.length
      S.cops = S.cops.filter((k) => k.state !== 'chase' || P.y - k.y < 5)
      S.copWait = 5
      if (S.cops.length < before) ev({ type: 'lost', n: before - S.cops.length })
    }
    if (S.goal.type === 'steal' && S.stolen >= S.goal.count) end(true, 'steal')
  }

  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = won; S.why = why
    ev({ type: won ? 'won' : 'over', why, x: P.x, y: P.y })
  }

  // ---------- шаг ----------
  function step(dt, inp = {}) {
    if (S.over) return evs.splice(0)
    S.t += dt
    const st = stat(P.kind), sp = T.car.speed * st[0]
    P.inv = Math.max(0, P.inv - dt); P.stealCd = Math.max(0, P.stealCd - dt); S.comboT = Math.max(0, S.comboT - dt)
    // Руль: ось, или мышь ведёт к своей точке; в заносе руль не слушается.
    let steer = clamp(inp.steer || 0, -1, 1)
    if (typeof inp.aimX === 'number' && isFinite(inp.aimX) && !inp.steer) steer = clamp((inp.aimX - P.x) * 2.2, -1, 1)
    const grip = T.car.grip * wet
    if (P.spin > 0) { P.spin -= dt; steer = 0 }
    P.vx = toward(P.vx, steer * BASE.lat * Math.min(1.15, 0.55 + P.v / 22) * grip, (P.spin > 0 ? 1.5 : 16 * grip) * dt)
    P.x += P.vx * dt
    const lo = -SIDE + CAR_W / 2, hi = N + SIDE - CAR_W / 2
    if (P.x < lo || P.x > hi) { P.x = clamp(P.x, lo, hi); P.vx = 0 }
    const onSide = P.x < CAR_W / 2 - 0.05 || P.x > N - CAR_W / 2 + 0.05
    // Ход: сам держит крейсер, газ быстрее, тормоз; нитро рывком.
    if (inp.nitro && P.nitro > 0 && P.boost <= 0) { P.nitro--; P.boost = 2.6; S.score += 20; ev({ type: 'nitro', x: P.x, y: P.y }) }
    const gas = clamp(inp.gas || 0, -1, 1)
    P.brake = gas < -0.2
    if (P.boost > 0) P.boost = gas < -0.2 ? 0 : P.boost - dt // тормоз гасит нитро
    let target = (gas > 0.2 ? BASE.top : gas < -0.2 ? BASE.brake : BASE.cruise) * sp
    if (P.boost > 0) target = BASE.nitro * sp
    if (onSide) target = Math.min(target, 8)
    if (fuelOn && P.fuel <= 0) target = 0
    P.v = toward(P.v, target, (target < P.v ? (gas < -0.2 ? 14 : 5) : P.boost > 0 ? 16 : 5.5) * dt)
    P.y += P.v * dt
    S.dist = Math.max(S.dist, Math.round(P.y * M_PER_UNIT))
    if (fuelOn) {
      P.fuel = Math.max(0, P.fuel - dt * (1.25 + (P.boost > 0 ? 2 : 0)) * (0.8 + P.v / 40))
      if (P.fuel < 25 && !S.fuelWarn) { S.fuelWarn = true; ev({ type: 'fuelLow' }) }
      if (P.fuel > 40) S.fuelWarn = false
      if (P.fuel <= 0 && P.v < 0.6) end(false, 'fuel')
    }
    // Встречка даёт очки, скорость тоже.
    S.score += dt * (P.v * 1.5 + (isOn(laneOf(P.x)) && P.v > 9 ? 40 : 0))
    feedTraffic(); feedBlocks(); feedPicks(); feedObst()
    driveCars(dt); driveCops(dt)
    collide(); separate(); nearMiss()
    if (inp.steal) { const c = stealable(); if (c) steal(c) }
    // Розыск растёт со временем; попался: полиция рядом, а ты почти стоишь.
    if (T.police.on) {
      S.heatT += dt
      if (S.heatT > 32) { S.heatT = 0; const h = S.heat; S.heat = Math.min(5, S.heat + 1); if (Math.floor(S.heat) > Math.floor(h)) ev({ type: 'heat', n: Math.floor(S.heat) }) }
      const near = S.cops.some((k) => k.state === 'chase' && Math.abs(k.x - P.x) < 1.6 && Math.abs(k.y - P.y) < 2.2)
      S.bust = near && P.v < 4 ? S.bust + dt : Math.max(0, S.bust - dt * 2)
      if (S.bust > 2.2) end(false, 'busted')
    }
    // Цель этапа.
    const g = S.goal
    if (g.type === 'time') {
      // На отметке время и немного ремонта: длинные поздние этапы без ремонта не пройти (баланс 04.12).
      S.timeLeft -= dt
      if (S.nextCheck && S.dist >= S.nextCheck && S.dist < g.distance) { S.checks++; const add = Math.round(g.time * 0.12); S.timeLeft += add; S.nextCheck += g.distance / 4; P.hp = Math.min(P.max, P.hp + Math.round(P.max * 0.2)); ev({ type: 'checkpoint', n: S.checks, add, x: P.x, y: P.y }) }
      if (S.dist >= g.distance) end(true, 'finish')
      else if (S.timeLeft <= 0) { S.timeLeft = 0; end(false, 'time') }
    } else if (g.type === 'distance' || g.type === 'escape') { if (S.dist >= g.distance) end(true, g.type === 'escape' ? 'safe' : 'finish') }
    else if (g.type === 'survive') { if (S.t >= g.time) end(true, 'survive') }
    return evs.splice(0)
  }
  // События своих действий между шагами.
  const flush = () => evs.splice(0)

  return {
    S, T, goal, step, flush, end, hurt, stealable, laneOf, isOn, laneSpeed, spawnCar, N, ON,
    spawnCop() { if (T.police.on) spawnCop() },
    // Ставит машину на расстояние (точки проверки): дорога впереди чистая.
    place(m) { const y = m / M_PER_UNIT; S.cars = []; S.cops = []; S.picks = []; S.obst = []; P.y = y; S.dist = Math.round(m); S.nextCar = y + 9; S.nextPick = y + 12; S.nextObst = y + 30; S.nextPark = y + 40; if (S.nextBlock) S.nextBlock = Math.max(S.nextBlock, y + 60); if (S.nextCheck) while (S.nextCheck <= S.dist) S.nextCheck += S.goal.distance / 4 },
    snapshot() {
      return {
        hp: P.hp, max: P.max, fuel: fuelOn ? Math.round(P.fuel) : null, nitro: P.nitro, boost: P.boost > 0, speed: Math.round(P.v * M_PER_UNIT * 3.6), dist: S.dist,
        need: g0(S.goal), goal: S.goal, timeLeft: S.timeLeft, t: S.t, score: Math.round(S.score), cash: S.cash, stolen: S.stolen, heat: T.police.on ? Math.floor(S.heat) : 0,
        cops: S.cops.filter((k) => k.state === 'chase').length, kind: P.kind, name: P.name, can: !!stealable(), won: S.won, lost: S.over && !S.won, why: S.why, x: P.x, lane: laneOf(P.x),
      }
    },
  }
}
const g0 = (g) => (g.type === 'steal' ? g.count : g.type === 'survive' ? g.time : g.distance || 0)
