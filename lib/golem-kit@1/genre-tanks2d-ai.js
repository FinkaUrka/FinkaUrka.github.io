/*
 * genre-tanks2d-ai.js: враги движка «танки сверху» (genre-tanks2d.js) и общий для них и бота игрока разбор поля, без DOM.
 *
 * Танк-враг раз в 0,3–0,6 с выбирает цель (ближний видимый танк игрока; в обороне чаще штаб) и клетку:
 * перезаряжается или побит, значит в укрытие (клетка рядом, откуда цель не видна, но недалеко от неё); готов к
 * выстрелу, значит на позицию (видно цель, расстояние 2,5–7 клеток, лучше у стены). Цель не видна: к месту, где её видел
 * последний раз, к штабу или к точке игрока. Путь по клеткам (кирпич дороже: на пути его пробивает). Стреляет, когда
 * башня навелась, после короткой реакции; не стреляет, если на линии свой. Застрял: новая клетка.
 *
 *   const ai = makeAI({ S, M, T, D, los, see, path, players, R })   ai.think(tank, dt) -> { mx, my, fire, aim }
 *   coverCell(ctx, t, target)  attackCell(ctx, t, target)  follow(ctx, t, route) -> { mx, my, brick }
 */
import { BRICK, EMPTY, BUSH } from './genre-tanks2d-map.js'

const free = (M, x, y) => { const v = M.at(x, y); return M.inside(x, y) && (v === EMPTY || v === BUSH) }
const cellOf = (o) => [Math.floor(o.x), Math.floor(o.y)]
const taken = (S, t, x, y) => S.tanks.some((k) => k !== t && k.alive && Math.floor(k.x) === x && Math.floor(k.y) === y)

// Ближняя свободная клетка к (x, y) (цель в стене: встать рядом).
export function nearFree(M, x, y) {
  for (let r = 0; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && free(M, x + i, y + j)) return [x + i, y + j]
  return [x, y]
}
// Укрытие: клетка в 4 клетках от танка, откуда цель не видна, не ближе 2,5 к цели; лучше ближняя и у стены.
export function coverCell(ctx, t, g) {
  const { M, S, los } = ctx, [tx, ty] = cellOf(t)
  let best = null, bs = 1e9
  for (let y = ty - 4; y <= ty + 4; y++) for (let x = tx - 4; x <= tx + 4; x++) {
    if (!free(M, x, y) || taken(S, t, x, y)) continue
    const d = Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y)
    if (d < 2.5 || d > 9 || los(x + 0.5, y + 0.5, g.x, g.y)) continue
    const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => M.blocksSight(x + a, y + b)) ? -1.5 : 0
    const s = Math.abs(x - tx) + Math.abs(y - ty) + wall + (d > 6 ? (d - 6) * 0.6 : 0)
    if (s < bs) { bs = s; best = [x, y] }
  }
  return best
}
// Позиция для выстрела: видно цель, 2,5–7 клеток до неё; лучше ближняя, у стены, около 4,5 клеток.
export function attackCell(ctx, t, g, rad = 5) {
  const { M, S, los } = ctx, [tx, ty] = cellOf(t)
  let best = null, bs = 1e9
  for (let y = ty - rad; y <= ty + rad; y++) for (let x = tx - rad; x <= tx + rad; x++) {
    if (!free(M, x, y) || taken(S, t, x, y)) continue
    const d = Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y)
    if (d < 2.5 || d > 7 || !los(x + 0.5, y + 0.5, g.x, g.y)) continue
    const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => M.blocksSight(x + a, y + b)) ? -1.5 : 0
    const s = Math.abs(x - tx) + Math.abs(y - ty) + wall + Math.abs(d - 4.5) * 0.4
    if (s < bs) { bs = s; best = [x, y] }
  }
  return best
}
// Ехать по маршруту: к середине следующей клетки; следующая кирпич: стоять и пробивать.
export function follow(ctx, t, route) {
  const { M } = ctx
  if (!route || route.length < 2) {
    if (route && route.length === 1) { const dx = route[0][0] + 0.5 - t.x, dy = route[0][1] + 0.5 - t.y; if (Math.hypot(dx, dy) > 0.18) return { mx: dx, my: dy, brick: null, done: false } }
    return { mx: 0, my: 0, brick: null, done: true }
  }
  const [cx, cy] = cellOf(t)
  let i = route.findIndex((p) => p[0] === cx && p[1] === cy)
  if (i < 0) i = 0
  const here = route[i], next = route[Math.min(route.length - 1, i + 1)]
  // Сначала к середине своей клетки, если ушли вбок от оси (иначе цепляем угол).
  const axisX = next[0] !== here[0], off = axisX ? t.y - (here[1] + 0.5) : t.x - (here[0] + 0.5)
  if (M.at(next[0], next[1]) === BRICK) return { mx: next[0] - here[0], my: next[1] - here[1], brick: next, done: false }
  let mx = next[0] + 0.5 - t.x, my = next[1] + 0.5 - t.y
  if (Math.abs(off) > 0.22) { if (axisX) my = -off * 3; else mx = -off * 3 }
  return { mx, my, brick: null, done: i >= route.length - 1 }
}
// Свой на линии выстрела.
export function friendInLine(S, t, a, dist) {
  const cx = Math.cos(a), cy = Math.sin(a)
  return S.tanks.some((k) => {
    if (k === t || !k.alive || k.team !== t.team) return false
    const dx = k.x - t.x, dy = k.y - t.y, along = dx * cx + dy * cy
    return along > 0 && along < dist && Math.abs(dx * cy - dy * cx) < k.r + 0.15
  })
}

export function makeAI(ctx) {
  const { S, M, T, D, see, path, players, R } = ctx
  // В тумане враги тоже видят недалеко (не дальше, чем игрок видит сквозь туман), иначе бьют из темноты (баланс 04.12).
  const sight = T.fog && T.fog.on ? Math.min(9, T.fog.radius - 0.3) : 9
  function target(t) {
    // Свои цели: танки игроков (в дуэли и соперник), штаб в обороне.
    let best = null, bd = 1e9
    for (const p of S.tanks) {
      if (!p.alive || p.team === t.team || p.inv > 1.2) continue
      const d = Math.hypot(p.x - t.x, p.y - t.y)
      if (see(t, p, sight) && d < bd) { bd = d; best = { x: p.x, y: p.y, tank: p, seen: true } }
    }
    const H = S.hq.me && t.team === 1 ? S.hq.me : null
    if (H && H.hp > 0) {
      const q = ctx.hqAim(H, t.x, t.y), hd = Math.hypot(q.x - t.x, q.y - t.y), hs = ctx.los(t.x, t.y, q.x, q.y) && hd < 8
      // Половина врагов идёт на штаб, если игрок не рядом.
      if ((t.id % 3 === 0 || !best || bd > 6) && (hs || !best)) return { x: q.x, y: q.y, hq: H, seen: hs }
    }
    return best
  }
  function home(t) {
    if (S.hq.me && t.team === 1 && S.hq.me.hp > 0) return [S.hq.me.cx + (t.id % 2), S.hq.me.cy - 1]
    const alive = players.filter((p) => p.alive)
    const p = alive.length ? alive[t.id % alive.length] : null
    // Защитники штаба врага держатся у него, пока игрок далеко.
    if (S.hq.foe && t.team === 1 && p && Math.hypot(p.x - S.hq.foe.x, p.y - S.hq.foe.y) > 8 && t.id % 3 !== 0) return [S.hq.foe.cx + (t.id % 2 ? -2 : 3), S.hq.foe.cy + 3]
    if (p) return cellOf(p)
    return M.spawn.me[0]
  }
  function plan(t, a) {
    const g = target(t)
    let goal = null
    a.g = g
    if (g && g.seen) {
      a.mem = { x: g.x, y: g.y, t: S.t }
      if (!a.seenAt) a.seenAt = S.t
      const ready = t.cd <= 0.3, hurt = t.max > 1 && t.hp <= t.max * 0.34
      const smart = T.difficulty !== 'easy' || t.id % 2 === 0
      if ((!ready || hurt) && smart && !g.hq) goal = coverCell(ctx, t, g)
      // Видит, но дальше выстрела: подъехать (иначе оба стоят и ждут друг друга).
      const gd = Math.hypot(g.x - t.x, g.y - t.y)
      if (!goal) goal = ctx.los(t.x, t.y, g.x, g.y) && gd > 2 && gd < Math.min(7, sight) ? cellOf(t) : attackCell(ctx, t, g) || [Math.floor(g.x), Math.floor(g.y)]
    } else {
      a.seenAt = 0
      if (a.mem && S.t - a.mem.t < 6) goal = [Math.floor(a.mem.x), Math.floor(a.mem.y)]
      else goal = a.wander && S.t < a.wanderT ? a.wander : home(t)
    }
    if (a.stuck > 1.6) { a.wander = [Math.floor(R() * M.w), Math.floor(R() * M.h)]; a.wanderT = S.t + 4; goal = a.wander; a.stuck = 0 }
    a.route = path(cellOf(t), goal) || path(cellOf(t), home(t))
  }
  function think(t, dt) {
    const a = t.ai || (t.ai = { next: R() * 0.3, route: null, stuck: 0, lx: t.x, ly: t.y, g: null, mem: null, seenAt: 0 })
    if ((a.next -= dt) <= 0) { a.next = 0.3 + R() * 0.3; plan(t, a) }
    const out = { mx: 0, my: 0, fire: false, aim: t.hull }
    const f = follow(ctx, t, a.route)
    out.mx = f.mx; out.my = f.my
    // Застрял: стоит на месте, хотя хочет ехать.
    const moved = Math.hypot(t.x - a.lx, t.y - a.ly)
    a.lx = t.x; a.ly = t.y
    a.stuck = (f.mx || f.my) && !f.brick && moved < 0.2 * dt ? a.stuck + dt : Math.max(0, a.stuck - dt)
    const g = a.g
    if (g && g.seen) {
      const live = g.tank ? g.tank : ctx.hqAim(g.hq, t.x, t.y)
      const lead = T.difficulty === 'hard' && g.tank ? 0.25 : 0
      const gx = live.x + (g.tank ? Math.cos(g.tank.hull) * g.tank.v * lead : 0), gy = live.y + (g.tank ? Math.sin(g.tank.hull) * g.tank.v * lead : 0)
      if (!a.jit || S.t > a.jitT) { a.jit = (R() - 0.5) * 2 * D.aim; a.jitT = S.t + 0.8 }
      out.aim = Math.atan2(gy - t.y, gx - t.x) + a.jit
      const d = Math.hypot(gx - t.x, gy - t.y)
      const sees = g.tank ? see(t, g.tank, sight) : ctx.los(t.x, t.y, live.x, live.y)
      if (sees && d < Math.min(7.5, sight) && t.aimed && S.t - a.seenAt > D.react && !friendInLine(S, t, out.aim, d)) out.fire = true
    } else if (f.brick) {
      out.aim = Math.atan2(f.brick[1] + 0.5 - t.y, f.brick[0] + 0.5 - t.x)
      if (t.aimed && !friendInLine(S, t, out.aim, 1.5)) out.fire = true
    }
    // Нечего делать, но кирпич прямо по курсу на пути: тоже пробивать.
    if (f.brick && !out.fire && t.aimed && Math.abs(out.aim - Math.atan2(f.brick[1] + 0.5 - t.y, f.brick[0] + 0.5 - t.x)) < 0.1) out.fire = true
    return out
  }
  return { think, plan, target }
}
