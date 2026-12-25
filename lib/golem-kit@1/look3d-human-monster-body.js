/*
 * look3d-human-monster-body.js: куски монстров на теле людей кодом (look3d-human-body.js): рога, клыки, когти, горб,
 * хвост, панцирь, шипы (чудище brute, иногда пришелец), лицо чудища (надбровье, светящиеся глаза, широкий рот),
 * вытянутая голова пришельца с большими светящимися глазами и светящимися пятнами, тело слизня (blob).
 * Куски, которые бывают не у всех, — биты маски MPIECE (look3d-human-kinds.js): шейдер сворачивает лишние в точку.
 * Свечение (глаза, пятна) — часть PART.glow с атрибутом glow = 1: светится само и ночью.
 * Без DOM: тесты гоняют под node.
 */
import { B, SIDE, ARM, LEG } from './look3d-human-skel.js'
import { PART, ring2, headTable, headY, profileAt, lerp, smooth, REF } from './look3d-human-shape.js'
import { MPIECE } from './look3d-human-kinds.js'
import { blob, ringAt, ringY, boxRing, torsoAt, torsoSkin, armDir, headSurfZ, norm3, add3 } from './look3d-human-body.js'

const HEAD = [B.head, B.head, 0]

// Трубка по точкам (рог, коготь, хвост, шип): радиус от r0 к r1, концы закрыты. sk: [кость, кость, вес] или (доля) -> sk.
function tube(A, pts, r0, r1, part, sk, piece, n, o = {}) {
  const rows = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const D = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const W = Math.abs(D[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]
    const t = i / (pts.length - 1), rr = lerp(r0, r1, o.ease ? t * t : t)
    rows.push({ pts: ringAt(pts[i], D, W, o.box ? boxRing(rr, rr, rr) : ring2(n, rr, rr, rr)), sk: typeof sk === 'function' ? sk(t) : sk, u: 0, glow: o.glow || 0 })
  }
  A.loft(rows, part, piece, { cap0: true, cap1: true })
}
// Точки кривой: p(t) по шагам.
const curve = (steps, f) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps))

// Голова стиля: таблица и центр по высоте (у вокселя — куб).
function headInfo(F, P, S) {
  if (S.voxel) { const h = 0.118 * F.k.head; return { vox: true, h, cy: F.height - h, fz: 0.01 + h } }
  return { T: headTable(F, P.fem, S.style) }
}

// ---------- лицо чудища ----------
export function monsterFace(A, F, P, S) {
  const k = F.k.head, far = S.far, I = headInfo(F, P, S)
  if (I.vox) {
    for (const sd of [1, -1]) blob(A, [sd * 0.04 * k, I.cy + 0.005 * k, I.fz + 0.003], [0.02 * k, 0.01 * k, 0.004], PART.glow, HEAD, { box: true, glow: 1 })
    blob(A, [0, I.cy + 0.03 * k, I.fz + 0.006], [0.1 * k, 0.014 * k, 0.012], PART.skin, HEAD, { box: true })
    if (!far) blob(A, [0, I.cy - 0.06 * k, I.fz + 0.002], [0.05 * k, 0.01 * k, 0.004], PART.mouth, HEAD, { box: true })
    return
  }
  const T = I.T, ey = headY(F, 1.612), by = headY(F, 1.64)
  const toon = S.style === 'toon' || S.style === 'clay'
  // надбровье: тяжёлая складка над глазами
  blob(A, [0, by, headSurfZ(T, by, 0) - 0.01 * k], [profileAt(T, by)[1] * 0.78, 0.017 * k, 0.024 * k], PART.skin, HEAD, { n: far ? 6 : 12, m: 4 })
  for (const sd of [1, -1]) {
    const x = sd * 0.031 * k
    // тёмная глазница и злые глаза-щёлки со светом (Дима 01.12: мульт страшнее, но не хоррор)
    if (!far) blob(A, [x, ey + 0.002 * k, headSurfZ(T, ey, x) - 0.012 * k], [0.02 * k, 0.014 * k, 0.01 * k], PART.belt, HEAD, { n: 8, m: 4 })
    const a = -sd * 0.38
    blob(A, [x, ey, headSurfZ(T, ey, x) - 0.007 * k], [0.016 * k, toon ? 0.008 * k : 0.009 * k, 0.008 * k], PART.glow, HEAD, { n: far ? 6 : 8, m: 4, glow: 1, X: [Math.cos(a), Math.sin(a), 0], Y: [-Math.sin(a), Math.cos(a), 0] })
    // брови домиком наоборот: внутренний край ниже
    if (!far) {
      const t = sd * 0.6, bx = sd * 0.03 * k, byy = ey + 0.015 * k
      blob(A, [bx, byy, headSurfZ(T, byy, bx) + 0.011 * k], [0.026 * k, 0.0075 * k, 0.01 * k], PART.brow, HEAD, { n: 6, m: 4, X: [Math.cos(t), Math.sin(t), 0], Y: [-Math.sin(t), Math.cos(t), 0] })
    }
  }
  if (far) return
  // оскал: широкая тёмная пасть и ряд зубов сверху
  const my = headY(F, 1.552), mz = headSurfZ(T, my, 0)
  blob(A, [0, my, mz - 0.006 * k], [0.04 * k, toon ? 0.014 * k : 0.01 * k, 0.012 * k], PART.mouth, HEAD, { n: 10, m: 4 })
  for (const i of [-2, -1, 0, 1, 2]) {
    const x = i * 0.014 * k, z = headSurfZ(T, my + 0.006 * k, x) + 0.001
    tube(A, curve(2, (t) => [x, my + 0.008 * k - 0.016 * k * t, z]), 0.005 * k, 0.0008, PART.horn, HEAD, -1, 5)
  }
  const ny = headY(F, 1.59)
  blob(A, [0, ny, headSurfZ(T, ny, 0) - 0.004 * k], [0.018 * k, 0.014 * k, 0.014 * k], PART.skin, HEAD, { n: 8, m: 5 })
}

// ---------- голова пришельца ----------
// Череп вытянут назад и вверх, низ лица сужен к острому подбородку; большие миндалевидные светящиеся глаза.
function alienRow(F, k, eyeY, top, chin, r) {
  let [y, rx, rzF, rzB, cz] = r
  if (y > eyeY) { const s = smooth(eyeY, top, y); rx *= 1 + 0.22 * s; rzB *= 1 + 1.05 * s; cz -= 0.085 * k * s }
  else { const s = smooth(eyeY, chin, y); rx *= 1 - 0.42 * s; rzF *= 1 - 0.12 * s; y = eyeY - (eyeY - y) * 1.22 }
  return [y, rx, rzF, rzB, cz]
}
export function alienHead(A, F, P, S) {
  const k = F.k.head, far = S.far, I = headInfo(F, P, S)
  if (I.vox) {
    blob(A, [0, I.cy + 0.01 * k, -0.03 * k], [I.h * 0.92, I.h * 1.05, I.h * 1.25], PART.head, HEAD, { box: true })
    for (const sd of [1, -1]) blob(A, [sd * 0.045 * k, I.cy - 0.005 * k, I.fz + 0.003], [0.03 * k, 0.018 * k, 0.004], PART.glow, HEAD, { box: true, glow: 1 })
    return
  }
  const T = I.T, eyeY = headY(F, 1.615), top = F.height, chin = T[T.length - 1][0]
  const rows = []
  T.forEach((r) => {
    if (far && !r[5]) return
    const [y, rx, rzF, rzB, cz] = alienRow(F, k, eyeY, top, chin, r)
    rows.push({ pts: ringY(y, 0, cz, ring2(S.nHd, rx, rzF, rzB, 2)), sk: HEAD, u: 0 })
  })
  A.loft(rows, PART.head, -1, { cap0: true, cap1: true })
  for (const sd of [1, -1]) {
    const x = sd * 0.037 * k, a = sd * 0.38
    blob(A, [x, eyeY - 0.004 * k, headSurfZ(T, eyeY, x) - 0.012 * k], [0.032 * k, 0.018 * k, 0.015 * k], PART.glow, HEAD,
      { n: far ? 6 : 12, m: far ? 4 : 6, glow: 1, X: [Math.cos(a), Math.sin(a), 0], Y: [-Math.sin(a), Math.cos(a), 0] })
  }
  if (far) return
  const my = headY(F, 1.552)
  const [yM] = alienRow(F, k, eyeY, top, chin, [my, 0, 0, 0, 0])
  blob(A, [0, yM, headSurfZ(T, my, 0) - 0.01 * k], [0.012 * k, 0.003 * k, 0.006 * k], PART.mouth, HEAD, { n: 8, m: 4 })
  // светящиеся пятна на лбу и на затылке
  for (const [yr, back] of [[1.67, 0], [1.71, 1], [1.735, 1]]) {
    const [y, , rzF, rzB, cz] = alienRow(F, k, eyeY, top, chin, profileAt(T, headY(F, yr)))
    const z = back ? cz - rzB * 0.95 : cz + rzF * 0.97
    blob(A, [0, y, z], [0.008 * k, 0.008 * k, 0.006 * k], PART.glow, HEAD, { n: 6, m: 4, glow: 1 })
  }
}

// ---------- куски чудища и пришельца ----------
export function monsterParts(A, F, P, S) {
  const k = F.k.head, st = S.style, far = S.far, n = far ? 5 : 8, I = headInfo(F, P, S), alien = F.kind === 'alien'
  const hk = F.k.hand
  // рога: от висков вверх, наружу и вперёд (у пришельца маленькие)
  {
    const hy = I.vox ? I.cy + I.h * 0.7 : headY(F, 1.69)
    const hx = I.vox ? I.h * 0.85 : profileAt(I.T, hy)[1] * 0.62, hz = I.vox ? 0 : profileAt(I.T, hy)[4] + 0.01 * k
    const L = (alien ? 0.1 : 0.21) * k
    for (const s of [0, 1]) {
      const sx = SIDE[s]
      const pts = curve(far ? 3 : 6, (t) => [sx * (hx + L * (0.62 * t - 0.14 * t * t)), hy + L * (0.28 * t + 0.6 * t * t), hz + L * (0.04 * t + 0.32 * t * t)])
      tube(A, pts, 0.034 * k * (alien ? 0.6 : 1), 0.002, PART.horn, HEAD, MPIECE.horns, n, { box: S.voxel })
    }
  }
  // клыки из нижней челюсти
  if (!I.vox && !far) {
    const ty = headY(F, 1.538)
    for (const sd of [1, -1]) {
      const x = sd * 0.026 * k, z = headSurfZ(I.T, ty, x)
      tube(A, curve(3, (t) => [x + sd * 0.012 * k * t, ty + 0.062 * k * t, z + 0.004 * k - 0.012 * k * t * t]), 0.013 * k, 0.0012, PART.horn, HEAD, MPIECE.tusks, 6)
    }
  }
  // когти на кистях: три вдоль ладони, загнуты внутрь
  for (const s of [0, 1]) {
    const fa = ARM[s][1], D = armDir(F, s), sh = [SIDE[s] * F.shX, F.shY, -0.015], kd = (F.upperArm + F.foreArm) / REF.arm
    const tip = add3(sh, D, REF.arm * kd + (st === 'toon' || st === 'clay' ? 0.1 : st === 'voxel' ? 0.11 : 0.15) * hk)
    for (const oz of far ? [0] : [-0.022, 0, 0.022]) {
      const b0 = add3(tip, [0, 0, oz * hk])
      const pts = curve(far ? 2 : 4, (t) => add3(add3(b0, D, 0.1 * hk * t), [-SIDE[s] * 0.035 * hk * t * t, 0, 0.01 * hk * t]))
      tube(A, pts, 0.016 * hk, 0.0015, PART.claw, [fa, fa, 0], MPIECE.claws, far ? 4 : 6, { box: S.voxel })
    }
  }
  // горб на верхней части спины
  {
    const r = torsoAt(F, P, st, 0.8)
    blob(A, [0, r.y + 0.02 * F.k.torso, r.cz - r.rzB * 0.7], [r.rx * 0.72, 0.14 * F.k.torso, r.rzB * 0.78], PART.skin, [B.chest, B.chest, 0], { n: far ? 6 : 12, m: far ? 4 : 6, piece: MPIECE.hump, box: S.voxel })
  }
  // хвост от крестца назад и вниз, кончик приподнят
  {
    const r = torsoAt(F, P, st, 0.14), base = [0, r.y, r.cz - r.rzB * 0.85]
    const Lt = (alien ? 0.75 : 0.95) * F.k.legs
    const pts = curve(far ? 4 : 9, (t) => [0.06 * Math.sin(t * 3.2) * Lt, base[1] - Lt * (0.55 * t - 0.4 * t * t), base[2] - Lt * 0.92 * t])
    tube(A, pts, 0.07 * F.k.limb * (alien ? 0.6 : 1), 0.008, PART.skin, [B.pelvis, B.pelvis, 0], MPIECE.tail, far ? 5 : 8, { box: S.voxel })
  }
  // панцирь: пластины внахлёст по спине
  for (const t of far ? [0.78, 0.48] : [0.86, 0.71, 0.56, 0.41]) {
    const r = torsoAt(F, P, st, t)
    blob(A, [0, r.y, r.cz - r.rzB - 0.012], [r.rx * 1.02, 0.09 * F.k.torso, 0.065 * F.k.wide], PART.shell, torsoSkin(F, r.y), { n: far ? 6 : 12, m: far ? 3 : 5, piece: MPIECE.shell, box: S.voxel })
  }
  // шипы: на плечах и вдоль хребта
  if (!far) {
    for (const s of [0, 1]) {
      const sh = [SIDE[s] * F.shX, F.shY + 0.05, -0.015]
      for (const [ox, oz] of [[0, 0.02], [-0.03, -0.04]]) {
        const b0 = add3(sh, [SIDE[s] * ox, 0, oz])
        tube(A, curve(3, (t) => add3(b0, [SIDE[s] * 0.04 * t, 0.11 * t * F.k.limb, -0.02 * t])), 0.022 * F.k.limb, 0.001, PART.horn, [B.chest, ARM[s][0], 0.6], MPIECE.spikes, 6, { box: S.voxel })
      }
    }
    for (const t of [0.75, 0.6, 0.45]) {
      const r = torsoAt(F, P, st, t), b0 = [0, r.y, r.cz - r.rzB - 0.01]
      tube(A, curve(3, (u) => [0, b0[1] + 0.03 * u, b0[2] - 0.1 * u * F.k.wide]), 0.024 * F.k.wide, 0.001, PART.horn, torsoSkin(F, r.y), MPIECE.spikes, 6, { box: S.voxel })
    }
  }
  if (alien && !far) alienSpots(A, F, P, S)
}

// Светящиеся пятна пришельца: по груди и предплечьям.
function alienSpots(A, F, P, S) {
  for (const t of [0.82, 0.74, 0.66]) {
    const r = torsoAt(F, P, S.style, t)
    blob(A, [0, r.y, r.cz + r.rzF + 0.002], [0.012, 0.012, 0.006], PART.glow, torsoSkin(F, r.y), { n: 6, m: 4, glow: 1 })
  }
  for (const s of [0, 1]) {
    const fa = ARM[s][1], D = armDir(F, s), sh = [SIDE[s] * F.shX, F.shY, -0.015], kd = (F.upperArm + F.foreArm) / REF.arm
    for (const d of [0.4, 0.46, 0.52]) blob(A, add3(add3(sh, D, d * kd), [SIDE[s] * 0.03 * F.k.limb, 0, 0]), [0.008, 0.008, 0.008], PART.glow, [fa, fa, 0], { n: 6, m: 4, glow: 1 })
  }
}

// ---------- слизень ----------
// Студень от земли до макушки: кольца снизу к верху держат таз, поясница, грудь и шея (качается от шага и наклонов),
// большие глаза спереди, рот, шипы (бит spikes). Рук и ног не видно: ноги шагают внутри (поэтому студень подпрыгивает).
export function blobBody(A, F, P, S) {
  const far = S.far, H = F.height, n = far ? 8 : 18
  const R = 0.36 * F.k.wide * (P.fat ? 1.22 : 1) * (P.fem ? 0.92 : 1)
  const fs = far ? [1, 0.88, 0.6, 0.3, 0.08, 0] : [1, 0.97, 0.9, 0.8, 0.68, 0.55, 0.42, 0.3, 0.18, 0.08, 0.03, 0]
  const rOf = (f) => R * (0.84 + 0.16 * smooth(0, 0.1, f)) * Math.sqrt(Math.max(0.02, 1 - ((Math.max(f, 0.3) - 0.3) / 0.72) ** 2))
  const rows = fs.map((f) => {
    const y = f * H, r = rOf(f), sk = torsoSkin(F, y)
    return { pts: ringY(y, 0, 0.02 * f, S.voxel ? boxRing(r, r, r) : ring2(n, r, r * 1.02, r * 0.98, 2)), sk, u: f }
  })
  A.loft(rows, PART.skin, -1, { cap0: true, cap1: true })
  // глаза: белок, зрачок, блик
  const ey = 0.72 * H, er = rOf(0.72)
  for (const sd of [1, -1]) {
    const a = Math.PI / 2 - sd * 0.38, x = Math.cos(a) * er * 0.98, z = Math.sin(a) * er * 0.98 + 0.02 * 0.72
    const sk = torsoSkin(F, ey), k = R / 0.36
    blob(A, [x, ey, z - 0.01 * k], [0.07 * k, 0.085 * k, 0.04 * k], PART.white, sk, { n: far ? 6 : 12, m: far ? 4 : 6, box: S.voxel })
    blob(A, [x * 0.97, ey - 0.01 * k, z + 0.02 * k], [0.038 * k, 0.048 * k, 0.02 * k], PART.iris, sk, { n: far ? 6 : 10, m: far ? 4 : 6, box: S.voxel })
    if (!far) blob(A, [x * 0.94, ey + 0.02 * k, z + 0.036 * k], [0.012 * k, 0.014 * k, 0.006 * k], PART.spark, sk, { n: 6, m: 4, glow: 1 })
  }
  if (!far) {
    const my = 0.52 * H, mr = rOf(0.52)
    blob(A, [0, my, mr + 0.02 * 0.52 - 0.012], [0.07 * R / 0.36, 0.018, 0.02], PART.mouth, torsoSkin(F, my), { n: 10, m: 4, box: S.voxel })
  }
  // шипы по куполу
  for (const [f, a] of far ? [] : [[0.94, 0], [0.8, 0.9], [0.8, 2.3], [0.8, 3.9], [0.8, 5.3], [0.6, 1.6], [0.6, 3.1], [0.6, 4.7]]) {
    const y = f * H, r = rOf(f), sk = torsoSkin(F, y)
    const nx = Math.cos(a), nz = Math.sin(a), up = f > 0.9 ? 1 : 0.35
    const L = Math.hypot(nx * (1 - up), up, nz * (1 - up)) || 1
    const d = [nx * (1 - up) / L, up / L, nz * (1 - up) / L]
    const b0 = f > 0.9 ? [0, y - 0.01, 0] : [nx * r * 0.95, y, nz * r * 0.95]
    tube(A, curve(2, (t) => add3(b0, d, 0.16 * t * R / 0.36)), 0.035 * R / 0.36, 0.002, PART.horn, sk, MPIECE.spikes, 6, { box: S.voxel })
  }
  // ноги шагают внутри студня: их не рисуем (кости ног есть, рэгдолл не нужен)
  void LEG
}
