/*
 * look3d-human-body.js: геометрия людей (look3d-human.js) — одна на стиль и ступень детализации, общая на всю толпу.
 *
 * Тело «лофтом»: кольца корпуса, ног, рук, головы и обуви (таблицы look3d-human-shape.js, по мотивам pedestrians.js
 * slop-newyork, Mr.doob, MIT) сшиты в гладкую поверхность; у вокселя кольца квадратные (кубики). Каждая вершина знает две
 * кости и вес (hSkin.xyz), часть тела (hSkin.w), долю вдоль части и номер куска (hInfo): шейдер сам красит одежду по
 * длине рукава и штанины и сворачивает в точку куски, которых у человека нет (юбка, куртка, броня, шлем, рюкзак, причёски).
 * Морфы hFem (женская фигура) и hFat (полнота) — разница с базовым телом, доля у каждого своя.
 *
 *   const g = humanGeometry('toon', 0)   // 0 вблизи, 1 вдали (меньше колец, без мелочей лица)
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { B, SIDE, ARM, LEG, frameOf, humanStyle, bodyKind } from './look3d-human-skel.js'
import { PIECE } from './look3d-human-look.js'
import { monsterParts, monsterFace, alienHead, blobBody } from './look3d-human-monster-body.js'
import { robotBody } from './look3d-human-robot-body.js'
import { beastBody } from './look3d-beast-body.js'
import { beastFrame, isBeast } from './look3d-beast-skel.js'
import {
  PART, TORSO, LEGS, ARMS, HANDS, LONG_HAIR, SHOE, REF, lerp, clamp01, smooth, lobe, profileAt, ring2, headBump, hairlineY, headTable, headY,
} from './look3d-human-shape.js'

const FRONT = Math.PI / 2
const Z = [0, 0, 1]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

// Накопитель вершин. rows: [{ pts: [[x, y, z]...], sk: [a, b, w] | (p) => [a, b, w], u, glow: число | (j) => число }]
class Acc {
  constructor() { this.pos = []; this.idx = []; this.skin = []; this.info = []; this.glow = [] }
  vert(p, sk, part, u, piece, glow) {
    this.pos.push(p[0], p[1], p[2]); this.skin.push(sk[0], sk[1], sk[2], part); this.info.push(u, piece); this.glow.push(glow)
    return this.pos.length / 3 - 1
  }
  loft(rows, part, piece = -1, o = {}) {
    const n = rows[0].pts.length, open = !!o.open, base = this.pos.length / 3
    const skOf = (r, p) => (typeof r.sk === 'function' ? r.sk(p) : r.sk)
    const glOf = (r, j) => (typeof r.glow === 'function' ? r.glow(j) : r.glow || 0)
    const uOf = (r, j) => (typeof r.u === 'function' ? r.u(j) : r.u || 0)
    for (const r of rows) r.pts.forEach((p, j) => this.vert(p, skOf(r, p), part, uOf(r, j), piece, glOf(r, j)))
    const cols = open ? n - 1 : n
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < cols; j++) {
        const a = base + i * n + j, b = base + i * n + ((j + 1) % n), d = a + n, c = b + n
        this.idx.push(a, b, d, b, c, d)
      }
    }
    const cap = (ri, flip, at) => {
      const r = rows[ri]
      let c = at
      if (!c || c === true) { c = [0, 0, 0]; for (const p of r.pts) { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n } }
      const ci = this.vert(c, skOf(r, c), part, uOf(r, 0), piece, glOf(r, 0))
      const s = base + ri * n
      for (let j = 0; j < n; j++) { const a = s + j, b = s + ((j + 1) % n); if (flip) this.idx.push(ci, b, a); else this.idx.push(ci, a, b) }
    }
    if (o.cap0 && !open) cap(0, true, o.cap0)
    if (o.cap1 && !open) cap(rows.length - 1, false, o.cap1)
  }
}

// Кольцо вокруг оси: центр c, направление рядов D, перёд W (точки x — поперёк, z — вперёд). ring: [[x, z]...].
function ringAt(c, D, W, ring) {
  const X = norm3(cross(W, D)), Wn = norm3(cross(D, X))
  return ring.map(([x, z]) => [c[0] + X[0] * x + Wn[0] * z, c[1] + X[1] * x + Wn[1] * z, c[2] + X[2] * x + Wn[2] * z])
}
const ringY = (y, cx, cz, ring) => ring.map(([x, z]) => [cx + x, y, cz + z])
const boxRing = (rx, rzF, rzB) => [[rx, rzF], [-rx, rzF], [-rx, -rzB], [rx, -rzB]]

// Эллипсоид (у вокселя коробка): центр c, полуоси r, оси basis (X, Y, Z), кольца сверху вниз по −Y.
function blob(A, c, r, part, sk, o = {}) {
  const n = o.n || 10, m = o.m || 6, piece = o.piece === undefined ? -1 : o.piece, glow = o.glow || 0
  const X = o.X || [1, 0, 0], Y = o.Y || [0, 1, 0], Zb = o.Z || [0, 0, 1]
  const at = (x, y, z) => [c[0] + X[0] * x + Y[0] * y + Zb[0] * z, c[1] + X[1] * x + Y[1] * y + Zb[1] * z, c[2] + X[2] * x + Y[2] * y + Zb[2] * z]
  const rows = []
  if (o.box) {
    for (const y of [r[1], -r[1]]) rows.push({ pts: boxRing(r[0], r[2], r[2]).map(([x, z]) => at(x, y, z)), sk, glow })
    A.loft(rows, part, piece, { cap0: true, cap1: true })
    return
  }
  for (let i = 1; i < m; i++) {
    const th = (i / m) * Math.PI, s = Math.sin(th), y = Math.cos(th) * r[1]
    rows.push({ pts: ring2(n, r[0] * s, r[2] * s, r[2] * s).map(([x, z]) => at(x, y, z)), sk, glow })
  }
  A.loft(rows, part, piece, { cap0: at(0, r[1], 0), cap1: at(0, -r[1], 0) })
}

// ---------- кожа (веса костей) ----------
function torsoSkin(F, y) {
  const J = F.J, sp = J[B.spine * 3 + 1], ch = J[B.chest * 3 + 1], nk = J[B.neck * 3 + 1]
  if (y > F.neckTop - 0.01) return [B.neck, B.head, 0.5]
  if (y > nk + 0.03) return [B.neck, B.neck, 0]
  if (y > nk - 0.015) return [B.chest, B.neck, smooth(nk - 0.015, nk + 0.03, y)]
  if (y > ch + 0.05) return [B.chest, B.chest, 0]
  if (y > ch - 0.04) return [B.spine, B.chest, smooth(ch - 0.04, ch + 0.05, y)]
  if (y > sp + 0.03) return [B.spine, B.spine, 0]
  if (y > sp - 0.07) return [B.pelvis, B.spine, smooth(sp - 0.07, sp + 0.03, y)]
  return [B.pelvis, B.pelvis, 0]
}
function legSkin(y, s) { // y по таблице 1,75 м (slop-newyork)
  const [th, sh, ft] = LEG[s]
  if (y > 0.95) return [B.pelvis, th, 0.05]
  if (y > 0.9) return [B.pelvis, th, 0.3]
  if (y > 0.84) return [B.pelvis, th, 0.72]
  if (y > 0.74) return [B.pelvis, th, 0.93]
  if (y > 0.55) return [th, th, 0]
  if (y > 0.52) return [th, sh, 0.12]
  if (y > 0.48) return [th, sh, 0.5]
  if (y > 0.44) return [th, sh, 0.88]
  if (y > 0.15) return [sh, sh, 0]
  if (y > 0.115) return [sh, ft, 0.25]
  return [sh, ft, 0.5]
}
function armSkin(d, s) {
  const [ua, fa] = ARM[s]
  if (d < -0.03) return [B.chest, ua, 0.32]
  if (d < 0) return [B.chest, ua, 0.6]
  if (d < 0.06) return [B.chest, ua, 0.88]
  if (d < 0.26) return [ua, ua, 0]
  if (d < 0.29) return [ua, fa, 0.15]
  if (d < 0.315) return [ua, fa, 0.5]
  if (d < 0.36) return [ua, fa, 0.85]
  return [fa, fa, 0]
}

// ---------- пересчёт таблиц в пропорции стиля ----------
const torsoY = (F, y) => F.crotchY + ((y - REF.crotch) / (REF.neckTop - REF.crotch)) * (F.neckTop - F.crotchY)
const torsoT = (y) => (y - REF.crotch) / (REF.neckTop - REF.crotch)
const legY = (F, y) => (y > REF.hip ? F.hipY + (y - REF.hip) * F.k.legs : F.ankleH + ((y - REF.ankle) / (REF.hip - REF.ankle)) * (F.hipY - F.ankleH))
const legU = (y) => clamp01((REF.hip - y) / (REF.hip - REF.ankle))
// Кольцо корпуса по таблице с морфами: полнота (живот, бока, шея), стиль (мульт и пластилин круглее).
function torsoRow(F, P, i, style) {
  const m = TORSO.m[i], f = TORSO.f[i]
  const r = P.fem ? f : m
  const t = torsoT(m[0]), y = torsoY(F, m[0])
  const neck = m[0] > 1.49
  const kw = neck ? F.k.limb : F.k.wide, kd = neck ? F.k.limb : style === 'toon' || style === 'clay' ? F.k.wide * 1.06 : F.k.wide
  const belly = lobe(t * 6, 0.35 * 6, 1.6), side = lobe(t * 6, 0.3 * 6, 2.1)
  let rx = r[1] * kw, rzF = r[2] * kd, rzB = r[3] * kd
  if (P.fat) {
    rx += (0.045 * side + (neck ? 0.012 : 0.015 * lobe(t, 0.62, 0.15))) * F.k.wide
    rzF += 0.075 * belly * F.k.wide
    rzB += 0.025 * side * F.k.wide
  }
  return { y, t, rx, rzF, rzB, cz: r[4], keep: m[5], ex: m[0] > 1.5 ? 2 : m[0] > 1.0 ? 2.35 : 2.15 }
}
// Профиль корпуса на произвольной доле t (для юбки, куртки, брони, рюкзака).
function torsoAt(F, P, style, t) {
  const rows = TORSO.m.map((_, i) => torsoRow(F, P, i, style))
  if (t >= rows[0].t) return rows[0]
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1]
    if (t <= a.t && t >= b.t) {
      const k = (a.t - t) / (a.t - b.t || 1)
      return { y: lerp(a.y, b.y, k), t, rx: lerp(a.rx, b.rx, k), rzF: lerp(a.rzF, b.rzF, k), rzB: lerp(a.rzB, b.rzB, k), cz: lerp(a.cz, b.cz, k), ex: a.ex }
    }
  }
  return rows[rows.length - 1]
}

// ---------- тело ----------
function torso(A, F, P, S) {
  const rows = []
  TORSO.m.forEach((m, i) => {
    if (S.far && !m[5]) return
    const r = torsoRow(F, P, i, S.style)
    let ring
    if (S.voxel) return
    const bust = P.fem && m[0] < 1.37 && m[0] > 1.25 ? (a) => 0.011 * F.k.wide * (lobe(a, FRONT - 0.5, 0.38) + lobe(a, FRONT + 0.5, 0.38)) : null
    ring = ring2(S.nT, r.rx, r.rzF, r.rzB, r.ex, bust)
    const glow = S.neon ? (j) => (r.t > 0.32 && r.t < 0.8 && (j === Math.round(S.nT / 4) - 2 || j === Math.round(S.nT / 4) + 2) ? 0.8 : Math.abs(r.t - 0.24) < 0.03 ? 1 : 0) : 0
    // доля для ворота: спереди вырез ниже (шея видна под подбородком), сзади выше
    const u = r.t > 0.6 ? (j) => r.t + 0.07 * Math.max(0, ring[j][2] !== undefined ? Math.sin(ring[j][2]) : 0) ** 2 : r.t
    rows.push({ pts: ringY(r.y, 0, r.cz, ring), sk: torsoSkin(F, r.y), u, glow })
  })
  if (S.voxel) {
    const w = (P.fem ? 0.15 : 0.17) * F.k.wide + (P.fat ? 0.035 : 0), dF = 0.085 + (P.fat ? 0.06 : 0) + (P.fem ? 0.01 : 0), dB = 0.085 + (P.fat ? 0.02 : 0)
    const top = F.shY + 0.05, nk = F.neckTop
    for (const y of [nk, nk - 0.03, top, F.J[B.chest * 3 + 1], F.J[B.spine * 3 + 1], F.waistY, F.crotchY]) {
      const neck = y > top + 0.01
      rows.push({ pts: ringY(y, 0, 0, boxRing(neck ? 0.06 * F.k.limb : w, neck ? 0.05 * F.k.limb : dF, neck ? 0.05 * F.k.limb : dB)), sk: torsoSkin(F, y), u: (y - F.crotchY) / (F.neckTop - F.crotchY) })
    }
  }
  A.loft(rows, PART.torso, -1, { cap0: true, cap1: true })
}

function legs(A, F, P, S) {
  for (const s of [0, 1]) {
    const cx = SIDE[s] * F.hipX, rows = []
    if (S.voxel) {
      const hw = 0.072 * F.k.limb + (P.fat ? 0.02 : 0)
      for (const y of [0.975, 0.86, 0.52, 0.44, 0.14, 0.1]) rows.push({ pts: ringY(legY(F, y), cx, 0, boxRing(hw, hw, hw)), sk: legSkin(y, s), u: legU(y) })
    } else {
      LEGS.m.forEach((m, i) => {
        if (S.far && !m[5]) return
        const r = P.fem ? LEGS.f[i] : m
        const up = smooth(0.45, 0.85, m[0])
        const k = F.k.limb * (P.fat ? 1.12 + 0.3 * up : 1)
        const glow = S.neon ? (j) => (j === 0 || j === S.nL / 2 ? 1 : 0) : 0
        rows.push({ pts: ringY(legY(F, m[0]), cx, r[4], ring2(S.nL, r[1] * k, r[2] * k, r[3] * k)), sk: legSkin(m[0], s), u: legU(m[0]), glow })
      })
    }
    A.loft(rows, PART.leg, -1, { cap0: true, cap1: true })
  }
}

function armDir(F, s) { return [SIDE[s] * Math.sin(F.abd), -Math.cos(F.abd), 0] }
function arms(A, F, P, S) {
  for (const s of [0, 1]) {
    const D = armDir(F, s), sh = [SIDE[s] * F.shX, F.shY, -0.015], rows = []
    const kd = (F.upperArm + F.foreArm) / REF.arm
    if (S.voxel) {
      const hw = 0.056 * F.k.limb + (P.fat ? 0.015 : 0)
      for (const d of [-0.03, 0.06, 0.27, 0.33, 0.55]) rows.push({ pts: ringAt(add3(sh, D, d * kd), D, Z, boxRing(hw, hw, hw)), sk: armSkin(d, s), u: clamp01(d / REF.arm) })
    } else {
      for (const r of ARMS) {
        if (S.far && !r[5]) continue
        const [d, rx, rz, ox, oz] = r
        const k = F.k.limb * (P.fem ? 0.86 : 1) * (P.fat ? 1.12 + 0.2 * (d < 0.3 ? 1 : 0) : 1)
        const c = add3(add3(sh, D, d * kd), [SIDE[s] * ox * F.k.limb, 0, oz])
        const glow = S.neon ? (j) => (j === 0 ? 1 : 0) : 0
        rows.push({ pts: ringAt(c, D, Z, ring2(S.nA, rx * k, rz * k, rz * k)), sk: armSkin(d, s), u: clamp01(d / REF.arm), glow })
      }
    }
    A.loft(rows, PART.arm, -1, { cap0: true, cap1: true })
    hands(A, F, P, S, s, sh, D, kd)
  }
}

function hands(A, F, P, S, s, sh, D, kd) {
  const fa = ARM[s][1], kh = F.k.hand * (P.fem ? 0.9 : 1)
  const wrist = add3(sh, D, REF.arm * kd)
  const sk = [fa, fa, 0]
  if (S.voxel) { blob(A, add3(wrist, D, 0.06 * kh), [0.045 * kh, 0.065 * kh, 0.05 * kh], PART.hand, sk, { box: true, Y: D.map((v) => -v), Z }); return }
  if (S.style === 'toon' || S.style === 'clay') {
    // Варежка: ладонь шаром и большой палец (игрушечная кисть)
    const X = norm3(cross(Z, D)), Ym = D.map((v) => -v)
    blob(A, add3(wrist, D, 0.055 * kh), [0.032 * kh, 0.06 * kh, 0.045 * kh], PART.hand, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6, X, Y: Ym, Z })
    if (!S.far) blob(A, add3(add3(wrist, D, 0.04 * kh), Z, 0.04 * kh), [0.016 * kh, 0.03 * kh, 0.016 * kh], PART.hand, sk, { n: 6, m: 4, X, Y: norm3(add3(Ym, Z, -0.6)), Z: norm3(add3(Z, Ym, 0.6)) })
    return
  }
  const twist = -SIDE[s] * 0.45
  const rows = []
  for (const r of HANDS) {
    if (S.far && !r[4]) continue
    const [d, rx, rz, oz] = r
    const c = add3(add3(sh, D, REF.arm * kd + (d - REF.arm) * kh), [0, 0, oz * kh])
    rows.push({ pts: ringAt(c, D, Z, ring2(S.nH, rx * kh, rz * kh, rz * kh, 2, null, twist)), sk, u: 1 })
  }
  A.loft(rows, PART.hand, -1, { cap0: true, cap1: true })
  if (S.far) return
  // большой палец по переднему краю ладони
  const thumb = [[0.565, 0.026, 0.011], [0.605, 0.038, 0.0105], [0.64, 0.044, 0.008]].map(([d, oz, rr]) => {
    const ox = -SIDE[s] * 0.006, off = [ox * Math.cos(twist) + oz * Math.sin(twist), 0, -ox * Math.sin(twist) + oz * Math.cos(twist)]
    const c = add3(add3(sh, D, REF.arm * kd + (d - REF.arm) * kh), off, kh)
    return { pts: ringAt(c, D, Z, ring2(6, rr * kh, rr * kh, rr * kh)), sk, u: 1 }
  })
  A.loft(thumb, PART.hand, -1, { cap0: true, cap1: true })
}

function feet(A, F, P, S) {
  for (const s of [0, 1]) {
    const ft = LEG[s][2], cx = SIDE[s] * F.hipX, k = F.k.foot * (P.fem ? 0.9 : 1)
    const skOf = () => [ft, ft, 0]
    if (S.voxel) {
      blob(A, [cx, F.ankleH * 0.5 - 0.004, 0.05 * k], [0.068 * k, F.ankleH * 0.5 + 0.012, 0.13 * k], PART.shoe, [ft, ft, 0], { box: true })
      continue
    }
    const rows = SHOE.filter((r) => !S.far || r[4]).map(([z, hw, top, sole]) => {
      const mid = sole + (top - sole) * 0.38
      const ring = []
      for (let i = 0; i < S.nS; i++) {
        const a = (i / S.nS) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a)
        const x = Math.sign(c) * Math.abs(c) ** 0.6 * hw * k
        const y = sn >= 0 ? mid + (top - mid) * sn ** 0.85 : mid - (mid - sole) * Math.abs(sn) ** 0.35
        ring.push([cx + x, F.ankleH + y * k, z * k])
      }
      const glow = S.neon ? (j) => (Math.sin((j / S.nS) * Math.PI * 2) < -0.6 ? 1 : 0) : 0
      return { pts: ring, sk: skOf(z), u: 0, glow }
    })
    // подошва на земле: нижняя точка обуви на высоте 0
    let low = Infinity
    for (const r of rows) for (const p of r.pts) low = Math.min(low, p[1])
    for (const r of rows) for (const p of r.pts) p[1] -= low
    A.loft(rows, PART.shoe, -1, { cap0: true, cap1: true })
  }
}

// ---------- голова и лицо ----------
function headSurfZ(T, y, x) {
  const [, rx, rzF, , cz] = profileAt(T, y)
  const q = 1 - (x / Math.max(rx, 1e-4)) ** 2
  return cz + rzF * Math.sqrt(Math.max(0, q))
}
function head(A, F, P, S) {
  const sk = [B.head, B.head, 0]
  if (S.voxel) {
    const h = 0.118 * F.k.head
    blob(A, [0, F.height - h, 0.01], [h, h, h], PART.head, sk, { box: true })
    return
  }
  const T = headTable(F, P.fem, S.style)
  const real = S.style === 'real' || S.style === 'neon'
  const rows = []
  T.forEach((r, i) => {
    if (S.far && !r[5]) return
    const yRef = REF.headTop - (F.height - r[0]) / F.k.head
    const bump = real && !S.far ? headBump(yRef) : null
    const fat = P.fat ? 0.012 * smooth(1.64, 1.53, yRef) * F.k.head : 0
    rows.push({ pts: ringY(r[0], 0, r[4], ring2(S.nHd, r[1] + fat, r[2] + fat * 0.6, r[3], 2, bump)), sk, u: 0 })
  })
  A.loft(rows, PART.head, -1, { cap0: true, cap1: true })
  if (!real) {
    // уши и нос мульта и пластилина
    const ey = headY(F, 1.61), ex = profileAt(T, ey)[1]
    if (!S.far) for (const sd of [1, -1]) blob(A, [sd * ex * 0.97, ey, profileAt(T, ey)[4] - 0.004 * F.k.head], [0.014 * F.k.head, 0.024 * F.k.head, 0.017 * F.k.head], PART.skin, sk, { n: 8, m: 5 })
    const ny = headY(F, 1.585)
    const nz = headSurfZ(T, ny, 0)
    const nr = (S.style === 'clay' ? 0.017 : 0.011) * F.k.head
    if (!S.far) blob(A, [0, ny, nz - nr * 0.35], [nr, nr * 0.85, nr], PART.skin, sk, { n: 8, m: 5 })
  }
}

function face(A, F, P, S) {
  const sk = [B.head, B.head, 0], k = F.k.head
  if (S.voxel) {
    const h = 0.118 * k, fz = 0.01 + h, cy = F.height - h
    for (const sd of [1, -1]) {
      blob(A, [sd * 0.045 * k, cy - 0.005 * k, fz + 0.002], [0.024 * k, 0.014 * k, 0.004], PART.white, sk, { box: true })
      blob(A, [sd * 0.034 * k, cy - 0.005 * k, fz + 0.004], [0.012 * k, 0.014 * k, 0.004], PART.iris, sk, { box: true })
    }
    if (!S.far) blob(A, [0, cy - 0.06 * k, fz + 0.002], [0.03 * k, 0.007 * k, 0.004], PART.mouth, sk, { box: true })
    return
  }
  const T = headTable(F, P.fem, S.style)
  const st = S.style
  const isToon = st === 'toon', isClay = st === 'clay', isNeon = st === 'neon'
  const eyeY = headY(F, isToon ? 1.608 : isClay ? 1.615 : 1.628)
  const eyeX = (isToon ? 0.036 : isClay ? 0.034 : 0.032) * k
  for (const sd of [1, -1]) {
    const x = sd * eyeX, zs = headSurfZ(T, eyeY, x)
    if (isToon) {
      const w = [0.023 * k, 0.031 * k, 0.012 * k]
      blob(A, [x, eyeY, zs - 0.008 * k], w, PART.white, sk, { n: S.far ? 6 : 12, m: S.far ? 4 : 7 })
      blob(A, [x + sd * -0.002 * k, eyeY - 0.004 * k, zs + 0.0015 * k], [0.015 * k, 0.021 * k, 0.005 * k], PART.iris, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6 })
      if (!S.far) blob(A, [x + sd * 0.006 * k, eyeY + 0.009 * k, zs + 0.006 * k], [0.005 * k, 0.006 * k, 0.003 * k], PART.spark, sk, { n: 6, m: 4, glow: 1 })
    } else if (isClay) {
      blob(A, [x, eyeY, zs - 0.006 * k], [0.02 * k, 0.022 * k, 0.016 * k], PART.white, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6 })
      blob(A, [x, eyeY - 0.002 * k, zs + 0.0085 * k], [0.008 * k, 0.009 * k, 0.004 * k], PART.iris, sk, { n: 6, m: 4 })
    } else if (isNeon) {
      blob(A, [x, eyeY, zs - 0.003], [0.013 * k, 0.006 * k, 0.006 * k], PART.iris, sk, { n: 8, m: 4, glow: 1 })
    } else {
      blob(A, [x, eyeY, zs - 0.0045], [0.0125 * k, 0.0095 * k, 0.009 * k], PART.white, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6 })
      if (!S.far) blob(A, [x, eyeY - 0.0005, zs + 0.0035], [0.0062 * k, 0.0062 * k, 0.0022 * k], PART.iris, sk, { n: 8, m: 4 })
    }
    if (S.far) continue
    // брови
    const by = eyeY + (isToon ? 0.036 : isClay ? 0.03 : 0.018) * k
    const bz = headSurfZ(T, by, x)
    const bw = isToon ? [0.017 * k, 0.0045 * k, 0.006 * k] : isClay ? [0.018 * k, 0.005 * k, 0.007 * k] : [0.016 * k, 0.003 * k, 0.005 * k]
    const tilt = (isToon ? 0.18 : 0.1) * sd
    blob(A, [x + sd * 0.002 * k, by, bz - 0.001], bw, PART.brow, sk, { n: 6, m: 4, X: [Math.cos(tilt), Math.sin(tilt), 0], Y: [-Math.sin(tilt), Math.cos(tilt), 0] })
  }
  if (S.far) return
  // рот: у мульта улыбка дугой из трёх капель, у пластилина широкий тёмный рот, у реализма губы
  const my = headY(F, isToon ? 1.556 : 1.553)
  if (isToon) {
    for (const i of [-1, 0, 1]) {
      const x = i * 0.011 * k, y = my + Math.abs(i) * 0.004 * k
      blob(A, [x, y, headSurfZ(T, y, x) - 0.001], [0.008 * k, 0.003 * k, 0.004 * k], PART.mouth, sk, { n: 6, m: 4, X: [Math.cos(i * 0.4), Math.sin(i * 0.4), 0], Y: [-Math.sin(i * 0.4), Math.cos(i * 0.4), 0] })
    }
  } else if (isClay) {
    blob(A, [0, my, headSurfZ(T, my, 0) - 0.004 * k], [0.026 * k, 0.009 * k, 0.01 * k], PART.mouth, sk, { n: 10, m: 5 })
  } else {
    blob(A, [0, my, headSurfZ(T, my, 0) - 0.004], [0.02 * k, 0.0055 * k, 0.008 * k], PART.mouth, sk, { n: 10, m: 4 })
  }
}

// ---------- волосы, шлем, кепка ----------
// Оболочка над головой от макушки до линии роста волос (edge(a) — высота края по таблице 1,75 м), толщина th.
function shell(F, T, f, n, th, edge, bump) {
  const crown = REF.headTop, out = []
  const c = [0, headY(F, 1.635), -0.012 * F.k.head]
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const yr = crown + (edge(a) - crown) * f
    const y = headY(F, yr)
    const [, rx, rzF, rzB, cz] = profileAt(T, y)
    const p = [Math.cos(a) * rx, y, cz + Math.sin(a) * (Math.sin(a) >= 0 ? rzF : rzB)]
    const kk = (th + (bump ? bump(a, f) : 0)) * (1 - 0.6 * f * f)
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], L = Math.hypot(d[0], d[1], d[2]) || 1
    out.push([c[0] + d[0] * (1 + kk / L), c[1] + d[1] * (1 + kk / L), c[2] + d[2] * (1 + kk / L)])
  }
  return out
}
function hair(A, F, P, S) {
  const sk = [B.head, B.head, 0], k = F.k.head, st = S.style
  if (S.voxel) {
    const h = 0.118 * k, cy = F.height - h
    blob(A, [0, cy + h * 0.72, 0.005], [h + 0.012, h * 0.36, h + 0.014], PART.hair, sk, { box: true, piece: PIECE.hairShort })
    blob(A, [0, cy + h * 0.1, -h * 0.85], [h + 0.012, h * 0.9, h * 0.22], PART.hair, sk, { box: true, piece: PIECE.hairShort })
    blob(A, [0, cy - h * 1.4, -h * 0.9], [h * 0.9, h * 0.9, h * 0.18], PART.hair, [B.head, B.chest, 0.5], { box: true, piece: PIECE.hairLong })
    blob(A, [0, cy - h * 0.3, -h * 1.2], [h * 0.22, h * 0.6, h * 0.2], PART.hair, sk, { box: true, piece: PIECE.hairPony })
    blob(A, [0, cy + h * 1.25, -h * 0.3], [h * 0.4, h * 0.3, h * 0.4], PART.hair, sk, { box: true, piece: PIECE.hairBun })
    blob(A, [0, cy + h * 0.55, 0], [h * 1.3, h * 0.65, h * 1.3], PART.hair, sk, { box: true, piece: PIECE.hairCurly })
    return
  }
  const T = headTable(F, P.fem, st)
  const th = (st === 'real' ? 0.008 : st === 'neon' ? 0.012 : st === 'clay' ? 0.026 : 0.022) * k
  const fs = S.far ? [0.04, 0.45, 1] : [0.04, 0.22, 0.45, 0.68, 0.86, 1]
  const fringe = st === 'toon' || st === 'clay' ? (a, f) => 0.014 * k * lobe(a, FRONT, 0.8) * smooth(0.5, 0.95, f) : null
  A.loft(fs.map((f) => ({ pts: shell(F, T, f, S.nHd, th, hairlineY, fringe), sk })), PART.hair, PIECE.hairShort, { cap0: true })
  // кудри: объёмная шапка с буграми
  const curl = (a, f) => 0.022 * k * (0.6 + 0.4 * Math.sin(a * 7 + f * 9) * Math.sin(f * 11 + a * 3))
  const curlEdge = (a) => 1.6 + 0.07 * Math.sin(a) - 0.01 * Math.cos(2 * a)
  A.loft(fs.map((f) => ({ pts: shell(F, T, f, S.nHd, th + 0.02 * k, curlEdge, curl), sk })), PART.hair, PIECE.hairCurly, { cap0: true })
  // длинные волосы за плечами
  const ly = (y) => (y >= 1.5 ? headY(F, y) : headY(F, 1.5) - (1.5 - y) * F.k.torso)
  const lk = (y) => (y >= 1.5 ? k : lerp(k, F.k.wide, smooth(1.5, 1.4, y)))
  const longRows = (S.far ? LONG_HAIR.filter((_, i) => i % 2 === 0) : LONG_HAIR).map(([y, rx, rzF, rzB, cz]) => {
    const kk = lk(y) * (st === 'real' || st === 'neon' ? 1 : 1.12)
    return { pts: ringY(ly(y), 0, cz * kk, ring2(S.far ? 6 : 14, rx * kk, rzF * kk, rzB * kk, 2.2)), sk: y > 1.56 ? sk : y > 1.47 ? [B.head, B.chest, 0.4] : [B.head, B.chest, 0.8] }
  })
  A.loft(longRows, PART.hair, PIECE.hairLong, { cap1: true })
  // хвост: от затылка назад и вниз
  const back = profileAt(T, headY(F, 1.66))
  const p0 = [0, headY(F, 1.66), back[4] - back[3] * 0.92]
  const pony = []
  const np = S.far ? 3 : 6
  for (let i = 0; i < np; i++) {
    const t = i / (np - 1)
    const c = [0, p0[1] - t * 0.2 * k, p0[2] - (0.03 + 0.05 * Math.sin(t * 2.4)) * k]
    const rr = (0.03 - 0.016 * t) * k * (st === 'real' ? 1 : 1.3)
    pony.push({ pts: ringAt(c, norm3([0, -1, -0.35 + t * 0.3]), Z, ring2(S.far ? 5 : 8, rr, rr * 0.8, rr * 0.8)), sk: t > 0.6 ? [B.head, B.chest, 0.3] : sk })
  }
  A.loft(pony, PART.hair, PIECE.hairPony, { cap0: true, cap1: true })
  // пучок
  const top = profileAt(T, headY(F, 1.72))
  blob(A, [0, headY(F, 1.72) + 0.02 * k, top[4] - top[3] * 0.7], [0.042 * k, 0.036 * k, 0.04 * k], PART.hair, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6, piece: PIECE.hairBun })
  // борода по нижней части лица
  if (!S.far) {
    const rows = []
    // от бакенбард и линии под губой к подбородку: рот открыт, по бокам выше
    for (const f of [0, 0.35, 0.7, 1]) {
      const pts = []
      for (let j = 0; j <= 12; j++) {
        const a = FRONT - 1.4 + (j / 12) * 2.8, side = 1 - Math.sin(a)
        const yr = lerp(1.543 + 0.06 * side, 1.5 + 0.03 * side, f)
        const y = headY(F, yr), [, rx, rzF, , cz] = profileAt(T, y)
        const g = 1.03 + 0.07 * f * (1 - side)
        pts.push([Math.cos(a) * rx * g, y - 0.004 * k * f * f, cz + Math.sin(a) * rzF * g])
      }
      rows.push({ pts, sk })
    }
    A.loft(rows, PART.hair, PIECE.beard, { open: true })
  }
}

function headgear(A, F, P, S) {
  const sk = [B.head, B.head, 0], k = F.k.head
  if (S.voxel) {
    const h = 0.118 * k, cy = F.height - h
    blob(A, [0, cy + h * 0.55, 0.005], [h + 0.025, h * 0.62, h + 0.025], PART.gear, sk, { box: true, piece: PIECE.helmet })
    blob(A, [0, cy + h * 0.78, 0.01], [h + 0.014, h * 0.3, h + 0.014], PART.cap, sk, { box: true, piece: PIECE.cap })
    blob(A, [0, cy + h * 0.5, h + 0.06], [h * 0.8, 0.01, 0.06], PART.cap, sk, { box: true, piece: PIECE.cap })
    return
  }
  const T = headTable(F, P.fem, S.style)
  const fs = S.far ? [0.05, 0.5, 1] : [0.03, 0.2, 0.42, 0.64, 0.84, 1]
  // шлем: купол ниже линии волос, с отогнутым краем
  const hEdge = (a) => 1.645 + 0.012 * Math.sin(a) - 0.035 * (1 - Math.abs(Math.sin(a))) - 0.04 * Math.max(0, -Math.sin(a))
  const th = 0.022 * k
  const hr = fs.map((f) => ({ pts: shell(F, T, f, S.nHd, th + 0.006 * k, hEdge), sk }))
  const last = hr[hr.length - 1].pts, c = [0, headY(F, 1.64), 0]
  hr.push({ pts: last.map((p) => [c[0] + (p[0] - c[0]) * 1.1, p[1] - 0.008 * k, c[2] + (p[2] - c[2]) * 1.1]), sk })
  A.loft(hr, PART.gear, PIECE.helmet, { cap0: true })
  if (S.style === 'neon' && !S.far) {
    // светящийся визор поперёк глаз
    const rows = []
    for (const yr of [1.645, 1.618]) {
      const y = headY(F, yr), [, rx, rzF, , cz] = profileAt(T, y), pts = []
      for (let j = 0; j <= 10; j++) { const a = FRONT - 1.1 + (j / 10) * 2.2; pts.push([Math.cos(a) * (rx + 0.012), y, cz + Math.sin(a) * (rzF + 0.014)]) }
      rows.push({ pts, sk, glow: 1 })
    }
    A.loft(rows, PART.visor, PIECE.helmet, { open: true })
  }
  // кепка: шапочка и козырёк вперёд
  const cEdge = (a) => 1.655 + 0.03 * Math.sin(a) - 0.01 * (1 - Math.abs(Math.sin(a)))
  A.loft(fs.map((f) => ({ pts: shell(F, T, f, S.nHd, 0.014 * k, cEdge), sk })), PART.cap, PIECE.cap, { cap0: true })
  const by = headY(F, 1.665), fz = headSurfZ(T, by, 0)
  blob(A, [0, by - 0.004 * k, fz + 0.03 * k], [0.068 * k, 0.009 * k, 0.05 * k], PART.cap, sk, { n: 10, m: 4, piece: PIECE.cap, Y: [0, Math.cos(0.18), -Math.sin(0.18)], Z: [0, Math.sin(0.18), Math.cos(0.18)] })
}

// ---------- одежда и снаряжение ----------
function clothes(A, F, P, S) {
  const style = S.style
  const n = S.nT
  const ringOf = (r, kx, kf, kb, extra = 0) => (S.voxel ? boxRing(r.rx * kx + extra, r.rzF * kf + extra, r.rzB * kb + extra) : ring2(n, r.rx * kx + extra, r.rzF * kf + extra, r.rzB * kb + extra, r.ex))
  // юбка: от талии вниз до колена, расширяется; низ идёт за бёдрами (половина веса к бедру своей стороны)
  const yW = torsoY(F, REF.crotch + 0.24 * (REF.neckTop - REF.crotch))
  const yH = legY(F, 0.52)
  const skirt = []
  const ns = S.far ? 3 : 6
  for (let i = 0; i < ns; i++) {
    const s = i / (ns - 1), y = lerp(yW, yH, s)
    const r = torsoAt(F, P, style, Math.max(0.02, (y - F.crotchY) / (F.neckTop - F.crotchY)))
    const fl = s * 0.06 * F.k.limb
    const thR = 0.095 * F.k.limb * (P.fat ? 1.35 : 1)
    const hipW = Math.max(r.rx, F.hipX + thR)
    const below = y < F.hipY + 0.02
    if (below) { r.rx = Math.max(r.rx, F.hipX + thR); r.rzF = Math.max(r.rzF, thR + 0.01); r.rzB = Math.max(r.rzB, thR + 0.015) }
    const rr = { rx: lerp(r.rx, hipW, smooth(0, 0.5, s)), rzF: Math.max(r.rzF, lerp(r.rzF, 0.09 * F.k.limb, s)), rzB: Math.max(r.rzB, lerp(r.rzB, 0.1 * F.k.limb, s)), ex: 2.2 }
    const sk = (p) => { const w = 0.6 * s * Math.min(1, Math.abs(p[0]) / (rr.rx + fl)); return [B.pelvis, p[0] >= 0 ? B.thighL : B.thighR, w] }
    skirt.push({ pts: ringY(y, 0, r.cz, ringOf(rr, 1.06, 1.08, 1.06, fl + 0.004)), sk })
  }
  A.loft(skirt, PART.skirt, PIECE.skirt)
  // изнанка юбки: те же кольца чуть внутрь и в обратном обходе (грани смотрят внутрь): снизу видна ткань, а не обводка
  const inner = skirt.map((row) => {
    let cx = 0, cz = 0
    for (const p of row.pts) { cx += p[0] / row.pts.length; cz += p[2] / row.pts.length }
    return { pts: row.pts.map((p) => [cx + (p[0] - cx) * 0.965, p[1], cz + (p[2] - cz) * 0.965]).reverse(), sk: row.sk }
  })
  A.loft(inner, PART.skirt, PIECE.skirt)
  // куртка: подол поверх бёдер и воротник
  const hem = []
  for (const t of [0.34, 0.24, 0.16, 0.1]) {
    const r = torsoAt(F, P, style, t)
    hem.push({ pts: ringY(r.y, 0, r.cz, ringOf(r, 1.07, 1.08, 1.07, 0.006 + (0.34 - t) * 0.03)), sk: torsoSkin(F, r.y) })
  }
  A.loft(hem, PART.jacket, PIECE.jacket)
  const col = []
  for (const [t, g] of [[0.94, 1.35], [0.9, 1.3], [0.85, 1.12]]) {
    const r = torsoAt(F, P, style, t)
    col.push({ pts: ringY(r.y, 0, r.cz, ringOf(r, g, g, g, 0.004)), sk: torsoSkin(F, r.y) })
  }
  A.loft(col, PART.jacket, PIECE.jacket)
  // броня: нагрудник, наплечники, пояс
  const plate = []
  for (const t of S.far ? [0.86, 0.6, 0.32] : [0.88, 0.8, 0.7, 0.6, 0.48, 0.38, 0.3]) {
    const r = torsoAt(F, P, style, t)
    plate.push({ pts: ringY(r.y, 0, r.cz, ringOf(r, 1.1, 1.2, 1.12, 0.008)), sk: torsoSkin(F, r.y) })
  }
  A.loft(plate, PART.gear, PIECE.armor, { cap0: true })
  for (const s of [0, 1]) {
    const sh = [SIDE[s] * F.shX, F.shY + 0.02, -0.015]
    const D = armDir(F, s)
    blob(A, add3(sh, D, 0.02), [0.075 * F.k.limb, 0.05 * F.k.limb, 0.07 * F.k.limb], PART.gear, [B.chest, ARM[s][0], 0.7], { n: S.far ? 6 : 10, m: S.far ? 3 : 5, piece: PIECE.armor, box: S.voxel })
  }
  const belt = []
  for (const t of [0.27, 0.21]) { const r = torsoAt(F, P, style, t); belt.push({ pts: ringY(r.y, 0, r.cz, ringOf(r, 1.06, 1.07, 1.06, 0.007)), sk: torsoSkin(F, r.y) }) }
  A.loft(belt, PART.belt, PIECE.armor)
  // рюкзак за спиной и лямки
  const pr = torsoAt(F, P, style, 0.66)
  const pw = 0.125 * F.k.wide, pd = 0.07 * F.k.wide, pz = pr.cz - pr.rzB - pd * 0.85
  const y0 = torsoAt(F, P, style, 0.4).y, y1 = torsoAt(F, P, style, 0.86).y
  const pack = []
  for (const [y, g] of [[y1, 0.85], [y1 - 0.02, 1], [lerp(y1, y0, 0.5), 1.03], [y0 + 0.02, 1], [y0, 0.85]]) {
    pack.push({ pts: ringY(y, 0, pz, S.voxel ? boxRing(pw * g, pd * g, pd * g) : ring2(S.far ? 6 : 12, pw * g, pd * g, pd * g, 3.2)), sk: [B.chest, B.chest, 0] })
  }
  A.loft(pack, PART.pack, PIECE.pack, { cap0: true, cap1: true })
  if (!S.far && !S.voxel) for (const s of [0, 1]) {
    const x = SIDE[s] * 0.085 * F.k.wide, rows = []
    const top = torsoAt(F, P, style, 0.86), mid = torsoAt(F, P, style, 0.62), low = torsoAt(F, P, style, 0.42)
    const path = [[x, y1 - 0.03, pz + pd * 0.6], [x, top.y + 0.01, top.cz - top.rzB * 0.6], [x * 1.05, top.y + 0.025, top.cz + 0.01], [x, mid.y, mid.cz + mid.rzF + 0.006], [x * 1.2, low.y, low.cz + low.rzF * 0.9 + 0.006]]
    for (let i = 0; i < path.length; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]
      const D = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      rows.push({ pts: ringAt(path[i], D, [1, 0, 0], ring2(6, 0.006, 0.016, 0.016)), sk: torsoSkin(F, path[i][1]) })
    }
    A.loft(rows, PART.belt, PIECE.pack, { cap0: true, cap1: true })
  }
}

// ---------- лохмотья зомби ----------
// Рваный край формой (Дима 01.12): бахрома с зубцами по краю рукава (футболка 0,34, рубашка 0,97), штанины (шорты 0,42,
// брюки 1) и подола рубашки. Куски RAG_LIMB / RAG_HEM: шейдер показывает только у зомби (рваная одежда) и только тот
// край, где у человека кончается ткань (look3d-human-mat.js), остальное сворачивает. Доля u — на 0,1 в сторону ткани
// от края: цвет берётся тканью; край, к которому кусок привязан, шейдер получает обратно (u ± 0,1).
export const RAG_LIMB = 30, RAG_HEM = 31
const tooth = (j) => 0.35 + 0.65 * ((j * 7919) % 5) / 4 * (j % 2 ? 0.45 : 1)
function fringe(A, ring0, ring1, D, sk, part, u, piece) {
  const deep = ring1.map((p, j) => add3(p, D, ring1.depth * tooth(j)))
  A.loft([{ pts: ring0, sk, u }, { pts: deep, sk: typeof sk === 'function' ? sk : sk, u }], part, piece)
}
function rags(A, F, P, S) {
  const kd = (F.upperArm + F.foreArm) / REF.arm
  for (const s of [0, 1]) {
    const D = armDir(F, s), sh = [SIDE[s] * F.shX, F.shY, -0.015]
    for (const ua of [0.34, 0.97]) {
      const d = ua * REF.arm, i = ARMS.findIndex((r) => r[0] >= d), r0 = ARMS[Math.max(0, i - 1)], r1 = ARMS[Math.max(0, i)]
      const t = r1[0] > r0[0] ? (d - r0[0]) / (r1[0] - r0[0]) : 0, rx = lerp(r0[1], r1[1], t), rz = lerp(r0[2], r1[2], t)
      const k = F.k.limb * (P.fem ? 0.86 : 1) * (P.fat ? 1.12 + 0.2 * (d < 0.3 ? 1 : 0) : 1)
      const c = add3(sh, D, d * kd), g = 1.1, w = 0.004
      const ring0 = ringAt(c, D, Z, ring2(S.nA, rx * k * g + w, rz * k * g + w, rz * k * g + w)), ring1 = ringAt(c, D, Z, ring2(S.nA, rx * k * 1.32 + w, rz * k * 1.32 + w, rz * k * 1.32 + w))
      ring1.depth = 0.085 * kd
      fringe(A, ring0, ring1, D, armSkin(d + 0.01, s), PART.arm, ua - 0.1, RAG_LIMB)
    }
  }
  for (const s of [0, 1]) {
    const cx = SIDE[s] * F.hipX
    for (const ul of [0.42, 1]) {
      const yr = REF.hip - ul * (REF.hip - REF.ankle) + (ul === 1 ? 0.03 : 0), T = P.fem ? LEGS.f : LEGS.m
      const i = T.findIndex((r) => r[0] <= yr), r0 = T[Math.max(0, i - 1)], r1 = T[Math.max(0, i)]
      const t = r0[0] > r1[0] ? (r0[0] - yr) / (r0[0] - r1[0]) : 0, rx = lerp(r0[1], r1[1], t), rf = lerp(r0[2], r1[2], t), rb = lerp(r0[3], r1[3], t)
      const k = F.k.limb * (P.fat ? 1.12 + 0.3 * smooth(0.45, 0.85, yr) : 1), y = legY(F, yr), w = 0.005
      const ring0 = ringY(y, cx, 0, ring2(S.nL, rx * k * 1.1 + w, rf * k * 1.1 + w, rb * k * 1.1 + w)), ring1 = ringY(y, cx, 0, ring2(S.nL, rx * k * 1.3 + w, rf * k * 1.3 + w, rb * k * 1.3 + w))
      ring1.depth = (ul === 1 ? 0.05 : 0.1) * F.k.legs
      fringe(A, ring0, ring1, [0, -1, 0], legSkin(yr - 0.01, s), PART.leg, ul - 0.1, RAG_LIMB)
    }
  }
  // подол рубашки: зубцы вниз по бёдрам
  const r = torsoAt(F, P, S.style, 0.245), n = S.nT
  const ring0 = ringY(r.y, 0, r.cz, ring2(n, r.rx * 1.06 + 0.005, r.rzF * 1.08 + 0.005, r.rzB * 1.06 + 0.005, r.ex)), ring1 = ringY(r.y, 0, r.cz, ring2(n, r.rx * 1.2 + 0.006, r.rzF * 1.22 + 0.006, r.rzB * 1.2 + 0.006, r.ex))
  ring1.depth = 0.12 * F.k.torso
  fringe(A, ring0, ring1, [0, -1, 0], torsoSkin(F, r.y), PART.torso, 0.34, RAG_HEM)
}

// ---------- сборка ----------
const LOD = [
  { nT: 16, nL: 12, nA: 10, nH: 8, nHd: 18, nS: 10 },
  { nT: 8, nL: 6, nA: 6, nH: 4, nHd: 8, nS: 6, far: true },
]
// kind: тело вида (look3d-human-kinds.js BODY_OF): human (люди и зомби), brute, alien — то же тело в пропорциях вида
// и свои куски (look3d-human-monster-body.js), robot и blob — свои тела (look3d-human-robot-body.js, monster-body).
function build(style, lod, P, kind = 'human') {
  // зверь на четырёх ногах: свой скелет и тело (look3d-beast-*.js)
  if (isBeast(kind)) { const A = new Acc(), st = humanStyle(style); beastBody(A, beastFrame(st, kind), P, { ...LOD[lod], style: st, voxel: st === 'voxel', neon: st === 'neon', kind }); return A }
  const F = frameOf(style, kind)
  const S = { ...LOD[lod], style: F.style, voxel: F.style === 'voxel', neon: F.style === 'neon', kind: F.kind }
  const A = new Acc()
  if (F.kind === 'robot') { robotBody(A, F, P, S); return A }
  if (F.kind === 'blob') { blobBody(A, F, P, S); return A }
  torso(A, F, P, S); legs(A, F, P, S); arms(A, F, P, S); feet(A, F, P, S)
  if (F.kind === 'alien') { alienHead(A, F, P, S); monsterParts(A, F, P, S); return A }
  head(A, F, P, S)
  if (F.kind === 'brute') monsterFace(A, F, P, S); else face(A, F, P, S)
  hair(A, F, P, S); headgear(A, F, P, S); clothes(A, F, P, S)
  if (F.kind === 'human' && !S.far) rags(A, F, P, S)
  if (F.kind === 'brute') monsterParts(A, F, P, S)
  return A
}

const cache = new Map()
// Геометрия стиля, ступени и тела вида: общая для всех этого стиля и вида (кэш). Атрибуты: position, normal, hFem, hFat,
// hSkin, hInfo, glow.
export function humanGeometry(style, lod = 0, kind = 'human') {
  const st = humanStyle(style), bk = isBeast(kind) ? kind : bodyKind(kind), key = st + lod + bk
  if (cache.has(key)) return cache.get(key)
  const base = build(st, lod, { fem: 0, fat: 0 }, bk), fem = build(st, lod, { fem: 1, fat: 0 }, bk), fat = build(st, lod, { fem: 0, fat: 1 }, bk)
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(base.pos)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(base.idx)
  g.computeVertexNormals()
  const delta = (v) => { const d = new Float32Array(pos.length); for (let i = 0; i < d.length; i++) d[i] = v.pos[i] - pos[i]; return d }
  g.setAttribute('hFem', new THREE.BufferAttribute(delta(fem), 3))
  g.setAttribute('hFat', new THREE.BufferAttribute(delta(fat), 3))
  g.setAttribute('hSkin', new THREE.BufferAttribute(new Float32Array(base.skin), 4))
  g.setAttribute('hInfo', new THREE.BufferAttribute(new Float32Array(base.info), 2))
  const glow = new THREE.BufferAttribute(new Float32Array(base.glow), 1)
  g.setAttribute('glow', glow)
  g.setAttribute('hGlow', glow)
  const F = isBeast(bk) ? beastFrame(st, bk) : frameOf(st, bk)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, F.height / 2, 0), F.height)
  g.userData = { style: st, lod, kind: bk, frame: F, verts: pos.length / 3, tris: base.idx.length / 3 }
  cache.set(key, g)
  return g
}
// Для тестов: сырые массивы трёх морфов одной ступени (топология обязана совпасть).
export function humanBuild(style, lod, P, kind = 'human') { return build(humanStyle(style), lod, P, isBeast(kind) ? kind : bodyKind(kind)) }
// Для тел монстров (look3d-human-monster-body.js, look3d-human-robot-body.js).
export { Acc, blob, ringAt, ringY, boxRing, torsoAt, torsoSkin, armDir, headSurfZ, FRONT, norm3, add3, cross }
