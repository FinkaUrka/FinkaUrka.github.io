/*
 * look3d-beast-skel.js: звери на четырёх ногах кодом (look3d-human.js): свой скелет на тех же 17 костях людей.
 *
 * Кости людей получают другой смысл (формат позы и шейдер те же, поэтому звери живут в той же толпе H):
 *   pelvis — таз и круп (корень), spine — середина спины, chest — грудь и холка, neck — шея (и нижняя челюсть),
 *   head — череп и верхняя челюсть (поворот головы вверх относительно шеи открывает пасть),
 *   upperArm/foreArm/hand — передняя нога: плечо, предплечье, пясть с лапой,
 *   thigh/shin/foot — задняя нога: бедро, голень, плюсна с лапой (скакательный сустав — сустав foot).
 * Пространство тела как у людей: метры, зверь стоит лицом в +Z, левая сторона +X, в покое кости без поворота, ноги
 * отвесно вниз. Виды: wolf (волк, пёс, лиса), cat (большая кошка: пантера, ягуар, тигр), bear (медведь), boar (кабан).
 *   const F = beastFrame('toon', 'wolf')   // суставы F.J, рост F.height, мерки тела и зона попадания F.zone
 * Без DOM и three: зону попадания шутера (genre-beasts.js) считают отсюда же и в node.
 */
// Номера костей те же, что в look3d-human-skel.js (тест сверяет): здесь копия, чтобы модуль шёл без three.
const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
const BONE_COUNT = BONES.length
const B = Object.fromEntries(BONES.map((n, i) => [n, i]))
const SIDE = [1, -1]
const ARM = [[B.upperArmL, B.foreArmL, B.handL], [B.upperArmR, B.foreArmR, B.handR]]
const LEG = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]]
const STYLE_ALIAS = { anime: 'toon', lowpoly: 'toon', minimal: 'toon', pixel: 'voxel', '8bit': 'voxel', '16bit': 'voxel', '32bit': 'voxel' }
const humanStyle = (s) => (['real', 'toon', 'clay', 'voxel', 'neon'].includes(s) ? s : STYLE_ALIAS[s] || 'toon')
export const BEAST_BONES = BONES

// Мерки видов в метрах (реализм): wither — холка, len — от плеча до бедра, hip — крестец, girth и depth — полуширина и
// полувысота груди, belly — подтянутость живота (меньше — тоньше), neck — длина шеи, neckA — её наклон вверх (рад),
// head — радиус черепа, snout и snoutR — длина и толщина морды, ear — уши (pointy или round), leg и paw — толщина ноги
// и лапы, tail — длина хвоста, tailR — толщина, tailUp — подъём хвоста, haunch — мощь бёдер.
export const BEASTS = {
  wolf: { wither: 0.8, len: 0.74, hip: 0.76, girth: 0.15, depth: 0.2, belly: 0.62, neck: 0.3, neckA: 0.62, head: 0.115, snout: 0.17, snoutR: 0.05, ear: 0.085, ears: 'pointy', leg: 0.042, paw: 0.05, tail: 0.46, tailR: 0.055, tailUp: -0.55, haunch: 1, nominal: 1.15 },
  cat: { wither: 0.66, len: 0.86, hip: 0.68, girth: 0.14, depth: 0.17, belly: 0.72, neck: 0.22, neckA: 0.45, head: 0.11, snout: 0.075, snoutR: 0.055, ear: 0.055, ears: 'round', leg: 0.05, paw: 0.062, tail: 0.78, tailR: 0.032, tailUp: -0.25, haunch: 1.1, nominal: 0.95 },
  bear: { wither: 1.02, len: 0.92, hip: 0.95, girth: 0.31, depth: 0.31, belly: 1, neck: 0.24, neckA: 0.22, head: 0.17, snout: 0.15, snoutR: 0.075, ear: 0.06, ears: 'round', leg: 0.078, paw: 0.1, tail: 0.1, tailR: 0.05, tailUp: -0.4, haunch: 1.2, hump: 1, nominal: 1.45 },
  boar: { wither: 0.8, len: 0.76, hip: 0.72, girth: 0.22, depth: 0.27, belly: 1, neck: 0.14, neckA: -0.15, head: 0.15, snout: 0.25, snoutR: 0.07, ear: 0.08, ears: 'pointy', leg: 0.045, paw: 0.045, tail: 0.22, tailR: 0.014, tailUp: -0.9, haunch: 1, tusks: 1, nominal: 1.0 },
}
export const BEAST_KINDS = Object.keys(BEASTS)
export const isBeast = (k) => Object.prototype.hasOwnProperty.call(BEASTS, k)

// Стили: голова, длина и толщина ног, лапа, длина тела, ширина, уши, глаза (мульт — игрушечные пропорции).
export const BEAST_STYLE = {
  real: { head: 1, legs: 1, limb: 1, paw: 1, len: 1, wide: 1, ear: 1, snout: 1 },
  neon: { head: 1, legs: 1.04, limb: 0.95, paw: 1, len: 1, wide: 0.96, ear: 1.05, snout: 1 },
  toon: { head: 1.5, legs: 0.82, limb: 1.4, paw: 1.3, len: 0.9, wide: 1.12, ear: 1.35, snout: 0.92 },
  clay: { head: 1.4, legs: 0.8, limb: 1.45, paw: 1.35, len: 0.9, wide: 1.16, ear: 1.3, snout: 0.9 },
  voxel: { head: 1.4, legs: 0.86, limb: 1.45, paw: 1.2, len: 0.94, wide: 1.1, ear: 1.3, snout: 0.85 },
}

const cache = new Map()
/** Скелет и мерки зверя вида kind в стиле style (кэш: кадр общий на всех зверей вида). */
export function beastFrame(style, kind) {
  const st = humanStyle(style), key = st + kind
  if (cache.has(key)) return cache.get(key)
  const D = BEASTS[kind] || BEASTS.wolf, k = BEAST_STYLE[st] || BEAST_STYLE.toon
  const lg = k.legs
  const wither = D.wither * (0.25 + 0.75 * lg), hip = D.hip * (0.25 + 0.75 * lg)
  const len = D.len * k.len, girth = D.girth * k.wide, depth = D.depth * (0.9 + 0.1 * k.wide)
  const zS = len / 2, zH = -len / 2
  // передняя нога: плечевой сустав, локоть, запястье; задняя: тазобедренный, колено, скакательный
  const shY = wither - depth * 0.75, elY = wither * 0.5 * lg / (0.25 + 0.75 * lg), wrY = 0.14 * D.wither * lg
  const hpY = hip - depth * 0.55, knY = hip * 0.52 * lg / (0.25 + 0.75 * lg), hkY = 0.27 * D.hip * lg
  const fx = girth * 0.62, hx = girth * 0.6
  const neckL = D.neck * (k.head > 1 ? 0.78 : 1), neckA = D.neckA + (k.head > 1 ? 0.12 : 0)
  const nb = [0, wither - depth * 0.15, zS + depth * 0.25]
  const hj = [0, nb[1] + Math.sin(neckA) * neckL, nb[2] + Math.cos(neckA) * neckL]
  const headR = D.head * k.head, snout = D.snout * k.snout * (0.85 + 0.15 * k.head), snoutR = D.snoutR * (0.6 + 0.4 * k.head)
  const headC = [0, hj[1] + headR * 0.35, hj[2] + headR * 0.55]
  const J = new Float64Array(BONE_COUNT * 3)
  const set = (b, x, y, z) => { J[b * 3] = x; J[b * 3 + 1] = y; J[b * 3 + 2] = z }
  set(B.pelvis, 0, hpY + depth * 0.2, zH)
  set(B.spine, 0, (wither + hip) / 2 - depth * 0.35, zH + len * 0.42)
  set(B.chest, 0, wither - depth * 0.5, zS - len * 0.12)
  set(B.neck, 0, nb[1], nb[2])
  set(B.head, 0, hj[1], hj[2])
  for (const s of [0, 1]) {
    const sx = SIDE[s], [ua, fa, ha] = ARM[s], [th, sh, ft] = LEG[s]
    set(ua, sx * fx, shY, zS); set(fa, sx * fx, elY, zS); set(ha, sx * fx, wrY, zS)
    set(th, sx * hx, hpY, zH); set(sh, sx * hx, knY, zH); set(ft, sx * hx, hkY, zH)
  }
  const earH = D.ear * k.ear
  const top = Math.max(wither + depth * 0.1, headC[1] + headR * (D.ears === 'pointy' ? 0.85 : 0.9) + earH * (D.ears === 'pointy' ? 0.9 : 0.55))
  const legR = D.leg * k.limb, pawR = D.paw * k.paw
  const F = {
    style: st, kind, beast: true, D, k, J, height: top, wither, hip, len, girth, depth, zS, zH, fx, hx,
    shY, elY, wrY, hpY, knY, hkY, neckL, neckA, nb, hj, headR, headC, snout, snoutR, earH, legR, pawR,
    upper: shY - elY, fore: elY - wrY, pastern: wrY, thigh: hpY - knY, shin: knY - hkY, meta: hkY,
  }
  // длина «ноги» для шага (как lam у людей): высота крестца
  F.lam = hip
  F.zone = zoneOf(F)
  cache.set(key, F)
  return F
}

// Зона попадания (в метрах тела, рост F.height): столбы вдоль тела от крупа до груди радиусом r до холки top,
// голова — шар headR на высоте headY впереди центра на headF (стойка: шея чуть ниже покоя). Сдвиг столбов — cols.
function zoneOf(F) {
  const nose = F.headC[2] + F.headR * 0.6
  const r = Math.max(F.girth * 1.15, (F.zS - F.zH) / 4 + 0.02)
  return {
    cols: [F.zH, (F.zH + F.zS) / 2, F.zS], r, top: F.wither + F.depth * 0.15,
    headF: F.headC[2] - 0.02, headY: F.headC[1] - 0.06 * F.lam, headR: Math.max(F.headR * 1.5, (nose - F.headC[2]) * 0.8) + 0.03,
    front: nose + F.snout * 0.6,
  }
}
