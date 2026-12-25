/*
 * look3d-human-robot-body.js: тело робота и андроида на скелете людей кодом (look3d-human-body.js): жёсткие части на
 * костях (вес 1, как у настоящего робота), броня цвета вида (PART.plate), металл (PART.gear), тёмные суставы-шары
 * на локтях, коленях и плечах (PART.joint), светящиеся визор, глаза и ядро на груди (PART.glow, светится само).
 * Голова — шлем с визором (бит helm) или гладкое лицо андроида (бит android); антенна — бит antenna.
 * Морфы: полнота — броня толще, женская фигура — уже талия и плечи. Без DOM: тесты гоняют под node.
 */
import { B, SIDE, ARM, LEG } from './look3d-human-skel.js'
import { PART, ring2, lerp } from './look3d-human-shape.js'
import { MPIECE } from './look3d-human-kinds.js'
import { blob, ringAt, ringY, boxRing, armDir, norm3, add3 } from './look3d-human-body.js'

const one = (b) => [b, b, 0]
// Отрезок от a до b: кольца с радиусами rs (по доле длины ts), форма ex (2 круг, больше — квадратнее).
function seg(A, a, b, ts, rs, part, sk, o = {}) {
  const D = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
  const W = Math.abs(D[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]
  const rows = ts.map((t, i) => {
    const c = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], r = rs[i]
    const rz = r * (o.flat || 1)
    return { pts: ringAt(c, D, W, o.box ? boxRing(r, rz, rz) : ring2(o.n || 10, r, rz, rz, o.ex || 2)), sk, u: 0, glow: o.glow || 0 }
  })
  A.loft(rows, part, o.piece === undefined ? -1 : o.piece, { cap0: true, cap1: true })
}

export function robotBody(A, F, P, S) {
  const J = F.J, far = S.far, vox = S.voxel, real = S.style === 'real'
  const n = far ? 6 : 12, ex = vox ? 2 : real ? 2.6 : 2.2
  const fat = P.fat ? 1 : 0, fem = P.fem ? 1 : 0
  const w = F.k.wide * (1 + 0.12 * fat) * (1 - 0.1 * fem), lm = F.k.limb * (1 + 0.15 * fat) * (1 - 0.12 * fem)
  const y = (b) => J[b * 3 + 1]
  const o = { n, ex, box: vox }
  // таз: тёмный блок
  seg(A, [0, F.hipY + 0.1, 0], [0, F.hipY - 0.07, 0], [0, 0.5, 1], [0.13 * w, 0.15 * w, 0.11 * w], PART.joint, one(B.pelvis), { ...o, flat: 0.75, ex: vox ? 2 : 3 })
  // живот: узкий, с рёбрами
  const ab0 = F.hipY + 0.08, ab1 = y(B.chest) - 0.02
  seg(A, [0, ab1, -0.005], [0, ab0, 0], [0, 1], [0.1 * w * (1 - 0.15 * fem), 0.1 * w * (1 - 0.15 * fem)], PART.gear, one(B.spine), { ...o, flat: 0.8 })
  if (!far) for (const t of [0.25, 0.55, 0.85]) seg(A, [0, lerp(ab0, ab1, t) + 0.012, 0], [0, lerp(ab0, ab1, t) - 0.012, 0], [0, 1], [0.118 * w, 0.118 * w], PART.joint, one(B.spine), { ...o, flat: 0.82 })
  // грудь: панцирь, шире кверху
  const c0 = y(B.chest) - 0.09 * F.k.torso, c1 = F.neckBase + 0.025
  const shW = (F.shX + 0.04) * (1 - 0.08 * fem)
  const rows = []
  for (const [t, rx, rzF, rzB] of [[0, 0.13, 0.11, 0.095], [0.3, 0.16, 0.13, 0.105], [0.62, shW / w, 0.135, 0.11], [0.88, shW / w * 0.92, 0.12, 0.1], [1, 0.07, 0.07, 0.07]]) {
    const yy = lerp(c0, c1, t), k = 1 + 0.12 * fat
    rows.push({ pts: ringY(yy, 0, -0.01, vox ? boxRing(rx * w * k, rzF * w * k, rzB * w * k) : ring2(far ? 8 : 16, rx * w * k, rzF * w * k * (1 + 0.1 * fem * (t > 0.3 && t < 0.8 ? 1 : 0)), rzB * w * k, real ? 3 : 2.6)), sk: one(B.chest), u: 0 })
  }
  A.loft(rows.reverse(), PART.plate, -1, { cap0: true, cap1: true })
  // ядро на груди
  blob(A, [0, lerp(c0, c1, 0.55), 0.135 * w * (1 + 0.12 * fat) - 0.012], [0.034, 0.034, 0.02], PART.glow, one(B.chest), { n: far ? 6 : 10, m: far ? 3 : 5, glow: 1, box: vox })
  // шея
  seg(A, [0, F.headJ + 0.02, -0.012], [0, F.neckBase - 0.02, -0.015], [0, 1], [0.042 * lm, 0.05 * lm], PART.joint, one(B.neck), o)
  // голова-шлем с визором (helm) или лицо андроида (android)
  const hr = 0.105 * F.k.head, hc = [0, F.headC[1], F.headC[2] - 0.005]
  blob(A, hc, [hr * 0.95, hr * 1.12, hr * 1.05], PART.plate, one(B.head), { n: far ? 8 : 14, m: far ? 5 : 8, piece: MPIECE.helm, box: vox })
  blob(A, [0, hc[1] + hr * 0.08, hc[2] + hr * 0.62], [hr * 0.8, hr * 0.2, hr * 0.5], PART.glow, one(B.head), { n: far ? 6 : 12, m: 4, piece: MPIECE.helm, glow: 1, box: vox })
  if (!far) for (const s of [0, 1]) blob(A, [SIDE[s] * hr * 0.95, hc[1], hc[2]], [hr * 0.18, hr * 0.32, hr * 0.32], PART.joint, one(B.head), { n: 8, m: 4, piece: MPIECE.helm, box: vox })
  blob(A, hc, [hr * 0.86, hr * 1.1, hr * 0.98], PART.skin, one(B.head), { n: far ? 8 : 14, m: far ? 5 : 8, piece: MPIECE.android, box: vox })
  for (const s of [0, 1]) blob(A, [SIDE[s] * hr * 0.36, hc[1] + hr * 0.12, hc[2] + hr * 0.86], [hr * 0.17, hr * 0.09, hr * 0.08], PART.glow, one(B.head), { n: far ? 6 : 8, m: 4, piece: MPIECE.android, glow: 1, box: vox })
  if (!far) blob(A, [0, hc[1] + hr * 0.75, hc[2] - hr * 0.1], [hr * 0.12, hr * 0.5, hr * 0.7], PART.plate, one(B.head), { n: 8, m: 4, piece: MPIECE.android, box: vox })
  // антенна с огоньком
  if (!far) {
    const a0 = [SIDE[0] * hr * 0.5, hc[1] + hr * 0.9, hc[2] - hr * 0.2], a1 = add3(a0, [0.03, 0.2 * F.k.head, -0.03])
    seg(A, a1, a0, [0, 1], [0.006, 0.009], PART.gear, one(B.head), { n: 6, piece: MPIECE.antenna })
    blob(A, a1, [0.022, 0.022, 0.022], PART.glow, one(B.head), { n: 8, m: 4, piece: MPIECE.antenna, glow: 1 })
  }
  // руки: наплечник, плечо металлом, локоть-шар, предплечье в броне шире к кисти, кисть-блок
  const kd = (F.upperArm + F.foreArm) / 0.555
  for (const s of [0, 1]) {
    const [ua, fa] = ARM[s], D = armDir(F, s), sh = [SIDE[s] * F.shX, F.shY, -0.015]
    const el = add3(sh, D, F.upperArm), wr = add3(sh, D, F.upperArm + F.foreArm)
    blob(A, add3(sh, [SIDE[s] * 0.02, 0.025, 0]), [0.085 * lm, 0.07 * lm, 0.085 * lm], PART.plate, one(ua), { n: far ? 6 : 12, m: far ? 4 : 6, box: vox })
    seg(A, sh, el, [0, 1], [0.045 * lm, 0.04 * lm], PART.gear, one(ua), o)
    blob(A, el, [0.052 * lm, 0.052 * lm, 0.052 * lm], PART.joint, one(fa), { n: far ? 6 : 10, m: far ? 4 : 6, box: vox })
    seg(A, add3(el, D, 0.03), add3(wr, D, -0.015), [0, 0.6, 1], [0.048 * lm, 0.062 * lm, 0.058 * lm], PART.plate, one(fa), o)
    const hk = F.k.hand * (1 - 0.1 * fem)
    seg(A, add3(wr, D, -0.01), add3(wr, D, 0.1 * hk), [0, 0.7, 1], [0.04 * hk, 0.042 * hk, 0.03 * hk], PART.gear, one(fa), { ...o, box: true, flat: 0.75 })
    void kd
  }
  // ноги: бедро металлом с пластиной спереди, колено-шар, голень в броне, ступня-блок
  for (const s of [0, 1]) {
    const [th, sh, ft] = LEG[s], x = SIDE[s] * F.hipX
    const hip = [x, F.hipY, 0], knee = [x, F.ankleH + F.shin, 0.005], ank = [x, F.ankleH, 0]
    seg(A, hip, knee, [0, 1], [0.07 * lm, 0.058 * lm], PART.gear, one(th), o)
    if (!far) seg(A, add3(lerpV(hip, knee, 0.15), [0, 0, 0.045 * lm]), add3(lerpV(hip, knee, 0.85), [0, 0, 0.04 * lm]), [0, 1], [0.06 * lm, 0.05 * lm], PART.plate, one(th), { ...o, flat: 0.55 })
    blob(A, knee, [0.06 * lm, 0.06 * lm, 0.06 * lm], PART.joint, one(sh), { n: far ? 6 : 10, m: far ? 4 : 6, box: vox })
    seg(A, add3(knee, [0, -0.03, 0]), add3(ank, [0, 0.03, 0]), [0, 0.3, 1], [0.07 * lm, 0.072 * lm, 0.06 * lm], PART.plate, one(sh), o)
    const fk = F.k.foot, hh = F.ankleH * 0.6
    seg(A, [x, hh, 0.19 * fk], [x, hh, -0.08 * fk], [0, 0.25, 1], [hh * 0.8, hh, hh * 0.95], PART.gear, one(ft), { ...o, box: true, flat: (0.058 * fk) / hh })
  }
}
const lerpV = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
