/*
 * genre-flight-math.js: счёт движка полётов genre-flight.js без three и DOM: векторы [x, y, z], кватернионы
 * [x, y, z, w], свойства машин (SPEC), сложность (DIFF) и наводчик steerTo: из «куда смотрит мышь» делает ручку
 * (тангаж, крен, рысканье), как инструктор в авиасимуляторах. Тем же наводчиком летают боты.
 *
 * Оси машины: нос к −z, верх +y, правое крыло +x. Тангаж плюс: нос вверх; крен плюс: правое крыло вниз;
 * рысканье плюс: нос вправо.
 */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, k) => a + (b - a) * k
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// ---------- векторы ----------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export function norm(a) { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, -1] }
export const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
// Поворот единичного вектора a к b не больше чем на угол max (рад).
export function turnToward(a, b, max) {
  const c = clamp(dot(a, b), -1, 1), ang = Math.acos(c)
  if (ang <= max || ang < 1e-6) return b.slice()
  const k = max / ang
  return norm([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k])
}

// ---------- кватернионы ----------
export function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ]
}
export function qAxis(ax, ang) { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)] }
export function qNorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export const qConj = (q) => [-q[0], -q[1], -q[2], q[3]]
export function qRot(q, v) {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3]
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx]
}
// Курс yaw (рад): нос смотрит в [−sin yaw, 0, −cos yaw]; потом тангаж и крен (порядок YXZ, как Euler three).
export function qEuler(yaw, pitch = 0, roll = 0) {
  return qMul(qMul(qAxis([0, 1, 0], yaw), qAxis([1, 0, 0], pitch)), qAxis([0, 0, 1], -roll))
}
// Кватернион, у которого нос смотрит по dir (крыло горизонтально).
export function qLook(dir) {
  const d = norm(dir)
  const yaw = Math.atan2(-d[0], -d[2]), pitch = Math.asin(clamp(d[1], -1, 1))
  return qEuler(yaw, pitch, 0)
}
export const fwdOf = (q) => qRot(q, [0, 0, -1])
export const upOf = (q) => qRot(q, [0, 1, 0])
export const rightOf = (q) => qRot(q, [1, 0, 0])
// Курс и тангаж направления (для экрана и бота проверки).
export const yawOf = (d) => Math.atan2(-d[0], -d[2])
export const pitchOf = (d) => Math.asin(clamp(d[1] / (len(d) || 1), -1, 1))
export function dirOf(yaw, pitch) { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c] }

// ---------- машины ----------
// Скорости в м/с, угловые скорости в рад/с. min: скорость сваливания; cruise; max: на полной тяге; boost: форсаж.
// acc: как быстро скорость догоняет тягу (1/с); grip: как быстро вектор скорости идёт за носом;
// gK: сколько скорости даёт пикирование (и съедает горка); drag: потеря скорости на полном рывке ручки.
// Оружие: bulletV, rof (выстрелов в с), dmg, heat (нагрев за выстрел, 1 = перегрев), conv (сведение, м),
// lockR, lockT (с), mslV, mslTurn; r: радиус попадания (с запасом для аркады), ceil: потолок.
export const SPEC = {
  jet: { min: 72, cruise: 190, max: 310, boost: 395, acc: 0.42, pitch: 0.78, roll: 2.6, yaw: 0.26, grip: 2.3, gK: 2.4, drag: 26, bulletV: 1050, rof: 15, dmg: 7, heat: 0.03, conv: 450, spread: 0.0035, lockR: 3800, lockT: 1.0, mslV: 640, mslTurn: 3.3, r: 9, ceil: 9000, muzzles: [[0.9, -0.2, -6]], tracer: 'cannon', bombR: 45 },
  prop: { min: 42, cruise: 105, max: 158, boost: 182, acc: 0.5, pitch: 0.88, roll: 2.3, yaw: 0.32, grip: 3.0, gK: 1.6, drag: 16, bulletV: 830, rof: 14, dmg: 5, heat: 0.026, conv: 300, spread: 0.005, lockR: 2200, lockT: 1.3, mslV: 380, mslTurn: 2.8, r: 6.5, ceil: 6500, muzzles: [[-2.6, -0.2, -1], [2.6, -0.2, -1]], tracer: 'mg', bombR: 40 },
  heli: { hover: true, min: 0, cruise: 55, max: 78, boost: 92, acc: 0.9, pitch: 1.0, roll: 1.8, yaw: 1.25, grip: 6, gK: 0, drag: 0, bulletV: 900, rof: 10, dmg: 5, heat: 0.03, conv: 260, spread: 0.006, lockR: 2400, lockT: 1.2, mslV: 330, mslTurn: 2.6, r: 7, ceil: 1600, muzzles: [[0, -1.6, -4]], tracer: 'mg', bombR: 20, climb: 13, side: 18, back: 12 },
  ship: { space: true, min: 0, cruise: 160, max: 260, boost: 380, acc: 0.8, pitch: 1.15, roll: 2.9, yaw: 0.55, grip: 5, gK: 0, drag: 10, bulletV: 1300, rof: 9, dmg: 8, heat: 0.05, conv: 520, spread: 0.002, lockR: 3600, lockT: 0.9, mslV: 560, mslTurn: 3.8, r: 8, ceil: 12000, muzzles: [[-3.4, 0, -2], [3.4, 0, -2]], tracer: 'laser', bombR: 22 },
  creature: { min: 22, cruise: 60, max: 95, boost: 122, acc: 0.6, pitch: 0.95, roll: 2.2, yaw: 0.45, grip: 3.6, gK: 1.4, drag: 9, bulletV: 260, rof: 3.5, dmg: 15, heat: 0.12, conv: 220, spread: 0.01, lockR: 1600, lockT: 1.2, mslV: 190, mslTurn: 3.0, r: 6, ceil: 3200, muzzles: [[0, 0.6, -6]], tracer: 'fire', bombR: 22, splash: 9 },
}
// Сложность ботов: turn (доля угловых скоростей), aimErr (рад), gunDot (насколько точно ведёт нос до огня),
// fire (дальность огня, м), lockMul (дольше захват), flare (вероятность ловушек от ракеты), react (с до отклика),
// msl (вероятность пуска при захвате), hp, speed, aa (меткость зениток), lag (с: бот видит скорость цели с опозданием,
// поэтому резкий манёвр сбивает упреждение и из прицела можно уйти).
export const DIFF = {
  easy: { turn: 0.72, aimErr: 0.05, gunDot: 0.996, fire: 600, lockMul: 2.6, lag: 0.95, flare: 0.25, react: 1.1, msl: 0.45, hp: 0.8, speed: 0.92, aa: 0.45, decoy: 0.7, inbound: 1, spread: 1.7 },
  normal: { turn: 0.86, aimErr: 0.025, gunDot: 0.993, fire: 780, lockMul: 1.9, lag: 0.65, flare: 0.5, react: 0.75, msl: 0.75, hp: 1, speed: 0.97, aa: 0.7, decoy: 0.55, inbound: 1, spread: 1.3 },
  hard: { turn: 1, aimErr: 0.012, gunDot: 0.989, fire: 950, lockMul: 1.4, lag: 0.4, flare: 0.75, react: 0.45, msl: 1, hp: 1.15, speed: 1, aa: 0.95, decoy: 0.4, inbound: 2, spread: 1 },
}

// Наводчик: ручка, чтобы нос пошёл по dir (мировое направление). Сначала крен так, чтобы цель была «над головой»,
// потом тянуть; когда цель почти по носу, крылья в горизонт и точная доводка тангажом и рулём.
// Возвращает { pitch, roll, yaw } в −1..1 и off (угол до цели, рад).
export function steerTo(q, dir, o = {}) {
  const l = qRot(qConj(q), norm(dir))
  const off = Math.acos(clamp(-l[2], -1, 1))
  const pitchErr = Math.atan2(l[1], -l[2]), yawErr = Math.atan2(l[0], -l[2])
  const phi = Math.atan2(l[0], l[1])
  const r = rightOf(q), u = upOf(q)
  // Выровнять крылья: правое крыло выше горизонта → крен вправо; вверх ногами → крен сильнее.
  const level = clamp(r[1] * 2.6 + (u[1] < 0 ? Math.sign(r[1] || 1) * 0.8 : 0), -1, 1)
  const w = smooth(0.05, 0.3, off)
  // Цель снизу и недалеко от носа: не переворачиваться, а отдать ручку от себя.
  const below = Math.abs(phi) > 2.4 && off < 0.7
  let roll = below ? level : (1 - w) * level + w * clamp(phi * 1.25, -1, 1)
  let pitch = clamp(pitchErr * (o.gain || 2.4), -1, 1)
  if (!below && w > 0.5) pitch = Math.max(pitch, clamp(off * 2.2 * Math.cos(phi), -1, 1) * 0.9 + 0.1 * w)
  const yaw = clamp(yawErr * 2.2, -1, 1) * (1 - 0.6 * w)
  roll = clamp(roll, -1, 1)
  return { pitch, roll, yaw, off }
}

// Где встретятся пуля и цель (упреждение): pos цели + её скорость на время полёта пули.
export function leadPoint(from, fromVel, to, toVel, speed) {
  let t = dist(from, to) / speed
  for (let i = 0; i < 2; i++) {
    const p = madd(to, toVel, t)
    t = dist(from, p) / Math.max(1, speed + dot(fromVel, norm(sub(p, from))) * 0.5)
  }
  return madd(to, toVel, t)
}
