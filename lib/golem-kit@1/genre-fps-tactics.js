/*
 * genre-fps-tactics.js: «взрослый» бой шутера genre-fps.js — враги ведут себя как люди (Дима 01.12: «как у взрослых
 * шутеров», только в реалистичных: style: 'real' или humans: true; мульт и Last Beacon не трогаем). Без three и DOM.
 * Приёмы по мотивам игры Karen Warfare (идеи, не код): реакция, ошибка прицела, слух, укрытия, очереди, отход.
 *
 *   proOf(T)                       // включён ли взрослый бой
 *   proInit(e, def, T, C)          // поля врага: человек ли (зоны), боец ли (тактика), навык
 *   react(e, raw, C)               // глаза с задержкой реакции 0,2–0,6 с (раз в проверку взгляда)
 *   aimErr(e, H)                   // разброс выстрела врага: меньше, когда целится стоя, больше на бегу и раненым
 *   hearSteps(S, Wd, alert, dt, k) // шаги героя: бег слышно дальше, присед не слышно
 *   soldier(e, dt, C, K)           // боец со стволом: укрытие ближайшее, выглядывает, очередь, перебежка, отход
 *
 * Навык врага (0..1) — из темы, нового поля нет: balance.enemyDamage и count (злее и больше — метче и быстрее),
 * элита и мини-босс сильнее, на телефоне на 0,1 слабее (палец целится хуже мыши).
 */
import { ROLE_STATS } from './genre-fps-theme.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)
export const proOf = (T) => !!T && (T.style === 'real' || T.humans === true)
// Кого бьёт боец: его цель e.tg (командный бой, genre-fps-team.js: герой, союзник или враг) или герой, как раньше.
export const foeOf = (e, C) => e.tg || C.S.hero
// Свои бойца (укрытия не делят, очередь на удар общая): союзники героя или враги.
export const sideOf = (e, C) => (e.ally ? C.S.allies : C.S.enemies)

// Человек ли (зоны попадания по костям): не зверь, не своя модель из деталей, не модель бестиария (кроме зомби),
// не слизень и не зверёк.
export function humanoid(def, e) {
  if (!def || (e && e.bz) || (Array.isArray(def.model) && def.model.length)) return false
  const look = def.look && typeof def.look === 'object' ? def.look : {}
  if (look.model && look.model !== 'Zombie') return false
  return look.kind !== 'blob' && look.shape !== 'blob' && look.kind !== 'creature'
}
// Боец со стволом: стрелок-человек, не зомби и не плевун.
export const soldierOf = (def, e) => !!def && def.role === 'shooter' && humanoid(def, e) && def.shot !== 'spit' && !(def.look && def.look.model === 'Zombie')

// Очередь по оружию вида: автомат длинная и частая, пистолет короткая, лук один выстрел.
function burstOf(def, sk) {
  const w = def.look && def.look.weapon
  if (w === 'bow' || def.shot === 'arrow') return { n: 1, gap: 0.8 }
  if (w === 'pistol' || w === 'blaster') return { n: 2 + Math.round(sk), gap: 0.26 }
  if (w === 'rifle' || !w) return { n: 3 + Math.round(sk * 2), gap: 0.12 }
  return { n: 3, gap: 0.18 }
}

export function proInit(e, def, T, C) {
  e.pz = humanoid(def, e)
  e.sol = !e.boss && soldierOf(def, e)
  const B = T.balance || {}
  e.sk = clamp(0.5 + 0.3 * ((B.enemyDamage || 1) - 1) + 0.15 * ((B.count || 1) - 1) + (e.elite ? 0.25 : 0) + (e.mini ? 0.15 : 0) - (C.touch ? 0.1 : 0) + (C.R() - 0.5) * 0.2, 0.1, 1)
  if (e.sol) { const b = burstOf(def, e.sk); e.bn = b.n; e.gap = b.gap }
}

// Глаза с задержкой: увидел впервые (или снова после потери) — узнаёт через 0,2–0,6 с, если всё ещё видит.
// e.rt — когда узнает (время боя), 0 — не ждёт. Встревоженный реагирует быстрее, но не быстрее 0,2 с.
// tac (Dima 11.12: a bot turns and kills at once when met close): a human needs longer to notice and turn, 1.7 times the old time
const TAC_REACT = 1.3
export function react(e, raw, C) {
  if (!raw) { e.rt = 0; return false }
  if (e.vis) return true
  const now = C.S.t
  if (!e.rt) {
    const rx = clamp((e.rx ? e.rx * ((e.order && e.order.edge) || 1) : 0.6 - 0.4 * e.sk) * (0.8 + C.R() * 0.4) * (e.alert ? 0.75 : 1) * (C.T && C.T.tac ? TAC_REACT : 1), 0.2, C.T && C.T.tac ? 1 : 0.6)
    e.rt = now + rx; e.lookT = rx
    return false
  }
  if (now + 1e-6 < e.rt) { e.lookT = e.rt - now; return false }
  e.rt = 0
  return true
}

// Разброс выстрела врага (рад, на единичный луч): навык, выдержка прицела (растёт, пока стоит и видит), бег, ранение в руку.
export function aimErr(e, H) {
  const base = e.err ? e.err * ((e.order && e.order.edge) || 1) : 0.085 - 0.045 * e.sk, mv = Math.hypot(e.vx, e.vz) > 1 ? 1.7 : 1
  return base * (1.7 - 0.9 * e.steady) * mv * (e.armT > 0 ? 2 : 1) * (H.run ? 1.2 : 1) * (H.crouch ? 1.15 : 1)
}

// Шаги героя: бег слышно за 12 м на виду и 6 м за стеной, шаг — 5 и 2,5 м, присед и стоя — тихо.
export function hearSteps(S, Wd, alert, dt, k) {
  if ((k.t -= dt) > 0) return
  k.t = 0.3
  const H = S.hero
  if (!H.ground || H.crouch || Math.hypot(H.vx, H.vz) < 1.2) return
  const far = H.run ? 12 : 5, wall = far / 2
  for (const e of S.enemies) {
    if (e.alert || (e.boss && !H.run)) continue
    const d = Math.hypot(e.x - H.x, e.z - H.z)
    if (d < wall || (d < far && Wd.los(e.x, 1.5, e.z, H.x, H.y + 1, H.z))) alert(e, 'step', H)
  }
}

// Укрытие бойца: клетка, где сидя героя не видно, а стоя видно (ящик), не дальше 5 клеток. mode: 0 ближайшее,
// 1 отход (дальше от героя, чем сейчас), 2 перебежка вперёд (ближе к герою, но не вплотную), не прежнее место.
function coverFor(e, C, mode) {
  const Wd = C.Wd, H = foeOf(e, C), cx = Wd.cellX(e.x), cz = Wd.cellZ(e.z), hy = H.y + 1.5, dh0 = Math.hypot(e.x - H.x, e.z - H.z)
  const post = e.order && e.order.kind === 'hold' ? e.order : null
  let best = null, bd = 1e9
  for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
    const x = cx + dx, z = cz + dz
    if (Wd.code(x, z) !== 0 || (e.cover && e.cover[0] === x && e.cover[1] === z)) continue
    const px = Wd.wx(x), pz = Wd.wz(z), dh = Math.hypot(px - H.x, pz - H.z)
    if (dh < 5 || dh > 26 || (mode === 1 && dh < dh0 + 2) || (mode === 2 && (dh > dh0 - 2 || dh < 7))) continue
    // тактический режим (genre-fps-tac-orders.js): с поста не уходят, укрытие только в его круге
    if (post && Math.hypot(px - post.x, pz - post.z) > (post.r || 2.5) + 1) continue
    let taken = false
    for (const o of sideOf(e, C)) if (o !== e && o.cover && o.cover[0] === x && o.cover[1] === z) { taken = true; break }
    if (taken || Wd.los(H.x, hy, H.z, px, 1.0 * e.size, pz) || !Wd.los(H.x, hy, H.z, px, 1.6 * e.size, pz)) continue
    const d = Math.abs(dx) + Math.abs(dz) + (mode === 1 ? -dh * 0.15 : 0)
    if (d < bd) { bd = d; best = [x, z] }
  }
  return best
}

// Ход с лицом к герою: боком по кругу (sgn), назад (back < 0) или вперёд; доля скорости k.
function strafe(e, dt, C, K, back, k) {
  const H = foeOf(e, C), dx = H.x - e.x, dz = H.z - e.z, l = Math.hypot(dx, dz) || 1, sgn = e.side
  const mx = -dz / l * sgn + dx / l * back, mz = dx / l * sgn + dz / l * back, ml = Math.hypot(mx, mz) || 1
  // стена по ходу: сменить сторону
  if (!C.Wd.walkLine(e.x, e.z, e.x + mx / ml * 1.2, e.z + mz / ml * 1.2, e.r * 0.9)) { e.side = -e.side; e.sideT = 1 + C.R() }
  K.go(e, mx / ml * e.speed * k, mz / ml * e.speed * k, Math.min(1, dt * 6), C, dt)
  if ((e.sideT -= dt) <= 0) { e.sideT = 1.2 + C.R() * 1.6; e.side = -e.side }
}

function startAim(e, C) {
  const st = ROLE_STATS.shooter
  e.st = 'aim'; e.t = (e.wind || st.windup) * (1.25 - 0.5 * e.sk) * (e.armT > 0 ? 1.4 : 1); e.burst = e.bn; e.fire = false
  C.emit('telegraph', { e, kind: 'aim', time: e.t })
}

// Боец встревожен (не босс): одна функция вместо ветки стрелка genre-fps-ai.js.
// K: помощники ядра врагов { steer, go, brake, canAttack, sees }.
export function soldier(e, dt, C, K) {
  // keep: дистанция боя (в тактическом режиме по оружию бойца, genre-fps-tac.js), post: пост, с которого не уходят
  const H = foeOf(e, C), st = ROLE_STATS.shooter, keep = e.keep || st.keep, post = !!e.order && e.order.kind === 'hold'
  const dxh = H.x - e.x, dzh = H.z - e.z, dh = Math.hypot(dxh, dzh) || 0.01, sp = Math.hypot(e.vx, e.vz)
  // выдержка прицела: копится, пока стоит и видит; бег её сбивает
  e.steady = e.vis && sp < 0.9 ? Math.min(1, e.steady + dt * 1.2) : Math.max(0, e.steady - dt * (sp > 2 ? 2 : 0.8))
  if (e.vis) e.face = yawTo(dxh, dzh)
  if (e.st === 'stun' || e.st === 'rest') { K.brake(e, dt); if (e.t <= 0) e.st = 'hunt'; return }
  // ранен (меньше 40 % здоровья): один раз отходит — в укрытие подальше или пятится с огнём
  if (!e.fled && e.hp < e.max * 0.4) {
    e.fled = true; e.peeks = 0
    const c = coverFor(e, C, 1)
    if (c) { e.cover = c; e.st = 'cover'; e.t = 0.6 } else { e.cover = null; e.st = 'back'; e.t = 2.2 }
    e.crouch = false
  }
  if (e.st === 'aim') {
    const inCover = e.cover && Math.hypot(C.Wd.wx(e.cover[0]) - e.x, C.Wd.wz(e.cover[1]) - e.z) < 0.5
    // из укрытия стреляет стоя на месте; в открытую — на ходу: боком, отходя или наступая
    if (inCover || e.armT > 0) K.brake(e, dt)
    else strafe(e, dt, C, K, dh < keep - 4 || e.fled ? -0.8 : dh > keep + 4 && !post ? 0.6 : 0, e.fled ? 0.55 : 0.4)
    e.crouch = false
    if (e.t > 0) return
    // герой пропал из вида посреди очереди: прекратить
    if (e.fire && !e.vis) { endBurst(e, C); return }
    if (e.vis) C.shoot(e, null, e.shot, e.dmg * 2.2 / e.bn, 0, 1)
    e.fire = true
    if (--e.burst > 0) { e.t = e.gap * (0.85 + C.R() * 0.3); return }
    endBurst(e, C)
    return
  }
  if (e.st === 'back') {
    strafe(e, dt, C, K, -1, 0.75)
    if (e.vis && e.cd <= 0 && K.canAttack(C, e)) { startAim(e, C); return }
    if (e.t <= 0) e.st = 'hunt'
    return
  }
  if (e.st === 'cover' && e.cover) {
    const px = C.Wd.wx(e.cover[0]), pz = C.Wd.wz(e.cover[1]), dc = Math.hypot(px - e.x, pz - e.z)
    if (dc > 0.35) {
      // перебежка: бегом, лицом и стволом к герою, если видит (ноги бегут, корпус целится — вид)
      e.crouch = false
      K.steer(e, px, pz, dt, C, e.fled ? 1.25 : 1.15, e.vis)
      if (dc > 4 && e.vis && e.cd <= 0 && !e.fled && K.canAttack(C, e) && C.R() < dt * 0.8) startAim(e, C)
      return
    }
    K.brake(e, dt); e.crouch = true
    // герой обошёл укрытие, подошёл вплотную или давно не виден: искать его
    if (dh < 4.5 || e.lost > 3.5 || (e.vis && C.Wd.los(H.x, H.y + 1.5, H.z, e.x, 1.0 * e.size, e.z))) { e.cover = null; e.st = 'hunt'; e.crouch = false; e.coverT = 1.5; return }
    if (e.t > 0) return
    // насиделся (2–3 выглядывания): перебежка к следующему укрытию ближе к герою (раненый — дальше)
    if (e.peeks >= 2 + (e.id % 2)) {
      const c = coverFor(e, C, e.fled ? 1 : 2)
      e.peeks = 0
      if (c) { e.cover = c; e.t = 0.4; return }
    }
    // выглянуть: встать и, если видит и можно, очередь; нет — снова присесть
    e.crouch = false; e.lookT = 0
    if (e.cd <= 0 && K.canAttack(C, e) && K.sees(e, C)) { e.peeks++; startAim(e, C) } else { e.t = 0.45 + C.R() * 0.3; e.crouch = true }
    return
  }
  // охота: видит — ищет укрытие (раз в 1,2 с), держит дистанцию, стреляет; не видит — идёт туда, где видел
  e.crouch = false
  if (e.vis) {
    if ((e.coverT -= dt) <= 0) { e.coverT = 1.2; const c = coverFor(e, C, 0); if (c) { e.cover = c; e.st = 'cover'; e.t = 0.5; return } }
    if (dh > keep + 4 && !post) K.steer(e, H.x, H.z, dt, C, 0.85, true)
    else strafe(e, dt, C, K, dh < keep - 4 ? -0.7 : 0, post ? 0.35 : 0.6)
    if (e.cd <= 0 && K.canAttack(C, e)) startAim(e, C)
    return
  }
  // тактический режим: потерявший цель не бежит за ней через карту, а держится своего приказа
  if (e.order && C.leash && C.leash(e, dt, K)) return
  K.steer(e, e.lx, e.lz, dt, C, 0.9)
  if (Math.hypot(e.lx - e.x, e.lz - e.z) < 1.2 && e.lost > 2) { e.lx = H.x; e.lz = H.z; e.lost = 0 }
}
function endBurst(e, C) {
  const st = ROLE_STATS.shooter
  e.cd = (e.every || st.every || 2.4) * (1.15 - 0.35 * e.sk) * (0.8 + C.R() * 0.5)
  if (e.cover) { e.st = 'cover'; e.crouch = true; e.t = 0.8 + C.R() * 0.9 } else { e.st = 'hunt'; e.t = 0.4 }
}
