/*
 * genre-match3-board.js: поле «три в ряд» без DOM и Phaser. Тот же код в браузере (genre-match3.js) и в тестах на node.
 *
 *   const b = createBoard(level, { seed })      // level из makeLevels (genre-match3-levels.js)
 *   b.swap(a, b) -> { ok, why, steps }            // a, b: номера клеток (y * w + x); шаги для вида по порядку
 *   b.finale() -> шаги бонуса после победы (оставшиеся ходы стреляют полосатыми фишками), звёзды
 *   b.snapshot() для бота и Golem.test.state, b.clone(seed) для оценки хода ботом
 *
 * Шаги: swap (обмен, back: вернуть), clear (совпадения, выстрелы особых фишек, удары по препятствиям, очки),
 * fall (падение и новые фишки: путь каждой по клеткам), collect (предмет дошёл до низа), convert (сочетание с
 * цветной бомбой), shuffle (ходов нет), bonus (финал). После шага поле в after: вид сверяется с ним.
 *
 * Правила (приёмы Kenney Starter Kit Match-3, MIT, (c) 2026 Kenney: ряды по горизонтали и вертикали, обмен назад без
 * совпадения, каскад до тишины, рост очков с каскадом): 4 в ряд дают полосатую фишку (ряд или столбец), угол и крест
 * бомбу 3x3, 5 в ряд цветную бомбу. Особые фишки стреляют, когда их собрали в ряд или задел выстрел; две особые
 * обменом дают сочетание. Лёд держит фишку на месте (1-2 слоя, трескается от совпадения с самой фишкой и от выстрела), цепь тоже
 * (одного удара хватает), ящик занимает клетку (1-2 удара совпадением рядом или выстрелом), желе лежит под фишкой
 * (1-2 слоя, сходит, когда фишку над ним убрали). Предметы не собираются в ряд, их надо довести до нижней клетки
 * столбца. Падение прямо вниз сквозь дыры поля, под препятствием наискосок от соседей.
 */
export const SPECIALS = ['row', 'col', 'bomb', 'color']
const CH = 'abcdef'
const SP = { row: 'R', col: 'C', bomb: 'B', color: 'X' }
const BONUS = { col: 20, row: 20, bomb: 40, color: 60 }

// Случайность с зерном (mulberry32, как в наборе).
export function makeRng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function createBoard(level, opts = {}) {
  const W = level.w, H = level.h, N = W * H, K = level.colors
  let rnd = makeRng(opts.seed || 1), uid = 0, cells, S
  const xy = (i) => [i % W, (i / W) | 0]
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? cells[y * W + x] : null)
  const movable = (c) => !!(c && c.on && c.t && !c.ice && !c.chain && !c.crate)
  const matchable = (c) => !!(c && c.on && c.t && !c.crate && !c.t.item && c.t.s !== 'color')
  const make = (c, s, item) => ({ id: ++uid, c, s: s || '', item: !!item })
  const top = [], bottom = []
  for (let x = 0; x < W; x++) {
    top[x] = bottom[x] = -1
    for (let y = 0; y < H; y++) if (level.cells[y * W + x].on) { if (top[x] < 0) top[x] = y; bottom[x] = y }
  }
  const count = (f) => cells.reduce((n, c, i) => n + (f(c, i) ? 1 : 0), 0)
  const rc = () => Math.floor(rnd() * K)

  // ---------- начало: фишки без готовых рядов, хотя бы один ход ----------
  function init() {
    cells = level.cells.map((c) => ({ on: !!c.on, t: null, ice: c.on ? c.ice | 0 : 0, jelly: c.on ? c.jelly | 0 : 0, crate: c.on ? c.crate | 0 : 0, chain: c.on ? c.chain | 0 : 0 }))
    const items = level.cells.reduce((n, c) => n + (c.on && c.item && !c.crate ? 1 : 0), 0)
    S = {
      score: 0, moves: level.moves || 0, time: level.time || 0, used: 0, won: false, lost: false, stars: 0,
      got: new Array(K).fill(0), done: { ice: 0, jelly: 0, crate: 0 }, dropped: 0, dropLeft: Math.max(0, (level.drop || 0) - items), made: 0, best: 0, shuffles: 0,
      total: { ice: count((c) => c.ice > 0), jelly: count((c) => c.jelly > 0), crate: count((c) => c.crate > 0) },
    }
    level.cells.forEach((c, i) => { if (c.on && c.item && !c.crate) cells[i].t = make(-1, '', true) })
    for (let k = 0; k < 60; k++) {
      cells.forEach((c, i) => { if (c.on && !c.crate && !(c.t && c.t.item)) c.t = make(colorFor(i)) })
      if (!matchInfo() && hasMove()) break
    }
  }
  // Масть без готового ряда из трёх слева и сверху.
  function colorFor(i) {
    const [x, y] = xy(i)
    for (let k = 0; k < 12; k++) {
      const c = rc()
      const l1 = at(x - 1, y), l2 = at(x - 2, y), u1 = at(x, y - 1), u2 = at(x, y - 2)
      const h = matchable(l1) && matchable(l2) && l1.t.c === c && l2.t.c === c
      const v = matchable(u1) && matchable(u2) && u1.t.c === c && u2.t.c === c
      if (!h && !v) return c
    }
    return rc()
  }

  // ---------- совпадения ----------
  function runs() {
    const out = []
    const scan = (len, outer, get, dir) => {
      for (let o = 0; o < outer; o++) {
        let k = 0
        while (k < len) {
          const c = get(o, k)
          if (!matchable(cells[c])) { k++; continue }
          let n = 1
          while (k + n < len && matchable(cells[get(o, k + n)]) && cells[get(o, k + n)].t.c === cells[c].t.c) n++
          if (n >= 3) out.push({ dir, cells: Array.from({ length: n }, (_, j) => get(o, k + j)) })
          k += n
        }
      }
    }
    scan(W, H, (y, x) => y * W + x, 'h')
    scan(H, W, (x, y) => y * W + x, 'v')
    return out
  }
  // Группы рядов с общими клетками и особая фишка группы: 5 в ряд цветная, угол или крест бомба, 4 полосатая.
  function matchInfo(prefer) {
    const rs = runs()
    if (!rs.length) return null
    const parent = rs.map((_, i) => i), owner = new Map()
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
    rs.forEach((r, k) => r.cells.forEach((i) => { if (owner.has(i)) parent[find(k)] = find(owner.get(i)); else owner.set(i, k) }))
    const gm = new Map()
    rs.forEach((r, k) => { const g = find(k); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(r) })
    const all = new Set(), makes = [], groups = []
    for (const list of gm.values()) {
      const set = new Set()
      list.forEach((r) => r.cells.forEach((i) => set.add(i)))
      const longest = Math.max(...list.map((r) => r.cells.length))
      const hasH = list.some((r) => r.dir === 'h'), hasV = list.some((r) => r.dir === 'v')
      const s = longest >= 5 ? 'color' : hasH && hasV ? 'bomb' : longest === 4 ? (list[0].dir === 'h' ? 'col' : 'row') : ''
      const col = cells[list[0].cells[0]].t.c
      let spot = -1
      if (s) {
        const ok = (i) => movable(cells[i]) && !cells[i].t.s
        for (const p of prefer || []) if (set.has(p) && ok(p)) { spot = p; break }
        if (spot < 0 && s === 'bomb') spot = [...set].find((i) => ok(i) && list.filter((r) => r.cells.includes(i)).length > 1) ?? -1
        if (spot < 0) { const lr = list.find((r) => r.cells.length === longest), mid = lr.cells[lr.cells.length >> 1]; spot = ok(mid) ? mid : [...set].find(ok) ?? -1 }
        if (spot >= 0) makes.push({ at: spot, s, c: s === 'color' ? -1 : col })
      }
      set.forEach((i) => all.add(i))
      groups.push({ cells: [...set], s: spot >= 0 ? s : '', spot, c: col })
    }
    return { cells: all, makes, groups }
  }

  // Клетки выстрела особой фишки или сочетания в (x, y).
  function area(kind, x, y) {
    const out = []
    const add = (X, Y) => { if (X >= 0 && Y >= 0 && X < W && Y < H && cells[Y * W + X].on && !out.includes(Y * W + X)) out.push(Y * W + X) }
    if (kind === 'row' || kind === 'cross') for (let X = 0; X < W; X++) add(X, y)
    if (kind === 'col' || kind === 'cross') for (let Y = 0; Y < H; Y++) add(x, Y)
    if (kind === 'cross3') for (let d = -1; d <= 1; d++) { for (let X = 0; X < W; X++) add(X, y + d); for (let Y = 0; Y < H; Y++) add(x + d, Y) }
    const r = kind === 'bomb' ? 1 : kind === 'bomb2' ? 2 : 0
    if (r) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) add(x + dx, y + dy)
    return out
  }
  const ofColor = (c) => cells.map((cl, i) => (matchable(cl) && cl.t.c === c ? i : -1)).filter((i) => i >= 0)
  function common() {
    const n = new Array(K).fill(0)
    cells.forEach((c) => { if (matchable(c) && !c.t.s) n[c.t.c]++ })
    return n.indexOf(Math.max(...n))
  }

  // ---------- удары: совпадение (match) и выстрел (blast) ----------
  // info: совпадения; extra: { area, fire, used, shots } для сочетаний и финала. Особые фишки задетых клеток стреляют цепочкой.
  function clear(info, extra, chain) {
    const ev = { kind: 'clear', chain, removed: [], made: [], fired: [], hits: [], pts: [], groups: [] }
    const how = new Map(), spots = new Map(), into = new Map()
    const mult = 1 + Math.max(0, chain - 1) * 0.5
    const x0 = extra || {}
    if (info) {
      for (const i of info.cells) how.set(i, 'match')
      for (const m of info.makes) spots.set(m.at, m)
      for (const g of info.groups) {
        if (g.spot >= 0) for (const i of g.cells) if (i !== g.spot) into.set(i, g.spot)
        const n = Math.round(g.cells.length * 10 * mult) + (g.spot >= 0 ? BONUS[g.s] : 0)
        S.score += n
        const cx = g.cells.reduce((a, i) => a + xy(i)[0], 0) / g.cells.length, cy = g.cells.reduce((a, i) => a + xy(i)[1], 0) / g.cells.length
        ev.pts.push({ x: cx, y: cy, n })
        ev.groups.push({ n: g.cells.length, s: g.s, c: g.c, spot: g.spot })
      }
    }
    for (const i of x0.area || []) if (!how.has(i)) how.set(i, 'blast')
    const fired = new Set(x0.used || [])
    const queue = []
    const enqueue = (i) => { const c = cells[i]; if (c.on && c.t && c.t.s && !fired.has(c.t.id) && !spots.has(i)) { fired.add(c.t.id); queue.push([i, c.t.s, c.t.c]) } }
    for (const i of [...how.keys()]) enqueue(i)
    for (const i of x0.fire || []) { if (!how.has(i)) how.set(i, 'blast'); enqueue(i) }
    for (const s of x0.shots || []) ev.fired.push(s)
    while (queue.length) {
      const [i, s, c] = queue.shift()
      const [x, y] = xy(i)
      let hit
      if (s === 'color') { const col = c >= 0 ? c : common(); hit = ofColor(col).concat([i]); ev.fired.push({ i, s, c: col, cells: hit.slice(0, -1) }) } else { hit = area(s, x, y); ev.fired.push({ i, s }) }
      for (const j of hit) { if (!how.has(j)) how.set(j, 'blast'); enqueue(j) }
    }
    const struck = new Set()
    const pts = (n) => { S.score += Math.round(n * mult) }
    // Препятствие клетки: ящик, лёд, цепь. true, если удар ушёл в него (фишку под льдом не трогаем). near: удар
    // соседним совпадением, лёд от него не трескается (только совпадение с самой фишкой или выстрел).
    const block = (i, near) => {
      const c = cells[i]
      if (!c.on || struck.has(i)) return !!(c.crate || c.ice)
      if (c.crate) { struck.add(i); c.crate--; if (!c.crate) S.done.crate++; ev.hits.push({ i, what: 'crate', left: c.crate }); pts(20); return true }
      if (c.ice) { if (near) return true; struck.add(i); c.ice--; if (!c.ice) S.done.ice++; ev.hits.push({ i, what: 'ice', left: c.ice }); pts(20); return true }
      if (c.chain) { struck.add(i); c.chain = 0; ev.hits.push({ i, what: 'chain', left: 0 }); pts(20); return 'chain' }
      return false
    }
    const jelly = (c, i) => { if (c.jelly) { c.jelly--; if (!c.jelly) S.done.jelly++; ev.hits.push({ i, what: 'jelly', left: c.jelly }); pts(20) } }
    for (const [i, kind] of how) {
      const c = cells[i]
      const b = block(i)
      if (b === true || (b === 'chain' && kind !== 'match')) continue
      if (!c.t) { if (kind === 'blast') jelly(c, i); continue }
      if (c.t.item) continue
      const t = c.t
      c.t = null
      if (t.c >= 0) S.got[t.c]++
      if (kind === 'blast') pts(10)
      ev.removed.push({ id: t.id, i, c: t.c, s: t.s, how: kind, to: into.has(i) ? into.get(i) : -1 })
      jelly(c, i)
    }
    // Совпадение бьёт и соседей: ящики, лёд, цепи рядом.
    if (info) for (const i of info.cells) { const [x, y] = xy(i); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * W + x + dx; if (at(x + dx, y + dy) && !how.has(j)) block(j, true) } }
    for (const m of spots.values()) {
      const c = cells[m.at]
      if (c.t) continue
      c.t = make(m.c, m.s)
      S.made++
      ev.made.push({ id: c.t.id, i: m.at, s: m.s, c: m.c })
    }
    ev.after = view(); ev.stat = stat()
    return ev
  }

  // ---------- падение ----------
  // Каждая фишка: путь [x, y, проход]. Прямо вниз сквозь дыры поля до препятствия, новые сверху стопкой;
  // клетка под препятствием берёт фишку наискосок сверху-сбоку. Предметы рождаются, пока их меньше двух на поле.
  function fall() {
    const mv = new Map()
    const hop = (t, fx, fy, tx, ty, pass, born) => {
      let m = mv.get(t.id)
      if (!m) { m = { id: t.id, c: t.c, s: t.s, item: t.item, born: !!born, path: [[fx, fy, pass]] }; mv.set(t.id, m) }
      m.path.push([tx, ty, pass])
    }
    let pass = 0
    const items = () => count((c) => c.t && c.t.item)
    for (let guard = 0; guard < N; guard++) {
      let moved = false
      for (let x = 0; x < W; x++) {
        const holes = []
        for (let y = H - 1; y >= 0; y--) {
          const c = cells[y * W + x]
          if (!c.on) continue
          if (c.crate || (c.t && !movable(c))) { holes.length = 0; continue }
          if (!c.t) { holes.push(y); continue }
          if (holes.length) { const ty = holes.shift(); cells[ty * W + x].t = c.t; c.t = null; hop(cells[ty * W + x].t, x, y, x, ty, pass); holes.push(y); moved = true }
        }
        if (holes.length && top[x] >= 0) {
          const k = holes.length
          holes.forEach((y, j) => {
            const item = S.dropLeft > 0 && items() < 2 && rnd() < 0.3
            const t = item ? make(-1, '', true) : make(rc())
            if (item) S.dropLeft--
            cells[y * W + x].t = t
            hop(t, x, top[x] - (k - j), x, y, pass, true)
          })
          moved = true
        }
      }
      if (!moved) {
        for (let y = H - 1; y > 0 && !moved; y--) for (let x = 0; x < W && !moved; x++) {
          const c = cells[y * W + x]
          if (!c.on || c.t || c.crate) continue
          let yy = y - 1
          while (yy >= 0 && !cells[yy * W + x].on) yy--
          if (yy < 0) continue
          const a = cells[yy * W + x]
          if (!(a.crate || (a.t && !movable(a)))) continue
          for (const dx of (x + y + pass) % 2 ? [-1, 1] : [1, -1]) {
            const s = at(x + dx, y - 1)
            if (!movable(s)) continue
            c.t = s.t; s.t = null
            hop(c.t, x + dx, y - 1, x, y, pass)
            moved = true
            break
          }
        }
      }
      if (!moved) break
      pass++
    }
    return mv.size ? { kind: 'fall', moves: [...mv.values()], after: view(), stat: stat() } : null
  }

  // Предмет в нижней клетке своего столбца уходит с поля.
  function collect() {
    const got = []
    for (let x = 0; x < W; x++) {
      const y = bottom[x]
      if (y < 0) continue
      const c = cells[y * W + x]
      if (c.t && c.t.item) { got.push({ id: c.t.id, i: y * W + x }); c.t = null; S.dropped++; S.score += 100 }
    }
    return got.length ? { kind: 'collect', items: got, after: view(), stat: stat() } : null
  }

  // Каскад до тишины: совпадение, падение, предметы внизу.
  function settle(steps, prefer, chain0) {
    let chain = chain0 || 1
    for (let guard = 0; guard < 60; guard++) {
      const m = matchInfo(prefer)
      prefer = null
      if (m) { steps.push(clear(m, null, chain)); const f = fall(); if (f) steps.push(f); S.best = Math.max(S.best, chain); chain++; continue }
      const g = collect()
      if (g) { steps.push(g); const f = fall(); if (f) steps.push(f); continue }
      break
    }
  }

  // ---------- ход ----------
  function lineAt(i) {
    const c = cells[i]
    if (!matchable(c)) return false
    const col = c.t.c, [x, y] = xy(i)
    const same = (X, Y) => { const d = at(X, Y); return matchable(d) && d.t.c === col }
    let h = 1, v = 1
    for (let X = x - 1; same(X, y); X--) h++
    for (let X = x + 1; same(X, y); X++) h++
    for (let Y = y - 1; same(x, Y); Y--) v++
    for (let Y = y + 1; same(x, Y); Y++) v++
    return h >= 3 || v >= 3
  }
  const near = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.abs(ax - bx) + Math.abs(ay - by) === 1 }
  // Можно ли поменять: '' нет, 'combo' две особые или цветная бомба, 'match' будет ряд.
  function swapKind(a, b) {
    if (a < 0 || b < 0 || a >= N || b >= N || !near(a, b)) return ''
    const A = cells[a], B = cells[b]
    if (!movable(A) || !movable(B)) return ''
    if (A.t.s === 'color' || B.t.s === 'color') return A.t.item || B.t.item ? '' : 'combo'
    if (A.t.s && B.t.s) return 'combo'
    ;[A.t, B.t] = [B.t, A.t]
    const ok = lineAt(a) || lineAt(b)
    ;[A.t, B.t] = [B.t, A.t]
    return ok ? 'match' : ''
  }
  function allMoves() {
    const out = []
    for (let i = 0; i < N; i++) { const [x, y] = xy(i); if (x + 1 < W && swapKind(i, i + 1)) out.push([i, i + 1]); if (y + 1 < H && swapKind(i, i + W)) out.push([i, i + W]) }
    return out
  }
  function hasMove() {
    for (let i = 0; i < N; i++) { const [x, y] = xy(i); if ((x + 1 < W && swapKind(i, i + 1)) || (y + 1 < H && swapKind(i, i + W))) return true }
    return false
  }

  function swap(a, b) {
    if (S.won || S.lost) return { ok: false, why: 'over', steps: [] }
    const kind = swapKind(a, b)
    const A = cells[a], B = cells[b]
    if (!kind) {
      const steps = movable(A) && movable(B) && near(a, b) ? [{ kind: 'swap', a, b, back: true, ids: [A.t.id, B.t.id] }] : []
      return { ok: false, why: steps.length ? 'nomatch' : 'stuck', steps }
    }
    const steps = [{ kind: 'swap', a, b, ids: [A.t.id, B.t.id] }]
    ;[A.t, B.t] = [B.t, A.t]
    S.used++
    if (level.moves) S.moves--
    steps[0].stat = stat()
    const ta = cells[b].t, tb = cells[a].t
    if (kind === 'combo') {
      if (ta.s === 'color' || tb.s === 'color') {
        const [ci, oi] = ta.s === 'color' ? [b, a] : [a, b], cb = cells[ci].t, o = cells[oi].t
        if (o.s === 'color') {
          const all = cells.map((c, i) => (c.on ? i : -1)).filter((i) => i >= 0)
          steps.push(clear(null, { area: all, used: [cb.id, o.id], shots: [{ i: ci, s: 'color2' }] }, 1))
        } else if (o.s) {
          const list = ofColor(o.c).filter((i) => i !== oi && movable(cells[i]) && !cells[i].t.s).map((i) => { const t = cells[i].t; t.s = o.s === 'bomb' ? 'bomb' : rnd() < 0.5 ? 'row' : 'col'; return { id: t.id, i, s: t.s } })
          steps.push({ kind: 'convert', at: ci, list, after: view(), stat: stat() })
          steps.push(clear(null, { area: [ci], fire: [oi, ...list.map((l) => l.i)], used: [cb.id], shots: [{ i: ci, s: 'color', c: o.c, cells: list.map((l) => l.i) }] }, 1))
        } else {
          const hit = ofColor(o.c)
          steps.push(clear(null, { area: [ci, ...hit], used: [cb.id], shots: [{ i: ci, s: 'color', c: o.c, cells: hit }] }, 1))
        }
      } else {
        const k = ta.s === 'bomb' && tb.s === 'bomb' ? 'bomb2' : ta.s === 'bomb' || tb.s === 'bomb' ? 'cross3' : 'cross'
        const [x, y] = xy(b)
        steps.push(clear(null, { area: area(k, x, y).concat([a]), used: [ta.id, tb.id], shots: [{ i: b, s: k }] }, 1))
      }
      const f = fall()
      if (f) steps.push(f)
      settle(steps, null, 2)
    } else settle(steps, [b, a])
    end()
    if (!S.won && !S.lost && !hasMove()) steps.push(shuffle())
    return { ok: true, steps }
  }
  function end() {
    if (S.won || S.lost) return
    if (goals().every(([, have, need]) => have >= need)) S.won = true
    else if (level.moves && S.moves <= 0) S.lost = true
  }

  // ---------- перемешивание ----------
  function shuffle() {
    const idx = cells.map((c, i) => (movable(c) && !c.t.item ? i : -1)).filter((i) => i >= 0)
    const tiles = idx.map((i) => cells[i].t)
    for (let k = 0; k < 200; k++) {
      for (let j = tiles.length - 1; j > 0; j--) { const r = Math.floor(rnd() * (j + 1)); [tiles[j], tiles[r]] = [tiles[r], tiles[j]] }
      if (k > 120) tiles.forEach((t) => { if (!t.s) t.c = rc() })
      idx.forEach((i, j) => { cells[i].t = tiles[j] })
      if (!matchInfo() && hasMove()) break
    }
    S.shuffles++
    return { kind: 'shuffle', moves: idx.map((i) => ({ id: cells[i].t.id, to: i })), after: view(), stat: stat() }
  }

  // ---------- конец уровня ----------
  // Финал победы: каждый оставшийся ход (до 8) делает полосатую фишку, они стреляют; ходы сверх 8 и секунды дают очки.
  function finale() {
    const steps = []
    if (!S.won || S.stars) return steps
    if (level.moves && S.moves > 0) {
      const m = S.moves, pool = cells.map((c, i) => (movable(c) && !c.t.s && !c.t.item ? i : -1)).filter((i) => i >= 0)
      for (let j = pool.length - 1; j > 0; j--) { const r = Math.floor(rnd() * (j + 1)); [pool[j], pool[r]] = [pool[r], pool[j]] }
      const list = pool.slice(0, Math.min(8, m)).map((i) => { const t = cells[i].t; t.s = rnd() < 0.5 ? 'row' : 'col'; return { id: t.id, i, s: t.s } })
      S.score += m * 50
      S.moves = 0
      steps.push({ kind: 'bonus', n: m, pts: m * 50, list, after: view(), stat: stat() })
      if (list.length) {
        steps.push(clear(null, { fire: list.map((l) => l.i) }, 1))
        const f = fall()
        if (f) steps.push(f)
        settle(steps, null, 2)
      }
    } else if (level.time && S.time > 0) {
      const n = Math.ceil(S.time)
      S.score += n * 20
      steps.push({ kind: 'bonus', n, pts: n * 20, list: [], after: view(), stat: stat() })
    }
    S.stars = stars()
    return steps
  }
  const stars = () => (S.won ? 1 + (S.score >= level.stars[0] ? 1 : 0) + (S.score >= level.stars[1] ? 1 : 0) : 0)
  // Время уровня на время: игра зовёт каждый кадр, пока поле стоит.
  function tick(dt) {
    if (!level.time || S.won || S.lost) return false
    S.time = Math.max(0, S.time - dt)
    if (S.time <= 0) { end(); if (!S.won) S.lost = true; return true }
    return false
  }

  // ---------- цели, снимок, копия ----------
  function have(g) {
    if (g.kind === 'score') return S.score
    if (g.kind === 'collect') return S.got[g.tile] || 0
    if (g.kind === 'drop') return S.dropped
    return S.done[g.kind] || 0
  }
  const goals = () => level.goals.map((g) => [g.kind, Math.min(have(g), g.n), g.n, g.tile])
  // Счёт на конец шага: экран показывает его по ходу анимации, а не итог хода сразу.
  const stat = () => ({ score: S.score, moves: S.moves, goals: goals() })
  function view() {
    return cells.map((c) => (c.on ? { t: c.t ? { id: c.t.id, c: c.t.c, s: c.t.s, item: c.t.item } : null, ice: c.ice, jelly: c.jelly, crate: c.crate, chain: c.chain } : null))
  }
  function grid() {
    let s = ''
    for (const c of cells) s += !c.on ? '_' : c.crate ? '#' : !c.t ? ' ' : c.t.item ? '*' : c.t.s ? SP[c.t.s] : CH[c.t.c]
    return s
  }
  function snapshot() {
    return {
      w: W, h: H, grid: grid(), moves: level.moves ? S.moves : null, time: level.time ? Math.ceil(S.time) : null, score: S.score, used: S.used,
      goals: goals(), won: S.won, lost: S.lost, stars: S.stars || stars(), made: S.made, best: S.best, shuffles: S.shuffles,
      left: { ice: S.total.ice - S.done.ice, jelly: S.total.jelly - S.done.jelly, crate: S.total.crate - S.done.crate, drop: S.dropped },
    }
  }
  const copy = () => ({ cells: cells.map((c) => ({ ...c, t: c.t ? { ...c.t } : null })), S: JSON.parse(JSON.stringify(S)), uid })
  function clone(seed) { return createBoard(level, { seed, from: copy() }) }

  if (opts.from) { cells = opts.from.cells; S = opts.from.S; uid = opts.from.uid } else init()
  return {
    level, w: W, h: H, get cells() { return cells }, get S() { return S },
    swap, swapKind, allMoves, hasMove, finale, tick, goals, view, snapshot, clone, grid, xy, movable: (i) => movable(cells[i]),
    exits: () => bottom.map((y, x) => (y >= 0 ? y * W + x : -1)).filter((i) => i >= 0),
    hint() { const m = allMoves(); return m.length ? m[Math.floor(m.length / 2)] : null },
    // Для точек проверки и тестов: снять готовые ряды поля (без шагов вида).
    shuffleNow: () => shuffle(),
  }
}
