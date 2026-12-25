/*
 * genre-match3-levels.js: уровни дороги из темы и зерна (genre-match3.js). Без DOM.
 *
 *   makeLevels(T) -> [{ index, w, h, cells, colors, goals, moves, time, drop, stars, shape, line }]
 *
 * Цели идут по кругу из T.goals: первый уровень лёгкий (собрать или очки), дальше по одной новой цели, у последнего
 * две. Препятствие цели (лёд, желе, ящики) встаёт на поле само; с третьего уровня к цели добавляется ещё одно
 * препятствие из T.obstacles, так что каждое встречается хоть раз. Форма поля из T.shapes, без повторов подряд.
 * Препятствия ставятся зеркально (поле выглядит нарисованным), не в верхней клетке столбца (оттуда падают новые
 * фишки) и, если надо спускать предметы, не у нижнего края. Свой уровень темы (T.levels[i]) заменяет то, что задал.
 */
import { makeRng } from './genre-match3-board.js'
import { GOAL_NEEDS } from './genre-match3-theme.js'

// Формы поля: . клетка, _ дыра (тот же язык, что board в теме).
export const SHAPE_ROWS = {
  rect: ['........', '........', '........', '........', '........', '........', '........', '........'],
  wide: ['.........', '.........', '.........', '.........', '.........', '.........', '.........'],
  tall: ['.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......'],
  diamond: ['__.....__', '_......._', '.........', '.........', '.........', '.........', '.........', '_......._', '__.....__'],
  cross: ['__.....__', '__.....__', '.........', '.........', '.........', '.........', '.........', '__.....__', '__.....__'],
  hourglass: ['........', '........', '_......_', '__....__', '__....__', '__....__', '_......_', '........', '........'],
  heart: ['_..._..._', '.........', '.........', '.........', '.........', '_......._', '__.....__', '___...___'],
  ring: ['.........', '.........', '.........', '...___...', '...___...', '...___...', '.........', '.........', '.........'],
  arch: ['.........', '.........', '.........', '.........', '.........', '...___...', '...___...', '...___...'],
  stairs: ['.....___', '......__', '......._', '........', '........', '_.......', '__......', '___.....'],
  twin: ['.........', '.........', '...._....', '...._....', '...._....', '...._....', '.........', '.........'],
}
const BASE_MOVES = { collect: 18, score: 18, ice: 22, jelly: 23, crate: 24, drop: 27 }

function cellOf(ch) {
  return {
    on: ch !== '_', ice: ch === 'i' ? 1 : ch === 'I' ? 2 : 0, crate: ch === 'c' ? 1 : ch === 'C' ? 2 : 0, chain: ch === 'l' ? 1 : 0,
    jelly: ch === 'j' ? 1 : ch === 'J' ? 2 : 0, item: ch === 'd',
  }
}

// Порядок целей по уровням: [[вид], ...], у последнего два вида.
export function goalPlan(goals, n) {
  const first = goals.includes('collect') ? 'collect' : goals.includes('score') ? 'score' : goals[0]
  const ring = [first, ...goals.filter((g) => g !== first)]
  const out = []
  for (let i = 0; i < n - 1; i++) out.push([ring[i % ring.length]])
  const seen = new Set(out.flat())
  const missing = ring.filter((g) => !seen.has(g))
  const hard = ring.filter((g) => g !== 'score' && g !== 'collect')
  const last = [...missing, ...hard.slice().reverse(), ...ring.slice().reverse()].filter((g, i, a) => a.indexOf(g) === i).slice(0, Math.min(2, ring.length))
  out.push(last)
  return out
}

// Добавочное препятствие уровня: с третьего уровня, сначала те, что иначе не встретятся.
export function extraPlan(obstacles, plan) {
  const shown = new Set(plan.flat().map((g) => GOAL_NEEDS[g]).filter(Boolean))
  const order = [...obstacles.filter((o) => !shown.has(o)), ...obstacles.filter((o) => shown.has(o))]
  let k = 0
  return plan.map((gs, i) => {
    if (i < 2 || !order.length) return null
    const own = gs.map((g) => GOAL_NEEDS[g]).filter(Boolean)
    for (let t = 0; t < order.length; t++) { const o = order[(k + t) % order.length]; if (!own.includes(o)) { k = (k + t + 1) % order.length; return o } }
    return null
  })
}

export function makeLevels(T) {
  const n = T.map.levels, rnd = makeRng(T.seed * 977 + 31)
  const plan = goalPlan(T.goals, n), extra = extraPlan(T.obstacles, plan)
  const shapes = []
  for (let i = 0; i < n; i++) {
    if (i === 0) { shapes.push(T.shapes.includes('rect') ? 'rect' : T.shapes[0]); continue }
    const pool = T.shapes.filter((s) => s !== shapes[i - 1])
    shapes.push((pool.length ? pool : T.shapes)[Math.floor(rnd() * (pool.length || T.shapes.length))])
  }
  return plan.map((kinds, i) => buildLevel(T, i, n, kinds, extra[i], shapes[i], rnd))
}

function buildLevel(T, i, n, kinds, extra, shape0, rnd) {
  const ex = T.levels[i] || {}
  const p = n > 1 ? i / (n - 1) : 0
  const shape = ex.board ? 'custom' : ex.shape || shape0
  const rows = ex.board || SHAPE_ROWS[shape] || SHAPE_ROWS.rect
  const h = rows.length, w = rows[0].length
  const cells = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(cellOf(rows[y][x] || '_'))
  const goalKinds = ex.goals ? ex.goals.map((g) => g.kind) : kinds
  const isDrop = goalKinds.includes('drop')
  // Препятствия: своё у цели и добавочное; свой board темы уже их содержит.
  if (!ex.board) {
    const want = ex.obstacles ? ex.obstacles.slice() : [...new Set([...goalKinds.map((g) => GOAL_NEEDS[g]).filter(Boolean), ...(extra ? [extra] : [])])]
    for (const o of want) place(cells, w, h, o, amount(o, p, goalKinds.includes(o)), p, isDrop, rnd)
    if (isDrop) for (const x of pickCols(cells, w, h, 1 + (p > 0.5 ? 1 : 0), rnd)) { const c = cells[firstOn(cells, w, h, x)]; c.item = true }
  }
  const count = (k) => cells.filter((c) => c.on && c[k] > 0).length
  const colors = Math.min(T.tiles.length, ex.colors || (i === 0 ? 4 : T.difficulty === 'hard' && p > 0.5 ? 6 : 5))
  const goals = (ex.goals || kinds.map((kind) => ({ kind }))).map((g, j) => goalOf(g, j, i, p, cells, colors, count, rnd))
  const placed = cells.filter((c) => c.on && c.item).length
  const dropGoal = goals.find((g) => g.kind === 'drop')
  const drop = dropGoal ? Math.max(dropGoal.n, placed) : 0
  if (dropGoal) dropGoal.n = drop
  let moves = Math.max(...goals.map((g) => BASE_MOVES[g.kind])) + (goals.length > 1 ? 9 : 0) + Math.round(p * 3)
  moves += T.difficulty === 'easy' ? 5 : T.difficulty === 'hard' ? -3 : 0
  if (shape !== 'rect' && shape !== 'wide' && shape !== 'tall') moves += 2
  if (ex.moves) moves = ex.moves
  moves = Math.max(8, Math.min(60, moves))
  const timed = ex.time ? true : ex.moves ? false : T.limit === 'time' || (T.limit === 'mix' && i % 3 === 2)
  const time = timed ? ex.time || Math.round((moves * 4.5) / 5) * 5 : 0
  const area = cells.filter((c) => c.on && !c.crate).length
  for (const g of goals) if (g.kind === 'score' && !g.n) g.n = Math.round((moves * (timed ? 2.3 : 2.1) * area) / 50) * 50
  const scoreGoal = goals.find((g) => g.kind === 'score')
  // Звёзды по очкам: вторая и третья (первая за саму победу). Финал добавляет очки за каждый оставшийся ход.
  const base = scoreGoal ? scoreGoal.n * 1.2 : moves * 130
  const stars = [Math.round(base / 50) * 50, Math.round((base * 1.55) / 50) * 50]
  return {
    index: i, w, h, cells, colors, goals, moves: timed ? 0 : moves, time, drop, stars, shape,
    line: ex.line || T.hero.lines[i % T.hero.lines.length],
  }
}

function goalOf(g, j, i, p, cells, colors, count, rnd) {
  const kind = g.kind
  if (kind === 'collect') return { kind, tile: g.tile !== undefined ? Math.min(g.tile, colors - 1) : (i * 2 + j) % colors, n: g.n || (colors <= 4 ? 24 : Math.round(18 + 12 * p)) }
  if (kind === 'score') return { kind, n: g.n || 0 }
  if (kind === 'drop') return { kind, n: g.n || 2 + Math.round(2 * p) }
  const have = count(kind)
  return { kind, n: Math.max(1, Math.min(g.n || have, have || 1)) }
}

const amount = (o, p, goal) => {
  const k = goal ? 1 : 0.5
  return Math.round(({ ice: 10 + 8 * p, jelly: 12 + 12 * p, crate: 6 + 6 * p, chain: 4 + 4 * p })[o] * k)
}
const firstOn = (cells, w, h, x) => { for (let y = 0; y < h; y++) if (cells[y * w + x].on) return y * w + x; return -1 }
const lastOn = (cells, w, h, x) => { for (let y = h - 1; y >= 0; y--) if (cells[y * w + x].on) return y * w + x; return -1 }
const free = (c) => c.on && !c.ice && !c.crate && !c.chain && !c.jelly && !c.item

function pickCols(cells, w, h, k, rnd) {
  const cols = []
  for (let x = 0; x < w; x++) if (firstOn(cells, w, h, x) >= 0 && lastOn(cells, w, h, x) - firstOn(cells, w, h, x) >= 4 * w) cols.push(x)
  const out = []
  for (let t = 0; t < 40 && out.length < k && cols.length; t++) { const x = cols[Math.floor(rnd() * cols.length)]; if (!out.includes(x) && !out.some((o) => Math.abs(o - x) < 2)) out.push(x) }
  return out
}

// Зеркальная расстановка препятствия o в n клеток полосы строк по виду.
function place(cells, w, h, o, n, p, isDrop, rnd) {
  const band = { ice: [0.25, 0.8], jelly: [0.4, 1], crate: isDrop ? [0.3, 0.62] : [0.4, 0.88], chain: [0.15, 0.85] }[o]
  const y0 = Math.max(1, Math.floor(h * band[0])), y1 = Math.min(isDrop && o !== 'jelly' ? h - 2 : h, Math.ceil(h * band[1]))
  const ok = (x, y) => {
    const i = y * w + x, c = cells[i]
    if (!c || !free(c)) return false
    if (o !== 'jelly' && firstOn(cells, w, h, x) === i) return false
    if (isDrop && o !== 'jelly' && lastOn(cells, w, h, x) === i) return false
    // В ряду не больше трети клеток под препятствием, которое держит фишки: иначе сверху вниз не пройти.
    if (o !== 'jelly' && cells.slice(y * w, y * w + w).filter((d) => d.crate || d.ice || d.chain).length >= Math.max(2, Math.floor(w / 3))) return false
    // Препятствия не стопкой в столбце: иначе клетки под ними не получают фишек.
    const hard = (d) => d && d.on && (d.crate || d.ice || d.chain)
    if (o !== 'jelly' && (hard(cells[(y - 1) * w + x]) || hard(cells[(y + 1) * w + x]))) return false
    return true
  }
  const two = (o === 'ice' && p > 0.3) || (o === 'jelly' && p > 0.5) || (o === 'crate' && p > 0.5)
  let left = n
  for (let t = 0; t < 400 && left > 0; t++) {
    const edge = o === 'crate' || o === 'ice' ? 1 : 0
    const y = y0 + Math.floor(rnd() * Math.max(1, y1 - y0)), x = edge + Math.floor(rnd() * (Math.ceil(w / 2) - edge))
    const xs = x === w - 1 - x ? [x] : [x, w - 1 - x]
    if (!xs.every((X) => ok(X, y))) continue
    const lv = two && rnd() < 0.35 ? 2 : 1
    for (const X of xs) { const c = cells[y * w + X]; c[o] = o === 'chain' ? 1 : lv; left-- }
  }
}
