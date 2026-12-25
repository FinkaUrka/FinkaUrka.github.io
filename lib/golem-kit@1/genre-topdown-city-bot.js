/*
 * genre-topdown-city-bot.js: бот-проходчик города для genre-topdown-bot.js. Видит только снимок боя (state.city и
 * state.goal) и решает: идти к машине и сесть (use), рулить к точке задания по дорогам (state.city.go), тормозить
 * перед перекрёстком и у цели, объезжать машины впереди, сдавать назад, если упёрся, выйти у цели, куда надо пешком.
 * Пешком зажат машинами и стоит: садится в ближнюю и уезжает.
 *   const cb = makeCityBot(); const r = cb.decide(state, seconds)
 *   r.out: решение целиком (за рулём) { mx, mz, brake, use, fire, melee, dash }
 *   r.goal: пешком бот идёт сюда вместо точки задания (к машине); r.use: нажать «сесть»
 */
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

export function makeCityBot() {
  let sx = 0, sz = 0, stuckT = 0, backT = -1, side = 1, braked = false, fx = 0, fz = 0, footT = 0, bestD = 1e9, progT = 0, goalKey = ''

  function drive(s, t) {
    const c = s.city, [x, z, a, v, , burn] = c.car, G = s.goal, fx = Math.cos(a), fz = Math.sin(a)
    const out = { mx: 0, mz: 0, fire: false, melee: false, dash: false, use: false, brake: false }
    // Горит: встать и выйти.
    if (burn) { out.brake = true; out.use = Math.abs(v) < 8; return out }
    const dGoal = Math.hypot(G.x - x, G.z - z)
    // Цель, куда надо пешком: встать рядом и выйти.
    if (G.foot && dGoal < Math.max(8, (G.ring || 0) + 2)) { out.brake = true; out.use = Math.abs(v) < 4; return out }
    const g = c.go || [G.x, G.z], final = Math.abs(g[0] - G.x) + Math.abs(g[1] - G.z) < 0.3
    const dx = g[0] - x, dz = g[1] - z, d = Math.hypot(dx, dz) || 1
    // Упёрся (за секунду не сдвинулся, и не тормозил сам): секунду назад с доворотом.
    if (t < backT) { out.mx = -fx - fz * 0.6 * side; out.mz = -fz + fx * 0.6 * side; sx = x; sz = z; stuckT = t; return out }
    if (t - stuckT > 1) {
      if (Math.hypot(x - sx, z - sz) < 0.5 && !braked) { backT = t + 0.9; side = -side }
      sx = x; sz = z; stuckT = t; braked = false
    }
    // Машина впереди в своей полосе: объехать (правее цели: левее, и наоборот), налетая: тормоз.
    let block = null
    for (const o of c.cars) {
      const ox = o[0] - x, oz = o[1] - z, f = ox * fx + oz * fz, l = fx * oz - fz * ox
      if (f > 1 && f < 7 + Math.max(0, v) * 0.9 && Math.abs(l) < 2.4 && (!block || f < block.f)) block = { f, l, closing: v - o[3] * Math.cos(o[2] - a) }
    }
    let ang = Math.atan2(dz, dx)
    // Цель сзади: разворот на ходу с полным рулём (стик вбок-вперёд), а не задний ход: «назад» у машины игрока —
    // прямой задний ход (genre-topdown-city-drive.js), им бот только выбирается, когда упёрся.
    const behind = wrap(ang - a)
    if (Math.abs(behind) > 2) ang = a + (behind > 0 ? 1.45 : -1.45)
    if (block) {
      ang = a + (block.l < -0.2 ? 0.75 : -0.75)
      if (block.closing > 2 && block.f < 4 + block.closing * 0.6) out.brake = true
    }
    // Перед перекрёстком, у цели и в крутом повороте скорость сбросить.
    if (!final && d < 12 && v > 8.5) out.brake = true
    if (final && dGoal < 14 && v > 9) out.brake = true
    if (Math.abs(wrap(ang - a)) > 1 && v > 9) out.brake = true
    if (out.brake) braked = true
    out.mx = Math.cos(ang); out.mz = Math.sin(ang)
    return out
  }

  function decide(s, t) {
    const c = s.city, G = s.goal
    if (c.car) return { out: drive(s, t) }
    sx = s.x; sz = s.z; stuckT = t
    const dGoal = Math.hypot(G.x - s.x, G.z - s.z), near = c.near
    // Пешком три секунды ни с места, а цель не здесь (зажат машинами погони, пули вязнут в них): сесть в ближнюю.
    if (Math.hypot(s.x - fx, s.z - fz) > 0.7) { fx = s.x; fz = s.z; footT = t }
    if (t - footT > 3 && dGoal > 2.5 && near && near[2] < 3.4 && G.phase !== 'steal0') { footT = t; return { use: true } }
    // Пешком к цели не ближе ни на метр за 4 с (зажат в углу между домом и машиной, топчется туда-сюда): сесть в
    // машину рядом; выход из неё ставит героя по другую сторону.
    const key = G.phase + '|' + Math.round(G.x) + '|' + Math.round(G.z)
    if (key !== goalKey || dGoal < bestD - 1) { goalKey = key; bestD = dGoal; progT = t }
    if (t - progT > 4 && dGoal > 2.5 && near && near[2] < 3.4 && G.phase !== 'steal0') { progT = t; bestD = dGoal; return { use: true } }
    // Угон: цель задания и есть машина, сесть у неё.
    if (G.phase === 'steal0') return { use: dGoal < 3.2 }
    // Далеко до цели, рядом тихо и есть машина: к ней и за руль.
    const fight = (s.foes || []).some((f) => f[3] !== 10 && Math.hypot(f[0] - s.x, f[1] - s.z) < 8)
    if (near && !fight && dGoal > 30 && near[2] < Math.max(45, dGoal)) return { goal: { ...G, x: near[0], z: near[1], ring: 0.5, go: [near[3], near[4]] }, use: near[2] < 3.1 }
    return {}
  }
  return { decide }
}
