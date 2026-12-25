/*
 * genre-fps-zones.js: зоны попадания по костям для «взрослого» боя шутера genre-fps.js (style: 'real' или
 * humans: true; Дима 01.12: «как у взрослых шутеров», только в реалистичных). Без three и DOM.
 *
 * Тело врага-человека — кости скелета людей кодом (look3d-human-skel.js, рост 1,75 м на size): голова шаром,
 * корпус от таза до плеч, две руки (у целящегося вытянуты к стволу перед грудью, иначе вдоль тела), две ноги.
 * Кости — капсулы в осях тела: повёрнуты по курсу врага (yaw), присевший ниже (рост 0,64 стоячего). Луч героя
 * сперва проходит грубую проверку (цилиндр вокруг тела и шар головы), капсулы считаются только у задетых: дёшево.
 * Попадание в зазор (сбоку от руки, между ног вдали) — промах, как в жизни.
 *
 *   const z = zoneCast(o, d, e, body(e), armsUp)   // o — глаза, d — луч (единичный): { t, zone } | null
 *   ZONE_DMG.arm, ZONE_DMG.leg; headMul(g.head)    // множители урона; голова ×2..3
 */

// Кости (м при росте 1,75): [зона, x0, y0, z0, x1, y1, z1, радиус]. Перёд тела +Z, левая сторона +X.
const BONES = [
  ['body', 0, 0.95, 0, 0, 1.38, 0, 0.23],
  // ноги сходятся у паха (зазора нет), к лодыжкам врозь: между ступнями вдали пуля проходит
  ['leg', 0.085, 0.92, 0, 0.12, 0.1, 0.02, 0.11],
  ['leg', -0.085, 0.92, 0, -0.12, 0.1, 0.02, 0.11],
]
// Руки вдоль тела и руки к стволу (прицел).
const ARMS_DOWN = [['arm', 0.21, 1.4, 0, 0.26, 0.82, 0.02, 0.08], ['arm', -0.21, 1.4, 0, -0.26, 0.82, 0.02, 0.08]]
const ARMS_UP = [['arm', 0.2, 1.4, 0, 0.06, 1.33, 0.46, 0.07], ['arm', -0.2, 1.4, 0, -0.02, 1.3, 0.5, 0.07]]
export const HEAD = { y: 1.632, z: 0.012, r: 0.14 }
export const ZONE_DMG = { body: 1, arm: 0.6, leg: 0.7 }
// Голова у взрослого боя ×2..3 (у оружия свой множитель, его держим в этих пределах).
export const headMul = (g) => Math.min(3, Math.max(2, +g || 2))

// Луч и капсула (отрезок a..b с радиусом r), луч единичный: ближнее t >= 0 или -1 (по И. Кильесу).
export function rayCapsule(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) {
  const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az
  const baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz, baoa = bax * oax + bay * oay + baz * oaz
  const rdoa = dx * oax + dy * oay + dz * oaz, oaoa = oax * oax + oay * oay + oaz * oaz
  const a = baba - bard * bard
  if (a > 1e-9) {
    const b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - r * r * baba, h = b * b - a * c
    if (h < 0) return -1
    const t = (-b - Math.sqrt(h)) / a, y = baoa + t * bard
    if (y > 0 && y < baba) return t >= 0 ? t : -1
    return capSphere(ox, oy, oz, dx, dy, dz, y <= 0 ? ax : bx, y <= 0 ? ay : by, y <= 0 ? az : bz, r)
  }
  // луч вдоль кости: ближний из концов
  const t1 = capSphere(ox, oy, oz, dx, dy, dz, ax, ay, az, r), t2 = capSphere(ox, oy, oz, dx, dy, dz, bx, by, bz, r)
  return t1 < 0 ? t2 : t2 < 0 ? t1 : Math.min(t1, t2)
}
function capSphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const fx = ox - cx, fy = oy - cy, fz = oz - cz, b = fx * dx + fy * dy + fz * dz, c = fx * fx + fy * fy + fz * fz - r * r
  if (c < 0) return 0
  const h = b * b - c
  if (h < 0) return -1
  const t = -b - Math.sqrt(h)
  return t >= 0 ? t : -1
}

// Луч из o по d (единичный) и человек e (b = body(e)): ближняя кость { t, zone } или null.
// Тело: e.x, e.y, e.z, e.yaw (0 смотрит в −Z мира), s = рост/1,75, присед — ниже по высоте.
const _o = [0, 0, 0], _d = [0, 0, 0], HIT = { t: 0, zone: '' }
export function zoneCast(o, d, e, b, armsUp) {
  const s = b.s || e.size, ky = b.h / (1.75 * s)
  // в оси тела (look3d-human.js: поворот на yaw + π, перёд +Z)
  const th = e.yaw + Math.PI, c = Math.cos(th), sn = Math.sin(th)
  const px = o[0] - e.x, pz = o[2] - e.z
  _o[0] = (px * c - pz * sn) / s; _o[1] = (o[1] - e.y) / (s * ky); _o[2] = (px * sn + pz * c) / s
  // луч в масштабе тела: по высоте сжат приседом, длины t пересчитаем обратно
  const dx = (d[0] * c - d[2] * sn) / s, dy = d[1] / (s * ky), dz = (d[0] * sn + d[2] * c) / s
  const l = Math.hypot(dx, dy, dz) || 1
  _d[0] = dx / l; _d[1] = dy / l; _d[2] = dz / l
  let best = -1, zone = ''
  const tryBone = (B) => {
    const t = rayCapsule(_o[0], _o[1], _o[2], _d[0], _d[1], _d[2], B[1], B[2], B[3], B[4], B[5], B[6], B[7])
    if (t >= 0 && (best < 0 || t < best)) { best = t; zone = B[0] }
  }
  for (const B of BONES) tryBone(B)
  for (const B of armsUp ? ARMS_UP : ARMS_DOWN) tryBone(B)
  const th2 = capSphere(_o[0], _o[1], _o[2], _d[0], _d[1], _d[2], 0, HEAD.y, HEAD.z, HEAD.r)
  // голова впереди или почти вровень с другой костью (шея, плечо): в голову
  if (th2 >= 0 && (best < 0 || th2 <= best + 0.03)) { best = th2; zone = 'head' }
  if (best < 0) return null
  HIT.t = best / l; HIT.zone = zone
  return HIT
}
