/*
 * genre-shop2d-sim.js: игра движка «мастерская, магазин, кухня» (genre-shop2d.js) без Phaser и DOM. Один день лавки:
 * гости входят и встают у прилавка (места 0-2), у каждого заказ из 1-2 рецептов и терпение; ящики дают исходные
 * детали, станции превращают деталь в другую за время и могут передержать (подгорело); на подносах собирается заказ
 * (набор деталей рецепта); готовый поднос отдаётся гостю, гость платит цену и чаевые (чем быстрее, тем больше), серия
 * без недовольных гостей множит выручку. Режим days: гостей на день по плану, цель по выручке, звёзды; rush: гости
 * идут без конца всё чаще, ушедший недовольным забирает сердце.
 *
 *   const sim = createSim(T, day, { seed, ups })   sim.step(dt) -> события   sim.command({ kind, i }) -> true | false
 *   команды: { kind: 'src', i } ящик, { kind: 'st', i } станция, { kind: 'plate', i } поднос, { kind: 'cust', i } гость
 *   на месте i, { kind: 'trash' } выбросить выбранный поднос или подгоревшее; sim.snapshot() для экрана.
 */
import { CUR_K } from './genre-shop2d-theme.js'

export const SPOTS = 3
export const PLATES_MAX = 4
// Цены улучшений по уровням (в единицах набора, умножаются на множитель валюты).
export const UP_COST = { speed: [40, 90, 160], plates: [50, 120], slots: [60, 140], patience: [40, 90, 150], tips: [50, 110, 180] }
export const WALK = 1.5
const DIFF = { easy: { pat: 1.3, gap: 1.25, goal: 0.6 }, normal: { pat: 1, gap: 1, goal: 0.8 }, hard: { pat: 0.8, gap: 0.82, goal: 1 } }
const PAT = { low: 0.75, normal: 1, high: 1.3 }

export function rngOf(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const count = (list) => { const m = {}; for (const p of list) m[p] = (m[p] || 0) + 1; return m }
export const sameParts = (a, b) => a.length === b.length && a.slice().sort().join('+') === b.slice().sort().join('+')
// Деталь можно положить, если с ней набор подноса всё ещё помещается в какой-то рецепт.
export function fits(recipes, parts, part) {
  const m = count(parts.concat(part))
  return recipes.some((r) => { const c = count(r.parts); return Object.keys(m).every((k) => (c[k] || 0) >= m[k]) })
}
export const recipeOf = (recipes, parts) => (parts.length ? recipes.findIndex((r) => sameParts(r.parts, parts)) : -1)

// Улучшения: { speed, plates, slots, patience, tips } уровни.
export function upEffect(ups) {
  const u = ups || {}
  return { rate: 1 + 0.25 * (u.speed | 0), plates: Math.min(PLATES_MAX, 2 + (u.plates | 0)), slots: u.slots | 0, pat: 1 + 0.15 * (u.patience | 0), tips: 1 + 0.25 * (u.tips | 0) }
}

// План дня: заказы гостей. Новые рецепты открываются по дню, гарниры (side) со второго дня.
export function dayPlan(T, day, rnd, n) {
  const mains = T.recipes.map((r, i) => i).filter((i) => !T.recipes[i].side), sides = T.recipes.map((r, i) => i).filter((i) => T.recipes[i].side)
  const open = Math.min(mains.length, 2 + day), pool = mains.slice(0, Math.max(1, open))
  const sideP = day >= 1 && sides.length ? Math.min(0.6, 0.3 + day * 0.08) : 0
  const out = []
  for (let k = 0; k < n; k++) {
    // Свежие рецепты чаще: вес растёт к концу списка.
    let w = 0
    const ws = pool.map((_, i) => (w += 1 + i * 0.6))
    const r = rnd() * w
    const main = pool[ws.findIndex((v) => r < v)]
    const items = [main]
    if (rnd() < sideP) items.push(sides[Math.floor(rnd() * sides.length)])
    out.push(items)
  }
  return out
}
export const dayCount = (day) => Math.min(16, 5 + day * 2)

export function createSim(T, day, o = {}) {
  const rnd = rngOf((o.seed || 1) * 7919 + day * 131)
  const E = upEffect(o.ups), D = DIFF[T.difficulty] || DIFF.normal, K = CUR_K[T.currency] || 1, rush = T.mode === 'rush'
  const kit = T.kit
  const plan = rush ? [] : dayPlan(T, day, rnd, dayCount(day))
  const planSum = plan.reduce((a, items) => a + items.reduce((b, i) => b + T.recipes[i].price, 0), 0)
  const S = {
    t: 0, day, over: false, won: false, why: '', earned: 0, served: 0, angry: 0, combo: 0, best: 0, lives: T.lives, stars: 0,
    goal: rush ? 0 : Math.max(5, Math.round((planSum * K * D.goal) / 5) * 5), planned: plan.length, spawned: 0, next: 1.2, cid: 0, sel: 0, lastWho: '',
    custs: [], plates: Array.from({ length: rush ? Math.max(3, E.plates) : E.plates }, () => ({ parts: [] })),
    stations: kit.stations.map((s) => ({ ...s, slots: Array.from({ length: Math.min(3, s.slots + E.slots) }, () => ({ state: 'idle', part: null, t: 0 })) })),
    sources: kit.sources.slice(),
  }
  let evs = []
  const ev = (e) => { evs.push(e) }
  // Уровень дня; в смене на рекорд растёт со временем без предела: после 8 (5 минут) терпение и промежутки сжимаются дальше,
  // чтобы смена кончалась и у безошибочного игрока.
  const level = () => (rush ? S.t / 40 : day)
  const over = (lv) => (rush ? Math.max(0, lv - 8) : 0)
  const freeSpot = () => { for (let i = 0; i < SPOTS; i++) if (!S.custs.some((c) => c.spot === i && !c.gone)) return i; return -1 }

  // Гость в очередь: не тот, кто уже стоит, и не прошлый (очередь из разных людей); все заняты: повтор с пометкой dup.
  function pickWho() {
    const list = T.customers.who, busy = new Set(S.custs.filter((c) => !c.gone).map((c) => c.who))
    if (S.lastWho) busy.add(S.lastWho)
    const free = list.filter((w) => !busy.has(w)), other = list.filter((w) => w !== S.lastWho)
    const pool = free.length ? free : other.length ? other : list, who = pool[Math.floor(rnd() * pool.length)]
    S.lastWho = who
    return { who, dup: !free.length }
  }
  function spawn(force) {
    const spot = freeSpot()
    if (spot < 0) return false
    let items
    if (rush) items = dayPlan(T, Math.min(8, Math.floor(level())), rnd, 1)[0]
    else { if (S.spawned >= plan.length) { if (!force) return false; items = dayPlan(T, day, rnd, 1)[0] } else items = plan[S.spawned] }
    S.spawned++
    const lv = level()
    const max = Math.max(Math.max(4, 15 - over(lv) * 1.2), 36 - lv * 2.6) * (PAT[T.customers.patience] || 1) * D.pat * E.pat * (items.length > 1 ? 1.4 : 1) * (1 + (T.recipes[items[0]].parts.length - 2) * 0.08)
    const who = pickWho()
    const c = { id: ++S.cid, spot, who: who.who, dup: who.dup, items, done: items.map(() => false), pat: max, max, state: 'in', walk: WALK, tint: Math.floor(rnd() * 6) }
    S.custs.push(c)
    ev({ type: 'arrive', id: c.id, spot, who: c.who })
    if (!rush && S.spawned === plan.length) ev({ type: 'last' })
    return true
  }
  function gap() { const lv = level(); return Math.max(rush ? Math.max(0.9, 1.8 - over(lv) * 0.12) : 2.4, 7 - lv * 0.75) * (0.75 + rnd() * 0.5) * D.gap }

  function leave(c, happy) {
    c.state = 'out'; c.walk = WALK; c.happy = happy
    ev({ type: 'leave', id: c.id, spot: c.spot, happy })
  }
  function pay(c) {
    const base = c.items.reduce((a, i) => a + T.recipes[i].price, 0) * K
    const ratio = Math.max(0, c.pat / c.max)
    const tip = base * (0.05 + 0.35 * ratio) * E.tips
    S.combo++; S.best = Math.max(S.best, S.combo)
    const mul = 1 + Math.min(0.5, (S.combo - 1) * 0.1)
    const sum = Math.max(1, Math.round((base + tip) * mul))
    S.earned += sum; S.served++
    ev({ type: 'pay', id: c.id, spot: c.spot, money: sum, tip: Math.round(tip * mul), combo: S.combo, perfect: ratio > 0.7 })
    leave(c, true)
  }
  function serve(c, k, pi) {
    c.done[k] = true
    S.plates[pi].parts = []
    ev({ type: 'serve', id: c.id, spot: c.spot, plate: pi, recipe: c.items[k] })
    if (c.done.every(Boolean)) pay(c)
    else c.pat = Math.min(c.max, c.pat + c.max * 0.15)
    S.sel = pi
  }

  // Деталь на поднос: выбранный, потом начатые (полнее раньше), потом пустые. Номер подноса или -1.
  function toPlate(part) {
    const ok = (i) => fits(T.recipes, S.plates[i].parts, part)
    const order = [S.sel].concat(S.plates.map((p, i) => i).filter((i) => i !== S.sel && S.plates[i].parts.length).sort((a, b) => S.plates[b].parts.length - S.plates[a].parts.length), S.plates.map((p, i) => i).filter((i) => i !== S.sel && !S.plates[i].parts.length))
    const pi = order.find((i) => S.plates[i] && ok(i))
    if (pi === undefined) return -1
    S.plates[pi].parts.push(part)
    S.sel = pi
    return pi
  }

  const cmd = {
    src(i) {
      const part = S.sources[i]
      if (!part) return false
      const sts = S.stations.map((s, j) => j).filter((j) => S.stations[j].in === part)
      if (sts.length) {
        for (const j of sts) {
          const k = S.stations[j].slots.findIndex((s) => s.state === 'idle')
          if (k >= 0) { Object.assign(S.stations[j].slots[k], { state: 'cook', part: S.stations[j].out, t: 0 }); ev({ type: 'add', part, from: { kind: 'src', i }, to: { kind: 'st', i: j, slot: k } }); ev({ type: 'cook', st: j, slot: k, part: S.stations[j].out }); return true }
        }
        ev({ type: 'nope', why: 'busy', at: { kind: 'st', i: sts[0] } })
        return false
      }
      const pi = toPlate(part)
      if (pi < 0) { ev({ type: 'nope', why: 'fit', at: { kind: 'src', i } }); return false }
      ev({ type: 'add', part, from: { kind: 'src', i }, to: { kind: 'plate', i: pi } })
      return true
    },
    st(i) {
      const st = S.stations[i]
      if (!st) return false
      const b = st.slots.findIndex((s) => s.state === 'burnt')
      if (b >= 0) { const part = st.slots[b].part; Object.assign(st.slots[b], { state: 'idle', part: null, t: 0 }); ev({ type: 'trash', part, from: { kind: 'st', i, slot: b } }); return true }
      let k = -1
      st.slots.forEach((s, j) => { if (s.state === 'ready' && (k < 0 || s.t > st.slots[k].t)) k = j })
      if (k < 0) { ev({ type: 'nope', why: 'cooking', at: { kind: 'st', i } }); return false }
      const part = st.slots[k].part, pi = toPlate(part)
      if (pi < 0) { ev({ type: 'nope', why: 'fit', at: { kind: 'st', i } }); return false }
      Object.assign(st.slots[k], { state: 'idle', part: null, t: 0 })
      ev({ type: 'add', part, from: { kind: 'st', i, slot: k }, to: { kind: 'plate', i: pi } })
      return true
    },
    plate(i) {
      const p = S.plates[i]
      if (!p) return false
      const r = recipeOf(T.recipes, p.parts)
      if (r >= 0) {
        let best = null, bk = -1
        for (const c of S.custs) {
          if (c.state !== 'wait') continue
          const k = c.items.findIndex((it, j) => it === r && !c.done[j])
          if (k >= 0 && (!best || c.pat < best.pat)) { best = c; bk = k }
        }
        if (best) { serve(best, bk, i); return true }
      }
      S.sel = i
      ev({ type: 'select', plate: i })
      if (r >= 0 && !S.custs.some((c) => c.state === 'wait' && c.items.some((it, j) => !c.done[j] && fits([T.recipes[it]], p.parts, [])))) ev({ type: 'nope', why: 'nobody', at: { kind: 'plate', i } })
      return false
    },
    cust(spot) {
      const c = S.custs.find((q) => q.spot === spot && q.state === 'wait')
      if (!c) return false
      for (let k = 0; k < c.items.length; k++) {
        if (c.done[k]) continue
        const pi = S.plates.findIndex((p) => recipeOf(T.recipes, p.parts) === c.items[k])
        if (pi >= 0) { serve(c, k, pi); return true }
      }
      ev({ type: 'nope', why: 'order', at: { kind: 'cust', i: spot } })
      return false
    },
    trash() {
      const p = S.plates[S.sel]
      if (p && p.parts.length) { const parts = p.parts; p.parts = []; ev({ type: 'trash', parts, from: { kind: 'plate', i: S.sel } }); return true }
      for (let j = 0; j < S.stations.length; j++) { const st = S.stations[j], b = st.slots.findIndex((s) => s.state === 'burnt'); if (b >= 0) return cmd.st(j) }
      return false
    },
  }
  function command(c) {
    if (S.over || !c || typeof cmd[c.kind] !== 'function') return false
    return cmd[c.kind](c.i | 0)
  }

  function end(won, why) {
    if (S.over) return
    S.over = true; S.won = won; S.why = why
    if (!rush && won) S.stars = S.earned >= S.goal * 1.6 ? 3 : S.earned >= S.goal * 1.3 ? 2 : 1
    ev({ type: 'dayEnd', won, why, earned: S.earned, goal: S.goal, stars: S.stars })
  }

  function step(dt) {
    if (S.over) { const out = evs; evs = []; return out }
    S.t += dt
    // Станции.
    S.stations.forEach((st, j) => st.slots.forEach((s, k) => {
      if (s.state === 'cook') { s.t += dt * E.rate; if (s.t >= st.time) { s.state = 'ready'; s.t = 0; ev({ type: 'ready', st: j, slot: k, part: s.part }) } }
      else if (s.state === 'ready' && st.burn > 0) { s.t += dt; if (s.t >= st.burn) { s.state = 'burnt'; s.part = kit.burnt; s.t = 0; ev({ type: 'burnt', st: j, slot: k }) } }
    }))
    // Гости.
    for (const c of S.custs) {
      if (c.state === 'in') { if ((c.walk -= dt) <= 0) { c.state = 'wait'; ev({ type: 'order', id: c.id, spot: c.spot, items: c.items.slice() }) } }
      else if (c.state === 'wait') {
        const was = c.pat / c.max
        c.pat -= dt
        if (was > 0.3 && c.pat / c.max <= 0.3) ev({ type: 'hurry', id: c.id, spot: c.spot })
        if (c.pat <= 0) {
          S.angry++; S.combo = 0
          ev({ type: 'angry', id: c.id, spot: c.spot })
          leave(c, false)
          if (rush) { S.lives--; ev({ type: 'lifeLost', left: S.lives }); if (S.lives <= 0) end(false, 'lives') }
        }
      } else if (c.state === 'out') { c.walk -= dt; if (c.walk <= WALK - 0.6) c.gone = true; if (c.walk <= 0) c.removed = true }
    }
    S.custs = S.custs.filter((c) => !c.removed)
    if (!S.over && (S.next -= dt) <= 0) {
      if (spawn()) S.next = gap()
      else S.next = 0.4
    }
    if (!rush && !S.over && S.spawned >= plan.length && !S.custs.length) end(S.earned >= S.goal, S.earned >= S.goal ? 'goal' : 'money')
    const out = evs
    evs = []
    return out
  }
  function flush() { const out = evs; evs = []; return out }

  function snapshot() {
    return {
      t: S.t, day, earned: S.earned, goal: S.goal, served: S.served, angry: S.angry, combo: S.combo, lives: S.lives, over: S.over, won: S.won,
      left: rush ? null : S.planned - S.spawned + S.custs.filter((c) => c.state !== 'out').length, planned: S.planned, sel: S.sel,
    }
  }
  return {
    S, T, step, flush, command, snapshot, spawn, end, plan, fits: (pi, part) => fits(T.recipes, S.plates[pi].parts, part), E, K,
    calm(sec) { for (const c of S.custs) if (c.state === 'wait') c.pat = Math.min(c.max, c.pat + sec) },
  }
}
