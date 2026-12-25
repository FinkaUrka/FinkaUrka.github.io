/*
 * genre-iso.js: проекция мира на экран и поворот управления вместе с камерой, чистые функции без three, Phaser и
 * DOM (тесты гоняют на голом node). Мир: плоскость (x, y), y «вниз» (в 3D вторая ось z). Камера задана углом поворота
 * вокруг вертикали и сжатием по вертикали экрана, а не только изометрией: тем же кодом 3D-движки повернут стик
 * вместе с камерой.
 *
 *   const P = makeProj({ unit, angle, squash })   // unit: точек экрана на единицу мира до сжатия
 *   P.x(wx, wy), P.y(wx, wy)                      // мир -> экран
 *   P.toScreen(wx, wy, out), P.toWorld(sx, sy, out)   // обратная проекция: клик, касание, прицел мышью
 *   P.depth(wx, wy)                               // глубина: чем больше, тем ближе к камере (сортировка спрайтов)
 *   P.ellipse(r) -> [rx, ry]                      // круг мира радиуса r на экране
 *   topProj(ts)                                   // вид сверху в три четверти: клетка ts x ts, угол 0
 *   isoProj(hw)                                   // изометрия 2:1: ромб клетки 2hw x hw, угол 45°, сжатие 0.5
 *   stickToWorld(mx, my, angle, out)              // стик или WASD (экран: вправо и вниз) -> направление в мире
 *   worldToStick(wx, wy, angle, out)              // направление в мире -> стик (бот жмёт клавиши экрана)
 *   sector8(a)                                    // угол -> одна из 8 сторон: 0 вправо, 2 вниз, 4 влево, 6 вверх
 *   screenAngle(P, a)                             // угол направления мира, как его видно на экране (со сжатием)
 *
 * Стик поворачивается только углом камеры, без сжатия: «вверх» на стике это «вверх по экрану», а по диагонали герой
 * идёт вдоль оси клеток (как принято в изометрии). Клик переводится точной обратной проекцией.
 */
export const ISO_ANGLE = Math.PI / 4
const TAU = Math.PI * 2

export function makeProj(o = {}) {
  const angle = +o.angle || 0, squash = o.squash > 0 ? +o.squash : 1, unit = o.unit > 0 ? +o.unit : 1, c = Math.cos(angle), s = Math.sin(angle)
  const P = {
    angle, squash, unit, iso: angle !== 0 || squash !== 1,
    x: (wx, wy) => (wx * c - wy * s) * unit,
    y: (wx, wy) => (wx * s + wy * c) * unit * squash,
    toScreen(wx, wy, out = [0, 0]) { out[0] = (wx * c - wy * s) * unit; out[1] = (wx * s + wy * c) * unit * squash; return out },
    toWorld(sx, sy, out = [0, 0]) { const a = sx / unit, b = sy / (unit * squash); out[0] = a * c + b * s; out[1] = -a * s + b * c; return out },
    depth: (wx, wy) => wx * s + wy * c,
    ellipse: (r) => [r * unit, r * unit * squash],
  }
  return P
}
export const topProj = (ts) => makeProj({ unit: ts })
export const isoProj = (hw) => makeProj({ unit: hw * Math.SQRT2, angle: ISO_ANGLE, squash: 0.5 })

// Стик (экран) -> мир: поворот на минус угол камеры. Длина сохраняется.
export function stickToWorld(mx, my, angle, out = [0, 0]) {
  const c = Math.cos(angle || 0), s = Math.sin(angle || 0)
  out[0] = mx * c + my * s; out[1] = -mx * s + my * c
  return out
}
export function worldToStick(wx, wy, angle, out = [0, 0]) {
  const c = Math.cos(angle || 0), s = Math.sin(angle || 0)
  out[0] = wx * c - wy * s; out[1] = wx * s + wy * c
  return out
}
export const sector8 = (a) => ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8
// Направление мира под углом a, как оно лежит на экране (у изометрии вертикаль сжата).
export const screenAngle = (P, a) => Math.atan2(P.y(Math.cos(a), Math.sin(a)), P.x(Math.cos(a), Math.sin(a)))
export const wrapAngle = (a) => { let d = a % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
