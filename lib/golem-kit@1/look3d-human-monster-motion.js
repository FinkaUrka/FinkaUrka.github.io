/*
 * look3d-human-monster-motion.js: движения монстров поверх шага людей (look3d-human-motion.js): поза вида и свои удары.
 *
 *   setupKind(M, look)        // look: monsterLook(...); ставит M.kindPose, M.actPose, M.acts, хромоту
 *   act(M, 'attack')          // у монстра «атака» — приём вида (KIND_ACTS): зомби бросок, чудище удар когтями…
 *
 * Зомби: сутулится, голова набок, руки вытянуты вперёд и чуть вразнобой, кисти свисают, корпус переваливается с ноги
 * на ногу, одну ногу волочит (хромота в шаге), бросок — замах, рывок всем телом вперёд с хваткой обеими руками.
 * Чудище: руки висят шире, плечи и голова вперёд, тяжёлое дыхание; удар когтями наотмашь и удар двумя руками сверху.
 * Пришелец: руки чуть согнуты и приподняты, голова наклоняется «с любопытством»; удар когтями.
 * Робот: без дыхания (в шаге), локти согнуты, голова поворачивается рывками; удар — кулак людей.
 * Слизень: студень колышется, на ходу клонится; удар — бросок всем телом.
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { B, ARM, SIDE } from './look3d-human-skel.js'

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const TAU = Math.PI * 2
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler()
function blendE(pose, b, x, y, z, w) {
  if (w <= 0) return
  _q.fromArray(pose.q, b * 4)
  _q2.setFromEuler(_e.set(x, y, z, 'YXZ'))
  _q.slerp(_q2, Math.min(1, w)).toArray(pose.q, b * 4)
}
function mulE(pose, b, x, y, z) { _q.fromArray(pose.q, b * 4).multiply(_q2.setFromEuler(_e.set(x, y, z, 'YXZ'))).toArray(pose.q, b * 4) }
// Доля бега (как в шаге людей): 0 идёт, 1 бежит.
const runK = (M) => smooth(1.9 * M.lam, 2.8 * M.lam, M.v)

// ---------- позы видов ----------
function zombiePose(M) {
  const pose = M.pose, g = M.g, amp = M.amp, ph = M.phase, t = M.t, r = runK(M)
  const free = 1 - (M.aimW || 0)
  const reach = g.reach || 0.8
  for (const s of [0, 1]) {
    const [ua, fa, ha] = ARM[s]
    const a = s === (g.limpS || 0) ? 0.8 : 1 // одна рука ниже
    const sway = Math.sin(TAU * ph + s * Math.PI) * (0.14 + 0.2 * r) * amp + Math.sin(t * 1.3 + s * 2) * 0.05
    blendE(pose, ua, -(1.15 + 0.4 * reach) * a + sway - 0.25 * r, -SIDE[s] * 0.12, SIDE[s] * (0.1 + 0.1 * r), free)
    blendE(pose, fa, -0.22 - 0.25 * (1 - a) - 0.3 * r, 0, 0, free)
    blendE(pose, ha, 0.45, 0, SIDE[s] * 0.12, free)
  }
  // голова набок и чуть вниз, качается
  mulE(pose, B.head, 0.1 + 0.05 * Math.sin(t * 0.9), 0.1 * Math.sin(t * 0.6), (g.tilt || 0) * 0.9)
  // корпус переваливается с ноги на ногу
  const lurch = (g.lurch || 1) * amp
  mulE(pose, B.chest, 0.04 * Math.sin(TAU * ph * 2) * lurch, 0.1 * Math.sin(TAU * ph) * lurch, 0.16 * Math.sin(TAU * ph) * lurch)
  // присев (за ящиком) выпрямляется: голова остаётся над тазом, в зоне попадания
  mulE(pose, B.spine, 0.05 + 0.15 * r - 0.32 * M.crouch, 0, 0.09 * Math.sin(TAU * ph + 0.6) * lurch)
  // стоя: покачивается
  const idle = 1 - amp
  mulE(pose, B.chest, 0.04 * Math.sin(t * 0.7) * idle, 0, 0.06 * Math.sin(t * 0.45) * idle)
}
function brutePose(M) {
  const pose = M.pose, idle = 1 - M.amp, t = M.t
  for (const s of [0, 1]) {
    const [ua, fa] = ARM[s]
    mulE(pose, ua, 0.06, 0, SIDE[s] * 0.2)
    mulE(pose, fa, -0.18, 0, 0)
  }
  // плечи и голова вперёд, тяжёлое дыхание
  mulE(pose, B.chest, 0.07 + 0.04 * Math.sin(t * 2.2) * idle - 0.3 * M.crouch, 0, 0)
  if (M.crouch > 0.01) mulE(pose, B.spine, -0.2 * M.crouch, 0, 0)
  mulE(pose, B.neck, -0.12, 0, 0)
  mulE(pose, B.head, -0.06, 0, 0)
}
function alienPose(M) {
  const pose = M.pose, t = M.t, free = 1 - (M.aimW || 0)
  for (const s of [0, 1]) {
    const [ua, fa, ha] = ARM[s]
    if (free > 0.5) { mulE(pose, ua, -0.22, 0, SIDE[s] * 0.06); mulE(pose, fa, -0.55, 0, 0); mulE(pose, ha, -0.3, 0, 0) }
  }
  // голова наклоняется «с любопытством»
  mulE(pose, B.head, 0.05 * Math.sin(t * 0.5), 0.15 * Math.sin(t * 0.31), 0.22 * Math.sin(t * 0.43) * (1 - M.amp))
}
function robotPose(M) {
  const pose = M.pose, t = M.t, free = 1 - (M.aimW || 0)
  for (const s of [0, 1]) if (free > 0.5) mulE(pose, ARM[s][1], -0.28, 0, 0)
  // голова поворачивается рывками (ступенями)
  const turn = Math.round(Math.sin(t * 0.35 + M.g.look) * 3) / 3 * 0.35 * (1 - M.amp)
  mulE(pose, B.head, 0, turn, 0)
}
function blobPose(M) {
  const pose = M.pose, t = M.t, amp = M.amp
  // студень колышется: поясница и грудь в противофазе, на ходу клонится вперёд
  mulE(pose, B.spine, 0.06 * Math.sin(t * 5.1) + 0.12 * amp - 0.45 * M.crouch, 0, 0.07 * Math.sin(t * 4.2))
  mulE(pose, B.chest, -0.08 * Math.sin(t * 5.1 + 0.8), 0.05 * Math.sin(t * 3.1), -0.08 * Math.sin(t * 4.2 + 0.7))
}
export const KIND_POSE = { zombie: zombiePose, brute: brutePose, alien: alienPose, robot: robotPose, blob: blobPose }

// ---------- удары видов ----------
// Бросок зомби: замах (присел, руки назад-вверх), рывок всем телом вперёд, хватка обеими руками, голова к добыче.
function lunge(M, A, u, w) {
  const pose = M.pose, wind = smooth(0, 0.3, u) * (1 - smooth(0.3, 0.45, u)), go = smooth(0.3, 0.5, u), grab = smooth(0.5, 0.65, u) * (1 - smooth(0.8, 1, u))
  blendE(pose, B.spine, -0.15 * wind + 0.45 * go, 0, 0, w)
  blendE(pose, B.chest, -0.1 * wind + 0.35 * go, 0, 0, w)
  blendE(pose, B.head, -0.25 * go, 0, 0, w)
  for (const s of [0, 1]) {
    const [ua, fa] = ARM[s]
    blendE(pose, ua, lerp(-0.6 - 1.4 * wind, -1.75, go), -SIDE[s] * 0.35 * grab, SIDE[s] * (0.35 * wind + 0.15), w)
    blendE(pose, fa, -0.3 - 0.6 * grab, 0, 0, w)
  }
  pose.off[2] += (0.32 * go - 0.06 * wind) * M.lam * w
  pose.off[1] -= (0.06 * wind + 0.05 * go) * M.lam * w
}
// Удар когтями наотмашь (рука по очереди): рука вверх и наружу, рывок вниз через корпус.
function claw(M, A, u, w) {
  const pose = M.pose, m = A.hand ? -1 : 1, [ua, fa] = ARM[A.hand ? 0 : 1], [ua2, fa2] = ARM[A.hand ? 1 : 0]
  const wind = smooth(0, 0.35, u) * (1 - smooth(0.35, 0.5, u)), hit = smooth(0.35, 0.55, u)
  blendE(pose, B.chest, 0.1 * hit, m * (-0.4 * wind + 0.55 * hit), 0, w)
  blendE(pose, B.spine, 0.1 * hit, m * (-0.2 * wind + 0.3 * hit), 0, w)
  blendE(pose, ua, lerp(-2.3, -0.7, hit) * (wind + hit > 0 ? 1 : 0), m * 0.7 * hit, -m * (0.7 * wind + 0.15), w)
  blendE(pose, fa, lerp(-1.0, -0.2, hit), 0, 0, w)
  blendE(pose, ua2, -0.4, 0, m * 0.3, w)
  blendE(pose, fa2, -1.2, 0, 0, w)
  pose.off[2] += 0.1 * hit * M.lam * w
}
// Удар двумя руками сверху (чудище, слизень — всем телом): руки над головой, удар вниз, корпус складывается.
function slam(M, A, u, w) {
  const pose = M.pose, up = smooth(0, 0.45, u) * (1 - smooth(0.45, 0.6, u)), down = smooth(0.45, 0.62, u)
  // слизень гнётся мягче (иначе на студне складка), зато сильнее бросается вперёд
  const k = M.kind === 'blob' ? 0.5 : 1
  blendE(pose, B.spine, (-0.2 * up + 0.5 * down) * k, 0, 0, w)
  blendE(pose, B.chest, (-0.25 * up + 0.4 * down) * k, 0, 0, w)
  if (k < 1) pose.off[2] += 0.12 * down * M.lam * w
  for (const s of [0, 1]) {
    const [ua, fa] = ARM[s]
    blendE(pose, ua, lerp(-0.4, -2.9, up) * (1 - down) + -1.0 * down, 0, SIDE[s] * 0.15, w)
    blendE(pose, fa, -0.5 * up - 0.15 * down, 0, 0, w)
  }
  pose.off[1] -= (0.12 * down - 0.03 * up) * M.lam * w
  pose.off[2] += 0.12 * down * M.lam * w
}
const ACTS = { lunge, claw, slam }

// Приём вида: true — нарисован здесь (иначе удар людей).
export function monsterAct(M, A) {
  const f = ACTS[A.kind]
  if (!f) return false
  const u = A.t / A.dur, w = smooth(0, 0.12, u) * (1 - smooth(0.8, 1, u))
  if (w > 0) f(M, A, u, w)
  return true
}

/** Поставить движения вида в состояние движения M (makeMotion). */
export function setupKind(M, look = {}) {
  const kind = look.kind || 'human'
  M.kind = kind
  M.kindPose = KIND_POSE[kind] || null
  M.actPose = monsterAct
  M.acts = look.acts || null
  M.limp = (look.gait && look.gait.limp) || 0
  M.limpS = (look.gait && look.gait.limpS) || 0
  // слизень приседает всем студнем (ноги внутри не видны): таз ниже, как у человека присевшего (зона попадания)
  if (kind === 'blob' && M.F) M.cdrop = 0.36 * M.F.height * 0.95
  return M
}
