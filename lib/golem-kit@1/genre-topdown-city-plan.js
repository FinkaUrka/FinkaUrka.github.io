/*
 * genre-topdown-city-plan.js: план города движка genre-topdown.js (arena: 'city') без three и DOM.
 *
 * Сетка кварталов nx на nz, между ними и вокруг дороги в две полосы (правостороннее движение), у каждого
 * квартала тротуар. Квартал: дома (южный ряд высокий, северный низкий: камера смотрит с юга, высокий дом на
 * северной кромке закрыл бы улицу за собой), парковка с машинами или сквер с деревьями. Места-входы (магазин,
 * банк, больница, гараж, убежище) на южном тротуаре своего дома. Море с севера (стиль vice).
 * Для боя кварталы домов: стены LAY.blocks (house), деревья сквера: укрытия LAY.covers; сетка обхода общая.
 *
 * Бизнесы темы (city.businesses): такие же входы, вид места biz (поля look, price, income, every), идут после мест.
 * Светофоры (city.lights): у перекрёстков с тремя и четырьмя улицами (light: true); сигнал по времени боя считает
 * lightOf: улицы вдоль x и вдоль z горят зелёным по очереди, соседние перекрёстки в противофазе («зелёная волна»).
 *
 *   cityLayout(T, { rngOf, makeNav }) -> план арены с полем city { X, Z, nodes, blocks, places, bays, ... }
 *   Перекрёсток: узел { id, i, j, x, z, nb: [соседние узлы] }. Полоса ребра a->b: осевая плюс LANE вправо по ходу.
 *   nearNode, driveGo (куда рулить к точке по дорогам), loopPoint (точка тротуара вокруг квартала), walkSpot, roadSpot.
 */
import { streetProps, propCovers } from './genre-topdown-city-props.js'

export const ROAD = 7, LANE = 1.75, WALK = 2.5, BX = 18, BZ = 14, EDGE = 2
// Этаж дома улицы с уровня глаз (city.eye), м.
export const EYE_FLOOR = 3.1
// Шаг сетки дорог по x и по z.
export const PX = BX + 2 * WALK + ROAD, PZ = BZ + 2 * WALK + ROAD
// Петля тротуара вокруг квартала: полуразмеры (середина тротуара) и длина.
export const LOOP_X = BX / 2 + WALK / 2, LOOP_Z = BZ / 2 + WALK / 2, LOOP = 4 * (LOOP_X + LOOP_Z)

// Светофор: зелёный и жёлтый одной улицы (с); круг: две улицы по очереди.
export const LIGHT_GREEN = 5, LIGHT_AMBER = 1.5
/** Сигнал перекрёстка n для улицы по оси ax (0: вдоль x, 1: вдоль z) в момент t: 0 зелёный, 1 жёлтый, 2 красный. */
export function lightOf(n, ax, t) {
  const half = LIGHT_GREEN + LIGHT_AMBER, u = (((t + n.off) % (2 * half)) + 2 * half) % (2 * half), on = u < half ? 0 : 1
  return on !== ax ? 2 : u - on * half < LIGHT_GREEN ? 0 : 1
}

export const citySize = (nx, nz) => [nx * PX / 2 + ROAD / 2 + EDGE, nz * PZ / 2 + ROAD / 2 + EDGE]

export function cityLayout(T, { rngOf, makeNav }) {
  const C = T.city, nx = C.nx, nz = C.nz, R = rngOf(T.seed * 53 + 11), [W, D] = citySize(nx, nz)
  const X = Array.from({ length: nx + 1 }, (_, i) => -nx * PX / 2 + i * PX), Z = Array.from({ length: nz + 1 }, (_, j) => -nz * PZ / 2 + j * PZ)
  const nodes = []
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) nodes.push({ id: j * (nx + 1) + i, i, j, x: X[i], z: Z[j], nb: [], light: false, off: ((i + j) % 2) * (LIGHT_GREEN + LIGHT_AMBER) })
  for (const n of nodes) { if (n.i > 0) n.nb.push(n.id - 1); if (n.i < nx) n.nb.push(n.id + 1); if (n.j > 0) n.nb.push(n.id - nx - 1); if (n.j < nz) n.nb.push(n.id + nx + 1) }
  if (C.lights) for (const n of nodes) n.light = n.nb.length > 2
  const blocks = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) blocks.push({ id: j * nx + i, i, j, x: (X[i] + X[i + 1]) / 2, z: (Z[j] + Z[j + 1]) / 2, kind: 'houses', lots: [], places: [] })
  // Парковка у середины города (там старт героя), остальные парковки и скверы по зерну.
  const nb = blocks.length, byMid = blocks.slice().sort((a, b) => Math.hypot(a.x, a.z + 1) - Math.hypot(b.x, b.z + 1) || a.id - b.id)
  const lot0 = byMid[0]
  lot0.kind = 'parking'
  const rest = blocks.filter((b) => b !== lot0)
  for (let i = rest.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); const t = rest[i]; rest[i] = rest[k]; rest[k] = t }
  const lots = nb <= 6 ? 0 : nb <= 12 ? 1 : 2, parks = nb <= 6 ? 0 : nb <= 12 ? 1 : 2
  rest.slice(0, lots).forEach((b) => { b.kind = 'parking' })
  rest.slice(lots, lots + parks).forEach((b) => { b.kind = 'park' })
  const houses = rest.slice(lots + parks)
  // Места: по одному на квартал домов, дальше вторым входом; ближние к середине первыми.
  houses.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id)
  const biz = (C.businesses || []).map((p) => ({ kind: 'biz', name: p.name, look: p.kind, price: p.price, income: p.income, every: p.every }))
  const places = C.places.concat(biz).slice(0, houses.length * 2).map((p, k) => {
    const b = houses[k % houses.length], slot = k < houses.length ? 0 : 1, x = b.x + (slot ? BX / 4 : -BX / 4), car = p.kind === 'garage'
    const pl = { ...p, b: b.id, slot, x, z: b.z + BZ / 2 + (car ? WALK - 0.3 : 1.3), r: car ? 3 : 1.5, door: [x, b.z + BZ / 2] }
    b.places.push(pl)
    return pl
  })
  // Дома квартала: два ряда. С местом южный ряд из двух домов (по входу на дом), иначе из двух или трёх.
  const tall = C.style === 'future' ? [7, 8] : C.style === 'vice' ? [4, 5] : [5, 6]
  for (const b of blocks) {
    if (b.kind !== 'houses') continue
    for (const row of [0, 1]) {
      const cuts = row && b.places.length ? [-BX / 2, 0, BX / 2] : R() < 0.5 ? [-BX / 2, -1 + R() * 2, BX / 2] : [-BX / 2, -3.6 + R() * 1.2, 2.4 + R() * 1.2, BX / 2]
      for (let k = 0; k + 1 < cuts.length; k++) {
        const x0 = cuts[k], x1 = cuts[k + 1], pl = row ? b.places.find((p) => p.x > b.x + x0 && p.x < b.x + x1) : null
        const h0 = row ? (pl ? 4.4 + R() : tall[0] + R() * tall[1]) : 2.8 + R() * 1.4
        // Улица с уровня глаз (city.eye): камера смотрит со всех сторон, дома в 2-6 этажей (EYE_FLOOR м) по зерну.
        const h = C.eye ? EYE_FLOOR * (2 + Math.floor(((h0 * 7.31) % 1) * (pl ? 3 : 5))) + 0.5 : h0
        b.lots.push({ x: b.x + (x0 + x1) / 2, z: b.z + (row ? BZ / 4 : -BZ / 4), hw: (x1 - x0) / 2, hd: BZ / 4, h, row, tone: Math.floor(R() * 5), place: pl ? pl.look || pl.kind : '' })
      }
    }
  }
  // Парковка: восемь мест в два ряда, часть занята; сквер: деревья-укрытия.
  const bays = [], covers = []
  for (const b of blocks) {
    if (b.kind === 'parking') for (const dz of [-3.2, 3.2]) for (const dx of [-6.3, -2.1, 2.1, 6.3]) bays.push({ b: b.id, x: b.x + dx, z: b.z + dz, a: dz < 0 ? -Math.PI / 2 : Math.PI / 2, own: b === lot0 && dz > 0 && dx === 2.1, used: b === lot0 && dz > 0 && dx === 2.1 ? true : R() < (C.eye ? 0.8 : 0.6) })
    if (b.kind === 'park') for (const [dx, dz] of [[-6, -4], [0, -4.6], [6, -3.6], [-5.4, 4], [1, 4.4], [6.4, 3.4]]) covers.push({ x: b.x + dx + (R() - 0.5), z: b.z + dz + (R() - 0.5), r: 0.55 })
  }
  // Улица с уровня глаз: мелочи улицы твёрдые (genre-topdown-city-props.js), их круги идут в укрытия.
  const props = C.eye ? streetProps({ blocks, places, nodes, W, D }, rngOf(T.seed * 61 + 5), { tree: C.style === 'vice' ? 'palm' : 'tree' }) : []
  covers.push(...propCovers(props))
  const L = {
    kind: 'city', n: 1, hs: W, w: W, d: D, covers, barrels: [], links: [], door: null, path: null, ring: 6,
    blocks: blocks.filter((b) => b.kind === 'houses').map((b) => ({ x: b.x, z: b.z, w: BX / 2, d: BZ / 2, house: true })),
    gates: [{ x: 0, z: -D }, { x: -W, z: 0 }, { x: W, z: 0 }, { x: 0, z: D }],
    // Старт героя: на парковке рядом со своей машиной.
    start: [lot0.x + 0.1, lot0.z + 2.9],
  }
  L.blocks.gaps = []
  L.home = L.start
  L.city = { nx, nz, X, Z, W, D, nodes, blocks, places, bays, lot0: lot0.id, sea: !!C.sea, style: C.style, lights: C.lights || 0, props }
  // Проверка: старт и входы свободны на сетке обхода (дома не закрыли их).
  const nav = makeNav(L)
  if (!nav.free(L.start[0], L.start[1])) L.start = nav.near(L.start[0], L.start[1])
  return L
}

// Ближайший перекрёсток к точке.
export function nearNode(c, x, z) {
  const i = Math.max(0, Math.min(c.nx, Math.round((x - c.X[0]) / PX))), j = Math.max(0, Math.min(c.nz, Math.round((z - c.Z[0]) / PZ)))
  return c.nodes[j * (c.nx + 1) + i]
}
// Точка на дороге (а не во дворе квартала).
export const onRoad = (c, x, z) => Math.abs(x - nearNode(c, x, z).x) <= ROAD / 2 || Math.abs(z - nearNode(c, x, z).z) <= ROAD / 2

// Точка на правой полосе ребра a -> b: доля пути t и отступ от осевой вправо off.
export function lanePoint(a, b, t, off = LANE) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l
  return [a.x + dx * t - uz * off, a.z + dz * t + ux * off, Math.atan2(uz, ux)]
}

/**
 * Куда рулить машине из (x, z) с курсом a к точке (tx, tz) по дорогам: сама точка, если она рядом или на этой
 * же улице; на улице: край ближнего по пути перекрёстка на своей полосе; на перекрёстке: начало полосы улицы,
 * что ведёт к цели, а когда оно позади: край следующего перекрёстка. Перекрёсток сзади дороже: разворот медленный.
 */
export function driveGo(c, x, z, a, tx, tz) {
  const dx = tx - x, dz = tz - z
  if (Math.abs(dx) + Math.abs(dz) < 15) return [tx, tz]
  const n0 = nearNode(c, x, z), fx = Math.cos(a), fz = Math.sin(a), rx = x - n0.x, rz = z - n0.z
  // На одной улице с целью, и цель не за домами: прямо к ней.
  if ((Math.abs(dz) < 4 && Math.abs(rz) < ROAD) || (Math.abs(dx) < 4 && Math.abs(rx) < ROAD)) return [tx, tz]
  const cost = (n) => Math.abs(n.x - tx) + Math.abs(n.z - tz)
  // Точка на полосе у перекрёстка n по ходу (ux, uz): на k метров от его середины (минус: до него).
  const lane = (n, ux, uz, k) => [n.x + ux * k - uz * LANE, n.z + uz * k + ux * LANE]
  if (Math.hypot(rx, rz) < ROAD) {
    // На перекрёстке: сосед, от которого ближе всего к цели; прямо чуть дешевле, назад дороже.
    let best = null, bc = 1e9
    for (const id of n0.nb) {
      const n = c.nodes[id], ux = Math.sign(n.x - n0.x), uz = Math.sign(n.z - n0.z), dot = ux * fx + uz * fz, k = cost(n) + (dot < -0.5 ? 14 : dot > 0.7 ? -2 : 0)
      if (k < bc) { bc = k; best = n }
    }
    const ux = Math.sign(best.x - n0.x), uz = Math.sign(best.z - n0.z)
    return rx * ux + rz * uz < ROAD / 2 + 1.5 ? lane(n0, ux, uz, ROAD / 2 + 3.5) : lane(best, ux, uz, -ROAD / 2 - 1)
  }
  // На улице между двумя перекрёстками: один из её концов.
  const horiz = Math.abs(rz) <= Math.abs(rx), other = horiz ? c.nodes[n0.id + (rx > 0 ? 1 : -1)] : c.nodes[n0.id + (rz > 0 ? 1 : -1) * (c.nx + 1)]
  let best = n0, bc = 1e9
  for (const n of [n0, other]) {
    if (!n || (horiz ? n.j !== n0.j : n.i !== n0.i)) continue
    const k = Math.hypot(n.x - x, n.z - z) + cost(n) + ((n.x - x) * fx + (n.z - z) * fz < -1 ? 14 : 0)
    if (k < bc) { bc = k; best = n }
  }
  return horiz ? lane(best, Math.sign(best.x - x) || 1, 0, -ROAD / 2 - 1) : lane(best, 0, Math.sign(best.z - z) || 1, -ROAD / 2 - 1)
}

// Точка тротуара вокруг квартала b на расстоянии s по петле (по часовой с северо-западного угла): [x, z, ux, uz].
export function loopPoint(b, s) {
  s = ((s % LOOP) + LOOP) % LOOP
  const w = 2 * LOOP_X, h = 2 * LOOP_Z
  if (s < w) return [b.x - LOOP_X + s, b.z - LOOP_Z, 1, 0]
  if (s < w + h) return [b.x + LOOP_X, b.z - LOOP_Z + (s - w), 0, 1]
  if (s < 2 * w + h) return [b.x + LOOP_X - (s - w - h), b.z + LOOP_Z, -1, 0]
  return [b.x - LOOP_X, b.z + LOOP_Z - (s - 2 * w - h), 0, -1]
}
// Углы петли по порядку обхода: расстояние s каждого.
export const LOOP_CORNERS = [0, 2 * LOOP_X, 2 * LOOP_X + 2 * LOOP_Z, 4 * LOOP_X + 2 * LOOP_Z]
// Сосед квартала через дорогу, если идти прямо из угла k в сторону dir (+1 по часовой): квартал или null.
export function loopNeighbor(c, b, k, dir) {
  // Сторона, которой пришли в угол: по часовой прошлая (k - 1), против часовой сама k; её направление и есть курс.
  const side = dir > 0 ? (k + 3) % 4 : k, [, , ux, uz] = loopPoint(b, LOOP_CORNERS[side] + 1), i = b.i + ux * dir, j = b.j + uz * dir
  return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? null : c.blocks[j * c.nx + i]
}
// Случайная точка тротуара: [x, z, квартал].
export function walkSpot(c, R) { const b = c.blocks[Math.floor(R() * c.blocks.length)], p = loopPoint(b, R() * LOOP); return [p[0], p[1], b.id] }
// Случайное место на полосе: { x, z, a, from, to } не ближе min к точке (hx, hz); null, если не нашлось.
export function roadSpot(c, R, hx, hz, min = 0, max = 1e9) {
  for (let tries = 0; tries < 24; tries++) {
    const a = c.nodes[Math.floor(R() * c.nodes.length)], b = c.nodes[a.nb[Math.floor(R() * a.nb.length)]], p = lanePoint(a, b, 0.25 + R() * 0.5), d = Math.hypot(p[0] - hx, p[1] - hz)
    if (d >= min && d <= max) return { x: p[0], z: p[1], a: p[2], from: a.id, to: b.id }
  }
  return null
}
