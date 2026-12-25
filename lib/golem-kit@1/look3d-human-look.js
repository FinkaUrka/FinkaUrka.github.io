/*
 * look3d-human-look.js: внешность человека из сида (look3d-human.js): пол, возраст, рост, полнота, одежда, причёска,
 * цвета кожи, волос и одежды по стилю, характер походки. Один сид — один и тот же человек (тест сверяет).
 *
 *   personLook(7, { gender: 'f', top: 'jacket' }, 'toon')
 *   -> { fem, fat, height, age, headK, hair, top, bottom, helmet, cap, pack, beard, mask, colors, sleeve, pants, neck, gait }
 *
 * Опции сильнее сида: gender ('m' | 'f'), age ('child' | 'adult' | 'old'), build ('slim' | 'normal' | 'strong' | 'heavy'),
 * height (м), top ('tee' | 'shirt' | 'jacket' | 'armor'), bottom ('pants' | 'shorts' | 'skirt'), hair (причёска HAIRS),
 * helmet, cap, backpack, beard (true | false), kind ('civilian' | 'soldier'), цвета skin, hairColor, color (верх),
 * pants (низ), shoes, accent, gear (металл шлема и брони). Без DOM и three.
 */

export const HAIRS = ['short', 'long', 'ponytail', 'bun', 'curly', 'bald']
export const TOPS = ['tee', 'shirt', 'jacket', 'armor']
export const BOTTOMS = ['pants', 'shorts', 'skirt']
// Куски геометрии, которые бывают не у всех (бит маски видимости; без бита кусок всегда виден).
export const PIECE = { hairShort: 0, hairLong: 1, hairPony: 2, hairBun: 3, hairCurly: 4, skirt: 5, jacket: 6, helmet: 7, pack: 8, armor: 9, cap: 10, beard: 11 }
const HAIR_BITS = { short: [PIECE.hairShort], long: [PIECE.hairShort, PIECE.hairLong], ponytail: [PIECE.hairShort, PIECE.hairPony], bun: [PIECE.hairShort, PIECE.hairBun], curly: [PIECE.hairCurly], bald: [] }

// Детерминированная случайность (mulberry32): тот же сид — та же последовательность.
export function seeded(seed) {
  let a = (Math.floor(Math.abs(+seed || 0) * 2654435761) ^ 0x9e3779b9) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length]
const range = (r, a, b) => a + (b - a) * r()
// Выбор по весам: { short: 6, long: 1 }.
function weighted(r, w) {
  const keys = Object.keys(w)
  let sum = 0
  for (const k of keys) sum += w[k]
  let x = r() * sum
  for (const k of keys) { x -= w[k]; if (x < 0) return k }
  return keys[keys.length - 1]
}

// Цвета по стилю. Реализм: приглушённые ткани улицы (по мотивам пешеходов slop-newyork); мульт и воксель: чистые яркие;
// пластилин: тёплые пастельные; неон: тёмные костюмы и светящийся акцент.
const SKINS = {
  real: ['#e0b090', '#c68863', '#a96f4c', '#8a5535', '#6b3d24', '#d9a077', '#f0c8a8'],
  toon: ['#ffd2b0', '#f2b48c', '#d9935f', '#a8683f', '#7a4528', '#ffe0c8'],
  clay: ['#f3c4a0', '#e6a77c', '#c98654', '#9c6038', '#f8d6bb'],
  voxel: ['#f0b98d', '#c98c5e', '#9a6440', '#6e4428', '#f7cfa8'],
  neon: ['#c9a58e', '#a07a62', '#7a5640', '#5a3c2c', '#dcbca8'],
}
const HAIR_COLORS = {
  real: ['#1a1512', '#3a2a1a', '#584022', '#8f6d43', '#5e3020', '#2a2624', '#b89a6a'],
  toon: ['#2b211c', '#5a3a24', '#8a5a2e', '#e0b25a', '#b8452a', '#1f1f2b', '#e86fb0', '#4f8de0'],
  clay: ['#3a2a20', '#6b4428', '#a66a34', '#e0b060', '#c0502c'],
  voxel: ['#3b2716', '#5a3a1e', '#2a2a2a', '#c9a050', '#8a4422'],
  neon: ['#15151c', '#e9e9f2', '#22e8ff', '#ff2e93', '#2b2b36'],
}
const TOPS_C = {
  real: ['#2b3a52', '#33332f', '#8a6a44', '#5a2f2f', '#4f5238', '#6a6a66', '#e6e4de', '#9db4cf', '#7a2630', '#c9c1b2'],
  toon: ['#e94f4f', '#4f8de9', '#f2c14e', '#4fbf7a', '#9b6de0', '#f08a3e', '#3ec6c6', '#f4f1ea', '#e85d9a'],
  clay: ['#e8735a', '#6fa8dc', '#f6c85f', '#8fc97a', '#c49ad8', '#f2a65a', '#f0e6d2'],
  voxel: ['#3aa7c9', '#7a4fbf', '#c94a3a', '#4a9c3a', '#e0a030', '#e8e8e8'],
  neon: ['#1a1d2b', '#20182a', '#14202a', '#2a1a22', '#1c1c22'],
}
const BOTTOMS_C = {
  real: ['#22242c', '#35485b', '#51473d', '#7c7160', '#252526', '#2f4a6e', '#5f7088'],
  toon: ['#2f3d5c', '#3a3a44', '#6b5640', '#2f5c3e', '#4a5a8a', '#8a4a6a'],
  clay: ['#4a5a7a', '#6d5a4a', '#3e6a5a', '#7a4a5a', '#5a5a66'],
  voxel: ['#3b3fa0', '#4a3a2a', '#2a5a2a', '#5a5a5a'],
  neon: ['#101218', '#14101a', '#0e141a'],
}
const SHOES = { real: ['#201e1c', '#3b2b1f', '#e8e6e0', '#4a3524'], toon: ['#3b2c22', '#f4f1ea', '#2a2a33', '#c0392b'], clay: ['#4a3628', '#f2ece0', '#3a3a44'], voxel: ['#3a3a3a', '#5a4030'], neon: ['#0c0c10', '#16161e'] }
const ACCENTS = { real: ['#b03a32', '#2f4b7c', '#d6b045', '#eae8e2'], toon: ['#ffd23f', '#ffffff', '#ff6b6b', '#2ec4b6'], clay: ['#ffe08a', '#ffffff', '#ff9a7a'], voxel: ['#ffd84a', '#ffffff'], neon: ['#22e8ff', '#ff2e93', '#a8ff3e', '#ffcf3a', '#b06bff'] }
const GEAR = { real: ['#5d6b3a', '#4a4f57', '#6b6255'], toon: ['#b8c2d0', '#7a8a5a', '#c9a15e'], clay: ['#a8b0b8', '#8a9a6a'], voxel: ['#a0a0a8', '#6a7a4a'], neon: ['#1a1c26', '#22222e'] }
const PACKS = ['#c0782e', '#3d5a3a', '#3a4a6a', '#b23a3a', '#5a4a3a']
const EYES = ['#3b2616', '#3d6f9e', '#4b7a46', '#1c1410', '#6a4a2a']
const BUILD_FAT = { slim: 0, normal: 0.25, strong: 0.35, heavy: 0.85 }

const norm = (s) => String(s || '').toLowerCase()
function genderOf(o, r) {
  const g = norm(o.gender || o.sex)
  if (/^(f|w|girl|woman|female|ж)/.test(g)) return 1
  if (/^(m|boy|man|male|м)/.test(g)) return 0
  return r() < 0.5 ? 1 : 0
}

export function personLook(seed, o = {}, style = 'toon') {
  const st = SKINS[style] ? style : 'toon'
  const r = seeded(seed)
  const fem = genderOf(o, r)
  const a = norm(o.age)
  const ageRoll = r()
  const age = a === 'child' || a === 'kid' ? 'child' : a === 'old' || a === 'elder' ? 'old' : a === 'adult' ? 'adult' : ageRoll < 0.1 ? 'child' : ageRoll < 0.22 ? 'old' : 'adult'
  const kind = norm(o.kind) === 'soldier' ? 'soldier' : 'civilian'
  const buildRoll = r()
  let fat = BUILD_FAT[o.build] !== undefined ? BUILD_FAT[o.build] : Math.min(1, Math.max(0, buildRoll < 0.15 ? range(r, 0.6, 1) : range(r, 0, 0.45)))
  if (age === 'child') fat *= 0.5
  let height = fem ? range(r, 1.58, 1.74) : range(r, 1.68, 1.9)
  if (age === 'child') height = range(r, 1.05, 1.38)
  if (age === 'old') height *= 0.965
  if (+o.height > 0) height = +o.height
  const headK = age === 'child' ? 1.22 + (1.3 - height) * 0.4 : 1
  // Причёска и одежда
  const hairW = fem ? { long: 4, ponytail: 2.5, bun: 1.5, short: 1, curly: 1 } : { short: 6, curly: 1.2, bald: age === 'old' ? 3 : 1, long: 0.8, bun: 0.3 }
  const hairRoll = weighted(r, hairW)
  const hair = HAIRS.includes(o.hair) ? o.hair : hairRoll
  const topRoll = weighted(r, { tee: 4.5, jacket: 3.5, shirt: 2 })
  const botRoll = weighted(r, fem ? { pants: 4.5, skirt: 4, shorts: 1.5 } : { pants: 8, shorts: 2 })
  let top = TOPS.includes(o.top) ? o.top : kind === 'soldier' || o.armor ? 'armor' : topRoll
  const bottom = BOTTOMS.includes(o.bottom) ? o.bottom : kind === 'soldier' ? 'pants' : botRoll
  if (o.armor === false && top === 'armor') top = topRoll
  const packRoll = r(), capRoll = r(), beardRoll = r(), helmRoll = r()
  const helmet = o.helmet !== undefined ? !!o.helmet : kind === 'soldier' ? helmRoll < 0.85 : top === 'armor' && helmRoll < 0.5
  const cap = !helmet && (o.cap !== undefined ? !!o.cap : !fem && age !== 'child' && capRoll < 0.1)
  const pack = o.backpack !== undefined ? !!o.backpack : o.pack !== undefined ? !!o.pack : packRoll < (kind === 'soldier' ? 0.5 : 0.14)
  const beard = o.beard !== undefined ? !!o.beard : !fem && age !== 'child' && beardRoll < (age === 'old' ? 0.45 : 0.2)
  // Цвета
  const skin = o.skin || pick(r, SKINS[st])
  let hairColor = o.hairColor || pick(r, HAIR_COLORS[st])
  if (age === 'old' && !o.hairColor) hairColor = r() < 0.7 ? (st === 'neon' ? '#c8c8d8' : '#b8b4ae') : hairColor
  const colors = {
    skin, hair: hairColor,
    top: o.color || pick(r, TOPS_C[st]),
    bottom: o.pants || pick(r, BOTTOMS_C[st]),
    shoes: o.shoes || pick(r, SHOES[st]),
    accent: o.accent || pick(r, ACCENTS[st]),
    gear: o.gear || pick(r, GEAR[st]),
    eye: o.eye || (st === 'neon' ? pick(r, ACCENTS.neon) : pick(r, EYES)),
    pack: o.packColor || pick(r, PACKS),
  }
  if (top === 'armor' && !o.color) colors.top = kind === 'soldier' ? colors.gear : colors.top
  // Где кончаются рукава, штанины и ворот (доли руки, ноги и корпуса).
  const sleeve = top === 'tee' ? 0.34 : top === 'armor' ? 1 : 0.97
  const pants = bottom === 'pants' ? 1 : bottom === 'shorts' ? 0.42 : 0
  const neck = top === 'tee' ? 0.86 : top === 'shirt' ? 0.895 : top === 'armor' ? 0.9 : 0.93
  // Маска кусков
  let mask = 0
  const on = (b) => { mask |= 1 << b }
  // под шлемом и кепкой короткой шапки волос нет (торчат только длинные волосы и хвост)
  if (!helmet) for (const b of HAIR_BITS[hair] || []) if (!(cap && (b === PIECE.hairShort || b === PIECE.hairCurly))) on(b)
  if (helmet && hair === 'long') on(PIECE.hairLong)
  if (bottom === 'skirt') on(PIECE.skirt)
  if (top === 'jacket') on(PIECE.jacket)
  if (top === 'armor') on(PIECE.armor)
  if (helmet) on(PIECE.helmet)
  if (cap) on(PIECE.cap)
  if (pack) on(PIECE.pack)
  if (beard) on(PIECE.beard)
  // Характер походки (по мотивам зомби Lumina: у каждого своя сутулость, наклон головы, размах рук).
  const gait = {
    hunch: range(r, 0, 0.12) + (age === 'old' ? 0.22 : 0),
    tilt: range(r, -0.1, 0.1),
    swing: range(r, 0.75, 1.2) * (age === 'old' ? 0.7 : 1),
    stride: range(r, 0.93, 1.07) * (age === 'old' ? 0.82 : age === 'child' ? 0.92 : 1),
    bounce: range(r, 0.75, 1.3) * (age === 'child' ? 1.5 : age === 'old' ? 0.6 : 1),
    arms: range(r, -0.06, 0.06),
    look: range(r, 0, 1000),
  }
  return { seed, style: st, fem, fat, height, age, kind, headK, hair, top, bottom, helmet, cap, pack, beard, mask, colors, sleeve, pants, neck, gait }
}
