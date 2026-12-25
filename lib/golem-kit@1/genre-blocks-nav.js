/*
 * genre-blocks-nav.js: подсказка боту-проходчику движка «мир из блоков» (genre-blocks.js). Без three и DOM.
 *
 * Бот получает снимок игры копией (Golem.test.state), мира в нём нет. Поэтому путь и ближайшую цель считает игра:
 * sim.snapshot().bot = { task, to: [x, z] куда идти, jump, aim: [x, y, z] куда смотреть, cell: блок под прицел,
 * mob: житель под прицел, dig, use, slot: место панели, craft: номер среди доступных рецептов, swap: [из, в] }.
 * Жмёт клавиши и крутит взгляд сам бот (genre-blocks-bot.js), как игрок.
 *
 * Что умеет: дойти (поиск пути по клеткам: шаг вверх на блок, вниз на три, вплавь; лаву обходит), добыть блок
 * (видимый с пути; иначе шахта вниз под собой к ближайшей жиле), собрать цепочку рецептов (бревно, доски, палки,
 * кирка нужного уровня), поставить блоки кольцом вокруг себя, подняться столбом (прыжок и блок под ноги), пережить
 * ночь в укрытии (яма в три блока и крышка над головой), поесть, найти реликвию, отбиться от жителя рядом.
 * Живой мир (тема world.physics): сыпучий блок на крышку не идёт (упадёт на голову), про запас бот держит блок,
 * который держится сам; бочонки он не ставит и не поджигает; без дела подбирает лежащий рядом предмет.
 * Станки (тема stations): рецепту нужен верстак или печь, а рядом их нет: станок из рюкзака ставится на свободную
 * клетку в шаге от героя (нет в рюкзаке: сначала собрать); у печи бот ждёт, пока идёт плавка.
 */
import { EYE, REACH, HOT } from './genre-blocks-data.js'

const PICKS = ['', 'pick_wood', 'pick_stone', 'pick_iron']
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const DIR6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const SOIL = ['dirt', 'sand', 'stone', 'darkrock', 'sandstone', 'wood']
// Клетки вокруг героя под станок: сначала в шаге, потом в двух.
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]

export function makeNav(T, sim) {
  const BL = T.reg.blocks, IT = T.reg.items, physics = !!T.world.physics
  let st = null
  const reset = () => { st = { at: -9, airT: 0, cache: null, site: null, den: null, keep: {}, stock: {}, bad: new Set(), badTier: -1, far: null, rkey: '', path: null, rt: -9, found: null, px: 0, py: 0, pz: 0, moveT: 0, stuck: 0, p0: sim.S ? sim.S.stats.placed : 0, b0: sim.S ? sim.S.stats.broken : 0 } }
  const cellOf = (H) => [Math.floor(H.x), Math.floor(H.y + 0.01), Math.floor(H.z)]
  const dropOf = (b) => (b.drop === undefined ? b.key : b.drop)

  // Клетка пути: 1 стоять, 2 плыть по поверхности, 0 нельзя.
  function node(x, y, z) {
    const W = sim.world
    if (x < 1 || z < 1 || x >= W.W - 1 || z >= W.D - 1 || y < 1 || y >= W.H - 2 || W.solid(x, y, z) || W.solid(x, y + 1, z)) return 0
    const liq = W.liquid(x, y, z)
    if (liq) return BL[liq].key === 'lava' || W.liquid(x, y + 1, z) ? 0 : 2
    return W.solid(x, y - 1, z) ? 1 : 0
  }
  // Поиск пути A*: goal(x, y, z) -> находка или ложь; (hx, hz) цель для оценки (без неё поиск вширь).
  function search(start, goal, hx, hz, limit = 1500) {
    const W = sim.world, key = (x, y, z) => W.idx(x, y, z)
    const open = [], g = new Map(), from = new Map()
    const h = (x, z) => (hx === undefined ? 0 : 10 * (Math.abs(x - hx) + Math.abs(z - hz)))
    const push = (n) => { let i = open.length; open.push(n); while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= n[0]) break; open[i] = open[p]; i = p } open[i] = n }
    const pop = () => { const top = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[c][0] >= n[0]) break; open[i] = open[c]; i = c } open[i] = n } return top }
    g.set(key(...start), 0)
    push([h(start[0], start[2]), 0, start[0], start[1], start[2]])
    let best = start, bh = h(start[0], start[2]), found = null, end = null, seen = 0
    while (open.length && seen < limit) {
      const [, gc, x, y, z] = pop()
      if (gc > g.get(key(x, y, z))) continue
      seen++
      const f = goal(x, y, z)
      if (f) { found = f; end = [x, y, z]; break }
      const hh = h(x, z)
      if (hh < bh) { bh = hh; best = [x, y, z] }
      const wet = node(x, y, z) === 2
      for (const [dx, dz] of DIR4) {
        const nx = x + dx, nz = z + dz
        for (let dy = 1; dy >= -3; dy--) {
          const ny = y + dy
          if (dy === 1 && W.solid(x, y + 2, z)) continue
          if (dy < 0 && W.solid(nx, ny + 2, nz)) break
          const k = node(nx, ny, nz)
          if (!k) { if (dy <= 0 && W.solid(nx, ny, nz)) break; continue }
          const cost = gc + (k === 2 ? 24 : dy === 1 ? 15 : dy < 0 ? 11 - dy : 10) + (wet ? 6 : 0), kk = key(nx, ny, nz)
          if (g.has(kk) && g.get(kk) <= cost) break
          g.set(kk, cost); from.set(kk, [x, y, z])
          push([cost + h(nx, nz), cost, nx, ny, nz])
          break
        }
      }
    }
    const path = []
    for (let p = end || best; p; p = from.get(key(p[0], p[1], p[2]))) path.unshift(p)
    return { path, found, reached: !!end }
  }
  // Ближайший блок из ids, видимый из глаз в точке (ex, ey, ez), не дальше r. Поставленные игроком блоки не в счёт
  // (иначе бот разбирает свою же стройку), кроме own.
  function seeNear(ex, ey, ez, ids, r = 4, own = false) {
    const W = sim.world, cx = Math.floor(ex), cy = Math.floor(ey), cz = Math.floor(ez)
    let best = null, bd = 99
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, y = cy + dy, z = cz + dz
      if (!ids.has(W.get(x, y, z)) || (!own && sim.S.placed.has(W.idx(x, y, z)))) continue
      const d = Math.hypot(x + 0.5 - ex, y + 0.5 - ey, z + 0.5 - ez)
      if (d < bd && W.sees(ex, ey, ez, x, y, z, REACH - 0.3)) { bd = d; best = [x, y, z] }
    }
    return best
  }
  // Путь с памятью: тот же ключ ведёт по найденному пути, пока герой на нём.
  function route(keyName, goal, hx, hz, limit) {
    const S = sim.S, c = cellOf(S.hero)
    if (st.rkey === keyName && st.path && S.t - st.rt < 3) {
      const i = st.path.findIndex((p) => p[0] === c[0] && p[2] === c[2] && Math.abs(p[1] - c[1]) <= 1)
      if (i >= 0 && i < st.path.length - 1) return { next: st.path[i + 1], found: st.found }
    }
    const r = search(c, goal, hx, hz, limit)
    st.rkey = keyName; st.path = r.path; st.rt = S.t; st.found = r.found
    return r.path.length > 1 ? { next: r.path[1], found: r.found, reached: r.reached } : { next: null, found: r.found, reached: r.reached }
  }
  const walk = (task, next, more) => { const H = sim.S.hero; return { task, to: [next[0] + 0.5, next[2] + 0.5], jump: next[1] > Math.floor(H.y + 0.01) || H.water, ...more } }

  // ---------- рюкзак ----------
  const slotOf = (k) => sim.S.slots.findIndex((s, i) => i < HOT && s && s.k === k)
  // Место панели с предметом; лежит в рюкзаке: перестановка в выбранное место (swap).
  function hold(k, h) {
    const S = sim.S, i = slotOf(k)
    if (i >= 0) { if (i !== S.hot) h.slot = i; return h }
    const j = S.slots.findIndex((s) => s && s.k === k)
    if (j >= 0) h.swap = [j, S.hot]
    return h
  }
  function bestPick() { let t = 0; for (const s of sim.S.slots) if (s && IT[s.k] && IT[s.k].kind === 'pick') t = Math.max(t, IT[s.k].tier); return t }
  function toolKey(kind) { let best = '', v = 0; for (const s of sim.S.slots) { const it = s && IT[s.k]; if (it && (!kind || it.kind === kind) && (it.dmg || 0) + (it.kind === kind ? 10 : 0) > v) { v = (it.dmg || 0) + (it.kind === kind ? 10 : 0); best = s.k } } return best }
  const withTool = (h) => { const k = PICKS[bestPick()]; return k ? hold(k, h) : h }
  // Блок под стройку и под ноги: которого больше; то, что отложено под рецепт (st.keep), не трогаем.
  // В живом мире бочонки в стройку не идут; firm: только блок, который держится без опоры снизу (крышка укрытия).
  function placeable(firm) {
    let best = '', n = 0
    const have = {}
    for (const s of sim.S.slots) if (s) have[s.k] = (have[s.k] || 0) + s.n
    for (const k of Object.keys(have)) { const b = BL[sim.idOf[k]], free = have[k] - (st.keep[k] || 0); if (b && b.build && b.solid && b.key !== 'lamp' && !b.station && !(physics && (b.boom || (firm && b.loose))) && free > n) { n = free; best = k } }
    return best
  }
  function foodKey() { for (const s of sim.S.slots) if (s && IT[s.k] && IT[s.k].kind === 'food') return s.k; return '' }
  // Блоки мира, из которых падает предмет.
  function sources(item) {
    const out = [], counts = sim.gen.counts
    BL.forEach((b, id) => { if (b && id && !b.liquid && b.hard >= 0 && dropOf(b) === item && counts[b.key] > 0) out.push(id) })
    if (item === 'apple' && counts.leaves) out.push(sim.idOf.leaves)
    // Есть рецепт, а в мире блок редкость (светильники святилищ, кирпич их площадок): делать, а не искать.
    if (out.length && T.recipes.some((r) => r.out === item) && out.reduce((n, id) => n + (counts[BL[id].key] || 0), 0) < 200) return []
    return out
  }

  // ---------- задачи ----------
  // Добыть блок из ids: видимый отсюда, иначе путь к видимому, иначе шахта к ближайшему.
  // Ближайший блок из набора по всему миру вокруг героя (кольцами столбцов). Счёт дорогой: ответ живёт 4 с, пока
  // блок на месте. Клетки, к которым не пробиться нынешней киркой (st.bad), пропускаются.
  function nearest(set, note, own) {
    const S = sim.S, W = sim.world, c = cellOf(S.hero), f = st.far
    if (st.badTier !== bestPick()) { st.badTier = bestPick(); st.bad.clear(); st.far = null }
    if (f && f.note === note && S.t - f.at < 4 && set.has(W.get(f.cell[0], f.cell[1], f.cell[2])) && !st.bad.has(W.idx(f.cell[0], f.cell[1], f.cell[2]))) return f.cell
    let best = null, bd = 1e9
    for (let rad = 0; rad <= 30 && !best; rad += 2) for (let z = c[2] - rad; z <= c[2] + rad; z++) for (let x = c[0] - rad; x <= c[0] + rad; x++) {
      if (Math.max(Math.abs(x - c[0]), Math.abs(z - c[2])) < rad - 1 || x < 2 || z < 2 || x >= W.W - 2 || z >= W.D - 2) continue
      for (let y = W.H - 2; y > 1; y--) if (set.has(W.get(x, y, z)) && (own || !S.placed.has(W.idx(x, y, z))) && !st.bad.has(W.idx(x, y, z))) {
        const d = Math.hypot(x - c[0], z - c[2]) + Math.abs(y - c[1]) * 0.6
        if (d < bd && !W.liquid(x, W.top[z * W.W + x] + 1, z)) { bd = d; best = [x, y, z] }
      }
    }
    st.far = best ? { note, at: S.t, cell: best } : null
    return best
  }
  // Добыть блок из ids: видимый отсюда; иначе путь к месту, откуда виден ближайший; иначе подъём или шахта к нему.
  function mine(ids, note, own = false) {
    const S = sim.S, H = S.hero, set = new Set(ids), c = cellOf(H), ey = H.y + EYE
    const t = seeNear(H.x, ey, H.z, set, 4, own)
    if (t) return withTool({ task: 'mine', aim: [t[0] + 0.5, t[1] + 0.5, t[2] + 0.5], cell: t, dig: true, note })
    const best = nearest(set, note, own)
    if (!best) return { task: 'wait', note: 'no ' + note }
    const r = route('mine:' + note + best.join(','), (x, y, z) => Math.abs(x - best[0]) + Math.abs(z - best[2]) <= 6 && seeNear(x + 0.5, y + EYE, z + 0.5, set, 3, own), best[0], best[2], 1800)
    if (r.found && r.next) return walk('goto', r.next, { note })
    // Уже у места, откуда блок виден из середины клетки: встать по центру, потом копать в его сторону.
    if (r.found) return Math.hypot(H.x - c[0] - 0.5, H.z - c[2] - 0.5) > 0.2 ? { task: 'goto', to: [c[0] + 0.5, c[2] + 0.5], jump: false, note } : withTool({ task: 'mine', aim: [r.found[0] + 0.5, r.found[1] + 0.5, r.found[2] + 0.5], cell: null, dig: true, note })
    // Пешком к видимому месту не дойти: блок выше (герой в яме или пещере) — подняться; ниже — копать к нему.
    return best[1] > c[1] + 2 || (best[1] >= c[1] - 1 && boxed(c)) ? ascend(note) : dig(best, note)
  }
  // Герой в яме или под крышей: пешком отсюда не уйти, сначала наверх.
  const boxed = (c) => inPit(c) || sim.world.top[c[2] * sim.world.W + c[0]] > c[1] + 1
  // Вверх из ямы или пещеры: потолок над головой сломать, блок под ноги поставить (нет блока — взять из стены).
  function ascend(note) {
    const H = sim.S.hero, W = sim.world, c = cellOf(H)
    const aimAt = (x, y, z) => withTool({ task: 'mine', aim: [x + 0.5, y + 0.5, z + 0.5], cell: [x, y, z], dig: true, note, to: [c[0] + 0.5, c[2] + 0.5] })
    const soft = (x, y, z) => { const b = BL[W.get(x, y, z)]; return !!b && b.key !== 'air' && !b.liquid && b.hard >= 0 }
    for (const y of [c[1] + 2, c[1] + 3]) if (soft(c[0], y, c[2])) return aimAt(c[0], y, c[2])
    const k = placeable()
    if (k) return pillar(k, 'up')
    for (const [dx, dz] of DIR4) for (const y of [c[1] + 1, c[1]]) if (soft(c[0] + dx, y, c[2] + dz)) return aimAt(c[0] + dx, y, c[2] + dz)
    return { task: 'wait', note: 'pit' }
  }
  // Копать к клетке: над ней — вниз под собой; сбоку — ход в рост героя.
  function dig(t, note) {
    const S = sim.S, H = S.hero, W = sim.world, c = cellOf(H)
    const aimAt = (x, y, z) => withTool({ task: 'mine', aim: [x + 0.5, y + 0.5, z + 0.5], cell: [x, y, z], dig: true, note, to: [c[0] + 0.5, c[2] + 0.5] })
    const hard = (x, y, z) => { const b = BL[W.get(x, y, z)]; return !!b && b.key !== 'air' && !b.liquid && W.solid(x, y, z) }
    // Блок на пути не берёт нынешняя кирка (основа мира, руда выше уровнем): цель откладываем, найдётся другая.
    const tool = PICKS[bestPick()]
    const stuck = (x, y, z) => hard(x, y, z) && sim.breakTime(W.get(x, y, z), tool) === Infinity
    const drop = () => { st.bad.add(W.idx(t[0], t[1], t[2])); return { task: 'wait', note } }
    if (c[0] === t[0] && c[2] === t[2]) {
      if (t[1] >= c[1]) return stuck(c[0], c[1] + 2, c[2]) ? drop() : aimAt(c[0], c[1] + 2, c[2])
      if (W.liquid(c[0], c[1] - 1, c[2]) || stuck(c[0], c[1] - 1, c[2])) return drop()
      return aimAt(c[0], c[1] - 1, c[2])
    }
    // По земле до столбца цели, пока идётся.
    const r = route('col:' + t[0] + ',' + t[2], (x, y, z) => x === t[0] && z === t[2] && y > t[1], t[0], t[2], 1200)
    if (r.next && (r.reached || Math.hypot(t[0] - c[0], t[2] - c[2]) > 3)) return walk('goto', r.next, { note })
    if (!r.reached && t[1] >= c[1] - 1 && boxed(c) && Math.hypot(t[0] - c[0], t[2] - c[2]) > 3) return ascend(note)
    // Ход: блок на уровне головы, потом на уровне ног, потом шаг.
    const dx = Math.abs(t[0] - c[0]) >= Math.abs(t[2] - c[2]) ? Math.sign(t[0] - c[0]) : 0, dz = dx ? 0 : Math.sign(t[2] - c[2]), nx = c[0] + dx, nz = c[2] + dz
    if (stuck(nx, c[1] + 1, nz) || stuck(nx, c[1], nz)) return drop()
    if (hard(nx, c[1] + 1, nz)) return aimAt(nx, c[1] + 1, nz)
    if (hard(nx, c[1], nz)) return aimAt(nx, c[1], nz)
    return { task: 'goto', to: [nx + 0.5, nz + 0.5], jump: false, note }
  }
  // Получить n предмета: добыть, а чего в мире нет — собрать по рецепту (сначала то, чего для него не хватает).
  function obtain(item, n, depth = 0) {
    if (depth > 6) return null
    const src = sources(item), rec = T.recipes.find((x) => x.out === item)
    // Камень и землю под рецепт берём с запасом в шесть блоков (на столб наверх); запас набран — хватит ровно нужного.
    const ib = BL[sim.idOf[item]], spare = depth > 0 && src.length && ib && ib.solid && ib.build && (ib.mat === 'rock' || ib.mat === 'soil') ? 6 : 0
    if (sim.count(item) >= n + spare) st.stock[item] = true
    else if (sim.count(item) < n) st.stock[item] = false
    if (sim.count(item) >= (st.stock[item] ? n : n + spare)) return null
    // Печь уже плавит нужное: стоять рядом и ждать, итог вылетит сам.
    const pend = smelting(item)
    if (pend && sim.count(item) + pend >= n) return { task: 'wait', note: 'smelt' }
    if (src.length) {
      const tier = bestPick(), need = Math.min(...src.map((id) => BL[id].tier))
      if (need > tier) return obtain(PICKS[need], 1, depth + 1) || { task: 'wait', note: 'no pick' }
      const rocky = src.some((id) => BL[id].mat === 'rock')
      if (!tier && rocky && n - sim.count(item) >= 4 && sources('wood').length) { const h = obtain('pick_wood', 1, depth + 1); if (h) return h }
      return mine(src.filter((id) => BL[id].tier <= tier), item)
    }
    if (rec) {
      const times = Math.ceil((n - sim.count(item) - pend) / rec.n)
      for (const [k, need] of Object.entries(rec.in)) st.keep[k] = Math.max(st.keep[k] || 0, need * times)
      for (const [k, need] of Object.entries(rec.in)) { const h = obtain(k, need * times, depth + 1); if (h) return h }
      // Всё для рецепта есть, а станка рядом нет: поставить свой или сначала собрать.
      if (rec.at && sim.stations.on && !sim.stations.near(rec.at)) return station(rec.at, depth)
      const i = sim.craftable().findIndex((x) => x.out === item)
      if (i >= 0) return { task: 'craft', craft: i, note: item }
    }
    return null
  }
  // Сколько нужного предмета сейчас плавится в печах или уже летит от печи к герою.
  function smelting(item) {
    let n = 0
    for (const j of sim.stations.jobs) if (j.out === item) n += j.n
    if (sim.stations.on && sim.room(item) > 0) for (const d of sim.drops.list) if (d.k === item && d.own) n += d.n
    return n
  }
  // Станок для рецепта: есть в рюкзаке: поставить рядом; нет: собрать (верстак руками, печь у верстака).
  function station(kind, depth) {
    const sb = BL.find((b) => b && b.station === kind && !b.own), key = sb ? sb.key : ''
    if (!key) return { task: 'wait', note: 'no ' + kind }
    if (sim.count(key) < 1) return obtain(key, 1, depth + 1) || { task: 'wait', note: 'no ' + key }
    const H = sim.S.hero, W = sim.world, c = cellOf(H)
    // Из ямы или шахты сначала наверх: там есть куда поставить.
    if (boxed(c)) return ascend('up')
    for (const [dx, dz] of RING) for (const y of [c[1], c[1] + 1, c[1] - 1]) {
      const x = c[0] + dx, z = c[2] + dz, b = BL[W.get(x, y, z)]
      if ((b && b.key !== 'air' && b.see !== 3) || !W.solid(x, y - 1, z) || W.liquid(x, y - 1, z)) continue
      const p = face(x, y, z)
      if (p) return hold(key, { task: 'place', aim: p, use: true, cell: [x, y, z], note: key })
    }
    // Здесь некуда: шаг в сторону.
    const r = search(c, (x, y, z) => Math.abs(x - c[0]) + Math.abs(z - c[2]) >= 3, undefined, undefined, 300)
    return r.path.length > 1 ? walk('goto', r.path[1], { note: key }) : { task: 'wait', note: key }
  }
  // Грань соседнего блока, щелчок по которой ставит блок в клетку: точка на грани или null.
  function face(x, y, z) {
    const S = sim.S, H = S.hero, W = sim.world, ex = H.x, ey = H.y + EYE, ez = H.z
    for (const [dx, dy, dz] of DIR6) {
      const nx = x + dx, ny = y + dy, nz = z + dz, id = W.get(nx, ny, nz), b = BL[id]
      // По бочонку в живом мире не щёлкаем: щелчок поджигает фитиль. По станку тоже: щелчок открывает его окно.
      if (!id || !b || b.liquid || b.see === 3 || (physics && b.boom) || (b.station && sim.stations.on)) continue
      const px = x + 0.5 + dx * 0.5, py = y + 0.5 + dy * 0.5, pz = z + 0.5 + dz * 0.5, vx = px - ex, vy = py - ey, vz = pz - ez, d = Math.hypot(vx, vy, vz)
      if (d > REACH - 0.5 || d < 0.2) continue
      const hit = W.ray(ex, ey, ez, vx / d, vy / d, vz / d, d + 0.6)
      if (hit && hit.x === nx && hit.y === ny && hit.z === nz && hit.nx === -dx && hit.ny === -dy && hit.nz === -dz) return [px + dx * 0.04, py + dy * 0.04, pz + dz * 0.04]
    }
    return null
  }
  // Столбом вверх: встать по центру клетки, смотреть под ноги, прыгать и ставить блок.
  // Растение в клетке героя мешает и копать под собой, и ставить блок под ноги: сначала сорвать.
  function weed(c, note) {
    const b = BL[sim.world.get(c[0], c[1], c[2])]
    return b && b.see === 3 ? { task: 'mine', aim: [c[0] + 0.5, c[1] + 0.3, c[2] + 0.5], cell: c, dig: true, note } : null
  }
  function pillar(k, note) {
    const H = sim.S.hero, c = cellOf(H), off = Math.hypot(H.x - c[0] - 0.5, H.z - c[2] - 0.5)
    const w = weed(c, note)
    if (w) return w
    // В воде блок под ноги не поставить: всплыть.
    if (H.water) return { task: 'swim', jump: true, note }
    if (off > 0.22 && H.ground) return { task: 'goto', to: [c[0] + 0.5, c[2] + 0.5], jump: false, note }
    return hold(k, { task: 'pillar', aim: [c[0] + 0.5, H.y - 1.2, c[2] + 0.5], jump: true, use: true, note })
  }
  const inPit = (c) => DIR4.every(([dx, dz]) => sim.world.solid(c[0] + dx, c[1], c[2] + dz) && sim.world.solid(c[0] + dx, c[1] + 1, c[2] + dz))
  // Кольца блоков вокруг места: 5x5 в два слоя, потом 7x7.
  function plan(c) {
    const W = sim.world, cells = []
    for (const r of [2, 3]) for (let layer = 0; layer < 2; layer++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
      const x = c[0] + dx, z = c[2] + dz, y = W.standNear(x, z, c[1], 2, 3)
      if (y >= 0) cells.push([x, y + layer, z])
    }
    return cells
  }
  function placeNext(k, note) {
    const S = sim.S, H = S.hero, W = sim.world, c = cellOf(H)
    if (!st.site || Math.hypot(st.site.c[0] - c[0], st.site.c[2] - c[2]) > 2.5) st.site = { c, cells: plan(c), tries: 0 }
    const s = st.site
    if (Math.hypot(H.x - s.c[0] - 0.5, H.z - s.c[2] - 0.5) > 0.4) return { task: 'goto', to: [s.c[0] + 0.5, s.c[2] + 0.5], jump: false, note }
    for (const [x, y, z] of s.cells) {
      const b = BL[W.get(x, y, z)]
      if (b && b.key !== 'air' && !b.liquid && b.see !== 3) continue
      const p = face(x, y, z)
      if (p) return hold(k, { task: 'place', aim: p, use: true, cell: [x, y, z], note })
    }
    // Здесь больше некуда: шаг в сторону и новое место.
    const r = search(c, (x, y, z) => Math.abs(x - c[0]) + Math.abs(z - c[2]) >= 6 && sim.world.top[z * W.W + x] < y, undefined, undefined, 500)
    st.site = null
    return r.path.length > 1 ? walk('goto', r.path[1], { note }) : pillar(k, note)
  }
  function soil(n) {
    for (const k of SOIL) if (sources(k).length) { const h = obtain(k, sim.count(k) + n); if (h) return h }
    return { task: 'wait', note: 'no blocks' }
  }
  function build(g) {
    const S = sim.S, c = cellOf(S.hero), left = g.count - sim.built(g.block)
    const k = g.block ? (sim.count(g.block) > 0 ? g.block : '') : placeable()
    if (!k) return g.block ? (obtain(g.block, Math.min(left, 16)) || { task: 'wait', note: 'no ' + g.block }) : soil(Math.min(left, 12))
    // Из ямы или из ночного укрытия сначала наверх (крышку сломать, блок под ноги): строим на земле.
    if (boxed(c)) return ascend('up')
    return placeNext(k, 'build')
  }
  // Ночь: укрытие. Яма в три блока под собой и блок-крышка над головой: туда не достаёт никто.
  // Годится столбец, где три блока под ногами копаются, под ними опора, а стенки ямы целы (иначе в яму зайдут сбоку).
  function denFits(x, g, z) {
    const W = sim.world
    for (let y = g - 1; y >= g - 3; y--) { const b = BL[W.get(x, y, z)]; if (!b || b.key === 'air' || b.liquid || b.hard < 0) return false }
    if (!W.solid(x, g - 4, z)) return false
    for (const [dx, dz] of DIR4) for (let y = g - 3; y <= g - 1; y++) if (!W.solid(x + dx, y, z + dz) || W.liquid(x + dx, y + 1, z + dz)) return false
    return true
  }
  function shelter() {
    const S = sim.S, H = S.hero, W = sim.world, c = cellOf(H)
    // Уже в яме под крышкой.
    if (st.den && c[0] === st.den.x && c[2] === st.den.z && c[1] <= st.den.g - 3 && W.solid(c[0], c[1] + 2, c[2])) return { task: 'guard', note: 'den' }
    if (st.den && (Math.hypot(st.den.x - c[0], st.den.z - c[2]) > 9 || (c[0] === st.den.x && c[2] === st.den.z && c[1] < st.den.g - 3))) st.den = null
    if (!st.den) {
      if (H.ground && denFits(c[0], c[1], c[2])) st.den = { x: c[0], z: c[2], g: c[1] }
      else {
        const r = search(c, (x, y, z) => node(x, y, z) === 1 && denFits(x, y, z) && [x, y, z], undefined, undefined, 900)
        if (r.found) st.den = { x: r.found[0], z: r.found[2], g: r.found[1] }
        // Места нет (яма, пещера): наверх, там найдётся.
        else return W.top[c[2] * W.W + c[0]] > c[1] + 1 || inPit(c) ? ascend('den') : { task: 'guard', note: 'no den' }
      }
    }
    const d = st.den
    if (c[0] !== d.x || c[2] !== d.z) {
      const r = route('den:' + d.x + ',' + d.z, (x, y, z) => x === d.x && z === d.z, d.x, d.z, 900)
      if (r.next) return walk('goto', r.next, { note: 'den' })
      st.den = null
      return { task: 'guard', note: 'den' }
    }
    if (Math.hypot(H.x - c[0] - 0.5, H.z - c[2] - 0.5) > 0.2 && H.ground) return { task: 'goto', to: [c[0] + 0.5, c[2] + 0.5], jump: false, note: 'den' }
    const w = weed(c, 'den')
    if (w) return w
    if (c[1] > d.g - 3) return withTool({ task: 'mine', aim: [c[0] + 0.5, c[1] - 0.5, c[2] + 0.5], cell: [c[0], c[1] - 1, c[2]], dig: true, note: 'den', to: [c[0] + 0.5, c[2] + 0.5] })
    const k = placeable(true)
    const p = k ? face(c[0], c[1] + 2, c[2]) : null
    return p ? hold(k, { task: 'place', aim: p, use: true, cell: [c[0], c[1] + 2, c[2]], note: 'den' }) : { task: 'guard', note: 'den open' }
  }
  // Живой мир: запас в один блок, который держится сам (земля, камень, бревно): им закроется укрытие ночью.
  function firmStock() {
    for (const k of SOIL) { const b = BL[sim.idOf[k]]; if (b && !b.loose && sources(k).length) { const h = obtain(k, 1); if (h) return h } }
    return null
  }
  // Лежащий предмет ближе восьми блоков: дойти (свой прилетает сам, чужой ждёт героя).
  function fetch() {
    const d = sim.drops.near(), foe = sim.mobs.near(1)[0]
    if (!d || d.d > 8 || sim.room(d.k) <= 0 || (foe && foe.d < 6)) return null
    const tx = Math.floor(d.x), ty = Math.floor(d.y), tz = Math.floor(d.z)
    const r = route('drop:' + tx + ',' + ty + ',' + tz, (x, y, z) => Math.abs(x - tx) + Math.abs(z - tz) <= 1 && Math.abs(y - ty) <= 2, tx, tz, 400)
    return r.next && r.reached !== false ? walk('goto', r.next, { note: 'drop' }) : null
  }
  function survive() {
    const S = sim.S
    if (S.phase === 'night' || (S.phase === 'dusk' && T.time.day - S.clock < 8)) return shelter()
    st.den = null
    // Днём: меч про запас, если дерево рядом, и ждать.
    if (S.phase === 'day' && !toolKey('sword') && T.time.day - S.clock > 60 && sources('wood').length) { const h = obtain('sword_wood', 1); if (h) return h }
    return { task: 'wait', note: 'dusk' }
  }
  function seek() {
    const S = sim.S, H = S.hero, W = sim.world
    let t = null, bd = 1e9
    S.relics.forEach((p, i) => { if (S.found.includes(i)) return; const d = Math.hypot(p[0] - H.x, p[2] - H.z); if (d < bd) { bd = d; t = p } })
    if (!t) return { task: 'wait', note: 'no relic' }
    if (W.sees(H.x, H.y + EYE, H.z, t[0], t[1], t[2], REACH - 0.3)) return { task: 'mine', aim: [t[0] + 0.5, t[1] + 0.5, t[2] + 0.5], cell: t, dig: true, note: 'relic' }
    const r = route('relic:' + t.join(','), (x, y, z) => Math.abs(x - t[0]) + Math.abs(z - t[2]) <= 4 && W.sees(x + 0.5, y + EYE, z + 0.5, t[0], t[1], t[2], REACH - 0.3), t[0], t[2], 2600)
    if (r.next) return walk('goto', r.next, { note: 'relic' })
    return boxed(cellOf(H)) ? ascend('relic') : dig(t, 'relic')
  }
  // Без цели: поставить четыре блока, сломать два — показать, что игра работает.
  function demo() {
    const S = sim.S, placed = S.stats.placed - st.p0, broken = S.stats.broken - st.b0
    if (placed >= 4 && broken >= 2) return { task: 'done' }
    const k = placeable()
    if (!k) return soil(4)
    if (placed < 4) return placeNext(k, 'demo')
    return mine([sim.idOf[k]], 'demo', true)
  }
  function fight(foe) {
    const H = sim.S.hero, k = toolKey('sword') || toolKey('pick')
    const h = { task: 'fight', mob: foe.id, aim: [foe.x, foe.y + foe.h * 0.62, foe.z], dig: foe.d < 3.5, to: !st.den && Math.hypot(foe.x - H.x, foe.z - H.z) > 2.2 ? [foe.x, foe.z] : null, jump: false }
    return k ? hold(k, h) : h
  }

  function decide() {
    const S = sim.S, H = S.hero, g = sim.goal.cur()
    st.keep = {}
    if (S.lost || S.won) return { task: 'done' }
    const foe = sim.mobs.near(4).find((m) => m.vis && m.d < 5)
    if (foe) return fight(foe)
    const food = foodKey()
    if (food && (H.food <= 8 || (H.hp <= H.max * 0.5 && H.food < 19))) return hold(food, { task: 'eat', use: slotOf(food) === S.hot })
    const night = !sim.creative && Object.keys(T.mobs).length > 0 && (S.phase === 'night' || (S.phase === 'dusk' && T.time.day - S.clock < 8))
    // Голоден, а еды нет: яблоки с листвы или ягоды с кустов (днём).
    if (!sim.creative && !food && H.food <= 6 && !night) { const k = (sim.gen.counts.leaves || 0) > 150 ? 'apple' : 'berry'; const h = sources(k).length ? obtain(k, 3) : null; if (h && h.task !== 'wait') return h }
    // Ночью с жителями в мире работа ждёт: бот сидит в укрытии до рассвета.
    if (night) return shelter()
    st.den = null
    if (!g) return demo()
    // Живой мир с ночными жителями: днём держим в запасе блок на крышку укрытия (песок на неё не годится).
    if (physics && !sim.creative && Object.keys(T.mobs).length > 0 && !placeable(true)) { const h = firmStock(); if (h && h.task !== 'wait') return h }
    const h = g.type === 'gather' ? obtain(g.item, g.count) || { task: 'wait', note: g.item } : g.type === 'build' ? build(g) : g.type === 'survive' ? survive() : seek()
    if (physics && sim.bodies && h.task === 'wait') { const f = fetch(); if (f) return f }
    return h
  }

  return {
    reset, search, node,
    hint() {
      const S = sim.S, H = S.hero
      if (!st) reset()
      if (S.t - st.at < 0.15 && st.cache) return st.cache
      // В прыжке план не меняется: с высоты прыжка видно другое, чем с земли (иначе бот скачет между «вверх» и «копать»).
      if (st.cache && !H.ground && !H.water && !H.fly && S.t - st.airT < 1.2) return st.cache
      if (H.ground || H.water || H.fly) st.airT = S.t
      st.at = S.t
      let h
      try { h = decide() } catch (e) { h = { task: 'wait', note: 'error ' + (e && e.message) } }
      // Застрял на пути: прыжок; дольше — пробить блок на дороге.
      if (S.t - st.moveT > 1.4) {
        const moved = Math.hypot(H.x - st.px, H.y - st.py, H.z - st.pz)
        st.stuck = h.to && !h.dig && h.task !== 'pillar' && moved < 0.25 ? st.stuck + 1 : 0
        st.px = H.x; st.py = H.y; st.pz = H.z; st.moveT = S.t
        if (st.stuck) { st.path = null }
      }
      if (st.stuck && h.to && !h.aim) {
        h.jump = true
        if (st.stuck >= 2) {
          const c = cellOf(H), dx = h.to[0] - H.x, dz = h.to[1] - H.z, sx = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) : 0, sz = sx ? 0 : Math.sign(dz), W = sim.world
          for (const y of [c[1] + 1, c[1]]) { const b = BL[W.get(c[0] + sx, y, c[2] + sz)]; if (b && b.key !== 'air' && !b.liquid && b.hard >= 0) { h = withTool({ task: 'mine', aim: [c[0] + sx + 0.5, y + 0.5, c[2] + sz + 0.5], cell: [c[0] + sx, y, c[2] + sz], dig: true, note: 'stuck' }); break } }
        }
      }
      st.cache = h
      return h
    },
  }
}
