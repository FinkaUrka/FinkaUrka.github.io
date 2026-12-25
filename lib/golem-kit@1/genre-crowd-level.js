/*
 * genre-crowd-level.js: уровни движка «толпа» (genre-crowd.js) из темы и зерна. Без three и DOM.
 *
 *   const lv = makeLevel(T, i, M)   // i с нуля; M: Golem.mech (M.gate, M.formationRadius, M.weapons)
 *
 * run: дорога длиной lv.len с предметами по пути (пары ворот, одни ворота сбоку, ездящие ворота, отряды врагов,
 *   пилы, провалы, молоты, завалы, ящики, пушка, щит, командир), сужения и развилки по форме трассы, финал
 *   (армия, крепость или великан). Числа выводятся из плана, как в M.gates: проход с лучшим выбором даёт
 *   ожидаемый отряд у каждого предмета; ворота от него, враги и финал так, чтобы отряд на долю edge от плана
 *   ещё побеждал. Рост к пику и длина растут с номером уровня.
 * defend: поле от линии (d = 0) до логова врага (d = DEF.LEN) в три полосы: гарнизон, ворота в полосах, волны пачками
 *   по полосам, финал.
 * battle: поле боя: своё войско, полки врага по полосам, подкрепления, финал за полками.
 * Свой уровень строкой (theme.custom[i], genre-crowd-theme.js parseLevel): те же предметы в заданном порядке,
 * числа финала, если не заданы, из плана.
 */
export const RUN = { W: 6.4, SP: 0.44, RANGE: 16, SPEED: 7, FIRST: 24, BETWEEN: 2.6 }
export const DEF = { HW: 4.2, LEN: 46, GATE_W: 2.4, OUR: 4.4, FOE: 2.0, RATE: 3.2, LANES: [-2.8, 0, 2.8], ROWS: [12, 21, 30] }
export const BAT = { HW: 7, LEN: 40, HOME: 4, RANGE: 22 }

export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const r2 = (v) => Math.round(v * 100) / 100
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// Сколько бойцов стреляют: до 10 все, дальше прибавка корнем (как M.gates).
export const shooters = (n) => (n <= 10 ? Math.max(0, n) : 10 + 2 * Math.sqrt(n - 10))
export const unitDps = (M, w) => { const a = M.weapons[Math.min(M.weapons.length - 1, Math.max(0, w | 0))]; return a.rate * a.dmg }
export const squadDps = (M, n, w, hero) => unitDps(M, w) * shooters(n) * (hero ? 1.3 : 1)
// Ворота под ожидаемый отряд n: хорошие дают около n·step (×2..×4, когда близко, иначе +k), плохие отнимают.
function goodGate(n, step, ops) {
  const want = n * step
  if (ops.includes('x')) for (const m of [2, 3, 4]) if (Math.abs(n * m - want) <= Math.max(0.5, want * 0.14)) return { op: 'x', v: m }
  return { op: '+', v: Math.max(2, Math.round(want - n)) }
}
function badGate(n, rnd, ops) {
  if (ops.includes('/') && n >= 6 && rnd() < 0.35) return { op: '/', v: n >= 40 && rnd() < 0.4 ? 3 : 2 }
  if (ops.includes('-')) return { op: '-', v: Math.max(2, Math.round(n * (0.3 + rnd() * 0.25))) }
  return null
}
const lerp = (a, b, k) => a + (b - a) * k

// Номер финала уровня: последний по теме, на прочих чередуется армия и финал темы.
function finalOf(T, i) {
  if (i === T.levels - 1 || i % 2) return T.final
  return 'army'
}

export function makeLevel(T, i, M) {
  const custom = T.custom && T.custom[i]
  if (T.mode === 'defend') return defendLevel(T, i, M, custom)
  if (T.mode === 'battle') return battleLevel(T, i, M, custom)
  return runLevel(T, i, M, custom)
}

// ---------- run ----------

// Структура уровня (что и где) по зерну и форме трассы; числа потом из плана.
function runSlots(T, i, len, rnd, shape) {
  const k = T.levels > 1 ? i / (T.levels - 1) : 0, slots = [], segs = []
  const G = T.gates, kinds = G.filter((g) => g === 'single' || g === 'moving'), obs = T.obstacles, bon = T.bonuses.filter((b) => b !== 'crate'), crate = T.bonuses.includes('crate')
  const pickObs = () => {
    if (!obs.length) return null
    if ((shape === 'bridge' || shape === 'cliff') && obs.includes('pit') && rnd() < 0.55) return 'pit'
    if (shape === 'canyon' && obs.includes('hammer') && rnd() < 0.45) return 'hammer'
    return obs[Math.floor(rnd() * obs.length)]
  }
  let j = 0, bonusUsed = new Set()
  for (let d = RUN.FIRST; d < len - 30; d += 13 + rnd() * 4, j++) {
    // Развилка: разделитель посреди дороги, в каждой полосе своё.
    if (shape === 'forks' && j % 3 === 1 && d + 30 < len - 30) {
      const sideItem = () => (rnd() < 0.5 ? { kind: 'enemies' } : obs.length && rnd() < 0.6 ? { kind: pickObs() } : crate ? { kind: 'crate' } : { kind: 'enemies' })
      segs.push({ kind: 'fork', d0: d - 3, d1: d + 25, div: 0.55 })
      const good = rnd() < 0.5 ? -1 : 1
      slots.push({ kind: 'single', d, side: good, lane: good }, { kind: 'single', d, side: -good, lane: -good, weak: true })
      const a = sideItem(), b = sideItem()
      slots.push({ ...a, d: d + 14, lane: -1 }, { ...b, d: d + 14, lane: 1 })
      d += 22
      continue
    }
    if (shape === 'canyon' && j % 4 === 2) segs.push({ kind: 'narrow', d0: d - 6, d1: d + 10, hw: 1.6 + rnd() * 0.3 })
    else if ((shape === 'road' || shape === 'cliff') && j % 6 === 4) segs.push({ kind: 'narrow', d0: d - 5, d1: d + 7, hw: 1.9 })
    const narrow = segs.some((s) => s.kind === 'narrow' && d >= s.d0 - 2 && d <= s.d1 + 2)
    const r = rnd()
    if (narrow) { slots.push({ kind: obs.includes('hammer') && r < 0.4 ? 'hammer' : 'enemies', d }); continue }
    if (j % 3 === 0) {
      const kind = kinds.length && r < 0.4 ? kinds[Math.floor(rnd() * kinds.length)] : 'gate'
      slots.push({ kind, d, side: rnd() < 0.5 ? -1 : 1 })
    } else if (j % 3 === 1) {
      const o = rnd() < 0.55 + 0.1 * k ? pickObs() : null
      slots.push(o ? { kind: o, d, side: rnd() < 0.5 ? -1 : 1 } : { kind: 'enemies', d })
    } else if (r < 0.4 + 0.15 * k) slots.push({ kind: 'enemies', d })
    else if (r < 0.7 && (bon.length || crate)) {
      const free = bon.filter((b) => !bonusUsed.has(b))
      const kind = free.length && (rnd() < 0.6 || !crate) ? free[Math.floor(rnd() * free.length)] : crate ? 'crate' : 'enemies'
      bonusUsed.add(kind)
      slots.push({ kind, d, side: rnd() < 0.5 ? -1 : 1, weapon: rnd() < 0.5 })
    } else slots.push({ kind: 'gate', d, side: rnd() < 0.5 ? -1 : 1 })
  }
  return { slots, segs }
}
// Свой уровень строкой: слова по порядку через 14 м.
function customSlots(c, len) {
  const slots = [], segs = []
  let d = RUN.FIRST, side = 1
  for (const it of c.items) {
    side = -side
    if (it.kind === 'narrow') { segs.push({ kind: 'narrow', d0: d - 4, d1: d + 12, hw: 1.7 }); continue }
    slots.push({ ...it, d, side, own: true, weapon: false })
    d += 14
  }
  return { slots, segs, len: Math.max(len, d + 26) }
}

function runLevel(T, i, M, custom) {
  const k = T.levels > 1 ? i / (T.levels - 1) : 0
  const shape = T.track.shapes[i % T.track.shapes.length]
  const rnd = rng(T.seed * 131 + i * 977 + 17)
  let len = T.track.len + 20 * i
  const st = custom ? customSlots(custom, len) : runSlots(T, i, len, rnd, shape)
  if (st.len) len = st.len
  const { slots, segs } = st
  const B = T.balance, ids = Object.keys(T.enemies), ops = T.gates.filter((g) => g.length === 1)
  const start = T.squad.start
  const growth = (5 + 3.5 * i + 0.8 * i * i) * B.growth
  const speed = RUN.SPEED * B.speed
  const edge = 0.4 + 0.1 * k
  const enemyTime = 0.35 + 0.25 * k, biteK = (0.1 + 0.08 * k) * B.enemies
  const r = (n) => M.formationRadius(n, RUN.SP)
  // Проход по плану с шагом ворот step: c бойцов, оружие w, командир hero; с build ещё и числа предметов.
  const walk = (step, build) => {
    const q = rng(T.seed * 31 + i * 7 + 3)
    let c = start, w = 0, hero = false, peak = c, lane = 0
    const items = []
    for (const s of slots) {
      const dps = squadDps(M, c, w, hero)
      const it = { ...s, planC: c, planDps: r2(dps) }
      // Развилка: план идёт полосой хороших ворот, предметы другой полосы только считаются.
      if (s.lane && s.kind === 'single' && !s.weak) lane = s.lane
      const c0 = c, w0 = w, hero0 = hero
      if (s.kind === 'gate') {
        const good = s.left ? (M.gate(c, s.left.op, s.left.v) >= M.gate(c, s.right.op, s.right.v) ? s.left : s.right) : goodGate(c, step, ops)
        if (!s.left) {
          // Первые ворота уровня обе хорошие (разной силы): ошибка в начале с пятью бойцами не губит забег.
          const first = !items.length && !slots.indexOf(s) || s === slots.find((x) => x.kind === 'gate')
          const other = first || q() < 0.3 ? goodGate(c, 1 + (step - 1) * 0.45, ops) : badGate(c, q, ops) || goodGate(c, 1 + (step - 1) * 0.4, ops)
          ;[it.left, it.right] = s.side < 0 ? [good, other] : [other, good]
        }
        c = M.gate(c, good.op, good.v)
      } else if (s.kind === 'single' || s.kind === 'moving') {
        const g = s.g || (s.weak ? goodGate(c, 1 + (step - 1) * 0.5, ops) : goodGate(c, s.kind === 'moving' ? step * 1.12 : step, ops))
        it.g = g
        if (!s.weak) c = M.gate(c, g.op, g.v)
        if (s.kind === 'moving') { it.amp = RUN.W / 2 - 1.3; it.period = 3.2 + q() * 1.4; it.phase = q() * 6.28 }
      } else if (s.kind === 'enemies') {
        const e = T.enemies[s.e || ids[Math.min(ids.length - 1, Math.floor(q() * Math.min(ids.length, 1 + i)))]]
        const hp = Math.max(0.5, r2(dps * enemyTime))
        if (s.n) it.count = s.n
        else {
          const under = Math.max(0, RUN.RANGE - r(c) - 0.6) / (speed + 2.2 * e.speed)
          const bite = Math.max(1, Math.round(c * biteK))
          it.count = Math.max(2, Math.round(Math.max(0, under * dps / hp - 0.75) + bite / e.power))
        }
        Object.assign(it, { e: e.id, hp, power: e.power, speed: 2.2 * e.speed })
        const shot = Math.max(0, Math.round(Math.max(0, RUN.RANGE - r(c) - 0.6) / (speed + it.speed) * dps / hp - 0.75))
        c = Math.max(1, c - Math.max(0, Math.round((it.count - shot) * e.power)))
      } else if (s.kind === 'crate') {
        const hp = Math.max(2, Math.round(dps * (0.9 + q() * 0.3)))
        it.hp = it.max = hp
        it.drop = s.weapon && w < M.weapons.length - 1 ? { kind: 'weapon' } : { kind: 'units', n: Math.max(3, Math.round(c * 0.3)) }
        if (it.drop.kind === 'weapon') w++; else c += it.drop.n
      } else if (s.kind === 'wall') {
        const hp = Math.max(3, Math.round(dps * (1.6 + q() * 0.6)))
        it.hp = it.max = hp
      } else if (s.kind === 'cannon') {
        it.n = Math.max(6, Math.round(c * 0.3 + 4)); c += it.n
      } else if (s.kind === 'hero') hero = true
      if (s.kind === 'saw' || s.kind === 'pit' || s.kind === 'hammer') c = Math.max(1, Math.round(c * 0.97))
      if (s.lane && s.lane !== lane) { c = c0; w = w0; hero = hero0 }
      peak = Math.max(peak, c)
      if (build) items.push(it)
    }
    return { c, w, hero, peak, items }
  }
  let step = 1.1, miss = Infinity
  for (let s = 1.1; s <= 6; s += 0.02) { const d = Math.abs(Math.log(walk(s).peak / (start * growth))); if (d < miss - 1e-9) { miss = d; step = s } }
  const plan = walk(step, true)
  const items = plan.items, c = plan.c, w = plan.w
  // Раскладка поперёк: стороны ворот, провалы и молоты на полосе, пилы ездят, завалы и ящики сбоку.
  const HW = RUN.W / 2
  let id = 1
  for (const it of items) {
    it.id = id++
    const lane = it.lane ? (it.lane < 0 ? [-HW, -0.55] : [0.55, HW]) : null
    const side = it.side || 1
    const half = (a) => (side < 0 ? [-HW, a - HW] : [HW - a, HW])
    if (it.kind === 'single') { it.x = lane ? (lane[0] + lane[1]) / 2 : side * HW / 2; it.w = lane ? lane[1] - lane[0] - 0.1 : HW - 0.15; if (it.lane) it.side = it.side || 1 }
    if (it.kind === 'saw') { it.amp = HW - 0.9; it.period = 2.6 + (it.id % 3) * 0.5; it.phase = it.id * 1.7; it.x = 0 }
    if (it.kind === 'pit') {
      // Мост: провал в настиле сбоку или посередине (пройти краем), обрыв: у края.
      const a = 2.4 + (it.id % 3) * 0.4
      ;[it.a, it.b] = lane || (shape === 'bridge' && it.id % 3 === 0 ? [-1.1, 1.1] : half(a))
      it.len = 3.2
    }
    if (it.kind === 'hammer') { [it.a, it.b] = lane || half(2.6); it.period = 1.9 + (it.id % 3) * 0.3; it.phase = (it.id * 0.37) % 1 }
    if (it.kind === 'wall') [it.a, it.b] = lane || half(HW)
    if (it.kind === 'crate') { it.x = lane ? (lane[0] + lane[1]) / 2 : side * HW / 2; it.w = 1.5 }
    if (it.kind === 'cannon' || it.kind === 'shield' || it.kind === 'hero') it.x = lane ? (lane[0] + lane[1]) / 2 : side * (HW - 1.2)
    if (it.kind === 'enemies') it.x = lane ? (lane[0] + lane[1]) / 2 : 0
    if (lane) it.region = lane
  }
  // Финал: армия, крепость или великан под ожидаемый отряд c на долю edge от плана.
  // Цель hold: в конце дороги рубеж (stand), отряд держит несколько натисков врага.
  const kind = T.goal.type === 'hold' && (i === T.levels - 1 || i % 2) ? 'stand' : custom && custom.final ? custom.final : finalOf(T, i)
  const D = squadDps(M, c, w, plan.hero), E = edge
  const bossTime = (8 + 4 * k) * T.balance.boss
  const fin = { kind, d: len, id: id++ }
  const eid = ids[ids.length - 1]
  let after
  if (kind === 'army') {
    const e = T.enemies[eid], hp = Math.max(0.5, r2(D * enemyTime))
    const ap = Math.max(0, RUN.RANGE - r(c) - 0.6) / (speed + 2.4)
    const shot = Math.max(0, ap * D / hp - 0.75)
    fin.count = custom && custom.finalN ? custom.finalN : Math.max(6, Math.round((c * E / e.power + shot) * T.balance.boss))
    Object.assign(fin, { e: eid, hp, power: e.power, speed: 2.4 * e.speed })
    after = c - Math.max(0, fin.count - shot) * e.power
  } else if (kind === 'giant') {
    const ap = Math.max(0, RUN.RANGE - 7) / speed + Math.max(0, 7 - r(c) - 1.4) / 1.4
    fin.hp = fin.max = custom && custom.finalN ? custom.finalN : M.balance.hp(D, bossTime)
    fin.kill = r2(c * E * E / Math.max(1, bossTime - E * ap))
    fin.speed = 1.4
    after = c - fin.kill * bossTime
  } else if (kind === 'stand') {
    // Натиски: отряд стоит у рубежа и стреляет; каждая пачка бежит 22 м под огнём и откусывает долю c·edge.
    const e = T.enemies[eid], hp = Math.max(0.5, r2(D * enemyTime)), n = 3 + Math.min(2, Math.floor(i / 3))
    const shot = Math.max(0, (22 - r(c) - 1.5) / (2.2 * e.speed) * D / hp * 0.8)
    fin.waves = Array.from({ length: n }, (_, j) => ({ n: Math.max(3, Math.round((c * E / n / e.power + shot) * T.balance.boss * (0.85 + 0.1 * j))), e: eid, at: j * 6 }))
    Object.assign(fin, { e: eid, hp, power: e.power, speed: 2.2 * e.speed, count: fin.waves.reduce((a, x) => a + x.n, 0) })
    after = c * (1 - E)
  } else {
    fin.hp = fin.max = custom && custom.finalN ? custom.finalN : M.balance.hp(D, bossTime * 1.1)
    fin.fire = r2(c * E * E / (bossTime * 1.1))
    after = c - fin.fire * bossTime * 1.1
  }
  const keep = T.goal.type === 'keep' ? Math.max(3, Math.min(T.goal.count || 1e9, Math.round(Math.max(3, after) * 0.3))) : 0
  return {
    mode: 'run', i, shape, len, hw: HW, speed, start, items, segs, final: fin, keep,
    plan: { squad: c, peak: plan.peak, weapon: w, hero: plan.hero, dps: r2(D), step: r2(step), after: Math.round(after), edge: E },
  }
}

// Полуширина и разделитель дороги на расстоянии d: { lo, hi } области, где стоит центр отряда x.
export function regionAt(lv, d, x) {
  let hw = lv.hw, div = 0
  for (const s of lv.segs) {
    if (d < s.d0 || d > s.d1) continue
    if (s.kind === 'narrow') hw = Math.min(hw, s.hw)
    if (s.kind === 'fork') div = s.div
  }
  if (div) return x < 0 ? { lo: -hw, hi: -div, fork: -1 } : { lo: div, hi: hw, fork: 1 }
  return { lo: -hw, hi: hw, fork: 0 }
}

// ---------- defend ----------

function defendLevel(T, i, M, custom) {
  const k = T.levels > 1 ? i / (T.levels - 1) : 0, B = T.balance
  const rnd = rng(T.seed * 173 + i * 613 + 5)
  const ids = Object.keys(T.enemies)
  const garrison = Math.round(24 + 6 * i)
  let waves = []
  const gates = []
  const ops = T.gates.filter((g) => g.length === 1)
  if (custom) {
    // Пара a|b: левая и правая полоса одного ряда; одиночные ворота по полосам по кругу.
    let row = 0, lane = 0
    for (const it of custom.items) {
      if (it.kind === 'wave') waves.push({ total: it.n, mix: { [it.e]: 1 } })
      else if (it.kind === 'gate') { const d = DEF.ROWS[row++ % 3]; gates.push({ lane: 0, d, g: it.left }, { lane: 2, d, g: it.right }) }
      else if (it.kind === 'single') { gates.push({ lane: lane % 3, d: DEF.ROWS[row++ % 3], g: it.g }); lane++ }
    }
  } else {
    const n = 3 + Math.min(2, Math.floor(i * 0.5))
    for (let w = 0; w < n; w++) {
      const total = Math.round((18 + 10 * w) * (1 + 0.3 * i) * B.enemies)
      const mix = { [ids[0]]: 1 }
      if (ids[1] && w >= 1) mix[ids[1]] = 0.25 + 0.1 * w
      if (ids[2] && w >= 2) mix[ids[2]] = 0.2
      waves.push({ total, mix })
    }
    // Ворота на поле по полосам: в ряду хорошие и плохие; с уровнем рядов больше и числа крупнее.
    // Пачки потока мелкие (1-3 бойца): плохие ворота делят или отнимают немного, «+» тоже невелик. Плохие по одной на
    // полосу, хорошие в разных полосах.
    const rows = DEF.ROWS.slice(0, 1 + Math.min(2, Math.floor(i / 2) + (i > 0 ? 1 : 0)))
    const off = Math.floor(rnd() * 3)
    for (const [j, d] of rows.entries()) {
      const good = ops.includes('x') && (j === 0 || rnd() < 0.5) ? { op: 'x', v: 2 } : { op: '+', v: 1 + Math.floor(i / 3) + (j > 1 ? 1 : 0) }
      const bad = ops.includes('/') && rnd() < 0.5 ? { op: '/', v: 2 } : ops.includes('-') ? { op: '-', v: 1 + Math.floor(i / 4) } : ops.includes('/') ? { op: '/', v: 2 } : null
      const lg = (off + j) % 3, lb = (off + j + 1) % 3
      gates.push({ lane: lg, d, g: good })
      if (bad) gates.push({ lane: lb, d, g: bad })
    }
  }
  // Пачки волн: по 5-12 бойцов в случайной полосе, выходят за dur секунд.
  waves = waves.map((w) => {
    const list = [], kinds = Object.entries(w.mix), sum = kinds.reduce((a, x) => a + x[1], 0)
    let left = w.total, t = 0
    const dur = 6 + Math.min(9, w.total / 8)
    while (left > 0) {
      let roll = rnd() * sum, e = kinds[0][0]
      for (const [id, wt] of kinds) { if ((roll -= wt) <= 0) { e = id; break } }
      const n = Math.min(left, 5 + Math.floor(rnd() * (6 + i)))
      list.push({ at: r2(t), lane: Math.floor(rnd() * 3), e, n })
      left -= n; t += dur * n / w.total
    }
    return { total: w.total, dur, packs: list }
  })
  // Финал (последняя волна): великан по средней полосе, армия по всем трём или крепость, из которой идут волны.
  const kind = custom && custom.final ? custom.final : T.goal.type === 'fortress' ? 'fortress' : i === T.levels - 1 ? T.final : i % 2 ? T.final : null
  const flow = DEF.RATE * 2 // ожидаемый поток своих в секунду с воротами
  let fin = null
  if (kind === 'giant') fin = { kind, hp: custom && custom.finalN ? custom.finalN : Math.round(flow * (14 + 6 * k) * T.balance.boss), speed: 0.9, hit: 2, lane: 1 }
  else if (kind === 'army') fin = { kind, n: custom && custom.finalN ? custom.finalN : Math.round((24 + 16 * k) * (1 + 0.2 * i) * T.balance.boss), e: ids[ids.length - 1] }
  else if (kind === 'fortress') fin = { kind, hp: custom && custom.finalN ? custom.finalN : Math.round(flow * (16 + 6 * k) * (1 + 0.15 * i) * T.balance.boss) }
  const keep = T.goal.type === 'keep' ? Math.max(3, Math.min(T.goal.count || 1e9, Math.round(garrison * 0.35))) : 0
  return {
    mode: 'defend', i, hw: DEF.HW, len: DEF.LEN, lanes: DEF.LANES, garrison, waves, gates, final: fin, keep, gap: 4, cap: 120 + 15 * i,
    rate: DEF.RATE, costs: { gate: 10, cannon: 16 }, growK: 1.5, maxGates: 4, maxCannons: 3, shape: T.track.shapes[i % T.track.shapes.length],
  }
}

// ---------- battle ----------

function battleLevel(T, i, M, custom) {
  const k = T.levels > 1 ? i / (T.levels - 1) : 0, B = T.balance
  const rnd = rng(T.seed * 211 + i * 389 + 11)
  const ids = Object.keys(T.enemies)
  const ours = Math.round(T.squad.start * (1 + 0.25 * i))
  const lanes = [0, -4.6, 4.6, -2.3, 2.3]
  let regs = [], reinf = []
  if (custom) {
    let j = 0
    for (const it of custom.items) {
      if (it.kind === 'regiment') { regs.push({ e: it.e, n: it.n, x: lanes[j % 3], d: 32 + 3 * (j % 3), at: 2 + 6 * j }); j++ }
      if (it.kind === 'reinforce') reinf.push({ side: 'ours', n: it.n, at: 18 * (reinf.length + 1) })
    }
  } else {
    const R = 2 + (i >= 1 ? 1 : 0) + (i >= 4 ? 1 : 0)
    const total = ours * (1.05 + 0.06 * i) * B.enemies
    const wts = Array.from({ length: R }, () => 0.7 + rnd() * 0.6), sw = wts.reduce((a, b) => a + b, 0)
    for (let j = 0; j < R; j++) {
      const e = T.enemies[ids[j % ids.length]]
      regs.push({ e: e.id, n: Math.max(6, Math.round(total * wts[j] / sw / e.power)), x: lanes[j], d: 32 + 3 * (j % 3) + (j >= 3 ? 4 : 0), at: 2 + 7 * j + rnd() * 2 })
    }
    reinf.push({ side: 'ours', n: Math.round(ours * 0.35), at: 22 })
    if (i >= 2 || T.goal.type === 'hold') reinf.push({ side: 'ours', n: Math.round(ours * 0.3), at: 44 })
    // Удержание: свои подходят и дальше, раз в 22 с.
    if (T.goal.type === 'hold') for (let at = 66; at < (T.goal.time || 75) + 5 * i - 8; at += 22) reinf.push({ side: 'ours', n: Math.round(ours * 0.3), at })
    if (i >= 2) reinf.push({ side: 'foe', n: Math.round(ours * 0.3), at: 30, e: ids[0] })
  }
  for (const [j, r] of regs.entries()) { r.id = j + 1; r.speed = 1.5 * T.enemies[r.e].speed; r.power = T.enemies[r.e].power }
  const kind = custom && custom.final ? custom.final : T.goal.type === 'fortress' ? 'fortress' : i === T.levels - 1 ? T.final : i % 2 ? T.final : 'army'
  const D = squadDps(M, ours * 0.6, 1, false)
  const bossTime = (9 + 4 * k) * T.balance.boss
  let fin
  if (kind === 'giant') fin = { kind, hp: custom && custom.finalN ? custom.finalN : M.balance.hp(D, bossTime), kill: r2(ours * 0.6 * 0.25 / bossTime), speed: 1.3, d: BAT.LEN + 4 }
  else if (kind === 'fortress') fin = { kind, hp: custom && custom.finalN ? custom.finalN : M.balance.hp(D, bossTime * 1.2), fire: r2(ours * 0.6 * 0.2 / (bossTime * 1.2)), d: BAT.LEN + 8 }
  else fin = { kind: 'army', n: custom && custom.finalN ? custom.finalN : Math.round(ours * 0.45 * B.boss), e: ids[ids.length - 1], d: BAT.LEN + 4 }
  const hold = T.goal.type === 'hold' ? (T.goal.time || 75) + 5 * i : 0
  const keep = T.goal.type === 'keep' ? Math.max(3, Math.min(T.goal.count || 1e9, Math.round(ours * 0.15))) : 0
  return { mode: 'battle', i, hw: BAT.HW, len: BAT.LEN, ours, regs, reinf, final: fin, hold, keep, line: Math.round(30 + 8 * i), shape: T.track.shapes[i % T.track.shapes.length] }
}

export { clamp, lerp, r2 }
