/*
 * genre-behind-arena.js: арена боя на технике движка genre-behind.js (mode: 'battle'). Без DOM и three: тот же
 * расклад в браузере, в бою (genre-behind-battle.js), у ботов и в тестах на node.
 *
 *   const A = makeArena(T)   // T из normalizeTheme (T.arena, T.seed)
 *   A.half                   поле [-half, half] по x и z; наши внизу (z > 0, нос к -z), враги вверху
 *   A.obstacles              [{ id, type: 'box' | 'round', x, z, hw, hd, rot, r, h, y, prop, cover }] укрытия и дома
 *   A.heightAt(x, z)         высота земли (холмы плавные, у баз и в местах старта ровно)
 *   A.spawns.us / .them      места старта [{ x, z, yaw }], A.bases.us / .them { x, z, r } круги баз
 *   A.pads                   места ящиков (ремонт, снаряды, рывок)
 *   A.points                 точки превосходства [{ id, label, x, z, r }] (goal.type domination), иначе []
 *   A.push(x, z, r)          выталкивание круга из препятствий и за край: { x, z, hit }
 *   A.blocked(a, b)          отрезок [x, y, z] -> [x, y, z] упирается в препятствие или землю: доля пути 0..1 или -1
 *   A.coverFrom(x, z, tx, tz, maxD)  точка за укрытием от стрелка (tx, tz) рядом с (x, z) или null
 *
 * Разрушаемые укрытия (arena.breakable, по умолчанию да): у ящиков, бочек, брёвен, стенок и остовов машин есть
 * запас прочности o.hp (o.hp0). A.hurtOb(o, dmg) отнимает прочность и ломает: o.dead, препятствие пропадает из
 * столкновений, линии огня, укрытий и сетки проезда. A.restore() ставит всё обратно (новый бой).
 * A.blocked(a, b, out): в out.o кладёт препятствие, в которое упёрся отрезок (null: земля или ничего).
 *
 * Вид арены (дома, камни, контейнеры, ограждение по краю) рисует genre-behind-view-battle.js по этим же числам.
 */
import { rng } from './look3d-base.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// Набор препятствий по виду арены: что ставить укрытием и что домами.
// Прочность разрушаемых укрытий (урон пушки среднего танка около 110..130). Дома, камни, деревья, контейнеры вечные.
export const OB_HP = { crate: 90, barrel: 40, log: 70, wall: 220, wreck: 200, tree: 45, pine: 45 }
// Что танк давит с ходу (м/с): мелкое от 4, стенку и остов только тяжёлый от 6.
export const CRUSH = { crate: 4, barrel: 3, log: 4, wall: 6, wreck: 6, tree: 2.5, pine: 2.5 }
// Падают, а не рассыпаются (как в танковых играх): дерево валит любой танк с ходу и снаряд; лежит, но не мешает.
export const FELLS = { tree: true, pine: true }
const KIT = {
  field: { cover: ['rock', 'log', 'crate', 'wall', 'tree'], house: 'building', low: false },
  town: { cover: ['crate', 'wall', 'barrel', 'car'], house: 'building', grid: true },
  desert: { cover: ['rock', 'mesa', 'crate', 'wall'], house: 'building' },
  canyon: { cover: ['rock', 'mesa', 'rock'], house: 'mesa' },
  snow: { cover: ['rock', 'pine', 'log', 'wall'], house: 'building' },
  ruins: { cover: ['wall', 'rock', 'crate', 'crater'], house: 'ruin', low: true },
  industrial: { cover: ['container', 'crate', 'barrel', 'wall'], house: 'hangar', grid: true },
}

export function makeArena(T) {
  const AR = T.arena, half = AR.half, r = rng((T.seed || 7) * 131 + 17)
  const kit = KIT[AR.kind] || KIT.field
  const obstacles = []
  const breakable = AR.breakable !== false
  // Старт и базы: наши внизу, враги вверху; зона старта и базы без препятствий.
  const baseZ = half * 0.72, spawnZ = half * 0.8
  // Радиус базы и точек из goal.radius (поля матча), без него прежние 13 м.
  const G = T.goal || {}, R = G.radius || 13
  const bases = { us: { x: 0, z: baseZ, r: R }, them: { x: 0, z: -baseZ, r: R } }
  const row = (z, yaw, n) => Array.from({ length: n }, (_, i) => ({ x: ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * 9, z: z + (yaw === 0 ? 1 : -1) * Math.floor(i / 5) * 9, yaw }))
  const spawns = { us: row(spawnZ, 0, 10), them: row(-spawnZ, Math.PI, 12) }
  // Точки превосходства (goal.type domination): одна в центре; две по бокам; три наискосок A, B, C. Без препятствий.
  const PTS = { 1: [[0, 0]], 2: [[-0.5, 0], [0.5, 0]], 3: [[-0.5, 0.25], [0, 0], [0.5, -0.25]] }
  const points = G.type === 'domination' ? (PTS[G.points] || PTS[3]).map(([x, z], i) => ({ id: 'ABC'[i], label: 'ABC'[i], x: x * half, z: z * half, r: R })) : []
  const clear = [...spawns.us.slice(0, 6), ...spawns.them.slice(0, 8)].map((p) => [p.x, p.z, 11]).concat([[bases.us.x, bases.us.z, R + 3], [bases.them.x, bases.them.z, R + 3]], points.map((p) => [p.x, p.z, R + 4]))

  // Холмы: несколько плавных бугров, у стартов и баз ровно (сглаживание к нулю в круге clear).
  const bumps = []
  // Число холмов по площади (на большой карте не реже), ширина чуть растёт с картой.
  const area = (half / 95) * (half / 95), wide = Math.sqrt(half / 95)
  const nb = Math.min(48, Math.round((3 + AR.hills * 7) * area))
  for (let i = 0; i < nb && AR.hills > 0.02; i++) {
    bumps.push({ x: (r() * 2 - 1) * half * 0.9, z: (r() * 2 - 1) * half * 0.85, s: (14 + r() * 22) * wide, a: (1.2 + r() * 3.2) * AR.hills * (r() < 0.25 ? -0.6 : 1) })
  }
  function flatK(x, z) {
    let k = 1
    for (const c of clear) { const d = Math.hypot(x - c[0], z - c[1]); if (d < c[2] + 10) k = Math.min(k, clamp((d - c[2]) / 10, 0, 1)) }
    return k
  }
  function heightAt(x, z) {
    if (!bumps.length) return 0
    let h = 0
    for (const b of bumps) { const dx = x - b.x, dz = z - b.z; h += b.a * Math.exp(-(dx * dx + dz * dz) / (b.s * b.s)) }
    // К краю поле поднимается валом: техника видит границу.
    const e = Math.max(Math.abs(x), Math.abs(z)) - half * 0.94
    if (e > 0) h += e * 0.4
    return h * flatK(x, z)
  }

  const freeAt = (x, z, rad) => {
    if (Math.abs(x) > half - rad - 4 || Math.abs(z) > half - rad - 4) return false
    for (const c of clear) if (Math.hypot(x - c[0], z - c[1]) < c[2] + rad) return false
    for (const o of obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + rad + 3.5) return false
    return true
  }
  let id = 0
  function add(o) {
    o.id = id++
    o.r = o.type === 'round' ? o.r : Math.hypot(o.hw, o.hd)
    o.y = heightAt(o.x, o.z) - 0.3
    // Укрытие: за ним прячется техника (выше 1.6 м).
    o.cover = o.h >= 1.6
    if (breakable && OB_HP[o.prop]) o.hp = o.hp0 = OB_HP[o.prop]
    if (FELLS[o.prop]) o.fell = true
    obstacles.push(o)
    return o
  }
  function tryPlace(make, tries = 30) {
    for (let k = 0; k < tries; k++) {
      const o = make()
      if (freeAt(o.x, o.z, o.type === 'round' ? o.r : Math.hypot(o.hw, o.hd))) return add(o)
    }
    return null
  }
  const any = () => (r() * 2 - 1) * half * 0.86
  const inner = () => (r() * 2 - 1) * half * 0.62

  // Дома и большие постройки: в городе и на заводе кварталами вдоль улиц, иначе россыпью.
  const houses = Math.round(AR.buildings * (half / 95) * (half / 95) * (kit.grid ? 26 : 12))
  if (kit.grid && houses) {
    const step = 30, cells = []
    for (let gx = -half + 22; gx <= half - 22; gx += step) for (let gz = -half * 0.58; gz <= half * 0.58; gz += step) cells.push([gx, gz])
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = cells[i]; cells[i] = cells[j]; cells[j] = t }
    for (const [gx, gz] of cells.slice(0, houses)) {
      const hw = 5 + r() * 5, hd = 5 + r() * 5
      const o = { type: 'box', x: gx + (r() - 0.5) * 6, z: gz + (r() - 0.5) * 6, hw, hd, rot: 0, h: kit.house === 'hangar' ? 7 + r() * 4 : 7 + r() * 9, prop: kit.house }
      if (freeAt(o.x, o.z, Math.hypot(hw, hd))) add(o)
    }
  } else {
    for (let i = 0; i < houses; i++) {
      tryPlace(() => {
        if (kit.house === 'mesa') { const rr = 6 + r() * 7; return { type: 'round', x: inner(), z: inner(), r: rr, h: 7 + r() * 9, prop: 'mesa' } }
        const hw = 4 + r() * 4, hd = 4 + r() * 4
        return { type: 'box', x: inner(), z: inner(), hw, hd, rot: r() * Math.PI, h: kit.low ? 4 + r() * 3 : 7 + r() * 3, prop: kit.house }
      })
    }
  }

  // Укрытия: камни, стенки, ящики, контейнеры, брёвна, деревья.
  const nc = Math.round((8 + AR.cover * 34) * (half / 95) * (half / 95))
  for (let i = 0; i < nc; i++) {
    const kind = kit.cover[i % kit.cover.length]
    tryPlace(() => {
      const x = any(), z = (r() * 2 - 1) * half * 0.7
      switch (kind) {
        case 'rock': { const rr = 1.6 + r() * 2.6; return { type: 'round', x, z, r: rr, h: rr * (0.9 + r() * 0.5), prop: 'rock' } }
        case 'mesa': { const rr = 4 + r() * 4; return { type: 'round', x, z, r: rr, h: 5 + r() * 6, prop: 'mesa' } }
        // Размеры как в жизни рядом с танком (~7 м длиной, 2,5..3 м высотой): деревья 8..12 м, штабель ящиков 2 на 2 в два яруса по 1,2 м (площадь прежняя: от неё расклад арены),
        // бочки ~1 м, стенка 2 м, дом с коньком 7..10 м. Высота дерева без случайности: расклад арены прежний.
        case 'tree': return { type: 'round', x, z, r: 1.1, h: 8 + (obstacles.length * 7) % 5, prop: 'tree' }
        case 'pine': return { type: 'round', x, z, r: 1.1, h: 9 + (obstacles.length * 5) % 5, prop: 'pine' }
        case 'log': return { type: 'box', x, z, hw: 3.2, hd: 0.6, rot: r() * Math.PI, h: 1.1, prop: 'log' }
        case 'crate': return { type: 'box', x, z, hw: 1.6, hd: 1.6, rot: r() * Math.PI, h: 2.4, prop: 'crate' }
        case 'barrel': return { type: 'round', x, z, r: 1.4, h: 1.0, prop: 'barrel' }
        case 'car': return { type: 'box', x, z, hw: 1.1, hd: 2.3, rot: r() * Math.PI, h: 1.5, prop: 'wreck' }
        case 'container': return { type: 'box', x, z, hw: 1.3, hd: 3.1, rot: Math.round(r() * 4) * Math.PI / 4, h: 2.7 * (r() < 0.35 ? 2 : 1), prop: 'container' }
        case 'crater': return { type: 'round', x, z, r: 2.2, h: 1.0, prop: 'rubble' }
        default: return { type: 'box', x, z, hw: 3.5 + r() * 2.5, hd: 0.45, rot: r() * Math.PI, h: 2.0, prop: 'wall' }
      }
    })
  }

  // Рощи на лугу и в снегу: по 3..6 деревьев (на большой карте больше), их валят танки и снаряды.
  const grove = kit.cover.includes('pine') ? 'pine' : kit.cover.includes('tree') ? 'tree' : ''
  const ng = grove ? Math.round((2 + AR.cover * 4) * (half / 95) * (half / 95)) : 0
  for (let g = 0; g < ng; g++) {
    const cx = any(), cz = (r() * 2 - 1) * half * 0.66, n = 3 + Math.floor(r() * 4)
    for (let k = 0; k < n; k++) tryPlace(() => {
      const a = r() * 6.283, d = k ? 3 + r() * 6 : 0
      return { type: 'round', x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, r: 1.1, h: (grove === 'pine' ? 9 : 8) + (obstacles.length * 7) % 5, prop: grove }
    }, 4)
  }

  // Ящики: по середине поля и на флангах.
  const pads = []
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 30; k++) {
      const x = (i % 3 - 1) * half * 0.6 + (r() - 0.5) * 14, z = (i < 3 ? -1 : 1) * half * 0.2 + (r() - 0.5) * 16
      if (freeAt(x, z, 1.5)) { pads.push({ x, z }); break }
    }
  }

  // ---------- столкновения и линия огня ----------
  // Круг (x, z, rad) против препятствия: выталкивание по ближайшей точке.
  function pushOne(o, x, z, rad) {
    if (o.type === 'round') {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + rad
      if (d >= m || d < 1e-6) return null
      return [dx / d * (m - d), dz / d * (m - d)]
    }
    const c = Math.cos(o.rot), s = Math.sin(o.rot)
    const lx = (x - o.x) * c - (z - o.z) * s, lz = (x - o.x) * s + (z - o.z) * c
    const px = clamp(lx, -o.hw, o.hw), pz = clamp(lz, -o.hd, o.hd)
    let dx = lx - px, dz = lz - pz, d = Math.hypot(dx, dz)
    if (d >= rad) return null
    let ox, oz
    if (d < 1e-6) {
      // Центр внутри: наружу через ближнюю сторону.
      const ex = o.hw - Math.abs(lx), ez = o.hd - Math.abs(lz)
      if (ex < ez) { ox = Math.sign(lx || 1) * (ex + rad); oz = 0 } else { ox = 0; oz = Math.sign(lz || 1) * (ez + rad) }
    } else { ox = dx / d * (rad - d); oz = dz / d * (rad - d) }
    return [ox * c + oz * s, -ox * s + oz * c]
  }
  // ob: препятствие, о которое упёрлись (для давки), null у края поля.
  function push(x, z, rad) {
    let hit = false, ob = null
    for (let pass = 0; pass < 2; pass++) {
      for (const o of obstacles) {
        if (o.dead || Math.abs(x - o.x) > o.r + rad || Math.abs(z - o.z) > o.r + rad) continue
        const p = pushOne(o, x, z, rad)
        if (p) { x += p[0]; z += p[1]; hit = true; ob = o }
      }
    }
    const lim = half - rad - 1
    if (Math.abs(x) > lim) { x = clamp(x, -lim, lim); hit = true }
    if (Math.abs(z) > lim) { z = clamp(z, -lim, lim); hit = true }
    return { x, z, hit, ob }
  }
  // Отрезок против препятствия в плоскости: доля пути входа 0..1 или -1.
  function segHit(o, ax, az, bx, bz) {
    if (o.type === 'round') {
      const dx = bx - ax, dz = bz - az, fx = ax - o.x, fz = az - o.z
      const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), cc = fx * fx + fz * fz - o.r * o.r
      if (cc <= 0) return 0
      const disc = b * b - 4 * a * cc
      if (disc < 0 || a < 1e-9) return -1
      const t = (-b - Math.sqrt(disc)) / (2 * a)
      return t >= 0 && t <= 1 ? t : -1
    }
    const c = Math.cos(o.rot), s = Math.sin(o.rot)
    const lx0 = (ax - o.x) * c - (az - o.z) * s, lz0 = (ax - o.x) * s + (az - o.z) * c
    const lx1 = (bx - o.x) * c - (bz - o.z) * s, lz1 = (bx - o.x) * s + (bz - o.z) * c
    let t0 = 0, t1 = 1
    const dx = lx1 - lx0, dz = lz1 - lz0
    for (const [p, d, e] of [[lx0, dx, o.hw], [lz0, dz, o.hd]]) {
      if (Math.abs(d) < 1e-9) { if (p < -e || p > e) return -1; continue }
      let ta = (-e - p) / d, tb = (e - p) / d
      if (ta > tb) { const q = ta; ta = tb; tb = q }
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb)
      if (t0 > t1) return -1
    }
    return t0
  }
  function blocked(a, b, out) {
    let best = -1, bo = null
    const minX = Math.min(a[0], b[0]), maxX = Math.max(a[0], b[0]), minZ = Math.min(a[2], b[2]), maxZ = Math.max(a[2], b[2])
    for (const o of obstacles) {
      if (o.dead || o.x + o.r < minX || o.x - o.r > maxX || o.z + o.r < minZ || o.z - o.r > maxZ) continue
      const t = segHit(o, a[0], a[2], b[0], b[2])
      if (t < 0 || (best >= 0 && t >= best)) continue
      // По высоте: снаряд над препятствием пролетает.
      const y = a[1] + (b[1] - a[1]) * t
      if (y < o.y + o.h) { best = t; bo = o }
    }
    // Земля: шаги по 3 м (холмы плавные).
    if (bumps.length) {
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(len / 3))
      for (let i = 1; i <= n; i++) {
        const t = i / n
        if (best >= 0 && t >= best) break
        const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t
        if (y < heightAt(x, z) - 0.05) { best = t; bo = null; break }
      }
    }
    if (out) out.o = bo
    return best
  }
  // Точка за укрытием от стрелка: препятствие между точкой и стрелком, ближе к нам.
  function coverFrom(x, z, tx, tz, maxD = 40) {
    let best = null, bd = Infinity
    for (const o of obstacles) {
      if (!o.cover || o.dead) continue
      const d0 = Math.hypot(o.x - x, o.z - z)
      if (d0 > maxD) continue
      const ax = o.x - tx, az = o.z - tz, al = Math.hypot(ax, az) || 1
      const off = (o.type === 'round' ? o.r : Math.max(o.hw, o.hd)) + 3.6
      const px = o.x + (ax / al) * off, pz = o.z + (az / al) * off
      if (Math.abs(px) > half - 6 || Math.abs(pz) > half - 6) continue
      const d = Math.hypot(px - x, pz - z) + Math.hypot(px - tx, pz - tz) * 0.15
      if (d < bd) { bd = d; best = { x: px, z: pz, o } }
    }
    return best
  }
  // ---------- проезд: сетка занятости и поиск пути ----------
  // Клетка 2.5 м, препятствия раздуты на полкорпуса (2.8 м), высоту не смотрим: техника не перелезает.
  const CELL = 2.5, INF = 2.8
  let grid = null
  function busy(i, j) {
    const x = -half + (i + 0.5) * CELL, z = -half + (j + 0.5) * CELL
    if (Math.abs(x) > half - 3.5 || Math.abs(z) > half - 3.5) return 1
    for (const o of obstacles) {
      if (o.dead || Math.abs(x - o.x) > o.r + INF || Math.abs(z - o.z) > o.r + INF) continue
      if (pushOne(o, x, z, INF)) return 1
    }
    return 0
  }
  // Сломано одно укрытие: пересчитать только клетки вокруг него (вся сетка большой карты это десятки мс).
  function regrid(o) {
    if (!grid) return
    const { n, g } = grid, R = o.r + INF + CELL, cl = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / CELL)))
    for (let j = cl(o.z - R); j <= cl(o.z + R); j++) for (let i = cl(o.x - R); i <= cl(o.x + R); i++) g[j * n + i] = busy(i, j)
  }
  function buildGrid() {
    const n = Math.ceil((half * 2) / CELL), g = new Uint8Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = busy(i, j)
    grid = { n, g }
  }
  const cellOf = (v) => Math.max(0, Math.min(grid.n - 1, Math.floor((v + half) / CELL)))
  function free(x, z) { if (!grid) buildGrid(); return !grid.g[cellOf(z) * grid.n + cellOf(x)] }
  // Прямой проезд от a до b без занятых клеток (шаг 1.2 м).
  function lineFree(ax, az, bx, bz) {
    if (!grid) buildGrid()
    const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(len / 1.2))
    for (let i = 1; i <= k; i++) { const t = i / k; if (!free(ax + (bx - ax) * t, az + (bz - az) * t)) return false }
    return true
  }
  // A* по 8 соседям; путь сглажен (точки, между которыми прямой проезд). null, если пути нет.
  function route(ax, az, bx, bz) {
    if (!grid) buildGrid()
    const { n, g } = grid
    const si = cellOf(ax), sj = cellOf(az)
    let ti = cellOf(bx), tj = cellOf(bz)
    if (g[tj * n + ti]) {
      let bd = Infinity, bi = -1, bj = -1
      for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) {
        const i = ti + di, j = tj + dj
        if (i < 0 || j < 0 || i >= n || j >= n || g[j * n + i]) continue
        const d = di * di + dj * dj
        if (d < bd) { bd = d; bi = i; bj = j }
      }
      if (bi < 0) return null
      ti = bi; tj = bj
    }
    const start = sj * n + si, goal = tj * n + ti
    const gs = new Float32Array(n * n).fill(Infinity), from = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n)
    const heap = [], hf = []
    const hpush = (c, f) => { heap.push(c); hf.push(f); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p } }
    const hpop = () => {
      const top = heap[0], lc = heap.pop(), lf = hf.pop()
      if (heap.length) {
        heap[0] = lc; hf[0] = lf
        let i = 0
        for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m }
      }
      return top
    }
    const hx = (c) => { const i = c % n, j = (c - i) / n, dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz) }
    gs[start] = 0; hpush(start, hx(start))
    let found = false, guard = 0
    while (heap.length && guard++ < n * n * 2) {
      const c = hpop()
      if (done[c]) continue
      done[c] = 1
      if (c === goal) { found = true; break }
      const ci = c % n, cj = (c - ci) / n
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue
        const i = ci + di, j = cj + dj
        if (i < 0 || j < 0 || i >= n || j >= n) continue
        const nc = j * n + i
        // Из занятой клетки (машину прижало к стене) выезжать можно куда угодно, дальше только по свободным.
        const out = g[c] === 1
        if (g[nc] && nc !== goal && !out) continue
        // По диагонали не срезать угол занятой клетки.
        if (!out && di && dj && (g[cj * n + i] || g[j * n + ci])) continue
        const ng = gs[c] + (di && dj ? 1.414 : 1) + (g[nc] ? 3 : 0)
        if (ng < gs[nc]) { gs[nc] = ng; from[nc] = c; hpush(nc, ng + hx(nc)) }
      }
    }
    if (!found) return null
    const cells = []
    for (let c = goal; c >= 0 && c !== start; c = from[c]) cells.push(c)
    cells.reverse()
    const pts = cells.map((c) => { const i = c % n, j = (c - i) / n; return [-half + (i + 0.5) * CELL, -half + (j + 0.5) * CELL] })
    if (!pts.length) return [[bx, bz]]
    pts[pts.length - 1] = free(bx, bz) ? [bx, bz] : pts[pts.length - 1]
    // Сглаживание: от текущей точки к самой дальней видимой.
    const out = []
    let cx = ax, cz = az, k = 0
    while (k < pts.length) {
      let far = k
      for (let m = pts.length - 1; m > k; m--) if (lineFree(cx, cz, pts[m][0], pts[m][1])) { far = m; break }
      out.push(pts[far]); cx = pts[far][0]; cz = pts[far][1]; k = far + 1
    }
    return out
  }
  // ---------- разрушение ----------
  // Урон укрытию: true, если от этого оно сломалось.
  function hurtOb(o, dmg) {
    if (!o || !o.hp0 || o.dead) return false
    o.hp -= dmg
    if (o.hp > 0) return false
    o.hp = 0; o.dead = true; o.cover = false
    // Сетку проезда поправить: на месте укрытия теперь проезд.
    regrid(o)
    return true
  }
  function restore() {
    let any = false
    for (const o of obstacles) if (o.hp0) { if (o.dead) any = true; o.dead = false; o.hp = o.hp0; o.cover = o.h >= 1.6; o.fall = null }
    if (any) grid = null
  }
  // Сломанные сейчас (номера): для сети и проверки.
  const brokenIds = () => obstacles.filter((o) => o.dead).map((o) => o.id)
  // Сеть: поставить сломанные по списку хозяина: номер или [номер, куда упало дерево x, z].
  function setBroken(list) {
    const want = new Map()
    for (const v of list || []) { if (Array.isArray(v)) want.set(v[0], v.length > 2 ? [+v[1] || 0, +v[2] || 0] : null); else want.set(v, null) }
    for (const o of obstacles) {
      if (!o.hp0) continue
      const d = want.has(o.id)
      if (d && o.fell && want.get(o.id) && !o.dead) o.fall = want.get(o.id)
      if (d !== !!o.dead) { o.dead = d; o.hp = d ? 0 : o.hp0; o.cover = !d && o.h >= 1.6; if (!d) o.fall = null; regrid(o) }
    }
  }
  return { half, kind: AR.kind, obstacles, heightAt, spawns, bases, points, pads, push, blocked, coverFrom, bumps, free, lineFree, route, hurtOb, restore, brokenIds, setBroken }
}
