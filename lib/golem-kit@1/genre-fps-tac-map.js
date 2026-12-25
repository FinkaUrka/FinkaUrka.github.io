/*
 * genre-fps-tac-map.js: the level of the tactical team mode of the first-person shooter. No three, no DOM.
 *
 *   const lv = makeTacLevel(T)   // T: the theme after normalizeTheme with T.tac; the same seed gives the same map
 *
 * The level has every field the old generator gives (W, H, g, start, yaw, base, points, spawns ...), so the world,
 * the sim and the old team module run on it unchanged, plus lv.tac: the plan of the match for bots, the radar and
 * the dressing (spawns, sites with posts, the graph of places, routes, houses, cover, ground kinds).
 * The grid is the old one: a cell is 2 m; FLOOR, WALL, CRATE (cover 1.1 m: shot over, climbed, not walked through).
 * A plan (genre-fps-tac-plans.js) is scaled to the size of the map, mirrored by the seed, its lanes widen, doors
 * move and cover is scattered by the seed. tacCheck(lv) lists what is wrong with a map; the generator tries the
 * next seeds until the list is empty.
 */
import { CS, FLOOR, WALL, CRATE, rngOf, bfs, walk } from './genre-fps-level.js'
import { TAC_SIZES } from './genre-fps-tac-theme.js'
import { TAC_PLANS, TAC_COVER, PLAN_W, PLAN_H } from './genre-fps-tac-plans.js'

// How a kind of cover stands on the grid: 0 decor (no cell), 1 low cover (CRATE cells), 2 tall cover (WALL cells).
export const TAC_SOLID = { crate: 1, container: 2, car: 1, sandbag: 1, lowwall: 1, barrier: 1, barrel: 1, pallet: 0, stall: 2, bench: 1, dumpster: 1, lamp: 0, tree: 1, planter: 1, table: 1, shelf: 2 }
// Cells along the long side of a kind (the rest take one cell).
const LONG = { car: 2, container: 3, lowwall: 2, sandbag: 2 }
// The longest free line at eye height, metres: anywhere and along the long lane.
export const SIGHT_MAX = 64, SIGHT_LONG = 72
// Height of the ceiling of a house and of a hall, metres (the roof slab lies on it).
export const ROOM_H = 3.4, HALL_H = 5.6, CANOPY_H = 5
const TRIES = 12
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export function makeTacLevel(T) {
  const tac = T.tac || {}, size = TAC_SIZES[tac.size] || TAC_SIZES.medium, name = TAC_PLANS[tac.map] ? tac.map : 'town'
  let best = null
  for (let n = 0; n < TRIES; n++) {
    const lv = build(name, size[0], size[1], (T.seed || 1) + n * 7717, tac.side === 'defend' ? 1 : 0)
    lv.tac.flaws = tacCheck(lv)
    if (!best || lv.tac.flaws.length < best.tac.flaws.length) best = lv
    if (!lv.tac.flaws.length) break
  }
  return best
}

function build(name, W, H, seed, side) {
  const plan = TAC_PLANS[name], cover = TAC_COVER[name], R = rngOf(seed * 7919 + 13), mirror = R() < 0.5
  const N = W * H, g = new Uint8Array(N).fill(WALL), zone = new Uint8Array(N), ground = new Uint8Array(N)
  // busy: nothing may stand here (spawns, doorways, mouths of lanes); fixed: 1 wall of a room, 2 cover or landmark, 3 window sill
  const busy = new Uint8Array(N), fixed = new Uint8Array(N)
  const I = (x, z) => z * W + x, inMap = (x, z) => x > 0 && z > 0 && x < W - 1 && z < H - 1
  const SX = (x) => Math.round((x * W) / PLAN_W), SZ = (z) => Math.round((z * H) / PLAN_H)
  // A rect of the plan in cells of this map. Edges are scaled, so neighbours stay neighbours; the seed mirrors along x.
  const rect = (r, min) => {
    let x0 = Math.max(1, SX(r[0])), x1 = Math.min(W - 2, SX(r[2] + 1) - 1), z0 = Math.max(1, SZ(r[1])), z1 = Math.min(H - 2, SZ(r[3] + 1) - 1)
    if (x1 - x0 + 1 < min) x1 = Math.min(W - 2, x0 + min - 1)
    if (z1 - z0 + 1 < min) z1 = Math.min(H - 2, z0 + min - 1)
    return mirror ? [W - 1 - x1, z0, W - 1 - x0, z1] : [x0, z0, x1, z1]
  }
  const each = (r, fn) => { for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) if (inMap(x, z)) fn(x, z, I(x, z)) }
  const nodes = []
  const addNode = (id, key, type, rr) => { nodes.push({ id, key, c: [(rr[0] + rr[2]) >> 1, (rr[1] + rr[3]) >> 1], links: [], type, rect: rr }); return nodes.length }
  const zoneOf = (id) => nodes.findIndex((n) => n.id === id) + 1

  // ---------- open ground ----------
  const areas = plan.areas.map((a) => ({ ...a, rr: rect(a.r, 2), extra: (a.more || []).map((m) => rect(m, 1)) }))
  for (const a of areas) {
    const zi = addNode(a.id, a.key, a.type, a.rr)
    for (const r of [a.rr, ...a.extra]) each(r, (x, z, k) => { g[k] = FLOOR; if (!zone[k]) zone[k] = zi; ground[k] = a.ground })
  }
  // The seed widens lanes and yards by a cell where a wall stays behind the new strip.
  for (const a of areas) {
    if (a.type !== 'street' && a.type !== 'alley' && a.type !== 'yard') continue
    const [x0, z0, x1, z1] = a.rr, vert = z1 - z0 >= x1 - x0, pick = R(), on = R() < 0.6
    const s = a.type === 'yard' ? Math.floor(pick * 4) : vert ? (pick < 0.5 ? 0 : 1) : pick < 0.5 ? 2 : 3
    if (!on) continue
    const dx = s === 0 ? -1 : s === 1 ? 1 : 0, dz = s === 2 ? -1 : s === 3 ? 1 : 0
    // the strip is a bay: it stops a cell short of both ends of the side
    const strip = s < 2 ? [s === 0 ? x0 - 1 : x1 + 1, z0 + 1, s === 0 ? x0 - 1 : x1 + 1, z1 - 1] : [x0 + 1, s === 2 ? z0 - 1 : z1 + 1, x1 - 1, s === 2 ? z0 - 1 : z1 + 1]
    let ok = strip[2] - strip[0] + strip[3] - strip[1] >= 2
    for (let z = strip[1]; z <= strip[3] && ok; z++) for (let x = strip[0]; x <= strip[2]; x++) {
      const wall = (px, pz) => px >= 1 && pz >= 1 && px <= W - 2 && pz <= H - 2 && g[I(px, pz)] === WALL
      // the strip, the cell behind it and the cells past its ends must be wall
      if (!wall(x, z) || !wall(x + dx, z + dz) || (dx ? !wall(x, z - 1) && z === strip[1] || !wall(x, z + 1) && z === strip[3] : !wall(x - 1, z) && x === strip[0] || !wall(x + 1, z) && x === strip[2])) { ok = false; break }
    }
    if (!ok) continue
    const zi = zoneOf(a.id)
    each(strip, (x, z, k) => { g[k] = FLOOR; zone[k] = zi; ground[k] = a.ground })
    a.rr = [Math.min(x0, strip[0]), Math.min(z0, strip[1]), Math.max(x1, strip[2]), Math.max(z1, strip[3])]
    nodes[zi - 1].rect = a.rr
  }

  // ---------- buildings to walk into ----------
  const rooms = []
  for (const rm of plan.rooms) {
    const rr = rect(rm.r, 4), [x0, z0, x1, z1] = rr, inner = [x0 + 1, z0 + 1, x1 - 1, z1 - 1]
    const zi = rm.area ? addNode(rm.area.id, rm.area.key, rm.area.type, inner) : 0
    each(rr, (x, z, k) => {
      const ring = x === x0 || x === x1 || z === z0 || z === z1
      g[k] = ring ? WALL : FLOOR; fixed[k] = ring ? 1 : 0; zone[k] = ring ? 0 : zi; ground[k] = rm.hall ? 1 : 4; busy[k] = 0
    })
    const doors = []
    for (const [s0, t0, wd0] of rm.doors) {
      const s = mirror ? ({ e: 'w', w: 'e' }[s0] || s0) : s0, horiz = s === 'n' || s === 's', len = horiz ? x1 - x0 + 1 : z1 - z0 + 1
      const wd = Math.max(1, Math.min(wd0 || 1, len - 2)), span = len - 2 - wd
      const t = Math.max(0, Math.min(1, (mirror && horiz ? 1 - t0 : t0) + (R() - 0.5) * 0.24)), at = Math.round(t * span)
      const dx = s === 'w' ? -1 : s === 'e' ? 1 : 0, dz = s === 'n' ? -1 : s === 's' ? 1 : 0
      for (let j = 0; j < wd; j++) {
        const x = horiz ? x0 + 1 + at + j : s === 'w' ? x0 : x1, z = horiz ? (s === 'n' ? z0 : z1) : z0 + 1 + at + j
        if (g[I(x, z)] !== WALL) continue
        // the way out: up to three cells of wall are opened until open ground is met
        const way = []
        let ok = false
        for (let n = 1; n <= 4; n++) {
          const px = x + dx * n, pz = z + dz * n
          if (!inMap(px, pz) || fixed[I(px, pz)]) break
          if (g[I(px, pz)] === FLOOR) { ok = true; break }
          way.push([px, pz])
        }
        if (!ok || way.length > 3) continue
        g[I(x, z)] = FLOOR; fixed[I(x, z)] = 0; zone[I(x, z)] = zi; ground[I(x, z)] = rm.hall ? 1 : 4; busy[I(x, z)] = 1
        for (const [px, pz] of way) { const k = I(px, pz); g[k] = FLOOR; ground[k] = 1; busy[k] = 1 }
        const ox = x + dx * (way.length + 1), oz = z + dz * (way.length + 1)
        if (inMap(ox, oz)) busy[I(ox, oz)] = 1
        busy[I(x - dx, z - dz)] = 1
        doors.push([x, z])
      }
    }
    rooms.push({ rm, rect: rr, inner, doors, sills: [], zi })
  }
  // Window sills: low cells in a wall between the room and open ground, away from the doors.
  for (const h of rooms) {
    const [x0, z0, x1, z1] = h.rect, cand = []
    each(h.rect, (x, z, k) => {
      if (fixed[k] !== 1 || g[k] !== WALL) return
      const horiz = z === z0 || z === z1, vert = x === x0 || x === x1
      if (horiz === vert) return
      const dx = vert ? (x === x0 ? -1 : 1) : 0, dz = horiz ? (z === z0 ? -1 : 1) : 0
      if (!inMap(x + dx, z + dz) || g[I(x + dx, z + dz)] !== FLOOR || !zone[I(x + dx, z + dz)] || g[I(x - dx, z - dz)] !== FLOOR) return
      if (h.doors.some((d) => Math.abs(d[0] - x) + Math.abs(d[1] - z) < 2)) return
      cand.push([x, z, dx, dz])
    })
    for (let n = 0; n < (h.rm.sills || 0) && cand.length; n++) {
      const [x, z, dx, dz] = cand.splice(Math.floor(R() * cand.length), 1)[0]
      if (h.sills.some((s) => Math.abs(s[0] - x) + Math.abs(s[1] - z) < 2)) continue
      g[I(x, z)] = CRATE; fixed[I(x, z)] = 3; busy[I(x + dx, z + dz)] = 1; busy[I(x - dx, z - dz)] = 1
      h.sills.push([x, z])
    }
  }

  // ---------- fixed cover, landmarks, spawns ----------
  const props = [], marks = []
  for (const b of plan.blocks || []) {
    const rr = rect(b.r, 1), w = rr[2] - rr[0] + 1, d = rr[3] - rr[1] + 1
    each(rr, (x, z, k) => { g[k] = WALL; fixed[k] = 2; busy[k] = 1 })
    props.push({ kind: b.kind, c: [rr[0], rr[1]], w, d, yaw: w > d ? Math.PI / 2 : 0, solid: 2 })
  }
  for (const m of plan.marks || []) {
    const rr = rect(m.r, 1)
    each(rr, (x, z, k) => { g[k] = m.kind === 'fountain' ? CRATE : WALL; fixed[k] = 2; busy[k] = 1 })
    marks.push({ kind: m.kind, c: [rr[0], rr[1]], w: rr[2] - rr[0] + 1, d: rr[3] - rr[1] + 1 })
  }
  const spawn = plan.spawn.map((id, s) => {
    const n = nodes[zoneOf(id) - 1], [x0, z0, x1, z1] = n.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cand = []
    each(n.rect, (x, z, k) => { if (g[k] === FLOOR && !busy[k]) cand.push([x, z]) })
    cand.sort((a, b) => Math.hypot(a[0] - cx, (a[1] - cz) * 1.6) - Math.hypot(b[0] - cx, (b[1] - cz) * 1.6) || I(a[0], a[1]) - I(b[0], b[1]))
    const cells = cand.slice(0, 6)
    for (const c of cells) busy[I(c[0], c[1])] = 1
    return { c: cells[0] || n.c, cells, yaw: s ? Math.PI : 0 }
  })
  // Mouths: where two places meet nothing stands.
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    const k = I(x, z)
    if (g[k] !== FLOOR || !zone[k]) continue
    for (const [dx, dz] of D4) { const j = I(x + dx, z + dz); if (g[j] === FLOOR && zone[j] && zone[j] !== zone[k]) { busy[k] = 1; break } }
  }

  // ---------- cover by the seed ----------
  const count = () => { const d = bfs({ W, H, g }, spawn[0].c, walk); let n = 0; for (let i = 0; i < N; i++) if (d[i] >= 0) n++; return n }
  let reach = count()
  // A piece of cover must not seal a passage: the open cells around it stay joined by a walk of a few cells.
  function around(r) {
    const win = [r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4], ring = []
    for (let z = r[1] - 1; z <= r[3] + 1; z++) for (let x = r[0] - 1; x <= r[2] + 1; x++) if (inMap(x, z) && g[I(x, z)] === FLOOR) ring.push(I(x, z))
    if (ring.length < 2) return true
    const seen = new Set([ring[0]]), list = [ring[0]]
    for (let h = 0; h < list.length; h++) {
      const i = list[h], x = i % W, z = (i - x) / W
      for (const [dx, dz] of D4) { const nx = x + dx, nz = z + dz, j = I(nx, nz); if (nx < win[0] || nz < win[1] || nx > win[2] || nz > win[3] || !inMap(nx, nz) || g[j] !== FLOOR || seen.has(j)) continue; seen.add(j); list.push(j) }
    }
    return ring.every((i) => seen.has(i))
  }
  function put(kind, x, z, w, d, yaw) {
    const solid = TAC_SOLID[kind] || 0
    for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) if (!inMap(xx, zz) || g[I(xx, zz)] !== FLOOR || busy[I(xx, zz)]) return false
    const r = [x, z, x + w - 1, z + d - 1]
    if (solid) {
      each(r, (xx, zz, k) => { g[k] = solid === 2 ? WALL : CRATE })
      const now = count()
      if (now !== reach - w * d || !around(r)) { each(r, (xx, zz, k) => { g[k] = FLOOR }); return false }
      reach = now
      each(r, (xx, zz, k) => { fixed[k] = 2 })
    }
    each(r, (xx, zz, k) => { busy[k] = 1 })
    props.push({ kind, c: [x, z], w, d, yaw, solid })
    return true
  }
  const pickOf = (list) => { let r = R() * list.reduce((s, e) => s + e[1], 0); for (const e of list) if ((r -= e[1]) <= 0) return e[0]; return list[0][0] }
  const turn = () => (R() < 0.5 ? Math.PI : 0)
  // A lane: cover on alternating sides every few cells, lamps on the other side.
  function lane(rr, list) {
    const [x0, z0, x1, z1] = rr, vert = z1 - z0 >= x1 - x0, len = vert ? z1 - z0 + 1 : x1 - x0 + 1, wid = vert ? x1 - x0 + 1 : z1 - z0 + 1
    if (len < 4) return
    let s = R() < 0.5 ? 0 : 1
    for (let t = 1 + Math.floor(R() * 2); t < len - 1; t += (wid >= 3 ? 3 : 5) + Math.floor(R() * 3)) {
      const kind = pickOf(list), n = wid >= 3 ? Math.min(LONG[kind] || 1, len - 1 - t) : 1, e = s ? wid - 1 : 0, lamp = R() < 0.6, flip = turn()
      put(kind, vert ? x0 + e : x0 + t, vert ? z0 + t : z0 + e, vert ? 1 : n, vert ? n : 1, (vert ? 0 : Math.PI / 2) + flip)
      if (lamp && wid >= 3) { const o = s ? 0 : wid - 1; put('lamp', vert ? x0 + o : x0 + t + 1, vert ? z0 + t + 1 : z0 + o, 1, 1, vert ? (o ? Math.PI / 2 : -Math.PI / 2) : o ? 0 : Math.PI) }
      s = 1 - s
    }
  }
  // An open place: n pieces at free cells.
  function scatter(rr, list, n) {
    const w0 = rr[2] - rr[0] + 1, d0 = rr[3] - rr[1] + 1
    for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) {
      const kind = pickOf(list), L = LONG[kind] || 1, vert = R() < 0.5, w = vert ? 1 : L, d = vert ? L : 1
      const x = rr[0] + Math.floor(R() * Math.max(1, w0 + 1 - w)), z = rr[1] + Math.floor(R() * Math.max(1, d0 + 1 - d)), flip = turn()
      if (put(kind, x, z, w, d, (vert ? 0 : Math.PI / 2) + flip)) i++
    }
  }
  const sizeOf = (rr) => (rr[2] - rr[0] + 1) * (rr[3] - rr[1] + 1)
  function place(type, rr, a) {
    if (type === 'street' || type === 'alley') return lane(rr, cover[type] || cover.street)
    if (type === 'market') {
      for (let z = rr[1] + 2; z <= rr[3] - 2; z += 3) for (let x = rr[0] + 2; x <= rr[2] - 2; x += 3) { const on = R() < 0.8, q = Math.floor(R() * 4); if (on) put('stall', x, z, 1, 1, (q * Math.PI) / 2) }
      return scatter(rr, cover.market.filter((e) => e[0] !== 'stall'), Math.round(sizeOf(rr) / 14))
    }
    if (type === 'site') {
      // two tall pieces off the middle, then low cover around
      const mx = (rr[0] + rr[2]) >> 1, mz = (rr[1] + rr[3]) >> 1, a1 = Math.floor(R() * 2), a2 = Math.floor(R() * 2)
      put(cover.tall, mx - 2 - a1, mz - 1, 1, 3, 0)
      put(cover.tall, mx + 1, mz + 1 + a2, 3, 1, Math.PI / 2)
      if (a && a.stacks) scatter(rr, [['container', 1]], Math.round(sizeOf(rr) / 26))
      return scatter(rr, cover.site, Math.round(sizeOf(rr) / 9))
    }
    if (type === 'yard') { scatter(rr, cover.yard, Math.round(sizeOf(rr) / 9)); return scatter(rr, [['lamp', 1]], 2) }
    if (type === 'base') return scatter(rr, cover.base, Math.round(sizeOf(rr) / 16))
    scatter(rr, cover[type] || cover.room, Math.max(1, Math.round(sizeOf(rr) / (type === 'room' ? 7 : 8))))
  }
  for (const a of areas) { place(a.type, a.rr, a); for (const m of a.extra) if (sizeOf(m) >= 8) place(a.type === 'yard' ? 'alley' : a.type, m, a) }
  for (const h of rooms) place(h.rm.area ? h.rm.area.type : 'room', h.inner, h.rm)

  // Long sight lines are cut by tall cover across the line, near its middle, until none is longer than the limit.
  const longKey = new Set(nodes.map((n, i) => (n.key === 'tacLong' ? i + 1 : 0)).filter(Boolean))
  for (let n = 0; n < 14; n++) {
    const w = worstSight(W, H, g, (k) => (longKey.has(zone[k]) ? SIGHT_LONG : SIGHT_MAX))
    if (!w) break
    const flat = Math.abs(Math.cos(w.a)) > Math.abs(Math.sin(w.a)), steps = Math.floor(w.m / CS)
    let done = false
    for (let i = 0; i < steps && !done; i++) {
      // from the middle of the line outwards
      const t = steps / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2), x = Math.floor(w.x + 0.5 + Math.cos(w.a) * t), z = Math.floor(w.z + 0.5 + Math.sin(w.a) * t)
      if (t < steps * 0.2 || t > steps * 0.8) continue
      done = (flat ? put(cover.tall, x, z - 1, 1, 3, 0) : put(cover.tall, x - 1, z, 3, 1, Math.PI / 2)) || put(cover.cut, x, z, 1, 1, 0)
    }
    if (!done) break
  }

  // ---------- places: every open cell belongs to one, the graph of neighbours ----------
  const q = []
  for (let i = 0; i < N; i++) if (zone[i] && g[i] !== WALL) q.push(i)
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, z = (i - x) / W
    for (const [dx, dz] of D4) { const j = I(x + dx, z + dz); if (inMap(x + dx, z + dz) && g[j] !== WALL && !zone[j]) { zone[j] = zone[i]; q.push(j) } }
  }
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    const k = I(x, z)
    if (g[k] !== FLOOR || !zone[k]) continue
    for (const j of [k + 1, k + W]) {
      if (g[j] !== FLOOR || !zone[j] || zone[j] === zone[k]) continue
      const a = nodes[zone[k] - 1], b = nodes[zone[j] - 1]
      if (!a.links.includes(b.id)) { a.links.push(b.id); b.links.push(a.id) }
    }
  }
  const nearFree = (c, zi) => {
    let best = c, bd = 1e9
    for (let i = 0; i < N; i++) { if (g[i] !== FLOOR || (zi && zone[i] !== zi)) continue; const x = i % W, z = (i - x) / W, d = Math.hypot(x - c[0], z - c[1]); if (d < bd) { bd = d; best = [x, z] } }
    return best
  }
  nodes.forEach((n, i) => { n.c = nearFree(n.c, i + 1) })

  // ---------- sites: entries, posts, plant spots, grenade lines ----------
  const sight = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3)
    for (let i = 1; i < n; i++) if (g[I(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n))] === WALL) return false
    return true
  }
  const sites = plan.sites.map((s) => {
    const zi = zoneOf(s.area), n = nodes[zi - 1], rr = n.rect
    // the cell of the site next to a lane and the cell of the lane behind it
    const entry = (id) => {
      const zj = zoneOf(id), cells = []
      for (let i = 0; i < N; i++) {
        if (g[i] !== FLOOR || zone[i] !== zi) continue
        const x = i % W, z = (i - x) / W
        for (const [dx, dz] of D4) { const j = I(x + dx, z + dz); if (g[j] === FLOOR && zone[j] === zj) cells.push([x, z, x + dx, z + dz]) }
      }
      if (!cells.length) return null
      const m = cells[cells.length >> 1]
      return { c: [m[0], m[1]], out: [m[2], m[3]], zj }
    }
    const ins = s.enter.map(entry).filter(Boolean), outs = s.back.map(entry).filter(Boolean), gates = [...ins, ...outs]
    const cand = []
    each(rr, (x, z, k) => {
      if (g[k] !== FLOOR || zone[k] !== zi) return
      const cov = D4.map(([dx, dz]) => [x + dx, z + dz]).filter(([cx, cz]) => g[I(cx, cz)] === CRATE || fixed[I(cx, cz)] === 2)
      if (cov.length) cand.push({ c: [x, z], cov })
    })
    // A post: next to cover that stands between the post and the entry it watches.
    const post = (E, taken) => {
      let best = null, bs = -1e9
      for (const p of cand) {
        if (taken.some((t) => Math.abs(t.c[0] - p.c[0]) + Math.abs(t.c[1] - p.c[1]) < 3)) continue
        const dx = E[0] - p.c[0], dz = E[1] - p.c[1], dist = Math.hypot(dx, dz)
        if (dist < 3) continue
        let sc = -Math.abs(dist - 6) * 0.5 + (sight(p.c, E) ? 2 : 0)
        for (const [cx, cz] of p.cov) if ((cx - p.c[0]) * dx + (cz - p.c[1]) * dz > 0) sc += g[I(cx, cz)] === CRATE ? 3 : 1.5
        if (sc > bs) { bs = sc; best = p }
      }
      if (!best) return null
      taken.push(best)
      return { c: best.c, yaw: Math.atan2(-(E[0] - best.c[0]), -(E[1] - best.c[1])) }
    }
    const posts = (list) => { const out = [], taken = []; for (let i = 0; i < 4 && list.length; i++) { const p = post(list[i % list.length].c, taken); if (p) out.push(p) } return out }
    const hold = posts(ins), after = posts([...outs, ...ins])
    const mid = [(rr[0] + rr[2]) / 2, (rr[1] + rr[3]) / 2], far = (c) => gates.every((e) => Math.abs(e.c[0] - c[0]) + Math.abs(e.c[1] - c[1]) >= 3)
    const plant = []
    for (const p of cand.filter((p) => far(p.c)).sort((a, b) => Math.hypot(a.c[0] - mid[0], a.c[1] - mid[1]) - Math.hypot(b.c[0] - mid[0], b.c[1] - mid[1]) || I(a.c[0], a.c[1]) - I(b.c[0], b.c[1]))) {
      if (plant.length < 3 && plant.every((c) => Math.abs(c[0] - p.c[0]) + Math.abs(c[1] - p.c[1]) >= 2)) plant.push(p.c)
    }
    // A grenade goes from the lane, some cells before the entry, to the post that watches this entry.
    const nade = ins.map((e, i) => {
      const d = bfs({ W, H, g }, e.out, (c, x, z) => c === FLOOR && zone[I(x, z)] === e.zj)
      let from = e.out, bd = 1e9
      for (let k = 0; k < N; k++) if (d[k] >= 0 && Math.abs(d[k] - 7) < bd) { bd = Math.abs(d[k] - 7); from = [k % W, (k - (k % W)) / W] }
      return { from, to: (hold[i] || { c: n.c }).c }
    })
    return { id: s.id, key: n.key, c: n.c, rect: rr, plant, hold, post: after, enter: s.enter.slice(), back: s.back.slice(), nade }
  })

  // ---------- houses: rooms and solid blocks of the remaining wall ----------
  const houses = rooms.map((h) => ({ rect: h.rect, kind: 'room', h: h.rm.h || 1, doors: h.doors, sills: h.sills, hall: !!h.rm.hall }))
  const used = new Uint8Array(N), solid = (x, z) => x < W && z < H && g[I(x, z)] === WALL && !fixed[I(x, z)] && !used[I(x, z)]
  // A lot from its top left cell: the biggest rectangle of 7 x 7 cells at most that leaves no strip of one or two
  // cells beside it (a strip is a wall, not a house).
  const strip = (rest) => (rest === 1 || rest === 2 ? 0.5 : 1)
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!solid(x, z)) continue
    const mw = 5 + Math.floor(R() * 3), md = 5 + Math.floor(R() * 3), tall = R() < 0.55
    let L = 0, deep = 99, best = null
    while (L < 15 && solid(x + L, z)) L++
    for (let w = 1; w <= Math.min(L, mw); w++) {
      let dc = 0
      while (dc < 15 && solid(x + w - 1, z + dc)) dc++
      deep = Math.min(deep, dc)
      for (const d of deep > md && deep <= md * 2 ? [md, Math.ceil(deep / 2)] : [Math.min(deep, md)]) {
        const m = Math.min(w, d), sc = w * d * (m >= 3 ? 1 : m === 2 ? 0.6 : 0.3) * strip(L - w) * strip(deep - d)
        if (!best || sc > best.sc) best = { w, d, sc }
      }
    }
    const { w, d } = best
    for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) used[I(xx, zz)] = 1
    houses.push({ rect: [x, z, x + w - 1, z + d - 1], kind: 'solid', h: w >= 2 && d >= 2 && tall ? 2 : 1, doors: [], sills: [] })
  }

  // ---------- the level ----------
  const wx = (cx) => (cx - W / 2 + 0.5) * CS, wz = (cz) => (cz - H / 2 + 0.5) * CS
  const lv = {
    W, H, g, layout: name, roof: false, start: spawn[side].c, yaw: spawn[side].yaw, macros: [], doors: [], depthMax: 1, own: false,
    wx, wz, cellX: (x) => Math.floor(x / CS + W / 2), cellZ: (z) => Math.floor(z / CS + H / 2),
    home: spawn[side].c, exit: null, key: null, obj: null, bossAt: null, lair: null,
    base: spawn[1 - side].c, points: [sites[0].c, nodes[zoneOf('mid') - 1].c, sites[1].c], spawns: spawn[1 - side].cells.slice(),
    garrisons: [], pickups: [], barrels: [], cars: [], ramps: [], far: 0,
    // Roof slabs of the rooms for the real collision geometry (genre-fps-solid.js): box centre, bottom, half sizes.
    slabs: [
      ...rooms.map((h) => ({ r: h.rect, y: h.rm.hall ? HALL_H : ROOM_H, h: h.rm.hall ? 0.4 : 1 })),
      ...areas.filter((a) => a.roof).map((a) => ({ r: [a.rr[0] - 1, a.rr[1] - 1, a.rr[2] + 1, a.rr[3] + 1], y: HALL_H, h: 0.4 })),
      ...areas.filter((a) => a.canopy).map((a) => ({ r: a.rr, y: CANOPY_H, h: 0.25 })),
    ].map((s) => ({ x: (wx(s.r[0]) + wx(s.r[2])) / 2, z: (wz(s.r[1]) + wz(s.r[3])) / 2, y: s.y, h: s.h, hw: ((s.r[2] - s.r[0] + 1) * CS) / 2, hd: ((s.r[3] - s.r[1] + 1) * CS) / 2 })),
  }
  const d0 = bfs(lv, lv.start, walk)
  for (let i = 0; i < N; i++) if (d0[i] > lv.far) lv.far = d0[i]
  lv.tac = {
    layout: name, mirror, seed, spawn, sites, nodes: nodes.map((n) => ({ id: n.id, key: n.key, c: n.c, links: n.links, type: n.type, rect: n.rect })),
    routes: plan.routes, retake: plan.retake, mid: lv.points[1], zone, houses, props, marks, ground,
    // roofs over open places: a hall (a slab on the walls around it) or a light canopy (a garage roof between the walls)
    roofs: areas.filter((a) => a.roof || a.canopy).map((a) => ({ rect: a.rr, kind: a.roof ? 'hall' : 'canopy' })),
  }
  return lv
}

// The free line from the middle of an open cell that is longest over its limit: { x, z, a (angle), m } or null.
function worstSight(W, H, g, limitOf) {
  let best = null, over = 0
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    if (g[z * W + x] !== FLOOR) continue
    const lim = limitOf(z * W + x)
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5
      let px = x + 0.5, pz = z + 0.5, n = 0
      for (; n < 200; n++) { px += dx; pz += dz; if (g[Math.floor(pz) * W + Math.floor(px)] === WALL) break }
      const m = n * 0.5 * CS
      if (m - lim > over) { over = m - lim; best = { x, z, a, m } }
    }
  }
  return best
}

// The longest free line at eye height from the middles of open cells, metres: { max, long } (long: along the long lane).
export function tacSight(lv) {
  const { W, H, g } = lv, t = lv.tac, DIRS = 48
  const longZone = new Set(t.nodes.map((n, i) => (n.key === 'tacLong' ? i + 1 : 0)).filter(Boolean))
  let max = 0, long = 0
  for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
    if (g[z * W + x] !== FLOOR) continue
    const isLong = longZone.has(t.zone[z * W + x])
    for (let k = 0; k < DIRS; k++) {
      const a = (k / DIRS) * Math.PI * 2, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5
      let px = x + 0.5, pz = z + 0.5, n = 0
      for (; n < 200; n++) { px += dx; pz += dz; if (g[Math.floor(pz) * W + Math.floor(px)] === WALL) break }
      const m = n * 0.5 * CS
      if (isLong) { if (m > long) long = m } else if (m > max) max = m
    }
  }
  return { max, long }
}

// What is wrong with a map: an empty list for a good one. Lengths of paths scale with the size of the map.
export function tacCheck(lv) {
  const { W, H, g } = lv, t = lv.tac, N = W * H, k = W / PLAN_W, out = []
  let open = 0
  for (let i = 0; i < N; i++) if (walk(g[i])) open++
  if (open / N < 0.38 || open / N > 0.62) out.push('open ground ' + (open / N).toFixed(2))
  if (t.spawn.some((s) => s.cells.length < 6)) out.push('a base has less than 6 cells')
  const dA = bfs(lv, t.spawn[0].c, walk), dD = bfs(lv, t.spawn[1].c, walk)
  let seen = 0
  for (let i = 0; i < N; i++) if (dA[i] >= 0) seen++
  if (seen !== open) out.push('open ground is not connected: ' + (open - seen))
  const zi = (id) => t.nodes.findIndex((n) => n.id === id) + 1
  for (const s of t.sites) {
    const i = s.c[1] * W + s.c[0], a = dA[i] * CS, d = dD[i] * CS
    if (!(a >= 70 * k && a <= 115 * k)) out.push('attack to ' + s.id + ': ' + a + ' m')
    if (!(d >= 24 * k && d <= 50 * k)) out.push('defence to ' + s.id + ': ' + d + ' m')
    if (s.enter.length < 2) out.push('site ' + s.id + ' has less than two entries')
    for (const id of s.enter) {
      const z = zi(id), d2 = bfs(lv, t.spawn[0].c, (c, x, zz) => walk(c) && t.zone[zz * W + x] !== z)
      if (d2[i] < 0) out.push('site ' + s.id + ' is cut off without ' + id)
    }
    const cov = t.props.filter((p) => p.solid && p.c[0] >= s.rect[0] && p.c[0] <= s.rect[2] && p.c[1] >= s.rect[1] && p.c[1] <= s.rect[3]).length
    if (cov < 4) out.push('site ' + s.id + ' has ' + cov + ' covers')
    if (s.hold.length < 3 || s.post.length < 3 || s.plant.length < 2 || s.nade.length < 2) out.push('site ' + s.id + ' posts: ' + [s.hold.length, s.post.length, s.plant.length, s.nade.length].join(' '))
  }
  const ab = bfs(lv, t.sites[0].c, walk)[t.sites[1].c[1] * W + t.sites[1].c[0]] * CS
  if (!(ab >= 40 * k && ab <= 75 * k)) out.push('A to B: ' + ab + ' m')
  const sg = tacSight(lv)
  if (sg.max > SIGHT_MAX || sg.long > SIGHT_LONG) out.push('sight ' + sg.max + ' m, long ' + sg.long + ' m')
  if (t.props.length < Math.round(120 * Math.min(1, N / (PLAN_W * PLAN_H)))) out.push('props: ' + t.props.length)
  const rooms = t.houses.filter((h) => h.kind === 'room')
  if (rooms.filter((h) => h.doors.length >= 2).length < 5 || rooms.some((h) => h.doors.length < 2)) out.push('rooms with two doors: ' + rooms.filter((h) => h.doors.length >= 2).length + ' of ' + rooms.length)
  if (t.nodes.length < 12 || t.nodes.length > 18) out.push('places: ' + t.nodes.length)
  for (const list of [...Object.values(t.routes), ...Object.values(t.retake)]) for (const r of list) for (let n = 0; n + 1 < r.length; n++) {
    const a = t.nodes.find((x) => x.id === r[n])
    if (!a || !a.links.includes(r[n + 1])) out.push('route breaks: ' + r[n] + ' to ' + r[n + 1])
  }
  return out
}

// The map as text (debug and tests): # wall, . floor, o low cover, capital letters for sites and bases.
export function tacText(lv) {
  const { W, H, g } = lv, t = lv.tac, rows = []
  for (let z = 0; z < H; z++) { let s = ''; for (let x = 0; x < W; x++) s += g[z * W + x] === WALL ? '#' : g[z * W + x] === CRATE ? 'o' : t.ground[z * W + x] === 4 ? ',' : '.'; rows.push(s) }
  const mark = (c, ch) => { rows[c[1]] = rows[c[1]].slice(0, c[0]) + ch + rows[c[1]].slice(c[0] + 1) }
  for (const s of t.sites) mark(s.c, s.id)
  mark(t.spawn[0].c, 'T'); mark(t.spawn[1].c, 'D')
  return rows.join('\n')
}
