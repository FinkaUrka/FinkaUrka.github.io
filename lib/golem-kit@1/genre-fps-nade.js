/*
 * genre-fps-nade.js: гранаты героя в шутере (genre-fps-sim.js) без three и DOM (Дима 04.12: «гранаты в шутере»).
 *
 *   const N = makeNades(C)   // C: { T, Wd, emit, S (геттер), solid (геттер), eye(), damage, hurt, barrel, defOf }
 *   N.throw()                // бросок по взгляду героя (запас S.hero.nades), -> брошена ли
 *   N.lob(unit, yaw, pitch)  // бросок бойца стороны (тактический режим, genre-fps-tac.js): взрыв не ранит его сторону
 *   N.step(dt)               // полёт, отскоки, взрыв по таймеру, люди уходят от упавшей гранаты
 *   N.list / N.snap()        // живые гранаты; для бота [[x, z, r, t]]
 *
 * Граната летит дугой (тяжесть как у героя), отскакивает от стен, ящиков, ступеней и пандусов: шар look3d-collide.js
 * (L.solid.ball), если настоящая геометрия уровня есть, иначе по сетке уровня; закрытые двери держат всегда по сетке.
 * Через NADE.fuse секунд после броска взрыв: урон по кругу с ослаблением к краю, укрытие проверяется двумя лучами
 * (к груди и к голове; оба закрыты дают почти ноль, один половину), отброс, бочки рядом рвутся. Событие
 * explode { src: 'nade' } видит отклик (genre-fps.js: взрыв, звук, тряска; genre-fps-break.js: бьющиеся предметы,
 * гарь у стены; genre-fps-nade-look.js: след на полу). Свои гранаты ранят и героя (меньше, чем врагов).
 * Враги-люди (люди кодом и вид human / armored, не босс и не подрывник), которые видят упавшую рядом гранату, бегут от
 * неё (e.dodge, e.away; ход в genre-fps-ai.js think).
 * Запас: T.hero.grenades (genre-fps-theme.js: по умолчанию 3 у военных и тактических тем, 0 у старых эпох, подводных
 * и природы); подбор гранат на уровне (nadeSpots) и в припасах этапа.
 */
import { CRATE_H, WALL_H, WALL, CRATE, DOOR, LOCK } from './genre-fps-level.js'
import { body } from './genre-fps-ai.js'

// speed: скорость броска (м/с); loft: бросок выше взгляда (рад); fuse: таймер (с); r: радиус взрыва (м); dmg: урон
// врагу в центре (у края четверть); self: урон герою в центре; ball: радиус гранаты; bounce: доля отскока; roll: гашение
// качения (1/с); cd: пауза между бросками; pick: гранат в подборе; max: запас не меньше этого.
export const NADE = { speed: 16, grav: 14, loft: 0.2, fuse: 2.2, r: 4.2, dmg: 160, self: 60, ball: 0.09, bounce: 0.35, fric: 0.65, roll: 5.5, cd: 0.9, pick: 2, max: 3, knock: 7 }
const GRAV = NADE.grav
// Укрытие: сколько лучей из двух (к груди и к голове) свободны -> доля урона.
export const COVER = [0.12, 0.55, 1]

// Взгляд (pitch) для броска на dist метров по ровному полу с высоты h0 над точкой падения (бот целится им).
export function lobPitch(dist, h0 = 1.5) {
  const v = NADE.speed
  for (let a = -0.5; a <= 1.2; a += 0.01) {
    const vy = v * Math.sin(a), disc = vy * vy + 2 * GRAV * Math.max(0, h0)
    const t = (vy + Math.sqrt(disc)) / GRAV
    if (v * Math.cos(a) * t >= dist) return a - NADE.loft
  }
  return 1.2 - NADE.loft
}

// Места подбора гранат на уровне: рядом с припасами уровня (кроме оружия), каждый второй, до трёх; без припасов:
// посты врагов. Без случайных чисел: бой с тем же зерном тот же.
export function nadeSpots(lv, Wd) {
  const out = []
  const list = (lv.pickups || []).filter((p) => p.kind !== 'gun').map((p) => p.c)
  const from = list.length ? list.filter((_, i) => i % 2 === 0) : (lv.garrisons || []).map((g) => g.c).filter(Boolean)
  for (const c of from.slice(0, 3)) {
    const x = Wd.wx(c[0]) + 0.6, z = Wd.wz(c[1]) + 0.45
    out.push([x, z])
  }
  return out
}

// Зомби и нежить не боятся гранат.
const UNDEAD = /zomb|undead|ghoul|walker|dead|зомб|мертв|ходок|zumbi|morto/i
function greenish(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return false
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  return g > r + 12 && g > b + 12
}

export function makeNades(C) {
  const { T, Wd, emit } = C
  const list = []
  let uid = 0, cdT = 0
  // В тактическом режиме с раундами гранаты покупают (genre-fps-tac-shop.js): запас героя на старте ноль.
  const stock = T.hero.grenades || (T.tac && T.tac.mode === 'bomb' ? 1 : 0)
  // Человек: вид human / armored без своей модели, не зомби (модель Zombie, зеленоватая кожа, имя), не босс и не подрывник.
  const human = (e) => {
    if (e.boss || e.role === 'bomber') return false
    const d = C.defOf(e), look = (d && d.look) || {}
    if (!d || (Array.isArray(d.model) && d.model.length) || look.model === 'Zombie' || greenish(look.skin) || UNDEAD.test((d.name || '') + ' ' + (d.id || ''))) return false
    return look.kind === 'human' || look.kind === 'armored' || (!look.kind && !!e.pz)
  }
  // Стена или закрытая дверь в клетке; ящик ниже его верха (без настоящей геометрии).
  const doorShut = (cx, cz) => { const d = Wd.doorAt(cx, cz); return !d || d.open < 0.8 }
  function gridBlock(x, y, z, crates) {
    const cx = Wd.cellX(x), cz = Wd.cellZ(z), c = Wd.code(cx, cz)
    if (c === WALL) return true
    if (c === DOOR || c === LOCK) return doorShut(cx, cz)
    return crates && c === CRATE && y < CRATE_H
  }
  const floorY = (x, z) => (Wd.code(Wd.cellX(x), Wd.cellZ(z)) === CRATE ? CRATE_H : 0)
  // Луч от взрыва до точки свободен: сетка (стены, двери, ящики) и настоящая геометрия (ступени, пандусы).
  function clear(ax, ay, az, bx, by, bz) {
    if (!Wd.los(ax, ay, az, bx, by, bz)) return false
    const S = C.solid
    if (!S) return true
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz)
    return l < 0.2 || S.ray(ax, ay, az, dx / l, dy / l, dz / l, l - 0.15) < 0
  }

  function throwOne() {
    const S = C.S, H = S.hero
    if (!stock || H.nades <= 0 || cdT > 0 || S.lost || S.won) return false
    H.nades--; cdT = NADE.cd
    const yaw = H.yaw, pitch = Math.min(1.25, H.pitch + NADE.loft)
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw)
    // Из правой руки чуть ниже глаз; стена вплотную: из-за плеча, не из стены.
    let ox = H.x + rx * 0.16, oz = H.z + rz * 0.16
    const oy = C.eye() - 0.15
    if (gridBlock(ox, oy, oz, true)) { ox = H.x; oz = H.z }
    const w = Wd.ray(ox, oy, oz, fx, 0, fz, 0.7), f = Math.max(0, Math.min(0.4, w.t - 0.22))
    ox += fx * f; oz += fz * f
    const v = NADE.speed, c = Math.cos(pitch)
    const p = { id: ++uid, x: ox, y: oy, z: oz, vx: fx * c * v + H.vx * 0.4, vy: Math.sin(pitch) * v, vz: fz * c * v + H.vz * 0.4, t: NADE.fuse, age: 0, ground: false, bt: 0, scan: 0.3, spin: 0 }
    list.push(p)
    emit('nadeThrow', { p, x: ox, y: oy, z: oz })
    return true
  }
  // Бросок бойца u (союзник героя или враг): из руки на высоте груди; p.by: кто бросил.
  function lob(u, yaw, pitch) {
    const S = C.S
    if (!u || u.hp <= 0 || S.lost || S.won) return false
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), a = Math.min(1.25, pitch + NADE.loft), v = NADE.speed, c = Math.cos(a)
    const p = { id: ++uid, x: u.x + fx * 0.4, y: u.y + 1.4 * (u.size || 1), z: u.z + fz * 0.4, vx: fx * c * v, vy: Math.sin(a) * v, vz: fz * c * v, t: NADE.fuse, age: 0, ground: false, bt: 0, scan: 0.3, spin: 0, by: u }
    if (gridBlock(p.x, p.y, p.z, true)) { p.x = u.x; p.z = u.z }
    list.push(p)
    emit('nadeThrow', { p, x: p.x, y: p.y, z: p.z, by: u })
    return true
  }

  // Шаг полёта по сетке уровня: стены, двери и ящики по осям, пол (верх ящика), потолок под крышей.
  function moveGrid(p, h) {
    const r = NADE.ball, B = NADE.bounce
    let hit = 0
    p.vy -= GRAV * h
    const nx = p.x + p.vx * h
    if (gridBlock(nx + Math.sign(p.vx) * r, p.y, p.z, true)) { hit = Math.max(hit, Math.abs(p.vx)); p.vx = -p.vx * B } else p.x = nx
    const nz = p.z + p.vz * h
    if (gridBlock(p.x, p.y, nz + Math.sign(p.vz) * r, true)) { hit = Math.max(hit, Math.abs(p.vz)); p.vz = -p.vz * B } else p.z = nz
    let ny = p.y + p.vy * h
    const fl = floorY(p.x, p.z) + r
    p.ground = false
    if (ny <= fl) {
      if (p.vy < 0) { hit = Math.max(hit, -p.vy); p.vy = -p.vy > 1.2 ? -p.vy * B : 0; const k = 1 - NADE.fric * Math.min(1, hit / 4); p.vx *= k; p.vz *= k }
      ny = fl; p.ground = true
    }
    if (Wd.roof && ny > WALL_H - r) { hit = Math.max(hit, Math.abs(p.vy)); p.vy = -Math.abs(p.vy) * B; ny = WALL_H - r }
    p.y = ny
    return hit
  }
  // Шаг по настоящей геометрии (шар L.solid.ball); закрытые двери и стены сетки держат поверх неё.
  function moveSolid(p, h, S) {
    const x0 = p.x, z0 = p.z
    let hit = S.ball(p, h, { r: NADE.ball, bounce: NADE.bounce, fric: NADE.fric, grav: GRAV })
    if (gridBlock(p.x, p.y, p.z, false)) {
      const cx = Wd.cellX(x0) !== Wd.cellX(p.x), cz = Wd.cellZ(z0) !== Wd.cellZ(p.z)
      if (cx || !cz) { hit = Math.max(hit, Math.abs(p.vx)); p.vx = -p.vx * NADE.bounce }
      if (cz) { hit = Math.max(hit, Math.abs(p.vz)); p.vz = -p.vz * NADE.bounce }
      p.x = x0; p.z = z0
    }
    return hit
  }
  // Граната о врага: падает у его ног (сквозь тела не пролетает).
  function bodies(p) {
    for (const e of C.S.enemies) {
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), rr = e.r + NADE.ball
      if (e === p.by || d >= rr || p.y > e.y + 1.75 * e.size || p.y < e.y) continue
      const nx = dx / (d || 1), nz = dz / (d || 1), vn = p.vx * nx + p.vz * nz
      if (vn < 0) { p.vx -= nx * vn; p.vz -= nz * vn; p.vx *= 0.3; p.vz *= 0.3 }
      p.x = e.x + nx * rr; p.z = e.z + nz * rr
      return Math.abs(vn)
    }
    return 0
  }

  // Взрыв: урон по кругу с ослаблением и укрытием, отброс, бочки рядом.
  function blast(p) {
    const S = C.S, H = S.hero, R = NADE.r, x = p.x, y = Math.max(0.15, p.y), z = p.z
    emit('explode', { x, y, z, r: R, src: 'nade', floor: p.ground ? p.y - NADE.ball : 0 })
    // Стороны (p.by: бросивший боец): своя сторона не ранена; граната врага ранит героя и союзников.
    const by = p.by || null, foe = !!by && !by.ally
    for (const e of (foe ? S.allies : S.enemies).slice()) {
      if (e.hp <= 0) continue
      const b = body(e), cy = e.y + b.h * 0.5, dx = e.x - x, dz = e.z - z
      const d = Math.max(0, Math.hypot(dx, cy - y, dz) - e.r)
      if (d >= R) continue
      const seen = (clear(x, y + 0.2, z, e.x, cy, e.z) ? 1 : 0) + (clear(x, y + 0.2, z, e.x, b.headY, e.z) ? 1 : 0)
      const kc = COVER[seen], k = 1 - d / R, l = Math.hypot(dx, dz) || 1, dir = [dx / l, 0, dz / l]
      e.kx += dir[0] * NADE.knock * k * kc; e.kz += dir[2] * NADE.knock * k * kc
      if (e.ally) C.hurtUnit(e, NADE.dmg * (0.25 + 0.75 * k) * kc, by)
      else C.damage(e, NADE.dmg * (0.25 + 0.75 * k) * kc, false, [e.x, cy, e.z], dir, '', 'blast', by || undefined)
    }
    const hy = H.y + (H.crouch ? 0.7 : 1), hd = Math.max(0, Math.hypot(H.x - x, hy - y, H.z - z) - 0.32)
    if (hd < R && !H.dead && (!by || foe)) {
      const seen = (clear(x, y + 0.2, z, H.x, hy, H.z) ? 1 : 0) + (clear(x, y + 0.2, z, H.x, C.eye(), H.z) ? 1 : 0)
      const kc = COVER[seen], k = 1 - hd / R, l = Math.hypot(H.x - x, H.z - z) || 1
      H.vx += (H.x - x) / l * 5 * k * kc; H.vz += (H.z - z) / l * 5 * k * kc
      if (kc > 0.2 && !foe) C.hurt(NADE.self * (0.2 + 0.8 * k) * kc, x, z)
      // граната врага: полный урон, автор: бросивший (boom: это взрыв, а не пуля в голову)
      if (kc > 0.2 && foe) { by.boom = true; C.hurt(NADE.dmg * (0.25 + 0.75 * k) * kc, x, z, by); by.boom = false }
    }
    for (const bl of S.barrels) if (bl.alive && Math.hypot(bl.x - x, bl.z - z) < R * 0.8 && clear(x, y + 0.2, z, bl.x, 0.6, bl.z)) C.barrel(bl, 0.12)
  }
  // Люди рядом с упавшей гранатой (видят её): бегут прочь до взрыва.
  function scare(p) {
    const S = C.S
    for (const e of S.allies.length ? S.enemies.concat(S.allies) : S.enemies) {
      if (e.hp <= 0 || !human(e)) continue
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz)
      if (d > NADE.r + 1.2 || (!e.alert && d > 3)) continue
      if (!Wd.los(e.x, 1.5 * e.size, e.z, p.x, p.y + 0.1, p.z)) continue
      const ux = d > 0.05 ? dx / d : Math.cos(e.id), uz = d > 0.05 ? dz / d : Math.sin(e.id)
      if (!(e.dodge > 0)) e.wpT = 0
      e.dodge = p.t + 0.2
      e.away = Wd.near(p.x + ux * (NADE.r + 1.6), p.z + uz * (NADE.r + 1.6))
    }
  }

  function step(dt) {
    cdT = Math.max(0, cdT - dt)
    const S = C.solid
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.age += dt; p.t -= dt; p.bt -= dt
      const n = Math.max(1, Math.min(8, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / 0.12))), h = dt / n
      let hit = 0
      for (let k = 0; k < n; k++) hit = Math.max(hit, S ? moveSolid(p, h, S) : moveGrid(p, h), bodies(p))
      // Катится и ложится.
      if (p.ground) { const q = Math.exp(-dt * NADE.roll); p.vx *= q; p.vz *= q }
      if (hit > 1.5 && p.bt <= 0) { p.bt = 0.08; emit('nadeBounce', { p, x: p.x, y: p.y, z: p.z, v: hit }) }
      if (p.y < -2) p.y = NADE.ball
      if (p.age > 0.35 && (p.scan -= dt) <= 0) { p.scan = 0.2; scare(p) }
      if (p.t <= 0) { list.splice(i, 1); blast(p) }
    }
  }
  const r2 = (v) => Math.round(v * 100) / 100
  return {
    stock, list,
    throw: throwOne, lob, step,
    reset() { list.length = 0; cdT = 0 },
    get cooldown() { return cdT },
    snap: () => list.map((p) => [r2(p.x), r2(p.z), NADE.r, r2(Math.max(0, p.t))]),
  }
}
