/*
 * genre-blocks-town.js: houses of the block world (theme field world.houses: 0-8), for a sandbox to wreck, raid or
 * live in. Called by genre-blocks-gen.js at the very end of the world build, so a world without the field is the
 * same bit for bit. No three, no DOM.
 *
 *   const made = placeHouses(g, n, { seed, sx, sz, ID, BLOCKS, relics, biome, tree })   // -> [[x, y, z, w, d], ...] floors
 *   tree: Uint8Array, 1 for the trunk and crown blocks of the biome trees
 *
 * A house stands on a flat enough patch that the hero can walk to (g.reach), 7..24 cells from the start, never on
 * relics; after STRICT tries a patch may be steeper by a block and its trees are felled whole (trunk and crown): foundation down to the ground, a plank floor, walls four blocks high with corner posts, glass
 * windows, a door gap that looks at the start, a lamp under a flat roof with a low parapet. Materials by a hash of
 * the seed and the biome: brick, stone, planks, white or sandstone walls. Wood logs are never used (a log of the world
 * is a tree trunk: with world.physics it would fall).
 */
const SETS = {
  any: [['brick', 'stone', 'planks', 'planks'], ['planks', 'brick', 'planks', 'stone'], ['white', 'brick', 'red', 'planks'], ['stone', 'darkrock', 'planks', 'planks'], ['white', 'stone', 'blue', 'planks']],
  desert: [['sandstone', 'brick', 'sandstone', 'planks'], ['white', 'sandstone', 'brick', 'planks']],
  snow: [['planks', 'stone', 'white', 'planks'], ['brick', 'stone', 'white', 'planks']],
}
const WALL = 4, STRICT = 150

export function placeHouses(g, n, o) {
  const { W, D, H, data, hgt, reach, sea, idx } = g, ID = o.ID, BL = o.BLOCKS
  const out = []
  if (!(n > 0)) return out
  let s = ((o.seed | 0) * 2654435761 + 977) >>> 0
  const R = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296)
  const sets = SETS[o.biome] || SETS.any
  const plant = (id) => !id || (BL[id] && BL[id].see === 3)
  const near = (x, z, list, r) => list.some((p) => Math.abs(p[0] - x) <= r && Math.abs(p[2] - z) <= r)
  // Trees with a trunk near the patch: every trunk cell and the crown cells within 3 of it.
  function fell(x0, z0, w, d) {
    const cut = new Set()
    if (!o.tree) return cut
    for (let z = z0 - 4; z < z0 + d + 4; z++) for (let x = x0 - 4; x < x0 + w + 4; x++) {
      if (x < 0 || z < 0 || x >= W || z >= D) continue
      const h = hgt[z * W + x]
      let y = h + 1
      if (!o.tree[data[idx(x, y, z)]]) continue
      while (y < H - 1 && o.tree[data[idx(x, y, z)]]) cut.add(idx(x, y++, z))
      for (let yy = h + 2; yy <= y + 2 && yy < H; yy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, zz = z + dz
        if (xx >= 0 && zz >= 0 && xx < W && zz < D && o.tree[data[idx(xx, yy, zz)]]) cut.add(idx(xx, yy, zz))
      }
    }
    return cut
  }
  for (let t = 0; t < 400 && out.length < n; t++) {
    const w = 5 + Math.floor(R() * 3), d = 5 + Math.floor(R() * 3), a = R() * 6.283, far = 7 + R() * 17
    const x0 = Math.round(o.sx + Math.cos(a) * far - w / 2), z0 = Math.round(o.sz + Math.sin(a) * far - d / 2)
    if (x0 < 3 || z0 < 3 || x0 + w >= W - 3 || z0 + d >= D - 3) continue
    // The start stays free, houses keep two cells apart, relics stay in the open.
    if (o.sx >= x0 - 3 && o.sx <= x0 + w + 2 && o.sz >= z0 - 3 && o.sz <= z0 + d + 2) continue
    if (out.some((p) => x0 < p[0] + p[3] + 2 && x0 + w + 2 > p[0] && z0 < p[2] + p[4] + 2 && z0 + d + 2 > p[2])) continue
    if (near(x0 + (w >> 1), z0 + (d >> 1), o.relics || [], 6)) continue
    let lo = 1e9, hi = -1, ok = true
    for (let z = z0; z < z0 + d && ok; z++) for (let x = x0; x < x0 + w; x++) {
      const c = z * W + x, h = hgt[c]
      if (!reach[c] || h <= sea + 1) { ok = false; break }
      lo = Math.min(lo, h); hi = Math.max(hi, h)
    }
    if (!ok || hi - lo > (t < STRICT ? 2 : 3) || hi + WALL + 4 >= H) continue
    // Nothing but plants above the ground around the house (no trees cut in half), or trees that go whole.
    const cut = t < STRICT ? null : fell(x0, z0, w, d)
    for (let z = z0 - 1; z <= z0 + d && ok; z++) for (let x = x0 - 1; x <= x0 + w && ok; x++) for (let y = hgt[z * W + x] + 1; y <= hi + WALL + 3; y++) { const i = idx(x, y, z); if (!plant(data[i]) && !(cut && cut.has(i))) { ok = false; break } }
    if (!ok) continue
    if (cut) for (const i of cut) data[i] = 0
    const [wall, post, roof, floor] = sets[Math.floor(R() * sets.length)].map((k) => ID[k])
    const f = hi, top = f + WALL + 1
    // The door looks at the start: the side of the house nearest to it.
    const cx = x0 + (w >> 1), cz = z0 + (d >> 1), dx = o.sx - cx, dz = o.sz - cz
    const door = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? [x0 + w - 1, cz] : [x0, cz]) : (dz > 0 ? [cx, z0 + d - 1] : [cx, z0])
    for (let z = z0 - 1; z <= z0 + d; z++) for (let x = x0 - 1; x <= x0 + w; x++) {
      const inner = x >= x0 && x < x0 + w && z >= z0 && z < z0 + d
      // Air over the patch and a ring around it (plants go).
      for (let y = hgt[z * W + x] + 1; y <= top + 2; y++) data[idx(x, y, z)] = 0
      if (!inner) continue
      // Foundation down to the ground, then the floor.
      for (let y = hgt[z * W + x] + 1; y < f; y++) data[idx(x, y, z)] = ID.stone
      data[idx(x, f, z)] = floor
      const edgeX = x === x0 || x === x0 + w - 1, edgeZ = z === z0 || z === z0 + d - 1
      if (edgeX || edgeZ) {
        const corner = edgeX && edgeZ, isDoor = x === door[0] && z === door[1]
        for (let y = f + 1; y <= f + WALL; y++) {
          if (isDoor && y <= f + 2) continue
          const win = !corner && !isDoor && y === f + 2 && ((edgeX ? z - z0 : x - x0) % 2 === 1)
          data[idx(x, y, z)] = corner ? post : win ? ID.glass : wall
        }
        // A low parapet: every other cell of the edge, posts at the corners.
        if (corner || (x + z) % 2 === 0) data[idx(x, top + 1, z)] = corner ? post : roof
      }
      data[idx(x, top, z)] = roof
    }
    data[idx(cx, top - 1, cz)] = ID.lamp
    // A step of stone in front of the door: the floor is never more than a block above the ground there.
    const ox = door[0] + (door[0] === x0 ? -1 : door[0] === x0 + w - 1 ? 1 : 0), oz = door[1] + (door[1] === z0 ? -1 : door[1] === z0 + d - 1 ? 1 : 0)
    for (let y = hgt[oz * W + ox] + 1; y < f; y++) data[idx(ox, y, oz)] = ID.stone
    out.push([x0, f, z0, w, d])
  }
  return out
}
