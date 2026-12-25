/*
 * genre-fps-level.js: уровень движка genre-fps.js без three и DOM: сетка клеток 2 x 2 м и всё, что на ней стоит.
 *
 *   const lv = makeLevel(T, seed)   // T: тема после normalizeTheme; тот же seed даёт тот же уровень
 *
 * Клетка: FLOOR пол, WALL стена, CRATE ящик-укрытие (1,1 м, на него можно запрыгнуть), DOOR дверь (сама
 * открывается, когда рядом кто-то есть), LOCK запертая дверь (открывает ключ). Уровень из «больших клеток» 7 x 7
 * со стеной между ними: остов по дереву обхода от старта и пара лишних проходов (петли). Форма (T.level.layout):
 *   rooms   комнаты и коридоры, двери в проёмах;       maze   почти одни коридоры с развилками;
 *   arena   один большой зал с колоннами и ящиками;    streets кварталы: дома-стены, улицы и площади, без крыши;
 *   caves   пещеры (клеточный автомат) с туннелями.
 * Цель расставляет своё: выход за запертой дверью в дальнем тупике и ключ в другом конце (exit), логово босса в
 * дальнем тупике, слитое с соседней комнатой (boss и clear), объект защиты посередине и места появления врагов
 * подальше (defend, survive). Гарнизоны комнат растут к концу уровня, оружие темы лежит по ходу (from 2-4).
 * Свой план темы строками (T.level.map, parseMap в genre-fps-theme.js) идёт тем же путём.
 */
export const CS = 2
export const WALL_H = 3.4
export const CRATE_H = 1.1
export const FLOOR = 0, WALL = 1, CRATE = 2, DOOR = 3, LOCK = 4
const SIZE = { small: [3, 2], medium: [3, 3], large: [4, 3] }
const PITCH = 8, IN = 7, MID = 3
// С какой доли уровня роль входит в гарнизоны и натиск.
export const UNLOCK = { melee: 0, shooter: 0.08, runner: 0.22, bomber: 0.32, tank: 0.5 }
const ROLE_CH = { m: 'melee', s: 'shooter', u: 'runner', t: 'tank', x: 'bomber' }

// Случайность с зерном (mulberry32).
export function rngOf(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function makeLevel(T, seed = 1) {
  const lv = T.level.map ? fromRows(T, T.level.map.rows, seed) : generate(T, seed)
  return finish(T, lv, rngOf(seed * 31 + 5))
}

// Обход в ширину по клеткам от from ([cx, cz]); pass(code) -> проходима ли клетка. Расстояния в клетках, -1 нет пути.
export function bfs(lv, from, pass) {
  const { W, H, g } = lv, d = new Int16Array(W * H).fill(-1), q = new Int32Array(W * H)
  const s = from[1] * W + from[0]
  if (s < 0 || s >= W * H) return d
  d[s] = 0
  let h = 0, t = 0
  q[t++] = s
  while (h < t) {
    const i = q[h++], x = i % W, z = (i - x) / W
    for (let k = 0; k < 4; k++) {
      const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0)
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue
      const j = nz * W + nx
      if (d[j] >= 0 || !pass(g[j], nx, nz)) continue
      d[j] = d[i] + 1
      q[t++] = j
    }
  }
  return d
}
export const walk = (c) => c === FLOOR || c === DOOR || c === LOCK
const walkShut = (c) => c === FLOOR || c === DOOR

function generate(T, seed) {
  const R = rngOf(seed * 7919 + 13), L = T.level, goal = T.objective.type, layout = L.layout
  const [NX, NZ] = SIZE[L.size], W = NX * PITCH + 1, H = NZ * PITCH + 1, N = NX * NZ
  const g = new Uint8Array(W * H).fill(WALL)
  const at = (x, z) => g[z * W + x], put = (x, z, c) => { if (x > 0 && z > 0 && x < W - 1 && z < H - 1) g[z * W + x] = c }
  const mxz = (i) => [i % NX, Math.floor(i / NX)], org = (i) => { const [mx, mz] = mxz(i); return [mx * PITCH + 1, mz * PITCH + 1] }
  const nbs = (i) => { const [mx, mz] = mxz(i), out = []; if (mx > 0) out.push(i - 1); if (mx < NX - 1) out.push(i + 1); if (mz > 0) out.push(i - NX); if (mz < NZ - 1) out.push(i + NX); return out }
  // Остов: дерево обхода в глубину от углового старта.
  const corners = [0, NX - 1, N - NX, N - 1], start = corners[Math.floor(R() * 4)]
  const parent = new Int16Array(N).fill(-1), depth = new Int16Array(N).fill(-1), kids = Array.from({ length: N }, () => [])
  depth[start] = 0
  const stack = [start]
  while (stack.length) {
    const i = stack[stack.length - 1], free = nbs(i).filter((j) => depth[j] < 0)
    if (!free.length) { stack.pop(); continue }
    const j = free[Math.floor(R() * free.length)]
    parent[j] = i; depth[j] = depth[i] + 1; kids[i].push(j); stack.push(j)
  }
  const edges = []
  for (let i = 0; i < N; i++) if (parent[i] >= 0) edges.push([parent[i], i, 'tree'])
  const leaves = [...Array(N).keys()].filter((i) => i !== start && !kids[i].length).sort((a, b) => depth[b] - depth[a] || a - b)
  const vault = goal === 'exit' && leaves.length ? leaves[0] : -1
  const wantBoss = !!T.boss && (goal === 'boss' || goal === 'clear')
  const lairs = leaves.filter((i) => i !== vault)
  const lair = wantBoss ? (lairs[0] !== undefined ? lairs[0] : leaves[0]) : -1
  // Открытые формы (зал, улицы): логово отдельным домом с дверью, без соседа; иначе логово шире на соседнюю комнату.
  const openLay = layout === 'arena' || layout === 'streets'
  const lair2 = !openLay && lair >= 0 && parent[lair] >= 0 && parent[lair] !== start && parent[lair] !== vault ? parent[lair] : -1
  // Петли: лишние проходы, кроме тупика с выходом.
  const extra = { rooms: 2, maze: 1, caves: 2, arena: 99, streets: 99 }[layout]
  const cand = []
  const shut = (i) => i === vault || (openLay && i === lair)
  for (let i = 0; i < N; i++) for (const j of nbs(i)) if (j > i && parent[j] !== i && parent[i] !== j && !shut(i) && !shut(j)) cand.push([i, j, 'loop'])
  for (let k = 0; k < extra && cand.length; k++) edges.push(cand.splice(Math.floor(R() * cand.length), 1)[0])
  // Вид большой клетки по форме уровня.
  const kind = new Array(N).fill('room')
  for (let i = 0; i < N; i++) {
    if (layout === 'arena') kind[i] = 'open'
    else if (layout === 'streets') kind[i] = R() < 0.3 ? 'plaza' : 'block'
    else if (layout === 'caves') kind[i] = 'cave'
    else if (layout === 'maze') kind[i] = R() < 0.2 ? 'room' : 'corr'
    else kind[i] = R() < 0.3 ? 'corr' : 'room'
  }
  kind[start] = layout === 'streets' ? 'plaza' : layout === 'arena' ? 'open' : layout === 'caves' ? 'cave' : 'room'
  if (vault >= 0) kind[vault] = 'room'
  if (lair >= 0) kind[lair] = 'open'
  if (lair2 >= 0) kind[lair2] = 'open'
  // Защита и натиск: середина уровня открытая (объект и бой у него).
  let center = -1
  if (goal === 'defend' || goal === 'survive' || goal === 'capture') {
    let best = 1e9
    for (let i = 0; i < N; i++) { const [mx, mz] = mxz(i), d = Math.abs(mx - (NX - 1) / 2) + Math.abs(mz - (NZ - 1) / 2) + (i === start ? 0.4 : 0); if (d < best) { best = d; center = i } }
    if (layout !== 'streets') kind[center] = 'open'; else kind[center] = 'plaza'
  }
  const link = (i) => edges.filter((e) => e[0] === i || e[1] === i).map((e) => (e[0] === i ? e[1] : e[0]))
  // Сторона прохода из i в j: 0 восток, 1 запад, 2 юг, 3 север.
  const side = (i, j) => (j === i + 1 ? 0 : j === i - 1 ? 1 : j === i + NX ? 2 : 3)

  // Пол больших клеток.
  for (let i = 0; i < N; i++) {
    const [x0, z0] = org(i), k = kind[i]
    if (k === 'corr') {
      for (let z = MID - 1; z <= MID + 1; z++) for (let x = MID - 1; x <= MID + 1; x++) put(x0 + x, z0 + z, FLOOR)
      for (const j of link(i)) { const s = side(i, j); for (let t = 0; t < IN; t++) { const a = s === 0 ? t >= MID : s === 1 ? t <= MID : s === 2 ? t >= MID : t <= MID; if (!a) continue; if (s < 2) put(x0 + t, z0 + MID, FLOOR); else put(x0 + MID, z0 + t, FLOOR) } }
    } else if (k === 'cave') {
      let m = Array.from({ length: IN * IN }, () => (R() < 0.42 ? 1 : 0))
      for (let it = 0; it < 3; it++) {
        const n2 = m.slice()
        for (let z = 0; z < IN; z++) for (let x = 0; x < IN; x++) {
          let c = 0
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const xx = x + dx, zz = z + dz; c += xx < 0 || zz < 0 || xx >= IN || zz >= IN ? 1 : m[zz * IN + xx] }
          n2[z * IN + x] = c >= 5 ? 1 : c <= 3 ? 0 : m[z * IN + x]
        }
        m = n2
      }
      for (let z = 0; z < IN; z++) for (let x = 0; x < IN; x++) if (!m[z * IN + x]) put(x0 + x, z0 + z, FLOOR)
      for (let z = MID - 1; z <= MID + 1; z++) for (let x = MID - 1; x <= MID + 1; x++) put(x0 + x, z0 + z, FLOOR)
      for (const j of link(i)) {
        const s = side(i, j)
        for (let t = 0; t < IN; t++) {
          const a = s === 0 ? t >= MID : s === 1 ? t <= MID : s === 2 ? t >= MID : t <= MID
          if (!a) continue
          const w = (t * 7 + i) % 3 === 0 ? 1 : 0
          if (s < 2) { put(x0 + t, z0 + MID, FLOOR); put(x0 + t, z0 + MID + w, FLOOR) } else { put(x0 + MID, z0 + t, FLOOR); put(x0 + MID + w, z0 + t, FLOOR) }
        }
      }
    } else {
      // Комната: иногда меньше на клетку с одной-двух сторон (проходы потом дотянутся до неё).
      const inset = k === 'room' && i !== start && i !== vault ? [R() < 0.3 ? 1 : 0, R() < 0.3 ? 1 : 0, R() < 0.3 ? 1 : 0, R() < 0.3 ? 1 : 0] : [0, 0, 0, 0]
      for (let z = inset[2]; z < IN - inset[3]; z++) for (let x = inset[0]; x < IN - inset[1]; x++) put(x0 + x, z0 + z, FLOOR)
    }
  }
  // Проходы между большими клетками: проём посередине (у комнат со смещением), у открытых целая стена.
  const doors = []
  const isOpen = (k) => k === 'open' || k === 'plaza' || k === 'block'
  for (const [a, b, why] of edges) {
    const i = Math.min(a, b), j = Math.max(a, b), horiz = j === i + 1
    const [x0, z0] = org(i)
    const line = (t) => (horiz ? [x0 + IN, z0 + t] : [x0 + t, z0 + IN])
    const merge = (isOpen(kind[i]) && isOpen(kind[j])) || (i === lair && j === lair2) || (j === lair && i === lair2)
    if (merge && !shut(i) && !shut(j)) { for (let t = 0; t < IN; t++) { const [x, z] = line(t); put(x, z, FLOOR) } continue }
    const roomy = kind[i] === 'room' && kind[j] === 'room'
    const off = roomy ? 1 + Math.floor(R() * 5) : MID
    const [dx, dz] = line(off)
    const lock = (i === vault || j === vault) && why === 'tree', lairDoor = openLay && (i === lair || j === lair)
    const wide = !lock && roomy && layout === 'rooms' && R() < 0.35
    put(dx, dz, lock ? LOCK : FLOOR)
    if (wide) { const [ex, ez] = line(off + (off < IN - 1 ? 1 : -1)); put(ex, ez, FLOOR) }
    // Дотянуть проход до пола с обеих сторон (комната меньше большой клетки).
    for (const sgn of [-1, 1]) for (let s = 1; s <= 3; s++) {
      const x = horiz ? dx + sgn * s : dx, z = horiz ? dz : dz + sgn * s
      if (at(x, z) !== WALL) break
      put(x, z, FLOOR)
      if (wide) { const ex = horiz ? x : x + (off < IN - 1 ? 1 : -1), ez = horiz ? z + (off < IN - 1 ? 1 : -1) : z; if (at(ex, ez) === WALL) put(ex, ez, FLOOR) }
    }
    if (lock) doors.push({ cx: dx, cz: dz, locked: true })
    else if (lairDoor) { put(dx, dz, DOOR); doors.push({ cx: dx, cz: dz, locked: false }) }
    else if (!wide && L.doors && (layout === 'rooms' || layout === 'maze') && R() < 0.55) { put(dx, dz, DOOR); doors.push({ cx: dx, cz: dz, locked: false }) }
  }
  // Открытые формы: пересечения стен между четырьмя открытыми клетками тоже пол; дома кварталов.
  if (layout === 'arena' || layout === 'streets') {
    for (let mz = 1; mz < NZ; mz++) for (let mx = 1; mx < NX; mx++) {
      const ids = [(mz - 1) * NX + mx - 1, (mz - 1) * NX + mx, mz * NX + mx - 1, mz * NX + mx]
      if (!ids.some(shut)) put(mx * PITCH, mz * PITCH, FLOOR)
    }
  }
  for (let i = 0; i < N; i++) {
    const [x0, z0] = org(i)
    if (kind[i] === 'block') {
      const bw = 3 + Math.floor(R() * 3), bd = 3 + Math.floor(R() * 3), ox = 1 + Math.floor(R() * (IN - 2 - bw + 1)), oz = 1 + Math.floor(R() * (IN - 2 - bd + 1))
      for (let z = oz; z < oz + bd; z++) for (let x = ox; x < ox + bw; x++) put(x0 + x, z0 + z, WALL)
    } else if (kind[i] === 'open' && i !== lair && i !== lair2 && i !== center && i !== start) {
      // Колонны в зале: две-три клетки стены вдали от проходов.
      for (let k = 0; k < (layout === 'arena' ? 3 : 2); k++) { const x = 1 + Math.floor(R() * 5), z = 1 + Math.floor(R() * 5); if (Math.abs(x - MID) + Math.abs(z - MID) >= 2) put(x0 + x, z0 + z, WALL) }
    } else if ((i === lair || i === lair2) && layout !== 'arena') {
      // Логово: четыре колонны по углам середины, за ними можно прятаться от залпов.
      for (const [x, z] of [[1, 1], [5, 1], [1, 5], [5, 5]]) put(x0 + x, z0 + z, WALL)
    }
  }
  // Тупик с выходом и логово в открытой форме: стены вокруг всей большой клетки, кроме двери.
  for (const i of [vault, openLay ? lair : -1]) {
    if (i < 0) continue
    const [x0, z0] = org(i)
    for (let t = -1; t <= IN; t++) for (const [x, z] of [[x0 + t, z0 - 1], [x0 + t, z0 + IN], [x0 - 1, z0 + t], [x0 + IN, z0 + t]]) if (at(x, z) !== LOCK && at(x, z) !== DOOR) put(x, z, WALL)
  }
  const sc = org(start), startCell = nearFloor({ W, H, g }, sc[0] + MID, sc[1] + MID)
  const macros = []
  for (let i = 0; i < N; i++) { const [x0, z0] = org(i); macros.push({ i, x0, z0, x1: x0 + IN - 1, z1: z0 + IN - 1, kind: kind[i], depth: depth[i], start: i === start, vault: i === vault, lair: i === lair || i === lair2, center: i === center }) }
  const firstKid = kids[start][0]
  const fk = firstKid !== undefined ? side(start, firstKid) : 0
  const yaw = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][fk]
  const lv = { W, H, g, layout, roof: L.roof, start: startCell, yaw, macros, doors, depthMax: Math.max(1, ...depth), own: false }
  if (vault >= 0) { const [x0, z0] = org(vault); lv.exit = nearFloor(lv, x0 + MID, z0 + MID); lv.vault = vault }
  if (lair >= 0) {
    const [ax, az] = org(lair), [bx, bz] = lair2 >= 0 ? org(lair2) : org(lair)
    lv.bossAt = nearFloor(lv, Math.round((ax + bx) / 2) + MID, Math.round((az + bz) / 2) + MID)
    lv.lair = [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx) + IN - 1, Math.max(az, bz) + IN - 1]
  }
  if (center >= 0 && (goal === 'defend' || goal === 'capture')) {
    const [x0, z0] = org(center)
    for (let z = MID - 1; z <= MID + 1; z++) for (let x = MID - 1; x <= MID + 1; x++) put(x0 + x, z0 + z, FLOOR)
    lv.obj = [x0 + MID, z0 + MID]
  }
  if (center >= 0 && goal === 'survive') { const [x0, z0] = org(center); lv.home = nearFloor(lv, x0 + MID, z0 + MID) }
  lv.R = R
  return lv
}

// Ближняя клетка пола к (x, z) (по кругу расширения).
export function nearFloor(lv, x, z) {
  const { W, H, g } = lv
  for (let r = 0; r < Math.max(W, H); r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
    const xx = x + dx, zz = z + dz
    if (xx > 0 && zz > 0 && xx < W - 1 && zz < H - 1 && g[zz * W + xx] === FLOOR) return [xx, zz]
  }
  return [1, 1]
}

// Свой план строками: клетки, двери, старт, особые клетки и враги.
function fromRows(T, rows, seed) {
  const H = rows.length, W = rows[0].length, g = new Uint8Array(W * H).fill(WALL)
  const lv = { W, H, g, layout: T.level.layout, roof: T.level.roof, macros: [], doors: [], own: true, marks: [], R: rngOf(seed * 7919 + 13) }
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const ch = rows[z][x], i = z * W + x
    g[i] = ch === '#' ? WALL : ch === 'c' ? CRATE : ch === 'D' ? DOOR : ch === 'L' ? LOCK : FLOOR
    if (ch === 'D' || ch === 'L') lv.doors.push({ cx: x, cz: z, locked: ch === 'L' })
    if (ch === 'P') lv.start = [x, z]
    else if (ch === 'K') lv.key = [x, z]
    else if (ch === 'X') lv.exit = [x, z]
    else if (ch === 'O') lv.obj = [x, z]
    else if (ch === 'B') lv.bossAt = [x, z]
    else if (ch === '1' || ch === '2' || ch === '3') (lv.points || (lv.points = []))[+ch - 1] = [x, z]
    else if ('bhawremsutx'.includes(ch)) lv.marks.push([ch, x, z])
  }
  // Глубина: доля пути от старта (для оружия по ходу и состава врагов).
  const d = bfs(lv, lv.start, walk)
  let dm = 1
  for (const v of d) if (v > dm) dm = v
  lv.dist0 = d; lv.depthMax = dm
  lv.yaw = 0
  return lv
}

// Общая доделка: ключ и выход, объект, места появления, гарнизоны, подборы, бочки, проверка связности.
function finish(T, lv, R) {
  const { W, H, g } = lv, goal = T.objective.type, B = T.balance, R2 = lv.R || R
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  lv.wx = wx; lv.wz = wz
  lv.cellX = (x) => Math.floor(x / CS + W / 2); lv.cellZ = (z) => Math.floor(z / CS + H / 2)
  const d0 = bfs(lv, lv.start, walkShut), dAll = bfs(lv, lv.start, walk)
  // Недостижимый пол (пещеры, свой план): в стену, чтобы враги и подборы там не появлялись.
  for (let i = 0; i < W * H; i++) if ((g[i] === FLOOR || g[i] === DOOR) && dAll[i] < 0) g[i] = WALL
  let far = 0
  for (const v of dAll) if (v > far) far = v
  const frac = (c) => Math.max(0, Math.min(1, dAll[c[1] * W + c[0]] / Math.max(1, far)))
  const free = (x, z) => x > 0 && z > 0 && x < W - 1 && z < H - 1 && g[z * W + x] === FLOOR
  const taken = new Set([lv.start[1] * W + lv.start[0]])
  const mark = (c) => taken.add(c[1] * W + c[0])
  // Выход и ключ (свой план без них: выход в дальней клетке, ключ на двух третях пути).
  if (goal === 'exit') {
    if (!lv.exit) { let best = 0; for (let i = 0; i < W * H; i++) if (g[i] === FLOOR && dAll[i] > best) { best = dAll[i]; lv.exit = [i % W, Math.floor(i / W)] } }
    if (!lv.key) {
      const inVault = (i) => { const m = lv.vault !== undefined ? lv.macros[lv.vault] : null, x = i % W, z = Math.floor(i / W); return m && x >= m.x0 - 1 && x <= m.x1 + 1 && z >= m.z0 - 1 && z <= m.z1 + 1 }
      // Ключ в другой ветке: дальше всего по пути старт, ключ, запертая дверь.
      const lock = lv.doors.find((dr) => dr.locked), dL = lock ? bfs(lv, [lock.cx, lock.cz], walkShut) : null
      let best = -1e9, at = null
      const want = lv.own ? Math.round(far * 0.66) : 0
      for (let i = 0; i < W * H; i++) {
        if (g[i] !== FLOOR || d0[i] < 0 || inVault(i)) continue
        const sc = lv.own && !dL ? -Math.abs(d0[i] - want) : d0[i] + (dL && dL[i] >= 0 ? dL[i] : 0) + (R() - 0.5) * 3
        if (sc > best) { best = sc; at = [i % W, Math.floor(i / W)] }
      }
      lv.key = at || lv.start
    }
    mark(lv.key); mark(lv.exit)
    lv.lock = lv.doors.find((dr) => dr.locked) || null
  }
  if ((goal === 'defend' || goal === 'capture') && !lv.obj) {
    let best = 1e9
    for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) {
      if (!free(x, z)) continue
      let ok = true
      for (let dz = -1; dz <= 1 && ok; dz++) for (let dx = -1; dx <= 1; dx++) if (!free(x + dx, z + dz)) { ok = false; break }
      const dd = Math.hypot(x - W / 2, z - H / 2) + (dAll[z * W + x] < 3 ? 6 : 0)
      if (ok && dd < best) { best = dd; lv.obj = [x, z] }
    }
    if (!lv.obj) lv.obj = nearFloor(lv, Math.floor(W / 2), Math.floor(H / 2))
  }
  if (lv.obj) { mark(lv.obj); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) taken.add((lv.obj[1] + dz) * W + lv.obj[0] + dx) }
  if ((goal === 'boss' || goal === 'clear') && T.boss && !lv.bossAt) {
    let best = 0
    for (let i = 0; i < W * H; i++) if (g[i] === FLOOR && dAll[i] > best) { best = dAll[i]; lv.bossAt = [i % W, Math.floor(i / W)] }
  }
  if (lv.bossAt && !(T.boss && (goal === 'boss' || goal === 'clear'))) delete lv.bossAt
  if (lv.bossAt) mark(lv.bossAt)
  if (!lv.home) lv.home = lv.obj || lv.start
  // Командные цели (genre-fps-team.js): база другой стороны в дальней клетке, у захвата точек три точки 1 2 3.
  if (goal === 'tdm' || goal === 'domination' || goal === 'capture') teamPlaces(lv, dAll, free, mark, goal)

  // Ящики (не у своего плана): по комнатам, площадям и залам; связность не рвётся.
  if (!lv.own) {
    const dens = T.level.crates
    const reach = () => { const d = bfs(lv, lv.start, walk); let n = 0; for (const v of d) if (v >= 0) n++; return n }
    let base = reach()
    for (const m of lv.macros) {
      if (m.kind === 'corr' || m.vault) continue
      const n = Math.round((m.kind === 'cave' ? 1 : 2.5) * dens + R2() * 2 * dens)
      for (let k = 0; k < n; k++) {
        const x = m.x0 + 1 + Math.floor(R2() * 5), z = m.z0 + 1 + Math.floor(R2() * 5)
        if (!free(x, z) || taken.has(z * W + x) || near(lv, x, z, 1, (c) => c === DOOR || c === LOCK) || (lv.obj && Math.abs(x - lv.obj[0]) <= 2 && Math.abs(z - lv.obj[1]) <= 2)) continue
        if (m.start && Math.abs(x - lv.start[0]) + Math.abs(z - lv.start[1]) < 3) continue
        g[z * W + x] = CRATE
        const now = reach()
        if (now !== base - 1) g[z * W + x] = FLOOR; else base = now
      }
    }
    // Машины у домов и на площадях кварталов (современность, без крыши): две клетки ящика подряд — укрытие высотой ящика,
    // вид рисует стадия (машина Mr.doob, look3d-cars.js). Свой генератор: прочая раскладка уровня прежняя.
    if (lv.layout === 'streets' && !lv.roof && (T.era || 'now') === 'now') {
      let cs = 4243 + W * 31 + H * 17
      const Rc = () => ((cs = (cs * 16807) % 2147483647) / 2147483647), door = (c) => c === DOOR || c === LOCK
      lv.cars = []
      for (const m of lv.macros) {
        if (!(m.kind === 'plaza' || m.kind === 'block' || m.kind === 'open') || m.start || m.lair || lv.cars.length >= 5) continue
        for (let t = 0; t < 10; t++) {
          const hz = Rc() < 0.5, x = m.x0 + 1 + Math.floor(Rc() * (hz ? 4 : 5)), z = m.z0 + 1 + Math.floor(Rc() * (hz ? 5 : 4)), x2 = hz ? x + 1 : x, z2 = hz ? z : z + 1
          if (!free(x, z) || !free(x2, z2) || taken.has(z * W + x) || taken.has(z2 * W + x2) || near(lv, x, z, 1, door) || near(lv, x2, z2, 1, door)) continue
          if (lv.obj && Math.abs(x - lv.obj[0]) <= 2 && Math.abs(z - lv.obj[1]) <= 2) continue
          g[z * W + x] = g[z2 * W + x2] = CRATE
          const now = reach()
          if (now !== base - 2) { g[z * W + x] = g[z2 * W + x2] = FLOOR; continue }
          base = now
          lv.cars.push({ x, z, hz, flip: Rc() < 0.5 })
          break
        }
      }
    }
  }
  // Места появления: клетки пола подальше от старта (и от объекта), разнесённые друг от друга.
  const home = lv.obj || lv.home
  const dh = bfs(lv, home, walk), pool = []
  for (let i = 0; i < W * H; i++) if (g[i] === FLOOR && dh[i] >= 7 && !taken.has(i)) pool.push(i)
  pool.sort((a, b) => dh[b] - dh[a])
  lv.spawns = []
  for (const i of pool) { const x = i % W, z = Math.floor(i / W); if (lv.spawns.every(([sx, sz]) => Math.abs(sx - x) + Math.abs(sz - z) >= 5)) lv.spawns.push([x, z]); if (lv.spawns.length >= 12) break }
  if (!lv.spawns.length) lv.spawns.push(nearFloor(lv, W - 2, H - 2))

  // Гарнизоны (зачистка, выход, босс) и подборы по ходу.
  lv.garrisons = []; lv.pickups = []; lv.barrels = []
  const ids = Object.keys(T.mix)
  const pick = (k, roleOnly) => {
    const ok = ids.filter((id) => UNLOCK[T.enemies[id].role] <= k + 0.001 && (!roleOnly || T.enemies[id].role === roleOnly))
    const list = ok.length ? ok : [ids.find((id) => T.enemies[id].role === 'melee') || ids[0]]
    let r = R2() * list.reduce((s, id) => s + T.mix[id], 0)
    for (const id of list) if ((r -= T.mix[id]) <= 0) return id
    return list[0]
  }
  const spot = (x0, z0, x1, z1, min) => {
    for (let tries = 0; tries < 30; tries++) {
      const x = x0 + Math.floor(R2() * (x1 - x0 + 1)), z = z0 + Math.floor(R2() * (z1 - z0 + 1))
      if (!free(x, z) || taken.has(z * W + x) || dAll[z * W + x] < (min || 0)) continue
      taken.add(z * W + x)
      return [x, z]
    }
    return null
  }
  const roleOf = (r) => Object.keys(T.enemies).find((id) => T.enemies[id].role === r)
  const fight = goal === 'clear' || goal === 'exit' || goal === 'boss'
  if (fight && !lv.own) {
    for (const m of lv.macros) {
      if (m.start || m.vault) continue
      // Коридор и узкая пещера тесные: врагов меньше по числу клеток пола.
      let cells = 0
      for (let z = m.z0; z <= m.z1; z++) for (let x = m.x0; x <= m.x1; x++) if (g[z * W + x] === FLOOR) cells++
      const k = m.depth / lv.depthMax, n = Math.round((2 + 3 * k) * B.count * (goal === 'boss' ? 0.7 : goal === 'exit' ? 0.85 : 1) * Math.min(1, cells / 26)) - (m.lair ? 1 : 0)
      for (let j = 0; j < n; j++) { const c = spot(m.x0, m.z0, m.x1, m.z1, 5); if (c) lv.garrisons.push({ c, id: pick(k) }) }
    }
  }
  if (lv.own) for (const [ch, x, z] of lv.marks) {
    if (ch === 'e') lv.garrisons.push({ c: [x, z], id: pick(frac([x, z])) })
    else if (ROLE_CH[ch]) lv.garrisons.push({ c: [x, z], id: roleOf(ROLE_CH[ch]) || pick(frac([x, z])) })
  }
  // Ключ стережёт громила (или кто покрепче).
  if (goal === 'exit' && lv.key) {
    const id = roleOf('tank') || roleOf('melee') || ids[0], c = spot(lv.key[0] - 2, lv.key[1] - 2, lv.key[0] + 2, lv.key[1] + 2)
    if (c) lv.garrisons.push({ c, id, keeper: true })
  }
  // Подборы: свой план по меткам, иначе по комнатам (больше к концу); оружие темы по ходу уровня.
  const guns = T.weapons.filter((w) => w.from > 1)
  if (lv.own) {
    for (const [ch, x, z] of lv.marks) {
      if (ch === 'h') lv.pickups.push({ kind: 'heal', c: [x, z] })
      if (ch === 'a') lv.pickups.push({ kind: 'ammo', c: [x, z] })
      if (ch === 'r') lv.pickups.push({ kind: 'armor', c: [x, z] })
      if (ch === 'b') lv.barrels.push([wx(x), wz(z)])
      if (ch === 'w') { const gun = guns.shift(); if (gun) lv.pickups.push({ kind: 'gun', gun: gun.id, c: [x, z] }) }
    }
  } else {
    for (const m of lv.macros) {
      if (m.vault) continue
      const k = m.depth / lv.depthMax, q = T.level.pickups
      for (const [kind, p] of [['heal', 0.25 + 0.35 * k], ['ammo', 0.35 + 0.2 * k], ['armor', 0.12 + 0.15 * k]]) if (!m.start && R2() < p * q) { const c = spot(m.x0, m.z0, m.x1, m.z1); if (c) lv.pickups.push({ kind, c }) }
    }
  }
  // Оружие этапов по ходу: в зачистке, выходе и босса лежит на полу; в натиске и защите приходит припасами.
  if (fight) for (const gun of guns) {
    const want = (gun.from - 1) / 4
    let best = null, bd = 1e9
    for (let i = 0; i < W * H; i++) { if (!free(i % W, Math.floor(i / W)) || taken.has(i) || dAll[i] < 4) continue; const dd = Math.abs(dAll[i] / far - want) + R2() * 0.04; if (dd < bd) { bd = dd; best = [i % W, Math.floor(i / W)] } }
    if (best) { taken.add(best[1] * W + best[0]); lv.pickups.push({ kind: 'gun', gun: gun.id, c: best }) }
  }
  // Бочки у стен (не у своего плана): по одной в части комнат.
  if (!lv.own) {
    for (const m of lv.macros) {
      if (m.vault || m.kind === 'corr' || R2() > T.level.barrels * 0.8 || lv.barrels.length >= 10) continue
      for (let tries = 0; tries < 12; tries++) {
        const x = m.x0 + Math.floor(R2() * IN), z = m.z0 + Math.floor(R2() * IN)
        if (!free(x, z) || taken.has(z * W + x)) continue
        const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => g[(z + dz) * W + x + dx] === WALL)
        if (!wall || near(lv, x, z, 1, (c) => c === DOOR || c === LOCK)) continue
        taken.add(z * W + x)
        lv.barrels.push([wx(x) + wall[0] * 0.45, wz(z) + wall[1] * 0.45])
        break
      }
    }
  }
  // Ось двери: проход вдоль x, если стены сверху и снизу (по z).
  for (const dr of lv.doors) dr.axis = g[(dr.cz - 1) * W + dr.cx] === WALL || g[(dr.cz + 1) * W + dr.cx] === WALL ? 'x' : 'z'
  lv.far = far
  lv.ramps = rampsOf(T, lv, taken)
  delete lv.R
  return lv
}

// Командные цели: база другой стороны (lv.base, дальняя от старта клетка пола) и точки захвата 1 2 3 по пути от
// старта к ней (у своей базы, посередине, у чужой): клетка на доле k пути, ближе к прямой дороге и с полом вокруг.
// Без случайности: прочая раскладка уровня та же. Точки своего плана (1 2 3) остаются, недостающие добавляются.
function teamPlaces(lv, dAll, free, mark, goal) {
  const { W, H } = lv
  let far = 0
  for (let i = 0; i < W * H; i++) if (lv.g[i] === FLOOR && dAll[i] > far) { far = dAll[i]; lv.base = [i % W, Math.floor(i / W)] }
  if (!lv.base) lv.base = nearFloor(lv, W - 2, H - 2)
  mark(lv.base)
  if (goal !== 'domination') return
  const dB = bfs(lv, lv.base, walk), pts = lv.points || []
  const room = (x, z) => { let n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (free(x + dx, z + dz)) n++; return n }
  ;[0.2, 0.5, 0.8].forEach((k, n) => {
    if (pts[n]) return
    let best = null, bd = 1e9
    for (let i = 0; i < W * H; i++) {
      const x = i % W, z = Math.floor(i / W)
      if (!free(x, z) || dAll[i] < 0 || dB[i] < 0) continue
      const sum = dAll[i] + dB[i], dd = Math.abs(dAll[i] / Math.max(1, sum) - k) * 40 + (sum - far) * 0.6 - room(x, z) * 0.8
      if (dd < bd && pts.every((p) => !p || Math.abs(p[0] - x) + Math.abs(p[1] - z) > 4)) { bd = dd; best = [x, z] }
    }
    pts[n] = best || nearFloor(lv, Math.round(W * (0.2 + 0.3 * n)), Math.round(H / 2))
  })
  lv.points = pts
  for (const p of pts) mark(p)
}

// Лестницы и пандусы к ящикам (настоящая геометрия, genre-fps-solid.js): клетка пола перед ящиком, подход с другой
// стороны тоже пол; не у дверей, не у старта, не на занятых клетках, не к машинам. Сетка не меняется (враги ходят
// как раньше, по верху лестницы их ведёт высота опоры), своя случайность: прочая раскладка уровня та же.
// T.level.ramps: доля (0 — нет, 1 — обычно, до 2); { cx, cz, dx, dz (к ящику), kind: 'stairs' | 'ramp' }.
const RAMPS_MAX = 8
function rampsOf(T, lv, taken) {
  const { W, H, g } = lv, k = T.level.ramps === undefined ? 1 : Math.max(0, Math.min(2, +T.level.ramps || 0))
  if (!k) return []
  let s = 7177 + W * 131 + H * 71 + lv.start[0] * 7 + lv.start[1] * 3
  const Rr = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const cars = new Set()
  for (const c of lv.cars || []) { cars.add(c.z * W + c.x); cars.add((c.hz ? c.z : c.z + 1) * W + (c.hz ? c.x + 1 : c.x)) }
  const door = (c) => c === DOOR || c === LOCK, cand = []
  for (let z = 2; z < H - 2; z++) for (let x = 2; x < W - 2; x++) {
    const i = z * W + x
    if (g[i] !== FLOOR || taken.has(i) || near(lv, x, z, 1, door) || Math.abs(x - lv.start[0]) + Math.abs(z - lv.start[1]) < 2) continue
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (z + dz) * W + x + dx
      if (g[j] === CRATE && !cars.has(j) && g[(z - dz) * W + x - dx] === FLOOR) cand.push({ cx: x, cz: z, dx, dz })
    }
  }
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(Rr() * (i + 1)), t = cand[i]; cand[i] = cand[j]; cand[j] = t }
  const n = Math.min(RAMPS_MAX, Math.round(cand.length * 0.3 * k)), out = []
  for (const c of cand) {
    if (out.length >= n) break
    if (out.some((o) => Math.abs(o.cx - c.cx) + Math.abs(o.cz - c.cz) < 3)) continue
    out.push({ ...c, kind: T.era === 'future' || Rr() < 0.3 ? 'ramp' : 'stairs' })
  }
  return out
}

// Есть ли рядом (в квадрате r) клетка с условием.
function near(lv, x, z, r, test) {
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < lv.W && zz < lv.H && test(lv.g[zz * lv.W + xx])) return true }
  return false
}
