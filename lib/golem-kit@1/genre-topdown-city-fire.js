/*
 * genre-topdown-city-fire.js: пожары и пожарная машина города (genre-topdown-city.js) без three и DOM.
 * Дима 01.12: грузовик и пожарная в потоке (редко), пожарная выезжает на пожары.
 *
 *   const F = makeFire(core)       // core: { c, K (геттер), S(), R, emit, traffic, spawnTraffic, dist, hero }
 *   F.reset()
 *   F.start(car)                   // машина загорелась: пожар в её точке (остов потом тлеет, пока не потушат)
 *   F.step(dt)                     // раз в шаг: пожарная едет к ближнему пожару; нет её в городе — выезжает новая вдали
 *   F.drive(car, dt)               // шаг пожарной (ctl 'fire'): по улицам к огню с сиреной, у огня стоит и тушит 5 с
 *   F.left(car)                    // пожарную угнал герой: пожар ждёт другую
 * Пожар { x, z, car, t, out, truck }; потушен (out) или догорел сам за BURN_OUT с: остов перестаёт тлеть (car.smolder).
 * Пожарная: машина вида lorry с model 'firetruck'; потушила — стоит на месте (car.doneT) и исчезает вдали от героя.
 */
import { steer } from './genre-topdown-city-cars.js'
import { driveGo } from './genre-topdown-city-plan.js'

export const BURN_OUT = 45, SPRAY = 5
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

export function makeFire(core) {
  const { c, emit } = core
  let fires = [], callT = 0
  const trucks = () => core.K.cars.filter((o) => o.model === 'firetruck' && !o.dead)
  function reset() { fires = []; callT = 0 }
  function start(car) {
    if (fires.some((f) => f.car === car)) return
    fires.push({ x: car.x, z: car.z, car, t: core.S().t, out: false, truck: null })
    car.smolder = true
  }
  function put(f) {
    f.out = true
    if (f.car) f.car.smolder = false
    if (f.truck && f.truck.goal === f) f.truck.goal = null
  }
  function step(dt) {
    const t = core.S().t
    for (const f of fires) {
      if (f.out) continue
      if (f.car && !f.car.dead && !(f.car.burn > 0)) { put(f); continue } // потушили до взрыва (гараж) или увезли
      if (f.car) { f.x = f.car.x; f.z = f.car.z }
      if (t - f.t > BURN_OUT) put(f)
    }
    fires = fires.filter((f) => !f.out || t - f.t < 2)
    if ((callT -= dt) > 0) return
    callT = 1.2
    const f = fires.find((q) => !q.out && !q.truck)
    if (!f) return
    let truck = trucks().filter((o) => o.ctl === 'ai').sort((a, b) => core.dist(a, f) - core.dist(b, f))[0]
    // Пожарной в городе нет: выезжает вдали от героя (не больше одной на город).
    if (!truck && !trucks().length) { truck = core.spawnTraffic(35, false, 'firetruck') }
    if (!truck) return
    core.traffic.release(truck)
    truck.ctl = 'fire'; truck.goal = f; truck.spray = 0; truck.honk = 0; truck.stuck = 0
    f.truck = truck
    emit('fireCall', { car: truck.id, x: f.x, z: f.z })
  }
  function drive(car, dt) {
    const f = car.goal
    if (!f || f.out) { car.ctl = 'parked'; car.doneT = core.S().t; car.goal = null; car.siren = false; steer(car, dt, car.a, 0, true); return }
    const d = Math.hypot(f.x - car.x, f.z - car.z)
    car.siren = true
    if ((car.honk -= dt) <= 0) { car.honk = 2.2; emit('siren', { x: car.x, z: car.z, car: car.id }) }
    // У огня: стоит и тушит.
    if (d < 9.5) {
      steer(car, dt, car.a, 0, true)
      if (Math.abs(car.v) < 2 && (car.spray += dt) > SPRAY) { put(f); emit('fireOut', { x: f.x, z: f.z, car: car.id }) }
      return
    }
    const g = d < 22 ? [f.x, f.z] : driveGo(c, car.x, car.z, car.a, f.x, f.z), ta = Math.atan2(g[1] - car.z, g[0] - car.x)
    let vt = 11
    if (Math.abs(wrap(ta - car.a)) > 0.7) vt = 5.5
    if (d < 22) vt = Math.min(vt, 3 + d * 0.3)
    const o = core.traffic.ahead(car, core.K.cars, 10)
    if (o && o.d < 7) vt = Math.min(vt, Math.max(0, o.d - 2.2) * 1.4 + o.v)
    steer(car, dt, ta, vt > 0.3 ? 1 : 0, vt <= 0.3, vt)
    // Заперли надолго: пожар догорает без неё, она встаёт.
    car.stuck = Math.abs(car.v) < 0.5 ? car.stuck + dt : 0
    if (car.stuck > 12) { f.truck = null; car.goal = null }
  }
  function left(car) { if (car.goal) { car.goal.truck = null; car.goal = null } car.siren = false }
  return { reset, start, step, drive, left, get fires() { return fires } }
}
