/*
 * genre-ballcar.js: аркадная машина (приём «машина-шар» картинговых аркад) без three и DOM: подскок кнопкой, занос с
 * подскоком, полёт с трамплина, кузов поворачивается в воздухе, рывок после долгого заноса. Ход по земле считает
 * своя модель движка (genre-topdown-city-drive.js), здесь только высота, воздух и занос.
 *
 *   arcadeStep(car, dt, o, drive, ground)
 *     o: { hold (кнопка подскока держится), turn (−1..1 руль игрока), burn, emit(type, data) }
 *     drive(turn, hand): ход по земле своей моделью (turn — руль поверх игрока в заносе или null, hand — ручник)
 *     ground: опора с groundAt(x, z, top) (look3d-collide.js: трамплины) или null (ровная земля на 0)
 *
 * Как у машины-шара: нажал — машина подпрыгивает (ход по миру сохраняется, в воздухе руль крутит только кузов, и
 * после посадки боком шины ловят снос); держит кнопку и руль при посадке — занос в эту сторону: нос доворачивает
 * сверх руля, сцепление ниже, кузов виден повёрнутым (car.look); отпустил после ARCADE.drift.boostAfter с — рывок.
 * Держит кнопку без руля — ручник, как раньше. Трамплин: высота по лучу вниз, с гребня машина уходит в полёт со
 * своей вертикальной скоростью. Поля машины: y, vy, vyG, air, airT, drift (−1, 0, 1), driftT, look, boostT.
 */
import { GRIP } from './genre-topdown-city-phys.js'

export const ARCADE = {
  // Подскок (м/с вверх), тяжесть, поворот кузова в воздухе (рад/с на полный руль), отрыв с гребня (м/с вверх).
  hop: 4.4, grav: 22, airSpin: 2.2, launch: 1.4,
  // Выше этой ступени колёса не въезжают (м): упор.
  step: 0.35,
  // Занос: доворот носа (рад/с), доля сцепления, с какой скорости, руль поверх игрока, рывок (через сколько с, сколько м/с, предел к vmax).
  drift: { yaw: 1.05, grip: 0.42, min: 5, push: 0.62, boostAfter: 0.8, boost: 3.6, cap: 1.25 },
  // Кузов в заносе повёрнут на эту долю (рад на полный занос), как в примере (0,4).
  look: 0.4,
}
const A = ARCADE
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function arcadeStep(car, dt, o, drive, ground) {
  if (car.y === undefined) { car.y = 0; car.vy = 0; car.vyG = 0; car.air = false; car.airT = 0; car.drift = 0; car.driftT = 0; car.look = 0; car.holdWas = false }
  const emit = o.emit || (() => {}), turn = clamp(o.turn || 0, -1, 1), hold = !!o.hold
  const press = hold && !car.holdWas
  car.holdWas = hold
  const floor = (x, z) => (ground && ground.ready !== false ? Math.max(0, ground.groundAt(x, z, car.y + 1.4)) : 0)
  if (!car.air && press && !(o.burn > 0)) {
    car.air = true; car.vy = A.hop + Math.max(0, car.vyG); car.airT = 0
    emit('hop', { car: car.id, x: car.x, z: car.z })
  }
  if (car.air) {
    // Ход по миру не меняется, руль крутит кузов: скорость переходит в снос, после посадки его гасят шины.
    const fx = Math.cos(car.a), fz = Math.sin(car.a), s = car.s || 0
    const wx = fx * car.v - fz * s, wz = fz * car.v + fx * s
    car.a += turn * A.airSpin * dt
    const cx = Math.cos(car.a), cz = Math.sin(car.a)
    car.v = wx * cx + wz * cz; car.s = -wx * cz + wz * cx
    car.x += wx * dt; car.z += wz * dt
    car.vy -= A.grav * dt; car.y += car.vy * dt; car.airT += dt
    const g = floor(car.x, car.z)
    if (car.y <= g) {
      const hit = -car.vy
      car.y = g; car.vy = 0; car.vyG = 0; car.air = false
      emit('land', { car: car.id, hit, air: car.airT, x: car.x, z: car.z })
      // Посадка с кнопкой и рулём: занос в сторону руля.
      if (hold && Math.abs(turn) > 0.3 && Math.abs(car.v) > A.drift.min) { car.drift = Math.sign(turn); car.driftT = 0; emit('drift', { car: car.id, dir: car.drift }) }
      car.airT = 0
    }
  } else {
    if (car.drift && (!hold || Math.abs(car.v) < A.drift.min * 0.6)) {
      if (car.driftT > A.drift.boostAfter && car.v > 0) {
        car.v = Math.min(car.v + A.drift.boost, (car.vmax || 20) * A.drift.cap); car.boostT = 0.6
        emit('boost', { car: car.id, t: car.driftT })
      }
      car.drift = 0
    }
    const grip0 = car.grip, px = car.x, pz = car.z
    if (car.drift) car.grip = (grip0 || GRIP) * A.drift.grip
    drive(car.drift ? clamp(turn * (1 - A.drift.push) + car.drift * A.drift.push, -1, 1) : null, hold && !car.drift)
    if (car.drift) { car.a += car.drift * A.drift.yaw * Math.min(1, Math.abs(car.v) / 10) * dt; car.driftT += dt; car.grip = grip0 }
    // Высота по опоре: трамплин поднимает, с гребня машина уходит в полёт со своей вертикальной скоростью.
    const y0 = car.y
    let g = floor(car.x, car.z)
    // Ступень выше A.step (задний край трамплина, бок у верха): упор, как в стену.
    if (g > y0 + A.step) {
      car.x = px; car.z = pz; car.v *= -0.25; car.s = (car.s || 0) * 0.3
      emit('bump', { car: car.id, x: car.x, z: car.z, k: Math.abs(car.v) * 4 })
      g = floor(px, pz)
    }
    const ball = y0 + car.vyG * dt - 0.5 * A.grav * dt * dt
    if (g < ball - 0.04 && car.vyG > A.launch) { car.air = true; car.airT = 0; car.vy = car.vyG; car.y = ball; emit('jump', { car: car.id, x: car.x, z: car.z }) }
    else { car.vyG = (g - y0) / Math.max(dt, 1e-4); car.y = g }
  }
  if (car.boostT > 0) car.boostT -= dt
  car.look += ((car.drift || 0) * A.look - (car.look || 0)) * Math.min(1, dt * 10)
  return car.air
}
