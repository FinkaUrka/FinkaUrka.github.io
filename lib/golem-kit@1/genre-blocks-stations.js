/*
 * genre-blocks-stations.js: stations of the block world engine (genre-blocks.js): the workbench and the furnace.
 * No three, no DOM: the same code runs in the browser and in node tests (tests/golemBlocksSurvival.test.mjs).
 *
 *   const st = makeStations(T, sim)
 *   st.on                           // theme stations: true and not creative; false: every recipe is made by hand
 *   st.near('bench' | 'furnace')    // the nearest station block in the box 9 x 7 x 9 around the hero: { x, y, z } | null
 *   st.usable(recipe)               // the recipe has no `at`, or its station is near
 *   st.start(recipe)                // a furnace recipe: takes the input and queues a job on a furnace nearby
 *   st.step(dt)                     // furnaces work: one job at a time per furnace
 *   st.finish()                     // every job ends at once, the result goes to the backpack (before a save)
 *   st.changed()                    // a station block was placed or broken: the cached answer of near() is stale
 *   st.jobs                         // live jobs { x, y, z, out, n, t, total }
 *
 * The rule the player feels: a recipe with `at` is grey until its station stands within a few steps. The bench
 * crafts at once. The furnace takes the ore and the coal, works STATION.smelt seconds per recipe and throws the
 * result out; up to STATION.queue jobs wait in one furnace. A broken furnace gives everything back at once.
 * Events: `job { x, y, z, out }` when a job is queued, `jobDone { x, y, z, out, n }` when the result comes out.
 * Jobs are not saved: finish() runs before every save.
 */
export const STATION = { rx: 4, ry: 3, rz: 4, cache: 0.3, smelt: 5, queue: 4, reach: 6 }

export function makeStations(T, sim) {
  const on = !!T.stations && !sim.creative
  // Own theme blocks made `like` a station inherit its kind.
  const KIND = T.reg.blocks.map((b) => (b && b.station) || '')
  const jobs = []
  const found = { bench: [], furnace: [] }
  let stamp = -1

  const byDist = (a, b) => a.d - b.d
  function scan() {
    const S = sim.S, W = sim.world, H = S.hero
    if (stamp >= 0 && S.t >= stamp && S.t - stamp < STATION.cache) return
    stamp = S.t
    found.bench.length = 0
    found.furnace.length = 0
    const hx = Math.floor(H.x), hy = Math.floor(H.y + 1), hz = Math.floor(H.z)
    for (let y = hy - STATION.ry; y <= hy + STATION.ry; y++) for (let z = hz - STATION.rz; z <= hz + STATION.rz; z++) for (let x = hx - STATION.rx; x <= hx + STATION.rx; x++) {
      const k = KIND[W.get(x, y, z)]
      if (k && found[k]) found[k].push({ x, y, z, d: (x + 0.5 - H.x) ** 2 + (y - H.y - 0.5) ** 2 + (z + 0.5 - H.z) ** 2 })
    }
    found.bench.sort(byDist)
    found.furnace.sort(byDist)
  }
  function near(kind) {
    if (!on || !found[kind]) return null
    scan()
    return found[kind][0] || null
  }
  const usable = (r) => !on || !r || !r.at || !!near(r.at)
  const load = (c) => { let n = 0; for (const j of jobs) if (j.x === c.x && j.y === c.y && j.z === c.z) n++; return n }

  // A furnace recipe: the input is taken now, the result comes out of the furnace later.
  function start(r) {
    if (!on || !r || r.at !== 'furnace' || !sim.can(r)) return false
    scan()
    // The nearest furnace with room in its queue.
    const f = found.furnace.find((c) => load(c) < STATION.queue)
    if (!f) { if (found.furnace.length) sim.emit('busy', { kind: 'furnace' }); return false }
    for (const [k, n] of Object.entries(r.in)) sim.take(k, n)
    jobs.push({ x: f.x, y: f.y, z: f.z, out: r.out, n: r.n, t: STATION.smelt, total: STATION.smelt })
    sim.emit('job', { x: f.x, y: f.y, z: f.z, out: r.out })
    return true
  }

  // The result leaves the furnace: a body that flies to the hero (theme drops) or straight to the backpack.
  function done(j, quiet) {
    const S = sim.S, H = S.hero
    S.stats.crafted++
    // The hero walked away from the furnace: the result is his anyway, it goes straight to the backpack.
    const far = Math.hypot(j.x + 0.5 - H.x, j.y + 0.5 - H.y, j.z + 0.5 - H.z) > STATION.reach
    if (sim.bodies && !quiet && !far) sim.drops.spawn(j.out, j.n, j.x + 0.5, j.y + 1.2, j.z + 0.5, { own: true })
    else {
      const got = sim.give(j.out, j.n)
      if (got > 0) { sim.emit('pickup', { key: j.out, n: got, x: j.x + 0.5, y: j.y + 1, z: j.z + 0.5 }); sim.goal.got(j.out, got) }
      // No room in the backpack: the rest lies at the furnace when items can lie in this theme.
      if (got < j.n && sim.bodies) sim.drops.spawn(j.out, j.n - got, j.x + 0.5, j.y + 1.2, j.z + 0.5, { own: true })
    }
    sim.emit('jobDone', { x: j.x, y: j.y, z: j.z, out: j.out, n: j.n })
  }

  function step(dt) {
    if (!jobs.length) return
    const W = sim.world
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i]
      // The furnace was broken: its jobs end now.
      if (KIND[W.get(j.x, j.y, j.z)] !== 'furnace') { jobs.splice(i--, 1); done(j, false); continue }
      // One job at a time per furnace: a job waits while an earlier one of the same furnace is live.
      let first = true
      for (let k = 0; k < i; k++) { const o = jobs[k]; if (o.x === j.x && o.y === j.y && o.z === j.z) { first = false; break } }
      if (!first) continue
      j.t -= dt
      if (j.t <= 0) { jobs.splice(i--, 1); done(j, false) }
    }
  }
  function finish() { while (jobs.length) done(jobs.shift(), true) }
  function reset() { jobs.length = 0; stamp = -1; found.bench.length = 0; found.furnace.length = 0 }
  function changed() { stamp = -1 }
  // For the HUD and the bot: which stations are near and the furnace work in progress (0..1 of the live job).
  function snap() {
    const b = near('bench'), f = near('furnace')
    let p = 0
    if (jobs.length) p = 1 - Math.max(0, jobs[0].t) / jobs[0].total
    return { bench: !!b, furnace: !!f, jobs: jobs.length, p }
  }

  return { on, near, usable, start, step, finish, reset, changed, snap, jobs, kindOf: (id) => KIND[id] || '' }
}
