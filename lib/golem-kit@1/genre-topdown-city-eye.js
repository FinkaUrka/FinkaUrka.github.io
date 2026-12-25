/*
 * genre-topdown-city-eye.js: камера «из-за спины» города (тема camera: 'behind', Дима 28.11.2026: живая улица с
 * уровня глаз) без three и DOM: тесты гоняют на голом node. Вид в сцене: genre-topdown-city-eyecam.js.
 *
 *   const rig = makeEyeRig({ solid, touch })   // solid(x, z): точка внутри дома (камера к герою не ныряет в стену)
 *   rig.reset(x, z, a)                          // новый забег: камера за героем, взгляд по курсу a (угол мира)
 *   rig.look(dx, dy)                            // мышь или палец: пиксели поворота
 *   rig.update(dt, { x, z, car, mx, mz })       // car: { a, v } или null; (mx, mz): куда идёт герой (мир)
 *   rig.stick(ax, ay, out)                      // стик или WASD (экран) -> направление в мире относительно камеры
 *   rig.cam, rig.at                             // положение камеры и точка взгляда { x, y, z }
 *
 * Угол yaw как у genre-camera.js: камера стоит от цели в стороне (sin yaw, cos yaw), смотрит в (-sin yaw, -cos yaw).
 * Пешком: стик «вверх» уводит героя туда, куда смотрит камера, вбок шаг вбок. Мышь (захват по щелчку) или палец
 * на правой половине экрана крутят камеру; без поворота дольше IDLE секунд камера сама заходит за спину идущему
 * вперёд или наискось (вбок и назад не крутится: иначе шаг вбок водил бы героя по кругу).
 * В машине: камера за кормой, дальше и выше на скорости, в заносе смотрит наполовину по скорости; управление —
 * педали и руль (genre-topdown-city-drive.js carPedals: «вверх» газ, «вниз» тормоз и задний ход прямо, вбок руль),
 * rig.stick в машине не нужен. Мышь поворачивает взгляд, через IDLE секунд он возвращается за корму. Переход пешком
 * и в машине плавный (k от 0 до 1).
 * Бот жмёт те же клавиши (eyeKeys, eyeDrive): пешком 8 сторон относительно камеры, в машине газ и руль с чередованием
 * (в среднем точный, как у keySteer гонки).
 */
import { stickToWorld, worldToStick, wrapAngle } from './genre-iso.js'

export const EYE = {
  // Угол обзора по вертикали: на телефоне в горизонтали шире (узкий по высоте экран).
  fov: 60, fovTouch: 66,
  foot: { dist: 4.2, pitch: 0.16, side: 0.85, lookH: 1.55, ahead: 2 },
  // follow: доля разницы курса камеры и машины в секунду (меньше — плавнее, дальше заносит взгляд в повороте).
  car: { dist: 7.4, pitch: 0.2, side: 0, lookH: 1.15, ahead: 4, speedDist: 0.17, speedPitch: 0.004, follow: 4 },
  pitchMin: -0.3, pitchMax: 0.75,
  // Мышь: радиан на пиксель; палец (область поворота набора уже усиливает движение): своя чувствительность.
  sens: 0.0038, sensTouch: 0.0062,
  // Клавиши поворота камеры (стрелки влево и вправо), рад/с.
  keyTurn: 2.1,
  // Автодоводка за спину: через IDLE с без поворота руками, скорость FOLLOW (доля разницы в секунду).
  idle: 1.1, follow: 1.7,
  // Машины и прохожие в кадре не дальше reach метров (дальше их считает бой без вида).
  reach: 46, reachTouch: 30,
  // Ближе этого камера не подходит к герою, даже если сзади стена.
  minDist: 1.3,
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lerp = (a, b, t) => a + (b - a) * t
// Угол yaw камеры, которая смотрит по курсу a (угол мира: atan2 по z, x).
export const yawOfCourse = (a) => Math.atan2(-Math.cos(a), -Math.sin(a))
// Курс (угол мира) взгляда камеры yaw.
export const courseOfYaw = (yaw) => Math.atan2(-Math.cos(yaw), -Math.sin(yaw))

export function makeEyeRig(o = {}) {
  const solid = o.solid || (() => false), touch = !!o.touch
  const r = {
    yaw: 0, pitch: EYE.foot.pitch, k: 0, off: 0, idle: 9, carYaw: 0, dist: EYE.foot.dist, inCar: false, v: 0,
    cam: { x: 0, y: 2, z: 4 }, at: { x: 0, y: 1.5, z: 0 }, fwd: [0, -1],
  }
  let drivePitch = 0, first = true
  r.reset = (x, z, a = -Math.PI / 2) => {
    r.yaw = yawOfCourse(a); r.carYaw = r.yaw; r.off = 0; r.k = 0; r.idle = 9; r.pitch = EYE.foot.pitch; r.dist = EYE.foot.dist; r.inCar = false
    drivePitch = 0; first = true
    r.update(0, { x, z, car: null })
  }
  // Поворот руками: пиксели мыши или пальца. В машине копится отдельно (off) и потом уходит за корму.
  r.look = (dx, dy) => {
    if (!dx && !dy) return
    const s = touch ? EYE.sensTouch : EYE.sens
    if (r.inCar) { r.off = wrapAngle(r.off - dx * s); drivePitch = clamp(drivePitch + dy * s, -0.15, 0.35) } else { r.yaw = wrapAngle(r.yaw - dx * s); r.pitch = clamp(r.pitch + dy * s, EYE.pitchMin, EYE.pitchMax) }
    r.idle = 0
  }
  // Поворот клавишами (стрелки): dir -1 влево, 1 вправо.
  r.turn = (dir, dt) => { if (dir) r.look(dir * EYE.keyTurn * dt / (touch ? EYE.sensTouch : EYE.sens), 0) }

  // Стик (экран: x вправо, y вниз) -> направление в мире. Пешком от камеры, в машине от машины.
  r.stick = (ax, ay, out = [0, 0]) => stickToWorld(ax, ay, r.inCar ? r.carYaw : r.yaw, out)
  // Угол, от которого считается управление сейчас (бот и тесты).
  r.base = () => (r.inCar ? r.carYaw : r.yaw)

  r.update = (dt, s) => {
    const car = s.car
    r.idle += dt
    if (car) {
      // За кормой по носу; в заносе на ходу вперёд взгляд наполовину по скорости (кузов вертит, камеру нет).
      // На заднем ходу камера не разворачивается к носу назад: так и смотрит вперёд по корпусу.
      const slip = car.v > 3 ? clamp(Math.atan2(car.s || 0, car.v), -0.7, 0.7) * 0.55 : 0
      const want = yawOfCourse(car.a + slip)
      if (!r.inCar) { r.inCar = true; r.off = wrapAngle(r.yaw - want) }
      r.carYaw = wrapAngle(r.carYaw + wrapAngle(want - r.carYaw) * Math.min(1, dt * (first ? 99 : EYE.car.follow)))
      // Свой поворот взгляда в машине держится, пока крутят, потом уходит за корму.
      if (r.idle > EYE.idle) r.off *= Math.max(0, 1 - dt * 2.4)
      if (r.idle > EYE.idle) drivePitch *= Math.max(0, 1 - dt * 2)
      r.yaw = wrapAngle(r.carYaw + r.off)
      r.v = car.v
    } else {
      if (r.inCar) { r.inCar = false; r.off = 0; r.pitch = EYE.foot.pitch; r.idle = 9 }
      const mx = s.mx || 0, mz = s.mz || 0, m = Math.hypot(mx, mz)
      // Идёт вперёд или наискось, а руками не крутили: камера заходит за спину.
      if (m > 0.3 && r.idle > EYE.idle) {
        const want = Math.atan2(-mx, -mz), d = wrapAngle(want - r.yaw), w = clamp(Math.cos(d) * 1.3, 0, 1)
        r.yaw = wrapAngle(r.yaw + d * Math.min(1, dt * EYE.follow * w))
      }
      r.v = 0
    }
    r.k = clamp(r.k + (car ? 1 : -1) * dt * 2.2, 0, 1)
    if (first) r.k = car ? 1 : 0
    const F = EYE.foot, C = EYE.car, k = r.k * r.k * (3 - 2 * r.k), sp = Math.abs(r.v)
    const pitch = lerp(r.pitch, C.pitch + sp * C.speedPitch + drivePitch, k), side = lerp(F.side, C.side, k), lookH = lerp(F.lookH, C.lookH, k)
    const ahead = lerp(F.ahead, C.ahead, k), want = lerp(F.dist, C.dist + Math.min(sp, 22) * C.speedDist, k)
    const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw), rx = -fz, rz = fx, cp = Math.cos(pitch), spn = Math.sin(pitch)
    r.fwd[0] = fx; r.fwd[1] = fz
    // Точка опоры у плеча (у машины над крышей), камера на луче назад от неё.
    const px = s.x + rx * side, pz = s.z + rz * side
    // Пружина: дом за спиной подтягивает камеру к герою (сразу), простор отпускает назад (плавно).
    let free = want
    for (let d = 0.6; d <= want + 0.3; d += 0.3) if (solid(px - fx * cp * d, pz - fz * cp * d)) { free = Math.max(EYE.minDist, d - 0.55); break }
    r.dist = first || free < r.dist ? free : Math.min(free, r.dist + dt * 4)
    first = false
    const d = r.dist
    r.cam.x = px - fx * cp * d; r.cam.y = Math.max(0.5, lookH + spn * d); r.cam.z = pz - fz * cp * d
    r.at.x = px + fx * cp * ahead; r.at.y = lookH - spn * ahead; r.at.z = pz + fz * cp * ahead
    return r
  }
  return r
}

// Бот пешком: направление в мире -> клавиши экрана относительно камеры (8 сторон, как у человека).
export function eyeKeys(wx, wz, yaw) {
  const m = Math.hypot(wx, wz), v = [0, 0]
  if (m < 1e-6) return { left: false, right: false, up: false, down: false }
  worldToStick(wx / m, wz / m, yaw, v)
  return { left: v[0] < -0.38, right: v[0] > 0.38, up: v[1] < -0.38, down: v[1] > 0.38 }
}

/*
 * Бот в машине: нужный курс (угол мира) -> клавиши педалей и руля, как у человека (genre-topdown-city-drive.js):
 * «вверх» газ, вбок руль, «вниз» тормоз и задний ход. Руль бот жмёт с чередованием (доля нажатий = нужный руль,
 * накопленная ошибка), в среднем точный. Курс сзади на малой скорости: задний ход «вниз» с рулём наоборот (на заднем
 * ходу руль поворачивает нос в другую сторону), пока нос не довернёт; дальше снова вперёд.
 */
export function eyeDrive() {
  let acc = 0, rev = false
  return (course, car) => {
    const e = wrapAngle(course - car.a)
    rev = rev ? Math.abs(e) > 1.1 && car.v < 1 : Math.abs(e) > 2 && Math.abs(car.v) < 3
    if (rev) { acc = 0; return { up: false, down: true, left: e > 0.15, right: e < -0.15 } }
    // Руль: нужная доля (полный от 0,35 рад ошибки), чередование нажатий.
    acc = clamp(acc + clamp(e * 2.8, -1, 1), -2, 2)
    const side = acc >= 0.5 ? 1 : acc <= -0.5 ? -1 : 0
    acc -= side
    return { up: true, down: false, left: side < 0, right: side > 0 }
  }
}
