/*
 * genre-blocks-fx.js: everything that cracks and flies in the block world engine (genre-blocks.js).
 *
 * Pure part (no three, no DOM, tested in node by tests/golemBlocksFeel.test.mjs):
 *   crackKind(mat)                  -> 'rock' | 'wood' | 'soil' | 'soft'   which crack drawing a material gets
 *   crackPixels(kind, stage)        -> RGBA 16x16, stage 0..7; a later stage keeps every dark pixel of the earlier one
 *   chipRect(rects, tile, a, b, out)-> [u0, v0, du, dv] of the 4x4 texel piece (a, b in 0..3) of an atlas tile
 *   spriteQuads(px, depth)          -> { pos, nor, uv, col, idx }: a 16x16 pixel picture as a solid plate with a rim
 *
 * View part (three through L.THREE):
 *   const fx = makeFx(L, T, sim, A, atlasTex, tileOf, { iconPixels, smoke, pending })
 *   fx.crack(aim, p)   every frame: the crack box on the block under the crosshair, p is dig progress 0..1
 *   fx.hit(e)          dig tick: chips of the block texture fly off the face, the crack box pulses
 *   fx.burst(e)        block broken: it crumbles into chips, dust for soil and rock
 *   fx.place(e)        block placed: it lands with a short pop and a few specks at the base
 *   fx.sync(dt, time)  chips, dropped blocks (cubes) and dropped items (spinning icons) from sim.S.drops
 *   fx.stats()         -> { chips, cubes, sprites, rocks } alive right now
 * The living world (theme field world.physics, events of genre-blocks-phys.js):
 *   falling blocks of sim.S.falling are whole cubes of the same pool as the dropped ones (they go first);
 *   fx.thud(e)         a block landed: dust and specks at its base
 *   lit kegs of sim.S.fuses blink white and swell (one small mesh per keg, up to 6); fx.tick(e): sparks of the fuse
 *   fx.boom(e)         a blast: chips of the blocks that were there (e.cells, up to 60) and 6..10 boulders that
 *                      fly on arcs and crumble where they land
 *   fx.flow(e)         a liquid took a cell: a splash, at most one per 0.3 s;  fx.steam(e): lava met water
 *
 * Stations and light (theme fields stations and world.dark): sparks over the torches near the hero, a flame at
 * the mouth of a working furnace and smoke over it (particles of the kit, a few per 0.22 s).
 *
 * Budget: chips, cubes and icons are one instanced draw call each (hidden while empty), the crack box and the place
 * pop one more each, a lit keg one each while its fuse burns. Every pool is made once; sync allocates nothing.
 */
import { TILE } from './genre-blocks-atlas.js'
import { DROP } from './genre-blocks-drops.js'
import { CHUNK } from './genre-blocks-data.js'

export const CRACK_STAGES = 8
const FRAC = [0.12, 0.24, 0.36, 0.5, 0.63, 0.76, 0.88, 1]
const CHIPS = 160, CHIPS_LOW = 80, CUBES = 160, SPRITES = 48, ICONS = 32, ICON_COLS = 8
const CHIP_G = 18, STR = 21
// Boulders of a blast, their record, lit kegs shown, landed blocks that wait for their chunk.
const ROCKS = 12, RSTR = 14, KEGS = 6, GHOSTS = 24, GHOST_T = 0.12
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function crackKind(mat) { return mat === 'wood' ? 'wood' : mat === 'soil' ? 'soil' : mat === 'leaf' || mat === 'soft' ? 'soft' : 'rock' }

const prng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const inTile = (x, y) => x >= 0 && y >= 0 && x < TILE && y < TILE
// Crack drawings: lists of [x, y, order]; a smaller order appears earlier, so a crack grows from the middle.
const DRAW = {
  // Angular polylines that branch out of the centre.
  rock(r) {
    const out = []
    const walk = (x, y, base, len, depth) => {
      let run = 0, a = base
      for (let i = 0; i < len; i++) {
        if (run <= 0) {
          run = 2 + Math.floor(r() * 3); a = base + (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.5)
          if (depth < 2 && i > 1 && r() < 0.5) walk(x, y, base + (r() < 0.5 ? -1.1 : 1.1), 3 + Math.floor(r() * 4), depth + 1)
        }
        run--
        x += Math.cos(a); y += Math.sin(a)
        const px = Math.round(x), py = Math.round(y)
        if (!inTile(px, py)) return
        out.push([px, py, Math.hypot(px - 7.5, py - 7.5) + r() * 0.6])
      }
    }
    const a0 = r() * 6.283
    for (let b = 0; b < 5; b++) walk(7.5 + (r() - 0.5), 7.5 + (r() - 0.5), a0 + b * 1.2566 + (r() - 0.5) * 0.6, 11, 0)
    return out
  },
  // Slits along the grain: the middle one first, each grows up and down.
  wood(r) {
    const out = []
    ;[7, 4, 10, 2, 12, 8, 14, 5].forEach((col, i) => {
      let x = clamp(col + Math.round(r() * 2 - 1), 0, 15)
      const y0 = 4 + Math.floor(r() * 8), len = 6 + Math.floor(r() * 8)
      for (let k = 0; k < len; k++) {
        const y = y0 + (k % 2 ? (k + 1) / 2 : -k / 2)
        if (r() < 0.1) x = clamp(x + (r() < 0.5 ? -1 : 1), 0, 15)
        if (inTile(x, y)) out.push([x, y, i * 2.4 + k * 0.5])
      }
    })
    return out
  },
  // Crumbs and short slits.
  soil(r) {
    const out = []
    for (let n = 0; n < 30; n++) {
      let x = 1 + Math.floor(r() * 14), y = 1 + Math.floor(r() * 14)
      const ord = Math.hypot(x - 7.5, y - 7.5) + r() * 3, len = r() < 0.5 ? 1 + Math.floor(r() * 2) : 2 + Math.floor(r() * 3)
      const dx = Math.round(r() * 2 - 1), dy = dx === 0 ? (r() < 0.5 ? -1 : 1) : Math.round(r() * 2 - 1)
      for (let k = 0; k < len; k++) { if (inTile(x, y)) out.push([x, y, ord + k * 0.2]); x += dx; y += dy }
    }
    return out
  },
  // Holes: small round gaps.
  soft(r) {
    const out = [], shapes = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]], [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [1, 0]]]
    for (let n = 0; n < 13; n++) {
      const x = n ? 1 + Math.floor(r() * 13) : 7, y = n ? 1 + Math.floor(r() * 13) : 7, ord = n ? Math.hypot(x - 7.5, y - 7.5) + r() * 3 : 0
      shapes[Math.floor(r() * shapes.length)].forEach(([dx, dy], k) => { if (inTile(x + dx, y + dy)) out.push([x + dx, y + dy, ord + k * 0.1]) })
    }
    return out
  },
}
const SEED = { rock: 11, wood: 23, soil: 37, soft: 53 }
const orders = {}
function crackOrder(kind) {
  if (orders[kind]) return orders[kind]
  const seen = new Set(), list = []
  for (const p of DRAW[kind](prng(SEED[kind])).sort((a, b) => a[2] - b[2])) { const k = p[1] * TILE + p[0]; if (!seen.has(k)) { seen.add(k); list.push(k) } }
  return (orders[kind] = list)
}
// A dark line (alpha 215) and a light pixel below and to the right of it (alpha 70): it reads as depth, not as a blot.
export function crackPixels(kind, stage) {
  const order = crackOrder(DRAW[kind] ? kind : 'rock'), n = Math.max(1, Math.round(order.length * FRAC[clamp(stage | 0, 0, CRACK_STAGES - 1)]))
  const px = new Uint8Array(TILE * TILE * 4)
  for (let i = 0; i < n; i++) { const j = order[i] * 4; px[j] = 12; px[j + 1] = 10; px[j + 2] = 14; px[j + 3] = 215 }
  for (let i = 0; i < n; i++) {
    const x = (order[i] % TILE) + 1, y = ((order[i] / TILE) | 0) + 1
    if (!inTile(x, y)) continue
    const j = (y * TILE + x) * 4
    if (!px[j + 3]) { px[j] = px[j + 1] = px[j + 2] = 255; px[j + 3] = 70 }
  }
  return px
}

// rects: u0 v0 u1 v1 per tile (genre-blocks-atlas.js). The piece (a, b) of the 4x4 grid of the tile.
export function chipRect(rects, tile, a, b, out = [0, 0, 0, 0]) {
  const u0 = rects[tile * 4], v0 = rects[tile * 4 + 1], du = (rects[tile * 4 + 2] - u0) / 4, dv = (rects[tile * 4 + 3] - v0) / 4
  out[0] = u0 + clamp(a | 0, 0, 3) * du; out[1] = v0 + clamp(b | 0, 0, 3) * dv; out[2] = du; out[3] = dv
  return out
}

// A pixel picture (RGBA 16x16, rows top down) as a plate one unit wide, `depth` thick, centred at the origin: front,
// back and a rim wherever a pixel borders an empty one. col is linear RGB with the rim faces shaded (top light,
// bottom dark), so the plate reads as a solid thing without any light.
const RIM = [[-1, 0, 0.74], [1, 0, 0.74], [0, -1, 0.94], [0, 1, 0.56]]
export function spriteQuads(px, depth = 1 / 16) {
  const on = (x, y) => inTile(x, y) && px[(y * TILE + x) * 4 + 3] >= 128
  let quads = 0
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (on(x, y)) { quads += 2; for (const [dx, dy] of RIM) if (!on(x + dx, y + dy)) quads++ }
  const pos = new Float32Array(quads * 12), nor = new Float32Array(quads * 12), uv = new Float32Array(quads * 8), col = new Float32Array(quads * 12), idx = new Uint16Array(quads * 6)
  const s = 1 / TILE, h = depth / 2
  let q = 0
  const quad = (p, n, c, k, u, v) => {
    const o = q * 12
    for (let i = 0; i < 4; i++) {
      pos[o + i * 3] = p[i * 3]; pos[o + i * 3 + 1] = p[i * 3 + 1]; pos[o + i * 3 + 2] = p[i * 3 + 2]
      nor[o + i * 3] = n[0]; nor[o + i * 3 + 1] = n[1]; nor[o + i * 3 + 2] = n[2]
      col[o + i * 3] = c[0] * k; col[o + i * 3 + 1] = c[1] * k; col[o + i * 3 + 2] = c[2] * k
      uv[q * 8 + i * 2] = u; uv[q * 8 + i * 2 + 1] = v
    }
    idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6)
    q++
  }
  const c = [0, 0, 0]
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    if (!on(x, y)) continue
    const j = (y * TILE + x) * 4, x0 = x * s - 0.5, x1 = x0 + s, y1 = 0.5 - y * s, y0 = y1 - s, u = (x + 0.5) * s, v = 1 - (y + 0.5) * s
    for (let k = 0; k < 3; k++) c[k] = Math.pow(px[j + k] / 255, 2.2)
    quad([x0, y0, h, x1, y0, h, x1, y1, h, x0, y1, h], [0, 0, 1], c, 1, u, v)
    quad([x1, y0, -h, x0, y0, -h, x0, y1, -h, x1, y1, -h], [0, 0, -1], c, 0.86, u, v)
    for (const [dx, dy, k] of RIM) {
      if (on(x + dx, y + dy)) continue
      if (dx < 0) quad([x0, y0, -h, x0, y0, h, x0, y1, h, x0, y1, -h], [-1, 0, 0], c, k, u, v)
      else if (dx > 0) quad([x1, y0, h, x1, y0, -h, x1, y1, -h, x1, y1, h], [1, 0, 0], c, k, u, v)
      else if (dy < 0) quad([x0, y1, h, x1, y1, h, x1, y1, -h, x0, y1, -h], [0, 1, 0], c, k, u, v)
      else quad([x0, y0, -h, x1, y0, -h, x1, y0, h, x0, y0, h], [0, -1, 0], c, k, u, v)
    }
  }
  return { pos, nor, uv, col, idx }
}

export function makeFx(L, T, sim, A, atlasTex, tileOf, o = {}) {
  const THREE = L.THREE, scene = L.scene, BL = T.reg.blocks
  const names = []
  for (const [name, n] of A.index) names[n] = name
  // An instance takes its own piece of the atlas: uvo = [u0, v0, du, dv].
  const uvPatch = (m) => {
    m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 uvo;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = uvo.xy + uv * uvo.zw;\n#endif') }
    return m
  }
  const pool = (geo, mat, n) => {
    const uvo = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    uvo.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('uvo', uvo)
    const m = new THREE.InstancedMesh(geo, mat, n)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.setColorAt(0, new THREE.Color(1, 1, 1))
    m.instanceColor.setUsage(THREE.DynamicDrawUsage)
    m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false
    scene.add(m)
    return m
  }
  const flush = (m, n) => {
    m.count = n; m.visible = n > 0
    if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.uvo.needsUpdate = true }
  }
  const bitMat = uvPatch(new THREE.MeshLambertMaterial({ map: atlasTex, alphaTest: 0.4 }))
  const chips = pool(new THREE.BoxGeometry(1, 1, 1), bitMat, CHIPS), cubes = pool(new THREE.BoxGeometry(1, 1, 1), bitMat, CUBES)
  const v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), m4 = new THREE.Matrix4()
  const put = (m, i, x, y, z, rx, ry, rz, size, uvo, shade) => {
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(rx, ry, rz)), s3.setScalar(size)).toArray(m.instanceMatrix.array, i * 16)
    m.geometry.attributes.uvo.array.set(uvo, i * 4)
    const c = m.instanceColor.array
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = shade
  }
  // Under a roof things are darker, like the blocks around them.
  const shadeAt = (x, y, z) => { const W = sim.world, xi = Math.floor(x), zi = Math.floor(z); return xi >= 0 && zi >= 0 && xi < W.W && zi < W.D && W.top[zi * W.W + xi] > y ? 0.55 : 1 }

  // ---------- which piece of the atlas a chip shows ----------
  // Tiles with holes (leaves, glass, plants): a chip takes one opaque texel, so it is never an empty cube.
  const opaque = new Map()
  function texels(tile) {
    if (opaque.has(tile)) return opaque.get(tile)
    const px = A.tile(names[tile]), list = []
    let holes = false
    if (px) for (let i = 0; i < TILE * TILE; i++) { if (px[i * 4 + 3] >= 128) list.push(i); else holes = true }
    const v = holes && list.length ? list : null
    opaque.set(tile, v)
    return v
  }
  const piece = [0, 0, 0, 0]
  function pieceOf(tile) {
    const list = texels(tile), R = A.rects
    if (!list) return chipRect(R, tile, Math.floor(Math.random() * 4), Math.floor(Math.random() * 4), piece)
    const t = list[Math.floor(Math.random() * list.length)], x = t % TILE, y = (t / TILE) | 0
    piece[0] = R[tile * 4] + (x + 0.5) / TILE * (R[tile * 4 + 2] - R[tile * 4]); piece[1] = R[tile * 4 + 1] + (TILE - 0.5 - y) / TILE * (R[tile * 4 + 3] - R[tile * 4 + 1]); piece[2] = 0; piece[3] = 0
    return piece
  }
  const whole = [0, 0, 0, 0]
  const wholeOf = (tile) => { const R = A.rects; whole[0] = R[tile * 4]; whole[1] = R[tile * 4 + 1]; whole[2] = R[tile * 4 + 2] - whole[0]; whole[3] = R[tile * 4 + 3] - whole[1]; return whole }

  // ---------- chips ----------
  // One chip: x y z, vx vy vz, age, life, size, rotation (3), spin (3), uvo (4), shade, lying flag.
  const C = new Float32Array(CHIPS * STR)
  let nChips = 0, nextChip = 0
  function chip(x, y, z, vx, vy, vz, tile, size, life) {
    const cap = L.quality === 'low' ? CHIPS_LOW : CHIPS
    let i = nChips
    if (i >= cap) i = nextChip = (nextChip + 1) % cap
    else nChips++
    const j = i * STR, p = pieceOf(tile)
    C[j] = x; C[j + 1] = y; C[j + 2] = z; C[j + 3] = vx; C[j + 4] = vy; C[j + 5] = vz; C[j + 6] = 0; C[j + 7] = life; C[j + 8] = size
    for (let k = 9; k < 12; k++) { C[j + k] = Math.random() * 6.28; C[j + k + 3] = (Math.random() - 0.5) * 14 }
    C[j + 15] = p[0]; C[j + 16] = p[1]; C[j + 17] = p[2]; C[j + 18] = p[3]; C[j + 19] = shadeAt(x, y, z); C[j + 20] = 0
  }
  function stepChips(dt) {
    const W = sim.world, g = CHIP_G * T.world.gravity
    for (let i = 0; i < nChips;) {
      const j = i * STR, age = (C[j + 6] += dt), life = C[j + 7]
      if (age >= life) { nChips--; if (i < nChips) C.copyWithin(j, nChips * STR, nChips * STR + STR); continue }
      const h = C[j + 8] / 2
      if (!C[j + 20]) {
        C[j + 4] -= g * dt
        const y = C[j + 1], nx = C[j] + C[j + 3] * dt
        if (W.solid(Math.floor(nx), Math.floor(y), Math.floor(C[j + 2]))) C[j + 3] *= -0.3; else C[j] = nx
        const nz = C[j + 2] + C[j + 5] * dt
        if (W.solid(Math.floor(C[j]), Math.floor(y), Math.floor(nz))) C[j + 5] *= -0.3; else C[j + 2] = nz
        const ny = y + C[j + 4] * dt
        if (C[j + 4] < 0 && W.solid(Math.floor(C[j]), Math.floor(ny - h), Math.floor(C[j + 2]))) {
          // Landed on the top of a block: one small bounce, then it lies.
          C[j + 1] = Math.floor(ny - h) + 1 + h
          if (C[j + 4] < -3) { C[j + 4] *= -0.25; C[j + 3] *= 0.55; C[j + 5] *= 0.55; for (let k = 12; k < 15; k++) C[j + k] *= 0.5 } else { C[j + 20] = 1; C[j + 9] = 0; C[j + 11] = 0 }
        } else if (C[j + 4] > 0 && W.solid(Math.floor(C[j]), Math.floor(ny + h), Math.floor(C[j + 2]))) C[j + 4] = 0
        else C[j + 1] = ny
        for (let k = 9; k < 12; k++) C[j + k] += C[j + k + 3] * dt
      }
      const left = life - age, size = C[j + 8] * (left < 0.22 ? left / 0.22 : 1)
      m4.compose(v3.set(C[j], C[j + 1], C[j + 2]), q4.setFromEuler(eu.set(C[j + 9], C[j + 10], C[j + 11])), s3.setScalar(size)).toArray(chips.instanceMatrix.array, i * 16)
      const u = chips.geometry.attributes.uvo.array, c = chips.instanceColor.array
      u[i * 4] = C[j + 15]; u[i * 4 + 1] = C[j + 16]; u[i * 4 + 2] = C[j + 17]; u[i * 4 + 3] = C[j + 18]
      c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = C[j + 19]
      i++
    }
    flush(chips, nChips)
  }
  // Which tile of a block a chip shows: 0 top, 1 side, 2 bottom.
  const tileAt = (id, part) => tileOf[id * 3 + part]

  // ---------- cracks ----------
  const crackTex = {}
  function texOf(kind, stage) {
    const k = kind + stage
    if (crackTex[k]) return crackTex[k]
    const t = new THREE.DataTexture(crackPixels(kind, stage), TILE, TILE, THREE.RGBAFormat)
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true
    return (crackTex[k] = t)
  }
  const crackBox = new THREE.Mesh(new THREE.BoxGeometry(1.004, 1.004, 1.004), new THREE.MeshBasicMaterial({ map: texOf('rock', 0), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  crackBox.visible = false; crackBox.renderOrder = 1
  scene.add(crackBox)
  let pulse = 0
  function crack(aim, p) {
    const b = aim ? BL[aim.id] : null
    crackBox.visible = !!b && p > 0.02
    if (!crackBox.visible) return
    crackBox.position.set(aim.x + 0.5, aim.y + 0.5, aim.z + 0.5)
    const t = texOf(b.see === 4 || b.key === 'ice' ? 'rock' : crackKind(b.mat), Math.min(CRACK_STAGES - 1, Math.floor(p * CRACK_STAGES)))
    if (crackBox.material.map !== t) { crackBox.material.map = t; crackBox.material.needsUpdate = true }
  }

  // ---------- events ----------
  const dir = [0, 0, 0]
  // Dig tick: three chips off the point of the face the hero looks at, along the face normal.
  function hit(e) {
    const id = sim.idOf[e.key], S = sim.S, a = S.aim
    pulse = 0.06
    if (id === undefined) return
    const nx = e.nx || 0, ny = e.ny || 0, nz = e.nz || 0
    let x = e.x + 0.5 + nx * 0.5, y = e.y + 0.5 + ny * 0.5, z = e.z + 0.5 + nz * 0.5
    if (a && a.x === e.x && a.y === e.y && a.z === e.z) { sim.lookDir(dir); x = S.hero.x + dir[0] * a.dist; y = sim.eye() + dir[1] * a.dist; z = S.hero.z + dir[2] * a.dist }
    const tile = tileAt(id, ny > 0 ? 0 : ny < 0 ? 2 : 1)
    for (let i = 0; i < 3; i++) {
      const s = 1.2 + Math.random() * 1.6
      chip(x + nx * 0.06, y + ny * 0.06, z + nz * 0.06, nx * s + (Math.random() - 0.5) * 2.4 * (1 - Math.abs(nx)), ny * s + 1.6 + Math.random() * 1.8, nz * s + (Math.random() - 0.5) * 2.4 * (1 - Math.abs(nz)), tile, 0.07 + Math.random() * 0.06, 0.45 + Math.random() * 0.4)
    }
  }
  // Block broken: chips from random cells of a 3x3x3 grid inside it, outward and up.
  function burst(e) {
    const id = sim.idOf[e.key]
    if (id === undefined) return
    const b = BL[id], boom = e.why === 'boom', low = L.quality === 'low'
    const n = boom ? 3 : e.why === 'decay' ? 4 : b.see === 3 ? 5 : low ? 8 : 12, sp = boom ? 2.4 : 1
    for (let i = 0; i < n; i++) {
      const gx = Math.floor(Math.random() * 3) - 1, gy = Math.floor(Math.random() * 3) - 1, gz = Math.floor(Math.random() * 3) - 1, l = Math.hypot(gx, gz) || 1
      const s = (1 + Math.random() * 1.8) * sp, r = Math.random()
      const part = gy > 0 ? (r < 0.6 ? 0 : 1) : gy < 0 ? (r < 0.3 ? 2 : 1) : 1
      chip(e.x + 0.5 + gx * 0.3 + (Math.random() - 0.5) * 0.1, e.y + 0.5 + gy * 0.3, e.z + 0.5 + gz * 0.3 + (Math.random() - 0.5) * 0.1, gx / l * s + (Math.random() - 0.5) * 0.8, 1.8 + Math.random() * 2.8 * sp + gy, gz / l * s + (Math.random() - 0.5) * 0.8, tileAt(id, part), 0.09 + Math.random() * 0.07, 0.5 + Math.random() * 0.6)
    }
    pulse = 0
    if (o.smoke && !low && !boom && (b.mat === 'soil' || b.mat === 'rock')) {
      const c = T.reg.colors[b.tiles[1]] || '#aaaaaa'
      o.smoke.smoke([e.x + 0.5, e.y + 0.35, e.z + 0.5], { colors: [c, c], count: 2, size: 0.15, up: 0.35, life: 0.36, speed: 0.7 })
    }
  }
  // A box shows the three tiles of a block. BoxGeometry faces: +x -x +y -y +z -z, four vertices each, uv 0..1.
  function faceUv(geo, id) {
    const uv = geo.attributes.uv, R = A.rects
    for (let f = 0; f < 6; f++) { const t = tileAt(id, f === 2 ? 0 : f === 3 ? 2 : 1); for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, k % 2 ? R[t * 4 + 2] : R[t * 4], k < 2 ? R[t * 4 + 3] : R[t * 4 + 1]) }
    uv.needsUpdate = true
  }
  // Block placed: the same block a little bigger lands on the cell, specks fly off the base.
  const popGeo = new THREE.BoxGeometry(1, 1, 1)
  const pop = new THREE.Mesh(popGeo, new THREE.MeshLambertMaterial({ map: atlasTex, alphaTest: 0.4 }))
  pop.visible = false
  scene.add(pop)
  let popT = 0
  const POP = 0.11
  function place(e) {
    const id = sim.idOf[e.key]
    if (id === undefined) return
    const b = BL[id]
    if (b.see === 3) return
    faceUv(popGeo, id)
    pop.position.set(e.x + 0.5, e.y + 0.5, e.z + 0.5)
    pop.visible = true; popT = POP
    const tile = tileAt(id, 1)
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.283, cx = Math.cos(a), cz = Math.sin(a)
      chip(e.x + 0.5 + cx * 0.62, e.y + 0.1, e.z + 0.5 + cz * 0.62, cx * 1.4, 1.2 + Math.random(), cz * 1.4, tile, 0.05 + Math.random() * 0.03, 0.3 + Math.random() * 0.2)
    }
  }

  // ---------- the living world: landed blocks, lit kegs, blast debris, splashes ----------
  let now = 0, flowAt = -9, steamAt = -9
  const colorOf = (id) => T.reg.colors[BL[id].tiles[1]] || '#aaaaaa'
  // A falling block is lit like the open side of its column: the blocks above it fall too, they are no roof.
  const openAt = (x, y, z) => {
    const W = sim.world, w = W.W, t = W.top
    if (x < 1 || z < 1 || x >= w - 1 || z >= W.D - 1) return 1
    return t[z * w + x - 1] <= y || t[z * w + x + 1] <= y || t[(z - 1) * w + x] <= y || t[(z + 1) * w + x] <= y ? 1 : 0.55
  }
  // A landed block stays a cube for a moment when other chunks wait to be rebuilt (o.pending): its own chunk comes
  // a few frames later, the block must not blink.
  const ghosts = []
  for (let i = 0; i < GHOSTS; i++) ghosts.push({ x: 0, y: 0, z: 0, id: 0, t: 0 })
  let nextGhost = 0
  // A block landed: specks fly off its base (off its top when it sits in a pit), a puff of its colour.
  function thud(e) {
    const id = sim.idOf[e.key]
    if (id === undefined) return
    const W = sim.world, low = L.quality === 'low', tile = tileAt(id, 1), n = e.soft ? 4 : low ? 6 : 9, y = Math.floor(e.y)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, cx = Math.cos(a), cz = Math.sin(a), pit = W.solid(Math.floor(e.x + 0.5 + cx * 0.6), y, Math.floor(e.z + 0.5 + cz * 0.6)), s = 1.1 + Math.random() * 1.5
      chip(e.x + 0.5 + cx * (pit ? 0.3 : 0.56), pit ? e.y + 1.05 : e.y + 0.1, e.z + 0.5 + cz * (pit ? 0.3 : 0.56), cx * s, 1.3 + Math.random() * 2, cz * s, tile, 0.07 + Math.random() * 0.06, 0.4 + Math.random() * 0.4)
    }
    if (!e.soft && o.pending && o.pending() > 0) { const g = ghosts[nextGhost]; nextGhost = (nextGhost + 1) % GHOSTS; g.x = e.x; g.y = y; g.z = e.z; g.id = id; g.t = GHOST_T }
    if (o.smoke) { const c = colorOf(id); o.smoke.smoke([e.x + 0.5, e.y + 0.25, e.z + 0.5], { colors: [c, '#ffffff'], count: low ? 2 : 4, size: 0.34, up: 0.45, life: 0.6, speed: 1.3 }) }
  }
  // Boulders: x y z, vx vy vz, rotation (3), spin (3), size, tile.
  const RK = new Float32Array(ROCKS * RSTR)
  let nRocks = 0
  function rock(x, y, z, vx, vy, vz, tile, size) {
    if (nRocks >= ROCKS) return
    const j = nRocks++ * RSTR
    RK[j] = x; RK[j + 1] = y; RK[j + 2] = z; RK[j + 3] = vx; RK[j + 4] = vy; RK[j + 5] = vz
    for (let k = 6; k < 9; k++) { RK[j + k] = Math.random() * 6.28; RK[j + k + 3] = (Math.random() - 0.5) * 9 }
    RK[j + 12] = size; RK[j + 13] = tile
  }
  function crumble(x, y, z, tile, size) {
    const low = L.quality === 'low', n = low ? 3 : 5
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 1 + Math.random() * 2.4; chip(x, y + 0.12, z, Math.cos(a) * s, 1.8 + Math.random() * 2.6, Math.sin(a) * s, tile, size * (0.26 + Math.random() * 0.2), 0.7 + Math.random() * 0.9) }
    if (o.smoke && !low) o.smoke.smoke([x, y + 0.15, z], { colors: ['#b9b2a6', '#8f897f'], count: 1, size: 0.22, up: 0.4, life: 0.45, speed: 0.6 })
  }
  function stepRocks(dt) {
    const W = sim.world, g = CHIP_G * T.world.gravity
    for (let i = 0; i < nRocks;) {
      const j = i * RSTR, h = RK[j + 12] / 2
      RK[j + 4] -= g * dt
      const nx = RK[j] + RK[j + 3] * dt
      if (W.solid(Math.floor(nx), Math.floor(RK[j + 1]), Math.floor(RK[j + 2]))) RK[j + 3] *= -0.3; else RK[j] = nx
      const nz = RK[j + 2] + RK[j + 5] * dt
      if (W.solid(Math.floor(RK[j]), Math.floor(RK[j + 1]), Math.floor(nz))) RK[j + 5] *= -0.3; else RK[j + 2] = nz
      const ny = RK[j + 1] + RK[j + 4] * dt, down = RK[j + 4] < 0 && W.solid(Math.floor(RK[j]), Math.floor(ny - h), Math.floor(RK[j + 2]))
      if (down || ny < -4) {
        if (down) crumble(RK[j], Math.floor(ny - h) + 1, RK[j + 2], RK[j + 13], RK[j + 12])
        nRocks--
        if (i < nRocks) RK.copyWithin(j, nRocks * RSTR, nRocks * RSTR + RSTR)
        continue
      }
      if (RK[j + 4] > 0 && W.solid(Math.floor(RK[j]), Math.floor(ny + h), Math.floor(RK[j + 2]))) RK[j + 4] = 0; else RK[j + 1] = ny
      for (let k = 6; k < 9; k++) RK[j + k] += RK[j + k + 3] * dt
      i++
    }
  }
  // A blast (explode with cells): chips of the blocks that were there fly away from the centre, boulders go up on arcs.
  // Colours of the blocks a blast knocked out (up to 3): the kit explosion debris takes them and matches the ground.
  function tones(cells) {
    const out = []
    for (let k = 0; k < cells.length && out.length < 3; k++) {
      const id = sim.idOf[cells[k][3]], c = id === undefined ? '' : colorOf(id)
      if (c && !out.includes(c)) out.push(c)
    }
    return out.length ? out : null
  }
  function boom(e) {
    const cells = e.cells
    if (!cells || !cells.length) return
    const low = L.quality === 'low', max = low ? 30 : 60, per = Math.max(1, Math.min(3, Math.floor(max / cells.length)))
    let made = 0
    for (let k = 0; k < cells.length && made < max; k++) {
      const c = cells[k], id = sim.idOf[c[3]]
      if (id === undefined) continue
      const dx = c[0] + 0.5 - e.x, dy = c[1] + 0.5 - e.y, dz = c[2] + 0.5 - e.z, l = Math.hypot(dx, dy, dz) || 1
      for (let n = 0; n < per && made < max; n++, made++) {
        const s = 3 + Math.random() * 6
        chip(c[0] + 0.2 + Math.random() * 0.6, c[1] + 0.2 + Math.random() * 0.6, c[2] + 0.2 + Math.random() * 0.6, dx / l * s + (Math.random() - 0.5) * 2.4, Math.abs(dy / l) * s * 0.5 + 3 + Math.random() * 6, dz / l * s + (Math.random() - 0.5) * 2.4, tileAt(id, Math.random() < 0.3 ? 0 : 1), 0.1 + Math.random() * 0.11, 0.9 + Math.random() * 1)
      }
    }
    const rocks = low ? 6 : 6 + Math.floor(Math.random() * 5)
    for (let k = 0; k < rocks; k++) {
      const c = cells[Math.floor(Math.random() * cells.length)], id = sim.idOf[c[3]]
      if (id === undefined) continue
      const a = (k + Math.random() * 0.8) / rocks * 6.283, s = 2.4 + Math.random() * 4.6
      rock(e.x + Math.cos(a) * 0.4, e.y + 0.3 + Math.random() * 0.5, e.z + Math.sin(a) * 0.4, Math.cos(a) * s, 6.5 + Math.random() * 5, Math.sin(a) * s, tileAt(id, 1), 0.3 + Math.random() * 0.24)
    }
  }
  // Lit kegs: a box over the keg blinks white (faster in the last 0.8 s) and swells upwards.
  const kegs = []
  const kegMesh = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: atlasTex, alphaTest: 0.4 })); m.userData.id = -1; m.visible = false; scene.add(m); return m }
  function stepKegs() {
    const list = sim.S.fuses, W = sim.world, n = list ? Math.min(KEGS, list.length) : 0
    for (let i = 0; i < n; i++) {
      const f = list[i], id = W.get(f.x, f.y, f.z)
      let m = kegs[i]
      if (!m) m = kegs[i] = kegMesh()
      if (!id) { m.visible = false; continue }
      if (m.userData.id !== id) { m.userData.id = id; faceUv(m.geometry, id) }
      const left = Math.max(0, f.t), k = 1 - left / f.T, on = (left / (left < 0.8 ? 0.16 : 0.45)) % 1 > 0.5, sc = 1.02 + 0.14 * k * k + (on ? 0.025 : 0)
      m.scale.setScalar(sc)
      m.position.set(f.x + 0.5, f.y + sc / 2 - 0.004, f.z + 0.5)
      m.material.emissive.setScalar(on ? 0.5 : 0)
      m.visible = true
    }
    for (let i = n; i < kegs.length; i++) kegs[i].visible = false
  }
  function tick(e) { L.fx.burst([e.x + 0.5, e.y + 1.12, e.z + 0.5], { colors: ['#fff6c0', '#ffb84a'], count: e.left < 0.8 ? 4 : 2, speed: 1.5, up: 2, life: 0.3, size: 0.05 }) }
  // A liquid took a cell: drops of its colour, at most one splash per 0.3 s.
  function flow(e) {
    const id = sim.idOf[e.key]
    if (id === undefined || now - flowAt < 0.3) return
    flowAt = now
    const lava = e.key === 'lava'
    L.fx.burst([e.x + 0.5, e.y + 0.8, e.z + 0.5], { colors: lava ? ['#ffd070', '#ff7a1a'] : [T.reg.colors[BL[id].tiles[0]] || '#3f8fe0', '#ffffff'], count: lava ? 3 : 6, speed: 1.5, up: 1.7, life: 0.4, size: 0.07 })
  }
  // Lava met water: a cloud of steam.
  function steam(e) {
    if (!o.smoke || now - steamAt < 0.12) return
    steamAt = now
    o.smoke.smoke([e.x + 0.5, e.y + 1, e.z + 0.5], { colors: ['#f4f4f4', '#cfd3d6'], count: L.quality === 'low' ? 2 : 4, size: 0.34, up: 1.3, life: 1, speed: 0.7 })
  }

  // ---------- dropped items ----------
  // Blocks are small spinning cubes; items (stick, coal, food, tools, plants) are spinning icons from their own atlas.
  const iconPx = new Uint8Array(ICON_COLS * TILE * (ICONS / ICON_COLS) * TILE * 4), iconTex = new THREE.DataTexture(iconPx, ICON_COLS * TILE, (ICONS / ICON_COLS) * TILE, THREE.RGBAFormat)
  iconTex.colorSpace = THREE.SRGBColorSpace; iconTex.magFilter = THREE.NearestFilter; iconTex.minFilter = THREE.NearestFilter; iconTex.generateMipmaps = false; iconTex.needsUpdate = true
  const iconAt = new Map()
  const sprites = pool(new THREE.PlaneGeometry(1, 1), uvPatch(new THREE.MeshBasicMaterial({ map: iconTex, alphaTest: 0.4, side: THREE.DoubleSide })), SPRITES)
  const icoUv = [0, 0, 0, 0]
  function iconOf(k) {
    let n = iconAt.get(k)
    if (n === undefined) {
      n = Math.min(iconAt.size, ICONS - 1)
      iconAt.set(k, n)
      const px = o.iconPixels ? o.iconPixels(k) : null, W = ICON_COLS * TILE, x0 = (n % ICON_COLS) * TILE, y0 = Math.floor(n / ICON_COLS) * TILE
      // Texture rows go bottom up, the icon is top down.
      if (px) for (let y = 0; y < TILE; y++) iconPx.set(px.subarray(y * TILE * 4, (y + 1) * TILE * 4), ((y0 + TILE - 1 - y) * W + x0) * 4)
      iconTex.needsUpdate = true
    }
    const rows = ICONS / ICON_COLS
    icoUv[0] = (n % ICON_COLS) / ICON_COLS; icoUv[1] = Math.floor(n / ICON_COLS) / rows; icoUv[2] = 1 / ICON_COLS; icoUv[3] = 1 / rows
    return icoUv
  }
  let nCubes = 0, nSprites = 0
  function stepDrops(time) {
    const S = sim.S, H = S.hero, list = S.drops
    nCubes = 0; nSprites = 0
    // Falling blocks first, then landed ones and boulders: the dropped blocks take what is left of the pool.
    const fall = S.falling
    if (fall) for (let k = 0; k < fall.length && nCubes < CUBES; k++) { const b = fall[k]; put(cubes, nCubes++, b.x + 0.5, b.y + 0.5, b.z + 0.5, 0, 0, 0, 1, wholeOf(tileAt(b.bid, 1)), openAt(b.x, b.y + 0.5, b.z)) }
    for (let k = 0; k < GHOSTS; k++) { const g = ghosts[k]; if (g.t > 0 && sim.world.get(g.x, g.y, g.z) === g.id && nCubes < CUBES) put(cubes, nCubes++, g.x + 0.5, g.y + 0.5, g.z + 0.5, 0, 0, 0, 1.002, wholeOf(tileAt(g.id, 1)), openAt(g.x, g.y + 0.5, g.z)) }
    // A boulder of a blast that flies at the camera shrinks away (it took a fifth of the screen up close).
    const cp0 = L.camera.position
    for (let k = 0; k < nRocks && nCubes < CUBES; k++) {
      const j = k * RSTR, eye = clamp((Math.hypot(RK[j] - cp0.x, RK[j + 1] - cp0.y, RK[j + 2] - cp0.z) - 0.5) / 1.3, 0, 1)
      if (eye <= 0) continue
      put(cubes, nCubes++, RK[j], RK[j + 1], RK[j + 2], RK[j + 6], RK[j + 7], RK[j + 8], RK[j + 12] * eye, wholeOf(RK[j + 13]), 1)
    }
    if (list && list.length) {
      const lightK = 0.42 + 0.58 * (sim.creative ? 1 : sim.daylight()), blink = Math.floor(time * 6) % 2 === 1
      const cp = L.camera.position
      for (const d of list) {
        // The last 10 seconds of its life the item blinks.
        if (d.t > DROP.life - 10 && blink) continue
        const id = sim.idOf[d.k], cube = id !== undefined && BL[id].see !== 3
        // An item that flies through the camera (a fruit off a tree, a chip of a blast) shrinks away instead of
        // covering the screen as one flat icon.
        const eyeK = clamp((Math.hypot(d.x - cp.x, d.y - cp.y, d.z - cp.z) - 0.3) / 0.6, 0, 1)
        if (eyeK <= 0) continue
        const near = d.pull ? clamp(Math.hypot(d.x - H.x, d.y - H.y - 0.9, d.z - H.z) / 1.3, 0.45, 1) : 1, k = Math.min(1, 0.4 + d.t / 0.15) * near * eyeK
        const y = d.y + (d.rest ? 0.08 + Math.sin(time * 2.6 + d.id) * 0.04 : 0), spin = time * 1.9 + d.id * 1.7, shade = shadeAt(d.x, d.y, d.z)
        const twin = d.n > 1 ? 2 : 1
        for (let c = 0; c < twin; c++) {
          const ox = c * 0.09, oy = c * 0.07
          if (cube && nCubes < CUBES) put(cubes, nCubes++, d.x + ox, y + oy, d.z + ox * 0.6, 0, spin + c, 0, 0.29 * k, wholeOf(tileAt(id, 1)), shade)
          else if (!cube && nSprites < SPRITES) put(sprites, nSprites++, d.x + ox, y + 0.04 + oy, d.z + ox * 0.6, 0, spin + c, 0, 0.38 * k, iconOf(d.k), shade * lightK)
        }
      }
    }
    flush(cubes, nCubes); flush(sprites, nSprites)
  }

  // Fire of the stations: sparks at the mouth of a working furnace on the hero's side, smoke over it, and a
  // spark now and then over the torches near the hero.
  const TORCH = sim.idOf.torch, fireOn = !!(T.stations || T.world.dark)
  let fireT = 0, puffT = 0
  // The lit mouth of a working furnace: a bright plate on the side that looks at the hero.
  const glowMat = T.stations ? new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }) : null
  const glows = []
  if (glowMat) { const geo = new THREE.PlaneGeometry(0.52, 0.3); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, glowMat); m.visible = false; m.castShadow = false; m.receiveShadow = false; scene.add(m); glows.push(m) } }
  function fire(dt) {
    if ((fireT -= dt) > 0) return
    fireT = 0.22
    const W = sim.world, H = sim.S.hero, low = L.quality === 'low', jobs = sim.stations.jobs
    let lit = 0
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i]
      let first = true
      for (let k = 0; k < i; k++) if (jobs[k].x === j.x && jobs[k].y === j.y && jobs[k].z === j.z) first = false
      if (!first) continue
      const dx = H.x - j.x - 0.5, dz = H.z - j.z - 0.5, ax = Math.abs(dx) >= Math.abs(dz)
      const mouth = [j.x + 0.5 + (ax ? Math.sign(dx) * 0.56 : 0), j.y + 0.3, j.z + 0.5 + (ax ? 0 : Math.sign(dz) * 0.56)]
      if (lit < glows.length) { const m = glows[lit++]; m.position.set(j.x + 0.5 + (ax ? Math.sign(dx) * 0.505 : 0), j.y + 0.27, j.z + 0.5 + (ax ? 0 : Math.sign(dz) * 0.505)); m.rotation.y = ax ? Math.PI / 2 : 0; m.visible = true }
      // Tongues of flame in the mouth and embers flying up.
      L.fx.burst(mouth, { colors: ['#ffd060', '#ff8a2a'], count: low ? 1 : 2, speed: 0.25, up: 0.5, life: 0.3, size: 0.2 })
      L.fx.burst(mouth, { colors: ['#ffe08a', '#ffb040', '#ff6a1a'], count: low ? 2 : 4, speed: 0.9, up: 1.7, life: 0.5, size: 0.09 })
      if (o.smoke && !low && --puffT <= 0) { puffT = 3; o.smoke.smoke([j.x + 0.5, j.y + 1.1, j.z + 0.5], { colors: ['#8a8a90', '#5a5a60'], count: 1, size: 0.3, up: 0.9, life: 1.1, speed: 0.3 }) }
    }
    for (let i = lit; i < glows.length; i++) glows[i].visible = false
    if (TORCH === undefined) return
    const lamps = W.lampsNear((H.x / CHUNK) | 0, (H.z / CHUNK) | 0)
    for (let i = 0, n = 0; i < lamps.length && n < 6; i++) {
      const p = lamps[i]
      if (Math.abs(p[0] - H.x) > 14 || Math.abs(p[2] - H.z) > 14 || W.get(p[0], p[1], p[2]) !== TORCH || Math.random() > 0.45) continue
      n++
      L.fx.burst([p[0] + 0.5, p[1] + 0.8, p[2] + 0.5], { colors: ['#fff0b0', '#ffb040'], count: 1, speed: 0.3, up: 0.9, life: 0.5, size: 0.045 })
    }
  }

  function sync(dt, time) {
    if (fireOn) fire(dt)
    if (glowMat) glowMat.opacity = 0.62 + 0.2 * Math.sin(now * 19) * Math.sin(now * 5.3)
    if (pulse > 0) pulse = Math.max(0, pulse - dt)
    if (crackBox.visible) crackBox.scale.setScalar(1 + 0.026 * (pulse / 0.06))
    if (popT > 0) { popT -= dt; const u = Math.max(0, popT / POP); pop.scale.setScalar(1.003 + 0.13 * u * u); pop.visible = popT > 0 }
    now += dt
    for (let k = 0; k < GHOSTS; k++) if (ghosts[k].t > 0) ghosts[k].t -= dt
    if (nRocks) stepRocks(dt)
    stepChips(dt)
    stepDrops(time)
    stepKegs()
    if (o.smoke) o.smoke.update(dt)
  }
  function reset() {
    nChips = 0; nextChip = 0; pulse = 0; popT = 0; pop.visible = false; crackBox.visible = false; nRocks = 0
    for (const g of ghosts) g.t = 0
    for (const m of kegs) m.visible = false
    flush(chips, 0); flush(cubes, 0); flush(sprites, 0)
  }

  // The pools are drawn once under the menu (a speck in front of the camera): the driver builds their shaders at
  // the first draw, and that must not be the first dig or the first blast. warm(true), one render, warm(false).
  function warm(on) {
    if (!on) {
      flush(chips, nChips); flush(cubes, nCubes); flush(sprites, nSprites)
      crackBox.visible = false; crackBox.scale.setScalar(1); pop.visible = false
      for (const m of kegs) m.visible = false
      return
    }
    if (!kegs.length && sim.phys && sim.phys.on) kegs.push(kegMesh())
    L.camera.getWorldDirection(v3).multiplyScalar(3).add(L.camera.position)
    const x = v3.x, y = v3.y, z = v3.z
    for (const m of [chips, cubes, sprites]) { put(m, 0, x, y, z, 0, 0, 0, 1e-4, whole, 1); flush(m, 1) }
    for (const m of [crackBox, pop, ...kegs]) { m.position.set(x, y, z); m.scale.setScalar(1e-4); m.visible = true }
  }
  return { crack, hit, burst, place, thud, boom, tones, tick, flow, steam, warm, sync, reset, stats: () => ({ chips: nChips, cubes: nCubes, sprites: nSprites, rocks: nRocks }) }
}
