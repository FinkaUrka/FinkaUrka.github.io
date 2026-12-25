/*
 * genre-topdown-city-drive.js: машина героя в городе (genre-topdown-city.js) без three и DOM: руль, газ, тормоз,
 * задний ход и ручник как у машины (Дима 01.12 вечер: «задом сдать нельзя, колёса хрен пойми куда крутятся»).
 * Поток, погоня и пожарная ездят по-прежнему (steer в genre-topdown-city-cars.js), здесь только руки игрока.
 *
 *   pedals(car, dt, { gas, back, turn, hand })  // gas 0..1 газ; back 0..1 тормоз, а встав — задний ход прямо;
 *                                                // turn −1..1 руль (+ вправо: курс a растёт); hand: ручник
 *   aimDrive(car, dt, ta, m, hand)               // вид сверху: «куда показываю, туда еду» (курс ta, сила стика m);
 *                                                // стик против носа на малой скорости — задний ход (корма к стику),
 *                                                // на скорости — тормоз
 *   carPedals(sx, sy, o)                         // стик и кнопки камеры «из-за спины» -> { gas, back, turn }
 *
 * Руль: передние колёса car.wheel (рад, + вправо) доворачиваются к нужному с конечной скоростью, полный угол на месте
 * и меньше на скорости; машина поворачивает на v·tg(руль)/база — на месте не крутится, на заднем ходу нос идёт в
 * другую сторону, как у настоящей. Сцепление героя ниже, чем у потока (снос и инерция видны), ручник на скорости
 * отпускает задние колёса: занос, следы и визг (car.skid 0..1 — колёса скребут асфальт без сноса: юз, пробуксовка).
 */
import { move } from './genre-topdown-city-phys.js'

export const DRIVE = {
  // Разгон на месте (м/с²), слабеет к пределу; тормоз; накат (постоянная часть и от квадрата скорости).
  accel: 8.5, brake: 15, coast: 0.9, drag: 0.008,
  // Задний ход: предел и разгон; ниже stop м/с тормоз включает задний ход (и газ — передний).
  rev: 6.5, revAccel: 5, stop: 0.6,
  // Руль: полный угол на месте (улицы узкие, 7 м: разворот почти на месте), вдвое меньше на lockV м/с (плавно: на
  // малой скорости почти полный); скорость руля к нужному и к середине (рад/с).
  lock: 0.72, lockV: 12, steerRate: 2.8, steerBack: 4.2,
  // База (между осями) — доля полудлины hl (у легковой 2,7 м); сцепление героя — доля сцепления вида машины (genre-topdown-city-phys).
  base: 1.15, grip: 0.68,
  // Ручник: замедление прямо (колёса юзом) и в заносе с рулём (машина скользит дальше, задние колёса отпущены),
  // раскрутка кузова (рад/с² на 10 м/с и быстрее; гасит genre-topdown-city-phys), с какой скорости занос.
  hand: { decel: 11, slideDecel: 2.5, spin: 6.5, slideV: 4 },
}
const D = DRIVE
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
// move(): сцепление = grip · (1 − 0,68 · slide). Своё сцепление героя (доля k) в этих единицах.
const slideFor = (k) => clamp((1 - k) / 0.68, 0, 1)

// Предел руля на скорости v (рад).
export const lockAt = (v) => D.lock / (1 + (v / D.lockV) ** 2)

export function pedals(car, dt, p = {}) {
  const gas = clamp(p.gas || 0, 0, 1), back = clamp(p.back || 0, 0, 1), hand = !!p.hand
  // Передача: тормоз почти на месте включает задний ход, газ почти на месте — передний.
  if (back > 0.05 && !(gas > 0.05) && car.v <= D.stop) car.rev = true
  if (gas > 0.05 && car.v >= -D.stop) car.rev = false
  // push: мотор (до предела lim), stop: тормоз, накат, ручник — к нулю, не дальше.
  let push = 0, stop = 0, skid = 0, lim = 0, held = false
  if (car.rev) {
    if (back > 0.05) { held = true; lim = -D.rev * back; if (car.v > lim) push = -D.revAccel * back }
    if (gas > 0.05) stop = D.brake * gas
  } else {
    if (gas > 0.05) { held = true; lim = car.vmax; if (car.v < lim) push = D.accel * gas * (1 - 0.85 * clamp(car.v / car.vmax, 0, 1) ** 2) }
    if (back > 0.05) stop = D.brake * back
  }
  if (!held && !stop) stop = D.coast + D.drag * car.v * car.v
  const sp = Math.hypot(car.v, car.s || 0), fast = sp > D.hand.slideV, drift = hand && fast && Math.abs(p.turn || 0) > 0.5 && Math.abs(car.wheel || 0) > 0.03
  if (hand) { stop += drift ? D.hand.slideDecel : D.hand.decel; push = 0; if (fast) skid = 1 }
  // Сильный тормоз на скорости — юз (следы, визг); резкий разгон с места — пробуксовка.
  if (!hand && back > 0.7 && !car.rev && car.v > 8) skid = 0.6
  if (gas > 0.9 && !car.rev && car.v > 0.5 && car.v < 4) skid = Math.max(skid, 0.35)
  car.skid = skid
  if (push) car.v = push > 0 ? Math.min(lim, car.v + push * dt) : Math.max(lim, car.v + push * dt)
  if (stop) { const s = Math.abs(car.v) - stop * dt; car.v = s > 0 ? Math.sign(car.v) * s : 0 }
  // Руль: к нужному с конечной скоростью, назад к середине быстрее.
  const want = clamp(p.turn || 0, -1, 1) * lockAt(car.v), w0 = car.wheel || 0
  const rate = Math.abs(want) < Math.abs(w0) || want * w0 < 0 ? D.steerBack : D.steerRate
  car.wheel = w0 + clamp(want - w0, -rate * dt, rate * dt)
  // Поворот: v · tg(руль) / база. Ручник с рулём больше чем вполовину на скорости (чуть подрулить на ручнике — просто тормоз): задние колёса скользят — кузов раскручивается
  // (вращение w, после ручника гаснет само), сцепление вбок низкое: машина идёт боком.
  const yaw = car.v * Math.tan(car.wheel) / (car.hl * D.base)
  if (drift) car.w = clamp((car.w || 0) + Math.sign(car.wheel) * (car.v < 0 ? -1 : 1) * D.hand.spin * Math.min(1, sp / 10) * dt, -3, 3)
  move(car, dt, yaw, hand && fast ? 1 : slideFor(D.grip))
}

export function aimDrive(car, dt, ta, m, hand) {
  if (!(m > 0.2)) return pedals(car, dt, { hand })
  const e = wrap(ta - car.a), ae = Math.abs(e)
  // Стик против носа, машина почти стоит (или уже сдаёт): задний ход, руль ведёт корму к стику (не разворот).
  if (car.rev ? ae > 1.9 : ae > 2.05 && car.v < 2.5) return pedals(car, dt, { back: m, turn: clamp(-wrap(e - Math.PI) * 2.2, -1, 1), hand })
  // Стик против носа на скорости: тормоз.
  if (ae > 2.05) return pedals(car, dt, { back: m, hand })
  return pedals(car, dt, { gas: m * (ae > 1.1 ? 0.6 : 1), turn: clamp(e * 2.2, -1, 1), hand })
}

// Камера «из-за спины»: стик и WASD (экран: x вправо, y вниз; по диагонали клавиш тоже полный газ и руль), кнопки
// газа и тормоза (o.gas, o.back, 0..1) и стрелки руля (o.turn) -> педали.
export function carPedals(sx, sy, o = {}) {
  const k = Math.SQRT2
  return {
    gas: Math.max(clamp(-sy * k, 0, 1), o.gas ? 1 : 0),
    back: Math.max(clamp(sy * k, 0, 1), o.back ? 1 : 0),
    turn: clamp(sx * k + (o.turn || 0), -1, 1),
  }
}
