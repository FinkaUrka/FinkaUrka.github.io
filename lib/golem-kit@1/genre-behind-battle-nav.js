/*
 * genre-behind-battle-nav.js: руль и путь техники боя на технике (mode: 'battle') без DOM и three: steerTo ведёт
 * к точке с объездом препятствий, waypoint выбирает ближнюю точку пути по сетке арены. Общие у ИИ техники
 * (genre-behind-battle.js) и у бота проверки (genre-behind-battle-bot.js).
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const fwd = (a) => [-Math.sin(a), -Math.cos(a)]
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz)
// Корпус без своих чисел: как у среднего танка.
const BODY0 = { r: 2.6, track: true }

// Руль к точке с объездом препятствий: { gas, turn } (turn вправо +). Общий у ИИ техники и у бота проверки.
export function steerTo(A, u, gx, gz, o = {}) {
  const dx = gx - u.x, dz = gz - u.z, dist = Math.hypot(dx, dz)
  const want = yawTo(dx, dz), body = u.body || BODY0
  const look = clamp(5 + Math.abs(u.speed || 0) * 0.8, 6, 16)
  const tries = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9, 2.6, -2.6]
  const side = u.side || 1
  let pick = want
  const y = (u.y || 0) + 0.9
  for (const k of tries) {
    const a = want + k * side, f = fwd(a)
    const end = [u.x + f[0] * look, y, u.z + f[1] * look]
    if (A.blocked([u.x, y, u.z], end) >= 0) continue
    const sx = u.x + f[0] * (body.r + 1.2), sz = u.z + f[1] * (body.r + 1.2)
    if (Math.abs(end[0]) > A.half - 4 || Math.abs(end[2]) > A.half - 4) { if (Math.abs(sx) > A.half - 5 || Math.abs(sz) > A.half - 5) continue }
    // Объезжать и живых, и остовы: остов держит так же, как живой (drive), а на сетке пути его нет.
    if (o.avoid && o.avoid.some((w) => w !== u && (w.alive || w.wreck) && Math.hypot(w.x - (u.x + f[0] * 5), w.z - (u.z + f[1] * 5)) < (w.body ? w.body.r : 2.5) + body.r)) continue
    pick = a
    break
  }
  const diff = wrap(pick - (u.yaw || 0))
  const turn = clamp(-diff * 2.4, -1, 1)
  let gas = o.speed === undefined ? 1 : o.speed
  if (body.track) { if (Math.abs(diff) > 1.0) gas *= 0.1; else if (Math.abs(diff) > 0.5) gas *= 0.5 }
  else if (Math.abs(diff) > 1.2) gas *= 0.65
  // through: точка пути, а не конец; у неё не тормозить.
  if (!o.through) {
    if (dist < (o.stop || 3)) gas = 0
    else if (dist < 12) gas *= clamp(dist / 12, 0.35, 1)
  }
  return { gas, turn, dist }
}

// Куда ехать сейчас, чтобы добраться до (gx, gz) в обход стен: прямо, если проезд свободен, иначе по пути
// из A.route (пересчёт раз в 2 с или когда цель сдвинулась). mem: память машины между вызовами.
export function waypoint(A, u, gx, gz, mem, t) {
  if (!A.route || Math.hypot(gx - u.x, gz - u.z) < 6) return [gx, gz]
  if (mem.wt !== undefined && t - mem.wt < 0.25 && mem.wp && Math.hypot(gx - mem.gx, gz - mem.gz) < 3) return mem.wp
  mem.wt = t
  if (A.lineFree(u.x, u.z, gx, gz)) { mem.path = null; mem.wp = [gx, gz]; mem.gx = gx; mem.gz = gz; return mem.wp }
  if (!mem.path || t - mem.pt > 2 || Math.hypot(gx - mem.gx, gz - mem.gz) > 8) {
    mem.path = A.route(u.x, u.z, gx, gz); mem.pt = t
  }
  mem.gx = gx; mem.gz = gz
  const p = mem.path
  if (!p || !p.length) { mem.wp = [gx, gz]; return mem.wp }
  let best = 0
  for (let i = p.length - 1; i > 0; i--) if (A.lineFree(u.x, u.z, p[i][0], p[i][1])) { best = i; break }
  mem.wp = p[best]
  return mem.wp
}
