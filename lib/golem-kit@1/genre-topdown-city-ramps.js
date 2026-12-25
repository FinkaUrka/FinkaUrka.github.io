/*
 * genre-topdown-city-ramps.js: аркадная езда в городе (genre-topdown.js, arena 'city'): трамплины и их геометрия.
 *
 *   arcadeOn(T)                       // включена ли: тема city.arcade или ?gball=1 в адресе (?gball=0 выключает)
 *   cityRamps(c)                      // трамплины плана: по одному в сквере и в проезде своей парковки
 *   rampSolid(THREE, mods, list)      // опора для машины (look3d-collide.js): ровная земля и трамплины
 *   drawCityRamps(L, list, style)     // рисунок: наклонная плита с полосами, задняя стенка, опоры
 *   cityArcade(L, T, sim)             // всё вместе: Promise<solid | null>, машина героя едет по genre-ballcar.js
 *
 * Машина героя (genre-topdown-city.js arcade) подпрыгивает на ручнике, заносит с подскоком, с трамплина летит.
 * Поток, полиция и прохожие трамплинов не видят (ездят по земле, как раньше); трамплины стоят там, где потока нет.
 * Без аддона Octree (нет файла на сервере) подскок и занос остаются, трамплины не рисуются.
 */
import { P } from './look3d-base.js'
import { loadCollide, makeSolid } from './look3d-collide.js'

// Размер трамплина: полуширина, высота края, полудлина (уклон около 11°: с 15 м/с машина пролетает метров 8).
export const RAMP = { hw: 1.6, h: 1, hd: 2.5 }

export function arcadeOn(T) {
  const q = typeof location !== 'undefined' ? location.search || '' : ''
  if (/[?&]gball=0\b/.test(q)) return false
  return !!(T && T.city && T.city.arcade) || /[?&]gball=1\b/.test(q)
}

// Сквер: середина свободна (деревья по краям), трамплин вдоль квартала, разгон с одной стороны, посадка на другой.
// Своя парковка: в проезде между рядами, к востоку.
export function cityRamps(c) {
  const out = []
  for (const b of c.blocks) {
    if (b.kind === 'park') { const dir = b.id % 2 ? 1 : -1; out.push({ x: b.x - dir * 4.6, z: b.z, dx: dir, dz: 0 }) }
    if (b.id === c.lot0) out.push({ x: b.x - 5.2, z: b.z, dx: 1, dz: 0 })
  }
  return out.map((r) => ({ ...r, ...RAMP, a: Math.atan2(r.dx, r.dz) }))
}

export function rampSolid(THREE, mods, list) {
  const S = makeSolid(THREE, mods)
  S.flat(0)
  for (const r of list) S.ramp(r.x, 0, r.z, r.hw, r.h, r.hd, r.a)
  return S.build()
}

export function drawCityRamps(L, list, style) {
  if (!list.length || !L.parts || !L.parts.mesh) return null
  const future = style === 'future', deck = future ? '#2a2f45' : '#c8692c', band = future ? '#38f0ff' : '#f2c230', post = '#4a3f36'
  const pieces = []
  for (const r of list) {
    const len = r.hd * 2, slope = Math.atan2(r.h, len), l = Math.hypot(len, r.h) / 2, th = 0.07
    const at = (t, y) => [r.x + r.dx * (t - r.hd), y, r.z + r.dz * (t - r.hd)]
    const size = (a, y, w) => (r.dx ? [a, y, w] : [w, y, a])
    const rot = r.dx ? [0, 0, r.dx * slope] : [-r.dz * slope, 0, 0]
    pieces.push(P('flat', deck, size(l, th, r.hw), at(len / 2, r.h / 2 - th), rot))
    for (let k = 1; k < 5; k++) pieces.push(P('flat', band, size(0.12, th + 0.01, r.hw + 0.01), at(len * k / 5, r.h * k / 5 - th * 0.3), rot, future ? 0.9 : 0))
    // Задняя стенка под краем и опоры по бокам.
    pieces.push(P('flat', post, size(0.08, r.h / 2, r.hw), at(len - 0.08, r.h / 2)))
    for (const s of [-1, 1]) {
      const side = r.dx ? [0, 0, s * (r.hw - 0.1)] : [s * (r.hw - 0.1), 0, 0]
      const p = at(len * 0.62, r.h * 0.31)
      pieces.push(P('flat', post, size(0.08, r.h * 0.31, 0.08), [p[0] + side[0], p[1], p[2] + side[2]]))
    }
  }
  const m = L.parts.mesh(pieces)
  m.receiveShadow = true; m.castShadow = L.quality !== 'low'
  L.scene.add(m)
  return m
}

export function cityArcade(L, T, sim) {
  const city = sim.city, c = sim.layout && sim.layout.city
  if (!city || !c || !arcadeOn(T)) return Promise.resolve(null)
  city.arcade(true, null)
  const list = cityRamps(c), G = globalThis.Golem
  const p = loadCollide().then((mods) => {
    if (!mods || !L.THREE) return null
    const S = rampSolid(L.THREE, mods, list)
    drawCityRamps(L, list, c.style)
    city.arcade(true, S)
    L.solid = S
    return S
  }).catch((e) => { console.warn('[city] ramps:', e && e.message); return null })
  return G && typeof G.loading === 'function' ? G.loading(p) : p
}
