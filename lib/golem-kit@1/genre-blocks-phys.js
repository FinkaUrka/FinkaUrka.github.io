/*
 * genre-blocks-phys.js: the living world of the block world engine (genre-blocks.js), theme field world.physics.
 * No three, no DOM: the same code runs in the browser and in node tests (tests/golemBlocksPhys.test.mjs).
 *
 *   const phys = makePhys(T, sim)
 *   phys.on                               // T.world.physics; false: every method is empty, the world is as before
 *   phys.touch(x, y, z)                   // a cell changed: wake it and its 6 neighbours
 *   phys.wet(x, y, z)                     // an empty cell next to a liquid fills, the liquid then spreads by steps
 *   phys.cut(x, y, z, own)                // a natural trunk cell is gone: the tree may fall, its leaves decay
 *   phys.light(x, y, z, sec)              // light the fuse of a keg
 *   phys.blast(x, y, z, r, { dmg, src })  // a ragged crater; harder blocks break closer to the centre
 *   phys.step(dt)   phys.settle()         // settle: finish falls, flows and felled trees at once (before a save)
 *   phys.falling [{ id, key, x, y, z, vy }]   phys.fuses [{ x, y, z, t, T }]   // read by the view
 *
 * Woken cells wait in a queue: up to PHYS.perTick of them are looked at every PHYS.tick seconds, so a column of
 * sand comes down block after block and a blast never stalls a frame. What a woken cell does:
 *   a loose block (sand, gravel) with nothing solid below turns into a falling body and lands as a block again;
 *   a liquid next to an empty cell flows into it, one layer per PHYS.flowWater (lava: PHYS.flowLava) seconds;
 *   lava that meets another liquid turns into dark rock;
 *   a natural trunk checks its tree: with no ground under any of its cells the trunk breaks from the cut upwards;
 *   a keg next to lava lights up.
 * Blocks placed by the player (sim.S.placed) are never a part of a tree: a house of logs does not fall.
 * After a blast, around the knocked out cells: a clump with no link to the ground falls (up to CLUMP blocks within
 * NEAR cells of the crater, a big one block by block over a few frames, the rest breaks apart when bodies run out);
 * a house of world.houses (sim.gen.houses) near the blast loses the columns that no longer stand on the ground.
 * Every cell a delayed drop or a crumble empties is a void: its neighbours are checked again the next tick, so an eave,
 * a roof plank or a wall piece that held on to a fallen column comes down too and nothing stays in the air.
 * Events: fall, thud, fell, flow, quench, fuse, tick, explode { x, y, z, r, n, cells: up to 40 [x, y, z, key] }.
 */
import { GRAV, HERO_W, HERO_H, BIOMES } from './genre-blocks-data.js'
import { hash, rng } from './genre-blocks-gen.js'

export const PHYS = { tick: 0.05, perTick: 64, fallMax: 24, fuse: 2.2, chain: [0.25, 0.6], kegR: 3.4, kegDmg: 10, dropChance: 0.3, treeCap: 64, leafReach: 4, flowWater: 0.12, flowLava: 0.5, flowMax: 160 }
// Up to CELLS broken blocks go to the view with the explode event; one blast per GATE seconds; leaves within
// LEAF_AREA of a fallen trunk are looked at LEAF_WAIT seconds after its last log; a body faster than CRUSH_V hurts.
// After a blast a clump of up to CLUMP solid blocks with no link to the ground falls (a column of dirt left in the air,
// a slab on a blown pillar). The search stays within NEAR cells of the crater. Up to CLUMP_NOW blocks fall at once; a
// bigger clump goes as delayed drops, layer by layer from the bottom (DROP_WAIT, then DROP_STEP per layer): a drop
// waits up to DROP_PATIENCE for a free falling body, then the block breaks apart into chips.
const CLUMP = 320, CLUMP_NOW = 40, NEAR = 7, DROP_WAIT = 0.1, DROP_STEP = 0.06, DROP_PATIENCE = 0.6
// A house of world.houses stands on its foundation: a column of its footprint whose floor is gone, or with air within
// HOUSE_DEPTH cells under the floor, comes down (floor, walls, roof); the columns that still stand stay, cut clean.
// HOUSE_UP: the floor, four rows of wall, the roof and the parapet.
const HOUSE_DEPTH = 3, HOUSE_UP = 6
// A falling house does not go down as one slab: every column waits its own HOUSE_LAG (up to), and a wall or roof cell
// above the floor breaks into chips instead of falling with HOUSE_CRUMBLE chance.
const HOUSE_LAG = 0.35, HOUSE_CRUMBLE = 0.3
const CELLS = 40, GATE = 0.12, LEAF_AREA = 5, LEAF_WAIT = 0.35, FELL_EVERY = 0.05, CRUSH_V = 6, TICK_SLOW = 0.45, TICK_FAST = 0.16
// Four sides, down, up.
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]]
const r1 = (v) => Math.round(v * 10) / 10 + 0

// How much of the blast radius a block takes away: soft ground breaks far, rock near, metal and ores nearer still.
export function blastResist(b) {
  const k = b.hard < 1 ? 0 : b.hard < 2.5 ? 0.2 : b.hard < 4.5 ? 0.4 : 0.8
  return b.mat === 'metal' ? Math.max(0.6, k) : k
}

export function makePhys(T, sim) {
  const on = !!(T.world && T.world.physics)
  const falling = [], fuses = []
  if (!on) { const no = () => false; return { on, falling, fuses, touch: no, wet: no, cut: no, light: no, blast: no, step: no, settle: no, reset: no, busy: no, trunk: no, rnd: no } }

  const BL = T.reg.blocks
  const LOOSE = new Uint8Array(256), BOOM = new Uint8Array(256), TRUNK = new Uint8Array(256), CROWN = new Uint8Array(256)
  BL.forEach((b, i) => { if (b) { LOOSE[i] = b.loose ? 1 : 0; BOOM[i] = b.boom ? 1 : 0 } })
  // Trees of the theme biomes: a trunk falls, a crown decays (a cactus and a crystal are all trunk).
  for (const k of T.world.biomes) for (const t of [BIOMES[k].tree, BIOMES[k].tree2]) {
    if (!t) continue
    const tr = sim.idOf[t.trunk], cr = sim.idOf[t.crown]
    if (tr !== undefined) TRUNK[tr] = 1
    if (cr !== undefined && cr !== tr) CROWN[cr] = 1
  }
  const rock = sim.idOf.darkrock

  const queue = new Set(), batch = []
  const flows = new Map()   // liquid id -> { id, key, front, next, t, every, left }
  const jobs = []           // delayed breaks { at, i, why, own }
  const doomed = new Set()  // cells that already wait for their break
  const pending = []        // blasts that wait for the gate
  const seeds = []          // x, y, z of trunk cells that are gone: the leaves around are checked later
  const group = [], seen = new Set(), dist = new Map(), reach = []
  const gone = [], clump = [], held = new Map(), box = [0, 0, 0, 0, 0], cols = [], voids = []
  let fill = 0
  let uid = 1, clock = 0, tickT = 0, lastBlast = -9, leafT = 0, R = rng(1), settling = false

  function reset() {
    falling.length = 0; fuses.length = 0; batch.length = 0; jobs.length = 0; pending.length = 0; seeds.length = 0; voids.length = 0
    queue.clear(); flows.clear(); doomed.clear()
    uid = 1; clock = 0; tickT = 0; lastBlast = -9; leafT = 0; settling = false
    R = rng(T.seed * 29 + 3)
  }
  const busy = () => falling.length > 0 || fuses.length > 0 || queue.size > 0 || flows.size > 0 || jobs.length > 0 || pending.length > 0 || seeds.length > 0 || voids.length > 0

  function wake(W, x, y, z) { if (y > 0 && W.inside(x, y, z)) { const i = W.idx(x, y, z); if (W.data[i]) queue.add(i) } }
  function touch(x, y, z) {
    const W = sim.world
    wake(W, x, y, z)
    for (let d = 0; d < 6; d++) wake(W, x + SIDES[d][0], y + SIDES[d][1], z + SIDES[d][2])
    return true
  }

  // ---------- falling blocks ----------
  const overX = (H, x, z) => x + 1 > H.x - HERO_W && x < H.x + HERO_W && z + 1 > H.z - HERO_W && z < H.z + HERO_W
  // The block is at the body of the hero, not under his feet (a block he rides down on stays a block).
  const overHero = (x, y, z) => { const H = sim.S.hero; return overX(H, x, z) && y < H.y + HERO_H && y + 1 > H.y + 0.6 }
  // The lowest free cell of the column, from y down.
  function restY(W, x, y, z) { while (y > 1 && !W.SOLID[W.get(x, y - 1, z)]) y--; return y }
  // The block does not land: it turns into an item (the hero never gets walled in).
  function spill(b, y, toHero) {
    const blk = BL[b.bid], drop = blk.drop === undefined ? blk.key : blk.drop
    if (drop && sim.bodies) sim.drops.spawn(drop, 1, b.x + 0.5, y + 0.5, b.z + 0.5, {})
    else if (drop && toHero && !sim.creative && sim.room(drop) > 0) { sim.give(drop, 1); sim.emit('pickup', { key: drop, n: 1, x: b.x + 0.5, y: y + 0.5, z: b.z + 0.5 }); sim.goal.got(drop, 1) }
    sim.emit('thud', { x: b.x, y: r1(y), z: b.z, key: b.key, soft: 1 })
  }
  function land(W, b, y) {
    while (y < W.H - 1 && W.SOLID[W.get(b.x, y, b.z)]) y++
    const hero = overHero(b.x, y, b.z)
    if (hero || y >= W.H - 1 || sim.mobs.inCell(b.x, y, b.z)) return spill(b, y, hero)
    W.set(b.x, y, b.z, b.bid)
    if (b.placed) sim.mark(W.idx(b.x, y, b.z), b.key)
    // The hero rode the block down and his feet sank into it by a step of the fall: he stands on top.
    const H = sim.S.hero
    if (overX(H, b.x, b.z) && H.y < y + 1 && H.y > y) { H.y = y + 1; if (H.vy < 0) H.vy = 0 }
    sim.emit('thud', { x: b.x, y, z: b.z, key: b.key })
    touch(b.x, y, b.z)
  }
  function fall(W, x, y, z, id) {
    const i = W.idx(x, y, z), b = { id: uid++, bid: id, key: BL[id].key, x, y, z, vy: 0, placed: sim.S.placed.has(i) }
    W.set(x, y, z, 0)
    sim.unmark(i)
    sim.emit('fall', { x, y, z, key: b.key })
    // A plant on top has nothing to stand on.
    if (W.SEE[W.get(x, y + 1, z)] === 3) sim.breakBlock(x, y + 1, z, 'decay')
    if (settling || falling.length >= PHYS.fallMax) land(W, b, restY(W, x, y, z))
    else falling.push(b)
    wet(x, y, z)
    touch(x, y, z)
  }
  function stepBodies(W, dt) {
    const g = GRAV * T.world.gravity
    // Oldest first: the lower block of a column lands before the one above it.
    for (let k = 0; k < falling.length; k++) {
      const b = falling[k]
      b.vy = Math.max(-30, b.vy - g * dt)
      const ny = b.y + b.vy * dt
      let rest = -1
      for (let c = Math.ceil(b.y) - 1; c >= Math.floor(ny); c--) if (W.SOLID[W.get(b.x, c, b.z)]) { rest = c + 1; break }
      if (rest >= 0) { falling.splice(k--, 1); land(W, b, rest); continue }
      b.y = ny
      if (overHero(b.x, b.y, b.z)) {
        falling.splice(k--, 1)
        spill(b, b.y, true)
        if (b.vy < -CRUSH_V) sim.hurt(1, b.x + 0.5, b.z + 0.5, 'crush')
      } else if (b.y < -4) falling.splice(k--, 1)
    }
  }

  // ---------- liquids ----------
  // Lava that meets another liquid turns into dark rock. True: the cell itself became rock.
  function quench(W, x, y, z, id) {
    const lava = BL[id].key === 'lava'
    for (let d = 0; d < 6; d++) {
      const nx = x + SIDES[d][0], ny = y + SIDES[d][1], nz = z + SIDES[d][2], nid = W.get(nx, ny, nz)
      if (!W.LIQ[nid] || nid === id || (BL[nid].key === 'lava') === lava) continue
      if (lava) { W.set(x, y, z, rock); sim.emit('quench', { x, y, z }); return true }
      W.set(nx, ny, nz, rock)
      sim.emit('quench', { x: nx, y: ny, z: nz })
    }
    return false
  }
  function feed(W, x, y, z, id) {
    let f = flows.get(id)
    if (!f) { const every = BL[id].key === 'lava' ? PHYS.flowLava : PHYS.flowWater; flows.set(id, f = { id, key: BL[id].key, front: [], next: [], t: every, every, left: 0 }) }
    f.left = PHYS.flowMax
    f.front.push(W.idx(x, y, z))
  }
  function wet(x, y, z) {
    const W = sim.world
    if (y < 1 || !W.inside(x, y, z) || W.get(x, y, z) !== 0) return false
    let liq = W.LIQ[W.get(x, y + 1, z)] ? W.get(x, y + 1, z) : 0
    for (let d = 0; d < 4 && !liq; d++) { const id = W.get(x + SIDES[d][0], y, z + SIDES[d][2]); if (W.LIQ[id]) liq = id }
    if (!liq) return false
    feed(W, x, y, z, liq)
    return true
  }
  // A woken liquid cell: flows down and to the sides.
  function spread(W, x, y, z, id) {
    if (quench(W, x, y, z, id)) return
    for (let d = 0; d < 5; d++) { const nx = x + SIDES[d][0], ny = y + SIDES[d][1], nz = z + SIDES[d][2]; if (ny > 0 && W.inside(nx, ny, nz) && W.get(nx, ny, nz) === 0) feed(W, nx, ny, nz, id) }
  }
  // One layer of a flow. False: the flow is over.
  function flowStep(W, f) {
    const front = f.front, next = f.next, wd = W.W * W.D
    next.length = 0
    let n = 0, fx = 0, fy = 0, fz = 0
    for (let k = 0; k < front.length && f.left > 0; k++) {
      const i = front[k]
      if (W.data[i] !== 0) continue
      const x = i % W.W, z = ((i / W.W) | 0) % W.D, y = (i / wd) | 0
      // Still fed: the same liquid above or at a side.
      let fed = W.get(x, y + 1, z) === f.id
      for (let d = 0; d < 4 && !fed; d++) fed = W.get(x + SIDES[d][0], y, z + SIDES[d][2]) === f.id
      if (!fed) continue
      W.set(x, y, z, f.id)
      f.left--
      if (!n++) { fx = x; fy = y; fz = z }
      if (quench(W, x, y, z, f.id)) continue
      for (let d = 0; d < 5; d++) { const nx = x + SIDES[d][0], ny = y + SIDES[d][1], nz = z + SIDES[d][2]; if (ny > 0 && W.inside(nx, ny, nz) && W.get(nx, ny, nz) === 0) next.push(W.idx(nx, ny, nz)) }
    }
    f.front = next; f.next = front
    if (n) sim.emit('flow', { x: fx, y: fy, z: fz, key: f.key, n })
    return next.length > 0 && f.left > 0
  }
  function stepFlows(W, dt) {
    for (const f of flows.values()) {
      if ((f.t -= dt) > 0) continue
      f.t += f.every
      if (!flowStep(W, f)) flows.delete(f.id)
    }
  }

  // ---------- trees ----------
  // The connected natural trunk around the cell. No ground under any of its cells: it breaks from the bottom up.
  function tree(W, x, y, z, own) {
    const S = sim.S, wd = W.W * W.D
    group.length = 0; seen.clear()
    const i0 = W.idx(x, y, z)
    group.push(i0); seen.add(i0)
    for (let n = 0; n < group.length; n++) {
      const i = group[n], cx = i % W.W, cz = ((i / W.W) | 0) % W.D, cy = (i / wd) | 0
      // Ground: a solid cell below that is not this tree (soil, rock, a block of the player).
      const below = W.get(cx, cy - 1, cz)
      if (W.SOLID[below] && (!TRUNK[below] || S.placed.has(i - wd))) return false
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz
        if (ny < 1 || !W.inside(nx, ny, nz)) continue
        const ni = W.idx(nx, ny, nz)
        if (seen.has(ni) || !TRUNK[W.data[ni]] || S.placed.has(ni) || doomed.has(ni)) continue
        // Too big to judge: it stays.
        if (group.length >= PHYS.treeCap) return false
        seen.add(ni); group.push(ni)
      }
    }
    group.sort((a, b) => a - b)
    for (let n = 0; n < group.length; n++) { doomed.add(group[n]); jobs.push({ at: clock + FELL_EVERY * (n + 1), i: group[n], why: 'fell', own }) }
    sim.emit('fell', { x, y, z, n: group.length })
    return true
  }
  function cut(x, y, z, own) {
    const W = sim.world, S = sim.S
    if (seeds.length < 288) seeds.push(x, y, z)
    leafT = LEAF_WAIT
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, nz = z + dz
      if (ny < 1 || !W.inside(nx, ny, nz)) continue
      const ni = W.idx(nx, ny, nz)
      if (TRUNK[W.data[ni]] && !S.placed.has(ni) && !doomed.has(ni)) tree(W, nx, ny, nz, own)
    }
    return true
  }
  // Leaves around the fallen trunks with no living trunk within PHYS.leafReach cells of crown: they decay.
  function leaves(W) {
    const S = sim.S, wd = W.W * W.D, A = LEAF_AREA, B = LEAF_AREA + PHYS.leafReach
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1, y1 = -1, z1 = -1
    for (let k = 0; k < seeds.length; k += 3) { x0 = Math.min(x0, seeds[k]); x1 = Math.max(x1, seeds[k]); y0 = Math.min(y0, seeds[k + 1]); y1 = Math.max(y1, seeds[k + 1]); z0 = Math.min(z0, seeds[k + 2]); z1 = Math.max(z1, seeds[k + 2]) }
    seeds.length = 0
    const ax = Math.max(0, x0 - B), bx = Math.min(W.W - 1, x1 + B), ay = Math.max(1, y0 - B), by = Math.min(W.H - 1, y1 + B), az = Math.max(0, z0 - B), bz = Math.min(W.D - 1, z1 + B)
    dist.clear(); reach.length = 0
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) { const i = (y * W.D + z) * W.W + x; if (TRUNK[W.data[i]]) { dist.set(i, 0); reach.push(i) } }
    for (let n = 0; n < reach.length; n++) {
      const i = reach[n], d = dist.get(i)
      if (d >= PHYS.leafReach) continue
      const cx = i % W.W, cz = ((i / W.W) | 0) % W.D, cy = (i / wd) | 0
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz
        if (nx < ax || nx > bx || ny < ay || ny > by || nz < az || nz > bz) continue
        const ni = (ny * W.D + nz) * W.W + nx
        if (CROWN[W.data[ni]] && !dist.has(ni)) { dist.set(ni, d + 1); reach.push(ni) }
      }
    }
    for (let y = Math.max(1, y0 - A); y <= Math.min(W.H - 1, y1 + A); y++) for (let z = Math.max(0, z0 - A); z <= Math.min(W.D - 1, z1 + A); z++) for (let x = Math.max(0, x0 - A); x <= Math.min(W.W - 1, x1 + A); x++) {
      const i = (y * W.D + z) * W.W + x
      if (!CROWN[W.data[i]] || dist.has(i) || S.placed.has(i) || doomed.has(i)) continue
      doomed.add(i)
      jobs.push({ at: clock + 0.6 + R() * 3.4, i, why: 'decay', own: false })
    }
    dist.clear(); reach.length = 0
  }
  function runJob(W, j) {
    doomed.delete(j.i)
    if (j.why === 'drop') { if (dropJob(W, j)) { doomed.add(j.i); return true } return false }
    const id = W.data[j.i]
    if (!id || sim.S.placed.has(j.i) || !(j.why === 'fell' ? TRUNK[id] : CROWN[id])) return
    sim.breakBlock(j.i % W.W, (j.i / (W.W * W.D)) | 0, ((j.i / W.W) | 0) % W.D, j.why, j.own)
  }
  function stepJobs(W, all) {
    let keep = 0
    for (let k = 0; k < jobs.length; k++) {
      const j = jobs[k]
      if (all || j.at <= clock) { if (runJob(W, j)) { j.at = clock + PHYS.tick; jobs[keep++] = j } }
      else jobs[keep++] = j
    }
    jobs.length = keep
  }

  // ---------- kegs and blasts ----------
  function light(x, y, z, sec) {
    if (!BOOM[sim.world.get(x, y, z)]) return false
    for (const f of fuses) if (f.x === x && f.y === y && f.z === z) { if (sec !== undefined && sec < f.t) f.t = sec; return false }
    const t = sec === undefined ? PHYS.fuse : Math.max(0.05, sec)
    fuses.push({ x, y, z, t, T: t, tick: TICK_SLOW })
    sim.emit('fuse', { x, y, z, keg: 1, sec: r1(t) })
    return true
  }
  function boom(x, y, z, r, dmg, src) {
    const W = sim.world, S = sim.S, H = S.hero, cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), R1 = Math.ceil(r * 1.18)
    const cells = []
    let n = 0
    lastBlast = clock
    gone.length = 0
    for (let dy = -R1; dy <= R1; dy++) for (let dz = -R1; dz <= R1; dz++) for (let dx = -R1; dx <= R1; dx++) {
      const bx = cx + dx, by = cy + dy, bz = cz + dz, id = W.get(bx, by, bz)
      if (!id) continue
      const b = BL[id]
      if (!b || b.liquid || b.hard < 0 || b.key === 'relic') continue
      // A ragged edge: the reach differs from cell to cell, always the same for the same cell.
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (d > r * (1 - blastResist(b)) * (0.825 + 0.35 * hash(T.seed, bx, by, bz))) continue
      // A keg inside does not break: its fuse lights and it goes off next.
      if (b.boom) { light(bx, by, bz, PHYS.chain[0] + R() * (PHYS.chain[1] - PHYS.chain[0])); continue }
      // An even sample of the broken cells for the chips of the view.
      if (cells.length < CELLS) cells.push([bx, by, bz, b.key])
      else { const at = Math.floor(R() * (n + 1)); if (at < CELLS) { const c = cells[at]; c[0] = bx; c[1] = by; c[2] = bz; c[3] = b.key } }
      n++
      if (!sim.breakBlock(bx, by, bz, 'boom')) continue
      gone.push(bx, by, bz)
      // A part of what was knocked out lies around.
      const drop = b.drop === undefined ? b.key : b.drop
      if (!sim.bodies || !drop || R() >= PHYS.dropChance) continue
      const it = sim.drops.spawn(drop, 1, bx + 0.5, by + 0.5, bz + 0.5, {})
      if (it && it.t === 0) { const l = d || 1, v = 1.5 + R() * 3; it.vx = dx / l * v; it.vz = dz / l * v; it.vy = 3.5 + R() * 4 }
    }
    const hx = H.x - x, hy = H.y + 0.9 - y, hz = H.z - z, hd = Math.hypot(hx, hy, hz)
    if (dmg > 0 && hd < r + 1.6) sim.hurt(Math.max(1, Math.round(dmg * (1 - hd / (r + 1.6)))), x, z, 'boom')
    if (dmg > 0 && hd < r + 3 && !S.lost && !H.fly) {
      const k = (1 - hd / (r + 3)) * 10, l = Math.hypot(hx, hz) || 1
      H.vx += hx / l * k; H.vz += hz / l * k; H.vy = Math.max(H.vy, 2.5 + k * 0.5); H.ground = false
    }
    sim.mobs.shock(x, y, z, r, src, true)
    sim.emit('explode', { x: r1(x), y: r1(y), z: r1(z), r, n, cells })
    unhold(W, cx, cy, cz, r)
    houses(W, x, y, z, r)
  }
  // ---------- clumps left in the air ----------
  // A block that may come down with its clump: solid, not a liquid, a tree, a keg, a relic or bedrock.
  const movable = (W, id) => id && W.SOLID[id] && !W.LIQ[id] && !TRUNK[id] && !CROWN[id] && !BOOM[id] && BL[id].hard >= 0 && BL[id].key !== 'relic'
  // The clump of the cell (6 sides): false when it touches the ground (y 1), the edge of the world, a block that never
  // moves (a tree, a keg), a cell an earlier fill found held, or grows past CLUMP cells. held: cell -> number of its fill.
  function loose(W, start) {
    clump.length = 0
    const stack = [start], me = ++fill
    held.set(start, me)
    while (stack.length) {
      const i = stack.pop()
      clump.push(i)
      const x = i % W.W, z = ((i / W.W) | 0) % W.D, y = (i / (W.W * W.D)) | 0
      if (y <= 1 || clump.length > CLUMP) return false
      for (let d = 0; d < 6; d++) {
        const nx = x + SIDES[d][0], ny = y + SIDES[d][1], nz = z + SIDES[d][2]
        if (!W.inside(nx, ny, nz) || nx < box[0] || nx > box[1] || nz < box[2] || nz > box[3] || ny > box[4]) return false
        const j = W.idx(nx, ny, nz), id = W.data[j]
        if (!id || !W.SOLID[id] || W.LIQ[id] || held.get(j) === me || doomed.has(j)) continue
        if (held.has(j) || !movable(W, id)) return false
        held.set(j, me); stack.push(j)
      }
    }
    return true
  }
  // After a blast: around every knocked out cell, a clump that lost the ground falls, lowest first.
  function unhold(W, cx, cy, cz, r) {
    held.clear()
    const reach = Math.ceil(r * 1.18) + NEAR
    box[0] = cx - reach; box[1] = cx + reach; box[2] = cz - reach; box[3] = cz + reach; box[4] = cy + reach + HOUSE_UP
    for (let k = 0; k < gone.length; k += 3) around(W, gone[k], gone[k + 1], gone[k + 2])
    gone.length = 0
  }
  // The six neighbours of an emptied cell: a clump that lost its hold falls (a small one at once, a big one by layers).
  function around(W, cx, cy, cz) {
    for (let d = 0; d < 6; d++) {
      const x = cx + SIDES[d][0], y = cy + SIDES[d][1], z = cz + SIDES[d][2]
      if (!W.inside(x, y, z)) continue
      const i = W.idx(x, y, z)
      if (held.has(i) || doomed.has(i) || !movable(W, W.data[i]) || !loose(W, i)) continue
      clump.sort((a, b) => a - b)
      if (clump.length <= CLUMP_NOW) { for (const c of clump) { const id = W.data[c]; if (id) fall(W, c % W.W, (c / (W.W * W.D)) | 0, ((c / W.W) | 0) % W.D, id) } }
      else drop(W, clump)
    }
  }
  // The cells emptied by delayed drops and crumbles since the last tick: whatever held on to them only is let go.
  // One box around all of them (NEAR cells wider, HOUSE_UP higher): a fill that reaches its edge holds on to the world.
  function recheck(W) {
    const wd = W.W * W.D
    let xa = 1e9, xb = -1e9, za = 1e9, zb = -1e9, yb = 0
    for (const i of voids) { const x = i % W.W, z = ((i / W.W) | 0) % W.D, y = (i / wd) | 0; if (x < xa) xa = x; if (x > xb) xb = x; if (z < za) za = z; if (z > zb) zb = z; if (y > yb) yb = y }
    box[0] = xa - NEAR; box[1] = xb + NEAR; box[2] = za - NEAR; box[3] = zb + NEAR; box[4] = yb + HOUSE_UP
    held.clear()
    const list = voids.splice(0)
    for (const i of list) around(W, i % W.W, (i / wd) | 0, ((i / W.W) | 0) % W.D)
  }
  // Delayed drops of the cells (ascending index: lowest layer first). f: the floor of a house: its columns lag apart
  // and a part of its walls and roof breaks into chips on the way, so the house does not sink as one slab.
  function drop(W, list, f) {
    const wd = W.W * W.D, y0 = (list[0] / wd) | 0
    for (const c of list) {
      const id = W.data[c]
      if (!id || doomed.has(c)) continue
      const y = (c / wd) | 0, lag = f === undefined ? 0 : HOUSE_LAG * hash(T.seed + 11, c % W.W, 0, ((c / W.W) | 0) % W.D)
      const at = clock + DROP_WAIT + lag + (y - y0) * DROP_STEP + R() * 0.03
      doomed.add(c)
      jobs.push({ at, t0: at, i: c, why: 'drop', id, own: false, chip: f !== undefined && y > f && R() < HOUSE_CRUMBLE })
    }
  }
  // A drop is due: the block falls when nothing holds it, or breaks apart when the falling bodies are all in use.
  // True: wait for a body a little longer.
  function dropJob(W, j) {
    const i = j.i, id = W.data[i]
    if (!id || id !== j.id) return false
    const wd = W.W * W.D, x = i % W.W, y = (i / wd) | 0, z = ((i / W.W) | 0) % W.D
    // Something landed under it meanwhile (not a cell that waits for its own drop): it rests there.
    if (W.SOLID[W.get(x, y - 1, z)] && !doomed.has(i - wd)) return false
    voids.push(i)
    if (!j.chip && (settling || falling.length < PHYS.fallMax)) { fall(W, x, y, z, id); return false }
    if (!j.chip && clock - j.t0 < DROP_PATIENCE) { voids.pop(); return true }
    sim.breakBlock(x, y, z, 'crumble')
    return false
  }
  // ---------- houses of world.houses ----------
  // A column of a house stands: its floor is there and solid cells go down HOUSE_DEPTH cells (or to the bottom).
  function standsOn(W, x, f, z) {
    if (!W.SOLID[W.get(x, f, z)] || doomed.has(W.idx(x, f, z))) return false
    for (let k = 1; k <= HOUSE_DEPTH && f - k >= 1; k++) if (!W.SOLID[W.get(x, f - k, z)]) return false
    return true
  }
  // The cells of a house column that come down: from the lowest hanging foundation cell (or above a missing floor)
  // up to the parapet; trees, kegs, relics and liquids stay.
  function column(W, x, f, z, out) {
    let y = f + 1
    if (W.SOLID[W.get(x, f, z)]) { y = f; while (y - 1 > f - HOUSE_DEPTH && y - 1 >= 1 && W.SOLID[W.get(x, y - 1, z)]) y-- }
    for (; y <= f + HOUSE_UP && y < W.H; y++) { const i = W.idx(x, y, z); if (!doomed.has(i) && movable(W, W.data[i])) out.push(i) }
  }
  function house(W, h) {
    const x0 = h[0], f = h[1], z0 = h[2], w = h[3], d = h[4]
    cols.length = 0
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) {
      const x = x0 + dx, z = z0 + dz
      let any = false
      for (let y = f; y <= f + HOUSE_UP && !any; y++) { const i = W.idx(x, y, z); any = !!W.data[i] && !doomed.has(i) && movable(W, W.data[i]) }
      if (any && !standsOn(W, x, f, z)) cols.push(x, z)
    }
    if (!cols.length) return
    clump.length = 0
    for (let k = 0; k < cols.length; k += 2) column(W, cols[k], f, cols[k + 1], clump)
    if (!clump.length) return
    clump.sort((a, b) => a - b)
    drop(W, clump, f)
    sim.emit('fell', { x: cols[0], y: f, z: cols[1], n: clump.length, house: 1 })
  }
  // The houses within reach of a blast.
  function houses(W, x, y, z, r) {
    const list = sim.gen && sim.gen.houses
    if (!list || !list.length) return
    const reach = r * 1.18 + 2
    for (const h of list) {
      const nx = Math.max(h[0], Math.min(x, h[0] + h[3])), nz = Math.max(h[2], Math.min(z, h[2] + h[4])), ny = Math.max(h[1] - HOUSE_DEPTH, Math.min(y, h[1] + HOUSE_UP))
      if (Math.hypot(nx - x, ny - y, nz - z) <= reach) house(W, h)
    }
  }
  function blast(x, y, z, r, o = {}) {
    const dmg = o.dmg || 0, src = o.src || null
    if (!settling && clock - lastBlast < GATE) { if (pending.length < 16) pending.push({ x, y, z, r, dmg, src }); return false }
    boom(x, y, z, r, dmg, src)
    return true
  }
  function pop(W, f) {
    W.set(f.x, f.y, f.z, 0)
    sim.unmark(W.idx(f.x, f.y, f.z))
    boom(f.x + 0.5, f.y + 0.5, f.z + 0.5, PHYS.kegR, PHYS.kegDmg, null)
    wet(f.x, f.y, f.z)
    touch(f.x, f.y, f.z)
  }
  function stepFuses(W, dt) {
    let due = -1
    for (let k = fuses.length - 1; k >= 0; k--) {
      const f = fuses[k]
      // Broken or blown away before its time: no blast.
      if (!BOOM[W.get(f.x, f.y, f.z)]) { fuses.splice(k, 1); if (due > k) due--; continue }
      f.t -= dt
      if (f.t <= 0) { if (due < 0 || f.t < fuses[due].t) due = k }
      else if ((f.tick -= dt) <= 0) { f.tick = f.t < 0.8 ? TICK_FAST : TICK_SLOW; sim.emit('tick', { x: f.x, y: f.y, z: f.z, left: r1(f.t) }) }
    }
    // One blast per GATE seconds: a chain goes off one by one.
    if (clock - lastBlast < GATE) return
    if (pending.length) { const p = pending.shift(); boom(p.x, p.y, p.z, p.r, p.dmg, p.src) }
    else if (due >= 0) { const f = fuses[due]; fuses.splice(due, 1); pop(W, f) }
  }

  // ---------- the queue ----------
  function check(W, i) {
    const id = W.data[i]
    if (!id) return
    const x = i % W.W, z = ((i / W.W) | 0) % W.D, y = (i / (W.W * W.D)) | 0
    if (LOOSE[id]) { if (!W.SOLID[W.get(x, y - 1, z)]) fall(W, x, y, z, id) }
    else if (W.LIQ[id]) spread(W, x, y, z, id)
    else if (BOOM[id]) { for (let d = 0; d < 6; d++) { const nid = W.get(x + SIDES[d][0], y + SIDES[d][1], z + SIDES[d][2]); if (W.LIQ[nid] && BL[nid].key === 'lava') { light(x, y, z); break } } }
    else if (TRUNK[id] && !sim.S.placed.has(i) && !doomed.has(i)) tree(W, x, y, z, false)
  }
  function drain(W, max) {
    batch.length = 0
    for (const i of queue) { batch.push(i); if (batch.length >= max) break }
    for (let k = 0; k < batch.length; k++) queue.delete(batch[k])
    for (let k = 0; k < batch.length; k++) check(W, batch[k])
  }

  function step(dt) {
    const W = sim.world
    clock += dt
    if (falling.length) stepBodies(W, dt)
    if (fuses.length || pending.length) stepFuses(W, dt)
    if (flows.size) stepFlows(W, dt)
    if ((tickT -= dt) > 0) return
    tickT = Math.max(0, tickT + PHYS.tick)
    if (queue.size) drain(W, PHYS.perTick)
    if (jobs.length) stepJobs(W, false)
    if (voids.length) recheck(W)
    if (seeds.length && (leafT -= PHYS.tick) <= 0) leaves(W)
  }
  // Everything that moves comes to rest at once: bodies land, liquids fill, felled trees and loose leaves are gone.
  // Lit kegs stay kegs: a saved world has no fuse burning.
  function settle() {
    const W = sim.world
    settling = true
    for (let pass = 0; pass < 64; pass++) {
      while (falling.length) { const b = falling.shift(); land(W, b, restY(W, b.x, Math.max(1, Math.floor(b.y)), b.z)) }
      while (pending.length) { const p = pending.shift(); boom(p.x, p.y, p.z, p.r, p.dmg, p.src) }
      for (const f of flows.values()) { let n = 0; while (flowStep(W, f) && n++ < 400) { /* layer after layer */ } }
      flows.clear()
      if (jobs.length) stepJobs(W, true)
      if (voids.length) recheck(W)
      if (seeds.length) leaves(W)
      for (let n = 0; queue.size && n < 200; n++) drain(W, 256)
      if (!falling.length && !pending.length && !flows.size && !jobs.length && !seeds.length && !queue.size && !voids.length) break
    }
    settling = false
    return true
  }

  reset()
  return { on, falling, fuses, touch, wet, cut, light, blast, step, settle, reset, busy, trunk: (id) => TRUNK[id] === 1, rnd: () => R() }
}
