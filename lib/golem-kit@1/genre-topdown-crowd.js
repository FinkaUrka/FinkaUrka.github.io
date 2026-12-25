/*
 * genre-topdown-crowd.js: толпа в бою вида сверху (genre-topdown-sim.js) поверх genre-steer.js. Без three и DOM.
 *
 *   const horde = makeHorde(C)       // C: ядро боя, см. ниже
 *   horde.fill(list)                 // тела в сетку соседей (номер тела = номер в списке врагов)
 *   horde.seats(dt)                  // раз в 0,25 с раздаёт места вокруг героев
 *   horde.move(e, tg, d, dx, dz, wp, mx, mz, want, dt) -> [wx, wz]   // желаемая скорость врага на шаг
 *   horde.pairs(fn)                  // пары рядом для расталкивания после хода
 *
 * Ближний бой, что идёт к герою напрямую и уже рядом, занимает одно из восьми мест вокруг него (в сети у
 * каждого героя своё кольцо) и окружает; кому места не хватило, ждёт рядами на внешних кольцах и идёт по
 * своему шагом. На ходу враг обходит соседей заранее (босс идёт прямо, его обходят). Застрял: крупный разносит
 * бочку рядом, остальные шагают вбок. Стрелки, взрывники и те, кто бьёт объект цели, мест не занимают.
 *
 * C: { S (текущее состояние боя, геттер), LAY (план арены), walls, clear(ax, az, bx, bz, pad), heroFor(e),
 *      down(h), boomBarrel(b, delay), heroR }. Места и сетка живут у хозяина сети: в снимки не идут.
 */
import { ROLE_STATS } from './genre-topdown-theme.js'
import { makeCrowd, makeRing, ringPoint, ringRadius, waitRings, swerve, AVOID_DT } from './genre-steer.js'

// Ближний бой ближе ENGAGE занимает одно из SEATS мест по кругу; без места ждёт на кольце WAIT (числа подобраны
// по победам бота на 12 зёрнах: 216 из 216 против 214 до мест).
const SEATS = 8, ENGAGE = 7.5, WAIT = 3.4, SEAT_ROLE = { melee: 1, runner: 1, tank: 1 }
// Поля врага для толпы (в enemyOf): номер в сетке, память обхода, место, застревание.
export const hordeFields = (uid) => ({ ci: -1, av: 0, as: 1, avT: (uid % 3) / 60, slot: -1, seat: null, seatN: 0, sa: 0, sd: 0, sw: 0, rho: 0, wr: 0, stuckT: 0, dodge: 0, dodgeS: 1 })

export function makeHorde(C) {
  const LAY = C.LAY, W = LAY.w, D = LAY.d
  const crowd = makeCrowd(), rings = new WeakMap(), seatOpen = new Uint8Array(SEATS), seated = [], SP = [0, 0], AV = [0, 0, 0, 1]
  let seatT = 0, seatN = 0
  const ringOf = (h) => { let r = rings.get(h); if (!r) { r = makeRing(SEATS); rings.set(h, r) } return r }

  // Тяжёлых (босс, громила) обходят шире.
  function fill(list) {
    crowd.begin()
    for (const e of list) e.ci = crowd.add(e.x, e.z, e.vx, e.vz, e.r, e.boss || e.role === 'tank' ? 1.6 : 1)
  }
  // Места вокруг героев (раз в 0,25 с): ближний бой, что идёт к герою напрямую (не в обход стены) и уже рядом.
  // Место в стене, укрытии, объекте цели или за краем арены закрыто.
  function seats(dt) {
    if ((seatT -= dt) > 0) return
    seatT = 0.25; seatN++
    const S = C.S, O = S.obj
    for (const H of S.heroes) {
      seated.length = 0
      if (!C.down(H)) for (const e of S.enemies) {
        if (e.boss || !SEAT_ROLE[e.role] || e.idle || e.hp <= 0 || e.wp || e.st === 'charge' || e.st === 'aim' || e.st === 'stun') continue
        if ((O && O.hp > 0 && e.tg === O) || C.heroFor(e) !== H) continue
        const dx = e.x - H.x, dz = e.z - H.z, d = Math.hypot(dx, dz)
        if (d > ENGAGE) continue
        const q = ringRadius(e.r, C.heroR, ROLE_STATS[e.role].reach * (e.mini ? 1.5 : 1), SEATS)
        e.sa = Math.atan2(dz, dx); e.sd = d; e.sw = q.hw; e.rho = q.rho; e.seat = H; e.seatN = seatN
        seated.push(e)
      }
      if (!seated.length) continue
      const ring = ringOf(H)
      for (let k = 0; k < SEATS; k++) {
        const a = ring.angle(k), x = H.x + Math.cos(a) * 1.3, z = H.z + Math.sin(a) * 1.3
        seatOpen[k] = Math.abs(x) < W - 0.4 && Math.abs(z) < D - 0.4 && LAY.covers.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 0.3) && (!C.walls || C.clear(H.x, H.z, x, z, 0.3))
          && !(O && O.hp > 0 && Math.hypot(x - O.x, z - O.z) < O.r + 0.4) ? 1 : 0
      }
      ring.assign(seated, seatOpen, 3)
      waitRings(seated, WAIT)
    }
    for (const e of S.enemies) if (e.seatN !== seatN) { e.seat = null; e.slot = -1 }
  }
  // Желаемая скорость врага e на шаг. Бой решил: цель tg в d метрах (dx, dz к ней), путь в обход стены wp,
  // направление хода (mx, mz) и доля скорости want. Здесь: своё место у героя, выход из затора, обход соседей.
  function move(e, tg, d, dx, dz, wp, mx, mz, want, dt) {
    // Своё место у героя: к месту на кольце (дугой, если оно по другую сторону); без места: по внешнему кольцу шагом.
    if (e.seat === tg && !wp && (e.st === 'move' || e.st === 'rest')) {
      const sa = Math.atan2(-dz, -dx)
      let px, pz
      if (e.slot >= 0) { ringPoint(sa, d, ringOf(tg).angle(e.slot), e.rho, SP); px = tg.x + SP[0] - e.x; pz = tg.z + SP[1] - e.z }
      else { const a = sa + (e.lane < 0 ? -0.3 : 0.3), rw = e.wr || WAIT + e.r; px = tg.x + Math.cos(a) * rw - e.x; pz = tg.z + Math.sin(a) * rw - e.z }
      const pl = Math.hypot(px, pz)
      if (pl < 0.12) want = 0
      else { mx = px / pl; mz = pz / pl; want *= e.slot >= 0 ? Math.min(1, 0.35 + pl / 0.8) : d > (e.wr || WAIT + e.r) + 1.5 ? 1 : 0.45 }
    }
    // Застрял: идёт в полную силу, а за секунду с места не сдвинулся. Крупный (громила: проход между стеной и
    // бочкой ему узок, сетка обхода считана на обычного) бочку рядом разносит; иначе полсекунды вбок, стороны по очереди.
    if (want > 0.5 && e.st === 'move') {
      if ((e.stuckT = (e.stuckT || 0) + dt) >= 1) {
        if (Math.hypot(e.x - e.sx, e.z - e.sz) < 0.25) {
          const b = e.r > 0.6 ? C.S.barrels.find((q) => q.alive && Math.hypot(q.x - e.x, q.z - e.z) < 0.7 + e.r) : null
          if (b) C.boomBarrel(b, 0.3); else { e.dodge = 0.5; e.dodgeS = e.dodgeS > 0 ? -1 : 1 }
        }
        e.stuckT = 0; e.sx = e.x; e.sz = e.z
      }
    } else { e.stuckT = 0; e.sx = e.x; e.sz = e.z }
    if (e.dodge > 0) { e.dodge -= dt; const nx = -mz * e.dodgeS; mz = mx * e.dodgeS; mx = nx }
    const sp = e.speed * want
    AV[0] = mx * sp; AV[1] = mz * sp
    // Обход соседей заранее (босс идёт прямо, его обходят): пересчёт раз в AVOID_DT с, между ними прежняя поправка.
    if (!e.boss && want) {
      if ((e.avT = (e.avT || 0) - dt) <= 0) { e.avT = AVOID_DT; crowd.avoid(e.ci, AV[0], AV[1], AV, e.av); e.av = AV[2]; e.as = AV[3] } else swerve(AV[0], AV[1], e.av, e.as, AV)
    }
    return AV
  }
  return { fill, seats, move, pairs: (fn) => crowd.pairs(fn), reset() { seatT = 0 } }
}
