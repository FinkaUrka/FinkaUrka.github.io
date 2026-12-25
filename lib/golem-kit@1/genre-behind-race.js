/*
 * genre-behind-race.js: игра режима «гонка» движка genre-behind.js без DOM и three: машина игрока, соперники и
 * погоня с простым ИИ, круги и места, ускорение (нитро, ускорители на полотне, рывок после заноса), трамплины
 * и полёт, обочина и стенки, бонусы и препятствия, цели (обогнать за N кругов, на время по отметкам, уйти от
 * погони), отсчёт старта, победа и поражение. Тот же код в браузере и в тестах на node.
 *
 *   const sim = createRace(T, track, { seed })   // T из normalizeTheme, track из makeTrack
 *   sim.step(dt, { steer: -1..1, gas: -1..1, drift: bool, boost: bool (нажато в этом кадре) }) -> события
 *   sim.snapshot() для бота и Golem.test.state
 *   sim.ext: для своего кода (genre-behind-extend.js): выдать и положить бонус, ускорение, скорость, урон, исход
 *   сетевая гонка (genre-behind-net.js): sim.reset(seed, { alone: true, slot: n }) без компьютерных соперников,
 *   на старте по месту n в комнате; sim.setField({ rank(pl), count() }) место и число гонщиков среди людей
 *   боевая гонка (тема weapons, genre-behind-war.js): ввод fire (нажато в этом кадре), S.war, в снимке war;
 *   в сетевом заезде оружие выключено
 *
 * Физика машины по Kenney Starter Kit Racing (MIT, (c) 2023 Kenney, полный текст в genre-behind.js):
 * скорость догоняет газ плавно (lerp), торможение быстрее разгона, задний ход вполовину, поворот растёт со
 * скоростью (сцепление руля clamp(скорость, 0.2, 1)) и сглаживается, кузов следует за опорой.
 */
import { rng } from './look3d-base.js'
import { createWar } from './genre-behind-war.js'

export const CAR = { top: 30, accel: 1.25, turn: 2.15, grip: 9, radius: 1.25, g: 28 }
// Шины (Дима 28.11.2026: «недостаёт физики, как заносит на поворотах»): боковое ускорение, что держат шины (м/с²);
// сверх него задняя ось срывается, машину разворачивает по дуге, контрруль выравнивает. Ручник: полный тормоз в
// повороте на скорости. Торможение и срыв не мгновенные. Те же правила у соперников и у погони.
// oversteer 0,55 → 0,565, около +3 % заноса (Дима 28.11.2026: «совсем немного ещё можно, процентов на 5»). Порог срыва
// lat прежний: минус 5 % сцепления и oversteer 0,57+ роняли бота в пограничном заезде wild/hard (зерно 2).
export const TIRE = { lat: 35, slide: 0.5, oversteer: 0.565, brake: 27, hand: 24, handSpeed: 15, catchK: 2.6, rise: 2.4, fall: 2.2 }
// Покрытие: сцепление и доля скорости.
export const SURF = { asphalt: [1, 1], neon: [1, 1], metal: [1, 1], stone: [0.94, 0.97], dirt: [0.84, 0.95], sand: [0.78, 0.92], snow: [0.7, 0.9], ice: [0.5, 0.94], water: [0.74, 0.95] }
// Сила соперников (доля скорости игрока) по сложности.
const LEVEL = { easy: 0.9, normal: 0.955, hard: 0.995 }
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function createRace(T, track, opts = {}) {
  const G = T.goal, L = track.L, half = track.half
  const [gripS, topS] = SURF[T.track.surface] || SURF.asphalt
  const K = track.gates.length
  // Подскок на заносе: скорость вверх (м/с), 0 — выключен.
  const HOP = opts.hop || T.track.hop ? 6.5 : 0
  // Режим на время: без своих чисел старт и прибавка от длины трассы (средняя скорость около 20).
  const seg = L / K
  const time0 = G.type === 'time' ? (G.time || Math.round((seg * 2) / 24 + 4)) : 0
  const bonus = G.type === 'time' ? (G.bonus || Math.max(2, Math.round(seg / 24))) : 0
  let S, rnd, queue, nextItemT, field = null
  const emit = (e) => { queue.push(e); return e }
  // Боевая гонка: ящики с оружием, снаряды и мины (genre-behind-war.js); без поля weapons его нет.
  const war = T.weapons ? createWar(T, track, emit) : null

  function makeCar(o) {
    return { id: o.id, role: o.role, name: o.name, color: o.color, kind: o.kind, x: 0, z: 0, y: 0, vy: 0, vyG: 0, air: false, airT: 0, yaw: 0, speed: 0, vx: 0, vz: 0, ang: 0,
      boostT: 0, nitro: o.role === 'player' ? 1 : 0, drift: false, driftT: 0, slide: 0, slip: 0, hand: false, p: 0, s: 0, off: 0, finished: false, finishT: 0, stun: 0, wrongT: 0, gate: 0,
      top: o.top, skill: o.skill || 1, lane: o.lane || 0, laneT: 0, nitroCd: 4, steerOut: 0, gasOut: 0, hitCd: 0 }
  }
  // Место на трассе по прогрессу p (до старта отрицательный) и смещению вбок.
  function put(c, p, off) {
    const q = track.at(p)
    c.p = p; c.s = track.wrapS(p); c.off = off
    c.x = q.x + q.rx * off; c.z = q.z + q.rz * off; c.y = q.y
    c.yaw = Math.atan2(-q.tx, -q.tz); c.vx = c.vz = 0; c.speed = 0
  }

  // net: { alone, slot } у сетевой гонки (люди без компьютерных соперников, место на старте по месту в
  // комнате); у погони соперники (мирный поток) остаются. Без net всё как в одиночной игре.
  function reset(seed, net) {
    rnd = rng((seed || opts.seed || 1) * 977 + 13)
    queue = []
    S = { t: 0, phase: 'count', count: 4, won: false, lost: false, over: false, cars: [], coins: 0, score: 0, place: 1, timeLeft: time0, hp: G.hits || 0, gatesHit: 0, crashes: 0, lapT: 0, bestLap: 0, lastLap: 0, finishT: 0, danger: false, items: track.items.map(() => 0), obst: track.obstacles.map(() => 0), wrongCd: 0, extra: [] }
    const lv = LEVEL[T.level] || LEVEL.normal
    const player = makeCar({ id: 0, role: 'player', name: T.vehicle.name, color: T.vehicle.color, kind: T.vehicle.kind, top: CAR.top })
    S.cars.push(player)
    const alone = !!(net && net.alone) && G.type !== 'escape', slot = alone ? clamp(net.slot | 0, 0, 7) : 0
    // Сетка старта: игрок последним в гонке (обгонять), первым на время и в погоне (позади погоня).
    const rv = (alone ? [] : T.rivals).map((r, i) => makeCar({ id: i + 1, role: G.type === 'escape' ? 'traffic' : 'rival', name: r.name, color: r.color, kind: r.kind, top: CAR.top * (G.type === 'escape' ? 0.55 + 0.05 * (i % 3) : lv - 0.02 * (i % 3) + (i === 0 ? 0.015 : 0)), skill: 1, lane: ((i % 3) - 1) * half * 0.4 }))
    const grid = (k) => [-(6 + Math.floor(k / 2) * 7), (k % 2 ? 1 : -1) * Math.min(3.2, half * 0.45)]
    if (G.type === 'race') {
      rv.forEach((c, i) => { const [p, off] = grid(i); put(c, p, off) })
      const [p, off] = grid(alone ? slot : rv.length); put(player, p, off)
    } else {
      if (alone) { const [p, off] = grid(slot); put(player, p, off) } else put(player, -6, 0)
      // Попутные (погоня: мирный поток) впереди по трассе, разбросаны по кругу.
      rv.forEach((c, i) => put(c, G.type === 'escape' ? L * (0.2 + (0.6 * i) / Math.max(1, rv.length)) : -14 - i * 7, ((i % 3) - 1) * half * 0.45))
    }
    S.cars.push(...rv)
    if (G.type === 'escape') for (let i = 0; i < G.chasers; i++) { const c = makeCar({ id: 10 + i, role: 'chaser', name: T.chaser.name, color: T.chaser.color, kind: T.chaser.kind, top: CAR.top * (T.level === 'hard' ? 1.03 : T.level === 'easy' ? 0.95 : 0.99) }); put(c, -20 - i * 8, (i % 2 ? 1 : -1) * 2.5); S.cars.push(c) }
    for (const c of S.cars) { const n = track.near(c.x, c.z, null); c.s = n.s; c.idx = n.i }
    S.lap = 0
    // В сетевом заезде оружия нет: попадание у каждого своё, как и удары машин.
    if (war) war.reset(S, rnd, !alone)
  }

  // ---------- одна машина за шаг ----------
  function drive(c, inp, h) {
    const player = c.role === 'player'
    let steer = clamp(inp.steer || 0, -1, 1), gas = clamp(inp.gas || 0, -1, 1)
    if (S.phase !== 'race' || c.finished) { steer = c.finished ? steer : 0; gas = c.finished ? 0.35 : 0 }
    if (c.stun > 0) { c.stun -= h; gas = Math.min(gas, 0.3) }
    const n = track.near(c.x, c.z, c.s), off = n.off
    const offroad = Math.abs(off) > half
    const surfGrip = gripS * (offroad ? 0.7 : 1)
    let top = c.top * topS * (offroad ? 0.62 : 1)
    // Ускорение: нитро, ускоритель, рывок после заноса.
    if (c.boostT > 0) { c.boostT -= h; top *= 1.45 }
    if (player && inp.boost && c.nitro > 0 && c.boostT < 0.3 && S.phase === 'race') { c.nitro--; c.boostT = 1.7; emit({ type: 'boost', c, by: 'nitro' }) }
    // Погоня и соперники догоняют отставших (резинка), уходят чуть тише от отставшего игрока.
    if (c.role === 'rival' || c.role === 'chaser') {
      const pl = S.cars[0], gap = pl.p - c.p
      top *= 1 + clamp(gap / (c.role === 'chaser' ? 45 : 60), -1, 1.5) * (c.role === 'chaser' ? 0.1 : 0.08)
      // Погоня включает сирену и рывок, когда игрок рядом впереди; сильные соперники жмут нитро на прямых.
      if (S.phase === 'race' && (c.nitroCd -= h) <= 0 && c.boostT <= 0 && ((c.role === 'chaser' && gap > 6 && gap < 40) || (c.role === 'rival' && T.level === 'hard' && track.at(c.s + 30).k < 0.02))) { c.nitroCd = c.role === 'chaser' ? 7 : 11; c.boostT = 1.2; emit({ type: 'rivalBoost', c }) }
    }
    const dir = c.speed >= -0.5 ? 1 : -1
    if (!c.air) {
      if (gas > 0.05) c.speed += (gas * top - c.speed) * Math.min(1, h * CAR.accel * (c.boostT > 0 ? 2.4 : 1) * (c.speed < 0 ? 3 : 1))
      else if (gas < -0.05) { if (c.speed > 0.5) c.speed = Math.max(0, c.speed - (c.hand ? TIRE.hand : TIRE.brake) * h); else c.speed += (gas * top * 0.35 - c.speed) * Math.min(1, h * 2) }
      else c.speed *= 1 - Math.min(1, h * 0.55)
      if (c.speed > top) c.speed += (top - c.speed) * Math.min(1, h * 1.6)
    }
    // Подскок на заносе (track.hop или ?ghop=1): нажатие кнопки заноса подбрасывает машину игрока, в воздухе руль
    // крутит нос, занос начинается при посадке с кнопкой и рулём (как у машины-шара, genre-ballcar.js).
    if (HOP && player) {
      if (inp.drift && !c.hopWas && !c.air && S.phase === 'race') { c.air = true; c.airT = 0; c.vy = HOP + Math.max(0, c.vyG); emit({ type: 'jump', c, hop: true }) }
      c.hopWas = !!inp.drift
    }
    // Занос: руль в повороте с кнопкой на скорости, поворот круче, скольжение, рывок на отпускании.
    const wantDrift = !!inp.drift && Math.abs(steer) > 0.3 && c.speed > 12 && !c.air && S.phase === 'race'
    if (wantDrift && !c.drift) { c.drift = true; c.driftT = 0; if (player) emit({ type: 'drift', c }) }
    if (c.drift && (!inp.drift || c.speed < 8)) {
      c.drift = false
      if (c.driftT > 0.75) { c.boostT = Math.max(c.boostT, 0.35 + Math.min(0.9, c.driftT * 0.35)); emit({ type: 'boost', c, by: 'drift', t: c.driftT }) }
    }
    if (c.drift) { c.driftT += h; c.speed *= 1 - h * 0.06 }
    const grip = clamp(Math.abs(c.speed) / (CAR.top * 0.3), 0.2, 1)
    const sp = Math.abs(c.speed)
    // Ручник: полный тормоз с рулём на скорости. Задняя ось скользит, машина доворачивает круче, скорость падает мягче.
    c.hand = gas < -0.9 && Math.abs(steer) > 0.3 && sp > TIRE.handSpeed && !c.air && S.phase === 'race'
    const slideTurn = 1 + 0.35 * c.slide
    const turn = CAR.turn * (1 - 0.22 * clamp(sp / CAR.top, 0, 1)) * (c.drift ? 1.5 : 1) * (c.air ? 0.4 : 1) * slideTurn
    const target = -steer * grip * turn * dir
    c.ang += (target - c.ang) * Math.min(1, h * 6)
    // Срыв задней оси: шинам нужно больше бокового ускорения, чем они держат (поворот на скорости), ручник, занос
    // кнопкой. Срыв нарастает за доли секунды и спадает медленнее; контрруль (руль против вращения) ловит машину.
    const need = Math.abs(c.ang) * sp, hold = TIRE.lat * surfGrip
    const want = c.air ? c.slide : Math.max(clamp((need - hold) / hold, 0, 1) * 0.85, c.hand ? 0.85 : 0, c.drift ? 1 : 0)
    const counter = steer * c.ang > 0 && Math.abs(steer) > 0.2 && !c.drift && !c.hand
    c.slide += (want - c.slide) * Math.min(1, h * (want > c.slide ? TIRE.rise : TIRE.fall * (counter ? TIRE.catchK : 1)))
    // Нос уходит внутрь поворота сверх руля (задок выносит), пока машина скользит; на малой скорости не крутит.
    const spin = c.air ? 0 : Math.sign(c.ang) * c.slide * TIRE.oversteer * clamp(sp / 18, 0, 1) * (counter ? 0.3 : 1)
    c.yaw = wrapA(c.yaw + (c.ang + spin) * h)
    // Скорость по ходу: направление догоняет нос машины (сцепление), в скольжении медленнее, в воздухе не меняется.
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw)
    if (!c.air) {
      const g = CAR.grip * surfGrip * (c.drift ? 0.42 : 1 - TIRE.slide * c.slide)
      const k = Math.min(1, g * h)
      c.vx += (fx * c.speed - c.vx) * k; c.vz += (fz * c.speed - c.vz) * k
    }
    // Угол скольжения (между ходом и носом) для вида: след шин, дым, крен.
    const vl = Math.hypot(c.vx, c.vz)
    c.slip = vl > 4 ? Math.abs(wrapA(Math.atan2(-c.vx, -c.vz) - c.yaw + (dir < 0 ? Math.PI : 0))) : 0
    c.x += c.vx * h; c.z += c.vz * h
    c.steerOut = steer; c.gasOut = gas
    return { offroad }
  }

  // Высота: полотно или полёт; трамплин и гребень подъёма отрывают машину от полотна.
  function vertical(c, h) {
    const gy = track.heightAt(c.s)
    if (c.air) {
      c.vy -= CAR.g * h; c.y += c.vy * h; c.airT += h
      if (c.y <= gy) { const hit = -c.vy; c.y = gy; c.air = false; c.vyG = 0; emit({ type: 'land', c, hit, airT: c.airT }); c.airT = 0 }
      return
    }
    const ball = c.y + c.vyG * h - 0.5 * CAR.g * h * h
    if (gy < ball - 0.04 && c.vyG > 1.5) { c.air = true; c.airT = 0; c.vy = c.vyG; c.y = ball; emit({ type: 'jump', c }); return }
    c.vyG = (gy - c.y) / Math.max(h, 1e-4)
    c.y = gy
  }

  // Обочина и стенка: за стенку не выехать, удар гасит скорость и отбрасывает.
  function walls(c, n) {
    const lim = track.wall - CAR.radius * 0.8
    if (Math.abs(n.off) <= lim) return
    const p = track.pts[n.i], sgn = Math.sign(n.off), over = Math.abs(n.off) - lim
    c.x -= p.rx * sgn * over; c.z -= p.rz * sgn * over
    const lat = c.vx * p.rx + c.vz * p.rz
    if (lat * sgn > 0) {
      c.vx -= p.rx * lat * 1.35; c.vz -= p.rz * lat * 1.35
      const hit = Math.abs(lat)
      if (hit > 3) { c.speed *= clamp(1 - hit / 40, 0.55, 0.95); if (c.role === 'player') { S.crashes++; emit({ type: 'wall', c, hit, side: sgn }) } }
    }
    // Нос к стенке: разворачивает вдоль неё.
    const along = Math.atan2(-p.tx, -p.tz), e = wrapA(along - c.yaw)
    if (Math.abs(e) < 1.2) c.yaw = wrapA(c.yaw + e * 0.08)
  }

  // Машины толкаются кругами; погоня бьёт игрока.
  function bumps() {
    const cs = S.cars, r2 = CAR.radius * 2
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j]
      if (Math.abs(a.y - b.y) > 1.5) continue
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
      if (d >= r2 || d < 1e-4) continue
      const nx = dx / d, nz = dz / d, push = (r2 - d) / 2
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz
      if (rel < 0) { a.vx += nx * rel * 0.5; a.vz += nz * rel * 0.5; b.vx -= nx * rel * 0.5; b.vz -= nz * rel * 0.5 }
      const pl = a.role === 'player' ? a : b.role === 'player' ? b : null, other = pl === a ? b : a
      if (!pl) continue
      if (other.role === 'chaser' && other.hitCd <= 0 && S.phase === 'race') {
        other.hitCd = 3; other.stun = 2.2
        // Щит боевой гонки держит один таран погони.
        if (war && war.block(pl)) continue
        S.hp--
        pl.speed *= 0.75; pl.stun = 0.4
        emit({ type: 'caughtHit', c: pl, by: other, hp: S.hp })
        if (S.hp <= 0) end(false, 'caught')
      } else if (Math.abs(rel) > 5) emit({ type: 'bump', c: pl, by: other, hit: Math.abs(rel) })
    }
  }

  // Бонусы, ускорители и препятствия игрока; соперники тоже едут по ускорителям.
  function things(c, h) {
    for (const pad of track.pads) {
      const ds = wrapA(((c.s - pad.s) / L) * Math.PI * 2) * L / (Math.PI * 2)
      if (Math.abs(ds) < 1.6 && Math.abs(c.off - pad.off) < 2.2 && !c.air && c.boostT < 0.9) { c.boostT = 1.1; if (c.role === 'player') emit({ type: 'boost', c, by: 'pad' }) }
    }
    if (c.role !== 'player') return
    track.items.forEach((it, i) => {
      if (S.items[i] > S.t) return
      const q = track.at(it.s), x = q.x + q.rx * it.off, z = q.z + q.rz * it.off
      if (Math.hypot(c.x - x, c.z - z) > 2.1 || Math.abs(c.y - q.y) > 2.2) return
      S.items[i] = S.t + 8
      take(it.kind, [x, q.y, z], i)
    })
    // Бонусы своего кода (act.spawn): один раз.
    for (const it of S.extra) {
      if (!it.on || Math.hypot(c.x - it.x, c.z - it.z) > 2.1 || Math.abs(c.y - it.y) > 2.2) continue
      it.on = false
      take(it.kind, [it.x, it.y, it.z], -1)
    }
    track.obstacles.forEach((o, i) => {
      if (S.obst[i] > S.t) return
      const q = track.at(o.s), x = q.x + q.rx * o.off, z = q.z + q.rz * o.off
      if (Math.hypot(c.x - x, c.z - z) > CAR.radius + o.r || c.y - q.y > 1.2) return
      S.obst[i] = S.t + 12
      c.speed *= 0.72; S.crashes++
      emit({ type: 'smash', c, at: [x, q.y, z], i, dir: [c.vx, c.vz] })
    })
  }

  // Бонус игроку: нитро (до трёх), монета, починка (у погони жизнь). extra: выдал свой код (act.give).
  function take(kind, at, i, extra) {
    const c = S.cars[0]
    if (kind === 'boost') c.nitro = Math.min(3, c.nitro + 1)
    if (kind === 'coin') { S.coins++; S.score += 10 }
    if (kind === 'repair' && G.type === 'escape') S.hp = Math.min(G.hits, S.hp + 1)
    emit({ type: 'pickup', c, kind, at, i, extra: !!extra })
  }

  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = won; S.lost = !won; S.phase = 'done'; S.finishT = S.t
    S.score += won ? 500 + Math.max(0, 4 - S.place) * 150 + Math.round((G.type === 'time' ? S.timeLeft : 0) * 10) + (G.type === 'escape' ? S.hp * 100 : 0) : 0
    emit({ type: won ? 'won' : 'lost', why })
  }

  // Место игрока: сколько соперников впереди (финишировавшие раньше впереди всегда). Сетевая гонка: среди
  // людей заезда (field из genre-behind-net.js).
  function rank() {
    if (field) { try { return Math.max(1, field.rank(S.cars[0]) | 0) } catch (err) { console.warn('[behind] net rank', err) } }
    const pl = S.cars[0], list = S.cars.filter((c) => c.role === 'rival')
    let ahead = 0
    for (const c of list) if ((c.finished && (!pl.finished || c.finishT < pl.finishT)) || (!c.finished && !pl.finished && c.p > pl.p)) ahead++
    return ahead + 1
  }
  // Сколько гонщиков в забеге (экран «место/всего», снимок).
  function racers() {
    if (field) { try { return Math.max(1, field.count() | 0) } catch (err) { console.warn('[behind] net count', err) } }
    return S.cars.filter((c) => c.role === 'rival').length + 1
  }

  function progress(c, n) {
    let ds = n.s - c.s
    if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L
    c.p += ds; c.s = n.s; c.off = n.off; c.idx = n.i
  }

  function tick(h, inp) {
    S.t += h
    if (S.phase === 'count') {
      const left = 3 - S.t
      if (Math.ceil(left) < S.count && left > 0) { S.count = Math.ceil(left); emit({ type: 'count', n: S.count }) }
      if (left <= 0) { S.phase = 'race'; S.count = 0; S.raceT0 = S.t; emit({ type: 'go' }) }
    }
    for (const c of S.cars) {
      const input = c.role === 'player' ? inp : ai(c)
      drive(c, input, h)
      const n = track.near(c.x, c.z, c.s)
      progress(c, n)
      walls(c, n)
      const n2 = track.near(c.x, c.z, c.s)
      c.s = n2.s; c.off = n2.off
      vertical(c, h)
      things(c, h)
      if (c.hitCd > 0) c.hitCd -= h
      if (c.role === 'rival' && !c.finished && c.p >= G.laps * L) { c.finished = true; c.finishT = S.t; emit({ type: 'rivalFinish', c }) }
    }
    if (war) war.tick(h, inp)
    bumps()
    if (S.phase !== 'race') return
    const pl = S.cars[0]
    // Круги, отметки, время.
    const lap = Math.max(1, Math.min(G.laps, Math.floor(pl.p / L) + 1))
    if (lap > S.lap) {
      if (S.lap) { S.lastLap = S.t - S.lapT; if (!S.bestLap || S.lastLap < S.bestLap) S.bestLap = S.lastLap }
      S.lapT = S.t; S.lap = lap
      if (lap > 1) emit({ type: 'lap', n: lap, m: G.laps, final: lap === G.laps })
    }
    if (G.type === 'time') {
      const g = Math.floor(pl.p / seg)
      if (g > S.gatesHit && pl.p > 0) { const n = g - S.gatesHit; S.gatesHit = g; if (pl.p < G.laps * L - 1) { S.timeLeft += bonus * n; emit({ type: 'gate', n: g, bonus: bonus * n }) } }
      S.timeLeft -= h
      if (S.timeLeft <= 0) { S.timeLeft = 0; end(false, 'time'); return }
    }
    // Не туда: нос против хода на скорости.
    const q = track.pts[pl.idx], fw = -Math.sin(pl.yaw) * q.tx - Math.cos(pl.yaw) * q.tz
    if (fw < -0.3 && Math.abs(pl.speed) > 4) { pl.wrongT += h; if (pl.wrongT > 1 && S.t > S.wrongCd) { S.wrongCd = S.t + 3; emit({ type: 'wrong' }) } } else pl.wrongT = 0
    const was = S.place
    S.place = rank()
    if (S.place !== was && G.type === 'race') emit({ type: 'place', n: S.place, up: S.place < was })
    if (G.type === 'escape') {
      const near = S.cars.filter((c) => c.role === 'chaser').reduce((m, c) => Math.min(m, pl.p - c.p), 1e9)
      const danger = near < 14
      if (danger && !S.danger) emit({ type: 'chase', gap: near })
      S.danger = danger; S.gap = near
    }
    if (pl.p >= G.laps * L) {
      pl.finished = true; pl.finishT = S.t
      S.place = rank()
      emit({ type: 'finish', place: S.place })
      end(G.type === 'race' ? S.place <= G.place : true, 'finish')
    }
    if (S.t > 900) end(false, 'time')
  }

  // ---------- ИИ соперников, погони и попутных ----------
  function ai(c) {
    const pl = S.cars[0]
    if (c.role === 'traffic' && S.phase !== 'race') return { steer: 0, gas: 0 }
    c.laneT -= 1 / 60
    if (c.laneT <= 0) { c.laneT = 2 + rnd() * 3; if (c.role !== 'chaser') c.lane = (rnd() - 0.5) * half * 0.9 }
    let lane = c.lane
    // Погоня целится в игрока, когда близко; остальные объезжают препятствия.
    if (c.role === 'chaser') { const gap = pl.p - c.p; lane = gap < 30 && gap > -5 ? pl.off : lane }
    // Соперники и поток объезжают мины; погоня летит на игрока и на мины тоже.
    if (war && c.role !== 'chaser') lane = war.dodge(c, lane)
    return steerTo(c, lane, c.role === 'traffic' ? 0.7 : 1)
  }
  function steerTo(c, lane, gasMax) {
    const look = 6 + Math.abs(c.speed) * 0.45
    const q = track.at(c.s + look)
    const tx = q.x + q.rx * lane, tz = q.z + q.rz * lane
    const want = Math.atan2(-(tx - c.x), -(tz - c.z)), e = wrapA(want - c.yaw)
    let kmax = 0
    for (let d = 4; d < 14 + Math.abs(c.speed) * 1.1; d += 3) kmax = Math.max(kmax, track.at(c.s + d).k)
    const safe = kmax > 0.01 ? 2.5 / kmax : 99
    const gas = c.speed > safe * 1.05 ? -0.6 : c.speed > safe * 0.92 ? 0.3 : gasMax
    return { steer: clamp(-e * 2.6, -1, 1), gas }
  }

  function step(dt, inp = {}) {
    if (!S.over || S.cars.length) {
      let left = clamp(dt, 0, 0.1)
      while (left > 1e-6) { const h = Math.min(1 / 60, left); if (!S.over) tick(h, inp); else idle(h); left -= h }
    }
    const out = queue
    queue = []
    return out
  }
  // После финиша машины катятся и останавливаются, соперники едут дальше.
  function idle(h) {
    S.t += h
    for (const c of S.cars) {
      const input = c.role === 'player' ? { steer: 0, gas: 0 } : ai(c)
      drive(c, input, h)
      const n = track.near(c.x, c.z, c.s)
      progress(c, n); walls(c, n); vertical(c, h)
    }
    // Боевая гонка: снаряды после финиша долетают, а не висят в воздухе за экраном итогов (огня уже нет).
    if (war) war.tick(h, null)
  }

  function snapshot() {
    const pl = S.cars[0], r = (v) => Math.round(v * 100) / 100
    const out = {
      mode: 'race', t: r(S.t), phase: S.phase, count: S.count, won: S.won, lost: S.lost, goal: G.type, laps: G.laps, lap: S.lap || 1, place: S.place, racers: racers(),
      timeLeft: r(S.timeLeft), hp: S.hp, coins: S.coins, score: S.score, L: r(L), half,
      p: r(pl.p), s: r(pl.s), off: r(pl.off), x: r(pl.x), z: r(pl.z), y: r(pl.y), yaw: r(pl.yaw), speed: r(pl.speed), air: pl.air, nitro: pl.nitro, boost: r(Math.max(0, pl.boostT)), drift: pl.drift, driftT: r(pl.driftT), slip: r(pl.slip), slide: r(pl.slide),
      cars: S.cars.slice(1).map((c) => [c.role[0], r(c.p), r(c.off), r(c.speed)]),
      items: track.items.map((it, i) => (S.items[i] > S.t ? 0 : 1)), obst: track.obstacles.map((o, i) => (S.obst[i] > S.t ? 0 : 1)),
      balance: { levelTime: r(S.raceT0 ? (S.over ? S.finishT : S.t) - S.raceT0 : 0), place: S.place, crashes: S.crashes, deaths: G.type === 'escape' ? (G.hits - S.hp) : 0, bestLap: r(S.bestLap), win: S.won },
    }
    if (S.war) out.war = war.snap(pl)
    return out
  }

  // Точки проверки: середина гонки, последний круг, у погони ещё «погоня рядом» (бот едет до них).
  const focusNames = ['half', 'last', ...(G.type === 'escape' ? ['danger'] : [])]
  function focus(name, policy) {
    if (!focusNames.includes(name) || typeof policy !== 'function') return false
    reset(opts.seed || 1)
    const until = name === 'half' ? (G.laps * L) / 2 : name === 'last' ? (G.laps - 1) * L + 2 : Infinity
    for (let k = 0; k < 60 * 400 && !S.over; k++) {
      const pl = S.cars[0]
      if (pl.p >= until) break
      if (name === 'danger' && S.phase === 'race' && S.t > 6) {
        // Погоня вплотную: ставим её за игроком.
        S.cars.filter((c) => c.role === 'chaser').forEach((c, i) => { put(c, pl.p - 9 - i * 6, pl.off + (i ? 2 : -2)); c.speed = pl.speed; c.vx = pl.vx; c.vz = pl.vz; c.s = track.wrapS(c.p) })
        break
      }
      tick(1 / 60, policy(snapshot(), sim) || {})
    }
    queue = []
    return !S.over
  }

  // Для своего кода (genre-behind-extend.js).
  const KINDS = ['boost', 'coin', 'repair']
  const ext = {
    give: (kind) => { if (war && war.give(kind)) return true; if (!KINDS.includes(kind) || S.over) return false; const c = S.cars[0]; take(kind, [c.x, c.y + 1, c.z], -1, true); return true },
    // Бонус на полотне у точки (x, z) или впереди игрока на 30 м.
    put(kind, x, z) {
      if (!KINDS.includes(kind)) return null
      if (x === undefined) { const q = track.at(S.cars[0].s + 30); x = q.x; z = q.z }
      const n = track.near(x, z, null), q = track.at(n.s), off = clamp(n.off, -half + 1, half - 1)
      const it = { id: S.extra.length + 1, kind, x: q.x + q.rx * off, y: q.y, z: q.z + q.rz * off, on: true }
      S.extra.push(it)
      return it
    },
    boost(sec) { const c = S.cars[0]; if (S.phase !== 'race' || S.over) return false; c.boostT = Math.max(c.boostT, sec); emit({ type: 'boost', c, by: 'extra' }); return true },
    speed(k) { S.cars[0].top = CAR.top * k; return k },
    // Урон: у погони минус жизни (ноль: поражение), иначе удар: машина теряет скорость.
    damage(n) {
      const c = S.cars[0]
      if (S.over) return false
      if (G.type === 'escape') { S.hp = Math.max(0, S.hp - n); emit({ type: 'caughtHit', c, by: null, hp: S.hp, extra: true }); if (S.hp <= 0) end(false, 'extra'); return true }
      c.speed *= 0.55; S.crashes++
      emit({ type: 'wall', c, hit: 10, side: 0, extra: true })
      return true
    },
    heal(n) { if (G.type !== 'escape' || S.over) return false; S.hp = Math.min(G.hits, S.hp + n); return true },
    win: () => { if (S.over) return false; end(true, 'extra'); return true },
    lose: () => { if (S.over) return false; end(false, 'extra'); return true },
  }
  const setField = (f) => { field = f && typeof f.rank === 'function' && typeof f.count === 'function' ? f : null }
  const sim = { get S() { return S }, track, reset, step, snapshot, focus, focusNames, rank, racers, setField, steerTo, time0, bonus, seg, ext, war, get player() { return S.cars[0] } }
  reset(opts.seed || 1)
  return sim
}
