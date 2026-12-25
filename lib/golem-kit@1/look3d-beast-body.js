/*
 * look3d-beast-body.js: тело зверя на четырёх ногах (look3d-beast-skel.js) лофтом, как тело людей (look3d-human-body.js):
 * одна сетка на вид, стиль и ступень детализации, вся стая — один вызов отрисовки на ступень.
 *
 * Корпус — кольца от крупа к груди (вес костей таз -> спина -> грудь), брюхо и горло светлее (часть torso: доля u
 * снизу вверх, ниже 0,24 — цвет bottom), шея к голове, голова: череп и морда (кость head), нижняя челюсть и язык на
 * кости шеи (голова поднимается — пасть открывается), глаза, нос, уши; передние ноги (часть arm) и задние (часть leg)
 * с мощными бёдрами, лапы (часть shoe) с когтями или копыта, хвост. Куски по битам BPIECE (look3d-beast-look.js):
 * грива или ёрш, шипы по хребту, клыки кабана, клыки пасти. Морфы: hFat — тяжелее, hFem — поджарее.
 * Без DOM: тесты гоняют под node.
 */
import { B, SIDE, ARM, LEG } from './look3d-human-skel.js'
import { PART, ring2, lerp, smooth, lobe } from './look3d-human-shape.js'
import { blob, ringAt, boxRing, norm3, add3 } from './look3d-human-body.js'
import { BPIECE } from './look3d-beast-look.js'

const one = (b) => [b, b, 0]
const mix = (a, b, x0, x1, x) => { const w = smooth(x0, x1, x); return w <= 0 ? one(a) : w >= 1 ? one(b) : [a, b, w] }
const UP = [0, 1, 0], FWD = [0, 0, 1], DOWN = [0, -1, 0]

// Кольцо: точки вокруг оси (x — поперёк, z — к W), у вокселя квадратное.
const ringOf = (S, n, rx, rUp, rDn, ex = 2) => (S.voxel ? boxRing(rx, rUp, rDn) : ring2(n, rx, rUp, rDn, ex))
// Доля u по высоте кольца: 0 низ, 1 верх (брюхо и горло светлее).
const uUp = (ring, rUp, rDn) => (j) => { const z = ring[j][1]; return 0.5 + 0.5 * (z >= 0 ? z / (rUp || 1) : z / (rDn || 1)) }

// Трубка по точкам (хвост, рог, клык, коготь): радиус r(t), концы закрыты.
function tube(A, pts, rr, part, sk, piece, n, S, o = {}) {
  const rows = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const D = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const W = Math.abs(D[1]) > 0.9 ? FWD : UP
    const t = i / (pts.length - 1), r = typeof rr === 'function' ? rr(t) : rr
    return { pts: ringAt(p, D, W, ringOf(S, n, r, r * (o.flat || 1), r * (o.flat || 1))), sk: typeof sk === 'function' ? sk(t) : sk, u: o.u !== undefined ? o.u : 0.5 }
  })
  A.loft(rows, part, piece, { cap0: true, cap1: true })
}
const curve = (steps, f) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps))

// Вес корпуса по продольной координате z: таз -> спина -> грудь.
function trunkSkin(F, z) {
  const J = F.J, zp = J[B.pelvis * 3 + 2], zs = J[B.spine * 3 + 2], zc = J[B.chest * 3 + 2]
  const m1 = (zp + zs) / 2, m2 = (zs + zc) / 2, w = 0.1 * F.len
  if (z < m1 + w) return mix(B.pelvis, B.spine, m1 - w, m1 + w, z)
  return mix(B.spine, B.chest, m2 - w, m2 + w, z)
}

// ---------- корпус ----------
// Профиль корпуса по доле t (0 — у хвоста, 1 — грудь): верх, полувысоты вверх и вниз, полуширина.
function trunkAt(F, P, t) {
  const D = F.D, fat = P.fat ? 1.18 : P.fem ? 0.9 : 1
  const top = lerp(F.hip, F.wither, smooth(0.15, 0.85, t)) + F.depth * (0.22 * (D.hump || 0) * lobe(t * 6, 0.84 * 6, 0.9) - 0.04 * lobe(t * 6, 0.45 * 6, 1.2))
  const hTab = [[0, 0.32], [0.07, 0.72], [0.2, 0.86], [0.4, 0.9], [0.62, 1], [0.8, 1.06], [0.92, 0.86], [1, 0.42]]
  const wTab = [[0, 0.38], [0.07, 0.78], [0.2, 0.95 * (D.haunch || 1)], [0.4, 0.8], [0.62, 0.95], [0.8, 1], [0.92, 0.84], [1, 0.38]]
  const at = (tab) => { for (let i = 0; i < tab.length - 1; i++) if (t <= tab[i + 1][0]) { const [a, va] = tab[i], [b, vb] = tab[i + 1]; return lerp(va, vb, (t - a) / (b - a)) } return tab[tab.length - 1][1] }
  const hh = F.depth * at(hTab) * (P.fat ? 1.1 : 1), hw = F.girth * at(wTab) * fat
  const tuck = 1 - (1 - D.belly) * lobe(t * 5, 0.36 * 5, 1.1) * (P.fat ? 0.4 : 1)
  return { y: top - hh, up: hh, dn: hh * tuck, w: hw }
}
function trunk(A, F, P, S) {
  const ts = S.far ? [0, 0.12, 0.35, 0.6, 0.82, 1] : [0, 0.04, 0.1, 0.18, 0.28, 0.38, 0.5, 0.62, 0.72, 0.82, 0.9, 0.96, 1]
  const z0 = F.zH - F.depth * 0.55, z1 = F.zS + F.depth * 0.45
  const rows = ts.map((t) => {
    const p = trunkAt(F, P, t), z = lerp(z0, z1, t), ring = ringOf(S, S.nT, p.w, p.up, p.dn, 2.05)
    return { pts: ringAt([0, p.y, z], FWD, UP, ring), sk: trunkSkin(F, z), u: uUp(ring, p.up, p.dn) }
  })
  const e0 = trunkAt(F, P, 0), e1 = trunkAt(F, P, 1)
  A.loft(rows, PART.torso, -1, { cap0: [0, e0.y, z0 - F.depth * 0.14], cap1: [0, e1.y, z1 + F.depth * 0.12] })
  // грива (ёрш): у кабана гребень по хребту, у остальных воротник вокруг шеи
  if (F.kind === 'boar') {
    const rr = (S.far ? [0.45, 0.7, 0.92] : [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.97]).map((t) => {
      const p = trunkAt(F, P, t), z = lerp(z0, z1, t), h = F.depth * 0.32 * (0.4 + 0.6 * smooth(0.4, 0.85, t))
      return { pts: ringAt([0, p.y + p.up - h * 0.25, z], FWD, UP, ringOf(S, S.far ? 4 : 6, p.w * 0.18, h, h * 0.2, 1.4)), sk: trunkSkin(F, z), u: 0.5 }
    })
    A.loft(rr, PART.hair, BPIECE.mane, { cap0: true, cap1: true })
  }
  // шипы по хребту
  if (!S.far) for (const t of [0.3, 0.45, 0.6, 0.75, 0.88]) {
    const p = trunkAt(F, P, t), z = lerp(z0, z1, t), b0 = [0, p.y + p.up * 0.9, z], L = F.depth * 0.55
    tube(A, curve(2, (s) => [0, b0[1] + L * s, b0[2] - L * 0.35 * s]), (s) => F.depth * 0.13 * (1 - s) + 0.002, PART.horn, trunkSkin(F, z), BPIECE.spikes, 6, S)
  }
}

// ---------- шея и голова ----------
function neck(A, F, P, S) {
  const c0 = [0, F.wither - F.depth * 0.65, F.zS - F.depth * 0.1], nb = F.nb, hj = F.hj
  const fat = P.fat ? 1.12 : 1
  const pts = curve(S.far ? 3 : 5, (t) => [0, lerp(lerp(c0[1], nb[1], t), lerp(nb[1], hj[1], t), t), lerp(lerp(c0[2], nb[2], t), lerp(nb[2], hj[2], t), t)])
  const rows = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], Dn = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const t = i / (pts.length - 1)
    const rx = lerp(F.girth * 0.78, F.headR * 0.72, t) * fat, rUp = lerp(F.depth * 0.7, F.headR * 0.72, t) * fat, rDn = lerp(F.depth * 0.85, F.headR * 0.78, t) * fat
    const ring = ringOf(S, S.nT, rx, rUp, rDn, 2.1)
    const sk = t < 0.35 ? mix(B.chest, B.neck, 0.05, 0.35, t) : one(B.neck)
    return { pts: ringAt(p, Dn, UP, ring), sk, u: uUp(ring, rUp, rDn) }
  })
  A.loft(rows, PART.torso, -1, { cap0: true, cap1: true })
  // воротник (грива): у волка и медведя пышный ворот, у кошки — львиная грива вокруг головы
  if (F.kind !== 'boar') {
    const lion = F.kind === 'cat'
    const c = lion ? add3(F.headC, [0, -F.headR * 0.1, -F.headR * 0.55]) : add3(nb, [0, -F.depth * 0.05, F.depth * 0.15])
    const Dn = norm3(lion ? [0, 0.25, 1] : [0, Math.sin(F.neckA), Math.cos(F.neckA)])
    const R = lion ? F.headR * 1.75 : F.depth * 1.02
    const rows2 = (S.far ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((t) => {
      const r = R * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (P.fat ? 1.1 : 1)
      const ring = ringOf(S, S.far ? 8 : 14, r, r * 0.95, r * 1.05, 1.8)
      const pp = add3(c, Dn, (t - 0.5) * (lion ? F.headR * 0.9 : F.neckL * 0.7))
      return { pts: ringAt(pp, Dn, UP, ring.map(([x, z, a]) => { const k = 1 + (S.voxel || S.far ? 0 : 0.12 * Math.sin((a || 0) * 9)); return [x * k, z * k, a] })), sk: lion ? one(B.head) : one(B.neck), u: 0.5 }
    })
    A.loft(rows2, PART.hair, BPIECE.mane, { cap0: true, cap1: true })
  }
}

// Оси головы: перёд морды (чуть вниз), верх, бок.
function headAxes(F) {
  const dip = F.kind === 'boar' ? 0.32 : F.kind === 'bear' ? 0.2 : F.style === 'toon' || F.style === 'clay' ? 0.08 : 0.16
  const Fw = norm3([0, -Math.sin(dip), Math.cos(dip)]), Up = norm3([0, Math.cos(dip), Math.sin(dip)])
  return { Fw, Up, X: [1, 0, 0] }
}
function head(A, F, P, S) {
  const R = F.headR, sn = F.snout, sr = F.snoutR, C = F.headC, { Fw, Up } = headAxes(F)
  const cat = F.kind === 'cat', boar = F.kind === 'boar', toon = S.style === 'toon' || S.style === 'clay'
  const at = (s, y, x = 0) => add3(add3(add3(C, Fw, s), Up, y), [1, 0, 0], x)
  const sk = one(B.head)
  // череп и морда: [s, полуширина, вверх, вниз, сдвиг вниз]
  const cheek = cat ? 1.12 : 1, sx = R * 0.78
  const tab = [
    [-R * 0.92, 0.3 * R, 0.3 * R, 0.3 * R, 0], [-R * 0.6, 0.82 * R, 0.8 * R, 0.78 * R, 0], [-R * 0.1, cheek * R, 0.95 * R, 0.86 * R, 0],
    [R * 0.38, 0.92 * cheek * R, 0.82 * R, 0.8 * R, 0.04 * R], [sx, Math.max(sr * 1.35, 0.62 * R), Math.max(sr * 1.1, 0.52 * R), Math.max(sr * 1.2, 0.6 * R), 0.22 * R],
    [sx + sn * 0.5, sr * 1.08, sr * 0.92, sr * (boar ? 1.05 : 1.1), 0.3 * R + sn * 0.04], [sx + sn * 0.92, sr * (boar ? 1.02 : 0.86), sr * 0.78, sr * 0.88, 0.32 * R + sn * 0.06], [sx + sn, sr * (boar ? 0.95 : 0.5), sr * 0.6, sr * 0.5, 0.33 * R + sn * 0.06],
  ]
  const rows = (S.far ? tab.filter((_, i) => i !== 1 && i !== 6) : tab).map(([s, w, up, dn, dy]) => ({ pts: ringAt(at(s, -dy), Fw, Up, ringOf(S, S.nHd, w, up, dn, 2.1)), sk, u: 0.5 }))
  A.loft(rows, PART.head, -1, { cap0: true, cap1: true })
  const tip = sx + sn, mouthY = -(0.33 * R + sn * 0.06) - sr * 0.45
  // морда светлее (pack), нос
  blob(A, at(sx + sn * 0.55, -(0.3 * R + sn * 0.05) - sr * 0.15), [sr * 1.02, sr * 0.8, sn * 0.5], PART.pack, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 6, X: [1, 0, 0], Y: Up, Z: Fw, box: S.voxel })
  if (boar) blob(A, at(tip, -(0.33 * R + sn * 0.06)), [sr * 0.95, sr * 0.62, sr * 0.2], PART.pack, sk, { n: S.far ? 6 : 10, m: 4, X: [1, 0, 0], Y: Up, Z: Fw, box: S.voxel })
  const nr = sr * (toon ? 0.62 : 0.48) * (boar ? 0.5 : 1)
  blob(A, at(tip + nr * (boar ? 0.6 : 0.1), -(0.33 * R + sn * 0.06) + sr * (boar ? 0 : 0.42)), [nr * (boar ? 1.4 : 1), nr * 0.75, nr * 0.7], PART.belt, sk, { n: 8, m: 5, X: [1, 0, 0], Y: Up, Z: Fw, box: S.voxel })
  // нижняя челюсть на кости шеи, язык и пасть между
  const jaw = [B.neck, B.neck, 0]
  const jr = [sx - R * 0.1, sx + sn * 0.55, sx + sn * 0.95].map((s, i) => ({ pts: ringAt(at(s, mouthY - sr * (0.32 - 0.06 * i)), Fw, Up, ringOf(S, S.far ? 6 : 10, sr * (0.95 - 0.15 * i) * (boar ? 1.05 : 1), sr * 0.3, sr * 0.36, 2)), sk: jaw, u: 0.5 }))
  A.loft(jr, PART.head, -1, { cap0: true, cap1: true })
  blob(A, at(sx + sn * 0.45, mouthY + sr * 0.02), [sr * 0.78, sr * 0.22, sn * 0.5], PART.mouth, [B.neck, B.head, 0.45], { n: S.far ? 6 : 8, m: 4, X: [1, 0, 0], Y: Up, Z: Fw, box: S.voxel })
  if (!S.far) {
    // клыки пасти: верхние на голове, нижние на челюсти
    for (const sd of [1, -1]) {
      const x = sd * sr * 0.55, s = sx + sn * 0.8
      tube(A, curve(2, (t) => add3(at(s, mouthY + sr * 0.18 - sr * 0.55 * t), [x, 0, 0])), (t) => sr * 0.18 * (1 - t) + 0.002, PART.horn, sk, BPIECE.fangs, 5, S)
      tube(A, curve(2, (t) => add3(at(s - sn * 0.12, mouthY - sr * 0.15 + sr * 0.45 * t), [x * 0.85, 0, 0])), (t) => sr * 0.14 * (1 - t) + 0.002, PART.horn, jaw, BPIECE.fangs, 5, S)
    }
  }
  // клыки кабана: из челюсти вверх и назад
  for (const sd of [1, -1]) {
    const b0 = add3(at(sx + sn * 0.6, mouthY - sr * 0.1), [sd * sr * 0.95, 0, 0]), L = sr * 2.1
    tube(A, curve(S.far ? 2 : 4, (t) => add3(add3(b0, Up, L * (0.75 * t)), [sd * L * 0.35 * t, 0, 0]).map((v, i) => v - (i === 2 ? L * 0.35 * t * t : 0))), (t) => sr * 0.26 * (1 - t) + 0.003, PART.horn, jaw, BPIECE.tusks, S.far ? 4 : 6, S)
  }
  eyes(A, F, P, S, at, Fw, Up)
  ears(A, F, P, S, at, Fw, Up)
}

function eyes(A, F, P, S, at, Fw, Up) {
  const R = F.headR, sk = one(B.head), toon = S.style === 'toon' || S.style === 'clay', neon = S.style === 'neon'
  const boar = F.kind === 'boar', bear = F.kind === 'bear'
  const side = boar || bear ? 0.62 : 0.5
  for (const sd of [1, -1]) {
    const x = sd * R * side, base = at(R * (boar ? 0.32 : 0.48), R * 0.36, x)
    const out = norm3(add3(add3(Fw, [sd * (boar ? 1.2 : 0.75), 0, 0]), Up, 0.25))
    const Xe = norm3([out[2], 0, -out[0]]), Ye = norm3([-out[0] * out[1], 1 - out[1] * out[1], -out[2] * out[1]])
    const o = { X: Xe, Y: Ye, Z: out, box: S.voxel }
    if (toon) {
      const k = boar ? 0.7 : 1
      blob(A, add3(base, out, -R * 0.06), [R * 0.27 * k, R * 0.25 * k, R * 0.12], PART.white, sk, { ...o, n: S.far ? 6 : 10, m: S.far ? 4 : 6 })
      blob(A, add3(add3(base, out, R * 0.05), Xe, sd * -R * 0.02), [R * 0.17 * k, R * 0.19 * k, R * 0.06], PART.iris, sk, { ...o, n: S.far ? 6 : 8, m: 4 })
      if (!S.far) blob(A, add3(add3(base, out, R * 0.1), Ye, R * 0.07), [R * 0.05, R * 0.05, R * 0.03], PART.spark, sk, { ...o, n: 6, m: 4, glow: 1 })
      // злые брови: внутренний край ниже (к носу)
      if (!S.far) {
        const tilt = sd * 0.42, bx = add3(add3(base, Ye, R * 0.27 * k), out, R * 0.02)
        blob(A, bx, [R * 0.27 * k, R * 0.06, R * 0.07], PART.brow, sk, { n: 6, m: 4, X: [Math.cos(tilt), Math.sin(tilt), 0], Y: [-Math.sin(tilt), Math.cos(tilt), 0], Z: FWD, box: S.voxel })
      }
    } else {
      blob(A, add3(base, out, -R * 0.03), [R * 0.13, R * 0.1, R * 0.07], neon ? PART.glow : PART.iris, sk, { ...o, n: S.far ? 6 : 8, m: 4, glow: neon ? 1 : 0 })
      if (!S.far && !neon) blob(A, add3(add3(base, out, R * 0.04), Ye, R * 0.03), [R * 0.035, R * 0.035, R * 0.02], PART.spark, sk, { ...o, n: 6, m: 4, glow: 1 })
    }
  }
}

function ears(A, F, P, S, at, Fw, Up) {
  const R = F.headR, E = F.earH, sk = one(B.head), pointy = F.D.ears === 'pointy'
  for (const sd of [1, -1]) {
    const b0 = at(-R * 0.25, R * 0.62, sd * R * (pointy ? 0.5 : 0.62))
    if (pointy) {
      const dir = norm3([sd * 0.35, 1, F.kind === 'boar' ? 0.5 : -0.15])
      const n = S.far ? 4 : 6
      tube(A, curve(S.far ? 2 : 3, (t) => add3(b0, dir, E * t)), (t) => E * 0.42 * (1 - t) + 0.003, PART.skin, sk, -1, n, S, { flat: 0.45 })
      if (!S.far && !S.voxel) tube(A, curve(2, (t) => add3(add3(b0, dir, E * (0.1 + 0.7 * t)), Fw, E * 0.12)), (t) => E * 0.26 * (1 - t) + 0.002, PART.mouth, sk, -1, 5, S, { flat: 0.3 })
    } else {
      blob(A, add3(b0, Up, E * 0.25), [E * 0.75, E * 0.7, E * 0.3], PART.skin, sk, { n: S.far ? 6 : 8, m: S.far ? 4 : 5, X: [1, 0, 0], Y: Up, Z: Fw, box: S.voxel })
      if (!S.far && !S.voxel) blob(A, add3(add3(b0, Up, E * 0.25), Fw, E * 0.16), [E * 0.48, E * 0.45, E * 0.12], PART.mouth, sk, { n: 6, m: 4, X: [1, 0, 0], Y: Up, Z: Fw })
    }
  }
}

// ---------- ноги, лапы, хвост ----------
function legs(A, F, P, S) {
  const fat = P.fat ? 1.12 : P.fem ? 0.92 : 1, L = F.legR * fat, toon = S.style === 'toon' || S.style === 'clay', hoof = F.kind === 'boar'
  for (const s of [0, 1]) {
    // передняя: [y, радиус поперёк, вперёд, назад, сдвиг z]
    const [ua, fa, ha] = ARM[s], x = SIDE[s] * F.fx, z = F.zS
    const front = [
      [F.shY + F.depth * 0.45, 1.35, 1.3, 1.5, -0.02], [F.shY, 1.5, 1.45, 1.7, -0.03], [lerp(F.shY, F.elY, 0.5), 1.35, 1.3, 1.45, -0.01], [F.elY + 0.01, 1.15, 1.1, 1.35, 0],
      [lerp(F.elY, F.wrY, 0.5), 1.05, 1.0, 1.0, 0], [F.wrY + 0.01, 0.92, 0.95, 0.9, 0], [F.pawR * 0.9, 0.85, 0.9, 0.85, 0.005],
    ]
    const skF = (y) => (y > F.shY ? mix(B.chest, ua, F.shY + F.depth * 0.3, F.shY, y) : y > F.elY ? mix(ua, fa, F.elY + 0.04, F.elY - 0.03, y) : mix(fa, ha, F.wrY + 0.03, F.wrY - 0.02, y))
    const fr = (S.far ? front.filter((_, i) => i % 2 === 0 || i === front.length - 1) : front).map(([y, rx, rf, rb, dz]) => {
      const cap = F.girth * 0.42, ring = ringOf(S, S.nL, Math.min(cap, rx * L), Math.min(cap, rf * L), Math.min(cap * 1.1, rb * L))
      return { pts: ringAt([x, y, z + dz], DOWN, FWD, ring), sk: skF(y), u: (F.shY + F.depth * 0.45 - y) / (F.shY + F.depth * 0.45) }
    })
    A.loft(fr, PART.arm, -1, { cap0: true, cap1: true })
    paw(A, F, S, [x, 0, z], ha, toon, hoof)
    // задняя: мощное бедро, колено, голень, скакательный сустав, плюсна
    const [th, sh, ft] = LEG[s], hx = SIDE[s] * F.hx, hz = F.zH, H = F.D.haunch || 1
    const hind = [
      [F.hpY + F.depth * 0.5, 1.4 * H, 1.6 * H, 1.75 * H, 0.0], [F.hpY + 0.01, 1.6 * H, 1.85 * H, 2.0 * H, 0.0], [lerp(F.hpY, F.knY, 0.5), 1.45 * H, 1.6 * H, 1.7 * H, 0.01],
      [F.knY + 0.01, 1.3, 1.3, 1.35, 0.01], [lerp(F.knY, F.hkY, 0.5), 1.05, 1.0, 1.2, 0], [F.hkY + 0.01, 0.9, 0.85, 1.15, -0.005], [F.pawR * 0.9, 0.82, 0.85, 0.85, 0.005],
    ]
    const skH = (y) => (y > F.hpY ? mix(B.pelvis, th, F.hpY + F.depth * 0.35, F.hpY - 0.01, y) : y > F.knY ? mix(th, sh, F.knY + 0.04, F.knY - 0.03, y) : mix(sh, ft, F.hkY + 0.03, F.hkY - 0.02, y))
    const hr = (S.far ? hind.filter((_, i) => i % 2 === 0 || i === hind.length - 1) : hind).map(([y, rx, rf, rb, dz]) => {
      const cap = F.girth * 0.46, ring = ringOf(S, S.nL, Math.min(cap, rx * L), Math.min(cap * 1.1, rf * L), Math.min(cap * 1.2, rb * L))
      return { pts: ringAt([hx, y, hz + dz], DOWN, FWD, ring), sk: skH(y), u: (F.hpY + F.depth * 0.5 - y) / (F.hpY + F.depth * 0.5) }
    })
    A.loft(hr, PART.leg, -1, { cap0: true, cap1: true })
    paw(A, F, S, [hx, 0, hz], ft, toon, hoof)
  }
}
function paw(A, F, S, at, bone, toon, hoof) {
  const r = F.pawR, sk = one(bone)
  blob(A, [at[0], r * 0.5, at[2] + r * 0.3], [r * (hoof ? 0.75 : 0.95), r * 0.55, r * (hoof ? 0.85 : 1.2)], PART.shoe, sk, { n: S.far ? 6 : 10, m: S.far ? 4 : 5, box: S.voxel })
  if (S.far || hoof) return
  // когти: у мульта крупнее
  for (const ox of [-0.5, 0, 0.5]) {
    const b0 = [at[0] + ox * r * 0.8, r * 0.35, at[2] + r * 1.25]
    tube(A, curve(2, (t) => [b0[0], b0[1] - r * 0.3 * t * t, b0[2] + r * (toon ? 0.45 : 0.32) * t]), (t) => r * (toon ? 0.16 : 0.11) * (1 - t) + 0.002, PART.claw, sk, -1, 5, S)
  }
}
function tail(A, F, P, S) {
  const D = F.D, t0 = trunkAt(F, P, 0.06), base = [0, t0.y + t0.up * 0.55, F.zH - F.depth * 0.5]
  const L = D.tail * (S.style === 'toon' || S.style === 'clay' ? 0.85 : 1), up = D.tailUp, cat = F.kind === 'cat', wolf = F.kind === 'wolf'
  const R = D.tailR * (S.style === 'toon' || S.style === 'clay' ? 1.3 : 1)
  // хвост опускается от крупа, у кошки кончик загнут вверх
  const pt = (t) => [0.03 * Math.sin(t * 3) * L, base[1] + Math.sin(up) * L * t + (cat ? 0.35 * L * t * t * t : 0), base[2] - Math.cos(up) * L * t]
  const rr = (t) => R * (wolf ? 0.7 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)) : 1 - 0.45 * t) + 0.004
  const n = S.far ? 5 : 8
  tube(A, curve(S.far ? 3 : 8, (t) => pt(t * 0.82)), (t) => rr(t * 0.82), PART.skin, one(B.pelvis), -1, n, S)
  tube(A, curve(S.far ? 2 : 3, (t) => pt(0.8 + 0.2 * t)), (t) => rr(0.8 + 0.2 * t) * (1 - 0.7 * t * t), PART.hair, one(B.pelvis), -1, n, S)
}

/** Тело зверя в Acc (look3d-human-body.js): S — ступень детализации и стиль, F — beastFrame, P — морфы. */
export function beastBody(A, F, P, S) {
  trunk(A, F, P, S)
  neck(A, F, P, S)
  head(A, F, P, S)
  legs(A, F, P, S)
  tail(A, F, P, S)
}
