/*
 * look3d-bridge.js: мост L.road({ bridge: true }) и то, что под ним, по сеттингу (KITS в look3d-set.js).
 *
 * Пролёт длиной S вдоль -z склеивается в одну геометрию и повторяется рядом InstancedMesh
 * (look3d-land.js). Виды: stone каменный с зубчатым парапетом и арками (средневековье, фэнтези),
 * clay песчаник (пустыня), coral камень в кораллах (под водой), wood деревянный на сваях (природа),
 * suspension подвесной с красными пилонами (современность), neon металл и неон (киберпанк),
 * synth неоновые арки над дорогой (ретро), metal фермы над пропастью (космос).
 * Под мостом (UNDER): sea вода с островами, open открытая вода, void пропасть, trench впадина
 * на дне, canyon каньон с рекой. Настил дороги по виду моста: deckOf.
 */
import { P, mix, shade, tag } from './look3d-base.js'
import { stoneOf, royal } from './look3d-set.js'

// water высота воды (null: воды нет), bed дно у моста, top высота суши, isles острова пятнами
// (иначе сплошной берег за пропастью), gap ширина воды или пропасти от края моста.
export const UNDER = {
  sea: { water: -4.5, bed: -9, top: 10, isles: true, gap: [7, 20] },
  open: { water: -4.5, bed: -9, top: 0, isles: false, gap: null },
  void: { water: null, bed: -60, top: 1.0, isles: false, gap: [5, 10] },
  trench: { water: null, bed: -14, top: 0.8, isles: false, gap: [3, 8] },
  canyon: { water: -13, bed: -17, top: 1.5, isles: false, gap: [5, 10] },
}
// Низ опор: у воды чуть ниже неё, у пропасти глубоко (туман прячет).
export const footOf = (u) => (u.water != null ? u.water - 2 : u.top > 0 ? u.bed : -12)

// Цвет воды под мостом по сеттингу.
export function waterOf(setting, p, night) {
  if (setting === 'cyberpunk') return '#0c1a3c'
  if (setting === 'retro') return '#2a1157'
  if (setting === 'desert') return '#2a8fa3'
  return night ? mix('#123a6a', p.sky, 0.3) : mix('#1a5296', p.sky, 0.1)
}

// Настил: вид дороги и цвет её камня, когда игра не задала kind сама.
export function deckOf(kind, p) {
  if (kind === 'stone') return { kind: 'stone', path: mix(p.path, p.rock, 0.5) }
  if (kind === 'clay') return { kind: 'stone', path: mix(p.path, '#e7c08a', 0.35) }
  if (kind === 'coral') return { kind: 'stone', path: mix(p.path, p.rock, 0.45) }
  if (kind === 'wood') return { kind: 'planks' }
  if (kind === 'neon') return { kind: 'neon' }
  if (kind === 'synth') return { kind: 'grid' }
  if (kind === 'metal') return { kind: 'metal' }
  return null
}

// Детали пролёта длиной S (от z = 0 до z = -S) для полуширины дороги W2. Поверхность библиотеки
// текстур (look3d-texlib.js): кладка у каменных, дерево у деревянного, металл у остальных
// (знамёна, трава, кораллы и фонари без текстуры); у подвесного своей нет.
export function bridgeParts(kind, c, W2, S, r, under) {
  const foot = footOf(under || UNDER.open)
  if (kind === 'stone' || kind === 'clay' || kind === 'coral') return tag(masonry(kind, c, W2, S, r, under || UNDER.open, foot), 'wall')
  if (kind === 'wood') return tag(wooden(c, W2, S, r, foot), 'wood')
  if (kind === 'neon') return tag(neon(c, W2, S, foot), 'metal')
  if (kind === 'synth') return tag(synth(c, W2, S, foot), 'metal')
  if (kind === 'metal') return tag(metal(c, W2, S, foot), 'metal')
  return suspension(W2, S)
}

// Каменный мост: толстый настил, парапет с зубцами, кладка гранями, опоры с волнорезами и
// арки между ними (свод снизу, кольцо камней по краю, пазухи до настила).
function masonry(kind, c, W2, S, r, u, foot) {
  const st = stoneOf(c, kind), dark = shade(st, -0.2), lite = shade(st, 0.12), out = []
  const X = W2 + 0.95, yB = -0.66, tone = () => shade(st, (r() - 0.5) * 0.18)
  out.push(P('flat', dark, [X, 0.33, S / 2], [0, -0.33, -S / 2]))
  for (const s of [-1, 1]) {
    const xw = s * (W2 + 0.5)
    out.push(...tag([P('flat', mix(c.leaf, c.ground, 0.4), [0.1, 0.03, S / 2], [s * (W2 + 0.02), 0.02, -S / 2])], 0))
    out.push(P('flat', st, [0.42, 0.36, S / 2], [xw, 0.36, -S / 2]), P('flat', lite, [0.47, 0.05, S / 2 + 0.01], [xw, 0.75, -S / 2]))
    if (kind === 'clay') out.push(...tag([P('flat', mix(c.sky, '#1f8f9a', 0.55), [0.02, 0.07, S / 2], [s * (X + 0.02), 0.45, -S / 2])], 0))
    // Зубцы: у замка прямоугольные блоки, у песчаника ступенькой, у кораллов камни-валуны.
    for (let z = 0.85; z < S; z += 1.7) {
      if (kind === 'clay') out.push(P('flat', st, [0.36, 0.12, 0.42], [xw, 0.92, -z]), P('flat', lite, [0.26, 0.08, 0.26], [xw, 1.12, -z]))
      else if (kind === 'coral') out.push(P('rock', tone(), [0.42, 0.24, 0.5], [xw, 0.88, -z], [0, r() * 3, 0]))
      else out.push(P('brick', tone(), [0.43, 0.26, 0.5], [xw, 1.04, -z]))
    }
    // Кладка: крупные камни по внешней грани в два ряда со сдвигом.
    for (let z = 0.4, i = 0; z < S; z += 1.2, i++) for (const [y, off] of [[-0.42, 0], [0.32, 0.6]]) {
      if (z + off < S - 0.3) out.push(P('flat', tone(), [0.05, 0.2, 0.5 + r() * 0.08], [s * (X + 0.02), y + (i % 2) * 0.04, -(z + off)]))
    }
  }
  // Опоры каждые 12 с волнорезами и арки между ними.
  // Пята арки у воды, над пропастью не ниже 6 под настилом: ниже идут только опоры.
  const span = 12, half = (span - 2.2) / 2, ys = Math.max((u.water != null ? u.water : foot) + 0.4, yB - 6.45), rise = Math.max(1, yB - 0.45 - ys)
  for (let z0 = 0; z0 < S - 0.01; z0 += span) {
    out.push(P('flat', st, [X + 0.04, (yB - foot) / 2, 1.1], [0, (yB + foot) / 2, -z0]))
    for (const s of [-1, 1]) {
      out.push(P('flat', dark, [0.55, (yB - 0.3 - foot) / 2, 0.55], [s * (X + 0.25), (yB - 0.3 + foot) / 2, -z0], [0, Math.PI / 4, 0]))
      out.push(P('cone', lite, [0.78, 0.35, 0.78], [s * (X + 0.25), yB + 0.05, -z0], [0, Math.PI / 4, 0]))
      if (kind === 'coral') out.push(...coral(c, s * (X + 0.3), (u.water != null ? u.water : ys) + 0.8, -z0 - 1.5, r))
    }
    const zc = z0 + span / 2, n = 10, pts = []
    for (let i = 0; i <= n; i++) { const t = Math.PI * (1 - i / n); pts.push([zc + half * Math.cos(t), ys + rise * Math.sin(t)]) }
    for (let i = 0; i < n; i++) {
      const [za, ya] = pts[i], [zb, yb] = pts[i + 1], dz = -(zb - za), dy = yb - ya, L = Math.hypot(dz, dy), ang = Math.atan2(-dy, dz)
      const zm = -(za + zb) / 2, ym = (ya + yb) / 2, ny = -dz / L, nz = dy / L
      out.push(P('flat', dark, [X - 0.02, 0.16, L / 2 + 0.02], [0, ym + ny * 0.16, zm + nz * 0.16], [ang, 0, 0]))
      for (const s of [-1, 1]) out.push(P('flat', i % 2 ? lite : st, [0.06, 0.24, L / 2 + 0.03], [s * (X + 0.04), ym + ny * 0.24, zm + nz * 0.24], [ang, 0, 0]))
    }
    const m = 8
    for (let k = 0; k < m; k++) {
      const zk = zc - half + (k + 0.5) * ((2 * half) / m), q = (zk - zc) / half, yk = ys + rise * Math.sqrt(Math.max(0, 1 - q * q)) + 0.4
      if (yB - yk > 0.05) out.push(P('flat', k % 2 ? st : shade(st, -0.05), [X, (yB - yk) / 2, half / m + 0.01], [0, (yB + yk) / 2, -zk]))
    }
  }
  // Знамёна на парапете раз в пролёт у замкового моста.
  if (kind === 'stone') for (const s of [-1, 1]) out.push(...banner(c, s * (W2 + 0.5), 1.2, -S / 2 + s * 6))
  return out
}

function banner(c, x, y, z) {
  const bl = royal(c), g = c.gold, wd = shade(c.wood, -0.05)
  return tag([
    P('cyl', wd, [0.05, 1.2, 0.05], [x, y + 1.2, z]), P('cyl', wd, [0.03, 0.36, 0.03], [x, y + 2.25, z + 0.05], [0, 0, Math.PI / 2]),
    P('cone', g, [0.07, 0.13, 0.07], [x, y + 2.55, z]), P('flat', bl, [0.3, 0.55, 0.02], [x, y + 1.66, z + 0.07]),
    P('cone', bl, [0.15, 0.13, 0.02], [x - 0.15, y + 0.98, z + 0.07], [0, 0, Math.PI]), P('cone', bl, [0.15, 0.13, 0.02], [x + 0.15, y + 0.98, z + 0.07], [0, 0, Math.PI]),
    P('flat', g, [0.31, 0.035, 0.025], [x, y + 2.19, z + 0.07]), P('oct', g, [0.08, 0.14, 0.03], [x, y + 1.74, z + 0.1], null, 0.3),
  ], 0)
}

function coral(c, x, y, z, r) {
  const out = []
  for (let i = 0; i < 4; i++) {
    const col = [c.scenery, mix(c.scenery, c.accent, 0.45), mix(c.scenery, c.danger, 0.5)][i % 3], zz = z - i * 0.9, h = 0.3 + r() * 0.3
    out.push(P('cyl', col, [0.08, h, 0.08], [x + (r() - 0.5) * 0.3, y + h, zz], [(r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6]), P('ball', shade(col, 0.2), [0.14, 0.14, 0.14], [x, y + h * 2, zz]))
  }
  out.push(P('ball', shade(c.leaf, -0.1), [0.1, 0.9, 0.05], [x + 0.1, y - 0.6, z - 3]))
  return tag(out, 0)
}

// Деревянный мост: настил, концы досок по краям, перила на столбах, сваи с раскосами, фонари.
function wooden(c, W2, S, r, foot) {
  const wd = c.wood, dk = shade(wd, -0.22), out = [P('flat', shade(wd, -0.08), [W2 + 0.35, 0.12, S / 2], [0, -0.12, -S / 2])]
  for (const s of [-1, 1]) {
    out.push(P('flat', dk, [0.16, 0.24, S / 2], [s * (W2 + 0.15), -0.42, -S / 2]))
    for (let z = 0.5; z < S; z += 1.0) out.push(P('flat', shade(wd, (r() - 0.5) * 0.2), [0.1, 0.07, 0.3], [s * (W2 + 0.42), -0.06, -z]))
    for (let z = 1.2; z < S; z += 2.4) out.push(P('cyl', wd, [0.08, 0.52, 0.08], [s * (W2 + 0.3), 0.5, -z]), P('cone', shade(wd, 0.14), [0.09, 0.07, 0.09], [s * (W2 + 0.3), 1.08, -z]))
    out.push(P('flat', shade(wd, 0.08), [0.06, 0.06, S / 2], [s * (W2 + 0.3), 0.92, -S / 2]), P('flat', wd, [0.05, 0.05, S / 2], [s * (W2 + 0.3), 0.55, -S / 2]))
  }
  for (let z = 4; z < S; z += 8) {
    const h = (-0.5 - foot) / 2, ym = (-0.5 + foot) / 2
    for (const s of [-1, 1]) out.push(P('cyl', dk, [0.2, h, 0.2], [s * (W2 - 0.3), ym, -z]))
    const L = Math.hypot(2 * (W2 - 0.3), 2.6)
    for (const s of [-1, 1]) out.push(P('cyl', dk, [0.07, L / 2, 0.07], [0, -2.1, -z], [0, 0, s * Math.atan2(2 * (W2 - 0.3), 2.6)]))
  }
  for (let z = 6; z < S; z += 12) { const s = (z / 12) % 2 < 1 ? 1 : -1; out.push(...tag([P('box', '#3a2f28', [0.12, 0.14, 0.12], [s * (W2 + 0.3), 1.3, -z])], 0), P('ball', '#ffd27a', [0.08, 0.1, 0.08], [s * (W2 + 0.3), 1.29, -z], null, 1)) }
  return out
}

// Киберпанк: тёмный металл, неоновые полосы по краям, ферма сверху, опоры со светящимися кольцами.
function neon(c, W2, S, foot) {
  const m = '#2f3550', d = '#1c2036', out = [P('flat', d, [W2 + 0.7, 0.3, S / 2], [0, -0.32, -S / 2])]
  for (const s of [-1, 1]) {
    const x = s * (W2 + 0.45)
    out.push(P('flat', c.glow, [0.05, 0.03, S / 2], [s * (W2 + 0.05), 0.03, -S / 2], null, 1))
    out.push(P('flat', '#2a2f4a', [0.18, 0.4, S / 2], [x, 0.4, -S / 2]), P('flat', c.glow, [0.05, 0.03, S / 2], [x, 0.83, -S / 2], null, 1), P('flat', c.danger, [0.02, 0.04, S / 2], [s * (W2 + 0.64), 0.2, -S / 2], null, 1))
    out.push(P('box', m, [0.1, 0.1, S / 2], [x, 2.65, -S / 2]), P('flat', c.danger, [0.03, 0.02, S / 2], [x, 2.53, -S / 2], null, 1))
    for (let z = 0; z < S; z += 4) {
      out.push(P('box', m, [0.08, 0.92, 0.08], [x, 1.72, -z]))
      const L = Math.hypot(4, 1.8)
      out.push(P('flat', m, [0.05, L / 2, 0.05], [x, 1.72, -z - 2], [((z / 4) % 2 ? 1 : -1) * Math.atan2(4, 1.8), 0, 0]))
    }
  }
  for (let z = 8; z < S; z += 16) for (const s of [-1, 1]) {
    out.push(P('box', '#232842', [0.6, (-0.6 - foot) / 2, 0.6], [s * (W2 - 0.8), (-0.6 + foot) / 2, -z]))
    for (const y of [-1.6, -3.0]) out.push(P('flat', c.glow, [0.62, 0.05, 0.62], [s * (W2 - 0.8), y, -z], null, 1))
  }
  return out
}

// Ретро: тёмный настил, розовые кромки и неоновые арки над дорогой через одну цветом.
function synth(c, W2, S, foot) {
  const d = '#1d0f3a', cyan = '#3ad7ff', out = [P('flat', d, [W2 + 0.5, 0.3, S / 2], [0, -0.32, -S / 2])]
  for (const s of [-1, 1]) out.push(P('flat', c.danger, [0.06, 0.04, S / 2], [s * (W2 + 0.1), 0.04, -S / 2], null, 1), P('flat', '#2a1650', [0.12, 0.3, S / 2], [s * (W2 + 0.38), 0.3, -S / 2]), P('flat', cyan, [0.03, 0.03, S / 2], [s * (W2 + 0.38), 0.62, -S / 2], null, 1))
  const R = W2 + 0.4, n = 12
  for (let z = 6, k = 0; z < S; z += 12, k++) {
    const col = k % 2 ? cyan : c.danger
    for (let i = 0; i < n; i++) {
      const t0 = Math.PI * (i / n), t1 = Math.PI * ((i + 1) / n), x0 = R * Math.cos(t0), y0 = R * Math.sin(t0) * 0.85 + 0.6, x1 = R * Math.cos(t1), y1 = R * Math.sin(t1) * 0.85 + 0.6
      out.push(P('cyl', col, [0.07, Math.hypot(x1 - x0, y1 - y0) / 2 + 0.02, 0.07], [(x0 + x1) / 2, (y0 + y1) / 2, -z], [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2], 1))
    }
    for (const s of [-1, 1]) out.push(P('cyl', col, [0.07, 0.3, 0.07], [s * R, 0.3, -z], null, 1), P('cyl', '#c9cfe6', [0.35, (-0.6 - foot) / 2, 0.35], [s * (W2 - 0.5), (-0.6 + foot) / 2, -z]))
  }
  return out
}

// Космос: металлические панели, трубчатые перила на стойках, огни, фермы вниз в пропасть.
function metal(c, W2, S, foot) {
  const m = '#8f96aa', dk = '#4f566b', out = [P('flat', m, [W2 + 0.6, 0.3, S / 2], [0, -0.32, -S / 2]), P('flat', dk, [W2 + 0.3, 0.25, S / 2], [0, -0.85, -S / 2])]
  for (const s of [-1, 1]) {
    const x = s * (W2 + 0.4)
    out.push(P('cyl', '#c3c9d8', [0.06, S / 2, 0.06], [x, 0.95, -S / 2], [Math.PI / 2, 0, 0]), P('cyl', '#c3c9d8', [0.04, S / 2, 0.04], [x, 0.5, -S / 2], [Math.PI / 2, 0, 0]))
    for (let z = 1; z < S; z += 2) out.push(P('cyl', dk, [0.04, 0.48, 0.04], [x, 0.48, -z]))
    for (let z = 2; z < S; z += 4) out.push(P('ball', z % 8 ? c.accent : c.danger, [0.06, 0.06, 0.06], [s * (W2 + 0.62), -0.32, -z], null, 1))
  }
  for (let z = 12; z < S; z += 24) for (const s of [-1, 1]) {
    const x = s * (W2 - 0.2), h = (-1.1 - foot) / 2, ym = (-1.1 + foot) / 2
    out.push(P('box', dk, [0.25, h, 0.25], [x, ym, -z - 1.2]), P('box', dk, [0.25, h, 0.25], [x, ym, -z + 1.2]))
    for (let y = -3; y > foot + 2; y -= 4) out.push(P('flat', m, [0.12, 0.12, 1.3], [x, y, -z]), P('ball', c.accent, [0.08, 0.08, 0.08], [x + s * 0.28, y, -z], null, 1))
  }
  return out
}

// Подвесной мост (как был): пилоны в начале, тросы провисают к середине, ванты, перила, настил.
const RED = '#c8433a'
function suspension(W2, S) {
  const cx = W2 + 1.3, top = 14.8, low = 1.7, out = []
  out.push(P('flat', '#9aa0aa', [W2 + 1.35, 0.35, S / 2], [0, -0.36, -S / 2]))
  for (const s of [-1, 1]) {
    out.push(P('flat', '#c9ccd2', [0.5, 0.07, S / 2], [s * (W2 + 0.55), 0.07, -S / 2]), P('flat', RED, [0.12, 0.32, S / 2], [s * (W2 + 1.32), -0.22, -S / 2]))
    out.push(P('flat', RED, [0.05, 0.05, S / 2], [s * (W2 + 1.1), 1.0, -S / 2]), P('flat', RED, [0.035, 0.035, S / 2], [s * (W2 + 1.1), 0.55, -S / 2]))
    out.push(P('flat', RED, [0.5, 6.6, 0.62], [s * cx, -1.6, 0]), P('flat', RED, [0.42, 5, 0.52], [s * cx, 10, 0]), P('flat', shade(RED, 0.12), [0.5, 0.25, 0.6], [s * cx, 15.2, 0]))
    for (let z = 1; z < S; z += 2) out.push(P('flat', RED, [0.035, 0.5, 0.035], [s * (W2 + 1.1), 0.5, -z]))
    const yc = (t) => low + (top - low) * (2 * t - 1) * (2 * t - 1)
    for (let k = 0; k < 16; k++) {
      const t0 = k / 16, t1 = (k + 1) / 16, y0 = yc(t0), y1 = yc(t1), z0 = -t0 * S, z1 = -t1 * S
      const len = Math.hypot(y1 - y0, z1 - z0)
      out.push(P('cyl', shade(RED, -0.08), [0.07, len / 2 + 0.03, 0.07], [s * cx, (y0 + y1) / 2, (z0 + z1) / 2], [Math.atan2(z1 - z0, y1 - y0), 0, 0]))
    }
    for (let z = 3; z < S - 2; z += 3) { const y = yc(z / S); if (y > 1.4) out.push(P('cyl', RED, [0.025, (y - 1) / 2, 0.025], [s * cx, (y + 1) / 2, -z])) }
  }
  out.push(P('flat', RED, [cx, 0.3, 0.35], [0, -1.2, 0]))
  return out
}
