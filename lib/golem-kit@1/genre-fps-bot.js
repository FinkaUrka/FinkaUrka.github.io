/*
 * genre-fps-bot.js: бот-проходчик движка genre-fps.js. Видит только состояние боя (snapshot, оно же
 * Golem.test.state) и решает, куда идти, куда повернуть взгляд и когда жать огонь, прыжок и перезарядку.
 *   const bot = makeBot(skill, { nades }); const d = bot.decide(state, seconds)   // nades: true — бросает гранаты (d.nade)
 *   d: { ax, ay (ход, как ось Golem.input.axis), dyaw, dpitch (поворот, рад), fire, aim, jump, run, reload }
 * Одна политика в браузере (Golem.test.autoplay в genre-fps.js жмёт ею клавиши и двигает взгляд) и в тестах на node.
 * Цель огня: видимый враг, опасные первыми (фитиль, таран, босс); прицел плавно к голове (уверенный) или к груди.
 * Ход: к точке цели по точке обхода (goal.go), в бою боком по кругу и прочь от ближнего боя, вбок от снарядов,
 * прыжок через низкое кольцо и удар босса по земле, прочь от меток дождя; аптечка, броня, патроны и оружие рядом.
 * Застрял: прыжок и шаг вбок. skill 1 «уверенный»; 0.5 «средний»: позже, медленнее поворот, промахи, без голов.
 * Прицел (genre-fps-aim.js): по дальней цели (дальше AIM_FAR м), когда рядом никого, снаряды не летят и здоровья больше
 * половины, — держит прицел.
 * Гранаты (genre-fps-nade.js): по кучке врагов (два и больше рядом), громиле или боссу на NADE_FAR м — поднимает
 * взгляд на угол дуги (lobPitch) и бросает (d.nade); от живой гранаты рядом уходит; подбирает гранаты, если запас не полон.
 * Тактический режим (genre-fps-tac.js, состояние s.team): в закупку раз за раунд берёт лучшее на деньги (d.buy, то же
 * действие, что кнопка быстрой закупки), идёт к цели раунда (s.goal) и держит действие (d.use), когда можно ставить
 * или обезвреживать заряд: стоит на месте и не стреляет.
 */
import { lobPitch } from './genre-fps-nade.js'
const ROLE = { melee: 0, shooter: 1, runner: 2, tank: 3, bomber: 4, boss: 5 }
const ST = { idle: 0, patrol: 1, hunt: 2, cover: 3, aim: 4, wind: 5, rest: 6, charge: 7, stun: 8, fuse: 9, slam: 10, volley: 11 }
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
const yawTo = (dx, dz) => Math.atan2(-dx, -dz)
// Дальше скольких метров бот берёт цель в прицел.
export const AIM_FAR = 14
// Бросок гранаты: цель дальше min (герой вне взрыва) и ближе max метров; пауза между бросками (с); упреждение lead (с).
export const NADE_FAR = { min: 7.5, max: 17, every: 3, lead: 1.2 }

export function makeBot(skill = 1, opt = {}) {
  const K = skill >= 0.9 ? { delay: 0, turn: 0.75, max: 1.1, err: 0, head: true, dodge: 1 } : skill >= 0.4 ? { delay: 0.12, turn: 0.55, max: 0.8, err: 0.012, head: false, dodge: 0.85 } : { delay: 0.3, turn: 0.35, max: 0.5, err: 0.03, head: false, dodge: 0.4 }
  let side = 1, sideT = 0, last = null, lastT = -9, sx = 0, sz = 0, stuckT = 0, jig = null, lockId = 0, n = 0, lob = null, lobT = 0, bought = 0

  function decide(s, t) {
    if (K.delay && last && t - lastT < K.delay) return { ...last, dyaw: 0, dpitch: 0, jump: false, reload: false, nade: false, buy: false }
    n++
    const v = { x: 0, z: 0 }, add = (x, z, w) => { v.x += x * w; v.z += z * w }
    const G = s.goal || { x: s.x, z: s.z, ring: 4, go: [s.x, s.z] }
    // Цель огня: видимые, опасные первыми; держим прежнюю, пока видна.
    let tg = null, best = 1e9
    for (const f of s.foes || []) {
      if (!f[7]) continue
      const d = f[4], role = f[5], st = f[6]
      let sc = d - (st === ST.fuse ? 8 : 0) - (role === ROLE.runner && (st === ST.aim || st === ST.charge) ? 5 : 0) - (role === ROLE.bomber ? 3 : 0) - (role === ROLE.boss ? 2 : 0) - (f[8] === lockId ? 3 : 0)
      if (sc < best) { best = sc; tg = f }
    }
    lockId = tg ? tg[8] : 0
    let dyaw = 0, dpitch = 0, fire = false
    if (tg) {
      const head = K.head && tg[4] < 22 && tg[5] !== ROLE.boss
      const ty = head ? tg[3] : tg[1]
      const want = yawTo(tg[0] - s.x, tg[2] - s.z), wp = Math.atan2(ty - s.eye, Math.max(0.3, Math.hypot(tg[0] - s.x, tg[2] - s.z)))
      const ey = wrap(want - s.yaw), ep = wp - s.pitch
      dyaw = Math.max(-K.max, Math.min(K.max, ey * K.turn)) + (K.err ? (Math.sin(t * 7.3 + n) * K.err) : 0)
      dpitch = Math.max(-K.max, Math.min(K.max, ep * K.turn))
      const tol = Math.atan2(tg[9] * 0.9, Math.max(1, tg[4]))
      fire = s.aim === tg[8] || (Math.abs(ey) < tol && Math.abs(ep) < tol * 1.6) || (!!s.aim && s.mag > 0)
    } else {
      // Нет цели: взгляд по ходу, к горизонту.
      const gx = G.go[0] - s.x, gz = G.go[1] - s.z
      if (Math.hypot(gx, gz) > 0.6) dyaw = Math.max(-0.5, Math.min(0.5, wrap(yawTo(gx, gz) - s.yaw) * 0.45))
      dpitch = -s.pitch * 0.4
      fire = !!s.aim
    }
    // Ход к точке цели (по обходу стен), пока не на месте.
    const rx = s.x - G.x, rz = s.z - G.z, rd = Math.hypot(rx, rz)
    const gx = G.go[0] - s.x, gz = G.go[1] - s.z, gl = Math.hypot(gx, gz) || 1
    // Цель не на виду: подойти ближе круга (за колонной, за углом).
    const far = rd > (G.ring || 2) + 1 || (!tg && rd > 1.6)
    // Громила, босс или толпа рядом с целью: сначала бой, к цели слабее.
    const busy = tg && (tg[4] < 9 && (tg[5] === ROLE.tank || tg[5] === ROLE.boss))
    if (far) add(gx / gl, gz / gl, busy ? 0.3 : tg ? 0.55 : 2.4)
    // Бой: боком по кругу; ближний бой, таран, фитиль и босс рядом: прочь.
    let near = 0
    for (const f of s.foes || []) {
      const dx = s.x - f[0], dz = s.z - f[2], d = Math.hypot(dx, dz) || 0.01, role = f[5], st = f[6]
      if (d < 7) near++
      let R = role === ROLE.boss ? 7 : role === ROLE.tank ? 4.5 : role === ROLE.bomber || st === ST.fuse ? 5.5 : role === ROLE.shooter ? 3 : 3.6, k = st === ST.fuse || st === ST.slam ? 5 : role === ROLE.boss ? 2.2 : 1.6
      if (st === ST.slam) R = role === ROLE.boss ? 7.5 : 4.5
      if (d < R) add(dx / d, dz / d, (1 - d / R) * k * 2)
      // Замах вблизи: шаг назад (удар не достанет).
      if (st === ST.wind && d < 3.4) add(dx / d, dz / d, 3.5 * K.dodge)
      // Таран в замахе или в разгоне: вбок с его линии.
      if ((st === ST.charge || (st === ST.aim && (role === ROLE.runner || role === ROLE.boss))) && d < 16) { const px = -dz / d, pz = dx / d; add(px * side, pz * side, 2.5 * K.dodge) }
    }
    if (tg) {
      if ((sideT -= 1) <= 0) { sideT = 18 + Math.floor((Math.sin(t * 3.1) + 1) * 10); side = -side }
      const dx = tg[0] - s.x, dz = tg[2] - s.z, d = Math.hypot(dx, dz) || 1
      add(-dz / d * side, dx / d * side, far ? 0.7 : 1.1)
      // Стрелок далеко и не на пути: чуть ближе; рядом с целью круга: держаться у точки.
      if (!far && rd > (G.ring || 2) * 0.6) add(-rx / rd, -rz / rd, 0.5)
    } else if (!far && rd > 0.6 && G.ring < 1) add(-rx / (rd || 1), -rz / (rd || 1), 2)
    // Снаряды: ближайшее сближение меньше 1,2 м за 0,8 с: вбок; низкое кольцо рядом: прыжок.
    let jump = false, dodge = false
    for (const p of s.shots || []) {
      const qx = s.x - p[0], qz = s.z - p[2], vv = p[3] * p[3] + p[5] * p[5]
      if (!vv) continue
      const tc = (qx * p[3] + qz * p[5]) / vv
      if (tc < 0 || tc > 0.8) continue
      const cx = qx - p[3] * tc, cz = qz - p[5] * tc, q = Math.hypot(cx, cz)
      if (p[6] && q < 1.2 && tc < 0.35) jump = true
      else if (q < 1.2) { dodge = true; const sp = Math.sqrt(vv), px = -p[5] / sp, pz = p[3] / sp, sg = px * cx + pz * cz >= 0 ? 1 : -1; add(px * sg, pz * sg, 2.4 * K.dodge * (1 - q / 1.2) + 0.5) }
    }
    // Удар по земле рядом (босс, громила): прыжок под конец замаха (в воздухе удар не достаёт).
    for (const f of s.foes || []) if (f[6] === ST.slam && f[4] < (f[5] === ROLE.boss ? 6.5 : 4) && f[13] < 0.4) jump = true
    // Бочки рядом с боем рвутся: держаться от них подальше.
    if (near) for (const b of s.barrels || []) { const dx = s.x - b[0], dz = s.z - b[1], d = Math.hypot(dx, dz) || 0.01; if (d < 4) add(dx / d, dz / d, (1 - d / 4) * 2.2) }
    for (const m of s.marks || []) { const dx = s.x - m[0], dz = s.z - m[1], d = Math.hypot(dx, dz) || 0.01; if (d < m[2] + 1.2) add(dx / d, dz / d, 4) }
    for (const m of s.live || []) { const dx = s.x - m[0], dz = s.z - m[1], d = Math.hypot(dx, dz) || 0.01; if (d < m[2] + 1.5) add(dx / d, dz / d, 4) }
    // Граната: решить бросок, поднять взгляд на угол дуги, бросить (огонь на это время отпущен).
    const L = opt.nades ? lobOf(s, t, tg) : null
    if (L) { dyaw = Math.max(-K.max, Math.min(K.max, wrap(L.yaw - s.yaw) * 0.9)); dpitch = Math.max(-K.max, Math.min(K.max, (L.pitch - s.pitch) * 0.9)); fire = false }
    // Подборы: аптечка при ранении, броня, патроны на исходе, оружие; гранаты только боту, что их кидает (opt.nades);
    // только по прямой и не в гуще боя.
    let pick = null, pw = 0
    for (const p of s.drops || []) {
      if (!p[3]) continue
      const dx = p[0] - s.x, dz = p[1] - s.z, d = Math.hypot(dx, dz) || 0.01
      const want = p[2] === 0 ? (s.hp < s.max * 0.7 ? 3.5 : 0) : p[2] === 2 ? (s.armor < 60 ? 1.6 : 0) : p[2] === 1 ? (s.reserve >= 0 && s.reserve < 20 ? 2 : 0.3) : p[2] === 4 ? (opt.nades && s.nades < s.nadeMax ? 1.2 : 0) : 3
      const w = want / (1 + d * 0.2) * (near > 2 ? 0.4 : 1)
      if (w > pw && d < (p[2] === 3 ? 22 : 14)) { pw = w; pick = [dx / d, dz / d] }
    }
    if (pick) add(pick[0], pick[1], Math.min(2.5, pw * 1.6))
    // Застрял (за 0,9 с почти на месте, а идти надо): прыжок и шаг вбок 0,6 с.
    if (jig && t < jig.t) add(jig.x, jig.z, 2.6)
    if (t - stuckT > 0.9) {
      if (far && Math.hypot(s.x - sx, s.z - sz) < 0.5) { side = -side; jig = { x: -gz / gl * side, z: gx / gl * side, t: t + 0.6 }; jump = jump || s.ground }
      sx = s.x; sz = s.z; stuckT = t
    }
    // Мир в оси взгляда: ax вправо, ay назад.
    const m = Math.hypot(v.x, v.z)
    let ax = 0, ay = 0
    if (m > 0.15) {
      const ux = v.x / m, uz = v.z / m, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), qx = Math.cos(s.yaw), qz = -Math.sin(s.yaw)
      ax = ux * qx + uz * qz; ay = -(ux * fx + uz * fz)
    }
    // Заряд: ставить, когда рядом на виду никого; обезвреживать и под огнём, если время на исходе.
    const tm = s.team && s.team.can ? s.team : null
    const use = !!tm && ((tm.can.plant && (!tg || tg[4] > 16)) || (tm.can.defuse && (!tg || tg[4] > 16 || tm.charge.t < 9)))
    const buy = !!tm && tm.phase === 'buy' && tm.can.buy && bought !== tm.round
    if (buy) bought = tm.round
    if (use) { ax = 0; ay = 0; fire = false; jump = false }
    const out = {
      use, buy,
      ax, ay, dyaw, dpitch, fire: fire && s.mag !== 0, jump: jump && s.ground,
      aim: !L && !!tg && tg[4] > AIM_FAR && near === 0 && !dodge && !jump && s.hp > s.max * 0.5 && s.mag !== 0 && !(s.reloading >= 0),
      run: !tg && far && near === 0 && rd > 8,
      reload: !tg && s.mag >= 0 && s.mag < 2 && s.reserve !== 0 && s.reloading < 0,
      nade: !!L && L.go,
    }
    last = out; lastT = t
    return out
  }
  // Бросок: цель на виду в NADE_FAR, рядом с ней ещё враг (или это громила и босс), ближе 6 м к герою врагов нет.
  // Упреждение: туда, где цель будет через lead с. -> { yaw, pitch, go } (go: взгляд на месте, бросать) или null.
  function lobOf(s, t, tg) {
    if (lob && (!tg || tg[8] !== lob.id || t > lob.until)) { lob = null; lobT = t + 1 }
    if (!lob) {
      if (!tg || !(s.nades > 0) || t < lobT || !s.ground || tg[4] < NADE_FAR.min || tg[4] > NADE_FAR.max) return null
      let pack = 0, close = false
      for (const f of s.foes || []) { if (Math.hypot(f[0] - tg[0], f[2] - tg[2]) < 3.2) pack++; if (f[4] < 6) close = true }
      if (close || (pack < 2 && tg[5] !== ROLE.tank && tg[5] !== ROLE.boss)) return null
      lob = { id: tg[8], until: t + 1.5 }
    }
    const px = tg[0] + tg[11] * NADE_FAR.lead, pz = tg[2] + tg[12] * NADE_FAR.lead, d = Math.hypot(px - s.x, pz - s.z)
    if (d < NADE_FAR.min - 1) { lob = null; lobT = t + 1; return null }
    // Ноги цели ниже груди примерно на 0,95 м; граната после касания пола катится ещё около 2,3 м: бросок ближе.
    const pitch = lobPitch(Math.max(2, d - 2.3), s.eye - Math.max(0, tg[1] - 0.95)), yaw = yawTo(px - s.x, pz - s.z)
    const go = Math.abs(pitch - s.pitch) < 0.05 && Math.abs(wrap(yaw - s.yaw)) < 0.06
    if (go) { lob = null; lobT = t + NADE_FAR.every }
    return { yaw, pitch, go }
  }
  return { decide, skill }
}

// Решение в клавиши: 8 направлений, как у человека на клавиатуре.
export function keysOf(d) {
  return { left: d.ax < -0.38, right: d.ax > 0.38, up: d.ay < -0.38, down: d.ay > 0.38 }
}
// Клавиши в ось, как Golem.input.axis (диагональ нормирована).
export function axisOf(k) {
  let x = (k.right ? 1 : 0) - (k.left ? 1 : 0), y = (k.down ? 1 : 0) - (k.up ? 1 : 0)
  const l = Math.hypot(x, y)
  if (l > 1) { x /= l; y /= l }
  return { x, y }
}
