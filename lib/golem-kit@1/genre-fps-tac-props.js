/*
 * genre-fps-tac-props.js: cover, street furniture and landmarks of a tactical map (genre-fps-tac-map.js).
 *
 *   drawProp(c, p)   // one piece of lv.tac.props
 *   drawMark(c, m)   // one landmark of lv.tac.marks: water tower, fountain, crane
 *
 * c is the drawing context of genre-fps-tac-dress.js: c.piece(shape, color, halfSizes, pos, rot, { glow, surf }) adds
 * a shape drawn by code, c.model(name, x, y, z, turn, sx, sy, sz, { tint, surf, shade }) adds a model of golem-city@1
 * ('c:' names) or golem-world@1 and answers false when the model did not come, c.lamp(x, y, z, o) lights a lamp,
 * c.S(name) is the surface of a material name, c.R() the seeded random, c.lite is true on a phone or a weak computer.
 * Every kind has two looks: models when the libraries came and plain shapes by code when they did not. What is
 * drawn fills the cells the piece holds in the grid: low cover (1.1 m) is as wide as its cell, tall cover is taller
 * than a standing soldier, so the eye and the bullet agree.
 */
import { CS, WALL } from './genre-fps-level.js'

// Packs of the model libraries a tactical map needs: [packs of golem-world@1, packs of golem-city@1].
export const TAC_PACKS = [['camp', 'yard'], ['houses', 'far', 'cars', 'props']]
const CARS = ['c:sedan', 'c:suv', 'c:hatchback', 'c:van', 'c:sedan_sports', 'c:truck', 'c:suv_luxury', 'c:delivery', 'c:taxi']
const CAR_COLS = ['#b8342a', '#d9d5cc', '#2f5fa8', '#2b2f38', '#8d95a3', '#3a7d52', '#c9952e', '#6a4a8a']
const BOX_COLS = ['#b5452f', '#2f6b8a', '#3f7a4a', '#c9a23a', '#7a7f88', '#8a4a2f']
const CARD = ['#b08a5a', '#9a7648', '#c2a06c', '#7d6a55']
const DRUM = ['#3f6a8a', '#8a3f2f', '#4a6b3a', '#6b6f78']
const pick = (list, r) => list[Math.floor(r * list.length) % list.length]
// A hex colour times k (0..1: darker).
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
// Corrugation of a container side: vertical ribs every RIB metres (twice as far apart on a phone), a rail at the
// bottom and the top. x: the half width of the box to the face of the side.
const RIB = 0.42
function ribs(c, f, col, lx, y, sh, long, x, surf) {
  const dark = shade(col, 0.72), half = long / 2 - 0.2, step = RIB * (c.lite ? 2 : 1)
  for (const s of [-1, 1]) {
    const fx = lx + s * x
    for (let z = -half; z <= half + 1e-3; z += step) f.box(dark, 0.03, 1.0, 0.05, fx, y + 1.15, sh + z, { surf })
    for (const ry of [0.12, 2.18]) f.box(dark, 0.035, 0.06, half + 0.1, fx, y + ry, sh, { surf })
  }
}

// Local frame of a piece: x across, z along its long side, turned by ry around the middle (cx, cz).
function frame(c, cx, cz, ry) {
  const cs = Math.cos(ry), sn = Math.sin(ry), odd = Math.abs(Math.round(ry / (Math.PI / 2))) % 2 === 1
  const at = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs]
  return {
    at,
    box(color, hx, hy, hz, lx, y, lz, o = {}) { const [x, z] = at(lx, lz); return c.piece(o.shape || 'flat', color, [hx, hy, hz], [x, y, z], [0, ry + (o.ry || 0), 0], o) },
    // a cylinder on its side: along the long side of the frame (or across it)
    lie(color, r, half, rv, lx, y, lz, o = {}) {
      const [x, z] = at(lx, lz), alongX = odd !== !!o.across
      return c.piece('cyl', color, alongX ? [rv, half, r] : [r, half, rv], [x, y, z], alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], o)
    },
    model(name, lx, y, lz, sx, sy, sz, o = {}) { const [x, z] = at(lx, lz); return c.model(name, x, y, z, ry + (o.ry || 0), sx, sy, sz, o) },
  }
}

const KINDS = {
  crate(c, f) {
    const wood = c.S('wood'), v = c.R(), top = c.R() < 0.35
    let ok = false
    if (c.lib && v < 0.5) ok = f.model('crate', 0, 0, 0, 1.84, 1.1, 1.84, { surf: wood, flat: c.K.crate })
    else if (c.lib) ok = f.model('crate_large', -0.47, 0, 0, 0.9, 1.1, 1.84, { surf: wood, flat: c.K.crate }) && f.model('crate_large', 0.47, 0, 0, 0.9, 1.1, 1.84, { surf: wood, flat: c.K.crate, ry: Math.PI })
    if (!ok) {
      f.box(c.K.crate, 0.9, 0.55, 0.9, 0, 0.55, 0, { surf: wood })
      for (const y of [0.13, 0.97]) f.box(c.K.band, 0.92, 0.06, 0.92, 0, y, 0)
    }
    if (top && !(c.lib && f.model('crate', 0.3, 1.1, -0.25, 0.72, 0.72, 0.72, { surf: wood, flat: c.K.crate, ry: 0.5 }))) f.box(c.K.crate, 0.36, 0.36, 0.36, 0.3, 1.46, -0.25, { surf: wood, ry: 0.5 })
  },
  // Containers stand two high: the grid holds them as a wall, the stack is as tall as that wall.
  container(c, f, q) {
    const rib = c.S('rib'), n = Math.max(1, Math.round(q.wide / CS))
    for (let i = 0; i < n; i++) for (let up = 0; up < 2; up++) {
      const lx = (i - (n - 1) / 2) * CS, y = up * 2.3, col = pick(BOX_COLS, c.R()), sh = up ? (c.R() - 0.5) * 0.3 : 0
      // the long sides of a library container are flat: ribs and rails of a darker tone over them
      if (c.lib && f.model(c.R() < 0.5 ? 'container_a' : 'container_b', lx, y, sh, 1.92, 2.3, q.long - 0.12, { surf: rib, tint: col, ry: c.R() < 0.5 ? Math.PI : 0 })) { ribs(c, f, col, lx, y, sh, q.long, 0.985, rib); continue }
      f.box(col, 0.95, 1.13, q.long / 2 - 0.07, lx, y + 1.15, sh, { surf: rib })
      ribs(c, f, col, lx, y, sh, q.long, 0.96, rib)
      for (const s of [-1, 1]) f.box('#2b2f36', 0.97, 1.15, 0.05, lx, y + 1.15, sh + s * (q.long / 2 - 0.12))
      for (const s of [-0.3, 0.3]) f.box('#c9ccd0', 0.03, 1, 0.02, lx + s, y + 1.15, sh + q.long / 2 - 0.05)
    }
  },
  stall(c, f) {
    const col = pick(['#b8342a', '#2f7a55', '#2f5fa8', '#c9952e'], c.R())
    if (c.lib && (f.model(c.R() < 0.5 ? 'stall_red' : 'stall_green', 0, 0, 0, 1.96, 3.1, 1.96) || f.model('c:stall_fruit', 0, 0, 0, 1.96, 3.1, 1.96))) return
    f.box('#8a6a44', 0.95, 0.5, 0.42, 0, 0.5, 0.5, { surf: c.S('wood') })
    f.box(col, 0.95, 1.05, 0.04, 0, 2.05, -0.9)
    for (let i = 0; i < 3; i++) f.box(pick(['#d9a13a', '#c8452f', '#6aa84f', '#e0d6c2'], c.R()), 0.22, 0.12, 0.2, -0.6 + i * 0.6, 1.12, 0.5)
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.9, 0.9]) f.box('#5a4a3a', 0.04, 1.5, 0.04, sx, 1.5, sz, { surf: c.S('wood') })
    for (let i = 0; i < 4; i++) f.box(i % 2 ? '#f2efe6' : col, 0.25, 0.07, 1.02, -0.75 + i * 0.5, 3.03, 0)
  },
  // A rack to the ceiling with boxes on its shelves.
  shelf(c, f, q) {
    const top = q.indoor ? 3.2 : 4.2, metal = c.S('metal')
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.9, 0.9]) f.box('#4a505a', 0.045, top / 2, 0.045, sx, top / 2, sz, { surf: metal })
    for (let y = 0.22; y < top - 0.5; y += 0.98) {
      f.box('#5d646e', 0.94, 0.035, 0.94, 0, y, 0, { surf: metal })
      for (const sx of [-0.45, 0.45]) {
        const w = 0.3 + c.R() * 0.12, h = 0.22 + c.R() * 0.16
        if (c.R() < 0.85) f.box(pick(CARD, c.R()), w, h, 0.62 + c.R() * 0.2, sx, y + 0.035 + h, (c.R() - 0.5) * 0.2, { surf: c.S('wood') })
      }
    }
    f.box('#5d646e', 0.94, 0.035, 0.94, 0, top, 0, { surf: metal })
  },
  barrel(c, f) {
    const metal = c.S('metal')
    for (const [lx, lz] of [[-0.48, -0.42], [0.46, -0.36], [0.02, 0.5]]) {
      const col = pick(DRUM, c.R())
      // the barrel of the library is heavy for what it is: a phone draws barrels by code
      if (c.lib && !c.lite && f.model('barrel', lx, 0, lz, 0.86, 1.1, 0.86, { surf: metal, tint: col, ry: c.R() * 6 })) continue
      f.box(col, 0.42, 0.55, 0.42, lx, 0.55, lz, { shape: 'cyl', surf: metal })
      for (const y of c.lite ? [0.8] : [0.34, 0.8]) f.box('#2b2f36', 0.435, 0.03, 0.435, lx, y, lz, { shape: 'cyl' })
    }
  },
  // Sandbags in three courses: the two lower ones show their outer rows only.
  sandbag(c, f, q) {
    const n = Math.max(2, Math.round(q.long / 0.8)), len = (q.long - 0.1) / n
    for (let up = 0; up < 3; up++) for (let row = 0; row < 3; row++) {
      if (up < 2 && row === 1) continue
      const shift = up % 2 ? len / 2 : 0, m = up % 2 ? n - 1 : n
      for (let i = 0; i < m; i++) f.box((i + row + up) % 2 ? '#c9b98f' : '#a8976e', 0.34, 0.21, len / 2 + 0.03, (row - 1) * 0.6, 0.19 + up * 0.35, -q.long / 2 + 0.05 + shift + len * (i + 0.5), { shape: c.sack, ao: 0.3 })
    }
  },
  lowwall(c, f, q) {
    const town = c.lv.layout === 'town'
    f.box(town ? '#9a5f4a' : '#a7a49c', 0.9, 0.5, q.long / 2 - 0.05, 0, 0.5, 0, { surf: c.S(town ? 'brick' : 'concrete') })
    f.box('#c2beb4', 0.96, 0.05, q.long / 2, 0, 1.05, 0, { surf: c.S('concrete') })
  },
  barrier(c, f) {
    const cn = c.S('concrete')
    if (c.lib && c.lv.layout === 'town' && f.model('c:barrier', -0.49, 0, 0, 0.94, 1.1, 1.9, { surf: cn }) && f.model('c:barrier', 0.49, 0, 0, 0.94, 1.1, 1.9, { surf: cn, ry: Math.PI })) return
    if (c.lib && f.model('barrier', 0, 0, -0.5, 1.9, 1.1, 0.9, { surf: cn }) && f.model('barrier', 0, 0, 0.5, 1.9, 1.1, 0.9, { surf: cn, ry: Math.PI })) return
    for (const lx of [-0.49, 0.49]) {
      f.box('#b9b6ae', 0.44, 0.2, 0.94, lx, 0.2, 0, { surf: cn })
      f.box('#c6c3ba', 0.27, 0.35, 0.94, lx, 0.75, 0, { surf: cn })
      for (const lz of [-0.5, 0.5]) f.box('#c8352a', 0.28, 0.1, 0.24, lx, 0.8, lz)
    }
  },
  car(c, f, q) {
    const col = pick(CAR_COLS, c.R()), name = pick(CARS, c.R()), info = c.lib && c.lib.info(name)
    if (info && f.model(name, 0, 0, 0, 1.92, info.size[1] * ((q.long - 0.15) / info.size[2]) * 1.06, q.long - 0.15, { surf: c.S('metal'), tint: info.main ? col : null, pane: true })) return
    const metal = c.S('metal'), L = q.long / 2 - 0.08
    f.box(col, 0.92, 0.3, L, 0, 0.62, 0, { surf: metal })
    f.box(col, 0.84, 0.26, L * 0.52, 0, 1.18, -0.12, { surf: metal })
    f.box('#1f2a36', 0.85, 0.17, L * 0.47, 0, 1.19, -0.12)
    f.box('#1f2a36', 0.76, 0.17, L * 0.53, 0, 1.19, -0.12)
    for (const sx of [-0.84, 0.84]) for (const sz of [-L * 0.62, L * 0.62]) f.lie('#1c1d20', 0.33, 0.12, 0.33, sx, 0.33, sz, { across: true })
    for (const sx of [-0.6, 0.6]) { f.box('#fff3c4', 0.16, 0.07, 0.02, sx, 0.68, L, { glow: c.night ? 0.6 : 0 }); f.box('#c8352a', 0.16, 0.07, 0.02, sx, 0.68, -L, { glow: c.night ? 0.5 : 0 }) }
  },
  dumpster(c, f) {
    if (c.lib && f.model('c:dumpster', 0, 0, 0, 1.84, 1.2, 1.9, { surf: c.S('metal') })) return
    f.box('#3d6b4a', 0.88, 0.48, 0.93, 0, 0.6, 0, { surf: c.S('metal') })
    f.box('#2f5239', 0.92, 0.05, 0.97, 0, 1.13, 0)
    for (const s of [-0.5, 0, 0.5]) f.box('#2f5239', 0.9, 0.4, 0.03, 0, 0.6, s * 1.8)
  },
  bench(c, f) {
    const wood = c.S('wood')
    if (c.lib && f.model('c:bench', 0, 0, -0.5, 1.9, 1.05, 0.96, { surf: wood, ry: Math.PI }) && f.model('c:bench', 0, 0, 0.5, 1.9, 1.05, 0.96, { surf: wood })) return
    for (const s of [-1, 1]) {
      f.box('#8a6238', 0.93, 0.04, 0.24, 0, 0.5, s * 0.6, { surf: wood })
      f.box('#8a6238', 0.93, 0.26, 0.04, 0, 0.84, s * 0.3, { surf: wood })
      for (const sx of [-0.8, 0.8]) f.box('#2b2f36', 0.04, 0.24, 0.24, sx, 0.24, s * 0.6)
    }
  },
  planter(c, f) {
    if (c.lib && f.model('c:planter', 0, 0, 0, 1.9, 1.08, 1.8, { surf: c.S('concrete') })) return
    f.box('#b3afa6', 0.93, 0.34, 0.88, 0, 0.34, 0, { surf: c.S('concrete') })
    for (const [lx, lz, r] of [[-0.4, 0.1, 0.5], [0.42, -0.15, 0.46], [0, 0.3, 0.4]]) f.box(c.leaf, r, r * 0.85, r, lx, 0.75, lz, { shape: 'ball' })
  },
  table(c, f) {
    const wood = c.S('wood')
    if (!(c.lib && f.model('workbench', 0, 0, 0, 1.86, 1.1, 1.5, { surf: wood }))) {
      f.box('#8a6a44', 0.92, 0.045, 0.66, 0, 1.0, 0, { surf: wood })
      for (const sx of [-0.84, 0.84]) for (const sz of [-0.58, 0.58]) f.box('#5a4a3a', 0.045, 0.48, 0.045, sx, 0.48, sz, { surf: wood })
      f.box('#5a4a3a', 0.86, 0.04, 0.6, 0, 0.3, 0, { surf: wood })
    }
    if (c.R() < 0.6) f.box(pick(CARD, c.R()), 0.24, 0.16, 0.3, -0.35, 1.25, 0.1, { surf: wood, ry: 0.3 })
  },
  // A tree in a kerb box: the box is the cover, the crown is above the fight.
  tree(c, f) {
    f.box('#b3afa6', 0.94, 0.26, 0.94, 0, 0.26, 0, { surf: c.S('concrete') })
    f.box('#5a4630', 0.84, 0.03, 0.84, 0, 0.54, 0, { surf: c.S('dirt') })
    const s = 1.15 + c.R() * 0.3, name = c.R() < 0.5 ? 'c:tree' : 'c:tree_oak', info = c.lib && c.lib.info(name)
    if (info && f.model(name, 0, 0.5, 0, info.size[0] * s, info.size[1] * s, info.size[2] * s, { ry: c.R() * 6 })) return
    f.box('#6a4a30', 0.15, 1.4, 0.15, 0, 1.9, 0, { shape: 'cyl', surf: c.S('wood') })
    for (const [lx, y, lz, r] of [[0, 4.1, 0, 1.5], [0.8, 3.5, 0.3, 1.1], [-0.7, 3.6, -0.4, 1.15]]) f.box(c.leaf, r, r * 0.85, r, lx, y, lz, { shape: 'ball' })
  },
  pallet(c, f) {
    for (let i = 0; i < 2; i++) if (!(c.lib && f.model('pallet', 0, i * 0.18, 0, 1.3, 0.18, 1.3, { surf: c.S('wood'), ry: i * 0.2 }))) f.box('#a07a4a', 0.62, 0.08, 0.62, 0, 0.09 + i * 0.18, 0, { surf: c.S('wood'), ry: i * 0.2 })
  },
  // A street lamp at the wall side of its cell, the arm over the lane (the frame looks at the lane along -z).
  lamp(c, f) {
    const glow = c.night ? 1 : 0.35, [x, z] = f.at(0, 0.05)
    if (!(c.lib && f.model('c:lamp', 0, 0, 0.3, 0.42, 5.4, 1.5, { surf: c.S('metal'), ry: c.lampTurn }))) {
      f.box('#3a3f4a', 0.07, 2.7, 0.07, 0, 2.7, 0.8, { shape: 'cyl', surf: c.S('metal') })
      f.box('#3a3f4a', 0.05, 0.05, 0.45, 0, 5.35, 0.4, { surf: c.S('metal') })
      f.box('#2b2f36', 0.16, 0.06, 0.24, 0, 5.3, 0.02)
    }
    f.box(c.K.light, 0.11, 0.03, 0.18, 0, 5.2, c.lib ? -0.25 : 0.02, { glow })
    c.lamp(x, 4.8, z, { color: c.K.light, intensity: 12, distance: 15 })
  },
}

export function drawProp(c, p) {
  const lv = c.lv, cx = (lv.wx(p.c[0]) + lv.wx(p.c[0] + p.w - 1)) / 2, cz = (lv.wz(p.c[1]) + lv.wz(p.c[1] + p.d - 1)) / 2
  // the long side of the frame follows the cells the piece holds, whatever turn the map gave it
  let ry = p.yaw || 0
  if (p.w !== p.d && (Math.abs(Math.round(ry / (Math.PI / 2))) % 2 === 1) !== p.w > p.d) ry = p.w > p.d ? Math.PI / 2 : 0
  if (p.kind === 'lamp') {
    // the lamp looks at the lane: a wall behind it, open ground in front (the look is (-sin, -cos) of the turn)
    const wall = (dx, dz) => lv.g[(p.c[1] + dz) * lv.W + p.c[0] + dx] === WALL
    const turns = [ry, 0, Math.PI / 2, Math.PI, -Math.PI / 2].filter((a) => { const fx = -Math.round(Math.sin(a)), fz = -Math.round(Math.cos(a)); return wall(-fx, -fz) && !wall(fx, fz) })
    if (turns.length) ry = turns[0]
  }
  const q = { long: Math.max(p.w, p.d) * CS, wide: Math.min(p.w, p.d) * CS, indoor: lv.tac.ground[p.c[1] * lv.W + p.c[0]] === 4 };
  (KINDS[p.kind] || KINDS.crate)(c, frame(c, cx, cz, ry), q)
}

export function drawMark(c, m) {
  const lv = c.lv, cx = (lv.wx(m.c[0]) + lv.wx(m.c[0] + m.w - 1)) / 2, cz = (lv.wz(m.c[1]) + lv.wz(m.c[1] + m.d - 1)) / 2
  const hw = (m.w * CS) / 2, hd = (m.d * CS) / 2, f = frame(c, cx, cz, 0), metal = c.S('metal')
  if (m.kind === 'tower') {
    // a pump house under the tank: the grid holds these cells as a wall
    f.box('#8c5444', hw - 0.25, 2.25, hd - 0.25, 0, 2.25, 0, { surf: c.S('brick') })
    f.box('#6b6258', hw - 0.18, 0.08, hd - 0.18, 0, 4.55, 0, { surf: c.S('concrete') })
    if (c.lib && f.model('water_tower', 0, 0, 0, hw * 2 - 0.05, 11, hd * 2 - 0.05, { surf: metal })) return
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box('#4a505a', 0.12, 3.4, 0.12, sx * (hw - 0.14), 3.4, sz * (hd - 0.14), { surf: metal })
    f.box('#5d646e', hw, 0.1, hd, 0, 6.9, 0, { surf: metal })
    f.box('#8a4f3a', hw - 0.15, 1.6, hd - 0.15, 0, 8.6, 0, { shape: 'cyl', surf: metal })
    f.box('#5a3a2c', hw - 0.1, 0.07, hd - 0.1, 0, 8.2, 0, { shape: 'cyl' })
    f.box('#6b3d2e', hw, 0.55, hd, 0, 10.75, 0, { shape: 'cone', surf: metal })
  } else if (m.kind === 'fountain') {
    const stone = c.S('stone')
    if (!(c.lib && f.model('fountain', 0, 0, 0, hw * 2 - 0.08, 1.1, hd * 2 - 0.08, { surf: stone }))) {
      f.box('#b5ad9c', hw - 0.04, 0.5, hd - 0.04, 0, 0.5, 0, { shape: 'cyl', surf: stone })
      f.box('#8f887a', hw - 0.3, 0.06, hd - 0.3, 0, 1.0, 0, { shape: 'cyl', surf: stone })
    }
    f.box('#5fb7d9', hw - 0.42, 0.03, hd - 0.42, 0, 1.06, 0, { shape: 'cyl', glow: c.night ? 0.35 : 0.12 })
    f.box('#b5ad9c', 0.26, 0.75, 0.26, 0, 1.75, 0, { shape: 'cyl', surf: stone })
    f.box('#b5ad9c', 0.72, 0.07, 0.72, 0, 2.5, 0, { shape: 'cyl', surf: stone })
    f.box('#9fd6ea', 0.12, 0.3, 0.12, 0, 2.85, 0, { shape: 'cyl', glow: c.night ? 0.35 : 0.12 })
  } else {
    // a tower crane: the jib points at the middle of the map
    const yel = '#e0a820', top = 22, ax = Math.abs(cx) > Math.abs(cz), dir = (ax ? cx : cz) > 0 ? -1 : 1
    const along = (t, s) => (ax ? [cx + dir * t, cz + s] : [cx + s, cz + dir * t])
    f.box('#8e8b86', hw - 0.05, 0.6, hd - 0.05, 0, 0.6, 0, { surf: c.S('concrete') })
    f.box(yel, 0.42, top / 2, 0.42, 0, top / 2 + 1.2, 0, { surf: metal })
    for (let y = 2.4; y < top; y += 1.8) f.box('#3a3a3a', 0.44, 0.05, 0.44, 0, y, 0)
    f.box('#d9d5cc', 0.7, 0.6, 0.7, ax ? 0 : 0.9, top - 0.2, ax ? 0.9 : 0)
    const beam = (t0, t1, y, h, col) => { const [x, z] = along((t0 + t1) / 2, 0); c.piece('flat', col, ax ? [(t1 - t0) / 2, h, 0.3] : [0.3, h, (t1 - t0) / 2], [x, y, z], null, { surf: metal }) }
    beam(-5, 15, top + 1.5, 0.3, yel)
    beam(-5, -2.5, top + 0.7, 0.55, '#6b6f78')
    const [hx, hz] = along(11, 0)
    c.piece('flat', '#2b2f36', [0.03, 4, 0.03], [hx, top - 2.8, hz])
    c.piece('flat', yel, [0.25, 0.3, 0.25], [hx, top - 7, hz], null, { surf: metal })
  }
}
