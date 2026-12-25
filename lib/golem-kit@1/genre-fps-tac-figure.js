/*
 * genre-fps-tac-figure.js: the fighter of the tactical match (lobby and match): a low-poly soldier body for the people
 * of look3d-human.js (own body 'tac' through makeHumans({ bodies }), the same 17 bones, so walk, run, aim, hit, death
 * and the ragdoll of look3d-human-motion.js fit it as they are).
 *
 *   const H = makeHumans(L, { style: 'real', bodies: TAC_BODIES })      // real proportions in every style of the game
 *   const p = H.add({ ...TAC_PERSON, seed, hold: 'rifle', drive: 'game' })
 *   tacDress(H, p, 'attack' | 'defend', teamColor)                    // the kit of the side, the mark of the team
 *
 * Low-poly parts (prisms with chamfered corners; cloth and skin shaded round, gear flat) bound to the bones, both
 * kits in one geometry: a person shows one of them through the piece mask of look3d-human-mat.js, so the kit changes
 * at the side swap without a new body.
 *   attack: cap with a visor, balaclava and goggles, open chest rig with magazine pouches, tan and olive cloth;
 *   defend: helmet with rails, a headset and goggles up, a plate carrier with pouches and a back pack, grey cloth.
 *   both:   gloves, boots, knee pads, belt, the team colour on both armbands and on the cap or helmet.
 * Colours go to the palette row of the person (PAL of look3d-human-mat.js): jacket = shirt (top), skirt = trousers
 * (bottom), pack = rig and pads, hair = balaclava, cap = cap (accent), iris = goggle lenses or eyes, visor = goggles of
 * the helmet, shell = helmet, horn = team mark, belt = gloves and straps, shoe = boots. LOD 1 (far) drops the face and
 * small pouches. No DOM: tests build the geometry under node.
 */
import * as THREE from 'three'
import { B, frameOf, humanStyle } from './look3d-human-skel.js'
import { PART } from './look3d-human-shape.js'
import { PAL, PAL_AT, PAR_AT, POSE_W } from './look3d-human-mat.js'
import { GUNS, gunName } from './genre-guns.js'
import { UNIT } from './look3d-guns.js'

export const TAC_BODY = 'tac'
// Pieces of the kits (bits of the mask): one geometry, a person shows one kit.
export const KIT_PIECE = { attack: 0, defend: 1 }
export const KIT_MASK = { attack: 1, defend: 2 }
// The person options of a fighter (look3d-human.js add): adult man, the own body, no random pack.
export const TAC_PERSON = { kind: 'soldier', gender: 'm', age: 'adult', build: 'normal', body: TAC_BODY, backpack: false, helmet: false, cap: false, beard: false, hair: 'short' }

// Cloth and gear of a side. mark: the team colour comes from the match. The defence wears neutral grey (not blue: blue
// is the colour of the player's team), lighter than black so a fighter far off is a grey figure, not a dark dot.
export const TAC_KITS = {
  attack: { top: '#8a7d5a', bottom: '#5c5b40', pack: '#2f3328', shoes: '#3b2f24', hair: '#2a2926', accent: '#4a4a34', eye: '#e09a3a', gear: '#3a3c40', shell: '#4a4a34', visor: '#e09a3a' },
  defend: { top: '#45464a', bottom: '#38393c', pack: '#c4bea9', shoes: '#1e1f23', hair: '#3a2a1a', accent: '#d8b25a', eye: '#2a1d14', gear: '#4a4d4b', shell: '#34373a', visor: '#d8b25a' },
}
const SKINS = ['#c99876', '#b9845f', '#d8a888', '#a87252', '#e2b696']

// ---------- small vector helpers ----------
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// Sections (x across, z forward), the first point front right, going round.
// cham: a box section with cut corners; c is the cut (share of the smaller half size).
export function cham(w, dF, dB = dF, c = 0.32) {
  const k = Math.min(w, dF, dB) * c
  return [[w - k, dF], [-w + k, dF], [-w, dF - k], [-w, -dB + k], [-w + k, -dB], [w - k, -dB], [w, -dB + k], [w, dF - k]]
}
export const rect = (w, dF, dB = dF) => [[w, dF], [-w, dF], [-w, -dB], [w, -dB]]
// The head section: a flat face, round sides, a wider back.
const headSec = (w, dF, dB) => [[w * 0.5, dF], [-w * 0.5, dF], [-w * 0.92, dF * 0.62], [-w, 0], [-w * 0.86, -dB * 0.6], [-w * 0.46, -dB], [w * 0.46, -dB], [w * 0.86, -dB * 0.6], [w, 0], [w * 0.92, dF * 0.62]]
const scaleSec = (s, k, e = 0) => s.map(([x, z]) => [x * k + Math.sign(x) * e, z * k + Math.sign(z) * e])

// Triangles with their own vertices: a face normal (flat: boxes, straps, boots) or, on the sides of a loft, the normal
// of the ring out from its centre (smooth: sleeves, trousers, torso and head read round, not as boxes).
class Flat {
  constructor() { this.pos = []; this.nrm = []; this.skin = []; this.info = [] }
  // one triangle; inside: a point inside the solid (the face turns away from it); ns: vertex normals (else the face's)
  tri(a, b, c, sa, sb, sc, part, piece, inside, ns) {
    let n = cross3(sub3(b, a), sub3(c, a))
    let na = ns && ns[0], nb = ns && ns[1], nc = ns && ns[2]
    if (inside) { const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; if (dot3(n, sub3(m, inside)) < 0) { const t = b; b = c; c = t; const u = sb; sb = sc; sc = u; const q = nb; nb = nc; nc = q; n = [-n[0], -n[1], -n[2]] } }
    const f = norm3(n)
    for (const [p, sk, nn] of [[a, sa, na], [b, sb, nb], [c, sc, nc]]) { const v = nn || f; this.pos.push(p[0], p[1], p[2]); this.nrm.push(v[0], v[1], v[2]); this.skin.push(sk[0], sk[1], sk[2], part); this.info.push(0, piece) }
  }
  // rings: [{ pts: [[x, y, z]...], sk: [a, b, w], c: centre }], side faces between rings, caps at both ends;
  // o.flat: face normals on the sides too
  loft(rings, part, piece, o = {}) {
    const n = rings[0].pts.length
    // the side normal of point j of ring r: out from the centre, across the axis of the loft there
    const rn = (r, i, j) => {
      const a = rings[Math.max(0, i - 1)].c, b = rings[Math.min(rings.length - 1, i + 1)].c, ax = norm3(sub3(b, a)), d = sub3(r.pts[j], r.c)
      return norm3(add3(d, ax, -dot3(d, ax)))
    }
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1], mid = lerp3(r0.c, r1.c, 0.5)
      for (let j = 0; j < n; j++) {
        const j1 = (j + 1) % n, a = r0.pts[j], b = r0.pts[j1], c = r1.pts[j1], d = r1.pts[j]
        const N = o.flat ? null : [rn(r0, i, j), rn(r0, i, j1), rn(r1, i + 1, j1), rn(r1, i + 1, j)]
        this.tri(a, b, c, r0.sk, r0.sk, r1.sk, part, piece, mid, N && [N[0], N[1], N[2]])
        this.tri(a, c, d, r0.sk, r1.sk, r1.sk, part, piece, mid, N && [N[0], N[2], N[3]])
      }
    }
    const cap = (r, other, tip) => {
      const c = tip || r.c, inside = lerp3(r.c, other.c, 0.5)
      for (let j = 0; j < n; j++) this.tri(c, r.pts[j], r.pts[(j + 1) % n], r.sk, r.sk, r.sk, part, piece, tip ? r.c : inside)
    }
    if (o.cap0 !== false) cap(rings[0], rings[1], o.tip0)
    if (o.cap1 !== false) cap(rings[rings.length - 1], rings[rings.length - 2], o.tip1)
  }
}

// A ring of section sec at centre c, axis D (rows go along it), front hint W.
function ring(c, D, W, sec, sk) {
  const d = norm3(D), f0 = sub3(W, [d[0] * dot3(W, d), d[1] * dot3(W, d), d[2] * dot3(W, d)])
  const Z = norm3(dot3(f0, f0) > 1e-8 ? f0 : [0, 0, 1]), X = norm3(cross3(Z, d))
  // X: +x of the body side for a downward axis; flip so the section x always points to body +X where it can
  const sx = X[0] < -1e-6 ? -1 : 1
  return { c, sk, pts: sec.map(([x, z]) => [c[0] + X[0] * x * sx + Z[0] * z, c[1] + X[1] * x * sx + Z[1] * z, c[2] + X[2] * x * sx + Z[2] * z]) }
}
const UP = [0, 1, 0], FWD = [0, 0, 1]

// A prism from a to b (sections sa, sb), each end with its bones.
function prism(A, a, b, sa, sb, ka, kb, part, piece, W = FWD, o) {
  const D = sub3(b, a)
  A.loft([ring(a, D, W, sa, ka), ring(b, D, W, sb, kb)], part, piece, o)
}
const FLAT = { flat: true }
// A box centred at c (half sizes h: x, y, z), turned by rx around x (radians), one bone set.
function box(A, c, h, sk, part, piece, o = {}) {
  const rx = o.rx || 0, cs = Math.cos(rx), sn = Math.sin(rx)
  const D = [0, cs, sn], W = [0, -sn, cs]
  const sec = o.cut === false ? rect(h[0], h[2]) : cham(h[0], h[2], h[2], o.cut || 0.3)
  prism(A, add3(c, D, -h[1]), add3(c, D, h[1]), sec, o.top ? scaleSec(sec, o.top) : sec, sk, sk, part, piece, W, FLAT)
}
// A box along a line from a to b (thin straps and bands).
function strap(A, a, b, w, d, sk, part, piece, W = FWD) { prism(A, a, b, rect(w, d), rect(w, d), sk, sk, part, piece, W, FLAT) }

const J = (F, b) => [F.J[b * 3], F.J[b * 3 + 1], F.J[b * 3 + 2]]
const one = (b) => [b, b, 0]

// ---------- the body ----------
function torso(A, F, far) {
  const s = F.height / 1.75, y = (v) => v * s, P = B.pelvis, Sp = B.spine, C = B.chest
  const sec = (w, dF, dB) => (far ? rect(w * s, dF * s, dB * s) : cham(w * s, dF * s, dB * s, 0.38))
  const r = (yy, w, dF, dB, sk, cz = 0) => ring([0, y(yy), cz * s], UP, FWD, sec(w, dF, dB), sk)
  // trousers: crotch to the belt
  A.loft([r(0.83, 0.13, 0.08, 0.095, one(P)), r(0.93, 0.158, 0.095, 0.112, one(P)), r(1.02, 0.15, 0.094, 0.1, [P, Sp, 0.3])], PART.skirt, -1)
  // shirt: belt to the neck, shoulders wider than the hips
  A.loft([r(0.99, 0.146, 0.09, 0.096, [P, Sp, 0.5]), r(1.12, 0.148, 0.094, 0.094, one(Sp)), r(1.25, 0.2, 0.11, 0.102, [Sp, C, 0.5], -0.004),
    r(1.37, 0.246, 0.116, 0.1, one(C), -0.008), r(1.45, 0.205, 0.088, 0.086, one(C), -0.012), r(1.49, 0.075, 0.055, 0.055, one(C), -0.014)], PART.jacket, -1)
  // shoulders (deltoids) over the arm joints
  for (const sd of [1, -1]) box(A, [sd * 0.176 * s, y(1.405), -0.012 * s], [0.07 * s, 0.07 * s, 0.07 * s], [C, sd > 0 ? B.upperArmL : B.upperArmR, 0.55], PART.jacket, -1)
  // belt and buckle
  A.loft([r(0.985, 0.159, 0.1, 0.112, one(P)), r(1.035, 0.157, 0.099, 0.109, [P, Sp, 0.3])], PART.belt, -1)
  if (!far) box(A, [0, y(1.01), 0.104 * s], [0.026 * s, 0.018 * s, 0.006 * s], one(P), PART.gear, -1)
  // neck (skin), under the balaclava of the attack
  prism(A, [0, y(1.45), -0.012 * s], [0, y(1.61), -0.004 * s], cham(0.05 * s, 0.05 * s), cham(0.048 * s, 0.05 * s), [C, B.neck, 0.6], [B.neck, B.head, 0.5], PART.skin, -1)
}

// Head rings: [y, w, dF, dB, cz] for a 1,75 m man (head centre z ≈ 0,012).
const HEAD = [[1.536, 0.034, 0.028, 0.03, 0.068], [1.562, 0.058, 0.058, 0.055, 0.032], [1.592, 0.066, 0.085, 0.075, 0.014],
  [1.627, 0.074, 0.093, 0.09, 0.01], [1.666, 0.076, 0.095, 0.097, 0.008], [1.702, 0.071, 0.086, 0.095, 0.002], [1.736, 0.05, 0.056, 0.07, -0.004]]
function headRings(F, k = 1, e = 0, from = 0, to = HEAD.length) {
  const s = F.height / 1.75, sk = one(B.head)
  return HEAD.slice(from, to).map(([yy, w, dF, dB, cz]) => ring([0, yy * s, cz * s], UP, FWD, scaleSec(headSec(w * s, dF * s, dB * s), k, e * s), sk))
}
function head(A, F, far) {
  const s = F.height / 1.75, H = one(B.head), y = (v) => v * s
  A.loft(headRings(F), PART.head, -1, { tip1: [0, y(1.752), -0.006 * s] })
  if (far) return
  const D = KIT_PIECE.defend
  // nose (a wedge), brow ridge, eyes, mouth, ears: the face of the defence (the balaclava hides them in the attack)
  box(A, [0, y(1.624), 0.1 * s], [0.011 * s, 0.022 * s, 0.011 * s], H, PART.skin, D, { rx: 0.32, top: 0.7 })
  box(A, [0, y(1.668), 0.094 * s], [0.06 * s, 0.008 * s, 0.01 * s], H, PART.brow, D)
  for (const sd of [1, -1]) box(A, [sd * 0.031 * s, y(1.646), 0.09 * s], [0.012 * s, 0.006 * s, 0.004 * s], H, PART.iris, D)
  box(A, [0, y(1.584), 0.085 * s], [0.022 * s, 0.003 * s, 0.004 * s], H, PART.mouth, D)
  for (const sd of [1, -1]) box(A, [sd * 0.078 * s, y(1.632), 0.004 * s], [0.012 * s, 0.026 * s, 0.018 * s], H, PART.skin, D)
}

function arms(A, F, far) {
  const s = F.height / 1.75
  for (const side of [0, 1]) {
    const sd = side === 0 ? 1 : -1
    const ua = side === 0 ? B.upperArmL : B.upperArmR, fa = side === 0 ? B.foreArmL : B.foreArmR, ha = side === 0 ? B.handL : B.handR
    const S = J(F, ua), E = J(F, fa), Wr = J(F, ha), D1 = norm3(sub3(E, S)), D2 = norm3(sub3(Wr, E))
    const sec = (w, d) => (far ? rect(w * s, d * s) : cham(w * s, d * s, d * s, 0.36))
    // sleeves: upper arm and forearm meet at the elbow on both bones (no gap when it bends); the upper arm full at the
    // biceps, the forearm thick by the elbow
    const S0 = add3(S, D1, -0.03 * s), E1 = add3(E, D1, 0.012 * s)
    A.loft([ring(S0, D1, FWD, sec(0.064, 0.062), [B.chest, ua, 0.75]), ring(lerp3(S0, E1, 0.45), D1, FWD, sec(0.063, 0.062), one(ua)),
      ring(E1, D1, FWD, sec(0.052, 0.053), [ua, fa, 0.5])], PART.jacket, -1)
    const E0 = add3(E, D2, -0.012 * s), W0 = add3(Wr, D2, -0.02 * s)
    A.loft([ring(E0, D2, FWD, sec(0.052, 0.053), [ua, fa, 0.5]), ring(lerp3(E0, W0, 0.35), D2, FWD, sec(0.053, 0.05), one(fa)),
      ring(W0, D2, FWD, sec(0.036, 0.033), one(fa))], PART.jacket, -1)
    // the team armband a third down the upper arm
    prism(A, lerp3(S, E, 0.16), lerp3(S, E, 0.42), sec(0.073, 0.071), sec(0.07, 0.069), one(ua), one(ua), PART.horn, -1)
    // elbow pad
    if (!far) box(A, add3(E, [0, 0, -0.04 * s]), [0.036 * s, 0.04 * s, 0.018 * s], [ua, fa, 0.5], PART.gear, -1)
    // cuff, then the bare hand: one plain pinkish block, thinner than the cuff, that only touches the gun
    const P0 = add3(Wr, D2, -0.035 * s), P1 = add3(Wr, D2, 0.008 * s), H1 = add3(Wr, D2, 0.06 * s)
    prism(A, P0, P1, sec(0.038, 0.036), sec(0.036, 0.034), [fa, ha, 0.3], one(ha), PART.belt, -1)
    prism(A, P1, H1, sec(0.028, 0.026), sec(0.026, 0.024), one(ha), one(ha), PART.skin, -1)
  }
}

function legs(A, F, far) {
  const s = F.height / 1.75
  for (const side of [0, 1]) {
    const sd = side === 0 ? 1 : -1
    const th = side === 0 ? B.thighL : B.thighR, sh = side === 0 ? B.shinL : B.shinR, ft = side === 0 ? B.footL : B.footR
    const Hp = J(F, th), K = J(F, sh), An = J(F, ft)
    const sec = (w, dF, dB = dF) => (far ? rect(w * s, dF * s, dB * s) : cham(w * s, dF * s, dB * s, 0.36))
    const x = Hp[0] + sd * 0.006 * s
    // thigh and shin meet at the knee on both bones; loose cargo trousers: the thigh full at the top, the calf bulges
    const Kt = [K[0], K[1] - 0.012 * s, 0.02 * s], Kb = [K[0], K[1] + 0.012 * s, 0.02 * s], An0 = [An[0], An[1] + 0.13 * s, -0.016 * s]
    const thighMid = lerp3([x, Hp[1] + 0.04 * s, 0.002 * s], Kt, 0.45), calf = lerp3(Kb, An0, 0.35)
    A.loft([ring([x, Hp[1] + 0.04 * s, 0.002 * s], sub3(Kt, [x, Hp[1], 0]), FWD, sec(0.102, 0.1, 0.104), [B.pelvis, th, 0.82]),
      ring(thighMid, sub3(Kt, [x, Hp[1], 0]), FWD, sec(0.094, 0.094, 0.094), one(th)),
      ring(Kt, sub3(Kt, [x, Hp[1], 0]), FWD, sec(0.073, 0.074, 0.07), [th, sh, 0.5])], PART.skirt, -1)
    A.loft([ring(Kb, sub3(An0, Kb), FWD, sec(0.073, 0.074, 0.072), [th, sh, 0.5]),
      ring(calf, sub3(An0, Kb), FWD, sec(0.074, 0.07, 0.082), one(sh)),
      ring(An0, sub3(An0, Kb), FWD, sec(0.05, 0.05, 0.054), one(sh))], PART.skirt, -1)
    // cargo pocket on the outer thigh
    if (!far) box(A, [x + sd * 0.09 * s, 0.73 * s, 0.006 * s], [0.016 * s, 0.065 * s, 0.05 * s], [th, th, 0], PART.skirt, -1)
    // knee pad: a low cap on the front of the knee, in the gear colour (no square hanging in front of the leg)
    box(A, [K[0], K[1] - 0.008 * s, 0.085 * s], [0.05 * s, 0.054 * s, 0.014 * s], [th, sh, 0.85], PART.gear, -1, { cut: 0.5 })
    // boot: shaft, foot (heel to toe), sole
    prism(A, [An[0], An[1] + 0.15 * s, -0.006 * s], [An[0], An[1] - 0.025 * s, -0.01 * s], sec(0.052, 0.054, 0.056), sec(0.055, 0.06, 0.06), one(sh), [sh, ft, 0.6], PART.shoe, -1)
    const fz = [[-0.078, 0.048, 0.088], [0.03, 0.052, 0.086], [0.13, 0.05, 0.062], [0.205, 0.04, 0.036]]
    A.loft(fz.map(([z, w, h]) => ring([An[0], h * s * 0.5 + 0.012 * s, z * s], FWD, UP, rect(w * s, h * s * 0.5), one(ft))), PART.shoe, -1, FLAT)
    box(A, [An[0], 0.009 * s, 0.062 * s], [0.055 * s, 0.009 * s, 0.148 * s], one(ft), PART.belt, -1, { cut: false })
  }
}

// ---------- kits ----------
function attackKit(A, F, far) {
  const s = F.height / 1.75, P = KIT_PIECE.attack, Hd = one(B.head), C = one(B.chest), y = (v) => v * s
  // balaclava over the whole head, goggles over the eyes with a strap
  A.loft(headRings(F, 1.07, 0.003), PART.hair, P, { tip1: [0, y(1.762), -0.006 * s] })
  prism(A, [0, y(1.47), -0.012 * s], [0, y(1.56), -0.002 * s], cham(0.058 * s, 0.058 * s), cham(0.062 * s, 0.07 * s), [B.chest, B.neck, 0.6], [B.neck, B.head, 0.6], PART.hair, P)
  A.loft([ring([0, y(1.636), 0.006 * s], UP, FWD, scaleSec(headSec(0.08 * s, 0.1 * s, 0.103 * s), 1, 0.004 * s), Hd), ring([0, y(1.66), 0.006 * s], UP, FWD, scaleSec(headSec(0.08 * s, 0.1 * s, 0.103 * s), 1, 0.004 * s), Hd)], PART.belt, P)
  box(A, [0, y(1.648), 0.104 * s], [0.066 * s, 0.021 * s, 0.012 * s], Hd, PART.belt, P)
  for (const sd of [1, -1]) box(A, [sd * 0.031 * s, y(1.649), 0.116 * s], [0.026 * s, 0.016 * s, 0.004 * s], Hd, PART.iris, P, { cut: 0.45 })
  // cap: crown, visor, the team patch on the front
  A.loft([ring([0, y(1.69), 0.004 * s], UP, FWD, headSec(0.084 * s, 0.1 * s, 0.106 * s), Hd), ring([0, y(1.735), 0.002 * s], UP, FWD, headSec(0.076 * s, 0.09 * s, 0.1 * s), Hd), ring([0, y(1.768), -0.004 * s], UP, FWD, headSec(0.046 * s, 0.056 * s, 0.066 * s), Hd)], PART.cap, P, { tip1: [0, y(1.776), -0.004 * s] })
  box(A, [0, y(1.692), 0.152 * s], [0.07 * s, 0.006 * s, 0.058 * s], Hd, PART.cap, P, { rx: 0.18 })
  box(A, [0, y(1.722), 0.099 * s], [0.03 * s, 0.017 * s, 0.006 * s], Hd, PART.horn, P, { rx: -0.25 })
  // chest rig: front panel, three magazine pouches, radio, shoulder straps crossing on the back, waist strap
  box(A, [0, y(1.235), 0.118 * s], [0.13 * s, 0.1 * s, 0.022 * s], C, PART.pack, P)
  for (const x of [-0.072, 0, 0.072]) box(A, [x * s, y(1.205), 0.148 * s], [0.031 * s, 0.056 * s, 0.017 * s], C, PART.pack, P, { top: 1.04 })
  if (!far) box(A, [0.112 * s, y(1.33), 0.132 * s], [0.026 * s, 0.045 * s, 0.017 * s], C, PART.belt, P)
  for (const sd of [1, -1]) {
    strap(A, [sd * 0.095 * s, y(1.33), 0.12 * s], [sd * 0.108 * s, y(1.47), 0.03 * s], 0.022 * s, 0.007 * s, C, PART.pack, P, [sd, 0, 0])
    strap(A, [sd * 0.108 * s, y(1.47), 0.03 * s], [sd * 0.1 * s, y(1.4), -0.105 * s], 0.022 * s, 0.007 * s, C, PART.pack, P, [sd, 0, 0])
    strap(A, [sd * 0.1 * s, y(1.4), -0.105 * s], [-sd * 0.1 * s, y(1.14), -0.104 * s], 0.02 * s, 0.006 * s, C, PART.pack, P, [0, 0, -1])
  }
  A.loft([ring([0, y(1.115), 0], UP, FWD, cham(0.156 * s, 0.103 * s, 0.103 * s, 0.38), one(B.spine)), ring([0, y(1.145), 0], UP, FWD, cham(0.157 * s, 0.104 * s, 0.103 * s, 0.38), one(B.spine))], PART.pack, P)
  // a pistol holster on the right thigh
  if (!far) box(A, [-0.17 * s, y(0.78), 0.01 * s], [0.022 * s, 0.075 * s, 0.045 * s], one(B.thighR), PART.belt, P)
}

function defendKit(A, F, far) {
  const s = F.height / 1.75, P = KIT_PIECE.defend, Hd = one(B.head), C = one(B.chest), y = (v) => v * s
  // helmet: shell, rails, the mount for night vision, goggles up on the front, headset cups, the team stripe
  A.loft([ring([0, y(1.648), 0.002 * s], UP, FWD, headSec(0.094 * s, 0.104 * s, 0.116 * s), Hd), ring([0, y(1.7), 0.002 * s], UP, FWD, headSec(0.096 * s, 0.107 * s, 0.116 * s), Hd),
    ring([0, y(1.745), -0.004 * s], UP, FWD, headSec(0.082 * s, 0.092 * s, 0.104 * s), Hd), ring([0, y(1.775), -0.008 * s], UP, FWD, headSec(0.05 * s, 0.058 * s, 0.07 * s), Hd)], PART.shell, P, { tip1: [0, y(1.784), -0.008 * s] })
  for (const sd of [1, -1]) box(A, [sd * 0.097 * s, y(1.69), -0.004 * s], [0.008 * s, 0.013 * s, 0.062 * s], Hd, PART.gear, P)
  box(A, [0, y(1.712), 0.112 * s], [0.022 * s, 0.024 * s, 0.01 * s], Hd, PART.gear, P)
  box(A, [0, y(1.732), 0.106 * s], [0.07 * s, 0.02 * s, 0.014 * s], Hd, PART.belt, P, { rx: -0.35 })
  for (const sd of [1, -1]) box(A, [sd * 0.031 * s, y(1.735), 0.117 * s], [0.026 * s, 0.015 * s, 0.004 * s], Hd, PART.visor, P, { rx: -0.35, cut: 0.45 })
  for (const sd of [1, -1]) box(A, [sd * 0.088 * s, y(1.63), 0.004 * s], [0.02 * s, 0.036 * s, 0.032 * s], Hd, PART.belt, P)
  box(A, [0, y(1.725), -0.115 * s], [0.04 * s, 0.013 * s, 0.006 * s], Hd, PART.horn, P, { rx: 0.35 })
  // plate carrier: front and back plates, shoulder pads, cummerbund, pouches, admin panel, a water pack on the back
  box(A, [0, y(1.275), 0.128 * s], [0.152 * s, 0.15 * s, 0.03 * s], C, PART.pack, P, { cut: 0.4 })
  box(A, [0, y(1.29), -0.124 * s], [0.152 * s, 0.155 * s, 0.03 * s], C, PART.pack, P, { cut: 0.4 })
  for (const sd of [1, -1]) box(A, [sd * 0.112 * s, y(1.448), 0.0], [0.046 * s, 0.018 * s, 0.13 * s], C, PART.pack, P)
  A.loft([ring([0, y(1.105), 0], UP, FWD, cham(0.163 * s, 0.11 * s, 0.11 * s, 0.38), one(B.spine)), ring([0, y(1.195), 0], UP, FWD, cham(0.17 * s, 0.114 * s, 0.112 * s, 0.38), [B.spine, B.chest, 0.5])], PART.pack, P)
  for (const x of [-0.08, 0, 0.08]) box(A, [x * s, y(1.2), 0.166 * s], [0.034 * s, 0.05 * s, 0.02 * s], C, PART.pack, P, { top: 1.04 })
  if (!far) box(A, [0, y(1.37), 0.164 * s], [0.08 * s, 0.038 * s, 0.012 * s], C, PART.belt, P)
  box(A, [0.02 * s, y(1.3), 0.162 * s], [0.03 * s, 0.018 * s, 0.006 * s], C, PART.horn, P)
  box(A, [0, y(1.25), -0.168 * s], [0.088 * s, 0.11 * s, 0.024 * s], C, PART.pack, P)
  if (!far) box(A, [0.16 * s, y(1.15), 0.06 * s], [0.02 * s, 0.045 * s, 0.03 * s], one(B.spine), PART.belt, P)
}

function build(style, lod) {
  const F = frameOf(humanStyle(style)), far = lod > 0, A = new Flat()
  torso(A, F, far); head(A, F, far); arms(A, F, far); legs(A, F, far)
  attackKit(A, F, far); defendKit(A, F, far)
  return { A, F }
}

const cache = new Map()
/** The body geometry of the fighter for makeHumans({ bodies }): style (the skeleton), lod 0 near or 1 far. */
export function tacBody(style = 'real', lod = 0) {
  const key = humanStyle(style) + lod
  if (cache.has(key)) return cache.get(key)
  const { A, F } = build(style, lod)
  const g = new THREE.BufferGeometry(), n = A.pos.length / 3
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(A.pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(A.nrm), 3))
  const zero = new Float32Array(n * 3)
  g.setAttribute('hFem', new THREE.BufferAttribute(zero, 3))
  g.setAttribute('hFat', new THREE.BufferAttribute(zero, 3))
  g.setAttribute('hSkin', new THREE.BufferAttribute(new Float32Array(A.skin), 4))
  g.setAttribute('hInfo', new THREE.BufferAttribute(new Float32Array(A.info), 2))
  const glow = new THREE.BufferAttribute(new Float32Array(n), 1)
  g.setAttribute('glow', glow)
  g.setAttribute('hGlow', glow)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, F.height / 2, 0), F.height)
  g.userData = { style: F.style, lod, kind: TAC_BODY, frame: F, verts: n, tris: n / 3 }
  cache.set(key, g)
  return g
}
export const TAC_BODIES = { [TAC_BODY]: tacBody }

// ---------- dress: the palette and the kit of one person ----------
const _c = new THREE.Color()
/** The colours of a fighter: kit of the side, team mark, a skin tone by seed. */
export function tacColors(side, mark, seed = 0) {
  const k = TAC_KITS[side === 'defend' ? 'defend' : 'attack']
  return { skin: SKINS[Math.abs(Math.floor(seed)) % SKINS.length], hair: k.hair, top: k.top, bottom: k.bottom, shoes: k.shoes, accent: k.accent, gear: k.gear, eye: k.eye, pack: k.pack, horn: mark || '#d0d0d0', shell: k.shell, glow: k.visor }
}
/** Puts the kit of side and the team colour mark on person p of humans H (look3d-human.js) at once. */
export function tacDress(H, p, side, mark) {
  if (!H || !p || !H.tex || !H.tex.image) return false
  const data = H.tex.image.data, o4 = p.row * POSE_W * 4, c = tacColors(side, mark, p.seed)
  const put = (i, hex) => { _c.set(hex); const k = o4 + (PAL_AT + i) * 4; data[k] = _c.r; data[k + 1] = _c.g; data[k + 2] = _c.b; data[k + 3] = 1 }
  for (const key of Object.keys(PAL)) if (c[key]) put(PAL[key], c[key])
  // goggles of the helmet use the accent of the defence (no cap there); the attack keeps the cap colour in accent
  if (side === 'defend') put(PAL.accent, c.glow)
  const a = o4 + PAR_AT * 4
  data[a] = 0; data[a + 1] = 0
  data[a + 5] = KIT_MASK[side === 'defend' ? 'defend' : 'attack']
  H.tex.needsUpdate = true
  return true
}

// ---------- a library gun in the hands ----------
// Where the hands hold a library gun model (look3d-guns.js view: barrel axis through the origin, the barrel to -z):
// up (m) from the hand on the grip to the barrel axis, fore (m) from the grip to the left hand on the fore-end, foreY
// the height of that hand in the gun axes (under the fore-end), len from the grip to the muzzle.
export function gunHold(name) {
  const d = GUNS.guns[gunName(name)]
  if (!d) return { up: 0.06, fore: 0.25, foreY: -0.01, len: 0.4, pistol: false }
  const up = Math.max(0.03, (d.muzzle[1] - d.grip[1]) * UNIT)
  const len = Math.max(0.1, (d.muzzle[0] - d.grip[0]) * UNIT)
  const pistol = d.hold === 'pistol'
  return { up: up + (pistol ? 0.03 : 0.025), fore: Math.min(0.42, Math.max(0.17, len * 0.6)), foreY: -0.012, len, pistol }
}
const _gm = new THREE.Matrix4(), _gt = new THREE.Matrix4()
const FLIP = new THREE.Matrix4().makeRotationY(Math.PI)
/** World matrix of a library gun view (mesh units k per metre) held by person p: out = hand frame · lift · turn · 1/k. */
export function heldGun(p, hold, k, out = new THREE.Matrix4()) {
  p.gearMatrix(_gm)
  _gt.makeTranslation(0, hold.up, 0)
  return out.copy(_gm).multiply(_gt).multiply(FLIP).multiply(_gt.makeScale(1 / k, 1 / k, 1 / k))
}
/** The left hand of person p on the fore-end of a long gun (look3d-human-arms.js M.fore, M.foreY). */
export function holdFore(p, hold) {
  if (!p || !p.M) return
  p.M.fore = hold && !hold.pistol ? hold.fore : 0
  p.M.foreY = hold && !hold.pistol ? hold.foreY : undefined
}
