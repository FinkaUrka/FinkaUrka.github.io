/*
 * genre-td-bot.js: бот-проверщик движка «защита башнями». Без DOM: на node проходит игру через sim напрямую
 * (тесты), в браузере его решения жмёт ядро клавишами игрока (genre-td-core.js).
 *
 *   const ai = makeBot(T, M, skill)
 *   ai.decide(snapshot) -> { act: 'build', kind, x, y } | { act: 'upgrade', uid, x, y } | { act: 'wave' } | { act: 'speed' } | { act: 'wait' }
 *   playSim(sim, { seconds, skill }) -> snapshot в конце (бот до победы или поражения без браузера)
 *
 * Где ставить: клетка, из которой башня накрывает больше всего дороги (летающих — их прямую), поддержка рядом
 * с большим числом башен. Что ставить: очередь типов с учётом башен темы, против летающих — если в следующей
 * волне они есть. Улучшает самые полезные башни, когда башен уже хватает на номер волны.
 */
import { TOWERS, towerStats, upCost } from './genre-td-data.js'
import { PLOT } from './genre-td-map.js'

const ORDER = ['gun', 'gun', 'cannon', 'frost', 'gun', 'tesla', 'sniper', 'cannon', 'poison', 'support', 'tesla', 'gun', 'sniper', 'cannon', 'support', 'frost', 'poison', 'tesla']

export function makeBot(T, M, skill = 1) {
  const have = new Set(T.towers.map((t) => t.id))
  const order = ORDER.filter((k) => have.has(k))
  const fill = [...have].filter((k) => k !== 'support')
  // Точки дороги через полклетки и прямые летающих: из них считается охват клетки.
  const road = [], air = []
  for (const p of M.paths) for (let d = 1; d < p.len; d += 0.5) { const pt = at(p, d); road.push([pt[0], pt[1], d / p.len]) }
  for (let i = 0; i < M.paths.length; i++) { const p = M.fly(i); for (let d = 0.5; d < p.len; d += 0.5) { const pt = at(p, d); air.push([pt[0], pt[1]]) } }
  const cover = new Map()
  function coverOf(k, kind) {
    const key = k + kind
    if (cover.has(key)) return cover.get(key)
    const x = k % M.W + 0.5, y = Math.floor(k / M.W) + 0.5, r = towerStats(kind, 1).range
    let c = 0
    for (const [px, py, f] of road) if (Math.hypot(px - x, py - y) <= r) c += 0.6 + f * 0.4
    if (TOWERS[kind].air) for (const [px, py] of air) if (Math.hypot(px - x, py - y) <= r) c += 0.35
    // Пушке и льду лучше там, где дорога петляет (накрывает два участка).
    cover.set(key, c)
    return c
  }
  let built = 0
  function bestPlot(s, kind) {
    const taken = new Set(s.towers.map((t) => t.x + t.y * M.W))
    let best = -1, bv = -1
    for (const k of M.plots) {
      if (taken.has(k) || M.cell[k] !== PLOT) continue
      let v
      if (kind === 'support') {
        const x = k % M.W, y = Math.floor(k / M.W)
        v = s.towers.filter((t) => t.kind !== 'support' && Math.hypot(t.x - x, t.y - y) <= 1.6).reduce((a, t) => a + t.lv, 0) * 10 + coverOf(k, 'gun') * 0.01
      } else v = coverOf(k, kind)
      if (v > bv) { bv = v; best = k }
    }
    return best < 0 ? null : { x: best % M.W, y: Math.floor(best / M.W), v: bv }
  }
  function nextKind(s) {
    const flyers = s.next && s.next.list.some((g) => g.role === 'flying')
    const airTowers = s.towers.filter((t) => TOWERS[t.kind].air && TOWERS[t.kind].dmg > 0).length
    if (flyers && airTowers < 2 + s.wave / 6) { const k = ['gun', 'tesla', 'sniper'].find((x) => have.has(x)); if (k) return k }
    const n = s.towers.length
    if (n < order.length) return order[n]
    return fill[(n + built) % fill.length]
  }
  let sped = false
  function decide(s) {
    if (!s || s.won || s.lost) return { act: 'wait' }
    if (!sped && s.speed < 2) { sped = true; return { act: 'speed' } }
    const kind = nextKind(s)
    const want = Math.min(M.plots.length, Math.round(3 + s.wave * (skill < 1 ? 0.7 : 0.75)))
    // Улучшение: когда башен хватает, или улучшение выгоднее новой башни.
    const ups = s.towers.filter((t) => t.up != null && t.kind !== 'support').sort((a, b) => a.lv - b.lv || b.kills - a.kills)
    const up = ups.find((t) => t.up <= s.gold)
    if (s.towers.length >= want && up) return { act: 'upgrade', uid: up.uid, x: up.x, y: up.y }
    if (s.gold >= TOWERS[kind].cost) {
      const p = bestPlot(s, kind)
      if (p) { built++; return { act: 'build', kind, x: p.x, y: p.y } }
    }
    if (s.towers.length >= want * 0.7 && up && s.gold >= up.up) return { act: 'upgrade', uid: up.uid, x: up.x, y: up.y }
    // Волна раньше: в начале, когда башни стоят, и в перерыве, когда поле чистое и жизни целы.
    if (s.early >= 0 && s.phase === 'prep' && s.towers.length >= 2) return { act: 'wave' }
    if (s.early >= 0 && s.phase === 'gap' && !s.enemies.length && s.lives >= s.lives0 * 0.7 && skill >= 0.9 && s.gold < 60) return { act: 'wave' }
    return { act: 'wait' }
  }
  return { decide, bestPlot, coverOf }
}

function at(p, d) {
  const { pts, cum } = p
  let i = 1
  while (i < pts.length - 1 && cum[i] < d) i++
  const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, t = Math.max(0, Math.min(1, (d - cum[i - 1]) / L))
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

// Действие бота прямо в симуляции (тесты и перемотка точек проверки).
export function apply(sim, a) {
  if (a.act === 'build') return !!sim.build(a.kind, a.x, a.y)
  if (a.act === 'upgrade') return sim.upgrade(a.uid)
  if (a.act === 'wave') return sim.callWave() >= 0
  if (a.act === 'speed') { sim.setSpeed(2); return true }
  return false
}

// Игра ботом без браузера: решения раз в think секунд игры.
export function playSim(sim, o = {}) {
  const ai = makeBot(sim.T, sim.M, o.skill == null ? 1 : o.skill)
  const think = o.think || 0.4, limit = o.seconds || 3600
  let acc = 0
  for (let t = 0; t < limit; t += 0.05) {
    const s = sim.S
    if (s.won || s.lost) break
    acc += 0.05 * s.speed
    if (acc >= think) { acc = 0; for (let k = 0; k < 3; k++) { const a = ai.decide(sim.snapshot()); if (a.act === 'wait' || !apply(sim, a)) break } }
    sim.step(0.05)
  }
  return sim.snapshot()
}
export { upCost }
