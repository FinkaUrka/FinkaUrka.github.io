/*
 * genre-behind-level.js: уровень 3D-платформера движка genre-behind.js из темы и зерна. Без three и DOM.
 *
 *   const lv = makeLevel(T)   // T из normalizeTheme (genre-behind-theme.js), режим platform
 *   lv.plats: платформы { id, kind, shape: box | round, x, y (верх), z, w, d, r, h, yaw, move, fall, bounce, check }
 *   lv.route: id платформ по ходу, lv.items, lv.foes, lv.spikes, lv.exit, lv.floorY, lv.spawn
 *
 * Уровень собирается из кусков по ходу курсора (прыжок, ступень, высокая ступень на двойной прыжок, длинный
 * пролёт, платформа вбок и паром, падающие, шипы, враг, батут, узкий мостик, контрольная точка). Форма хода
 * по теме: прямо, зигзагом, спиралью вверх (башня), островами. Размеры пролётов считаны от прыжка героя
 * (genre-behind-plat.js HERO): одиночный до 2.8, двойной до 5, ступень до 1.1, высокая до 2.1.
 * Части уровня по образцу Kenney Starter Kit 3D Platformer (MIT, (c) 2023 Kenney, полный текст в
 * genre-behind.js): платформы, падающие платформы, монеты, флаг, облака.
 */
import { rng } from './look3d-base.js'

const TAU = Math.PI * 2
// Веса кусков; moving, falling, spikes, foes из темы их умножают.
const BASE = { hop: 3, step: 1.6, high: 1.1, long: 1.1, slide: 0, ferry: 0, falling: 0, spikes: 0, foe: 0, bounce: 0.9, bridge: 1 }

export function makeLevel(T, seedIn) {
  const lv = T.level, r = rng((seedIn || T.seed) * 7 + 11)
  const U = (a, b) => a + r() * (b - a)
  const plats = [], route = [], items = [], foes = [], spikes = [], coins = []
  const fwd = (a) => [-Math.sin(a), -Math.cos(a)], right = (a) => [Math.cos(a), -Math.sin(a)]
  // Протяжённость платформы вдоль направления a (для зазора от края до края).
  const extent = (p, a) => {
    if (p.shape === 'round') return p.r
    const d = a - p.yaw
    return Math.abs(Math.cos(d)) * p.d / 2 + Math.abs(Math.sin(d)) * p.w / 2
  }
  function add(o, onRoute = true) {
    const p = { id: plats.length, kind: 'pad', shape: 'box', w: 3, d: 3, r: 1.6, h: 0.7, yaw: 0, move: null, fall: false, bounce: 0, check: -1, ...o }
    plats.push(p)
    if (onRoute) route.push(p.id)
    return p
  }
  // Следующая платформа за prev на зазоре gap по направлению a, выше на dy.
  function next(prev, a, gap, dy, o) {
    const p0 = { shape: 'box', w: 3, d: 3, r: 1.6, yaw: a, ...o }
    const [fx, fz] = fwd(a), dist = extent(prev, a) + gap + extent(p0, a)
    return add({ ...p0, x: prev.x + fx * dist, z: prev.z + fz * dist, y: prev.y + dy })
  }
  const itemOn = (p, k = 0, up = 0.9) => {
    const [fx, fz] = fwd(p.yaw)
    items.push({ x: p.x + fx * k, y: p.y + up, z: p.z + fz * k, plat: p.id, kind: 'goal' })
  }
  const coinArc = (a, b) => {
    for (let k = 1; k <= 3; k++) {
      const u = k / 4
      coins.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u + 0.9 + Math.sin(u * Math.PI) * 1.1, z: a.z + (b.z - a.z) * u, kind: 'coin' })
    }
  }

  // Старт: широкая платформа, контрольная точка 0.
  const round = lv.layout === 'islands'
  let cur = add({ kind: 'start', x: 0, y: 0, z: 0, w: 6, d: 6, r: 3.4, shape: round ? 'round' : 'box', check: 0 })
  let a = 0, checks = 1, lastType = '', zig = 1
  const weights = { ...BASE, slide: 2 * lv.moving, ferry: 1.6 * lv.moving, falling: 2.6 * lv.falling, spikes: 2.6 * lv.spikes, foe: 3 * lv.foes }
  // Обязательные куски: каждое ненулевое из темы встречается хотя бы раз.
  const must = []
  if (lv.moving > 0) must.push(r() < 0.5 ? 'slide' : 'ferry')
  if (lv.falling > 0) must.push('falling')
  if (lv.spikes > 0) must.push('spikes')
  if (lv.foes > 0 && T.foes.length) must.push('foe')
  const picks = []
  const n = lv.length
  for (let i = 0; i < n; i++) {
    // Контрольная точка каждые 4 куска (не первым и не последним).
    if (i > 0 && i % 4 === 0 && i < n - 1) { picks.push('check'); continue }
    let type = ''
    const left = n - i
    if (must.length && (r() < must.length / Math.max(1, left - 1) || left <= must.length + 1)) type = must.splice(Math.floor(r() * must.length), 1)[0]
    else {
      const ks = Object.keys(weights).filter((k) => weights[k] > 0 && (k !== lastType || k === 'hop'))
      let sum = ks.reduce((s, k) => s + weights[k], 0), x = r() * sum
      for (const k of ks) { x -= weights[k]; if (x <= 0) { type = k; break } }
      type = type || 'hop'
    }
    picks.push(type); lastType = type
  }

  let foeN = 0
  const foeKinds = T.foes.length ? T.foes : []
  for (let i = 0; i < picks.length; i++) {
    const type = picks[i]
    // Ход: прямо с качанием, зигзаг, спираль влево с подъёмом, острова врассыпную.
    if (lv.layout === 'line') a = Math.max(-0.45, Math.min(0.45, a + U(-0.22, 0.22)))
    else if (lv.layout === 'zigzag') { if (i % 2 === 0) zig = -zig; a = zig * 0.7 }
    else if (lv.layout === 'spiral') a += U(0.42, 0.55)
    else a += U(-0.8, 0.8)
    // С длинной платформы и мостика дальше по их оси: прыжок с конца, а не с боку через шипы.
    if (cur.kind === 'long' || cur.kind === 'bridge') a = cur.yaw
    const climb = lv.layout === 'spiral' ? 0.55 : 0
    const big = round ? { shape: 'round', r: U(2.4, 3.2) } : {}
    // Перед движущейся платформой и батутом опора не падает: ждать на ней можно.
    if ((type === 'slide' || type === 'ferry' || type === 'bounce') && cur.fall) cur = next(cur, a, U(1.4, 2), climb, { w: 3.2, d: 3.2, ...big })
    const from = cur
    if (type === 'hop') cur = next(cur, a, U(1.6, 2.6), U(-0.4, 0.4) + climb, { w: U(2.8, 3.6), d: U(2.8, 3.6), ...big })
    else if (type === 'step') cur = next(cur, a, U(1.0, 1.6), U(0.85, 1.05), { w: 3, d: 3, ...big })
    else if (type === 'high') cur = next(cur, a, U(1.1, 1.6), U(1.75, 2.0), { w: 3.2, d: 3.2, ...big })
    else if (type === 'long') { cur = next(cur, a, U(3.9, 4.6), U(-0.3, 0) + climb * 0.5, { w: 3.4, d: 3.4, ...big }); coinArc(from, cur) }
    else if (type === 'bridge') cur = next(cur, a, U(1.4, 2), climb, { w: 1.4, d: U(6, 7.5), kind: 'bridge' })
    else if (type === 'falling') {
      for (let k = 0; k < 3; k++) cur = next(cur, a + (k ? U(-0.2, 0.2) : 0), U(1.1, 1.5), climb * 0.4, { w: 2.3, d: 2.3, fall: true, kind: 'fall' })
    } else if (type === 'slide') {
      // Платформа ходит вбок поперёк пути: у линии пути она замирает (край хода), туда и прыгать.
      const amp = U(1.6, 2.2), side = r() < 0.5 ? -1 : 1
      const p = next(cur, a, U(1.5, 2), climb, { w: 2.9, d: 2.9, kind: 'move' })
      const [rx, rz] = right(a)
      p.move = { x: rx * amp * 2 * side, y: 0, z: rz * amp * 2 * side, period: U(4.4, 5.4), phase: r() * 3 }
      cur = next(p, a, U(1.5, 2), climb, { w: 3.2, d: 3.2 })
    } else if (type === 'ferry') {
      // Паром вдоль пути через широкий пролёт: у ближнего края ждёт, везёт к дальнему.
      const span = U(5, 6.5)
      const p = next(cur, a, U(1.2, 1.6), climb, { w: 3, d: 3, kind: 'move' })
      const [fx, fz] = fwd(a)
      p.move = { x: fx * span, y: 0, z: fz * span, period: U(4.5, 5.5), phase: 0 }
      cur = next({ ...p, x: p.x + fx * span, z: p.z + fz * span }, a, U(1.2, 1.6), climb, { w: 3.4, d: 3.4 })
    } else if (type === 'spikes') {
      // Шипы дальше места посадки (4 от ближнего края), между полосами и за ними место для прыжка.
      // Две полосы на 4.8 друг от друга: прыжок через первую приземляется перед второй.
      const two = r() < 0.5, p = next(cur, a, U(1.4, 1.9), climb, { w: 3.6, d: two ? U(12.8, 13.4) : U(8.6, 9.2), kind: 'long' })
      const at0 = -p.d / 2 + 4.1
      spikes.push({ plat: p.id, at: at0, depth: 0.9 })
      if (two) spikes.push({ plat: p.id, at: at0 + 4.8, depth: 0.9 })
      cur = p
    } else if (type === 'foe') {
      const f = foeKinds[foeN++ % foeKinds.length]
      const p = next(cur, a, U(1.4, 2), climb, { w: U(4, 4.8), d: f && f.kind === 'spiky' ? U(11, 12) : U(9, 10.5), kind: 'long' })
      // Враг ходит в дальней части: место посадки (3 от ближнего края) свободно.
      // Колючка ещё дальше и медленнее: перепрыгнуть её двойным с места посадки.
      if (f) foes.push({ plat: p.id, kind: f.kind, def: foeKinds.indexOf(f), mid: f.kind === 'spiky' ? -0.3 : 0.4, range: p.d / 2 - (f.kind === 'spiky' ? 4.3 : 3.4), speed: (f.kind === 'spiky' ? 1 : 1.6) * f.speed, phase: r() * TAU })
      cur = p
    } else if (type === 'bounce') {
      const p = next(cur, a, U(1.4, 1.9), climb, { shape: 'round', r: 1.35, bounce: 4.3, kind: 'bounce' })
      cur = next(p, a, U(0.9, 1.4), U(3.1, 3.5), { w: 3.6, d: 3.6, ...big })
    } else if (type === 'check') {
      cur = next(cur, a, U(1.6, 2.2), climb, { w: 5, d: 5, r: 3, shape: round ? 'round' : 'box', kind: 'check', check: checks++ })
    }
    // Предметы цели: на платформах по ходу (середина, на длинных у концов, на контрольных высоко).
    if (cur.kind === 'long') { itemOn(cur, -cur.d / 2 + 1.3); itemOn(cur, cur.d / 2 - 1.9) }
    else if (cur.kind === 'check') itemOn(cur, 0, 2.3)
    else if (!cur.fall) itemOn(cur)
    // Ряд монет на длинной платформе и на мостике.
    if (cur.kind === 'bridge' || (cur.kind === 'long' && type !== 'spikes')) for (let k = -1; k <= 1; k++) { const [fx, fz] = fwd(cur.yaw); coins.push({ x: cur.x + fx * k * 1.6, y: cur.y + 0.9, z: cur.z + fz * k * 1.6, kind: 'coin' }) }
  }
  // Выход: широкая платформа с дверью, флагом или вершиной.
  a += lv.layout === 'spiral' ? 0.5 : lv.layout === 'line' ? 0 : U(-0.4, 0.4)
  const end = next(cur, a, U(1.6, 2.2), lv.layout === 'spiral' ? 0.8 : 0, { w: 6, d: 6, r: 3.4, shape: round || lv.layout === 'spiral' ? 'round' : 'box', kind: 'goal' })
  const [ex, ez] = fwd(end.yaw)
  const exit = { x: end.x + ex * (end.shape === 'round' ? 1.2 : 1.6), y: end.y, z: end.z + ez * (end.shape === 'round' ? 1.2 : 1.6), plat: end.id }

  // Сердце (жизнь) на средней контрольной точке.
  const mid = plats.filter((p) => p.kind === 'check')
  const hearts = []
  if (mid.length) { const p = mid[Math.floor(mid.length / 2)], [rx, rz] = right(p.yaw); hearts.push({ x: p.x + rx * 1.6, y: p.y + 0.9, z: p.z + rz * 1.6, kind: 'heart' }) }
  // Предметов цели хватает: нужное число плюс запас; лишние убираются с конца, недостающие кладутся рядами.
  const goal = items.filter((it) => it.kind === 'goal')
  if (T.goal.type === 'collect') {
    const want = T.goal.count + 2
    const pads = route.map((id) => plats[id]).filter((p) => !p.fall && p.kind !== 'bounce' && p.kind !== 'move' && p.kind !== 'start')
    for (let k = 0; goal.length < want && k < 200; k++) {
      const p = pads[k % pads.length], [rx, rz] = right(p.yaw), side = (Math.floor(k / pads.length) % 2 ? -1 : 1) * Math.min(1, (p.shape === 'round' ? p.r : p.w / 2) - 0.6)
      const it = { x: p.x + rx * side, y: p.y + 0.9, z: p.z + rz * side, plat: p.id, kind: 'goal' }
      goal.push(it); items.push(it)
    }
  }
  let minY = Infinity, maxY = -Infinity
  for (const p of plats) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y) }
  const floorY = minY - (lv.floor === 'abyss' ? 14 : 6)
  // Середина спирали (для колонны башни) и рамка уровня.
  let cx = 0, cz = 0
  for (const p of plats) { cx += p.x; cz += p.z }
  cx /= plats.length; cz /= plats.length
  let rad = 0
  for (const p of plats) rad = Math.max(rad, Math.hypot(p.x - cx, p.z - cz) + 6)
  const s0 = plats[0]
  return { plats, route, items: [...items, ...hearts], coins, foes, spikes, exit, floorY, minY, maxY, center: [cx, cz], radius: rad, spawn: { x: s0.x, y: s0.y, z: s0.z }, picks, goalCount: goal.length }
}
