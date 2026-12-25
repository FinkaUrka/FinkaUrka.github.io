/*
 * genre-side-bot.js: встроенный бот движка genre-side.js. Играет теми же кнопками, что человек: каждые 0.1 с
 * (средний 0.18 с) берёт копию игры (genre-side-sim.js, copyState) и проигрывает вперёд на 0.9 с десяток вариантов
 * нажатий: бег, прыжок полный и короткий, второй прыжок, рывок, удар, лестница, присед, огонь. Лучший вариант по
 * оценке: жизни, путь до цели по полю путей уровня (сколько шагов осталось: ходьба, прыжки по силам героя,
 * лестницы, пружины, движущиеся платформы), враги, монеты, предметы, урон боссу, победа.
 *
 *   const brain = makeBrain(T, lv, skill)   brain.decide(sim) -> { left, right, up, down, jump, attack, dash, fire }
 *   keysToInput(keys, prev) -> ввод sim.step (нажатие: прыжок, удар, рывок только в кадре нажатия)
 */
import { TILE, SOLID, tileAt } from './genre-side-level.js'
import { createSim, copyState } from './genre-side-sim.js'

const { E, P, H, S: SPK, L } = TILE
const INF = 1e9

// ---------- поле путей ----------
// Узел (c, r): герой стоит ногами на строке r столбца c. Рёбра: шаг, лестница, прыжок и падение по силам героя.
export function makeNav(T, lv) {
  const h = lv.h, W = lv.w, can = (a) => T.hero.can.includes(a)
  const t = (c, r) => tileAt(lv, c, r)
  const free = (c, r) => !SOLID[t(c, r)] && t(c, r) !== SPK && t(c, r) !== L
  const virt = new Set()
  for (const p of lv.plats) {
    if (p.kind === 'fall') for (let i = 0; i < p.w; i++) virt.add(Math.floor(p.x + i) * h + p.y)
    else if (p.dy === 0) for (let c = Math.floor(p.x); c <= Math.floor(p.x + p.dx + p.w - 0.01); c++) virt.add(c * h + p.y)
    else for (let r = Math.min(p.y, p.y + p.dy); r <= Math.max(p.y, p.y + p.dy); r++) for (let i = 0; i < p.w; i++) virt.add(Math.floor(p.x + i) * h + r)
  }
  const ladder = (c, r) => t(c, r) === H
  const support = (c, r) => { const q = t(c, r); return SOLID[q] || q === P || (q === H && t(c, r - 1) !== H) || virt.has(c * h + r) }
  const stand = (c, r) => c >= 0 && c < W && r >= 2 && r < h && free(c, r - 1) && free(c, r - 2) && (support(c, r) || ladder(c, r - 1))
  const N = W * h, ok = new Uint8Array(N)
  for (let c = 0; c < W; c++) for (let r = 2; r < h; r++) if (stand(c, r)) ok[c * h + r] = 1
  const up = can('double') ? 5 : 3, far = (can('double') ? 2 : 0) + (can('dash') ? 2 : 0)
  const maxDx = (u) => (u <= 1 ? 4 : u === 2 ? 3 : u === 3 ? 2 : 1) + far
  // Путь прыжка свободен: точки дуги на высоте головы.
  function clear(c, r, c2, r2) {
    const arc = Math.max(0, r - r2) + 1.2
    for (let k = 1; k < 6; k++) {
      const q = k / 6, x = c + 0.5 + (c2 - c) * q, y = r + (r2 - r) * q - arc * 4 * q * (1 - q)
      const cc = Math.floor(x)
      if (SOLID[t(cc, Math.floor(y - 0.3))] || SOLID[t(cc, Math.floor(y - 1.3))]) return false
    }
    return true
  }
  // Обратные рёбра: для каждого узла, откуда в него можно попасть, и цена.
  const back = Array.from({ length: N }, () => [])
  const edge = (a, b, w) => { back[b].push(a, w) }
  for (let c = 0; c < W; c++) for (let r = 2; r < h; r++) {
    const a = c * h + r
    if (!ok[a]) continue
    for (const d of [-1, 1]) { const b = (c + d) * h + r; if (c + d >= 0 && c + d < W && ok[b]) edge(a, b, 1) }
    if (ladder(c, r - 1) || ladder(c, r)) { if (ok[a - 1]) edge(a, a - 1, 1.2); if (r + 1 < h && ok[a + 1]) edge(a, a + 1, 1.2) }
    // Шаг с края: падение вниз по соседнему столбцу (под низким потолком дуги прыжка нет).
    for (const d of [-1, 1]) {
      const c2 = c + d
      if (c2 < 0 || c2 >= W || ok[c2 * h + r] || !free(c2, r - 1) || !free(c2, r - 2)) continue
      for (let r2 = r + 1; r2 < h; r2++) { if (!free(c2, r2 - 1)) break; if (ok[c2 * h + r2]) { edge(a, c2 * h + r2, 1 + (r2 - r) * 0.5); break } }
    }
    for (let dr = -up; dr <= 8; dr++) {
      const r2 = r + dr, u = -dr
      if (r2 < 2 || r2 >= h) continue
      const lim = dr <= 0 ? maxDx(u) : 4 + Math.floor(dr / 2) + far
      for (let dc = -lim; dc <= lim; dc++) {
        if (!dc && dr >= 0) continue
        const c2 = c + dc, b = c2 * h + r2
        if (c2 < 0 || c2 >= W || !ok[b] || (Math.abs(dc) <= 1 && dr === 0)) continue
        if (clear(c, r, c2, r2)) edge(a, b, Math.abs(dc) + Math.abs(dr) * 0.8 + 1.5)
      }
    }
  }
  // Пружины: вверх до семи клеток.
  for (const s of lv.springs) {
    const c = Math.floor(s.x), r = Math.round(s.y), a = c * h + r
    if (!ok[a]) continue
    for (let r2 = r - 8; r2 < r; r2++) for (let dc = -3; dc <= 3; dc++) { const b = (c + dc) * h + r2; if (r2 >= 2 && ok[b]) edge(a, b, Math.abs(dc) + 3) }
  }
  const dist = new Float64Array(N)
  // Поле от целей (клетки в списке), Дейкстра по обратным рёбрам.
  function field(targets) {
    dist.fill(INF)
    const heap = []
    const push = (n, d) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
    const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top }
    for (const n of targets) if (n >= 0 && n < N) { dist[n] = 0; push(n, 0) }
    while (heap.length) {
      const [d, n] = pop()
      if (d > dist[n]) continue
      const lst = back[n]
      for (let i = 0; i < lst.length; i += 2) { const a = lst[i], nd = d + lst[i + 1]; if (nd < dist[a]) { dist[a] = nd; push(a, nd) } }
    }
  }
  // Узел у точки (x, y): ближайший к ногам, вниз до 12 строк.
  function nodeAt(x, y, down = 12) {
    const c0 = Math.floor(x)
    for (let k = 0; k <= down; k++) {
      const r = Math.ceil(y - 0.05) + k
      for (const c of [c0, Math.floor(x - 0.28), Math.floor(x + 0.28)]) if (c >= 0 && c < W && r >= 0 && r < h && ok[c * h + r]) return c * h + r
    }
    return -1
  }
  return { ok, dist, field, nodeAt, h, N, stand: (c, r) => !!ok[c * h + r] }
}

// ---------- кнопки ----------
export function keysToInput(k = {}, prev = {}) {
  return {
    x: (k.right ? 1 : 0) - (k.left ? 1 : 0), up: !!k.up, down: !!k.down,
    jump: !!k.jump && !prev.jump, jumpHeld: !!k.jump, attack: !!k.attack && !prev.attack, dash: !!k.dash && !prev.dash, fire: !!k.fire,
  }
}

export function makeBrain(T, lv, skill = 1) {
  const good = skill >= 0.9, every = good ? 0.1 : 0.18, horizon = good ? 0.9 : 0.7, dt = 1 / 60
  const mode = T.mode, can = (a) => T.hero.can.includes(a), gun = mode === 'gun', run = mode === 'run'
  const P = createSim(T, lv, { quiet: true })
  const nav = run ? null : makeNav(T, lv)
  let navKey = null, plan = null, planT = -9, sent = {}

  function targets(S) {
    const g = T.goal.type, h = lv.h, out = []
    const cell = (x, y) => { const n = nav.nodeAt(x, y, 4); return n }
    if (g === 'collect' && S.items < lv.need) lv.items.forEach((it, i) => { if (!S.taken.i[i]) { const n = cell(it.x, it.y); if (n >= 0) out.push(n) } })
    if (g === 'kills' && S.kills < lv.need) { const a = lv.arenas.map((q, i) => (q.kind === 'wave' && !S.done[i] ? q : null)).filter(Boolean).pop(); if (a) out.push(nav.nodeAt(a.x0 + (a.x1 - a.x0) / 2, a.gy - 0.5)) }
    if (!out.length) {
      if (lv.boss && !S.bossDown) out.push(nav.nodeAt(lv.boss.x - 3, lv.boss.y - 0.5))
      else if (lv.exit) out.push(nav.nodeAt(lv.exit.x, lv.exit.y - 0.5))
      else out.push(nav.nodeAt(lv.w - 3, 2, h))
    }
    return out.filter((n) => n >= 0)
  }
  // Путь до цели с места, где герой стоит или лезет (в воздухе INF: такие мгновения не в счёт).
  function navDist(S) {
    const Hh = S.hero
    if (Hh.dead > 0 || !(Hh.ground || Hh.climb)) return INF
    const n = nav.nodeAt(Hh.x, Hh.y, 1)
    return n < 0 ? INF : nav.dist[n]
  }
  // Падает в пропасть: под ногами до низа ни опоры, ни платформы, второго прыжка нет.
  function doomed(S) {
    const Hh = S.hero
    if (Hh.ground || Hh.climb || Hh.dead > 0 || Hh.vy < 0 || (can('double') && Hh.air < 1)) return false
    for (let i = 0; i < lv.plats.length; i++) { const p = lv.plats[i], [px, py] = P.platAt(i, S.t); if (Hh.x > px - 0.6 && Hh.x < px + p.w + 0.6 && py >= Hh.y - 0.1) return false }
    for (const c of [Math.floor(Hh.x - 0.3), Math.floor(Hh.x + 0.3)]) for (let r = Math.max(0, Math.ceil(Hh.y - 0.05)); r < lv.h; r++) { const q = tileAt(lv, c, r); if (q === L || q === SPK) break; if (SOLID[q] || q === P || q === H) return false }
    return true
  }

  // Варианты нажатий: x, прыжок (нажать, держать сек), рывок, удар, вверх, вниз, огонь.
  function candidates(S) {
    const Hh = S.hero, out = []
    if (run) {
      out.push({}, { press: 1, hold: 0.45 }, { press: 1, hold: 0.1 }, { down: 1, downFor: 0.45 }, { down: 1, downFor: 1 }, { pressAt: 0.15, hold: 0.45 }, { pressAt: 0.3, hold: 0.45 }, { down: 1, downAt: 0.2, downFor: 0.9 })
      if (!Hh.ground) out.push({ hold: 1 })
      if (can('double')) out.push({ press: 1, hold: 0.45, again: 0.32 })
      if (can('attack')) out.push({ attack: 1 })
      return out
    }
    if (Hh.held && !Hh.ground) out.push({ x: 1, hold: 1 }, { x: 0, hold: 1 }, { x: -1, hold: 1 }, { x: 1, hold: 1, xt: 0.25, x2: 0 }, { x: -1, hold: 1, xt: 0.25, x2: 0 })
    for (const x of [1, -1]) {
      out.push({ x }, { x, press: 1, hold: 0.45 }, { x, press: 1, hold: 0.12 }, { x, press: 1, hold: 0.45, xt: 0.3, x2: 0 }, { x, press: 1, hold: 0.45, xt: 0.5, x2: 0 }, { x, press: 1, hold: 0.25, xt: 0.4, x2: 0 }, { x, xt: 0.15, x2: 0 })
    }
    out.push({ x: 0 }, { x: 0, press: 1, hold: 0.45 })
    // Второй прыжок в том же плане (дальше по прогнозу его выберет новый план в воздухе).
    if (can('double') && Hh.ground) for (const x of [1, -1]) out.push({ x, press: 1, hold: 0.26, again: 0.3 }, { x, press: 1, hold: 0.4, again: 0.44 })
    // Разбег: назад, потом вперёд и прыжок (прогноз длиннее, план доводится до прыжка).
    if (Hh.ground) for (const x of [1, -1]) out.push({ x: -x, xt: 0.28, x2: x, pressAt: 0.6, hold: 0.45, long: 1.45, lock: 0.66 })
    if (can('dash')) out.push({ x: 1, dash: 1 }, { x: 1, press: 1, hold: 0.45, dashAt: 0.24 }, { x: -1, dash: 1 })
    if (can('attack')) out.push({ x: 1, attack: 1 }, { x: -1, attack: 1 }, { x: 0, attack: 1 })
    const c = Math.floor(Hh.x)
    if ([0, 1, -1, 2].some((k) => tileAt(lv, c, Math.floor(Hh.y + 0.5 - k)) === H)) out.push({ up: 1 }, { down: 1 }, { up: 1, x: 1 })
    if (gun) out.push({ x: 0, down: 1 }, { x: 1, up: 1 }, { x: -1, up: 1 }, { x: 0, up: 1 })
    return out
  }
  const jumpAt = (cd) => (cd.pressAt != null ? cd.pressAt : cd.press ? 0 : null)
  function inputAt(cd, t) {
    const j0 = jumpAt(cd)
    return {
      x: run ? 1 : t < (cd.xt == null ? 99 : cd.xt) ? cd.x || 0 : cd.x2 || 0, up: !!cd.up, down: !!cd.down && t >= (cd.downAt || 0) && t < (cd.downAt || 0) + (cd.downFor || 99),
      jump: (j0 != null && Math.abs(t - j0) < dt / 2) || (cd.again != null && Math.abs(t - cd.again) < dt / 2),
      jumpHeld: (j0 != null ? t >= j0 && t < j0 + (cd.hold || 0) : (cd.hold || 0) > t) || (cd.again != null && t >= cd.again && t < cd.again + 0.4),
      attack: !!cd.attack && t === 0, dash: (!!cd.dash && t === 0) || (cd.dashAt != null && Math.abs(t - cd.dashAt) < dt / 2), fire: gun,
    }
  }
  function value(S0, S, best, tHit) {
    const Hh = S.hero
    let v = 0
    // Удар позже лучше удара сейчас: будет время передумать.
    v -= (S0.lives - S.lives) * 3000
    if (tHit != null) v += 1200 * Math.min(1, tHit / horizon)
    if (S.lost) v -= 20000
    if (Hh.dead > 0) v -= 3000
    if (S.won) v += 100000
    v += (S.kills - S0.kills) * 60 + (S.coins - S0.coins) * 3 + (S.items - S0.items) * 500
    if (S.bossDown && !S0.bossDown) v += 8000
    else if (S.boss && S0.boss && S.boss.alive) {
      v += (S0.boss.hp - S.boss.hp) * (gun ? 4 : 900)
      const want = gun ? 6 : S.boss.move === 'stun' ? 0 : 4
      v -= Math.abs(Math.abs(Hh.x - S.boss.x) - want) * (gun ? 6 : 18)
    }
    if (!run) { v -= Math.min(best, 5000) * 12; if (doomed(S)) v -= 1500 }
    else {
      // Раннер: в воздухе над пропастью без запаса прыжка плохо.
      if (!Hh.ground && Hh.dead <= 0) { let r = Math.ceil(Hh.y); const c = Math.floor(Hh.x + 1); while (r < lv.h && !SOLID[tileAt(lv, c, r)] && tileAt(lv, c, r) !== P) r++; if (r >= lv.h && !(can('double') && Hh.air < 1)) v -= 1500 }
      v += Hh.x * 0.1
    }
    // Бой со стрельбой: ближе к врагу рядом (не дальше 14 клеток), чтобы пули доставали.
    if (gun && S.foes) { let near = 99; for (const f of S.foes) if (f && f.alive && Math.abs(f.y - Hh.y) < 4 && Math.abs(f.x - Hh.x) < 14) near = Math.min(near, Math.abs(f.x - Hh.x)); if (near < 99) v -= Math.max(0, near - 7) * 5 }
    return v
  }
  function simulate(S0, cd) {
    P.load(S0)
    let t = 0, best = run ? 0 : navDist(P.S)
    const H = () => P.S.hero
    let tHit = null
    const lives = S0.lives
    for (const end = cd.long || horizon; t < end - 1e-6 && !P.S.over; t += dt) { P.step(dt, inputAt(cd, t)); if (tHit == null && P.S.lives < lives) tHit = t; if (!run) { const d = navDist(P.S); if (d < best) best = d } }
    // Досчитать до приземления (не дольше 0.8 с): видно, куда прыжок довёл и не в пропасть ли.
    for (let k = 0; k < 48 && !P.S.over && !H().ground && !H().climb && H().dead <= 0; k++, t += dt) { P.step(dt, inputAt(cd, t)); if (!run) { const d = navDist(P.S); if (d < best) best = d } }
    return value(S0, P.S, best, tHit)
  }
  function best(sim) {
    const S0 = sim.S
    if (nav) { const key = T.goal.type === 'collect' ? S0.taken.i.join('') + ':' + S0.items : (S0.bossDown ? 'b' : '') + (S0.done.join('')); if (key !== navKey) { navKey = key; nav.field(targets(S0)) } }
    const base = copyState(S0)
    let top = null, tv = -Infinity
    // Прыжок зажат: новое нажатие только через кадр (сначала отпустить), прогноз так же.
    const list = candidates(S0).map((cd) => (sent.jump && jumpAt(cd) === 0 ? { ...cd, pressAt: dt } : cd))
    list.forEach((cd, i) => { const v = simulate(base, cd) - i * 0.5; if (v > tv) { tv = v; top = cd } })
    return top || {}
  }

  return {
    nav,
    // Для отладки и тестов: оценка каждого варианта в этот миг.
    explain(sim) { best(sim); const base = copyState(sim.S); return candidates(sim.S).map((cd) => [JSON.stringify(cd), Math.round(simulate(base, cd)), navDist(P.S)]) },
    decide(sim) {
      const S = sim.S
      if (S.over) { sent = {}; return {} }
      if (!plan || S.t - planT >= Math.max(every, plan.lock || 0) - 1e-6) { plan = best(sim); planT = S.t }
      const t = S.t - planT, k = inputAt(plan, t < 1e-6 ? 0 : t)
      const keys = { left: k.x < 0, right: k.x > 0, up: k.up, down: k.down, jump: k.jumpHeld || (jumpAt(plan) != null && t >= jumpAt(plan) && t < jumpAt(plan) + 0.05), attack: !!plan.attack && t < 0.05, dash: (!!plan.dash && t < 0.05) || (plan.dashAt != null && t >= plan.dashAt && t < plan.dashAt + 0.05), fire: gun }
      // Новое нажатие при зажатой кнопке: сначала отпустить на кадр.
      if (plan.again != null && t >= plan.again - 0.04 && t < plan.again) keys.jump = false
      sent = keys
      return keys
    },
    reset() { plan = null; planT = -9; sent = {}; navKey = null },
  }
}
