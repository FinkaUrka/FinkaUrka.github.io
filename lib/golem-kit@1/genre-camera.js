/*
 * genre-camera.js: камера как настройка темы у 3D-движков жанров (Дима 28.11.2026: движок не отбрасывается из-за
 * камеры, вид выбирает тема). Чистые функции без three и DOM: тесты гоняют на голом node. Вид в сцене (рамка тени,
 * туман, силуэт героя) в look3d-camera.js.
 *
 * Имена общие для всех движков (у genre-rpg те же three4 и iso):
 *   top     сверху, почти отвесно;
 *   three4  сверху в три четверти с юга (вид по умолчанию у genre-topdown и genre-builder);
 *   iso     изометрия: камера с юго-востока под 45 градусов;
 *   behind  за спиной героя или машины (вид по умолчанию у genre-behind).
 *
 *   cleanCamera(raw, allowed, def, warn, swap)   // поле темы -> имя из allowed; синонимы молча, чужое с замечанием
 *   camAngle(name)                               // угол поворота камеры вокруг вертикали (как у genre-iso.js)
 *   camOffset(yaw, pitch, dist, out)             // смещение камеры от цели: [x, y, z]
 *   camForward(yaw, out)                         // куда камера смотрит по земле: [x, z] длины 1
 *   camReach({ pitch, dist, fov, aspect })       // что видно на земле от цели: { far, near, halfFar, halfNear }
 *   stickWorld(mx, my, name, out)                // стик или WASD (экран) -> направление в мире при камере name
 *   stickKeys(wx, wz, angle)                     // направление в мире -> клавиши экрана (бот жмёт как игрок)
 *   stickDrive(yaw, speed, wx, wz, out)          // машина по стику: курс и газ -> { steer, gas } гонки
 *   keySteer()                                   // -> (yaw, steer, angle) клавиши экрана бота гонки: руль в среднем точный
 *
 * Угол a: камера стоит от цели в стороне (sin a, cos a) и смотрит в (-sin a, -cos a). a = 0: с юга на север (-z),
 * стик «вверх» это -z. iso: a = 45 градусов, стик «вверх» это (-x, -z), вправо (+x, -z).
 */
import { ISO_ANGLE, stickToWorld, worldToStick, wrapAngle } from './genre-iso.js'

export const CAMERAS = ['top', 'three4', 'iso', 'behind']
const ALIAS = {
  isometric: 'iso', isometria: 'iso', isometry: 'iso', diagonal: 'iso',
  'top-down': 'top', topdown: 'top', overhead: 'top', above: 'top', bird: 'top', birdseye: 'top', 'birds-eye': 'top',
  '3/4': 'three4', 'three-quarter': 'three4', threequarter: 'three4', 'three-quarters': 'three4', tilted: 'three4',
  back: 'behind', chase: 'behind', follow: 'behind', third: 'behind', 'third-person': 'behind', tps: 'behind',
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// SLOW_AT: дальше этого угла от носа газ сброшен. Стороны клавиш идут через 45 градусов, полный руль с 22:
// при пределе в 69 градусов сторона с полным рулём и полным газом есть всегда (бот и игрок на клавишах).
const STEER_K = 2.6, SLOW_AT = 1.2

// Поле темы camera -> имя из allowed. Пусто: def. Синонимы и замены движка (swap: вид, которого у движка нет, на
// ближайший) молча; чужое значение: def и замечание.
export function cleanCamera(raw, allowed, def, warn, swap) {
  if (raw === undefined || raw === null || raw === '') return def
  let v = String(raw).trim().toLowerCase().replace(/[\s_]+/g, '-')
  v = Object.prototype.hasOwnProperty.call(ALIAS, v) ? ALIAS[v] : v
  if (swap && Object.prototype.hasOwnProperty.call(swap, v)) v = swap[v]
  if (allowed.includes(v)) return v
  if (warn) warn('camera: ' + allowed.join(' | '))
  return def
}

export const camAngle = (name) => (name === 'iso' ? ISO_ANGLE : 0)

// Смещение камеры от цели: yaw вокруг вертикали, pitch наклон от горизонта (90 градусов: отвесно вниз), dist дальность.
export function camOffset(yaw, pitch, dist, out = [0, 0, 0]) {
  const flat = Math.cos(pitch) * dist
  out[0] = Math.sin(yaw) * flat; out[1] = Math.sin(pitch) * dist; out[2] = Math.cos(yaw) * flat
  return out
}
export function camForward(yaw, out = [0, 0]) { out[0] = -Math.sin(yaw); out[1] = -Math.cos(yaw); return out }

// Что видно на плоской земле: от цели вперёд по взгляду (far) и назад к камере (near), полуширина кадра у дальнего
// и у ближнего края. fov вертикальный в градусах. Верх кадра выше горизонта: far бесконечность.
export function camReach(o) {
  const half = ((o.fov || 50) * Math.PI) / 360, aspect = o.aspect || 16 / 9, h = Math.sin(o.pitch) * o.dist, back = Math.cos(o.pitch) * o.dist
  const a1 = o.pitch - half, a2 = o.pitch + half, k = Math.sin(half) * aspect
  const far = a1 > 1e-3 ? h / Math.tan(a1) - back : Infinity
  const near = back - h / Math.tan(a2)
  return { far, near, halfFar: a1 > 1e-3 ? (h / Math.sin(a1)) * k : Infinity, halfNear: (h / Math.sin(a2)) * k }
}

// Стик или WASD (экран: x вправо, y вниз) -> направление в мире при камере name.
export const stickWorld = (mx, my, name, out) => stickToWorld(mx, my, camAngle(name), out)

// Направление в мире -> клавиши экрана: 8 сторон, как у человека на клавиатуре.
const KV = [0, 0]
export function stickKeys(wx, wz, angle) {
  const m = Math.hypot(wx, wz)
  if (m < 1e-6) return { ...NO_KEYS }
  worldToStick(wx / m, wz / m, angle || 0, KV)
  return { left: KV[0] < -0.38, right: KV[0] > 0.38, up: KV[1] < -0.38, down: KV[1] > 0.38 }
}

/*
 * Машина по стику: стик задаёт курс и газ, машина доворачивает сама. Гонка genre-behind.js так больше не рулит (с
 * 28.11.2026 машина при любой камере рулится от себя, как за спиной); вождение по курсу для других движков (тот же
 * подход, что у вождения в городе, genre-topdown-city-cars.js). yaw как у гонки: нос (-sin yaw, -cos yaw).
 * Курс сзади и скорость мала: задний ход, пока нос не развернётся (out.rev хранит состояние между кадрами);
 * на ходу сначала тормоз.
 */
export function stickDrive(yaw, speed, wx, wz, out = {}) {
  const m = Math.hypot(wx, wz)
  if (m < 0.2) { out.steer = 0; out.gas = 0; out.rev = false; return out }
  const e = wrapAngle(Math.atan2(-wx, -wz) - yaw), ae = Math.abs(e)
  if (out.rev ? ae > 1.2 : ae > 2.1 && speed < 3) {
    // Задний ход: руль наоборот, нос уходит к курсу.
    out.rev = true; out.gas = -1; out.steer = clamp(e * 2.6, -1, 1)
    return out
  }
  out.rev = false
  // Курс сзади на ходу: тормоз без руля (разворот начнёт задний ход).
  if (ae > 2.1) { out.steer = 0; out.gas = -1; return out }
  // Руль как у соперников гонки: полный, когда курс в 22 градусах от носа и дальше.
  out.steer = clamp(-e * STEER_K, -1, 1)
  out.gas = Math.min(1, m) * (ae > SLOW_AT ? 0.55 : 1)
  return out
}

/*
 * Бот гонки при камере сверху или в изометрии жмёт те же стрелки экрана, что игрок (8 сторон), а руль ему нужен
 * точный. keys = steerKeys(yaw, steer, angle): из сторон «вперёд» (до 69 градусов от носа, газ полный) берётся та,
 * чей руль по stickDrive ближе к нужному steer (-1..1) с учётом накопленной ошибки: стороны чередуются, в среднем
 * руль ровно тот, что бот просил (как игрок, который подруливает короткими нажатиями).
 */
const NO_KEYS = { left: false, right: false, up: false, down: false }
export function keySteer() {
  let err = 0
  return (yaw, steer, angle) => {
    let best = -1, bd = 9, bs = 0
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      stickToWorld(Math.cos(a), Math.sin(a), angle || 0, KV)
      const e = wrapAngle(Math.atan2(-KV[0], -KV[1]) - yaw)
      if (Math.abs(e) > SLOW_AT) continue
      const s = clamp(-e * STEER_K, -1, 1), d = Math.abs(s - (steer + err))
      if (d < bd) { bd = d; best = i; bs = s }
    }
    if (best < 0) return NO_KEYS
    err = clamp(err + steer - bs, -2, 2)
    const x = Math.cos((best * Math.PI) / 4), y = Math.sin((best * Math.PI) / 4)
    return { left: x < -0.38, right: x > 0.38, up: y < -0.38, down: y > 0.38 }
  }
}

/*
 * Виды движков: yaw вокруг вертикали, pitch наклон от горизонта (радианы), dist дальность, fov вертикальный угол.
 *   off, look   точные смещения прежнего вида (вид по умолчанию не меняется ни на пиксель);
 *   ahead       на сколько метров точка взгляда впереди цели (по взгляду камеры);
 *   shade       рамка тени направленного света: half полразмера, ahead сдвиг середины вперёд по взгляду;
 *   xray        герой виден силуэтом сквозь стены и дома (вид с наклоном вбок: закрывают);
 *   reach       город: сколько метров от камеры-цели рисовать машины и прохожих [вбок, на север, на юг];
 *   zoom        стройка: множитель начальной дальности (участок целиком в кадре).
 */
const D = Math.PI / 180
export const CAM_VIEWS = {
  topdown: {
    fov: 32,
    three4: { yaw: 0, pitch: Math.atan2(22.6, 14.7), dist: Math.hypot(22.6, 14.7), off: [0, 22.6, 14.7], look: [0, 0, -0.4], reach: [23, 24, 13] },
    top: { yaw: 0, pitch: 80 * D, dist: 31, ahead: 0, shade: { half: 23, ahead: 0 }, reach: [23, 16, 15] },
    // Изометрия чуть круче и ближе классической: в кадре столько же арены, сколько у прежнего вида (кадры на телефоне).
    iso: { yaw: ISO_ANGLE, pitch: 50 * D, dist: 27.5, ahead: 0.5, shade: { half: 24, ahead: 2.6 }, xray: true },
  },
  // Гонка: камера сверху и в изометрии выше и дальше на скорости (speed), точка взгляда уходит вперёд по ходу (lead, с).
  race: {
    top: { yaw: 0, pitch: 80 * D, dist: 44, speed: 14, lead: 0.5, fov: 34, shade: { half: 44, ahead: 0 }, xray: true },
    iso: { yaw: ISO_ANGLE, pitch: 48 * D, dist: 40, speed: 12, lead: 0.45, fov: 34, shade: { half: 50, ahead: 8 }, xray: true },
  },
  platform: {
    top: { yaw: 0, pitch: 78 * D, dist: 21, fov: 40, shade: { half: 22, ahead: 0 }, xray: true },
    iso: { yaw: ISO_ANGLE, pitch: 42 * D, dist: 19, fov: 40, shade: { half: 28, ahead: 3 }, xray: true },
  },
  builder: {
    fov: 40,
    three4: { yaw: 0, pitch: 0.95 },
    top: { yaw: 0, pitch: 83 * D, zoom: 1.25 },
    iso: { yaw: ISO_ANGLE, pitch: 41 * D, zoom: 1.2 },
  },
}
// Смещение камеры вида: точное прежнее (off) или по углам.
export const viewOffset = (v, k = 1, out = [0, 0, 0]) => (v.off ? (out[0] = v.off[0] * k, out[1] = v.off[1] * k, out[2] = v.off[2] * k, out) : camOffset(v.yaw, v.pitch, v.dist * k, out))
// Точка взгляда от цели: прежняя (look) или ahead метров вперёд по взгляду.
export const viewLook = (v, out = [0, 0, 0]) => (v.look ? (out[0] = v.look[0], out[1] = v.look[1], out[2] = v.look[2], out) : (out[0] = -Math.sin(v.yaw) * (v.ahead || 0), out[1] = 0, out[2] = -Math.cos(v.yaw) * (v.ahead || 0), out))
