/*
 * genre-tanks2d-map.js: арена движка «танки сверху» (genre-tanks2d.js) из зерна, без DOM: клетки, точки появления, штабы.
 *
 * Клетки: EMPTY пол, BRICK кирпич (рушится, у клетки прочность), STEEL сталь (держит обычный снаряд, бронебой её
 * ломает, рикошет по теме), WATER вода (танк не проедет, снаряд пролетит), BUSH кусты (танк в них не виден издали), HQ
 * штаб (2 на 2). Раскладка зеркальная слева направо (бой, оборона, штурм) или поворотом на 180° (дуэль, честно обоим):
 * куски стен (линии, углы, блоки, кольца) по плотности укрытий темы, пруды, кусты; свои и вражеские точки появления
 * чистые; путь от игрока до каждой вражеской точки и до штаба есть (кирпич считается проходом: его можно пробить).
 *
 *   const M = makeMap(T, { seed, stage })   M.w M.h M.cells M.hp M.spawn { me: [[x, y]], foe: [[x, y]] } M.hq { me, foe }
 *   M.solid(x, y)  M.at(x, y)  M.blocksShot(x, y)  M.blocksSight(x, y)
 */
export const EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, BUSH = 4, HQ = 5
export const SIZE = { small: [15, 11], medium: [19, 13], large: [25, 17] }
export const BRICK_HP = 3, STEEL_HP = 4
// Арена по экрану w на h точек (CSS), клетка как в layoutOf (genre-tanks2d-view.js): на узком экране (телефон
// вертикально, у средней арены клетка меньше 22 точек) арена малая, какой бы size ни был в теме (баланс 04.12).
export function arenaFor(size, w, h) {
  if (!(w > 0 && h > 0)) return size
  const [aw, ah] = SIZE.medium
  return Math.min(w / (aw + 1.4), (h * 0.9) / (ah + 1.8)) < 22 ? 'small' : size
}
const COVER = { low: 0.11, normal: 0.17, high: 0.24 }

export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// Куски стен: клетки от точки (dx, dy).
const PIECES = [
  [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[0, 0]], [[0, 0], [1, 0]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]],
]

function build(T, R, mode) {
  const [W, H] = SIZE[T.arena.size] || SIZE.medium
  const cells = new Uint8Array(W * H), keep = new Uint8Array(W * H)
  const idx = (x, y) => y * W + x
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H
  const duel = mode === 'duel'
  const cx = Math.floor(W / 2)
  // Свои внизу, враги сверху; в дуэли угол на угол.
  const me = duel ? [[1, H - 2], [3, H - 2]] : [[cx - 2, H - 2], [cx + 2, H - 2]]
  const foe = duel ? [[W - 2, 1], [W - 4, 1]] : [[1, 1], [cx, 1], [W - 2, 1]]
  const hq = { me: mode === 'defend' ? [cx - 1, H - 2] : null, foe: mode === 'assault' ? [cx - 1, 0] : null }
  if (mode === 'defend') { me[0] = [cx - 3, H - 2]; me[1] = [cx + 2, H - 2] }
  if (mode === 'assault') { foe.length = 0; foe.push([2, 1], [W - 3, 1], [cx - 3, 2], [cx + 2, 2]) }
  // Чистые места: вокруг точек появления и штабов.
  const clear = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (inb(x + i, y + j)) keep[idx(x + i, y + j)] = 1 }
  for (const p of me.concat(foe)) clear(p[0], p[1], 1)
  // Зеркало: слева направо или поворотом на 180°.
  const twin = (x, y) => (duel ? [W - 1 - x, H - 1 - y] : [W - 1 - x, y])
  const put = (x, y, v) => {
    for (const [a, b] of [[x, y], twin(x, y)]) if (inb(a, b) && !keep[idx(a, b)] && cells[idx(a, b)] === EMPTY) cells[idx(a, b)] = v
  }
  // Пруды и кусты раньше стен: стены их не трогают.
  if (T.arena.water) {
    const n = 1 + Math.floor(R() * (T.arena.size === 'large' ? 3 : 2))
    for (let k = 0; k < n; k++) {
      const w = 2 + Math.floor(R() * 2), h = 1 + Math.floor(R() * 2), x = 1 + Math.floor(R() * (Math.floor(W / 2) - w - 1)), y = 2 + Math.floor(R() * (H - h - 4))
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, WATER)
    }
  }
  if (T.arena.bushes) {
    const n = 2 + Math.floor(R() * 3)
    for (let k = 0; k < n; k++) {
      let x = Math.floor(R() * Math.ceil(W / 2)), y = 1 + Math.floor(R() * (H - 2))
      for (let s = 0; s < 3 + Math.floor(R() * 4); s++) { put(x, y, BUSH); if (R() < 0.5) x += R() < 0.5 ? -1 : 1; else y += R() < 0.5 ? -1 : 1 }
    }
  }
  const want = Math.round(W * H * (COVER[T.arena.cover] || COVER.normal))
  let placed = 0
  for (let tries = 0; tries < 400 && placed < want; tries++) {
    const pc = PIECES[Math.floor(R() * PIECES.length)], x = Math.floor(R() * Math.ceil(W / 2)), y = 1 + Math.floor(R() * (H - 2))
    const steel = T.arena.steel && R() < 0.22
    for (const [dx, dy] of pc) { const a = x + dx, b = y + dy; if (inb(a, b) && !keep[idx(a, b)] && cells[idx(a, b)] === EMPTY) { put(a, b, steel ? STEEL : BRICK); placed += 2 } }
  }
  // Штабы: 2 на 2, вокруг кирпичное кольцо (у врага с углами из стали).
  for (const side of ['me', 'foe']) {
    const h = hq[side]
    if (!h) continue
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
      const a = h[0] + i, b = h[1] + j
      if (!inb(a, b)) continue
      const inner = i >= 0 && i <= 1 && j >= 0 && j <= 1
      cells[idx(a, b)] = inner ? HQ : side === 'foe' && (i === -1 || i === 2) && (j === -1 || j === 2) && T.arena.steel ? STEEL : BRICK
      keep[idx(a, b)] = 1
    }
  }
  return { W, H, cells, me, foe, hq }
}

// Путь по клеткам: кирпич проходим (пробивается), сталь и вода нет.
function reach(m, from) {
  const { W, H, cells } = m, seen = new Uint8Array(W * H), q = [from[1] * W + from[0]]
  seen[q[0]] = 1
  while (q.length) {
    const c = q.pop(), x = c % W, y = (c / W) | 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = y + dy, i = b * W + a
      if (a < 0 || b < 0 || a >= W || b >= H || seen[i]) continue
      const v = cells[i]
      if (v === STEEL || v === WATER) continue
      seen[i] = 1
      if (v !== HQ) q.push(i)
    }
  }
  return seen
}

export function makeMap(T, o = {}) {
  const mode = T.mode
  let m = null
  for (let k = 0; k < 24; k++) {
    const R = rng((o.seed || T.seed || 7) * 7919 + (o.stage || 0) * 104729 + k * 31)
    m = build(T, R, mode)
    const seen = reach(m, m.me[0])
    const goals = m.foe.concat(m.me.slice(1))
    if (m.hq.foe) goals.push(m.hq.foe)
    if (m.hq.me) goals.push(m.hq.me)
    if (goals.every((p) => seen[p[1] * m.W + p[0]])) break
    if (k === 23) for (let i = 0; i < m.cells.length; i++) if (m.cells[i] === STEEL || m.cells[i] === WATER) m.cells[i] = EMPTY
  }
  const { W, H, cells } = m
  const hp = new Uint8Array(W * H)
  for (let i = 0; i < cells.length; i++) hp[i] = cells[i] === BRICK ? BRICK_HP : cells[i] === STEEL ? STEEL_HP : 0
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? STEEL : cells[y * W + x])
  const M = {
    w: W, h: H, cells, hp,
    spawn: { me: m.me, foe: m.foe },
    hq: { me: m.hq.me, foe: m.hq.foe },
    at,
    // Танк не проедет: стены, вода, штаб, за краем.
    solid: (x, y) => { const v = at(x, y); return v === BRICK || v === STEEL || v === WATER || v === HQ },
    blocksShot: (x, y) => { const v = at(x, y); return v === BRICK || v === STEEL || v === HQ },
    blocksSight: (x, y) => { const v = at(x, y); return v === BRICK || v === STEEL || v === HQ },
    inside: (x, y) => x >= 0 && y >= 0 && x < W && y < H,
  }
  return M
}
