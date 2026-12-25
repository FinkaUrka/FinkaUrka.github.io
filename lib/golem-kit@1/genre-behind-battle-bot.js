/*
 * genre-behind-battle-bot.js: бот проверки режима «бой на технике» (mode: 'battle'). Жмёт те же кнопки, что игрок:
 * газ и руль (W/S, A/D), огонь, рывок, и ведёт прицел (в браузере через движение мыши bot.look, в тестах напрямую
 * углами). Решает по снимку sim.snapshot() и раскладке арены (линия огня, объезд), без доступа к внутренностям боя.
 *
 *   const bot = battleBot(T, arena)
 *   const k = bot.decide(snapshot, t)      // { up, down, left, right, fire, boost, aimYaw, aimPitch, aimAt }
 *   sim.step(dt, keysToBattle(k))
 */
import { bodyOf, gunOf, aimSolve, steerTo, waypoint, fwd, yawTo } from './genre-behind-battle.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export function keysToBattle(k) {
  return {
    gas: (k.up ? 1 : 0) - (k.down ? 1 : 0),
    turn: (k.right ? 1 : 0) - (k.left ? 1 : 0),
    fire: !!k.fire, boost: !!k.boost,
    aimYaw: k.aimYaw, aimPitch: k.aimPitch,
  }
}

export function battleBot(T, A) {
  const me = { kind: T.vehicle.kind, cls: T.vehicle.class, gun: T.vehicle.gun }
  const body = bodyOf(me), gun = gunOf(me)
  const keep = gun.speed > 200 ? 26 : me.kind === 'tank' && me.cls === 'destroyer' ? 60 : 40
  let target = null, side = 1, stuck = 0, back = 0, rev = 0, flee = 0, lastT = 0, detour = 0, dYaw = 0, stucks = 0, stuckT = -99, idle = 0
  const nav = {}
  function pick(s) {
    let best = null, bs = Infinity
    for (const e of s.enemies) {
      const d = Math.hypot(e[0] - s.x, e[1] - s.z)
      const sc = d * (e[3] ? 0.6 : 1) * (0.7 + e[2] / 1000) * (target && e[7] === target ? 0.8 : 1)
      if (sc < bs) { bs = sc; best = e }
    }
    return best
  }
  function decide(s, t) {
    const h = Math.max(1 / 60, Math.min(0.2, t - lastT)); lastT = t
    const k = { up: false, down: false, left: false, right: false, fire: false, boost: false, aimYaw: s.yaw, aimPitch: 0 }
    if (s.phase !== 'fight' || s.over) return k
    if (rev > 0) { rev -= h; k.down = true; k.left = side > 0; k.right = side < 0 }
    const e = pick(s)
    target = e ? e[7] : null
    const u = { x: s.x, z: s.z, y: s.y, yaw: s.yaw, speed: s.speed, body, side }
    let gx = null, gz = null, gas = 0, turn = 0
    // Мало брони: к ящику ремонта, если он рядом.
    if (s.hp < s.maxHp * 0.55) {
      const pad = s.pads.filter((p) => p[2] === 'repair' && p[3]).sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.z) - Math.hypot(b[0] - s.x, b[1] - s.z))[0]
      if (pad && Math.hypot(pad[0] - s.x, pad[1] - s.z) < 90) { gx = pad[0]; gz = pad[1] }
    }
    let aimP = null, d = Infinity, clear = false
    if (e) {
      d = Math.hypot(e[0] - s.x, e[1] - s.z)
      const f = fwd(s.turret), cp = Math.cos(s.pitch)
      const m = [s.x + f[0] * body.mz * cp, s.y + body.my + Math.sin(s.pitch) * body.mz, s.z + f[1] * body.mz * cp]
      const tt = d / gun.speed
      aimP = [e[0] + e[4] * tt * 0.9, e[6] + 1.2, e[1] + e[5] * tt * 0.9]
      const sol = aimSolve(m, aimP, gun)
      k.aimYaw = sol.yaw; k.aimPitch = sol.pitch; k.aimAt = aimP
      clear = !!e[3] && A.blocked([s.x, s.y + body.my, s.z], aimP) < 0
      const laid = Math.abs(wrap(s.turret - sol.yaw)) < (s.gun === 'cannon' ? 0.03 : 0.06)
      const tight = s.gun === 'mg' ? true : s.bloom < (s.gun === 'rockets' ? 1.6 : 0.9)
      k.fire = clear && laid && tight && d < gun.range * 0.9
      // Враг стоит далеко у себя (ещё не вышел): не ехать к нему, подлечиться и ждать.
      idle = clear ? 0 : idle + h
      const parked = Math.hypot(e[4], e[5]) < 0.3 && d > 85 && idle < 25
      if (gx === null && parked && s.hp < s.maxHp * 0.95) {
        const pad = s.pads.filter((p) => p[2] === 'repair' && p[3]).sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.z) - Math.hypot(b[0] - s.x, b[1] - s.z))[0]
        if (pad) { gx = pad[0]; gz = pad[1] }
      }
      // «Продержаться» и волны: враги придут сами, без цели на линии держаться у своей базы.
      // Далеко от базы за целью не гнаться: следующая волна выходит разом, в поле её не выдержать.
      const hb = A.bases.us, hd = Math.hypot(hb.x - s.x, hb.z - s.z)
      // Но если враг долго не показывается (затаился у себя), ехать искать его самому.
      const home = (s.goal === 'survive' || s.goal === 'waves') && idle < 25 && (!clear || hd > 30 || d > gun.range * 0.8)
      if (gx === null && home && (hd > 12 || !clear)) { if (hd > 12) { gx = hb.x; gz = hb.z } }
      // Волны и «продержаться»: цель видна, но далеко для своего ствола или идёт перезарядка: за укрытие рядом.
      if (gx === null && (s.goal === 'survive' || s.goal === 'waves') && clear && s.gun !== 'mg' && (d > gun.range * 0.6 || s.reload > 1.2)) {
        const c = A.coverFrom(s.x, s.z, e[0], e[1], 25)
        if (c && Math.hypot(c.x - s.x, c.z - s.z) > 3) { gx = c.x; gz = c.z }
      }
      // Захват: без цели на линии ехать на базу врага (там и защитники).
      if (gx === null && s.goal === 'capture' && !clear) { const b = A.bases.them; gx = b.x; gz = b.z }
      // Есть свои: не лезть вперёд одному, держаться у переднего своего (ближе всех к врагу).
      if (gx === null && !clear && s.mates && s.mates.length) {
        const m = s.mates.slice().sort((a, b) => Math.hypot(a[0] - e[0], a[1] - e[1]) - Math.hypot(b[0] - e[0], b[1] - e[1]))[0]
        const md = Math.hypot(m[0] - e[0], m[1] - e[1])
        if (d < md + 6) { gx = m[0]; gz = m[1] }
      }
      if (gx === null && !parked && !home) {
        if (!clear || d > keep + 10) { gx = e[0]; gz = e[1] }
        else if (d < 14) { flee = 1.4 }
        else if (d < keep - 14) { back = 0.4 }
      }
    }
    // Вплотную ствол не опустить: отъехать вперёд в сторону от цели, потом развернуться.
    if (flee > 0 && e && gx === null) {
      flee -= h
      const away = yawTo(s.x - e[0], s.z - e[1]) + side * 0.5
      const st = steerTo(A, u, s.x + Math.sin(-away) * 30, s.z - Math.cos(away) * 30, { speed: 1, stop: 2 })
      gas = st.gas; turn = st.turn
    } else if (back > 0 && e) {
      back -= h
      const dd = wrap(yawTo(e[0] - s.x, e[1] - s.z) - s.yaw)
      turn = Math.max(-1, Math.min(1, -dd * 2.4)); gas = -1
    } else if (gx !== null && detour > 0) {
      // Объезд после застревания: в сторону от препятствия, потом снова к цели.
      detour -= h
      const st = steerTo(A, u, s.x + Math.sin(-dYaw) * 24, s.z - Math.cos(dYaw) * 24, { speed: 1, stop: 2 })
      gas = st.gas; turn = st.turn
    } else if (gx !== null) {
      // На открытой линии огня с почти готовым выстрелом машина притормаживает, чтобы свести круг.
      const wp = waypoint(A, u, gx, gz, nav, t)
      const st = steerTo(A, u, wp[0], wp[1], { speed: me.kind === 'tank' ? 1 : !clear && d > 60 ? 0.45 : 0.65, stop: 4, through: wp[0] !== gx || wp[1] !== gz })
      gas = st.gas; turn = st.turn
      if (clear && s.reload < 0.6 && s.gun !== 'mg' && s.hp >= s.maxHp * 0.45) gas = 0
      else if (clear && d < gun.range * 0.75 && s.hp >= s.maxHp * 0.45) gas = Math.min(gas, 0.35)
    } else if (e) {
      // В нужной дальности: стоять и стрелять; танк держит лоб к цели, машина объезжает по кругу.
      if (me.kind === 'tank') {
        const dd = wrap(yawTo(e[0] - s.x, e[1] - s.z) - s.yaw)
        turn = Math.abs(dd) > 0.25 ? Math.max(-1, Math.min(1, -dd * 2)) : 0
      } else if (s.reload > 0.8 || s.gun === 'mg') {
        const a = Math.atan2(s.x - e[0], s.z - e[1]) + side * 0.7
        const cx = e[0] + Math.sin(a) * keep, cz = e[1] + Math.cos(a) * keep, wp = waypoint(A, u, cx, cz, nav, t)
        const st = steerTo(A, u, wp[0], wp[1], { speed: 0.8, stop: 3, through: wp[0] !== cx || wp[1] !== cz })
        gas = st.gas; turn = st.turn
      }
    }
    // Выстрел почти готов и цель на линии: остановиться и свести круг (стрельба с короткой остановки).
    if (e && clear && s.gun !== 'mg' && s.reload < 0.6 && d >= 14 && flee <= 0 && s.hp >= s.maxHp * 0.3) { gas = 0; back = 0 }
    // Застрял: назад с поворотом.
    if (Math.abs(gas) > 0.3 && Math.abs(s.speed) < 1) { stuck += h; if (stuck > 1.2) { stuck = 0; back = 0; side = -side; rev = 1; stucks = t - stuckT < 8 ? stucks + 1 : 1; stuckT = t; dYaw = s.yaw + side * (stucks > 1 ? 1.6 : 1.1); nav.pt = -99; nav.wt = undefined; detour = nav.path && stucks < 3 ? 0 : 2 + stucks } } else stuck = 0
    if (rev > 0) return k
    // Машина на месте не поворачивает: при любом газе вперёд жать «вперёд», танку хватает поворота на месте.
    const thr = body.track ? 0.3 : 0.05
    k.up = gas > thr; k.down = gas < -thr; k.right = turn > 0.25; k.left = turn < -0.25
    k.boost = !!(gx !== null && !clear && d > 80 && s.boostCd <= 0)
    return k
  }
  return { decide }
}
