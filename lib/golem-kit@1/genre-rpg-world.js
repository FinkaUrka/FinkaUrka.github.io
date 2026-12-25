/*
 * genre-rpg-world.js: мир главы по клеткам для движка genre-rpg.js, без DOM. Карта из темы и зерна: комнаты и коридоры
 * (dungeon station ruins) или поляны с неровным краем (forest cave) на сетке участков 4 x 3; старт слева, зал вожака
 * справа за воротами (закрыты, пока не сделано задание), между ними комнаты с группами врагов, предметы задания в
 * дальних комнатах, зелья, ящики с золотом, колонны и деревья как укрытия, источники света.
 *
 *   const W = makeWorld(T, chapter, seed)
 *   W.w W.h W.t (Uint8Array: FLOOR WALL GATE PILLAR)  W.rooms  W.start  W.boss  W.chest  W.gate [клетки]
 *   W.spawns [{ x, y, k }]  W.items [{ x, y, kind: quest | potion }]  W.crates  W.decor  W.lights [{ x, y, r, color, kind }]
 *   solid(W, cx, cy, open)  los(W, x0, y0, x1, y1, open)  losWide(..., r)  makeField(W) -> { from(x, y, open) -> расстояния, step(d, x, y) }
 *
 * Путь врагов по сетке: поле расстояний от клетки героя обходом в ширину (8 соседей, углы не срезаются), враг идёт
 * в соседнюю клетку с меньшим числом; приём AStarGrid2D из демо Godot navigation_astar, только поле одно на всех.
 */
import { mulberry } from './genre-rpg-rules.js'

export const FLOOR = 0, WALL = 1, GATE = 2, PILLAR = 3
export const SW = 11, SH = 9, COLS = 4, ROWS = 3
const ORGANIC = { forest: true, cave: true }
// Свет карты: цвет и чем светит (вид рисует факел, лампу, гриб, кристалл, костёр).
const LIGHTS = { forest: ['#ffd9a0', 'fire'], cave: ['#7fe0ff', 'crystal'], dungeon: ['#ffb060', 'torch'], ruins: ['#ffc070', 'torch'], station: ['#9fe8ff', 'lamp'] }

export const solid = (W, cx, cy, open) => { if (cx < 0 || cy < 0 || cx >= W.w || cy >= W.h) return true; const t = W.t[cy * W.w + cx]; return t === WALL || t === PILLAR || (t === GATE && !open) }

// Прямая видимость между точками (в клетках): шаг четверть клетки.
export function los(W, x0, y0, x1, y1, open) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d * 4))
  for (let i = 1; i < n; i++) { const t = i / n; if (solid(W, Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t), open)) return false }
  return true
}

// Видимость для тела радиуса r: три луча (середина и два края), по такой прямой тело пройдёт, не цепляя углы.
export function losWide(W, x0, y0, x1, y1, open, r = 0.3) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy)
  if (d < 0.01) return true
  const nx = (-dy / d) * r, ny = (dx / d) * r
  return los(W, x0, y0, x1, y1, open) && los(W, x0 + nx, y0 + ny, x1 + nx, y1 + ny, open) && los(W, x0 - nx, y0 - ny, x1 - nx, y1 - ny, open)
}

// Разведанное (туман карты): клетки пола, что герой видел в радиусе R, и стены вокруг них. look(x, y, open) -> true,
// если открылось новое. Вид прячет неразведанное, карта на экране рисует только разведанное.
export function makeSeen(W, R = 7) {
  const seen = new Uint8Array(W.w * W.h)
  function look(x, y, open) {
    const cx = Math.floor(x), cy = Math.floor(y)
    let fresh = false
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const tx = cx + i, ty = cy + j
      if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h || i * i + j * j > R * R || seen[ty * W.w + tx] === 2 || solid(W, tx, ty, true)) continue
      if (!los(W, x, y, tx + 0.5, ty + 0.5, open)) continue
      seen[ty * W.w + tx] = 2; fresh = true
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (ty + b) * W.w + tx + a; if (tx + a >= 0 && ty + b >= 0 && tx + a < W.w && ty + b < W.h && !seen[k]) seen[k] = 1 }
    }
    return fresh
  }
  return { seen, look, at: (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return tx >= 0 && ty >= 0 && tx < W.w && ty < W.h && seen[ty * W.w + tx] > 0 } }
}

// Поле расстояний от клетки: обход в ширину, 8 соседей, по диагонали только мимо свободных углов.
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
export function makeField(W) {
  const n = W.w * W.h, q = new Int32Array(n)
  function from(x, y, open, out) {
    const d = out || new Int16Array(n)
    d.fill(-1)
    const sx = Math.max(0, Math.min(W.w - 1, Math.floor(x))), sy = Math.max(0, Math.min(W.h - 1, Math.floor(y)))
    let head = 0, tail = 0
    d[sy * W.w + sx] = 0; q[tail++] = sy * W.w + sx
    while (head < tail) {
      const c = q[head++], cx = c % W.w, cy = (c - cx) / W.w, dc = d[c] + 1
      for (let k = 0; k < 8; k++) {
        const nx = cx + N8[k][0], ny = cy + N8[k][1]
        if (solid(W, nx, ny, open)) continue
        if (k > 3 && (solid(W, nx, cy, open) || solid(W, cx, ny, open))) continue
        const i = ny * W.w + nx
        if (d[i] < 0) { d[i] = dc; q[tail++] = i }
      }
    }
    return d
  }
  // Куда шагнуть из точки (x, y) к истоку поля: середина соседней клетки с меньшим расстоянием; null: пути нет.
  function step(d, x, y, open) {
    const cx = Math.floor(x), cy = Math.floor(y)
    if (cx < 0 || cy < 0 || cx >= W.w || cy >= W.h) return null
    let best = d[cy * W.w + cx], bx = -1, by = -1
    if (best < 0) best = 1e9
    for (let k = 0; k < 8; k++) {
      const nx = cx + N8[k][0], ny = cy + N8[k][1]
      if (solid(W, nx, ny, open)) continue
      if (k > 3 && (solid(W, nx, cy, open) || solid(W, cx, ny, open))) continue
      const v = d[ny * W.w + nx]
      if (v >= 0 && v < best) { best = v; bx = nx; by = ny }
    }
    return bx < 0 ? null : { x: bx + 0.5, y: by + 0.5, left: best }
  }
  return { from, step }
}

export function makeWorld(T, ci, seed = 1) {
  const C = T.chapters[Math.max(0, Math.min(T.chapters.length - 1, ci | 0))]
  for (let k = 0; k < 6; k++) { const W = build(T, C, ci | 0, (seed | 0) * 131 + (ci | 0) * 977 + k * 7919 + T.seed * 13); if (W) return W }
  // Не сложилось (редкое зерно): та же карта комнатами без неровного края, зёрна по очереди.
  for (let k = 1; k < 60; k++) { const W = build(T, C, ci | 0, k * 7, true); if (W) return W }
  throw new Error('rpg: world')
}

function build(T, C, ci, seed, plain) {
  const rnd = mulberry(seed), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), organic = !plain && !!ORGANIC[C.map]
  const w = COLS * SW + 2, h = ROWS * SH + 2, t = new Uint8Array(w * h).fill(WALL)
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : t[y * w + x]), set = (x, y, v) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) t[y * w + x] = v }
  const slot = (c, r) => ({ c, r, x0: 1 + c * SW, y0: 1 + r * SH, id: r * COLS + c })

  // Дерево комнат: обход в глубину по участкам от старта, зал вожака листом у дальнего участка.
  const start = slot(0, ri(0, ROWS - 1)), bossS = slot(COLS - 1, ri(0, ROWS - 1))
  const seen = new Set([start.id, bossS.id]), edges = [], depth = new Map([[start.id, 0]]), order = [start]
  const stack = [start]
  while (stack.length) {
    const a = stack[stack.length - 1]
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => [a.c + dc, a.r + dr]).filter(([c, r]) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !seen.has(r * COLS + c))
    if (!nb.length) { stack.pop(); continue }
    const [c, r] = nb[Math.floor(rnd() * nb.length)], b = slot(c, r)
    seen.add(b.id); depth.set(b.id, depth.get(a.id) + 1); edges.push([a, b]); order.push(b); stack.push(b)
  }
  const near = [[-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => [bossS.c + dc, bossS.r + dr]).filter(([c, r]) => c >= 0 && r >= 0 && c < COLS && r < ROWS).map(([c, r]) => slot(c, r)).filter((s) => depth.has(s.id))
  if (!near.length) return null
  near.sort((a, b) => depth.get(b.id) - depth.get(a.id))
  const door = near[0]
  depth.set(bossS.id, depth.get(door.id) + 1)

  // Комнаты: прямоугольник внутри участка (поляна: овал), зал вожака во весь участок.
  const rooms = new Map()
  for (const s of order.concat([bossS])) {
    const boss = s.id === bossS.id, first = s.id === start.id
    const rw = boss ? SW - 2 : first ? 7 : ri(6, SW - 2), rh = boss ? SH - 2 : first ? 5 : ri(5, SH - 2)
    const x = s.x0 + 1 + ri(0, SW - 2 - rw), y = s.y0 + 1 + ri(0, SH - 2 - rh)
    rooms.set(s.id, { id: s.id, x, y, w: rw, h: rh, cx: x + Math.floor(rw / 2), cy: y + Math.floor(rh / 2), kind: boss ? 'boss' : first ? 'start' : 'room', depth: depth.get(s.id), slot: s })
  }
  const inRoom = (R, x, y) => (organic ? ((x + 0.5 - (R.x + R.w / 2)) / (R.w / 2)) ** 2 + ((y + 0.5 - (R.y + R.h / 2)) / (R.h / 2)) ** 2 <= 1.02 : x >= R.x && y >= R.y && x < R.x + R.w && y < R.y + R.h)
  for (const R of rooms.values()) for (let y = R.y; y < R.y + R.h; y++) for (let x = R.x; x < R.x + R.w; x++) if (inRoom(R, x, y)) set(x, y, FLOOR)

  // Коридоры: от середины к середине углом, первый отрезок поперёк общей границы участков.
  const lane = []
  function corridor(A, B, wide, mark) {
    const horiz = A.slot.r === B.slot.r, cells = []
    const put = (x, y) => { for (let k = 0; k < wide; k++) { const px = horiz ? x : x + k, py = horiz ? y + k : y; if (px > 0 && py > 0 && px < w - 1 && py < h - 1) { set(px, py, FLOOR); cells.push([px, py]) } } }
    const putV = (x, y) => { for (let k = 0; k < wide; k++) { const px = horiz ? x + k : x, py = horiz ? y : y + k; if (px > 0 && py > 0 && px < w - 1 && py < h - 1) { set(px, py, FLOOR); cells.push([px, py]) } } }
    if (horiz) { const s = Math.sign(B.cx - A.cx) || 1; for (let x = A.cx; x !== B.cx + s; x += s) put(x, A.cy); const v = Math.sign(B.cy - A.cy); if (v) for (let y = A.cy; y !== B.cy + v; y += v) putV(B.cx, y) }
    else { const s = Math.sign(B.cy - A.cy) || 1; for (let y = A.cy; y !== B.cy + s; y += s) put(A.cx, y); const v = Math.sign(B.cx - A.cx); if (v) for (let x = A.cx; x !== B.cx + v; x += v) putV(x, B.cy) }
    for (const c of cells) lane.push(c)
    if (mark) mark(cells)
  }
  for (const [a, b] of edges) corridor(rooms.get(a.id), rooms.get(b.id), organic ? 3 : 2)
  // Лишний проход между соседними комнатами: кольцо вместо тупика.
  const loops = order.flatMap((a) => order.filter((b) => b.id > a.id && Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1 && !edges.some(([p, q]) => (p.id === a.id && q.id === b.id) || (p.id === b.id && q.id === a.id))).map((b) => [a, b]))
  for (let k = 0; k < 2 && loops.length; k++) { const [a, b] = loops.splice(Math.floor(rnd() * loops.length), 1)[0]; corridor(rooms.get(a.id), rooms.get(b.id), 2) }

  // Неровный край полян: подъедаем стены у пола, один проход сглаживания, проходы возвращаем.
  if (organic) {
    const B0 = bossS, edge = (x, y) => x >= B0.x0 - 1 && x <= B0.x0 + SW && y >= B0.y0 - 1 && y <= B0.y0 + SH && (x <= B0.x0 || x >= B0.x0 + SW - 1 || y <= B0.y0 || y >= B0.y0 + SH - 1)
    const copy = t.slice()
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      if (copy[y * w + x] !== WALL || edge(x, y)) continue
      let n = 0
      for (const [dx, dy] of N8) if (copy[(y + dy) * w + x + dx] === FLOOR) n++
      if (n >= 2 && rnd() < 0.2 + n * 0.09) t[y * w + x] = FLOOR
    }
  }
  // Ворота вожака: клетки прохода на кольце участка вожака.
  const B = rooms.get(bossS.id), gate = []
  corridor(B, rooms.get(door.id), 2, (cells) => { for (const [x, y] of cells) if (x === bossS.x0 || x === bossS.x0 + SW - 1 || y === bossS.y0 || y === bossS.y0 + SH - 1) gate.push([x, y]) })
  if (!gate.length) return null
  for (const [x, y] of gate) t[y * w + x] = GATE
  // Вокруг участка вожака стена сплошная, кроме ворот.
  for (let y = bossS.y0; y < bossS.y0 + SH; y++) for (let x = bossS.x0; x < bossS.x0 + SW; x++) if ((x === bossS.x0 || x === bossS.x0 + SW - 1 || y === bossS.y0 || y === bossS.y0 + SH - 1) && t[y * w + x] === FLOOR) t[y * w + x] = WALL

  const W = { w, h, t, map: C.map, time: C.time, organic, chapter: ci, gate: gate.map(([x, y]) => ({ x, y })) }
  // Проверка: с закрытыми воротами до каждой комнаты (кроме зала) есть путь, с открытыми и до зала.
  const F = makeField(W), S = rooms.get(start.id)
  const closed = F.from(S.cx, S.cy, false), opened = F.from(S.cx, S.cy, true)
  for (const R of rooms.values()) { const d = (R.kind === 'boss' ? opened : closed)[R.cy * w + R.cx]; if (d < 0) return null }
  if (closed[B.cy * w + B.cx] >= 0) return null
  // Отрезанный пол (после неровного края) засыпаем.
  for (let i = 0; i < w * h; i++) if (t[i] === FLOOR && opened[i] < 0) t[i] = WALL

  // Укрытия в больших комнатах: одиночные клетки не на проходах.
  const onLane = new Set(lane.map(([x, y]) => y * w + x))
  const free = (x, y) => at(x, y) === FLOOR && !onLane.has(y * w + x)
  const list = [...rooms.values()].sort((a, b) => a.depth - b.depth)
  for (const R of list) {
    if (R.kind === 'start' || R.w < 7 || R.h < 6) continue
    const n = R.kind === 'boss' ? 4 : ri(1, 3)
    for (let k = 0, tries = 0; k < n && tries < 30; tries++) {
      const x = ri(R.x + 1, R.x + R.w - 2), y = ri(R.y + 1, R.y + R.h - 2)
      if (!free(x, y) || Math.hypot(x - R.cx, y - R.cy) < 2.2) continue
      let ok = true
      for (const [dx, dy] of N8) if (at(x + dx, y + dy) !== FLOOR) ok = false
      if (!ok) continue
      t[y * w + x] = PILLAR; k++
    }
  }

  // Точка в комнате: свободная клетка не ближе min к уже занятым.
  const taken = []
  function spot(R, min = 1.2, far = 0) {
    for (let tries = 0; tries < 60; tries++) {
      const x = ri(R.x, R.x + R.w - 1), y = ri(R.y, R.y + R.h - 1)
      if (at(x, y) !== FLOOR || taken.some((p) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < min) || Math.hypot(x - R.cx, y - R.cy) < far) continue
      const p = { x: x + 0.5, y: y + 0.5 }
      taken.push(p)
      return p
    }
    return null
  }
  W.rooms = list.map((R) => ({ x: R.x, y: R.y, w: R.w, h: R.h, cx: R.cx + 0.5, cy: R.cy + 0.5, kind: R.kind, depth: R.depth }))
  W.start = { x: S.cx + 0.5, y: S.cy + 0.5 }
  W.boss = { x: B.cx + 0.5, y: B.cy + 0.5 }
  W.chest = { x: B.cx + 0.5, y: B.cy - 1.5 }
  W.bossRoom = { x: B.x, y: B.y, w: B.w, h: B.h }
  taken.push(W.start, W.boss, W.chest)

  // Враги группами по комнатам: ближние и бегуны чаще, стрелок один на группу, громила через комнату.
  const mid = list.filter((R) => R.kind === 'room'), ids = C.enemies, role = (k) => T.enemies[k].role
  const need = C.quest.type === 'kill' ? C.quest.count : 0, total = Math.max(need + 5, 18 + ci * 4), per = Math.max(2, Math.ceil(total / Math.max(1, mid.length)))
  const light = ids.filter((k) => role(k) === 'melee' || role(k) === 'runner'), shooters = ids.filter((k) => role(k) === 'shooter'), tanks = ids.filter((k) => role(k) === 'tank')
  const base = light.length ? light : ids, pick = (l) => l[Math.floor(rnd() * l.length)]
  W.spawns = []
  mid.forEach((R, i) => {
    const pack = []
    for (let j = 0, n = R.depth <= 1 ? 2 : per; j < n; j++) pack.push(j === 1 && shooters.length && R.depth > 1 && i % 2 === 0 ? pick(shooters) : pick(base))
    if (tanks.length && R.depth > 1 && i % 3 === 2) pack.push(pick(tanks))
    for (const k of pack) { const p = spot(R, 1.3); if (p) W.spawns.push({ x: p.x, y: p.y, k, room: i }) }
  })
  // Не хватило на задание: добираем в дальних комнатах.
  for (let i = mid.length - 1, guard = 0; W.spawns.length < need + 2 && mid.length && guard < 60; i--, guard++) { const R = mid[((i % mid.length) + mid.length) % mid.length], p = spot(R, 1); if (p) W.spawns.push({ x: p.x, y: p.y, k: base[Math.floor(rnd() * base.length)], room: mid.indexOf(R) }) }

  // Предметы задания в дальних комнатах, зелья по пути, ящики с золотом.
  W.items = []
  if (C.quest.type === 'find') {
    const farFirst = mid.slice().sort((a, b) => b.depth - a.depth)
    for (let i = 0; i < C.quest.count; i++) { const R = farFirst[i % Math.max(1, farFirst.length)] || S, p = spot(R, 1.5); if (p) W.items.push({ x: p.x, y: p.y, kind: 'quest' }) }
    if (!W.items.length) W.items.push({ x: S.cx + 1.5, y: S.cy + 0.5, kind: 'quest' })
  }
  for (let i = 0; i < 2 && mid.length; i++) { const p = spot(mid[Math.floor(rnd() * mid.length)], 1.5); if (p) W.items.push({ x: p.x, y: p.y, kind: 'potion' }) }
  W.crates = []
  for (const R of mid) for (let k = ri(0, 2); k > 0; k--) { const p = spot(R, 1.1); if (p) W.crates.push({ x: p.x, y: p.y }) }

  // Мелочи пола (только вид) и свет: у стен комнат факелы и лампы, на полянах костёр, грибы и кристаллы.
  W.decor = []
  for (let i = 0; i < 70; i++) { const x = ri(1, w - 2), y = ri(1, h - 2); if (at(x, y) === FLOOR) W.decor.push({ x: x + 0.2 + rnd() * 0.6, y: y + 0.2 + rnd() * 0.6, k: Math.floor(rnd() * 4) }) }
  const [lc, lk] = LIGHTS[C.map] || LIGHTS.dungeon
  W.lights = []
  for (const R of list) {
    if (organic) { const p = R.kind === 'start' ? { x: R.cx + 0.5, y: R.cy - 1 } : spot(R, 1.6, 1.5); if (p) W.lights.push({ x: p.x, y: p.y, r: R.kind === 'start' ? 3.6 : 2.6, color: R.kind === 'start' ? '#ffb060' : lc, kind: R.kind === 'start' ? 'fire' : lk === 'fire' ? 'mushroom' : lk }) }
    else for (let x = R.x + 1; x < R.x + R.w; x += 4) if (at(x, R.y - 1) === WALL && at(x, R.y) === FLOOR) W.lights.push({ x: x + 0.5, y: R.y - 0.25, r: 3.2, color: lc, kind: lk, wall: true })
  }
  W.lights.push({ x: W.boss.x, y: W.boss.y, r: 4.5, color: '#ff6a5a', kind: 'none' })
  return W
}
