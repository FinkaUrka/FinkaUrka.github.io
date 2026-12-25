/*
 * golem-kit@1/foley.js: шаги и перезарядка по параметрам, без звона (24.11.2026).
 *
 * Обычный скрипт после golem-kit.js: кладёт в Golem.sound
 *   steps({ floor, shoe, weight, pace, vol, seed }) шаги: пол, обувь, вес и темп свои у каждой игры;
 *   reload(kind, { time, n, had, weight, vol, pan }) перезарядка частями по ходу её времени;
 *   foley: синтез в числа для тестов и своих звуков (render, step, cues, FLOORS, SHOES, KINDS).
 * Как принятый Димой звук Last Beacon (плацдарм/игра/js/snd, 23.11): каждый звук собран из слоёв шума
 * через фильтры, глухого удара низа и россыпи коротких щелчков, чистым счётом в массив (работает и в node).
 * Звона нет: ни чистых тонов с хвостом, ни «пинга», ни квадратных волн; металл слышен глухим стуком из
 * шума в полосе. Шаги: каблук, носок, шорох подошвы, ответ пола, крошка покрытия; левая и правая нога
 * разные, у каждого шага свой вариант. Перезарядка: части (магазин вынут, вставлен, затвор, патрон за
 * патроном) ложатся на свои доли времени перезарядки, как у стволов Last Beacon и Xeno Purge.
 * Свой звук у каждой игры: пол, обувь и вес меняют слои, а зерно по адресу страницы (seed) даёт игре
 * свои варианты. Громкость идёт через «Звук» меню набора (Golem.sound.volume), до первого касания тихо.
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  const SND = G.sound || (G.sound = {})
  if (SND.foley && SND.steps) return
  const SR = 32000
  const TAU = Math.PI * 2
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

  // ---------- синтез в числа ----------

  function rng(seed) {
    let a = (seed >>> 0) || 1
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
  // Полотно: длина в секундах, зерно варианта. r(a, b) случайное число, j(x, k) x с разбросом ±k.
  function canvas(len, seed) {
    const rnd = rng(seed), n = Math.max(8, Math.round(len * SR))
    return { n, out: new Float32Array(n), rnd, r: (a, b) => a + (b - a) * rnd(), j: (x, k) => x * (1 + (rnd() * 2 - 1) * (k == null ? 0.06 : k)) }
  }
  // Частота: число или [от, до] по показательной кривой.
  const at = (f, u) => (typeof f === 'number' ? f : f[0] * Math.pow(f[1] / f[0], u))
  const dec = (a, k) => (t, d) => (t < a ? t / a : Math.exp((-6.9 * k * (t - a)) / Math.max(1e-4, d - a)))
  const hold = (a, r) => (t, d) => Math.max(0, Math.min(1, t / a, (d - t) / r))
  // Фильтр с переменной частотой (state variable): lp, bp, hp.
  function svf() {
    let i1 = 0, i2 = 0, a1 = 0, a2 = 0, a3 = 0, k = 1, bg = 1
    return {
      set(f, q) { const g = Math.tan((Math.PI * clamp(f, 20, SR * 0.45)) / SR); k = 1 / q; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; bg = 1 / Math.sqrt(q) },
      run(x, type) {
        const v3 = x - i2, v1 = a1 * i1 + a2 * v3, v2 = i2 + a2 * i1 + a3 * v3
        i1 = 2 * v1 - i1; i2 = 2 * v2 - i2
        return type === 'lp' ? v2 : type === 'bp' ? v1 * bg : x - k * v1 - v2
      },
    }
  }
  const span = (R, t, d) => { const i0 = Math.max(0, Math.round(t * SR)); return [i0, Math.max(0, Math.min(Math.round(d * SR), R.n - i0))] }
  // Шум через фильтр: col 'w' белый, 'p' розовый, 'b' бурый; f число или [от, до].
  function noise(R, o) {
    const [i0, n] = span(R, o.t || 0, o.d)
    if (!n) return
    const v = num(o.v, 1), type = o.type === undefined ? 'bp' : o.type, f = o.f || 1000, q = o.q || 0.8, e = o.e || dec(0.002, 1)
    const F = type ? svf() : null
    let b0 = 0, b1 = 0, b2 = 0, br = 0
    const gen = o.col === 'p' ? () => { const w = R.rnd() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; return (b0 + b1 + b2 + w * 0.1848) * 0.25 }
      : o.col === 'b' ? () => { br = (br + 0.02 * (R.rnd() * 2 - 1)) / 1.02; return br * 3.5 } : () => R.rnd() * 2 - 1
    if (F) F.set(at(f, 0), q)
    const d = n / SR
    for (let i = 0; i < n; i++) {
      if (F && typeof f !== 'number' && (i & 15) === 0) F.set(at(f, i / n), q)
      const x = F ? F.run(gen(), type) : gen()
      R.out[i0 + i] += x * v * e(i / SR, d)
    }
  }
  // Глухой удар низа: синус с быстрым падением высоты, короткий (до 0.06 с) и с насыщением: «тук», не тон.
  function sub(R, o) {
    const [i0, n] = span(R, o.t || 0, Math.min(0.08, o.d))
    if (!n) return
    const v = num(o.v, 1), f = o.f || [120, 50], drive = o.drive || 0, dn = drive ? Math.tanh(drive) : 1, e = o.e || dec(0.003, 1), d = n / SR
    let ph = 0
    for (let i = 0; i < n; i++) {
      ph += (TAU * at(f, i / n)) / SR
      const s = drive ? Math.tanh(Math.sin(ph) * drive) / dn : Math.sin(ph)
      R.out[i0 + i] += s * v * e(i / SR, d)
    }
  }
  // Россыпь коротких щелчков (крошка, гравий, трава, капли, гильзы): у каждого щелчка дрожь фазы, это шум, а не тон.
  function grains(R, o) {
    const d = o.d, rate = o.rate || 30, gd = o.gd || 0.008, f = o.f || [2000, 5000], jit = o.jit == null ? 2.5 : o.jit, v = num(o.v, 1)
    const kd = Math.exp(-5 / (gd * SR))
    let tt = R.rnd() / rate
    while (tt < d) {
      const fr = f[0] * Math.pow(f[1] / f[0], R.rnd())
      const [i0, n] = span(R, (o.t || 0) + tt, gd)
      let ph = R.rnd() * TAU, a = v * (0.5 + 0.5 * R.rnd()) * (o.e ? o.e(tt, d) : 1)
      const w = (TAU * fr) / SR
      for (let i = 0; i < n; i++) { ph += w + jit * (R.rnd() - 0.5); R.out[i0 + i] += Math.sin(ph) * a * (i < 6 ? i / 6 : 1); a *= kd }
      tt += -Math.log(1 - R.rnd() * 0.999) / rate
    }
  }
  // Пик к уровню и короткие скаты по краям (без щелчка на стыке).
  function norm(R, peak) {
    let m = 0
    for (let i = 0; i < R.n; i++) { const a = Math.abs(R.out[i]); if (a > m) m = a }
    const k = m > 1e-6 ? (peak || 0.9) / m : 0, fi = Math.min(16, R.n >> 2), fo = Math.min(Math.round(0.006 * SR), R.n >> 1)
    for (let i = 0; i < R.n; i++) R.out[i] *= k * Math.min(1, (i + 1) / fi, (R.n - i) / fo)
    return R.out
  }

  // ---------- детали звуков (Last Beacon snd/kit.js) ----------

  // Щелчок защёлки: сухой верх и короткая широкая полоса шума у частоты детали (около 20 мс).
  const tick = (R, t, f, v = 1) => { noise(R, { t, d: 0.005, v: v * 0.8, type: 'hp', f: f * 1.3 }); noise(R, { t, d: 0.02, v: v * 0.5, f: R.j(f, 0.1), q: 1.3, e: dec(0.0008, 1.4) }) }
  // Удар детали о деталь: низ, глухой корпус, короткий стук.
  const clack = (R, t, f, v = 1) => { sub(R, { t, d: 0.05, v: v * 0.9, f: [f, f * 0.55] }); noise(R, { t, d: 0.035, v: v * 0.6, type: 'lp', f: [1800, 500] }); noise(R, { t, d: 0.03, v: v * 0.3, f: R.j(f * 5.3, 0.08), q: 1.6, e: dec(0.001, 1.3) }) }
  // Глухой стук по металлу вместо звона: полоса шума у частоты корпуса, без тона и без хвоста.
  const knock = (R, t, f, v = 1, d = 0.05) => { noise(R, { t, d, v, f: [f * 1.15, f * 0.85], q: 1.8, e: dec(0.001, 1.2) }); noise(R, { t, d: d * 0.8, v: v * 0.6, type: 'lp', f: [f * 1.5, f * 0.5] }) }
  // Ход металла по металлу, дерева по дереву: шум в полосе, полоса едет.
  const slide = (R, t, d, f0, f1, v = 1, q = 2) => noise(R, { t, d, v, f: [f0, f1], q, e: hold(d * 0.25, d * 0.5) })

  // ---------- шаги ----------

  // Пол: heel удар низа (Гц, сила), body корпус шагом (верх среза), hollow ответ настила (полоса шума: палуба,
  // доски), click подошва о покрытие, scuff шорох, grit крошка (щелчков в секунду, полоса, сила, длина), wet вода.
  const FLOORS = {
    metal: { heel: [95, 0.6], body: [560, 0.9], hollow: [250, 1.6, 0.6], click: [1250, 0.32], scuff: [[2200, 1100], 0.16], grit: [160, [1500, 5000], 0.07, 0.06] },
    concrete: { heel: [80, 0.55], body: [700, 0.9], click: [1800, 0.3], scuff: [[2600, 1300], 0.22], grit: [200, [2000, 6000], 0.1, 0.06] },
    wood: { heel: [110, 0.6], body: [520, 0.85], hollow: [170, 1.4, 0.7], click: [900, 0.25], scuff: [[1800, 900], 0.12], grit: [90, [1200, 3500], 0.05, 0.05] },
    tile: { heel: [90, 0.45], body: [1100, 0.7], hollow: [600, 2, 0.3], click: [2600, 0.45], scuff: [[3000, 1600], 0.14], grit: [120, [2500, 6500], 0.05, 0.04] },
    dirt: { heel: [70, 0.5], body: [420, 0.9], scuff: [[1500, 700], 0.25], grit: [260, [700, 2600], 0.18, 0.08] },
    grass: { heel: [60, 0.35], body: [380, 0.6], scuff: [[3500, 1800], 0.35, 0.12], grit: [320, [1500, 6000], 0.22, 0.1] },
    gravel: { heel: [65, 0.45], body: [500, 0.7], scuff: [[2200, 1000], 0.2], grit: [420, [700, 4500], 0.45, 0.12] },
    sand: { heel: [55, 0.3], body: [350, 0.6], scuff: [[1800, 600], 0.35, 0.14], grit: [500, [2500, 7000], 0.12, 0.12] },
    snow: { heel: [50, 0.3], body: [300, 0.5], scuff: [[900, 500], 0.3, 0.1], grit: [380, [500, 2000], 0.5, 0.13] },
    water: { heel: [50, 0.25], body: [400, 0.4], scuff: [[1200, 600], 0.1], grit: [220, [2000, 6000], 0.2, 0.15], wet: 1 },
  }
  const FLOOR_ALIAS = { deck: 'metal', steel: 'metal', stone: 'concrete', asphalt: 'concrete', street: 'concrete', plank: 'wood', boards: 'wood', mud: 'dirt', earth: 'dirt', leaves: 'grass', forest: 'grass', ice: 'tile', marble: 'tile' }
  // Обувь: множители слоёв пола. claw когти и подушечки, hoof копыто.
  const SHOES = {
    boot: {},
    sneaker: { click: [0.8, 0.35], heel: [1, 0.8], scuff: 1.3 },
    bare: { click: null, heel: [1.2, 0.6], body: 0.7, scuff: 0.4, slap: 0.5 },
    heel: { click: [1.6, 1.6], heel: [1.1, 0.5], toe: 1.6 },
    claw: { click: null, heel: [1.3, 0.5], body: 0.8, nails: 0.4 },
    hoof: { heel: [1.4, 1.4], click: [0.6, 1.5], toe: 0.3 },
  }
  const floorOf = (f) => (FLOORS[f] ? f : FLOOR_ALIAS[f] || 'concrete')
  const shoeOf = (s) => (SHOES[s] ? s : s === 'paw' ? 'claw' : s === 'shoe' ? 'sneaker' : 'boot')

  // Числа одного шага: пол, обувь, вес (0.4 лёгкий .. 2.5 тяжёлый), бег, нога (1 правая чуть ниже), вариант.
  function stepParams(o, foot, run, variant) {
    const F = FLOORS[floorOf(o.floor)], S = SHOES[shoeOf(o.shoe)], k = clamp(num(o.weight, 1), 0.4, 2.5)
    const R = rng(hash([o.seed, o.floor, o.shoe, k, foot, run, variant].join('|')))
    const j = (x, a) => x * (1 + (R() * 2 - 1) * a)
    const low = foot ? 0.93 : 1
    const heel = F.heel, sh = S.heel || [1, 1]
    const p = {
      floor: floorOf(o.floor), shoe: shoeOf(o.shoe), weight: k, run: !!run, foot,
      heel: { f: j(heel[0] * sh[0] * low / Math.sqrt(k), 0.08), v: heel[1] * sh[1] * Math.pow(k, 0.7) * (run ? 1.25 : 1) },
      body: { top: j(F.body[0] * low * (S.body || 1) / Math.pow(k, 0.3), 0.1), v: F.body[1] },
      hollow: F.hollow ? { f: j(F.hollow[0] * low, 0.1), q: F.hollow[1], v: F.hollow[2] * Math.min(1.4, k) } : null,
      click: null,
      scuff: { f: [j(F.scuff[0][0], 0.15), j(F.scuff[0][1], 0.15)], v: F.scuff[1] * (S.scuff || 1) * (0.7 + 0.3 * k) * (run ? 1.3 : 1), d: (F.scuff[2] || 0.07) * (run ? 1.3 : 1) },
      grit: F.grit ? { rate: j(F.grit[0], 0.2), f: F.grit[1], v: F.grit[2] * (0.8 + 0.2 * k) * (run ? 1.2 : 1), d: F.grit[3] } : null,
      toe: (run ? 0.012 + R() * 0.013 : 0.045 + R() * 0.025) * (S.toe || 1),
      slap: S.slap || 0, nails: S.nails || 0, wet: F.wet ? 1 : 0, gear: run && shoeOf(o.shoe) === 'boot' ? 0.15 : 0,
      len: 0.2 * (0.9 + 0.1 * k) + (F.wet ? 0.1 : 0),
    }
    const c = S.click === null ? null : F.click
    if (c) { const m = S.click || [1, 1]; p.click = { f: j(c[0] * m[0] * low, 0.15), v: c[1] * m[1] } }
    return p
  }
  // Шаг по числам: каблук, носок, корпус, ответ пола, подошва, шорох, крошка, вода, снаряжение на бегу.
  function stepRender(p, seed) {
    const R = canvas(p.len, seed)
    const h = p.heel
    sub(R, { d: 0.055, v: h.v, f: [h.f, h.f * 0.6], drive: 1.5 })
    noise(R, { d: 0.07, v: p.body.v, type: 'lp', f: [p.body.top, 160], e: dec(0.0015, 1.1) })
    if (p.hollow) noise(R, { d: 0.06, v: p.hollow.v, f: p.hollow.f, q: p.hollow.q, e: dec(0.002, 1.2) })
    if (p.click) { noise(R, { d: 0.004, v: 0.35 * p.click.v / 0.32, type: 'hp', f: 2500 }); noise(R, { d: 0.016, v: p.click.v, f: p.click.f, q: 1.2, e: dec(0.0008, 1.3) }) }
    if (p.slap) noise(R, { d: 0.03, v: p.slap, type: 'lp', f: [1400, 300], e: dec(0.001, 1) })
    if (p.nails) grains(R, { t: 0.002, d: 0.03, v: p.nails, rate: 140, gd: 0.003, f: [2500, 5000], jit: 3 })
    sub(R, { t: p.toe, d: 0.04, v: h.v * 0.55, f: [h.f * 1.3, h.f * 0.8] })
    noise(R, { t: p.toe, d: 0.05, v: p.body.v * 0.5, type: 'lp', f: [p.body.top * 1.4, 200] })
    noise(R, { t: p.toe * 0.5, d: p.scuff.d, v: p.scuff.v, f: p.scuff.f, q: 0.9, e: hold(0.008, p.scuff.d * 0.6) })
    if (p.grit) grains(R, { t: 0.004, d: p.grit.d, v: p.grit.v, rate: p.grit.rate, gd: 0.002, f: p.grit.f, jit: 3 })
    if (p.wet) { noise(R, { t: 0.01, d: 0.16, v: 0.8, f: [700, 2600], q: 1.1, e: hold(0.015, 0.12) }); noise(R, { t: 0.04, d: 0.18, v: 0.5, col: 'b', type: 'lp', f: [500, 180], e: dec(0.02, 1) }) }
    if (p.gear) noise(R, { t: R.r(0.03, 0.05), d: 0.05, v: p.gear, f: R.r(500, 800), q: 1.2, e: dec(0.003, 1) })
    return norm(R, 0.9)
  }

  // ---------- части перезарядки ----------

  // h: высота по весу ствола (тяжёлый ниже). Каждая часть короткая: щелчок, стук, ход, шорох.
  const PARTS = {
    magOut: (R, h) => { tick(R, 0, 3200 * h, 0.8); slide(R, 0.012, 0.09, 1500 * h, 700 * h, 0.5); tick(R, 0.1, 1900 * h, 0.3) },
    magIn: (R, h) => { slide(R, 0, 0.06, 800 * h, 1800 * h, 0.4); clack(R, 0.06, 190 * h, 1); tick(R, 0.066, 2600 * h, 0.6) },
    seat: (R, h) => { noise(R, { d: 0.03, v: 0.7, type: 'lp', f: [1200 * h, 300], e: dec(0.001, 1) }); clack(R, 0.004, 210 * h, 0.5) },
    rackBack: (R, h) => { slide(R, 0, 0.07, 2600 * h, 1200 * h, 0.8, 3); tick(R, 0, 2900 * h, 0.4); tick(R, 0.062, 3600 * h, 0.6) },
    rackFwd: (R, h) => { clack(R, 0, 240 * h, 1); tick(R, 0.002, 4200 * h, 0.8); knock(R, 0.004, 1300 * h, 0.25, 0.04) },
    shellIn: (R, h) => { slide(R, 0, 0.05, 800 * h, 1500 * h, 0.4); clack(R, 0.04, 170 * h, 1); tick(R, 0.046, 2300 * h, 0.7) },
    pumpBack: (R, h) => { noise(R, { d: 0.085, v: 0.9, f: [1500 * h, 800 * h], q: 1.8, e: hold(0.01, 0.04) }); clack(R, 0.07, 130 * h, 1) },
    pumpFwd: (R, h) => { noise(R, { d: 0.06, v: 0.8, f: [900 * h, 1700 * h], q: 1.8, e: hold(0.01, 0.03) }); clack(R, 0.05, 160 * h, 1.1); tick(R, 0.056, 3000 * h, 0.7) },
    latch: (R, h) => { tick(R, 0, 2900 * h, 1); sub(R, { d: 0.03, v: 0.4, f: [210 * h, 120 * h] }) },
    cellOut: (R, h) => { slide(R, 0, 0.2, 900 * h, 400 * h, 0.6); noise(R, { t: 0.02, d: 0.22, v: 0.3, type: 'hp', f: 3000, e: dec(0.01, 1) }) },
    cellIn: (R, h) => { slide(R, 0, 0.08, 500 * h, 1200 * h, 0.5); clack(R, 0.08, 150 * h, 1); tick(R, 0.085, 2400 * h, 0.5) },
    // Заряд: шум в узкой полосе едет вверх и густеет россыпью, без тона.
    charge: (R, h) => { noise(R, { d: 0.3, v: 0.7, f: [300 * h, 2400 * h], q: 3, e: (t, d) => Math.min(1, t / d * 1.3, (d - t) / 0.03) }); grains(R, { t: 0.05, d: 0.25, v: 0.12, rate: 90, gd: 0.004, f: [1500, 5000], e: (t, d) => t / d }) },
    boltUp: (R, h) => { tick(R, 0, 2600 * h, 0.8); clack(R, 0.01, 260 * h, 0.4) },
    boltBack: (R, h) => { slide(R, 0, 0.08, 2400 * h, 1100 * h, 0.8, 2.5); tick(R, 0.075, 3000 * h, 0.5) },
    roundIn: (R, h) => { slide(R, 0, 0.03, 900 * h, 1600 * h, 0.35); tick(R, 0.03, 2200 * h, 0.7); clack(R, 0.03, 260 * h, 0.45) },
    boltFwd: (R, h) => { slide(R, 0, 0.07, 1100 * h, 2400 * h, 0.7, 2.5); clack(R, 0.065, 200 * h, 0.9) },
    boltDown: (R, h) => { clack(R, 0, 180 * h, 0.8); tick(R, 0.004, 3000 * h, 0.7) },
    open: (R, h) => { tick(R, 0, 3000 * h, 0.8); slide(R, 0.01, 0.05, 1800 * h, 900 * h, 0.5) },
    eject: (R, h) => { grains(R, { d: 0.12, v: 0.5, rate: 70, gd: 0.004, f: [2000, 6000], jit: 3, e: (t, d) => 1 - t / d }); knock(R, 0.03, 900 * h, 0.3, 0.03) },
    close: (R, h) => { clack(R, 0, 220 * h, 1); tick(R, 0.003, 3500 * h, 0.7) },
    powder: (R, h) => { noise(R, { d: 0.32, v: 0.5, f: [3000, 5000], q: 0.8, e: hold(0.04, 0.12) }); grains(R, { d: 0.3, v: 0.12, rate: 260, gd: 0.002, f: [3000, 8000], jit: 3 }) },
    ball: (R, h) => { slide(R, 0, 0.04, 700 * h, 1200 * h, 0.3); knock(R, 0.04, 700 * h, 0.6, 0.04) },
    ramrod: (R, h) => { slide(R, 0, 0.12, 1200 * h, 500 * h, 0.6, 2); knock(R, 0.12, 400 * h, 0.7, 0.05) },
    rodOut: (R, h) => slide(R, 0, 0.15, 600 * h, 1400 * h, 0.5, 2),
    cock: (R, h) => { tick(R, 0, 2200 * h, 0.9); clack(R, 0.03, 160 * h, 0.7) },
    arrowOut: (R, h) => { slide(R, 0, 0.12, 2500 * h, 1200 * h, 0.5, 1.2); noise(R, { t: 0.02, d: 0.1, v: 0.25, type: 'lp', f: [900, 300], e: dec(0.01, 1) }) },
    nock: (R, h) => { tick(R, 0, 1800 * h, 0.6); noise(R, { d: 0.02, v: 0.3, type: 'lp', f: [1500, 400] }) },
    string: (R, h) => noise(R, { d: 0.07, v: 0.4, type: 'lp', f: [900 * h, 300], e: dec(0.004, 1) }),
  }
  const LEN = { cellOut: 0.26, charge: 0.32, powder: 0.34, ramrod: 0.2, rodOut: 0.17, eject: 0.16 }

  // Части по долям времени перезарядки: [секунда, часть, ступень]. had 0 (обойма была пуста): ещё и затвор.
  const span2 = (a, b, n, part, off) => Array.from({ length: n }, (_, k) => [a + ((b - a) * (k + (off == null ? 0.68 : off))) / n, part, k])
  const KINDS = {
    mag: (n, had, rack) => [[0.1, 'magOut'], [0.55, 'magIn']].concat(rack ? [[0.72, 'rackBack'], [0.84, 'rackFwd']] : [[0.66, 'seat']]),
    shells: (n, had, rack) => span2(0.1, 0.8, n, 'shellIn').concat(rack ? [[0.86, 'pumpBack'], [0.93, 'pumpFwd']] : []),
    cell: () => [[0.08, 'latch'], [0.15, 'cellOut'], [0.62, 'cellIn'], [0.74, 'latch'], [0.78, 'charge']],
    bolt: (n) => [[0.08, 'boltUp'], [0.16, 'boltBack']].concat(span2(0.28, 0.72, n, 'roundIn', 0.5), [[0.8, 'boltFwd'], [0.9, 'boltDown']]),
    revolver: (n) => [[0.06, 'open'], [0.18, 'eject']].concat(span2(0.32, 0.82, n, 'roundIn', 0.5), [[0.9, 'close']]),
    musket: () => [[0.06, 'powder'], [0.3, 'ball'], [0.44, 'ramrod'], [0.6, 'ramrod'], [0.74, 'rodOut'], [0.9, 'cock']],
    bow: () => [[0.08, 'arrowOut'], [0.55, 'nock'], [0.72, 'string']],
  }
  const KIND_ALIAS = { pistol: 'mag', rifle: 'mag', smg: 'mag', magazine: 'mag', shotgun: 'shells', shell: 'shells', energy: 'cell', laser: 'cell', plasma: 'cell', blaster: 'cell', sniper: 'bolt', flintlock: 'musket', crossbow: 'bow', arrow: 'bow' }
  const kindOf = (k) => (KINDS[k] ? k : KIND_ALIAS[k] || 'mag')
  // Где части перезарядки: [[секунда, часть, ступень]], time вся длина, n патронов, had было в обойме.
  function cues(kind, o) {
    o = o || {}
    const k = kindOf(kind), time = Math.max(0.2, num(o.time, 1.5)), n = Math.max(1, Math.round(num(o.n, k === 'shells' ? 4 : 1)))
    const had = num(o.had, 0), rack = o.rack == null ? had <= 0 : !!o.rack
    return KINDS[k](n, had, rack).map((c) => [Math.round(c[0] * time * 1000) / 1000, c[1], c[2] || 0]).sort((a, b) => a[0] - b[0])
  }
  function partRender(name, weight, variant, seed) {
    const fn = PARTS[name]
    if (!fn) return new Float32Array(8)
    const h = 1 / Math.sqrt(clamp(num(weight, 1), 0.4, 2.5))
    const R = canvas(LEN[name] || 0.16, hash([seed, name, weight, variant].join('|')))
    fn(R, h)
    return norm(R, 0.9)
  }

  // ---------- меч и удар о землю (приём фоли: мнут фольгу и пластик у микрофона) ----------

  // Ролик звукорежиссёра (24.11, огненный меч): энергия 20-200 Гц, широкий хруст фольги до 16 кГц и редкие
  // короткие всплески 2-3.5 кГц. Повторяем приём синтезом, записей из ролика нет.
  // Хруст фольги: кучки щелчков 2-10 кГц неровными пачками (фольгу мнут рывками), сверху тонкий шорох.
  function foil(R, t, d, v, rate) {
    const n = Math.max(2, Math.round(d * 45))
    for (let b = 0; b < n; b++) {
      const bt = t + R.r(0, d * 0.85)
      grains(R, { t: bt, d: R.r(0.006, 0.028), v: v * R.r(0.35, 1) * Math.exp(-(bt - t) / (d * 0.55)), rate: rate || R.r(500, 1300), gd: 0.0015, f: [2000, 10000], jit: 3.5 })
    }
    noise(R, { t, d: d * 0.7, v: v * 0.22, type: 'hp', f: 4000, e: dec(0.002, 1) })
  }
  // Свист взмаха: полосовой шум, полоса едет вверх к середине и назад вниз (150-250 мс).
  function whoosh(R, t, d, f0, f1, v, q) {
    noise(R, { t, d: d * 0.55, v, f: [f0, f1], q, e: (tt, dd) => Math.pow(Math.min(1, tt / dd), 1.6) })
    noise(R, { t: t + d * 0.5, d: d * 0.5, v, f: [f1, f0 * 0.8], q, e: (tt, dd) => Math.pow(Math.max(0, 1 - tt / dd), 1.4) })
  }
  // Призвук металла: три полосы шума в негармоническом отношении, до 70 мс и без хвоста (не «дзинь»).
  function ting(R, t, f, v, d) {
    for (const [k, a] of [[1, 1], [1.47, 0.7], [2.09, 0.45]]) noise(R, { t, d: Math.min(0.07, d), v: v * a, f: R.j(f * k, 0.05), q: 3.5, e: dec(0.0006, 1.6) })
  }
  // Долгий низ удара о землю: синус с падением высоты и насыщением (ниже 100 Гц: гул, а не тон звона).
  function low(R, o) {
    const [i0, n] = span(R, o.t || 0, o.d)
    if (!n) return
    const v = num(o.v, 1), dn = Math.tanh(o.drive || 1), e = o.e || dec(0.004, 1), d = n / SR
    let ph = 0
    for (let i = 0; i < n; i++) { ph += (TAU * at(o.f, i / n)) / SR; R.out[i0 + i] += (Math.tanh(Math.sin(ph) * (o.drive || 1)) / dn) * v * e(i / SR, d) }
  }

  const BLADE_KINDS = ['swing', 'hit', 'clash', 'fire']
  const TARGETS = ['flesh', 'metal', 'wood', 'stone']
  const TARGET_ALIAS = { body: 'flesh', armor: 'metal', shield: 'metal', steel: 'metal', plank: 'wood', rock: 'stone', bone: 'stone' }
  const bladeOf = (k) => (BLADE_KINDS.includes(k) ? k : k === 'slash' || k === 'whoosh' ? 'swing' : k === 'parry' || k === 'block' ? 'clash' : k === 'flame' ? 'fire' : 'hit')
  const targetOf = (t) => (TARGETS.includes(t) ? t : TARGET_ALIAS[t] || 'flesh')
  // Числа удара: weight 0.4..2.5 (тяжелее ниже и длиннее), power 0.3..2 (сила), target материал цели, вариант.
  function bladeParams(kind, o, variant) {
    const k = bladeOf(kind), tg = targetOf(o.target), w = clamp(num(o.weight, 1), 0.4, 2.5), pw = clamp(num(o.power, 1), 0.3, 2), h = 1 / Math.sqrt(w)
    const R = rng(hash([o.seed, k, tg, w, pw, variant].join('|')))
    const j = (x, a) => x * (1 + (R() * 2 - 1) * a)
    const swing = k === 'swing'
    const p = {
      kind: k, target: tg, weight: w, power: pw,
      whoosh: { d: clamp(j(0.15 + 0.05 * w, 0.12), 0.15, 0.25), f0: j(320 * h, 0.15), f1: j(1800 * h, 0.15), q: j(swing ? 1.9 : 1.4, 0.2), v: swing ? 0.9 : 0.25 * pw },
      thump: swing ? null : { f: [j(90 * h, 0.08), j(50 * h, 0.08)], v: (k === 'clash' ? 1.2 : 1.9) * Math.pow(pw, 0.8), d: 0.08, body: k === 'clash' ? 0.35 : 0.9 * Math.pow(pw, 0.7) },
      foil: { d: j(swing ? 0.09 : k === 'fire' ? 0.24 : 0.14, 0.15) * (0.85 + 0.15 * pw), v: (swing ? 0.12 : k === 'clash' ? 0.65 : 0.42) * Math.min(1.4, pw), rate: j(swing ? 450 : 900, 0.25) },
      ting: k === 'clash' || (k === 'hit' && tg === 'metal') ? { f: j((k === 'clash' ? 2400 : 1700) * Math.sqrt(h), 0.1), v: (k === 'clash' ? 0.75 : 0.5) * Math.min(1.3, pw), d: j(0.055, 0.2) } : null,
      sparks: k === 'clash' || (k === 'hit' && tg === 'stone') || k === 'fire' ? { rate: j(220, 0.3), d: j(0.14, 0.2), v: 0.28 } : null,
      crackle: k === 'fire' ? { rate: j(55, 0.25), d: j(0.42, 0.1), v: 0.5 } : null,
      shift: j(1, 0.04),
    }
    p.len = swing ? p.whoosh.d + 0.03 : k === 'fire' ? 0.5 : 0.3
    return p
  }
  function bladeRender(p, seed) {
    const R = canvas(p.len, seed)
    const w = p.whoosh, tg = p.target
    if (p.kind === 'swing') { whoosh(R, 0, w.d, w.f0, w.f1, w.v, w.q); foil(R, w.d * 0.3, p.foil.d, p.foil.v, p.foil.rate); return norm(R, 0.85) }
    // Удар приходит в начало звука: хвост свиста клинка, низ, тело цели, фольга, призвук и искры.
    noise(R, { d: 0.05, v: w.v, f: [w.f1, w.f0], q: w.q, e: dec(0.002, 1) })
    const th = p.thump
    sub(R, { d: th.d, v: th.v, f: th.f, drive: 2.2 })
    // Тяжёлый низ тела удара (в ролике основная энергия 20-200 Гц): бурый шум под срезом 250 -> 80 Гц.
    noise(R, { d: 0.13, v: th.body, col: 'b', type: 'lp', f: [250, 80], e: dec(0.004, 1) })
    if (p.kind === 'clash') slide(R, 0.01, 0.12, 3200 * p.shift, 1700 * p.shift, 0.4, 2)
    else if (tg === 'flesh' || p.kind === 'fire') { noise(R, { d: 0.09, v: 0.8, type: 'lp', f: [900 * p.shift, 200], e: dec(0.002, 1) }); noise(R, { t: 0.005, d: 0.08, v: 0.45, f: [1400 * p.shift, 450], q: 1.2, e: dec(0.003, 1) }) }
    else if (tg === 'metal') knock(R, 0, 600 * p.shift, 0.6, 0.05)
    else if (tg === 'wood') { knock(R, 0, 700 * p.shift, 0.8, 0.05); noise(R, { d: 0.06, v: 0.5, f: 340 * p.shift, q: 1.4, e: dec(0.002, 1.2) }); grains(R, { t: 0.01, d: 0.1, v: 0.25, rate: 150, gd: 0.003, f: [800, 3000], jit: 3 }) }
    else { noise(R, { d: 0.012, v: 0.7, type: 'hp', f: 2500 }); knock(R, 0, 420 * p.shift, 0.6, 0.05); grains(R, { t: 0.005, d: 0.08, v: 0.3, rate: 300, gd: 0.002, f: [1500, 6000], jit: 3 }) }
    foil(R, 0.002, p.foil.d, p.foil.v, p.foil.rate)
    if (p.ting) ting(R, 0.001, p.ting.f, p.ting.v, p.ting.d)
    if (p.sparks) grains(R, { t: 0.015, d: p.sparks.d, v: p.sparks.v, rate: p.sparks.rate, gd: 0.0015, f: [3000, 9000], jit: 3.5, e: (t, d) => 1 - t / d })
    // Огненный меч: гул пламени (розовый шум, полоса сползает вниз) и редкий треск неровными щелчками.
    if (p.crackle) {
      noise(R, { t: 0.01, d: 0.45, v: 0.32, col: 'p', f: [1500, 400], q: 0.9, e: (t, d) => Math.min(1, t / 0.04) * Math.pow(1 - t / d, 1.3) })
      grains(R, { t: 0.03, d: p.crackle.d, v: p.crackle.v, rate: p.crackle.rate, gd: 0.004, f: [700, 4000], jit: 3, e: (t, d) => 1 - t / d })
    }
    return norm(R, 0.9)
  }

  const SLAM_FLOORS = { stone: 1, dirt: 1, metal: 1, wood: 1 }
  const slamFloorOf = (f) => (SLAM_FLOORS[f] ? f : f === 'concrete' || f === 'rock' || f === 'tile' ? 'stone' : f === 'grass' || f === 'sand' || f === 'mud' || f === 'snow' ? 'dirt' : f === 'deck' || f === 'steel' ? 'metal' : f === 'plank' || f === 'boards' ? 'wood' : 'stone')
  // Удар о землю: суб 35-60 Гц на 400-700 мс (подъём гула к 150 мс, как в ролике с -30 до -10 дБ), удар по полу
  // по материалу, гул тела удара и осыпь: редкие камешки (земля: комья, металл: искры, дерево: щепа).
  function slamParams(o, variant) {
    const fl = slamFloorOf(o.floor), pw = clamp(num(o.power, 1), 0.3, 2)
    const R = rng(hash([o.seed, 'slam', fl, pw, variant].join('|')))
    const j = (x, a) => x * (1 + (R() * 2 - 1) * a)
    const sub = { f: [j(fl === 'dirt' ? 55 : 60, 0.08), j(35, 0.08)], d: clamp(0.4 + 0.15 * pw, 0.4, 0.7), v: 0.95 }
    const floorHit = { stone: { top: 1400, crack: 0.7, knock: 420 }, dirt: { top: 650, crack: 0, knock: 0 }, metal: { top: 1100, crack: 0.3, knock: 900, hollow: 220 }, wood: { top: 900, crack: 0.2, knock: 650, hollow: 160 } }[fl]
    const debris = { stone: { f: [1500, 6000], rate: 30 }, dirt: { f: [500, 2000], rate: 45 }, metal: { f: [3000, 9000], rate: 40 }, wood: { f: [800, 3000], rate: 28 } }[fl]
    return { floor: fl, power: pw, sub, hit: floorHit, debris: { f: debris.f, rate: j(debris.rate * (0.7 + 0.3 * pw), 0.2), d: j(0.35 + 0.15 * pw, 0.1), v: 1.6 }, rise: 0.15, len: sub.d + 0.25 }
  }
  function slamRender(p, seed) {
    const R = canvas(p.len, seed)
    const s = p.sub, h = p.hit
    low(R, { d: s.d, v: s.v, f: s.f, drive: 2.5, e: (t, d) => Math.pow(Math.min(1, t / p.rise), 1.5) * Math.exp((-3.5 * Math.max(0, t - p.rise)) / d) })
    // Гул удара нарастает к rise (150 мс), потом гаснет: энергия идёт вверх, как в ролике.
    noise(R, { d: s.d + 0.1, v: 0.7 * p.power, col: 'b', type: 'lp', f: [420, 110], e: (t, d) => (t < p.rise ? 0.1 + 0.9 * t / p.rise : Math.exp((-4 * (t - p.rise)) / d)) })
    noise(R, { d: 0.1, v: 0.7, type: 'lp', f: [h.top, 400], e: dec(0.002, 1.3) })
    if (h.crack) noise(R, { d: 0.015, v: h.crack * 1.5, type: 'hp', f: 2200 })
    if (h.knock) knock(R, 0.002, h.knock, 0.6, 0.06)
    if (h.hollow) noise(R, { d: 0.09, v: 0.55, f: h.hollow, q: 1.5, e: dec(0.003, 1.1) })
    foil(R, 0.005, 0.16, 1.6)
    const D = p.debris
    grains(R, { t: 0.06, d: D.d, v: D.v, rate: D.rate, gd: 0.003, f: D.f, jit: 3, e: (t, d) => Math.pow(1 - t / d, 1.5) })
    return norm(R, 0.92)
  }

  // ---------- проигрывание через громкость «Звук» набора ----------

  const MAX = 14
  let ends = []
  const bufs = new WeakMap()
  // Контекст набора, если звук сейчас слышен: не спит (свёрнутая вкладка, звонок на iOS) и не выключен.
  function out() {
    const core = SND._core, A = core && core.A
    return A && A.ctx && A.sfx && (!A.ctx.state || A.ctx.state === 'running') && !A.muted ? A : null
  }
  // Лимит голосов считает только звучащие сейчас (части перезарядки впереди его не занимают); force: часть
  // перезарядки, уже начатой, ставится всегда.
  function playData(data, o) {
    const A = out()
    if (!A || !data) return null
    const c = A.ctx, now = c.currentTime
    ends = ends.filter((e) => e[1] > now)
    if (!o.force && ends.filter((e) => e[0] <= now + 0.02).length >= MAX) return null
    let b = bufs.get(data)
    if (!b || b.ctx !== c) {
      const buf = c.createBuffer(1, data.length, SR)
      if (buf.copyToChannel) buf.copyToChannel(data, 0); else buf.getChannelData(0).set(data)
      b = { ctx: c, buf }
      bufs.set(data, b)
    }
    const s = c.createBufferSource(), g = c.createGain()
    s.buffer = b.buf
    s.playbackRate.value = num(o.rate, 1)
    g.gain.value = clamp(num(o.vol, 1), 0, 2)
    s.connect(g)
    let node = g
    const pan = clamp(num(o.pan, 0), -1, 1)
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p }
    node.connect(A.sfx)
    const when = now + Math.max(0, num(o.at, 0))
    s.start(when)
    ends.push([when, when + data.length / SR / num(o.rate, 1)])
    return s
  }
  const pageSeed = () => { try { return hash((root.location && root.location.pathname) || 'golem') } catch (_) { return 7 } }

  // steps({ floor, shoe, weight, pace, vol, seed }): свои шаги игры. walk(dt, speed, run) зовите каждый кадр:
  // шаги идут сами по скорости (0..1), первый сразу на старте; step({ run, vol, pan }) один шаг; land(power).
  SND.steps = (opts) => {
    const o = Object.assign({ floor: 'concrete', shoe: 'boot', weight: 1, pace: 1.9, vol: 1, seed: pageSeed() }, opts || {})
    let cache = {}, side = 0, phase = 0, moving = false, last = -1, v = 0, count = 0
    const VARS = 4
    const nowS = () => { try { return root.performance ? root.performance.now() / 1000 : Date.now() / 1000 } catch (_) { return 0 } }
    function data(foot, run, variant) {
      const k = [o.floor, o.shoe, o.weight, foot, run ? 1 : 0, variant].join('|')
      return cache[k] || (cache[k] = stepRender(stepParams(o, foot, run, variant), hash([o.seed, k].join('#'))))
    }
    // Свой вызов step() не чаще раза в 0.08 с по часам страницы; walk() шагает по своему темпу.
    function step(s, paced) {
      s = s || {}
      const t = nowS()
      if (!paced && last >= 0 && t - last < 0.08 && t >= last) return null
      last = t
      side = 1 - side
      v = (v + 1 + (count % 3 === 2 ? 1 : 0)) % VARS
      count++
      const run = !!s.run, base = 0.34 * num(o.vol, 1) * num(s.vol, 1) * (run ? 1.2 : 1)
      return playData(data(side, run, v), { vol: base * (0.88 + ((count * 37) % 25) / 100), pan: num(s.pan, (side ? 1 : -1) * 0.1), rate: 1 + (((count * 53) % 9) - 4) * 0.006 })
    }
    const api = {
      step: (s) => step(s, false),
      // speed 0..1 (длина Golem.input.axis()), run: бег (чаще и тяжелее). Темп: pace шагов в секунду при ходьбе.
      walk(dt, speed, run) {
        dt = Math.max(0, num(dt, 0))
        const s = clamp(num(speed, 0), 0, 1)
        if (s < 0.1) { moving = false; return api }
        if (!moving) { moving = true; phase = 1 }
        const rate = num(o.pace, 1.9) * (run ? 1.45 : 1) * (0.55 + 0.45 * s)
        phase += dt * rate
        if (phase >= 1) { phase -= Math.floor(phase); step({ run }, true) }
        return api
      },
      // Приземление: обе ноги почти разом, тяжелее шага.
      land(power) {
        const p = clamp(num(power, 1), 0.2, 2)
        playData(data(0, true, 0), { vol: 0.42 * p * num(o.vol, 1) })
        playData(data(1, true, 1), { vol: 0.36 * p * num(o.vol, 1), at: 0.015 })
        return api
      },
      // Сменить пол или обувь на ходу (сошёл с палубы на траву): set({ floor: 'grass' }).
      set(n) { Object.assign(o, n || {}); cache = {}; return api },
      params: (foot, run, variant) => stepParams(o, foot ? 1 : 0, !!run, variant | 0),
      render: (foot, run, variant) => stepRender(stepParams(o, foot ? 1 : 0, !!run, variant | 0), hash([o.seed, o.floor, o.shoe, o.weight, foot ? 1 : 0, run ? 1 : 0, variant | 0].join('#'))),
      get floor() { return floorOf(o.floor) },
      get shoe() { return shoeOf(o.shoe) },
      get count() { return count },
      opts: o,
      state: () => ({ floor: floorOf(o.floor), shoe: shoeOf(o.shoe), weight: o.weight, steps: count, moving }),
    }
    return api
  }

  // reload(kind, { time, n, had, rack, weight, vol, pan }): части перезарядки по её времени. kind: mag (пистолет,
  // автомат), shells (дробовик по патрону), cell (энергия), bolt (затвор), revolver, musket, bow. Вернёт
  // { cues, stop() }: stop() глушит ещё не сыгранные части (перезарядку прервали).
  let reloadVar = 0
  SND.reload = (kind, opts) => {
    const o = Object.assign({ time: 1.5, weight: 1, vol: 1, seed: pageSeed() }, opts || {})
    const list = cues(kind, o)
    const playing = []
    reloadVar = (reloadVar + 1) % 3
    for (const c of list) {
      const s = playData(partRender(c[1], o.weight, (reloadVar + c[2]) % 3, o.seed), { at: c[0], vol: 0.42 * num(o.vol, 1), pan: num(o.pan, 0), rate: c[1] === 'shellIn' || c[1] === 'roundIn' ? 1 + Math.min(c[2], 8) * 0.04 : 1, force: playing.length > 0 })
      if (s) playing.push(s)
    }
    return {
      cues: list,
      stop() { for (const s of playing) { try { s.stop() } catch (_) {} } playing.length = 0 },
    }
  }
  SND.reload.cues = cues
  SND.reload.kinds = Object.keys(KINDS)

  // Варианты удара: шесть на сочетание, подряд один не идёт, серия не повторяется слово в слово.
  const VARIANTS = 6
  const cache = new Map()
  const turn = {}
  // Шаг 1..4 по кругу из шести: тот же вариант подряд не выпадает, порядок не простой «по очереди».
  function variantOf(key) {
    const s = turn[key] || (turn[key] = { v: 0, n: 0 })
    s.n++
    s.v = (s.v + 1 + ((s.n * 3) % 4)) % VARIANTS
    return s.v
  }
  function cached(key, make) {
    let d = cache.get(key)
    if (!d) { d = make(); cache.set(key, d); if (cache.size > 160) cache.delete(cache.keys().next().value) }
    return d
  }
  // blade(kind, { target, weight, power, vol, pan, seed }): swing взмах, hit удар (target flesh | metal | wood | stone),
  // clash клинок о клинок, fire огненный меч. Вернёт { kind, target, variant } или null, если звук сейчас не слышен.
  SND.blade = (kind, opts) => {
    const o = Object.assign({ weight: 1, power: 1, vol: 1, seed: pageSeed() }, opts || {})
    const k = bladeOf(kind), tg = targetOf(o.target), key = [k, tg, o.weight, o.power, o.seed].join('|')
    const v = variantOf(key)
    const data = cached(key + '|' + v, () => { const p = bladeParams(k, o, v); return bladeRender(p, hash([o.seed, key, v].join('#'))) })
    const s = playData(data, { vol: 0.5 * num(o.vol, 1) * (0.7 + 0.3 * clamp(num(o.power, 1), 0.3, 2)), pan: num(o.pan, 0), rate: 1 + ((v * 37) % 7 - 3) * 0.012 })
    return s ? { kind: k, target: tg, variant: v } : null
  }
  SND.blade.kinds = BLADE_KINDS.slice()
  SND.blade.targets = TARGETS.slice()
  // slam({ floor, power, vol, pan, seed }): удар о землю, floor stone | dirt | metal | wood.
  SND.slam = (opts) => {
    const o = Object.assign({ power: 1, vol: 1, seed: pageSeed() }, opts || {})
    const fl = slamFloorOf(o.floor), key = ['slam', fl, o.power, o.seed].join('|')
    const v = variantOf(key)
    const data = cached(key + '|' + v, () => slamRender(slamParams(o, v), hash([o.seed, key, v].join('#'))))
    const s = playData(data, { vol: 0.62 * num(o.vol, 1), pan: num(o.pan, 0) })
    return s ? { floor: fl, variant: v } : null
  }
  SND.slam.floors = Object.keys(SLAM_FLOORS)
  // Для тестов и своих звуков: числа звука без контекста.
  SND.foley = {
    SR, FLOORS, SHOES, KINDS, PARTS: Object.keys(PARTS), cues,
    floors: Object.keys(FLOORS), shoes: Object.keys(SHOES),
    stepParams: (o, foot, run, variant) => stepParams(Object.assign({ floor: 'concrete', shoe: 'boot', weight: 1, seed: 1 }, o), foot ? 1 : 0, !!run, variant | 0),
    step: (o, foot, run, variant) => { const p = stepParams(Object.assign({ floor: 'concrete', shoe: 'boot', weight: 1, seed: 1 }, o), foot ? 1 : 0, !!run, variant | 0); return stepRender(p, hash([o && o.seed, p.floor, p.shoe, p.weight, foot, run, variant].join('#'))) },
    part: (name, o) => partRender(name, (o && o.weight) || 1, (o && o.variant) | 0, (o && o.seed) || 1),
    bladeParams: (kind, o, variant) => bladeParams(kind, Object.assign({ seed: 1 }, o), variant | 0),
    blade: (kind, o, variant) => { o = Object.assign({ seed: 1 }, o); return bladeRender(bladeParams(kind, o, variant | 0), hash([o.seed, kind, o.target, o.weight, o.power, variant | 0].join('#'))) },
    slamParams: (o, variant) => slamParams(Object.assign({ seed: 1 }, o), variant | 0),
    slam: (o, variant) => { o = Object.assign({ seed: 1 }, o); return slamRender(slamParams(o, variant | 0), hash([o.seed, 'slam', o.floor, o.power, variant | 0].join('#'))) },
    blades: BLADE_KINDS.slice(), targets: TARGETS.slice(), slamFloors: Object.keys(SLAM_FLOORS),
    play: (data, o) => playData(data, o || {}),
  }
})(typeof window !== 'undefined' ? window : this)
