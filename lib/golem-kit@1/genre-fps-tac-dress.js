/*
 * genre-fps-tac-dress.js: the look of a tactical map (genre-fps-tac-map.js) for genre-fps-stage.js.
 *
 *   const D = dressTac(L, T, sim, K, RK)   // { group, floor, ready }: group replaces the walls and crates of the stage
 *   fitHouse(cands, w, d, tall, R)         // which house model stands on a lot (pure, tests)
 *
 * The map is drawn twice. At once by code: houses as boxes with windows and doors, cover as plain shapes. This is
 * what stays when the model libraries are absent. When golem-city@1 and golem-world@1 came (look3d-world-lib.js),
 * the same map is built again with their models: a house model on every solid lot of three cells and more (its walls
 * stretched to the lot, the front to open ground), cars, containers, crates, stalls, benches, trees, a water tower.
 * Houses to walk into are always walls by code along the ring of the room: a lintel over each door and window, a
 * ceiling, a roof, a lining inside, a lamp, a second storey with windows on top of the tall ones.
 * Everything is merged by pieces of the map of CHUNK cells: one mesh of shapes and one mesh of models per piece, the
 * camera drops the pieces it does not see. The ground is one mesh per kind of lv.tac.ground, the letters of the
 * sites are one mesh with one texture. Beyond the edge stand far houses.
 */
import { P, SURFS } from './look3d-base.js'
import { surfaceMaterial } from './look3d-texlib.js'
import { stagePaint } from './genre-fps-tac-stage-paint.js'
import { CS, WALL, FLOOR, rngOf } from './genre-fps-level.js'
import { ROOM_H, HALL_H, CANOPY_H } from './genre-fps-tac-map.js'
import { loadWorldLib } from './look3d-world-lib.js'
import { mergeInto, lumOf } from './look3d-city-lib.js'
import { TAC_PACKS, drawProp, drawMark } from './genre-fps-tac-props.js'
import { tacHoldCells } from './genre-fps-tac-skirm.js'

const CHUNK = 16, HALF = CS / 2
// Tops of the walls: the roof slab of the grid lies on them (lv.slabs).
const ROOM_TOP = ROOM_H + 1, HALL_TOP = HALL_H + 0.4
const DOOR_TOP = 2.7, GATE_TOP = 4.2, SILL_TOP = 3
const WALLS = {
  town: ['#c98f6a', '#e2d3b8', '#a85a44', '#d9c7a3', '#9fb0bf', '#e8e0d0', '#b99a7a', '#a9b89a'],
  // the depot outside the real look: painted steel, rust, olive and stained concrete (light tans read as cream in the
  // bright day of the other looks)
  depot: ['#6f7f8c', '#94604a', '#66745f', '#8b877d', '#a07a4c', '#56606c'],
}
// The real look: walls as [surface, tone].
const REAL = {
  town: [['brick', '#8c5444'], ['concrete', '#8e8b86'], ['stone', '#b5a488'], ['brick', '#6f4a3c'], ['paint', '#c2b8a6'], ['brick', '#9a6a52'], ['stone', '#9c9384'], ['concrete', '#a9a49a']],
  depot: [['rib', '#7d8790'], ['concrete', '#9a9790'], ['rib', '#8a6a58'], ['brick', '#7a5245'], ['concrete', '#b0aca2'], ['rib', '#6c7a70']],
}
const HOUSES = {
  town: ['c:house_a', 'c:house_b', 'c:house_c', 'c:house_d', 'c:house_e', 'c:house_f', 'c:house_g', 'c:house_h', 'c:house_i', 'c:house_k', 'c:house_l', 'c:house_m'],
  depot: ['hangar_a', 'hangar_c', 'hangar_f', 'hangar_h', 'c:house_c', 'c:house_e', 'c:house_h', 'c:house_k'],
}
const FAR = ['c:house_skyscraper_a', 'c:house_skyscraper_e', 'c:house_f', 'c:house_skyscraper_b', 'c:house_d']
// Ground of lv.tac.ground: [surface of the real look, colour]. The first colour comes from the level.
const GROUND = [['asphalt', ''], ['concrete', '#b9b5ab'], ['tile', '#c7b59a'], ['dirt', '#8f7f66'], ['wood', '#a5825c']]
// Textures of the texture library for the other looks: stone and brick are its wall, concrete stays plain.
const SOFT = { wood: 'wood', metal: 'metal', rib: 'metal', roof: 'roof', brick: 'wall', stone: 'wall' }
const hash = (a, b, d) => { let h = (a * 374761393 + b * 668265263 + d * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

// The surfaces of the merged pieces (look3d.js L.surfaces) with corrugated steel as surface metal: the surfaces of the
// texture library of the setting stay (their pictures load here), the steel is the canvas 'rib' of the lobby set
// (STEEL_TILE metres a repeat). false when there is no canvas (no document).
// The ground of the depot outside the real look takes the canvas 'concrete' as its own surface GROUND_SURF.
const STEEL_TILE = 4, GROUND_SURF = 7, GROUND_TILE = 6
// A canvas of the lobby set as a repeating map and its mean colour (the surfaces divide the picture by it).
function paintSurf(THREE, name) {
  const t0 = stagePaint(THREE).tex(name), img = t0 && t0.image
  if (!img || !img.getContext) return null
  let r = 0, gg = 0, b = 0, n = 0
  try {
    const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data
    for (let i = 0; i < d.length; i += 4 * 37) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++ }
  } catch (_) { return null }
  const map = new THREE.CanvasTexture(img)
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4
  const hx = (v) => Math.round(v / Math.max(1, n)).toString(16).padStart(2, '0')
  return { map, avg: '#' + hx(r) + hx(gg) + hx(b) }
}
// The material of the depot ground outside the real look: its style material with the concrete canvas over it.
function groundSurface(THREE, base, geo) {
  const c = paintSurf(THREE, 'concrete')
  if (!c) return base
  geo.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(GROUND_SURF), 1))
  const U = {}, m = surfaceMaterial(base, [{ id: GROUND_SURF, tile: GROUND_TILE, avg: c.avg }], U, 1)
  U['uSurfMap' + GROUND_SURF].value = c.map; U['uSurfK' + GROUND_SURF].value = 1
  return m
}
const layout0 = (t) => (t.layout === 'depot' ? 'depot' : 'town')
function steelSurfaces(L, THREE, low) {
  const c = paintSurf(THREE, 'rib')
  if (!c) return false
  const { map, avg } = c
  const lib = L.texlib, own = !low && lib && lib.base && Array.isArray(lib.list) ? lib.list.filter((q) => q.id && q.id !== SURFS.metal) : []
  // a weak device: no pictures of the library, the planks of the crates from a canvas too
  const wood = own.length ? null : paintSurf(THREE, 'planks')
  const surfs = own.map((q) => ({ id: q.id, tile: q.tile, avg: q.avg })).concat([{ id: SURFS.metal, tile: STEEL_TILE, avg }], wood ? [{ id: SURFS.wood, tile: 1.2, avg: wood.avg }] : [])
  const U = {}
  let mat = null
  L.surfaces = (m, g) => {
    if (!g || !g.attributes || !g.attributes.surf) return null
    if (mat) return mat
    mat = surfaceMaterial(m, surfs, U, lib && lib.contrast > 0 ? lib.contrast : 1)
    U['uSurfMap' + SURFS.metal].value = map; U['uSurfK' + SURFS.metal].value = 1
    if (wood) { U['uSurfMap' + SURFS.wood].value = wood.map; U['uSurfK' + SURFS.wood].value = 1 }
    for (const q of own) {
      try {
        new THREE.TextureLoader().load(lib.base + q.key + '.jpg', (t) => {
          if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true
          U['uSurfMap' + q.id].value = t; U['uSurfK' + q.id].value = 1
        })
      } catch (e) { console.warn('[fps] depot surface', e) }
    }
    return mat
  }
  return true
}

/**
 * House models for a lot w x d metres, best first. cands [{ name, w, d, h, tris }]: metres of the model, w along its
 * front, its triangles (a lighter model wins when two fit alike).
 * -> [{ name, turn (0: the front along w, 1: along d), ky (scale of the height), score }]. A model is stretched by a
 * quarter at most and scaled so that its doors stay doors.
 */
export function fitHouse(cands, w, d, tall, R) {
  const out = []
  for (const c of cands) for (const turn of [0, 1]) {
    const kx = (turn ? d : w) / c.w, kz = (turn ? w : d) / c.d, u = Math.sqrt(kx * kz), f = kx / u
    if (f < 0.78 || f > 1.28 || u < 0.72 || u > 1.9) continue
    out.push({ name: c.name, turn, ky: u, score: Math.abs(Math.log(f)) * 2 + Math.abs(Math.log(u)) * 0.5 + Math.abs(Math.log((c.h * u) / (tall ? 12 : 7.5))) * 0.6 + (c.tris || 0) / 5000 + R() * 0.6 })
  }
  return out.sort((a, b) => a.score - b.score)
}

// Rectangles of cells that pass the test (greedy by rows, then down).
function rectsOf(W, H, test) {
  const used = new Uint8Array(W * H), out = [], ok = (x, z) => !used[z * W + x] && test(z * W + x)
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!ok(x, z)) continue
    let x1 = x, z1 = z
    while (x1 + 1 < W && ok(x1 + 1, z)) x1++
    for (; z1 + 1 < H; z1++) { let all = true; for (let xx = x; xx <= x1; xx++) if (!ok(xx, z1 + 1)) { all = false; break } if (!all) break }
    for (let zz = z; zz <= z1; zz++) for (let xx = x; xx <= x1; xx++) used[zz * W + xx] = 1
    out.push([x, z, x1, z1])
  }
  return out
}

export function dressTac(L, T, sim, K, RK) {
  const THREE = L.THREE, scene = L.scene, lv = sim.level, t = lv.tac, { W, H, g } = lv, RL = L.real || null, Pl = L.palette || {}
  const looks = globalThis.Golem && globalThis.Golem.looks, mix = (a, b, k) => (looks && looks.mix ? looks.mix(a, b, k) : a)
  const night = !!(L.look.night || T.time === 'night' || T.time === 'dusk'), low = L.quality === 'low'
  // The depot outside the real look: the texture library of the setting has no metal, so the walls and the hangar
  // models (surface metal) were smooth paint. Corrugated steel painted on a canvas goes in as that surface, on a weak
  // device too (the real look textures it as well); the pictures of the library then stay off a weak device.
  const STEEL = !RL && layout0(t) === 'depot' && steelSurfaces(L, THREE, low)
  const tex = !low || !!RL || !!STEEL
  const wx = lv.wx, wz = lv.wz, I = (x, z) => z * W + x, inMap = (x, z) => x >= 0 && z >= 0 && x < W && z < H
  const open = (x, z) => inMap(x, z) && g[I(x, z)] !== WALL
  const layout = t.layout === 'depot' ? 'depot' : 'town'
  // Outside the real look the day haze of look3d starts at 31 m and swallows the far houses: the map keeps its edge.
  if (!RL && !night && scene.fog && scene.fog.isFog) { scene.fog.near = Math.max(scene.fog.near, 50); scene.fog.far = Math.max(scene.fog.far, 175) }
  // Surface of a material name: a layer of the real look, a texture of the texture library, nothing on a weak device.
  const S = (name) => (!tex ? 0 : RL ? RL.surfOf(name) : SOFT[name] || 0)
  const surfNo = (v) => (typeof v === 'string' ? SURFS[v] || 0 : v || 0)
  const tones = RL ? REAL[layout].map(([s, color]) => ({ color, surf: S(s) })) : WALLS[layout].map((col) => ({ color: night ? mix(col, '#1c2230', 0.3) : col, surf: S(layout === 'depot' ? 'rib' : 'brick') }))
  const toneOf = (i) => tones[((i % tones.length) + tones.length) % tones.length]
  // A ceiling looks down: outside the real look the light from below is the colour of the ground (green on grass),
  // so the underside of a roof keeps its own colour by a little light of its own.
  const under = RL ? 0 : night ? 0.14 : 0.42
  const trimSurf = RK ? RK.trim : 0, glassCol = RL ? '#26303a' : night ? '#27324a' : '#7fa8d8', DIM = night && !RL ? 0.6 : 1
  const GLASS = new THREE.Color('#26303a'), LIT = new THREE.Color('#ffd9a0'), DARK = new THREE.Color('#1a2030')
  const ncx = Math.ceil(W / CHUNK), ncz = Math.ceil(H / CHUNK)
  const chunkOf = (x, z) => Math.max(0, Math.min(ncx - 1, Math.floor(lv.cellX(x) / CHUNK))) + Math.max(0, Math.min(ncz - 1, Math.floor(lv.cellZ(z) / CHUNK))) * ncx
  const cast = !low
  // Cells of the rings of the rooms (not the halls): a roof over a place next to them needs a band up to it.
  const roomCell = new Uint8Array(W * H)
  for (const h of t.houses) if (h.kind === 'room' && !h.hall) { const [x0, z0, x1, z1] = h.rect; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) roomCell[I(x, z)] = 1 }
  const propCell = new Uint8Array(W * H)
  for (const p of [...t.props, ...t.marks]) for (let z = p.c[1]; z < p.c[1] + p.d; z++) for (let x = p.c[0]; x < p.c[0] + p.w; x++) propCell[I(x, z)] = 1
  const hallRoofs = t.roofs.filter((r) => r.kind === 'hall').map((r) => [r.rect[0] - 1, r.rect[1] - 1, r.rect[2] + 1, r.rect[3] + 1])
  // Hold: the points stand off the sites, so no wall letters of the sites; the ground letters mark the points.
  const HOLD = !!(T.tac && T.tac.mode === 'hold')
  const lamps = [], signs = HOLD ? [] : signSpots()
  // A phone and a weak computer (quality below high) draw less: small things of a piece of the map are a mesh of
  // their own that casts no shadow, every second far house, sandbags of fewer faces, no ink outline on the map.
  const lite = L.quality !== 'high'
  // A sandbag: a sphere of few faces, flattened by the size of the piece.
  const sack = new THREE.SphereGeometry(1, lite ? 6 : 7, lite ? 3 : 4)

  // ---------- the drawing context: shapes and models go to the piece of the map they stand in ----------
  function ctxOf(lib, out) {
    const M = new THREE.Matrix4(), Rm = new THREE.Matrix4(), Sm = new THREE.Matrix4(), Cm = new THREE.Matrix4()
    const c = {
      lv, T, K, lib, night, low, lite, S, sack, R: rngOf((t.seed || 1) * 977 + 31), leaf: night ? mix(Pl.leaf || '#4a8a3f', '#10202a', 0.4) : Pl.leaf || '#4a8a3f', lampTurn: 0,
      piece(shape, color, s, p, r, o = {}) {
        const pc = P(shape, color, s, p, r, o.glow || 0)
        if (o.surf && tex) pc.surf = o.surf
        // a shape that does not stand on the ground has no shade of the ground at its foot
        if (o.ao !== undefined) pc.ao = o.ao; else if (p[1] - s[1] > 0.2) pc.ao = 0
        const list = o.rim ? out.rimCode[lite ? 0 : o.rim - 1] : out.code[chunkOf(p[0], p[2])]
        list.push(pc)
        return pc
      },
      box: (color, hx, hy, hz, x, y, z, o) => c.piece('flat', color, [hx, hy, hz], [x, y, z], null, o),
      // A model: the middle of the bottom of its box (o.ref: of its walls) at (x, y, z), sizes along its own axes.
      model(name, x, y, z, ry, sx, sy, sz, o = {}) {
        const geo = lib && lib.geo(name)
        if (!geo) return false
        const b = geo.boundingBox, ref = o.ref || { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z }
        const kx = sx / Math.max(1e-3, ref.x1 - ref.x0), kz = sz / Math.max(1e-3, ref.z1 - ref.z0), ky = sy > 0 ? sy / Math.max(1e-3, b.max.y - b.min.y) : Math.sqrt(kx * kz)
        Cm.makeTranslation(-(ref.x0 + ref.x1) / 2, -b.min.y, -(ref.z0 + ref.z1) / 2)
        Sm.makeScale(kx, ky, kz); Rm.makeRotationY(ry)
        M.makeTranslation(x, y, z).multiply(Rm).multiply(Sm).multiply(Cm)
        const info = lib.info(name) || {}, tint = o.tint && (info.main || info.lum) ? new THREE.Color(o.tint) : null, ml = info.lum || (info.main ? lumOf(info.main) : 0.75)
        // o.flat: one colour over the whole model, only its light and dark kept (the colours baked into some library
        // models, the crates, run from green to orange across a face)
        const flat = o.flat ? new THREE.Color(o.flat) : null
        const k = (o.shade || 1) * DIM, id = out.id++, lit = night && !!o.glass
        const on = (px, py, pz) => hash(Math.floor(px / 1.7) + id, Math.floor(py / 1.45), Math.floor(pz / 1.7)) < 0.4
        const list = o.rim ? out.rimModels[lite ? 0 : o.rim - 1] : (lite && c.small ? out.small : out.models)[chunkOf(x, z)]
        list.push({
          geo, m: M.clone(),
          color(i, slot, rgb, px, py, pz) {
            if (flat && slot !== 3) { const l = Math.max(0.6, Math.min(1.25, (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / ml)); rgb[0] = flat.r * l; rgb[1] = flat.g * l; rgb[2] = flat.b * l } else if (slot === 1 && tint) { const l = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / ml; rgb[0] = tint.r * l; rgb[1] = tint.g * l; rgb[2] = tint.b * l }
            if (slot === 3 && (o.glass || o.pane)) {
              const cc = lit ? (on(px, py, pz) ? LIT : DARK) : RL || o.pane ? GLASS : null
              if (cc) { rgb[0] = cc.r; rgb[1] = cc.g; rgb[2] = cc.b; return }
            }
            rgb[0] *= k; rgb[1] *= k; rgb[2] *= k
          },
          glow: lit ? (slot, px, py, pz) => (slot === 3 && on(px, py, pz) ? 1 : 0) : null,
          surf: RL ? (slot) => (slot === 3 ? 0 : slot === 1 || !o.glass ? o.surf || 0 : S('concrete')) : (STEEL || (!low && o.surf === 'wood')) && o.surf ? (slot) => (slot === 3 ? 0 : surfNo(o.surf)) : null,
        })
        return true
      },
      lamp(x, y, z, o) { if (out.first) lamps.push([x, y, z, o]) },
    }
    return c
  }

  // ---------- houses to walk into ----------
  // Runs of cells of one code along a side of a ring: [first, last, code].
  function runs(cells) {
    const out = []
    for (let i = 0; i < cells.length; i++) {
      const code = g[I(cells[i][0], cells[i][1])], last = out[out.length - 1]
      if (last && last[2] === code) last[1] = i; else out.push([i, i, code])
    }
    return out
  }
  const span = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)
  // A row of windows on all four sides of a box of cells at height y.
  function winRow(c, rect, y) {
    const [x0, z0, x1, z1] = rect
    const win = (px, pz, ax) => {
      const on = night && c.R() < 0.45
      c.box(K.trim, ax ? 0.015 : 0.62, 0.69, ax ? 0.62 : 0.015, px, y, pz)
      c.box(on ? '#ffd98a' : glassCol, ax ? 0.03 : 0.55, 0.62, ax ? 0.55 : 0.03, px, y, pz, { glow: on ? 0.9 : 0 })
    }
    for (let x = x0 + 1; x < x1; x += 2) for (const [z, s] of [[z0, -1], [z1, 1]]) win(wx(x), wz(z) + s * (HALF + 0.02), false)
    for (let z = z0 + 1; z < z1; z += 2) for (const [x, s] of [[x0, -1], [x1, 1]]) win(wx(x) + s * (HALF + 0.02), wz(z), true)
  }
  function rooms(c) {
    const lining = layout === 'town' ? '#d6cfc0' : '#b4b8bc', ceilCol = RL ? K.ceil : mix(K.ceil, '#7d848c', 0.5)
    t.houses.forEach((h, hi) => {
      if (h.kind !== 'room') return
      const [x0, z0, x1, z1] = h.rect, top = h.hall ? HALL_TOP : ROOM_TOP, ceil = h.hall ? HALL_H : ROOM_H, gate = h.hall ? GATE_TOP : DOOR_TOP, tn = toneOf(hi * 3 + 1)
      const cx = (wx(x0) + wx(x1)) / 2, cz = (wz(z0) + wz(z1)) / 2, hw = (x1 - x0 + 1) * HALF, hd = (z1 - z0 + 1) * HALF
      const sides = [
        { cells: span(x0, x1).map((x) => [x, z0]), horiz: true, out: -1 }, { cells: span(x0, x1).map((x) => [x, z1]), horiz: true, out: 1 },
        { cells: span(z0 + 1, z1 - 1).map((z) => [x0, z]), horiz: false, out: -1 }, { cells: span(z0 + 1, z1 - 1).map((z) => [x1, z]), horiz: false, out: 1 },
      ]
      for (const sd of sides) for (const [a, b, code] of runs(sd.cells)) {
        const [ax, az] = sd.cells[a], [bx, bz] = sd.cells[b], mx = (wx(ax) + wx(bx)) / 2, mz = (wz(az) + wz(bz)) / 2, n = (b - a + 1) * HALF
        const hx = sd.horiz ? n : HALF, hz = sd.horiz ? HALF : n
        if (code === WALL) {
          c.box(tn.color, hx, top / 2, hz, mx, top / 2, mz, { surf: tn.surf })
          c.box(K.trim, hx + 0.03, 0.14, hz + 0.03, mx, 0.14, mz, { surf: trimSurf })
          // the lining of the room side of the wall (the corners belong to the long sides)
          const ia = sd.horiz ? Math.max(ax, x0 + 1) : az, ib = sd.horiz ? Math.min(bx, x1 - 1) : bz
          if (!h.hall && ib >= ia) {
            const m = sd.horiz ? (wx(ia) + wx(ib)) / 2 : (wz(ia) + wz(ib)) / 2, ln = (ib - ia + 1) * HALF, off = -sd.out * (HALF + 0.012)
            c.box(lining, sd.horiz ? ln : 0.012, ceil / 2, sd.horiz ? 0.012 : ln, sd.horiz ? m : mx + off, ceil / 2, sd.horiz ? mz + off : m, { ao: 0.1 })
          }
        } else if (code === FLOOR) {
          // a door: a lintel and a frame
          c.box(tn.color, hx, (top - gate) / 2, hz, mx, (top + gate) / 2, mz, { surf: tn.surf })
          for (const s of [-1, 1]) c.box(K.trim, sd.horiz ? 0.05 : HALF + 0.02, gate / 2, sd.horiz ? HALF + 0.02 : 0.05, mx + (sd.horiz ? s * (n - 0.05) : 0), gate / 2, mz + (sd.horiz ? 0 : s * (n - 0.05)), { surf: trimSurf, ao: 0 })
          c.box(K.trim, sd.horiz ? n : HALF + 0.02, 0.05, sd.horiz ? HALF + 0.02 : n, mx, gate - 0.05, mz, { surf: trimSurf })
        } else {
          // a window to shoot from: a low wall with a sill and a lintel
          c.box(tn.color, hx, 0.51, hz, mx, 0.51, mz, { surf: tn.surf })
          c.box('#c2beb4', hx + (sd.horiz ? 0 : 0.06), 0.04, hz + (sd.horiz ? 0.06 : 0), mx, 1.06, mz, { surf: S('concrete') })
          c.box(tn.color, hx, (top - SILL_TOP) / 2, hz, mx, (top + SILL_TOP) / 2, mz, { surf: tn.surf })
        }
      }
      // the ceiling inside the ring, the roof with an eave, the second storey of a tall house
      c.box(ceilCol, hw - CS / 2, (top - ceil) / 2 - 0.01, hd - CS / 2, cx, (top + ceil) / 2 - 0.01, cz, { surf: S('concrete'), glow: under })
      c.box(K.trim, hw + 0.14, 0.09, hd + 0.14, cx, top + 0.09, cz, { surf: S('concrete') })
      if (h.h === 2 && !h.hall) {
        const y0 = top + 0.18
        c.box(tn.color, hw, 1.6, hd, cx, y0 + 1.6, cz, { surf: tn.surf })
        c.box(K.trim, hw + 0.14, 0.09, hd + 0.14, cx, y0 + 3.29, cz, { surf: S('concrete') })
        if (!low) winRow(c, h.rect, y0 + 1.65)
      }
      if (h.hall) for (let x = x0 + 2; x < x1 - 1; x += 3) c.box('#3f444c', 0.1, 0.18, hd - CS / 2, wx(x), ceil - 0.18, cz, { surf: S('metal') })
      // lamps under the ceiling
      const big = h.hall ? 2 : 1, lx = hw > 8 || h.hall ? hw / 2 : 0, lz = hd > 8 || h.hall ? hd / 2 : 0
      for (const sx of lx ? [-1, 1] : [0]) for (const sz of lz ? [-1, 1] : [0]) {
        if (!h.hall && lx && lz && sx !== sz) continue
        const px = cx + sx * lx * 0.55, pz = cz + sz * lz * 0.55, y = ceil - (h.hall ? 0.4 : 0)
        c.box('#3a3e44', 0.5 * big, 0.025, 0.5 * big, px, y - 0.025, pz)
        c.box(K.light, 0.42 * big, 0.03, 0.42 * big, px, y - 0.07, pz, { glow: 1 })
        c.lamp(px, y - 0.5, pz, { color: K.light, intensity: h.hall ? 15 : 12, distance: h.hall ? 19 : 12 })
      }
    })
  }

  // ---------- roofs over open places: a slab on the walls around a hall, tarps over a market ----------
  function roofs(c) {
    for (const r of t.roofs) {
      const [x0, z0, x1, z1] = r.rect, cx = (wx(x0) + wx(x1)) / 2, cz = (wz(z0) + wz(z1)) / 2, hw = (x1 - x0 + 1) * HALF, hd = (z1 - z0 + 1) * HALF
      if (r.kind === 'canopy') {
        // a garage roof: ribbed sheets on trusses, posts at the walls, strips of light in the roof, lamps
        const y = CANOPY_H, metal = S('metal')
        c.box('#6c7480', hw + 0.3, 0.12, hd + 0.3, cx, y + 0.13, cz, { surf: S('rib'), glow: under })
        for (let x = x0; x <= x1; x += 3) {
          c.box('#3f444c', 0.09, 0.2, hd + 0.3, wx(x), y - 0.2, cz, { surf: metal })
          for (const [z, s] of [[z0, -1], [z1, 1]]) if (!open(x, z + s)) c.box('#3f444c', 0.1, y / 2, 0.1, wx(x), y / 2, wz(z) + s * (HALF - 0.1), { surf: metal })
        }
        for (const s of [-1, 1]) c.box('#3f444c', hw + 0.3, 0.12, 0.08, cx, y - 0.12, cz + s * (hd - 0.1), { surf: metal })
        for (const sx of [-0.5, 0.5]) {
          c.box(night ? '#2a3140' : '#dfe9f2', hw * 0.3, 0.02, 0.7, cx + sx * hw, y - 0.02, cz, { glow: night ? 0 : 0.55 })
          for (const sz of [-0.5, 0.5]) {
            c.box(K.light, 0.6, 0.03, 0.14, cx + sx * hw, y - 0.42, cz + sz * hd, { glow: 1 })
            c.lamp(cx + sx * hw, y - 0.9, cz + sz * hd, { color: K.light, intensity: 13, distance: 16 })
          }
        }
        continue
      }
      c.box('#5b626b', hw + CS - 0.05, (HALL_TOP - HALL_H) / 2, hd + CS - 0.05, cx, (HALL_TOP + HALL_H) / 2, cz, { surf: S('rib'), glow: under })
      for (let x = x0 + 1; x < x1; x += 3) c.box('#3f444c', 0.1, 0.18, hd, wx(x), HALL_H - 0.18, cz, { surf: S('metal') })
      for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
        if (!inMap(x, z) || (x >= x0 && x <= x1 && z >= z0 && z <= z1)) continue
        if (roomCell[I(x, z)]) c.box('#8e8b86', HALF, (HALL_H - ROOM_TOP) / 2, HALF, wx(x), (HALL_H + ROOM_TOP) / 2, wz(z), { surf: S('concrete') })
        else if (g[I(x, z)] !== WALL) c.box('#3f444c', HALF, 0.3, HALF, wx(x), HALL_H - 0.3, wz(z), { surf: S('metal') })
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = cx + sx * hw * 0.5, pz = cz + sz * hd * 0.5
        c.box(K.light, 0.8, 0.03, 0.3, px, HALL_H - 0.42, pz, { glow: 1 })
        c.lamp(px, HALL_H - 0.9, pz, { color: K.light, intensity: 14, distance: 17 })
      }
    }
  }

  // ---------- solid houses: a model on a lot of three cells and more, a box with windows otherwise ----------
  const refs = new Map()
  // The box of the walls of a house model near the ground: eaves and awnings stay outside the lot.
  function refOf(lib, name) {
    if (refs.has(name)) return refs.get(name)
    const geo = lib.geo(name), b = geo.boundingBox, pos = geo.attributes.position.array, slot = geo.attributes._slot.array, h = b.max.y - b.min.y
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (let i = 0; i < slot.length; i++) {
      if (slot[i] !== 1 || pos[i * 3 + 1] > b.min.y + h * 0.4) continue
      x0 = Math.min(x0, pos[i * 3]); x1 = Math.max(x1, pos[i * 3]); z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2])
    }
    if (!(x1 - x0 > (b.max.x - b.min.x) * 0.75)) { x0 = b.min.x; x1 = b.max.x }
    if (!(z1 - z0 > (b.max.z - b.min.z) * 0.75)) { z0 = b.min.z; z1 = b.max.z }
    const r = { x0, x1, z0, z1, h }
    refs.set(name, r)
    return r
  }
  function houseModel(c, h, seen, cands, tn) {
    const [x0, z0, x1, z1] = h.rect, w = (x1 - x0 + 1) * CS, d = (z1 - z0 + 1) * CS
    let best = null
    for (const f of fitHouse(cands, w, d, h.h === 2, c.R).slice(0, 6)) for (const flip of [0, 1]) {
      // sides: 0 south (+z), 1 east (+x), 2 north, 3 west; the front of a model looks along its +z
      const side = f.turn ? (flip ? 3 : 1) : flip ? 2 : 0, sc = f.score + (seen[side] ? -0.03 * Math.min(seen[side], 8) : 1.5)
      if (!best || sc < best.sc) best = { f, side, sc }
    }
    if (!best) return false
    const f = best.f, cand = cands.find((k) => k.name === f.name)
    return c.model(f.name, (wx(x0) + wx(x1)) / 2, 0, (wz(z0) + wz(z1)) / 2, [0, Math.PI / 2, Math.PI, -Math.PI / 2][best.side], f.turn ? d : w, Math.max(f.ky * cand.h, ROOM_TOP + 0.6), f.turn ? w : d, { ref: cand.ref, tint: tn.color, surf: tn.surf, glass: true })
  }
  function houseCode(c, h, tn, under, plain) {
    const [x0, z0, x1, z1] = h.rect, nw = x1 - x0 + 1, nd = z1 - z0 + 1, thin = Math.min(nw, nd) < 2
    const cx = (wx(x0) + wx(x1)) / 2, cz = (wz(z0) + wz(z1)) / 2, hw = nw * HALF, hd = nd * HALF
    const top = under ? HALL_TOP + 0.6 + c.R() * 1.6 : thin ? ROOM_TOP + 0.2 + c.R() * 0.5 : h.h === 2 ? 7.4 + Math.floor(c.R() * 3) * 1.3 : 4.8 + c.R() * 1.4
    c.box(tn.color, hw, top / 2, hd, cx, top / 2, cz, { surf: tn.surf })
    c.box(K.trim, hw + 0.03, 0.14, hd + 0.03, cx, 0.14, cz, { surf: trimSurf })
    c.box(K.trim, hw + 0.1, 0.1, hd + 0.1, cx, top + 0.1, cz, { surf: trimSurf })
    if (thin || plain || low) return
    // windows and doors on the cells that look at open ground
    const face = (x, z, dx, dz, i) => {
      if (!open(x + dx, z + dz)) return
      const px = wx(x) + dx * (HALF + 0.02), pz = wz(z) + dz * (HALF + 0.02), ax = dx !== 0
      const win = (y) => {
        const on = night && c.R() < 0.45
        c.box(K.trim, ax ? 0.015 : 0.62, 0.69, ax ? 0.62 : 0.015, px, y, pz)
        c.box(on ? '#ffd98a' : glassCol, ax ? 0.03 : 0.55, 0.62, ax ? 0.55 : 0.03, px, y, pz, { glow: on ? 0.9 : 0 })
      }
      if (i % 3 === 1 && !under) {
        c.box(K.trim, ax ? 0.015 : 0.58, 1.12, ax ? 0.58 : 0.015, px, 1.12, pz, { ao: 0 })
        c.box('#5a4030', ax ? 0.03 : 0.5, 1.05, ax ? 0.5 : 0.03, px, 1.05, pz, { surf: S('wood'), ao: 0 })
      } else if (!under) win(1.8)
      for (let y = 5.5; y < top - 0.9; y += 2.6) win(y)
    }
    for (let x = x0; x <= x1; x++) { face(x, z0, 0, -1, x - x0); face(x, z1, 0, 1, x - x0) }
    for (let z = z0; z <= z1; z++) { face(x0, z, -1, 0, z - z0); face(x1, z, 1, 0, z - z0) }
  }
  function solids(c) {
    const cands = c.lib ? HOUSES[layout].filter((n) => c.lib.has(n)).map((name) => { const ref = refOf(c.lib, name); return { name, w: ref.x1 - ref.x0, d: ref.z1 - ref.z0, h: ref.h, tris: (c.lib.info(name) || {}).triangles || 0, ref } }).filter((k) => !lite || k.tris <= 1600) : []
    const row = (xa, xb, z) => { let n = 0; for (let x = xa; x <= xb; x++) if (open(x, z)) n++; return n }
    const col = (x, za, zb) => { let n = 0; for (let z = za; z <= zb; z++) if (open(x, z)) n++; return n }
    t.houses.forEach((h, hi) => {
      if (h.kind !== 'solid') return
      const [x0, z0, x1, z1] = h.rect, seen = [row(x0, x1, z1 + 1), col(x1 + 1, z0, z1), row(x0, x1, z0 - 1), col(x0 - 1, z0, z1)]
      const hid = !seen.some(Boolean), under = hallRoofs.some((r) => x0 <= r[2] && x1 >= r[0] && z0 <= r[3] && z1 >= r[1]), tn = toneOf(hi)
      if (!hid && !under && Math.min(x1 - x0, z1 - z0) >= 2 && cands.length && houseModel(c, h, seen, cands, tn)) return
      // a strip one cell thick is a yard wall of one look for the whole map
      houseCode(c, h, Math.min(x1 - x0, z1 - z0) < 1 ? toneOf(layout === 'town' ? 2 : 1) : tn, under, hid)
    })
  }

  // ---------- beyond the edge: far houses around the map ----------
  function rim(c) {
    if (low) return
    const hw = W * HALF, hd = H * HALF
    let i = 0
    for (let s = 0; s < 4; s++) {
      const len = s < 2 ? hw + 20 : hd, n = Math.max(2, Math.round(len / 17))
      for (let k = 0; k < n; k++, i++) {
        if (lite && i % 2) continue
        const u = (((k + 0.5) / n) * 2 - 1) * len + (c.R() - 0.5) * 5, off = 13 + c.R() * 24, sc = 1.5 + c.R() * 0.6
        const x = s === 2 ? -hw - off : s === 3 ? hw + off : u, z = s === 0 ? -hd - off : s === 1 ? hd + off : u
        // the front of a far house looks at the map
        const name = FAR[i % FAR.length], info = c.lib && c.lib.info(name), turn = [0, Math.PI, Math.PI / 2, -Math.PI / 2][s], tn = toneOf(i * 5 + 2)
        if (info && c.model(name, x, 0, z, turn, info.size[0] * sc, info.size[1] * sc, info.size[2] * sc, { rim: s + 1, shade: 0.9, glass: true, tint: tn.color, surf: tn.surf })) continue
        const tall = 16 + c.R() * 16
        c.piece('flat', mix(tn.color, '#7d8794', 0.5), [3.4 * sc, tall / 2, 3.4 * sc], [x, tall / 2, z], null, { rim: s + 1, surf: tn.surf })
      }
    }
  }

  // ---------- where the letters of the sites hang: on the walls the middle of a site looks at ----------
  function signSpots() {
    const out = []
    t.sites.forEach((s, i) => {
      for (const [dx, dz] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
        let x = s.c[0], z = s.c[1]
        for (let n = 0; n < 14 && open(x + dx, z + dz); n++) { x += dx; z += dz }
        const k = I(x + dx, z + dz)
        if (!inMap(x + dx, z + dz) || propCell[k] || x < s.rect[0] - 2 || x > s.rect[2] + 2 || z < s.rect[1] - 2 || z > s.rect[3] + 2) continue
        out.push({ i, x: wx(x + dx) - dx * (HALF + 0.1), z: wz(z + dz) - dz * (HALF + 0.1), fx: -dx, fz: -dz })
      }
    })
    return out
  }

  function build(lib, first) {
    const n = ncx * ncz, lists = (k) => Array.from({ length: k }, () => []), out = { code: lists(n), models: lists(n), small: lists(n), rimCode: lists(4), rimModels: lists(4), id: 1, first }
    const c = ctxOf(lib, out)
    rooms(c); roofs(c); solids(c)
    // tall cover (containers, stalls) stays with the houses, the rest of the cover is small
    t.props.forEach((p, i) => { if (!(low && !p.solid && i % 2)) { c.small = p.solid !== 2; drawProp(c, p) } })
    c.small = false
    for (const m of t.marks) drawMark(c, m)
    for (const s of signs) {
      c.box('#22262e', s.fx ? 0.05 : 1, 1, s.fx ? 1 : 0.05, s.x - s.fx * 0.05, 3.3, s.z - s.fz * 0.05, { ao: 0 })
      // a lamp over the letter: in the dark a site is found by its light
      c.box(K.light, s.fx ? 0.07 : 0.55, 0.04, s.fx ? 0.55 : 0.07, s.x + s.fx * 0.08, 4.42, s.z + s.fz * 0.08, { glow: night ? 1 : 0.25, ao: 0 })
      c.lamp(s.x + s.fx * 0.5, 4.6, s.z + s.fz * 0.5, { color: K.light, intensity: 16, distance: 20 })
    }
    rim(c)
    const group = new THREE.Group()
    const add = (m, shadow) => { m.castShadow = shadow && cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m) }
    for (const list of out.code) if (list.length) add(L.parts.mesh(list, lite ? { outline: false } : undefined), true)
    for (const list of out.models) if (list.length) { const geo = mergeInto(list); add(new THREE.Mesh(geo, L.parts.materialFor(geo)), true) }
    for (const list of out.small) if (list.length) { const geo = mergeInto(list); add(new THREE.Mesh(geo, L.parts.materialFor(geo)), false) }
    // far houses: a mesh per side of the map, no shadows
    for (const list of out.rimCode) if (list.length) add(L.parts.mesh(list, { outline: false }), false)
    for (const list of out.rimModels) if (list.length) { const geo = mergeInto(list); add(new THREE.Mesh(geo, L.parts.materialFor(geo)), false) }
    return group
  }

  // ---------- the ground: one mesh per kind ----------
  function grounds() {
    // outside the real look the sun bleaches light ground: the lanes are asphalt grey, the paving a tone darker
    const grp = new THREE.Group(), base = RL ? mix(Pl.path || '#55585e', '#c8cacc', 0.8) : (layout === 'depot' ? mix(K.floor, '#3c4149', 0.8) : mix(K.floor, '#565b66', 0.55))
    const tone = (color, kind) => (RL ? color : mix(color, night ? '#1c2230' : '#565b66', night ? 0.35 : kind < 3 ? (layout === 'depot' ? 0.5 : 0.22) : 0))
    GROUND.forEach(([surf, color], kind) => {
      const rects = rectsOf(W, H, (k) => t.ground[k] === kind)
      if (!rects.length) return
      const pos = new Float32Array(rects.length * 12), nrm = new Float32Array(rects.length * 12), uv = new Float32Array(rects.length * 8), idx = new Uint32Array(rects.length * 6)
      rects.forEach(([x0, z0, x1, z1], i) => {
        const ax = wx(x0) - HALF, bx = wx(x1) + HALF, az = wz(z0) - HALF, bz = wz(z1) + HALF
        pos.set([ax, 0.012, az, bx, 0.012, az, bx, 0.012, bz, ax, 0.012, bz], i * 12)
        uv.set([ax / 4, az / 4, bx / 4, az / 4, bx / 4, bz / 4, ax / 4, bz / 4], i * 8)
        for (let v = 0; v < 4; v++) nrm[i * 12 + v * 3 + 1] = 1
        idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6)
      })
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      geo.setIndex(new THREE.BufferAttribute(idx, 1))
      const col = kind === 0 ? base : kind === 3 && Pl.ground ? mix(Pl.ground, color, 0.6) : tone(color, kind)
      const m = new THREE.Mesh(geo, RL ? RL.surface(surf, col) : STEEL ? groundSurface(THREE, L.mat(col), geo) : L.mat(col))
      m.receiveShadow = true; m.matrixAutoUpdate = false
      grp.add(m)
    })
    scene.add(grp)
    // the ground beyond the walls: the same surface, darker
    if (RL && L.ground) L.ground.material = RL.surface('asphalt', mix(base, '#000000', 0.25))
    return grp
  }

  // ---------- letters of the sites: on the ground in the middle and on the walls around ----------
  function letters() {
    const doc = globalThis.document
    if (!doc || !t.sites.length) return null
    // what is written where: the two sites, or in hold the three points (A, the first letter of the middle, B)
    let marks = t.sites.slice(0, 2).map((s) => ({ ch: s.id, c: s.c }))
    if (HOLD) {
      let cells = null
      try { cells = tacHoldCells(lv) } catch (e) { console.warn('[fps] hold marks', e) }
      if (cells && cells.length === 3) marks = cells.map((c, i) => ({ ch: ['A', String((T.texts && T.texts.tacMid) || 'M').slice(0, 1).toUpperCase(), 'B'][i], c }))
    }
    const n = marks.length
    const cv = doc.createElement('canvas')
    cv.width = 256 * n; cv.height = 256
    const x2 = cv.getContext('2d')
    if (!x2) return null
    x2.font = '900 200px Arial, Helvetica, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineJoin = 'round'
    marks.forEach((s, i) => {
      x2.lineWidth = 14; x2.strokeStyle = 'rgba(18,20,26,.9)'; x2.strokeText(s.ch, 128 + i * 256, 136)
      x2.fillStyle = Pl.gold || '#ffd23a'; x2.fillText(s.ch, 128 + i * 256, 136)
    })
    const map = new THREE.CanvasTexture(cv)
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace
    const pos = [], uv = [], idx = []
    const quad = (i, bl, br, tr, tl) => { const v = pos.length / 3; pos.push(...bl, ...br, ...tr, ...tl); uv.push(i / n, 0, (i + 1) / n, 0, (i + 1) / n, 1, i / n, 1); idx.push(v, v + 1, v + 2, v, v + 2, v + 3) }
    marks.forEach((s, i) => { const x = wx(s.c[0]), z = wz(s.c[1]), h = HOLD ? 1.8 : 2.3, y = 0.03; quad(i, [x - h, y, z + h], [x + h, y, z + h], [x + h, y, z - h], [x - h, y, z - h]) })
    for (const s of signs) {
      // right of the letter for the one who looks at the wall: up x normal
      const rx = s.fz, rz = -s.fx, h = 0.9, y = 3.3
      quad(s.i, [s.x - rx * h, y - h, s.z - rz * h], [s.x + rx * h, y - h, s.z + rz * h], [s.x + rx * h, y + h, s.z + rz * h], [s.x - rx * h, y + h, s.z - rz * h])
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx)
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: night ? '#9a9a9a' : RL ? '#d0d0d0' : '#ffffff' }))
    m.renderOrder = 2
    scene.add(m)
    return m
  }

  const api = { group: build(null, true), floor: grounds(), letters: letters(), ready: null }
  scene.add(api.group)
  if (RL) for (const [x, y, z, o] of lamps) RL.lamp([x, y, z], o)
  api.ready = loadWorldLib(TAC_PACKS[0], TAC_PACKS[1]).then((lib) => {
    if (!lib) return false
    const next = build(lib, false)
    scene.remove(api.group)
    api.group.traverse((n) => { if (n.geometry) n.geometry.dispose() })
    api.group = next
    scene.add(next)
    if (RL) RL.staticCasters([next])
    return true
  }).catch((e) => { console.warn('[fps] tactical models: ' + (e && e.message)); return false })
  return api
}
