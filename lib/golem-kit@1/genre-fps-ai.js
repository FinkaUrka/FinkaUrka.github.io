/*
 * genre-fps-ai.js: враги движка genre-fps.js без three и DOM. think(e, dt, C) раз в шаг на каждого врага.
 *
 * Как у врагов в шутерах от первого лица: стоят на посту или ходят дозором, замечают героя глазами (сектор
 * обзора и линия взгляда, крепости и ящики закрывают) и ушами (выстрел рядом), зовут соседей, ищут героя там,
 * где видели в последний раз. Роли: melee бежит и бьёт с замахом; shooter ищет ящик-укрытие, сидит за ним,
 * встаёт и стреляет очередью (без укрытия держит дистанцию и ходит боком); runner с замахом таранит по прямой
 * (о стену оглушён); tank медленный, бьёт по земле рядом и стреляет тяжёлым снарядом; bomber бежит вплотную,
 * фитиль и взрыв. Босс: фазы по здоровью (2/3 и 1/3), приёмы темы открываются по фазам: volley (низкое кольцо,
 * перепрыгнуть), slam (удар по земле рядом, прыжок спасает), charge (таран), summon (подмога), rain (метки на полу).
 * Подсказка угрозы (telegraph) у каждого замаха: игрок успевает уйти, бот тоже.
 * Толпа (genre-steer.js): на ходу враг обходит соседей заранее (C.crowd.avoid, время до столкновения и боковая
 * поправка скорости); ближний бой, что видит героя, занимает места вокруг него и окружает, кому места не хватило,
 * ждёт на внешнем кольце и идёт по нему шагом (C.place); стрелки держат свою дистанцию.
 * C: ядро боя (genre-fps-sim.js): S, Wd (мир), T, R, emit, hurt, objHurt, shoot, explode, spawn, kill, alert,
 * crowd (сетка соседей шага), place(e) -> { x, z, k } | null (место врага у героя).
 * Граната рядом (genre-fps-nade.js: e.dodge секунд, e.away точка): человек бежит от неё.
 */
import { ROLE_STATS } from './genre-fps-theme.js'
import { swerve, AVOID_DT } from './genre-steer.js'
import { react, soldier, foeOf, sideOf } from './genre-fps-tactics.js'

const SIGHT = 30, FOV = 1.35
export const ST = { idle: 0, patrol: 1, hunt: 2, cover: 3, aim: 4, wind: 5, rest: 6, charge: 7, stun: 8, fuse: 9, slam: 10, volley: 11 }
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
// Поворот как у камеры: yaw 0 смотрит в -z.
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz)

// Рост, голова и тело врага (м): рост 1,75 на size; присев ниже.
export function body(e) {
  // bz: зверь кодом (genre-beasts.js beastZone): голова впереди центра (headF по курсу), тело — столбы bz.cols до холки.
  if (e.bz) { const s = e.size, z = e.bz; return { h: z.top * s, headR: z.headR * s, headY: e.y + z.headY * s, top: e.y + z.top * s, r: z.r * s, bz: z, s } }
  // pz: человек взрослого боя (genre-fps-tactics.js): голова по скелету людей кодом (центр 1,632 м, радиус 0,14 м на
  // рост 1,75), mid — грудь (сюда целится бот и доводка прицела на телефоне); попадания по костям (genre-fps-zones.js).
  if (e.pz) { const s = e.size, h = (e.crouch ? 1.12 : 1.75) * s, k = h / (1.75 * s); return { h, headR: 0.14 * s, headY: e.y + 1.632 * s * k, top: e.y + h - 0.44 * s, mid: e.y + 1.15 * s * k, r: 0.36 * s, s } }
  // hk: своя модель темы выше человека (look.size, scale.tall) — зона попадания растёт с ней (genre-bestiary.js beastHit).
  const s = e.size * (e.hk || 1), h = (e.crouch ? 1.12 : 1.75) * s
  return { h, headR: 0.22 * s, headY: e.y + h - 0.24 * s, top: e.y + h - 0.44 * s, r: 0.36 * s }
}
export const eyeOf = (e) => e.y + (e.crouch ? 1 : 1.55) * e.size

// Видит ли враг героя (сектор, дальность, линия взгляда от глаз до головы и груди героя). H: кого (по умолчанию его
// цель или герой); командный бой (genre-fps-team.js) спрашивает про каждого из чужих.
function sees(e, C, H = foeOf(e, C)) {
  const dx = H.x - e.x, dz = H.z - e.z, d = Math.hypot(dx, dz)
  // Босс в логове ждёт: замечает героя только ближе 18 м (или после попадания).
  if (d > (e.boss && !e.alert ? 18 : (e.sight || SIGHT) * (C.Wd.roof ? 0.85 : 1))) return false
  if (!e.alert && d > 4 && Math.abs(wrap(yawTo(dx, dz) - e.yaw)) > FOV) return false
  const ey = eyeOf(e), hy = H.y + (H.crouch ? 1 : 1.5)
  return C.Wd.los(e.x, ey, e.z, H.x, hy, H.z) || C.Wd.los(e.x, ey, e.z, H.x, H.y + 0.9, H.z)
}

// Цель из чужих (командный бой, C.foesOf): видимая с наименьшей ценой — расстояние × (0,6 + 0,4 × доля здоровья),
// × 0,7 тому, кто целит в меня, × 0,85 тому, кто только что ранил кого-то из своих (по мотивам выбора цели ботов из
// MIT-игры о танках: идея, не код). Никого не видно: прежняя цель, пока она в списке, иначе ближняя (идти по памяти).
export function targetOf(e, C, list) {
  let best = null, bc = Infinity, near = null, nd = Infinity
  for (const u of list) {
    const d = Math.hypot(u.x - e.x, u.z - e.z)
    if (d < nd) { nd = d; near = u }
    if (d * 0.35 >= bc) continue
    let c = d * (0.6 + 0.4 * Math.max(0, Math.min(1, u.hp / (u.max || 1))))
    if (u.tg === e) c *= 0.7
    if (C.S.t - (u.hurtT ?? -9) < 3) c *= 0.85
    if (c < bc && sees(e, C, u)) { bc = c; best = u }
  }
  if (best) { e.tg = best; return true }
  if (!e.tg || !list.includes(e.tg)) e.tg = near
  return false
}

// Укрытие стрелка: клетка рядом, где сидя героя не видно, а стоя видно (ящик), не дальше 5 клеток.
function findCover(e, C) {
  const Wd = C.Wd, H = foeOf(e, C), cx = Wd.cellX(e.x), cz = Wd.cellZ(e.z), hy = H.y + 1.5
  let best = null, bd = 1e9
  for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
    const x = cx + dx, z = cz + dz
    if (Wd.code(x, z) !== 0) continue
    const px = Wd.wx(x), pz = Wd.wz(z), dh = Math.hypot(px - H.x, pz - H.z)
    if (dh < 5 || dh > 24) continue
    if (sideOf(e, C).some((o) => o !== e && o.cover && o.cover[0] === x && o.cover[1] === z)) continue
    if (Wd.los(H.x, hy, H.z, px, 1.0 * e.size, pz)) continue
    if (!Wd.los(H.x, hy, H.z, px, 1.6 * e.size, pz)) continue
    const d = Math.abs(dx) + Math.abs(dz)
    if (d < bd) { bd = d; best = [x, z] }
  }
  return best
}

// Желаемая скорость (wx, wz) с обходом соседей (genre-steer.js): скорость врага тянется к ней за k. Обход
// пересчитывается раз в AVOID_DT с, между расчётами враг держит прежнюю поправку.
const AV = [0, 0, 0, 1]
function go(e, wx, wz, k, C, dt) {
  if (C.crowd) {
    if ((e.avT = (e.avT || 0) - dt) <= 0) { e.avT = AVOID_DT; C.crowd.avoid(e.ci, wx, wz, AV, e.av); e.av = AV[2]; e.as = AV[3] } else swerve(wx, wz, e.av, e.as, AV)
    wx = AV[0]; wz = AV[1]
  }
  // ранен в ногу (взрослый бой): хромает
  if (e.limpT > 0) { wx *= 0.55; wz *= 0.55 }
  e.vx += (wx - e.vx) * k; e.vz += (wz - e.vz) * k
}
// Движение к точке: прямо, если можно пройти, иначе по полю обхода (раз в 0,25 с). keepFace: лицо остаётся
// как было (на герое), когда враг идёт к своему месту у героя боком.
function steer(e, tx, tz, dt, C, want, keepFace) {
  const Wd = C.Wd
  if ((e.wpT -= dt) <= 0 || !e.wp) {
    e.wpT = 0.25
    if (Wd.walkLine(e.x, e.z, tx, tz, e.r * 0.9)) e.wp = [tx, tz]
    else { const f = Wd.field(Wd.cellX(tx), Wd.cellZ(tz)); e.wp = Wd.step(f, e.x, e.z, 3, e.r * 0.9) || [tx, tz] }
  }
  const dx = e.wp[0] - e.x, dz = e.wp[1] - e.z, l = Math.hypot(dx, dz)
  const sp = e.speed * want, k = Math.min(1, dt * 8)
  const mx = l > 0.05 ? dx / l : 0, mz = l > 0.05 ? dz / l : 0
  go(e, mx * sp, mz * sp, k, C, dt)
  if (l > 0.1 && want > 0 && !keepFace) e.face = yawTo(mx, mz)
}
function brake(e, dt) { const k = Math.min(1, dt * 10); e.vx -= e.vx * k; e.vz -= e.vz * k }

// Очередь на удар (как жетоны атаки в шутерах): разом замахиваются и целятся не больше трёх (на телефоне двух),
// остальные ждут рядом. Толпа не убивает за полсекунды, у игрока есть время ответить.
const ATTACK = { wind: 1, aim: 1, charge: 1, slam: 1, fuse: 1 }
// От гранаты не бегут: таран, удар по земле, оглушённый, фитиль, залп.
const FLEE_KEEP = { charge: 1, slam: 1, stun: 1, fuse: 1, volley: 1 }
function canAttack(C, e) {
  let n = 0
  for (const o of e ? sideOf(e, C) : C.S.enemies) if (!o.boss && ATTACK[o.st]) n++
  return n < (C.touch ? 2 : 3)
}

export function think(e, dt, C) {
  const S = C.S, st = e.boss ? null : ROLE_STATS[e.role]
  e.t -= dt; e.cd -= dt
  if (e.pz) { e.limpT -= dt; e.armT -= dt }
  if (!e.boss) e.cdSlam -= dt
  // Восприятие раз в 0,15 с (по очереди по id): глаза и память.
  if ((e.lookT -= dt) <= 0) {
    e.lookT = 0.15
    // взрослый бой: человек узнаёт увиденное через 0,2–0,6 с (genre-fps-tactics.js react)
    // командный бой: цель из чужих (C.foesOf, genre-fps-team.js); без него только герой, как раньше
    const list = C.foesOf && C.foesOf(e), raw = list ? targetOf(e, C, list) : sees(e, C)
    e.vis = e.pz ? react(e, raw, C) : raw
    if (e.vis) { const F = foeOf(e, C); e.lx = F.x; e.lz = F.z; e.lost = 0; if (!e.alert) C.alert(e, 'see') } else e.lost += 0.15
  }
  // Цель: объект защиты или герой (или цель бойца в командном бою). Союзник героя объект не трогает.
  const H = foeOf(e, C), O = e.ally ? null : S.obj
  const toObj = O && O.hp > 0 && !e.boss && e.role !== 'shooter' && Math.hypot(H.x - e.x, H.z - e.z) > 6
  const tx = toObj ? O.x : e.alert ? e.lx : e.home[0], tz = toObj ? O.z : e.alert ? e.lz : e.home[1]
  const dxh = H.x - e.x, dzh = H.z - e.z, dh = Math.hypot(dxh, dzh)
  const dtg = toObj ? Math.hypot(O.x - e.x, O.z - e.z) - O.r : dh
  if (e.vis || toObj) e.face = yawTo(toObj ? O.x - e.x : dxh, toObj ? O.z - e.z : dzh)
  // Урон цели: герою как раньше, союзнику или врагу (командный бой) через C.hurtUnit.
  const hitFoe = (dmg) => (H === S.hero ? C.hurt(dmg, e.x, e.z, e) : C.hurtUnit(H, dmg, e))
  const strike = (reach, mult) => {
    if (toObj) { if (dtg < reach + 0.3) C.objHurt(e.dmg * mult, e.x, e.z) }
    else if (dh < reach + 0.25 && Math.abs(H.y - e.y) < 1.4 * e.size) hitFoe(e.dmg * mult)
  }

  // Граната рядом (genre-fps-nade.js ставит e.dodge и e.away): человек бежит прочь, замах и прицел бросает.
  if (e.dodge > 0) {
    e.dodge -= dt
    if (!FLEE_KEEP[e.st]) { e.st = 'hunt'; e.crouch = false; e.cover = null; steer(e, e.away[0], e.away[1], dt, C, 1.15); return }
  }
  // Тактический режим (genre-fps-tac-orders.js): приказ бойца: куда идти и что держать; бой ведёт код ниже.
  if (e.order && C.order && C.order(e, dt, KIT)) return
  // Боец взрослого боя (стрелок-человек со стволом, не при защите объекта): своя тактика (genre-fps-tactics.js).
  if (e.sol && e.alert && !(O && O.hp > 0)) return soldier(e, dt, C, KIT)
  // Состояния с таймером общие.
  if (e.st === 'stun') { brake(e, dt); if (e.t <= 0) e.st = e.alert ? 'hunt' : 'idle'; return }
  if (e.st === 'rest') { brake(e, dt); if (e.t <= 0) e.st = 'hunt'; return }
  if (e.st === 'wind') { brake(e, dt); if (e.t <= 0) { strike(e.boss ? 2.6 : st.reach, e.boss ? 0.8 : 1); e.st = 'rest'; e.t = e.boss ? 0.8 : st.rest || 0.7 } return }
  if (e.st === 'fuse') { brake(e, dt); if (e.t <= 0) C.kill(e, null, 'fuse'); return }
  if (e.st === 'charge') {
    const v = e.boss ? 13 : st.charge
    e.vx = e.cx * v; e.vz = e.cz * v
    if (!e.hitDone && dh < e.r + 0.8 && Math.abs(H.y - e.y) < 1.4) { e.hitDone = true; hitFoe(e.dmg * (e.boss ? 1.3 : 1)); if (H === S.hero) { H.vx += e.cx * 7; H.vz += e.cz * 7 } }
    if (e.t <= 0) { e.st = 'rest'; e.t = 0.6 }
    return
  }
  if (e.st === 'aim') {
    brake(e, dt)
    if (e.t <= 0) {
      if (e.boss && e.chargeNext) { e.chargeNext = false; e.st = 'charge'; e.t = 1.3; e.hitDone = false }
      else if (e.boss) { C.bossShot(e); e.st = 'hunt' }
      else if (e.role === 'runner') { const l = dh || 1; e.cx = dxh / l; e.cz = dzh / l; e.st = 'charge'; e.t = Math.min(1.6, (dh + 3) / st.charge); e.hitDone = false; e.cd = 3 + C.R() }
      else if (e.vis || (toObj && e.role === 'tank')) {
        const heavy = e.role === 'tank'
        C.shoot(e, toObj && !e.vis ? [O.x, 0.9, O.z] : null, heavy ? 'orb' : e.shot, e.dmg, heavy ? 10 : 0, heavy ? 1.6 : 1)
        if (!heavy && --e.burst > 0) { e.t = 0.2; return }
        e.st = e.cover ? 'cover' : 'hunt'; e.cd = (st.every || 2) * (0.8 + C.R() * 0.5); e.crouch = !!e.cover; e.t = 0.8 + C.R() * 0.8
      } else { e.st = e.cover ? 'cover' : 'hunt'; e.cd = 0.6 }
    }
    return
  }
  if (e.st === 'slam') {
    brake(e, dt)
    if (e.t <= 0) {
      const r = e.boss ? 5 : 2.8
      C.emit('slam', { e, x: e.x, z: e.z, r })
      if (dh < r + 0.4 && H.y < 0.45) hitFoe(e.dmg * (e.boss ? 1.3 : 1))
      if (O && Math.hypot(O.x - e.x, O.z - e.z) < r + O.r) C.objHurt(e.dmg * 1.2, e.x, e.z)
      e.st = 'rest'; e.t = 0.7; e.cdSlam = e.boss ? 3 : 2.5
    }
    return
  }
  if (e.st === 'volley') { brake(e, dt); if (e.t <= 0) { C.volley(e); e.st = 'rest'; e.t = 0.5; e.cv = 6 - e.phase } return }

  // Не встревожен: пост или дозор. Командный бой (genre-fps-team.js): идёт к своей точке e.goTo (точка захвата, база,
  // за героем), на месте стоит и оглядывается.
  if (!e.alert && e.goTo) {
    const gx = e.goTo[0], gz = e.goTo[1], d = Math.hypot(gx - e.x, gz - e.z)
    if (d > (e.goR || 1)) steer(e, gx, gz, dt, C, d > 5 ? 1 : 0.6)
    else { brake(e, dt); if (e.t <= 0) { e.t = 2 + C.R() * 2; e.face += (C.R() - 0.5) * 1.6 } }
    return
  }
  if (!e.alert) {
    if (e.st === 'patrol') {
      if (!e.pt || Math.hypot(e.pt[0] - e.x, e.pt[1] - e.z) < 0.6) {
        if (e.t <= 0) { e.t = 1.5 + C.R() * 2; const a = C.R() * 6.28, r = 2 + C.R() * 4; e.pt = C.Wd.near(e.home[0] + Math.cos(a) * r, e.home[1] + Math.sin(a) * r) }
        brake(e, dt)
      } else steer(e, e.pt[0], e.pt[1], dt, C, 0.45)
    } else { brake(e, dt); if (e.t <= 0) { e.t = 2 + C.R() * 2; e.face += (C.R() - 0.5) * 1.6 } }
    return
  }
  // Встревожен и потерял: идёт туда, где видел; долго не видит: обратно к посту (кроме натиска).
  if (e.boss) return thinkBoss(e, dt, C, dh, dxh, dzh)
  const role = e.role
  if (role === 'shooter') {
    if (e.st === 'cover' && e.cover) {
      const px = C.Wd.wx(e.cover[0]), pz = C.Wd.wz(e.cover[1])
      if (Math.hypot(px - e.x, pz - e.z) > 0.35) { e.crouch = false; steer(e, px, pz, dt, C, 1) } else {
        brake(e, dt); e.crouch = true
        if (e.t <= 0) { e.crouch = false; e.lookT = 0; if (e.cd <= 0 && canAttack(C, e) && sees(e, C)) { e.st = 'aim'; e.t = st.windup; e.burst = st.burst; C.emit('telegraph', { e, kind: 'aim', time: e.t }) } else { e.t = 0.5; e.crouch = true } }
        // Герой обошёл укрытие (видит сидящего), подошёл вплотную или давно не виден: искать его.
        if (dh < 4.5 || e.lost > 3.5 || (e.vis && C.Wd.los(H.x, H.y + 1.5, H.z, e.x, 1.0 * e.size, e.z))) { e.cover = null; e.st = 'hunt'; e.crouch = false; e.coverT = 2.5 }
      }
      return
    }
    e.crouch = false
    if (e.vis && (e.coverT -= dt) <= 0) { e.coverT = 1.5; const c = findCover(e, C); if (c) { e.cover = c; e.st = 'cover'; e.t = 0.6; return } }
    if (e.vis) {
      const keep = st.keep
      if (dh > keep + 3) steer(e, H.x, H.z, dt, C, 0.8)
      else {
        // Боком по кругу, отступая, если герой ближе.
        const back = dh < keep - 4 ? -0.7 : 0, sgn = e.side, l = dh || 1
        const mx = -dzh / l * sgn + dxh / l * back, mz = dxh / l * sgn + dzh / l * back, ml = Math.hypot(mx, mz) || 1
        const k = Math.min(1, dt * 6), sp = e.speed * 0.6
        go(e, mx / ml * sp, mz / ml * sp, k, C, dt)
        if ((e.sideT -= dt) <= 0) { e.sideT = 1.2 + C.R() * 1.5; e.side = -e.side }
      }
      if (e.cd <= 0 && canAttack(C, e)) { e.st = 'aim'; e.t = st.windup; e.burst = st.burst; C.emit('telegraph', { e, kind: 'aim', time: e.t }) }
    } else if (toObj || O) { steer(e, O.x, O.z, dt, C, 0.8); if (e.cd <= 0 && O && Math.hypot(O.x - e.x, O.z - e.z) < 14 && C.Wd.los(e.x, eyeOf(e), e.z, O.x, 1, O.z)) { e.st = 'aim'; e.t = st.windup; e.burst = 1; C.emit('telegraph', { e, kind: 'aim', time: e.t }) } } else steer(e, tx, tz, dt, C, 0.9)
    return
  }
  if (role === 'runner' && e.vis && !toObj && e.cd <= 0 && dh > 4 && dh < 14 && canAttack(C, e) && C.Wd.walkLine(e.x, e.z, H.x, H.z, e.r)) { e.st = 'aim'; e.t = st.windup; C.emit('telegraph', { e, kind: 'charge', time: e.t }); return }
  if (role === 'bomber' && dtg < 2.2) { e.st = 'fuse'; e.t = st.fuse; C.emit('telegraph', { e, kind: 'fuse', r: st.blast, time: e.t }); return }
  if (role === 'tank') {
    if (dtg < st.reach && e.cdSlam <= 0) { e.st = 'slam'; e.t = st.windup; C.emit('telegraph', { e, kind: 'slam', r: 2.8, time: e.t }); return }
    if (e.vis && e.cd <= 0 && dh > 4 && dh < 22 && canAttack(C, e)) { e.st = 'aim'; e.t = 0.8; C.emit('telegraph', { e, kind: 'aim', time: e.t }); return }
  }
  const inReach = (role === 'melee' || role === 'runner') && dtg < st.reach
  if (inReach && (toObj || canAttack(C, e))) { e.st = 'wind'; e.t = st.windup; C.emit('telegraph', { e, kind: 'swing', time: e.t }); return }
  // Видит героя вблизи: идёт на своё место вокруг него (окружает) или ждёт на внешнем кольце; лицом к герою.
  const p = !toObj && e.vis && C.place ? C.place(e) : null
  if (p) { if (p.k > 0) steer(e, p.x, p.z, dt, C, p.k, true); else brake(e, dt); return }
  // Очередь занята: ждать в шаге от героя.
  if (inReach) { brake(e, dt); return }
  steer(e, tx, tz, dt, C, 1)
  // Долго не видит героя и пришёл на место: оглядывается и идёт дальше по зову (герой не прячется вечно).
  if (!toObj && !e.vis && Math.hypot(e.lx - e.x, e.lz - e.z) < 1.2 && e.lost > 2) { e.lx = H.x; e.lz = H.z; e.lost = 0 }
}

// Помощники для тактики бойца (genre-fps-tactics.js) и бойцов командного боя (genre-fps-team.js).
const KIT = { steer, go, brake, canAttack, sees }
export const AI_KIT = KIT

// Босс: шаг к герою, приёмы по фазам и кулдаунам, прицельные залпы.
function thinkBoss(e, dt, C, dh, dxh, dzh) {
  const H = foeOf(e, C)
  e.cv -= dt; e.cs -= dt; e.cc -= dt; e.cdSlam -= dt; e.cr -= dt
  const ph = e.hp / e.max > 0.66 ? 1 : e.hp / e.max > 0.33 ? 2 : 3
  if (ph !== e.phase) { e.phase = ph; e.cv = 1.2; e.cs = 0.8; e.cr = Math.min(e.cr, 2); C.emit('bossPhase', { e, phase: ph }) }
  const can = (m) => { const i = e.moves.indexOf(m); return i >= 0 && (ph === 3 || i < (ph === 1 ? 1 : 3)) }
  if (can('slam') && dh < 4.6 && e.cdSlam <= 0) { e.st = 'slam'; e.t = 0.9; C.emit('telegraph', { e, kind: 'slam', r: 5, time: e.t }); return }
  if (!can('slam') && dh < 2.6) { e.st = 'wind'; e.t = 0.7; C.emit('telegraph', { e, kind: 'swing', time: e.t }); return }
  if (can('volley') && e.cv <= 0 && dh < 22) { e.st = 'volley'; e.t = 0.8; C.emit('telegraph', { e, kind: 'volley', time: e.t }); return }
  if (can('rain') && e.cr <= 0 && e.vis) { e.cr = 7 - ph; C.rain(e); return }
  if (can('charge') && e.cc <= 0 && dh > 6 && dh < 20 && e.vis && C.Wd.walkLine(e.x, e.z, H.x, H.z, e.r * 0.8)) { const l = dh || 1; e.cx = dxh / l; e.cz = dzh / l; e.st = 'aim'; e.t = 0.9; e.cc = 7; C.emit('telegraph', { e, kind: 'charge', time: e.t }); e.chargeNext = true; return }
  if (can('summon') && e.cs <= 0) { e.cs = 12; C.summon(e); return }
  if (e.vis && e.cd <= 0) { e.cd = 2.6 - 0.35 * ph; e.st = 'aim'; e.t = 0.5; C.emit('telegraph', { e, kind: 'aim', time: e.t }); return }
  // Босс знает, где герой: не видит (колонна, угол), идёт к нему.
  if (e.vis) steer(e, e.lx, e.lz, dt, C, dh > 7 ? 1 + 0.15 * (ph - 1) : 0.35)
  else steer(e, H.x, H.z, dt, C, 1)
}
