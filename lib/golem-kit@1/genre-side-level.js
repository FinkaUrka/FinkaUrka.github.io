/*
 * genre-side-level.js: уровни движка genre-side.js из темы и зерна. Уровень склеивается из кусков, как комнаты-
 * заготовки Spelunky и Kenney: ровный бег, ступени, пропасть, столбы, острова, движущаяся и падающие платформы,
 * шипы, кирпичи над головой, лестница на уступ, пружина, верхний путь, пещера с низким потолком, укрытия, арена волн,
 * арена босса, выход. Набор кусков задают режим, форма уровней (world.layout), препятствия темы, способности героя и
 * сложность; размеры пропастей и ступеней по силам прыжка (genre-side-sim.js HERO), поэтому каждый кусок проходим.
 * Свой уровень темы строками (levels[i].rows) встаёт как есть. Без DOM: тот же код в браузере и в тестах.
 *
 *   const lv = makeLevel(T, i)     // { w, h, grid (по столбцам), spawn, exit, coins, items, foes, plats, ... }
 *   extendLevel(lv, x)             // раннер без конца и сбор в раннере: дописать куски до x
 */
export const ROWS = 14
// Клетки: пусто, земля, платформа (насквозь снизу), кирпич, лестница, шипы, низ пропасти (лава, вода, кислота, шипы), ящик.
export const TILE = { E: 0, G: 1, P: 2, B: 3, H: 4, S: 5, L: 6, X: 7 }
const { E, G, P, B, H, S, L, X } = TILE
export const SOLID = [false, true, false, true, false, false, false, true]

// Случайные числа от зерна (mulberry32): уровень один и тот же при той же теме.
export function rng(seed) {
  let a = seed >>> 0 || 1
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const tileAt = (lv, c, r) => (r < 0 ? E : r >= lv.h ? E : c < 0 || c >= lv.w ? G : lv.grid[c * lv.h + r])

function blank(T, index) {
  return {
    index, mode: T.mode, h: ROWS, w: 0, grid: [], spawn: { x: 2.5, y: 11 }, exit: null, finish: 0, checks: [], coins: [], items: [], hearts: [],
    foes: [], plats: [], springs: [], boosts: [], hazards: [], guns: [], arenas: [], boss: null, decor: [], bricks: {}, hazard: T.world.hazard,
    need: 0, time: 0, endless: false, name: '', custom: false,
  }
}

// ---------- строитель ----------
function makeBuilder(T, lv, rnd, d) {
  const has = (o) => T.world.obstacles.includes(o), can = (a) => T.hero.can.includes(a)
  const ground = T.enemies.map((f, k) => [f, k]).filter(([f]) => f.kind !== 'flyer'), air = T.enemies.map((f, k) => [f, k]).filter(([f]) => f.kind === 'flyer')
  const b = {
    lv, rnd, d, T, has, can, gy: 11, ceil: lv.ceil ? 1 : -1, foes: 0,
    ri: (n) => Math.floor(rnd() * n), pick: (a) => a[Math.floor(rnd() * a.length)],
    // Столбец: земля от top вниз (top >= h: пропасть), потолок сверху до ceil.
    col(top, o = {}) {
      const h = lv.h, c = []
      for (let r = 0; r < h; r++) c.push(r >= top ? G : r <= (o.ceil != null ? o.ceil : b.ceil) ? G : E)
      if (top >= h && lv.hazard !== 'pit') { c[h - 1] = L; c[h - 2] = L }
      lv.grid.push(...c); lv.w++
      return lv.w - 1
    },
    ground(n, o) { const x = lv.w; for (let i = 0; i < n; i++) b.col(b.gy, o); return x },
    pit(n) { const x = lv.w; for (let i = 0; i < n; i++) b.col(lv.h + 5); return x },
    set(c, r, t) { if (c >= 0 && c < lv.w && r >= 0 && r < lv.h) lv.grid[c * lv.h + r] = t },
    get: (c, r) => tileAt(lv, c, r),
    coin(x, y) { lv.coins.push({ x, y }) },
    item(x, y) { lv.items.push({ x, y }) },
    coinRow(x, n, y) { for (let i = 0; i < n; i++) b.coin(x + i + 0.5, y) },
    // Дуга монет над пропастью от края до края.
    arc(x0, x1, y0) { const n = Math.max(2, Math.round(x1 - x0)); for (let i = 1; i < n; i++) { const t = i / n; b.coin(x0 + (x1 - x0) * t, y0 - 2.6 * Math.sin(Math.PI * t)) } },
    // Враг: земля (по составу темы без летунов) или воздух; нет такого: другой вид.
    enemy(where, x, y, o = {}) {
      const pool = where === 'air' ? (air.length ? air : null) : ground.length ? ground : air
      if (!pool) return
      const [f, k] = pool[o.k != null ? o.k % pool.length : Math.floor(rnd() * pool.length)]
      lv.foes.push({ k, kind: f.kind, x, y: f.kind === 'flyer' && where !== 'air' ? y - 2.2 : y, dir: o.dir || -1 })
      b.foes++
    },
    decor(x, y) { if (rnd() < 0.55) lv.decor.push({ x, y, k: Math.floor(rnd() * 4) }) },
    clampGy(v) { return Math.max(lv.ceil ? 8 : 6, Math.min(12, v)) },
  }
  return b
}

// ---------- куски платформера ----------
const PIECES = {
  flat(b) {
    const n = 5 + b.ri(3), x = b.ground(n)
    b.coinRow(x + 1, n - 2, b.gy - 1)
    if (b.rnd() < 0.5 + b.d * 0.4) b.enemy('ground', x + n - 1.5, b.gy)
    b.decor(x + 1.5, b.gy)
  },
  steps(b) {
    for (let k = 2 + b.ri(2); k > 0; k--) {
      const dy = b.pick([-2, -1, 1, 2, -1]), was = b.gy
      b.gy = b.clampGy(b.gy + dy)
      const x = b.ground(3 + b.ri(2))
      b.coin(x + 1.5, b.gy - 1)
      if (b.gy < was && b.rnd() < 0.3) b.item(x + 2.5, b.gy - 0.9)
    }
  },
  gap(b) {
    const was = b.gy, up = b.rnd() < 0.4
    b.gy = b.clampGy(b.gy + (up ? -1 : b.pick([0, 1, 1])))
    let w = 2 + b.ri(2 + Math.round(b.d * 1.2))
    if (b.can('double')) w += b.ri(2)
    w = Math.min(w, b.gy < was ? 3 : 4 + (b.can('double') ? 1 : 0))
    const x = b.pit(w)
    b.arc(x - 0.5, x + w + 0.5, Math.min(was, b.gy) - 1.2)
    if (b.rnd() < 0.35 + b.d * 0.3) b.enemy('air', x + w / 2, Math.min(was, b.gy) - 4.2)
    const x2 = b.ground(3 + b.ri(2))
    b.decor(x2 + 1.5, b.gy)
  },
  pillars(b) {
    const n = 2 + b.ri(2), base = b.gy
    for (let k = 0; k < n; k++) {
      b.pit(2 + b.ri(2))
      b.gy = b.clampGy(base - b.ri(2))
      const x = b.ground(1 + b.ri(2))
      b.coin(x + 0.5, b.gy - 1)
    }
    b.pit(2)
    b.gy = b.clampGy(base)
    b.ground(3)
  },
  islands(b) {
    const was = b.gy, n = 2 + b.ri(2)
    b.pit(2)
    for (let k = 0; k < n; k++) {
      const x = b.lv.w, y = b.clampGy(was - 1 - b.ri(2))
      b.pit(3)
      for (let i = 0; i < 3; i++) b.set(x + i, y, P)
      b.coinRow(x, 3, y - 1)
      if (k === 1 && b.rnd() < 0.6) b.item(x + 1.5, y - 1.2)
      b.pit(k === n - 1 ? 2 : 1 + b.ri(2))
    }
    if (b.rnd() < 0.5) b.enemy('air', b.lv.w - 5, was - 5)
    b.gy = b.clampGy(was)
    b.ground(3)
  },
  moving(b) {
    if (!b.has('moving')) return PIECES.islands(b)
    const w = 7 + b.ri(3), x = b.pit(w)
    b.lv.plats.push({ kind: 'move', x: x + 0.3, y: b.gy, w: 3, dx: w - 3.6, dy: 0, period: 2 * (w - 3.6) / 2 + 1.6, phase: b.rnd() * 2 })
    b.coinRow(x + 2, w - 4, b.gy - 2)
    b.ground(3)
  },
  falling(b) {
    if (!b.has('falling')) return PIECES.gap(b)
    const n = 3 + b.ri(2), x = b.lv.w
    b.pit(n * 3 + 1)
    for (let k = 0; k < n; k++) b.lv.plats.push({ kind: 'fall', x: x + 1 + k * 3, y: b.gy, w: 2 })
    b.coinRow(x + 1, n * 3 - 1, b.gy - 1.5)
    b.ground(3)
  },
  spikes(b) {
    if (!b.has('spikes')) return PIECES.flat(b)
    const x = b.ground(3), n = 2 + b.ri(2)
    const xs = b.ground(n)
    for (let i = 0; i < n; i++) b.set(xs + i, b.gy - 1, S)
    b.arc(xs - 0.5, xs + n + 0.5, b.gy - 1.2)
    b.ground(3)
    b.decor(x + 1, b.gy)
  },
  bricks(b) {
    if (!b.has('bricks')) return PIECES.flat(b)
    const x = b.ground(8), y = b.gy - 4
    for (let i = 2; i < 7; i++) { b.set(x + i, y, B); if (i % 2) b.lv.bricks[(x + i) * b.lv.h + y] = 'coin' }
    if (b.rnd() < 0.5) b.item(x + 4.5, y - 1)
    if (b.rnd() < 0.6) b.enemy('ground', x + 6.5, b.gy)
  },
  ladder(b) {
    if (!b.has('ladders')) return PIECES.steps(b)
    const up = 4 + b.ri(2), top = b.clampGy(b.gy - up)
    if (b.gy - top < 3) return PIECES.steps(b)
    const x = b.ground(2)
    const lx = b.ground(1)
    for (let r = top; r < b.gy; r++) b.set(lx, r, H)
    b.gy = top
    const x2 = b.ground(4)
    b.coinRow(x2 + 1, 3, b.gy - 1)
    b.decor(x + 0.5, b.gy + up)
  },
  spring(b) {
    if (!b.has('springs')) return PIECES.steps(b)
    const x = b.ground(3)
    b.lv.springs.push({ x: x + 1.5, y: b.gy })
    b.gy = b.clampGy(b.gy - 5)
    const x2 = b.ground(4)
    b.coinRow(x2, 3, b.gy - 1)
    b.coin(x + 1.5, b.gy - 1)
  },
  upper(b) {
    const x = b.ground(10), y = b.gy - 3
    for (let i = 2; i < 8; i++) b.set(x + i, y, P)
    b.coinRow(x + 2, 6, y - 1)
    b.item(x + 5.5, y - 1.2)
    b.enemy('ground', x + 6.5, b.gy)
  },
  cave(b) {
    const n = 8 + b.ri(4), ceil = b.gy - 6
    const x = b.ground(n, { ceil })
    b.coinRow(x + 1, n - 2, b.gy - 1)
    b.enemy('air', x + n / 2, b.gy - 3)
    if (b.has('bricks')) for (let i = 2; i < n - 2; i += 3) { b.set(x + i, b.gy - 4, B); b.lv.bricks[(x + i) * b.lv.h + b.gy - 4] = 'coin' }
  },
  elevator(b) {
    if (!b.has('moving')) return PIECES.ladder(b)
    const up = 5, top = b.clampGy(b.gy - up)
    if (b.gy - top < 3) return PIECES.steps(b)
    const was = b.gy, x = b.ground(2)
    b.lv.plats.push({ kind: 'move', x: x + 2, y: was, w: 2, dx: 0, dy: -(was - top), period: 3.2, phase: b.rnd() * 3, gy: was })
    b.pit(2)
    b.gy = top
    const x2 = b.ground(4)
    // Под уступом стенка до низа: лифт ходит вдоль неё.
    for (let r = top; r < b.lv.h; r++) b.set(x2, r, G)
    b.coinRow(x2 + 1, 3, b.gy - 1)
  },
}
const LAYOUT_PIECES = {
  mixed: ['flat', 'steps', 'gap', 'spikes', 'islands', 'moving', 'falling', 'bricks', 'ladder', 'spring', 'upper', 'pillars', 'elevator'],
  hills: ['flat', 'steps', 'steps', 'gap', 'spikes', 'bricks', 'upper', 'flat', 'falling'],
  islands: ['islands', 'pillars', 'moving', 'falling', 'gap', 'islands', 'flat'],
  caves: ['cave', 'flat', 'gap', 'spikes', 'bricks', 'steps', 'cave', 'falling'],
  towers: ['ladder', 'spring', 'upper', 'steps', 'elevator', 'gap', 'flat', 'ladder'],
}
const LENGTH = { short: 5, medium: 8, long: 11 }
const DIFF = { easy: 0.6, normal: 1, hard: 1.35 }

// Арена босса: ровный пол, две полки, стена в конце; вход запирается, когда герой внутри.
function bossArena(b) {
  b.gy = b.clampGy(Math.max(10, b.gy))
  b.ground(3)
  const x0 = b.lv.w, wide = 20
  b.ground(wide, { ceil: -1 })
  for (const px of [4, 13]) for (let i = 0; i < 3; i++) b.set(x0 + px + i, b.gy - 3, P)
  b.col(0, { ceil: -1 })
  b.lv.arenas.push({ kind: 'boss', x0, x1: x0 + wide - 1, gy: b.gy })
  b.lv.boss = { x: x0 + wide - 4, y: b.gy, arena: b.lv.arenas.length - 1 }
}
function exitPiece(b) {
  const x = b.ground(6)
  b.lv.exit = { x: x + 3.5, y: b.gy }
  b.col(0)
}

// Мягкое начало первого уровня (разбор игр 27.11: при одной жизни первым куском шли падающие плиты над пропастью,
// «вправо и прыгать» не проходило): разбег длиннее, первая яма простая (две клетки, тот же уровень, без врага над
// ней), до середины уровня без падающих и движущихся платформ (вместо них другой кусок той же формы уровня).
// Со второго уровня и в бою со стрельбой куски как были.
const LATE = { falling: 'falling', moving: 'moving', elevator: 'moving' }
function easyGap(b) {
  const x = b.pit(2)
  b.arc(x - 0.5, x + 2.5, b.gy - 1.2)
  b.ground(5)
}
function buildPlatform(T, lv, rnd, d) {
  const b = makeBuilder(T, lv, rnd, d)
  const list = LAYOUT_PIECES[T.world.layout], n = Math.round(LENGTH[T.world.length] * (0.85 + 0.3 * d)), soft = lv.index === 0
  const calm = list.filter((p) => !LATE[p] || !b.has(LATE[p]))
  b.ground(soft ? 10 : 6)
  lv.spawn = { x: 2.5, y: b.gy }
  let last = ''
  for (let i = 0; i < n; i++) {
    let p = b.pick(list)
    for (let k = 0; k < 4 && p === last; k++) p = b.pick(list)
    if (soft && i < n / 2 && LATE[p] && b.has(LATE[p])) { p = calm.length ? b.pick(calm) : 'flat'; if (p === last && calm.length > 1) p = b.pick(calm) }
    last = p
    if (soft && i === 0) easyGap(b)
    else PIECES[p](b)
    if (i % 3 === 2 && i < n - 1) { const x = b.ground(3); lv.checks.push({ x: x + 1.5, y: b.gy }) }
  }
  return b
}

// ---------- бег со стрельбой ----------
function gunPieces(b) {
  return {
    cover() {
      const x = b.ground(12)
      for (const i of [3, 8]) { b.set(x + i, b.gy - 1, X); if (b.rnd() < 0.5) b.set(x + i, b.gy - 2, X) }
      b.enemy('ground', x + 10.5, b.gy, { k: 0 })
      b.coinRow(x + 4, 3, b.gy - 1)
      b.decor(x + 1, b.gy)
    },
    arena() {
      b.ground(2)
      const x0 = b.lv.w, wide = 18
      b.ground(wide)
      for (const i of [5, 12]) b.set(x0 + i, b.gy - 1, X)
      for (let i = 7; i < 11; i++) b.set(x0 + i, b.gy - 3, P)
      const n = b.lv.arenas.filter((a) => a.kind === 'wave').length
      b.lv.arenas.push({ kind: 'wave', x0, x1: x0 + wide - 1, gy: b.gy, waves: waveSet(b, n) })
      b.ground(2)
    },
    gap() { const w = 2 + b.ri(2), x = b.pit(w); b.arc(x - 0.5, x + w + 0.5, b.gy - 1.2); b.ground(4) },
    steps() { PIECES.steps(b) },
    nest() {
      const x = b.ground(10)
      for (let i = 5; i < 8; i++) for (let r = b.gy - 2; r < b.gy; r++) b.set(x + i, r, G)
      b.enemy('ground', x + 6.5, b.gy - 2, { k: 0 })
      if (b.has('ladders')) for (let r = b.gy - 2; r < b.gy; r++) b.set(x + 4, r, H)
    },
  }
}
// Волны арены: группы [секунда, враг темы, сколько, откуда] (как M.waves в blocks.js), сложнее к концу.
function waveSet(b, n) {
  const T = b.T, kinds = T.enemies.map((f, k) => [f.kind, k])
  const pick = (want) => { const q = kinds.filter(([kind]) => want.includes(kind)); return (q.length ? b.pick(q) : b.pick(kinds))[1] }
  const k = 1 + Math.round(b.d * 2) + n
  const waves = [{ groups: [[0, pick(['shooter', 'walker']), 2 + Math.min(2, k >> 1), 'R'], [3, pick(['charger', 'walker', 'spiky']), 2, 'L']] }]
  if (k >= 2) waves.push({ groups: [[0, pick(['flyer']), 2, 'T'], [2, pick(['shooter']), 2 + (k > 3 ? 1 : 0), 'R'], [5, pick(['charger', 'hopper', 'walker']), 2, 'R']] })
  if (k >= 4) waves.push({ groups: [[0, pick(['shooter']), 3, 'L'], [3, pick(['charger', 'walker']), 3, 'R']] })
  return waves
}

function buildGun(T, lv, rnd, d) {
  const b = makeBuilder(T, lv, rnd, d), G2 = gunPieces(b)
  const n = Math.round(LENGTH[T.world.length] * 0.8 * (0.85 + 0.3 * d))
  b.ground(6)
  lv.spawn = { x: 2.5, y: b.gy }
  const seq = []
  for (let i = 0; i < n; i++) seq.push(i % 3 === 1 ? 'arena' : b.pick(['cover', 'cover', 'gap', 'steps', 'nest']))
  seq.forEach((p, i) => {
    G2[p](b)
    if (p === 'arena' && i < n - 1) { const x = b.ground(2); lv.checks.push({ x: x + 1, y: b.gy }) }
  })
  // Оружие с пути: второе в начале, третье на середине.
  const at = (f) => { const x = Math.floor(lv.w * f); let r = 0; while (r < lv.h && tileAt(lv, x, r) === E) r++; return r < lv.h && tileAt(lv, x, r) === G ? { x: x + 0.5, y: r - 0.6 } : null }
  T.weapons.slice(1).forEach((w, i) => { const p = at(0.18 + i * 0.3); if (p) lv.guns.push({ ...p, k: i + 1 }) })
  return b
}

// ---------- раннер ----------
function runPiece(b) {
  const lv = b.lv, x0 = lv.w, sp = 5 + b.ri(3)
  const kinds = ['flat', 'gap', 'gap', 'hurdle', 'bar', 'spikes', 'spring', 'boost', 'enemy', 'drop']
  let p = b.pick(kinds)
  if ((p === 'hurdle' && !b.has('hurdles')) || (p === 'bar' && !b.has('bars')) || (p === 'spikes' && !b.has('spikes')) || (p === 'spring' && !b.has('springs')) || (p === 'boost' && !b.has('boosts'))) p = b.pick(['flat', 'gap', 'enemy'])
  if (p === 'flat') { b.ground(sp + 2); b.arc(x0 + 1, x0 + sp + 1, b.gy - 0.8); b.decor(x0 + 2, b.gy) }
  if (p === 'gap') {
    const was = b.gy
    b.gy = b.clampGy(b.gy + b.pick([-1, 0, 1, 2]))
    const w = Math.min(b.gy < was ? 3 : 4, 2 + b.ri(2 + Math.round(b.d)))
    b.pit(w); b.arc(x0 - 0.5, x0 + w + 0.5, Math.min(was, b.gy) - 1.4); b.ground(sp)
  }
  if (p === 'drop') { b.gy = b.clampGy(b.gy + 2); b.ground(sp + 1); b.coinRow(x0 + 2, 3, b.gy - 1) }
  if (p === 'hurdle') { b.ground(sp + 3); lv.hazards.push({ kind: 'hurdle', x: x0 + 3.2, y: b.gy - 1.1, w: 0.6, h: 1.1 }); b.arc(x0 + 1.5, x0 + 5, b.gy - 1.6) }
  if (p === 'bar') { b.ground(sp + 3); lv.hazards.push({ kind: 'bar', x: x0 + 3.15, y: b.gy - 6, w: 0.7, h: 5 }); b.coinRow(x0 + 2, 3, b.gy - 0.5) }
  if (p === 'spikes') { b.ground(3); const xs = b.ground(2); b.set(xs, b.gy - 1, S); b.set(xs + 1, b.gy - 1, S); b.arc(xs - 0.5, xs + 2.5, b.gy - 1.4); b.ground(sp) }
  if (p === 'spring') { b.ground(3); lv.springs.push({ x: x0 + 1.5, y: b.gy }); b.ground(sp + 6); for (let i = 0; i < 5; i++) b.coin(x0 + 3 + i * 1.4, b.gy - 4 - Math.sin((i / 4) * Math.PI) * 2) }
  if (p === 'boost') { b.ground(sp + 6); lv.boosts.push({ x: x0 + 1.5, y: b.gy }); b.coinRow(x0 + 3, 5, b.gy - 1) }
  if (p === 'enemy') { b.ground(sp + 4); b.enemy(b.rnd() < 0.35 ? 'air' : 'ground', x0 + sp + 2, b.gy) }
  // Сбор в раннере: предмет почти в каждом куске на высоте бега или прыжка.
  if (b.T.goal.type === 'collect' && b.rnd() < 0.7) { const x = lv.w - 2; let r = 0; while (r < lv.h && tileAt(lv, x, r) === E) r++; if (r < lv.h) b.item(x + 0.5, r - (b.rnd() < 0.5 ? 0.9 : 2.4)) }
}

function buildRun(T, lv, rnd, d) {
  const b = makeBuilder(T, lv, rnd, d)
  b.ground(10)
  lv.spawn = { x: 3, y: b.gy }
  const g = T.goal
  if (g.type === 'distance') {
    lv.finish = Math.round(lv.spawn.x + g.distance * (1 + lv.index * 0.25))
    while (lv.w < lv.finish - 4) runPiece(b)
    b.ground(lv.finish - lv.w + 14)
    lv.exit = { x: lv.finish, y: b.gy }
  } else {
    lv.endless = true
    while (lv.w < 80) runPiece(b)
  }
  lv.gen = b
  return b
}
// Раннер без конца: дописать куски до столбца x (зерно то же, порядок тот же).
export function extendLevel(lv, x) {
  if (!lv.endless || !lv.gen) return false
  let grew = false
  while (lv.w < x) { runPiece(lv.gen); grew = true }
  return grew
}

// ---------- свой уровень строками ----------
function fromRows(T, lv, rows) {
  const h = rows.length, w = rows[0].length
  lv.h = h; lv.w = w; lv.grid = new Array(w * h).fill(E); lv.custom = true
  const ground = T.enemies.map((f, k) => k).filter((k) => T.enemies[k].kind !== 'flyer'), air = T.enemies.map((f, k) => k).filter((k) => T.enemies[k].kind === 'flyer')
  let en = 0
  const runOf = (r, c, ch) => { let n = 0; while (c + n < w && rows[r][c + n] === ch) n++; return n }
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ch = rows[r][c], cell = (t) => { lv.grid[c * h + r] = t }
    if (ch === '#') cell(G); else if (ch === '=') cell(P); else if (ch === 'B') { cell(B); lv.bricks[c * h + r] = 'coin' } else if (ch === 'H') cell(H)
    else if (ch === '^') cell(S); else if (ch === '~') cell(L); else if (ch === 'X') cell(X)
    else if (ch === 'o') lv.coins.push({ x: c + 0.5, y: r + 0.5 }); else if (ch === '*') lv.items.push({ x: c + 0.5, y: r + 0.5 }); else if (ch === '+') lv.hearts.push({ x: c + 0.5, y: r + 0.5 })
    else if (ch === 'C') lv.checks.push({ x: c + 0.5, y: r + 1 }); else if (ch === 'E') lv.exit = { x: c + 0.5, y: r + 1 }; else if (ch === 'P') lv.spawn = { x: c + 0.5, y: r + 1 }
    else if (ch === 'e' || ch === 'a') {
      const pool = ch === 'a' && air.length ? air : ground.length ? ground : air
      if (pool.length) { const k = pool[en++ % pool.length]; lv.foes.push({ k, kind: T.enemies[k].kind, x: c + 0.5, y: r + 1, dir: -1 }) }
    } else if (ch === 'T') lv.springs.push({ x: c + 0.5, y: r + 1 })
    else if ((ch === 'M' || ch === 'F') && (c === 0 || rows[r][c - 1] !== ch)) { const n = runOf(r, c, ch); lv.plats.push(ch === 'M' ? { kind: 'move', x: c, y: r, w: n, dx: 3, dy: 0, period: 3.4, phase: 0 } : { kind: 'fall', x: c, y: r, w: n }) }
    else if (ch === 'K' && !lv.boss) { const x0 = Math.max(1, c - 14); lv.arenas.push({ kind: 'boss', x0, x1: Math.min(w - 2, c + 4), gy: r + 1 }); lv.boss = { x: c + 0.5, y: r + 1, arena: lv.arenas.length - 1 } }
  }
  // Нет старта или выхода: первая и последняя земля сверху.
  const top = (c) => { for (let r = 0; r < h; r++) if (SOLID[lv.grid[c * h + r]] || lv.grid[c * h + r] === P) return r; return -1 }
  if (!rows.some((r) => r.includes('P'))) { for (let c = 1; c < w; c++) { const r = top(c); if (r > 0) { lv.spawn = { x: c + 0.5, y: r }; break } } }
  if (!lv.exit && !lv.boss && T.mode !== 'run') { for (let c = w - 2; c > 0; c--) { const r = top(c); if (r > 0) { lv.exit = { x: c + 0.5, y: r }; break } } }
  if (T.mode === 'run') { lv.finish = lv.exit ? lv.exit.x : w - 4; if (!lv.exit) lv.exit = { x: lv.finish, y: Math.max(1, top(Math.floor(lv.finish))) } }
}

// Уровень i темы.
export function makeLevel(T, i) {
  const lv = blank(T, i)
  lv.ceil = T.world.layout === 'caves' && T.mode === 'platform'
  const own = T.levels[i]
  if (own && own.name) lv.name = own.name
  const n = T.world.levels, d = Math.min(1.4, (n > 1 ? i / (n - 1) : 0.5) * DIFF[T.world.difficulty] + (T.world.difficulty === 'hard' ? 0.2 : 0))
  if (own && own.rows) fromRows(T, lv, own.rows)
  else {
    const rnd = rng(T.seed * 7919 + i * 104729 + T.mode.length * 31)
    const b = T.mode === 'run' ? buildRun(T, lv, rnd, d) : T.mode === 'gun' ? buildGun(T, lv, rnd, d) : buildPlatform(T, lv, rnd, d)
    if (T.mode !== 'run') {
      // Босс: по цели boss в последнем уровне, в бою со стрельбой тоже; от пяти уровней ещё на середине.
      const bossHere = T.boss && (i === n - 1 || (n >= 5 && i === Math.floor((n - 1) / 2)))
      if (bossHere) bossArena(b); else exitPiece(b)
      // Сердце на середине уровня.
      const hx = Math.floor(lv.w * 0.55)
      for (let c = hx; c < hx + 12 && c < lv.w; c++) { let r = 0; while (r < lv.h && tileAt(lv, c, r) === E) r++; if (r > 2 && r < lv.h && tileAt(lv, c, r) === G && tileAt(lv, c, r - 1) === E && tileAt(lv, c, r - 2) === E) { lv.hearts.push({ x: c + 0.5, y: r - 0.9 }); break } }
    }
  }
  const g = T.goal
  if (g.type === 'collect') {
    lv.need = g.count
    // Предметов мало для цели: добавляем на землю по пути (не у старта).
    for (let c = 8; lv.items.length < Math.ceil(g.count * 1.25) && c < lv.w - 4 && !lv.endless; c += 3) {
      let r = 0
      while (r < lv.h && tileAt(lv, c, r) === E) r++
      if (r > 2 && r < lv.h && tileAt(lv, c, r) === G && tileAt(lv, c, r - 1) === E && tileAt(lv, c, r - 2) === E && !lv.items.some((it) => Math.abs(it.x - c - 0.5) < 2)) lv.items.push({ x: c + 0.5, y: r - 0.9 })
    }
  }
  // Свой вид монет темы (coin) и цель не «собери»: одна валюта, бонусные предметы пути становятся монетами.
  if (T.coin && g.type !== 'collect' && lv.items.length) { lv.coins.push(...lv.items); lv.items = [] }
  if (g.type === 'kills') lv.need = g.count
  if (g.type === 'time') lv.time = g.time
  if (g.type === 'distance' && !lv.custom) lv.need = Math.round(lv.finish - lv.spawn.x)
  if (g.type === 'endless') lv.need = g.distance
  return lv
}
