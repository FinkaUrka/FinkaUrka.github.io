/*
 * genre-topdown-city-phys.js: физика машин города (genre-topdown-city-cars.js) без three и DOM, без внешних движков.
 * Дима 01.12: «у машин нет физики» — теперь у машины кроме скорости вдоль курса v есть снос вбок s и вращение w.
 *
 *   move(car, dt, yaw, slide)   // курс + поворот, скорость по миру сохраняется (инерция), сцепление гасит снос;
 *                               // slide 0..1: ручник (сцепление ниже, занос); на скорости в крутом повороте
 *                               // сцепления не хватает — машину сносит
 *   wallHit(car, k, px, pz)     // удар о неподвижное кругом k (-1 зад, 0 середина, 1 перед): импульс с отскоком,
 *                               // трение вдоль стены, разворот от удара углом; -> скорость удара по нормали
 *   carHit(a, b, cx, cz, nx, nz, min) // удар двух машин в точке (cx, cz) по нормали от a к b: импульс по массам,
 *                               // вращение обеим; -> скорость сближения (сближение не больше min: без импульса)
 *   speedOf(car)                // модуль скорости по миру
 * Масса: вид машины (CAR_KINDS mass), стоящая на ручнике и остов тяжелее. Всё дёшево: несколько умножений на машину.
 */
// Сцепление шин, м/с² (поворот на скорости 9 м/с и выше требует больше: снос), гашение вращения, отскок.
export const GRIP = 24, SPIN_DAMP = 2.6, BOUNCE = 0.22, HERO_BOUNCE = 0.42, WALL_FRICTION = 0.35
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

export const speedOf = (car) => Math.hypot(car.v, car.s || 0)
// Масса и момент инерции (прямоугольник hl × hw).
function massOf(car) {
  const m = car.mass || 1
  return car.dead ? m * 2.5 : car.ctl === 'parked' && !car.v ? m * 1.6 : m
}
const inertia = (car, m) => m * (car.hl * car.hl + car.hw * car.hw) / 3

export function move(car, dt, yaw, slide = 0) {
  const s0 = car.s || 0, w0 = car.w || 0
  const da = (yaw + w0) * dt
  car.a = wrap(car.a + da)
  // Поворот кузова не поворачивает скорость: она переходит в снос, сцепление его гасит.
  if (da) {
    const c = Math.cos(da), sn = Math.sin(da), v = car.v
    car.v = v * c + s0 * sn
    car.s = -v * sn + s0 * c
  } else car.s = s0
  const grip = (car.grip || GRIP) * (1 - 0.68 * clamp(slide, 0, 1))
  const s = car.s, as = Math.abs(s)
  if (as > 1e-4) {
    car.s = as <= grip * dt ? 0 : s - Math.sign(s) * grip * dt
    // Занос тормозит и вдоль: шины скребут.
    if (as > 2) car.v *= 1 - Math.min(0.5, 0.045 * as * dt)
  }
  car.slip = Math.abs(car.s)
  car.w = w0 * Math.exp(-SPIN_DAMP * dt * (car.ctl === 'parked' || car.stun > 0 ? 1.6 : 1))
  if (Math.abs(car.w) < 0.01) car.w = 0
  const fx = Math.cos(car.a), fz = Math.sin(car.a)
  car.x += (fx * car.v - fz * car.s) * dt
  car.z += (fz * car.v + fx * car.s) * dt
}

// Скорость точки машины по миру (с вращением): rx, rz от центра.
function pointVel(car, rx, rz, out) {
  const fx = Math.cos(car.a), fz = Math.sin(car.a), s = car.s || 0, w = car.w || 0
  out[0] = fx * car.v - fz * s - w * rz
  out[1] = fz * car.v + fx * s + w * rx
  return out
}
// Мировой импульс (jx, jz) в точке (rx, rz) от центра: скорость, снос и вращение (вращение от импульса (tx, tz), если
// он задан: у стены крутит только удар, не трение — иначе трение гасит разворот от удара углом).
function push(car, jx, jz, rx, rz, m, I, tx = jx, tz = jz) {
  const fx = Math.cos(car.a), fz = Math.sin(car.a)
  const vx = fx * car.v - fz * (car.s || 0) + jx / m, vz = fz * car.v + fx * (car.s || 0) + jz / m
  car.v = vx * fx + vz * fz
  car.s = -vx * fz + vz * fx
  car.w = clamp((car.w || 0) + (rx * tz - rz * tx) / I, -6, 6)
}

const V = [0, 0], U = [0, 0]
export function wallHit(car, k, px, pz) {
  const l = Math.hypot(px, pz)
  if (!l) return 0
  car.x += px; car.z += pz
  const nx = px / l, nz = pz / l, fx = Math.cos(car.a), fz = Math.sin(car.a)
  const rx = fx * car.d * k - nx * car.r, rz = fz * car.d * k - nz * car.r
  pointVel(car, rx, rz, V)
  const vn = V[0] * nx + V[1] * nz
  if (vn >= -0.3) return 0
  const m = massOf(car), I = inertia(car, m), rn = rx * nz - rz * nx
  // Машина героя отскакивает от стены заметнее (Дима 01.12: «как была, так и осталась»).
  const j = -(1 + (car.ctl === 'hero' ? HERO_BOUNCE : BOUNCE)) * vn / (1 / m + rn * rn / I)
  // Трение вдоль стены: часть скорости вдоль, не больше, чем даёт удар.
  const tx = V[0] - vn * nx, tz = V[1] - vn * nz, tl = Math.hypot(tx, tz)
  const jt = tl > 1e-3 ? Math.min(WALL_FRICTION * j, tl * m * 0.5) / tl : 0
  push(car, nx * j - tx * jt, nz * j - tz * jt, rx, rz, m, I, nx * j * 0.6, nz * j * 0.6)
  return -vn
}

export function carHit(a, b, cx, cz, nx, nz, min = 0.3) {
  const rax = cx - a.x, raz = cz - a.z, rbx = cx - b.x, rbz = cz - b.z
  pointVel(a, rax, raz, V); pointVel(b, rbx, rbz, U)
  const close = (V[0] - U[0]) * nx + (V[1] - U[1]) * nz
  if (close <= min) return close
  const ma = massOf(a), mb = massOf(b), Ia = inertia(a, ma), Ib = inertia(b, mb)
  const ra = rax * nz - raz * nx, rb = rbx * nz - rbz * nx
  const j = (1 + BOUNCE) * close / (1 / ma + 1 / mb + ra * ra / Ia + rb * rb / Ib)
  push(a, -nx * j, -nz * j, rax, raz, ma, Ia)
  push(b, nx * j, nz * j, rbx, rbz, mb, Ib)
  return close
}
