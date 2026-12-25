/*
 * genre-topdown-bot.js: бот-проходчик движка genre-topdown.js. Видит только состояние боя (snapshot, оно же
 * Golem.test.state) и решает, куда бежать и когда жать огонь, удар и рывок.
 *   const bot = makeBot(skill); const d = bot.decide(state, seconds)  -> { mx, mz, fire, melee, dash }
 * Одна политика в браузере (Golem.test.autoplay в genre-topdown.js жмёт ею клавиши) и в расчёте баланса на node.
 * Приём из Xeno Purge: бег по кругу вокруг точки цели прочь от кучи врагов, огонь на бегу (прицел ведёт игра),
 * уход с линии тарана, из-под фитиля и удара босса, вбок от снарядов; подборы, когда мало здоровья.
 * Точка цели (state.goal): середина арены, защищаемый объект, место перед грузом, ключ и выход; издалека к ней
 * по точке обхода стен (goal.go). Застрял у стены: шаг вбок.
 * skill 1 «уверенный»: сразу, видит всё, рывки; 0.5 «средний»: задержка 250 мс, видит ближе, без рывков.
 * Город (state.city): за рулём решает genre-topdown-city-bot.js (ещё use и brake), пешком бой тот же.
 */
import { makeCityBot } from './genre-topdown-city-bot.js'

const ROLE = { melee: 0, runner: 1, shooter: 2, bomber: 3, tank: 4, boss: 5 }
const ST = { move: 0, wind: 1, rest: 2, aim: 3, charge: 4, stun: 5, fuse: 6, slam: 7, volley: 8, fan: 9, idle: 10 }

export function makeBot(skill = 1) {
  const K = skill >= 0.9 ? { delay: 0, dash: true, see: 99, dodge: 1, ring: 6 } : skill >= 0.4 ? { delay: 0.25, dash: false, see: 10, dodge: 0.7, ring: 6 } : { delay: 0.45, dash: false, see: 6, dodge: 0.3, ring: 4 }
  let spin = 1, spinT = 0, last = null, lastT = -9, sx = 0, sz = 0, stuckT = 0, jig = null, side = 1
  const city = makeCityBot()

  function decide(s, t) {
    if (K.delay && last && t - lastT < K.delay) return last
    // Город: за рулём решение целиком своё; пешком к машине вместо точки задания и «сесть».
    let use = false
    if (s.city) {
      const cb = city.decide(s, t)
      if (cb.out) { last = cb.out; lastT = t; return last }
      if (cb.goal) s = { ...s, goal: cb.goal }
      use = !!cb.use
    }
    const v = { x: 0, z: 0 }, add = (x, z, w) => { v.x += x * w; v.z += z * w }
    const [W, D] = s.arena || [17, 12], walls = !!(s.blocks && s.blocks.length)
    const G = s.goal || { type: 'waves', x: 0, z: 0, ring: 6 }
    // Прежний круг у середины площади: волны, отсчёт и боссы без стен.
    const roam = !walls && (G.type === 'waves' || G.type === 'survive' || G.type === 'bossrush')
    let near = 0, cx = 0, cz = 0, cw = 0, urgent = false, nearest = null, nd = 99
    for (const f of s.foes || []) {
      const dx = s.x - f[0], dz = s.z - f[1], d = Math.hypot(dx, dz) || 0.01, role = f[2], st = f[3], r = f[4] || 0.45
      if (st === ST.idle) continue
      if (d < nd) { nd = d - r; nearest = f }
      if (d > K.see && role !== ROLE.shooter) continue
      // Опасность: обычный враг до 6 м, фитиль и удар босса шире и сильнее.
      let R = 5.5 + r, k = 3
      if (st === ST.fuse) { R = 5; k = 9; if (d < 4) urgent = true }
      if (st === ST.slam) { R = 6.5; k = 8; if (d < 5) urgent = true }
      if (role === ROLE.boss) { R = 7.5; k = 4 }
      if (d < R) { const q = 1 - d / R; add(dx / d, dz / d, q * q * k) }
      if (d < 2.4 + r) near++
      // Таран в замахе или в разгоне: вбок с его линии.
      if ((st === ST.aim || st === ST.charge) && d < 13) {
        const px = -dz / d, pz = dx / d, sgn = px * v.x + pz * v.z >= 0 ? 1 : -1
        add(px * sgn, pz * sgn, 3.2 * K.dodge)
        if (d < 6) urgent = true
      }
      if (d < 12) { const w = 1 / (1 + d); cx += f[0] * w; cz += f[1] * w; cw += w }
    }
    // Снаряды: точка наибольшего сближения ближе 1,3 м в ближайшую секунду, уйти вбок.
    for (const p of s.shots || []) {
      const rx = s.x - p[0], rz = s.z - p[1], vv = p[2] * p[2] + p[3] * p[3]
      if (!vv) continue
      const tc = (rx * p[2] + rz * p[3]) / vv
      if (tc < 0 || tc > 1.1) continue
      const qx = rx - p[2] * tc, qz = rz - p[3] * tc, q = Math.hypot(qx, qz)
      if (q < 1.3) { const sp = Math.sqrt(vv); const px = -p[3] / sp, pz = p[2] / sp, sgn = px * qx + pz * qz >= 0 ? 1 : -1; add(px * sgn, pz * sgn, 2.6 * K.dodge * (1 - q / 1.3) + 0.6) }
    }
    const foes = (s.foes || []).length
    const rx = s.x - G.x, rz = s.z - G.z, rd = Math.hypot(rx, rz) || 0.01, ring = Math.min(G.ring, K.ring), go = G.go || [G.x, G.z]
    let moving = false
    // Только ближний бой: идти к ближайшему, пока здоровья хватает и вокруг не толпа.
    if (!s.ranged && nearest && s.hp > s.max * 0.35 && near < 3 && (roam || rd < ring + 4)) {
      const dx = nearest[0] - s.x, dz = nearest[1] - s.z, d = Math.hypot(dx, dz) || 1
      if (d > 1.7) add(dx / d, dz / d, 2.4)
    } else if ((moving = !roam && (rd > ring + 2.5 || G.ring < 1.5))) {
      // К точке цели: по точке обхода стен; к ключу и выходу всегда, к объекту и грузу издалека.
      const dx = go[0] - s.x, dz = go[1] - s.z, dd = Math.hypot(dx, dz) || 1
      add(dx / dd, dz / dd, G.ring < 1.5 ? 2.8 : 2.2)
    } else if (foes) {
      // Круг вокруг точки цели: в сторону, где куча дальше; к радиусу круга тянет слабая пружина.
      if (cw > 0 && t > spinT) { const kx = cx / cw - s.x, kz = cz / cw - s.z; spin = (-rz * kx + rx * kz) / rd >= 0 ? -1 : 1; spinT = t + 1.2 }
      add(-rz / rd * spin, rx / rd * spin, 1.3)
      add(rx / rd, rz / rd, (ring - rd) * 0.12)
    }
    // Подборы: аптечка при малом здоровье, оружие и припасы, когда рядом тихо (за стенами только близкие).
    let best = null, bw = 0
    for (const p of s.drops || []) {
      const dx = p[0] - s.x, dz = p[1] - s.z, d = Math.hypot(dx, dz) || 0.01
      const want = p[2] === 0 ? (s.hp < s.max * 0.6 ? 4 : 0) : p[2] === 2 ? 3 : s.reserve >= 0 && s.reserve < 40 ? 2 : 0.6
      const w = want / (1 + d * 0.15) * (near > 1 ? 0.4 : 1)
      if (w > bw && d < (walls ? 8 : 16)) { bw = w; best = [dx / d, dz / d] }
    }
    if (best) add(best[0], best[1], bw)
    // Край арены, стены, укрытия и бочки (бочка у врагов взорвётся рядом).
    const edge = walls ? 1.4 : 3.2, wall = (d, x, z) => { if (d < edge) add(x, z, (1 - d / edge) * 4) }
    wall(s.x + W, 1, 0); wall(W - s.x, -1, 0); wall(s.z + D, 0, 1); wall(D - s.z, 0, -1)
    for (const b of s.blocks || []) {
      const dx = s.x - Math.max(b[0] - b[2], Math.min(b[0] + b[2], s.x)), dz = s.z - Math.max(b[1] - b[3], Math.min(b[1] + b[3], s.z)), d = Math.hypot(dx, dz)
      if (d < 1.2 && d > 1e-3) add(dx / d, dz / d, (1 - d / 1.2) * 2.2)
    }
    for (const c of s.covers || []) { const dx = s.x - c[0], dz = s.z - c[1], d = Math.hypot(dx, dz) - c[2]; if (d < 1.6) add(dx / (d + c[2] || 1), dz / (d + c[2] || 1), (1 - Math.max(0, d) / 1.6) * 3) }
    for (const b of s.barrels || []) { const dx = s.x - b[0], dz = s.z - b[1], d = Math.hypot(dx, dz) || 0.01; if (d < 3.4) add(dx / d, dz / d, (1 - d / 3.4) * 2.5) }
    if (s.obj) { const dx = s.x - s.obj.x, dz = s.z - s.obj.z, d = Math.hypot(dx, dz) || 0.01; if (d < s.obj.r + 1) add(dx / d, dz / d, 2) }
    // Застрял (за 1,2 с почти на месте, а бежать надо): 0,7 с шаг вбок.
    if (jig && t < jig.t) add(jig.x, jig.z, 3)
    if (t - stuckT > 1.2) {
      const m0 = Math.hypot(v.x, v.z)
      if ((walls || moving) && (m0 > 0.5 || moving) && Math.hypot(s.x - sx, s.z - sz) < 0.6) { const gx = moving ? go[0] - s.x : v.x, gz = moving ? go[1] - s.z : v.z, gl = Math.hypot(gx, gz) || 1; side = -side; jig = { x: -gz / gl * side, z: gx / gl * side, t: t + 0.7 } }
      sx = s.x; sz = s.z; stuckT = t
    }

    const m = Math.hypot(v.x, v.z)
    const out = {
      mx: m > 0.15 ? v.x / m : 0, mz: m > 0.15 ? v.z / m : 0,
      fire: !!(s.ranged && nearest && nd < 22),
      melee: !!(s.melee && nearest && nd < 2.1),
      dash: !!(K.dash && s.dash && m > 0.15 && (urgent || near >= 3 || (s.hp < s.max * 0.3 && near >= 1))),
    }
    if (use) out.use = true
    last = out; lastT = t
    return out
  }
  return { decide, skill }
}

// Решение в клавиши: 8 направлений, как у человека на клавиатуре (камера смотрит вдоль -z).
export function keysOf(d) {
  return { left: d.mx < -0.38, right: d.mx > 0.38, up: d.mz < -0.38, down: d.mz > 0.38 }
}
