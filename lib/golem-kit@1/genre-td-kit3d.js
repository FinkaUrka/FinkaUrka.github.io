/*
 * genre-td-kit3d.js: башни эпохи old (средневековье, природа, фэнтези) из частей Kenney Tower Defense Kit
 * (golem-td@1, CC0). Дима 28.11.2026: «улучшить дизайн башен» — были цилиндры с крышкой. Башня: этажи набора
 * (низ, середины, верх с зубцами или крыша) одной склейкой и голова (орудие набора или своя деталь) — голова
 * поворачивается к цели. Уровни видны: 2 — выше на этаж, серебряная кромка и флаг; 3 — ещё этаж, золотая кромка,
 * золотой флаг и две звезды. Яркая отделка набора (красная, фиолетовая) — в цвет башни; камень набора в тёплый
 * (в фэнтези остаётся сиреневым). Нет моделей — null, вид берёт фигуры genre-td-towers3d.js.
 *
 *   KIT_TOWERS[kind]                      // из чего собрана башня
 *   kitTower(L, lib, kind, lv, color, T)  // { base, head, headY, spin, muzzle, yaw } (геометрии) или null
 */
import { towerParts } from './genre-td-towers3d.js'
import { P as part } from './look3d-parts.js'

const R = 'tower_round_', S = 'tower_square_'
/** Этажи по уровням: base — всегда, mid[i] — с уровня i + 2, top — верх; head — орудие набора или своя голова. */
export const KIT_TOWERS = {
  gun: { base: [R + 'bottom_a'], mid: [R + 'middle_a', R + 'middle_c'], top: R + 'top_b', head: 'weapon_turret', sink: 0.36 },
  cannon: { base: [S + 'bottom_a'], mid: [S + 'middle_b', S + 'middle_a'], top: S + 'top_a', head: 'weapon_catapult', sink: 0.36 },
  sniper: { base: [R + 'bottom_c', R + 'middle_a'], mid: [R + 'middle_b', R + 'middle_c'], top: R + 'top_c', head: 'weapon_ballista', sink: 0.36 },
  frost: { base: [R + 'bottom_b'], mid: [R + 'middle_c', R + 'middle_a'], top: R + 'crystals', own: true, lift: 0.55, tint: '#8fd8ff' },
  tesla: { base: [S + 'bottom_c', S + 'middle_c'], mid: [S + 'middle_a', S + 'middle_b'], top: S + 'roof_a', own: true, lift: 0.45 },
  poison: { base: [R + 'bottom_b'], mid: [R + 'middle_b', R + 'middle_a'], top: R + 'top_a', own: true, lift: -0.3 },
  support: { base: ['tower_round_base', R + 'bottom_a'], mid: [R + 'middle_a', R + 'middle_c'], top: R + 'roof_b', own: true, lift: -0.25 },
}
const K = 1.25 // единица набора -> метры башни на клетке
const KIND_COL = { gun: '#e0b050', cannon: '#d0603a', frost: '#7ad8ff', sniper: '#c8c8d8', tesla: '#a080ff', poison: '#7ad04a', support: '#ffd84a' }

const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b
// Склейка геометрий (position, normal, color, glow) со своими матрицами и перекраской цвета вершины.
function mergeGeos(THREE, list) {
  let nv = 0, ni = 0
  for (const it of list) { nv += it.geo.attributes.position.count; ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glw = new Float32Array(nv), idx = new Uint32Array(ni)
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(), rgb = [0, 0, 0]
  let vo = 0, io = 0
  for (const it of list) {
    const g = it.geo, n = g.attributes.position.count, Pa = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, G = g.attributes.glow
    nm.getNormalMatrix(it.m)
    for (let i = 0; i < n; i++) {
      const o = (vo + i) * 3
      v.fromBufferAttribute(Pa, i).applyMatrix4(it.m); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z
      if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nrm[o] = v.x; nrm[o + 1] = v.y; nrm[o + 2] = v.z } else nrm[o + 1] = 1
      if (C) { rgb[0] = C.getX(i); rgb[1] = C.getY(i); rgb[2] = C.getZ(i) } else rgb[0] = rgb[1] = rgb[2] = 1
      if (it.color) it.color(rgb)
      col[o] = rgb[0]; col[o + 1] = rgb[1]; col[o + 2] = rgb[2]
      glw[vo + i] = G ? G.getX(i) : 0
    }
    if (g.index) { const I = g.index.array; for (let k = 0; k < I.length; k++) idx[io + k] = vo + I[k]; io += I.length } else { for (let k = 0; k < n; k++) idx[io + k] = vo + k; io += n }
    vo += n
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setAttribute('glow', new THREE.BufferAttribute(glw, 1))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingBox(); out.computeBoundingSphere()
  return out
}

const cache = new Map()
export function kitTower(L, lib, kind, lv, color, T) {
  const cfg = KIT_TOWERS[kind]
  if (!lib || !cfg) return null
  const names = [...cfg.base, ...cfg.mid.slice(0, Math.max(0, lv - 1)), cfg.top, ...(cfg.head ? [cfg.head] : [])]
  if (!names.every((n) => lib.has(n))) return null
  const key = [kind, lv, color || '', T.setting].join('|')
  if (cache.has(key)) return cache.get(key)
  const THREE = L.THREE, Pal = L.palette
  const acc = new THREE.Color(color || KIND_COL[kind] || '#e0b050'), accL = Math.max(0.05, lumOf(acc.r, acc.g, acc.b))
  const fantasy = T.setting === 'fantasy'
  const stone = new THREE.Color(T.setting === 'nature' ? '#c4bba8' : '#cbbfa9'), stoneL = lumOf(stone.r, stone.g, stone.b)
  const wood = new THREE.Color('#a8703f'), woodL = lumOf(wood.r, wood.g, wood.b)
  const tint = cfg.tint ? new THREE.Color(cfg.tint) : null
  // Перекраска: насыщенное — отделка (в цвет башни; у орудия — дерево), серое — камень.
  const recolor = (weapon, isTop) => (rgb) => {
    const mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]), l = lumOf(rgb[0], rgb[1], rgb[2])
    // Насыщенность по HSV: сиреневый камень набора ~0,2, красная и фиолетовая отделка ~0,8.
    if (mx > 0.04 && (mx - mn) / mx > 0.42) {
      const c = weapon ? wood : isTop && tint ? tint : acc, cl = weapon ? woodL : isTop && tint ? lumOf(tint.r, tint.g, tint.b) : accL
      const k = Math.min(1.6, l / Math.max(0.02, cl) * (weapon ? 0.9 : 0.75))
      rgb[0] = c.r * k; rgb[1] = c.g * k; rgb[2] = c.b * k
    } else if (!fantasy && !weapon) {
      const k = l / stoneL
      rgb[0] = stone.r * k; rgb[1] = stone.g * k; rgb[2] = stone.b * k
    }
  }
  const list = [], m = new THREE.Matrix4(), sc = new THREE.Matrix4().makeScale(K, K, K)
  let y = 0
  for (const n of [...cfg.base, ...cfg.mid.slice(0, Math.max(0, lv - 1)), cfg.top]) {
    const info = lib.info(n), h = info && info.size ? info.size[1] : 0.5
    list.push({ geo: lib.geo(n), m: m.clone().makeTranslation(0, y, 0).premultiply(sc), color: recolor(false, n === cfg.top) })
    if (n !== cfg.top) y += h * 0.98
  }
  const topInfo = lib.info(cfg.top), topH = topInfo && topInfo.size ? topInfo.size[1] : 0.5
  // Отметки уровня: кромка (серебро, золото), флаг на зубце, звёзды на фасаде.
  const extra = []
  const ring = (y0, c) => extra.push(['torus', c, [0.52 * K, 0.52 * K, 0.035], [0, y0, 0], [Math.PI / 2, 0, 0]])
  if (lv >= 2) {
    const trim = lv >= 3 ? '#ffcf4a' : '#e6ebf0', fy = (y + topH) * K
    ring(y * K + 0.02, trim)
    extra.push(['cyl', '#5a3a22', [0.025, 0.42, 0.025], [0.42 * K, fy + 0.3, 0.42 * K]], ['box', lv >= 3 ? '#ffcf4a' : '#' + acc.getHexString(), [0.22, 0.14, 0.015], [0.42 * K + 0.12, fy + 0.6, 0.42 * K]])
  }
  if (lv >= 3) for (const s of [-1, 1]) extra.push(['oct', '#ffd84a', [0.07, 0.1, 0.035], [s * 0.13, 0.42 * K, 0.5 * K], null, 1])
  if (extra.length) {
    const g = L.parts.merge(extra.map((a) => part(...a)))
    list.push({ geo: g, m: new THREE.Matrix4() })
  }
  const base = mergeGeos(THREE, list)
  // Голова: орудие набора (смотрит в +z, вид ждёт −z: поворот на пол-оборота) или своя деталь эпохи old.
  let head, headY, spin = 0, muzzle = [0, 0.3, -0.5]
  if (cfg.head) {
    const hi = lib.info(cfg.head), hs = hi && hi.size ? hi.size : [0.6, 0.5, 0.6]
    const hm = new THREE.Matrix4().makeRotationY(Math.PI).premultiply(new THREE.Matrix4().makeScale(K, K, K))
    head = mergeGeos(THREE, [{ geo: lib.geo(cfg.head), m: hm, color: recolor(true, false) }])
    headY = (y + topH * cfg.sink) * K
    muzzle = [0, hs[1] * 0.55 * K, -hs[2] * 0.55 * K]
  } else {
    const tp = towerParts(kind, lv, 'old', color, Pal)
    head = L.parts.merge(tp.head.map((a) => part(...a)))
    if (!head.attributes.glow) head.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(head.attributes.position.count), 1))
    headY = (y + topH) * K + cfg.lift
    spin = tp.spin
    muzzle = [0, 0, 0]
  }
  const out = { base, head, headY, spin, muzzle, kit: true }
  cache.set(key, out)
  return out
}
