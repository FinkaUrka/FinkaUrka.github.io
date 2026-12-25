/*
 * genre-behind-battle-armor.js: броня, пробитие и поломки модулей режима «бой на технике» (genre-behind-battle.js),
 * без DOM и three. Тот же код в браузере и в тестах на node.
 *
 * Броня по грани (как в танковых играх): лоб 0,75 урона, борт 1, корма 1,3; у машин 0,9 / 1 / 1,15. Прямое попадание
 * пушки по танку под острым углом к грани уходит в рикошет. faceOf(w, dir) отдаёт грань и долю урона, hint(...)
 * подсказку прицелу: good (борт, корма), mid (лоб), bad (острый угол, рикошет вероятен).
 *
 * Поломки (тема modules, по умолчанию да у танков): прямое попадание пушки может сломать модуль на время.
 *   track   гусеница: стоит на месте, корпус еле поворачивает (борт)
 *   engine  двигатель: ход 55 % (корма)
 *   turret  башня: поворот 35 % (верх корпуса)
 *   gun     орудие: перезарядка в 1,5 раза дольше, круг разброса шире (верх корпуса)
 * Модуль чинится сам через MODULE_T секунд, ящик ремонта чинит всё сразу. Поломки и у ботов, и у игрока.
 *
 *   const side = faceOf(w, dir)                         // { side: front|side|rear, k, face }
 *   const m = rollModule(w, side.side, hitY, rnd, opt)  // '' или имя модуля, ставит таймер
 *   tickModules(u, h); fixModules(u); moduleK(u)        // { speed, turret, reload, bloom }
 *
 * Снаряды пушки танка (тема shells, по умолчанию да у пушки игрока; клавиши 1, 2, 3):
 *   ap    бронебойный: как раньше, без счёта
 *   he    фугасный: без рикошета, урон в лоб ниже, взрыв шире и сильнее, чаще ломает модули, укрытия ломает вдвое
 *   apcr  подкалиберный: летит быстрее и прямее, лоб пробивает почти как борт, рикошет реже, без взрыва
 * У he и apcr счёт (SHELL_AMMO), ящик снарядов пополняет. Боты стреляют бронебойными.
 */

export const FACE_K = { tank: { front: 0.75, side: 1, rear: 1.3 }, car: { front: 0.9, side: 1, rear: 1.15 } }
// Время поломки, с.
export const MODULE_T = { track: 3, engine: 6, turret: 5, gun: 6 }
export const MODULES = ['track', 'engine', 'turret', 'gun']
export const SHELLS = ['ap', 'he', 'apcr']
// Урон и скорость к пушке, взрыв (радиус и доля), урон укрытию, доля урона по лбу танка.
export const SHELL = {
  ap: { dmg: 1, speed: 1 },
  he: { dmg: 0.85, speed: 0.85, splash: 5.5, splashK: 0.55, cover: 2, front: 0.6 },
  apcr: { dmg: 0.95, speed: 1.4, splash: 0, splashK: 0, cover: 0.6, front: 0.92 },
}
export const SHELL_AMMO = { he: 8, apcr: 5 }
/** Доля урона по грани с учётом снаряда: подкалиберный лоб почти как борт, фугасный лоб хуже. */
export function shellFaceK(w, side, k, shell) {
  const S = SHELL[shell]
  return S && S.front && side === 'front' && w.kind === 'tank' ? S.front : k
}
// Рикошет: грань под углом острее этого (|cos| к нормали меньше) и случай.
const RICO_FACE = 0.6, RICO_P = 0.45

const fwdOf = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)]

/** Грань, в которую пришёл снаряд по направлению dir [dx, dz]: front | side | rear, доля урона и «прямота» грани 0..1. */
export function faceOf(w, dir) {
  const tank = w.kind === 'tank'
  const K = tank ? FACE_K.tank : FACE_K.car
  if (!dir) return { side: 'side', k: 1, face: 1 }
  const f = fwdOf(w.yaw), c = -(f[0] * dir[0] + f[1] * dir[1]) / (Math.hypot(dir[0], dir[1]) || 1)
  let side = 'side', k = K.side
  if (c > 0.55) { side = 'front'; k = K.front } else if (c < -0.55) { side = 'rear'; k = K.rear }
  const face = side === 'side' ? Math.sqrt(Math.max(0, 1 - c * c)) : Math.abs(c)
  return { side, k, face }
}

/** Вероятность рикошета прямого попадания (0 у машин, у не пушки и у фугаса). */
export function ricoChance(w, face, gun, shell) {
  if (w.kind !== 'tank' || gun !== 'cannon' || shell === 'he') return 0
  if (face >= RICO_FACE) return 0
  // Подкалиберный реже уходит в рикошет.
  return shell === 'apcr' ? RICO_P * 0.4 : RICO_P
}

/** Подсказка прицелу по технике под прицелом: good, mid или bad. from: точка выстрела [x, y, z]. */
export function hint(w, from, gun, shell) {
  const dir = [w.x - from[0], w.z - from[2]]
  const s = faceOf(w, dir)
  if (ricoChance(w, s.face, gun, shell) > 0) return 'bad'
  return s.side === 'front' && w.kind === 'tank' ? 'mid' : 'good'
}

/** Поломка от прямого попадания пушки: '' или имя модуля (и таймер на технике). hitY: высота точки попадания. */
export function rollModule(w, side, hitY, rnd, opt = {}) {
  if (!w.alive || w.kind !== 'tank' || opt.off) return ''
  const top = hitY > w.y + w.body.h * 0.62
  // Фугас ломает чаще, подкалиберный реже. Игрок ломается реже и короче ботов (opt.player): иначе одиночный бой
  // против команды ботов становится слишком тяжёлым (бот проверки выигрывал 2 боя из 4 вместо 3+).
  const k = (opt.shell === 'he' ? 1.6 : opt.shell === 'apcr' ? 0.7 : 1) * (opt.player ? 0.55 : 1)
  let m = ''
  if (side === 'side' && rnd() < 0.2 * k) m = 'track'
  else if (side === 'rear' && rnd() < 0.3 * k) m = 'engine'
  else if (top && rnd() < 0.22 * k) m = rnd() < 0.55 ? 'turret' : 'gun'
  if (!m) return ''
  const key = m + 'T'
  w[key] = Math.max(w[key] || 0, MODULE_T[m] * (opt.player ? 0.6 : 1))
  return m
}

export function tickModules(u, h) {
  for (const m of MODULES) { const key = m + 'T'; if (u[key] > 0) u[key] = Math.max(0, u[key] - h) }
}

export function fixModules(u) { for (const m of MODULES) u[m + 'T'] = 0 }

/** Что сломано сейчас: список имён. */
export const broken = (u) => MODULES.filter((m) => (u[m + 'T'] || 0) > 0)

/** Множители от поломок: ход, поворот башни, перезарядка, разброс. */
export function moduleK(u) {
  return {
    speed: (u.engineT || 0) > 0 ? 0.55 : 1,
    turret: (u.turretT || 0) > 0 ? 0.35 : 1,
    reload: (u.gunT || 0) > 0 ? 1.5 : 1,
    bloom: (u.gunT || 0) > 0 ? 1.6 : 1,
  }
}
