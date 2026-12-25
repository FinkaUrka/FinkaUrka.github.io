/*
 * look3d-human-ragdoll.js: рэгдолл людей (look3d-human.js) — тело из 17 точек суставов, связанных жёсткими отрезками
 * и пределами суставов, шаги динамики по позициям (PBD) мелкими подшагами, земля с трением, сон, когда тело улеглось.
 * Перенос из ragdoll.js slop-newyork (Copyright Mr.doob, MIT License; автор разрешил Диме лично): те же точки, массы,
 * отрезки и пределы; без машин, домов и мышечного тонуса (дёшево: только для ближних, остальным падение кодом).
 *
 *   const R = makeRagdoll(points, scale, { vx, vy, vz }, { stiff })   // points: Float64Array(17*3) мировые точки суставов;
 *                                                         // stiff: сколько секунд тело держит форму (0 — сразу мягкое: оседает)
 *   stepRagdoll(R, dt, groundY)                            // groundY: число или (x, z) => высота земли
 *   R.x — точки, R.sleep — улёгся
 * Без DOM: тесты гоняют под node.
 */

export const RP = {
  HIP_L: 0, HIP_R: 1, SPINE: 2, NECK: 3, HEAD: 4, SHOULDER_L: 5, SHOULDER_R: 6, ELBOW_L: 7, ELBOW_R: 8,
  WRIST_L: 9, WRIST_R: 10, KNEE_L: 11, KNEE_R: 12, ANKLE_L: 13, ANKLE_R: 14, TOE_L: 15, TOE_R: 16,
}
export const RP_COUNT = 17
const P = RP
// кг (на 75 кг) и м (на рост 1,75 м)
const MASS = [11, 11, 14, 3, 5, 4, 4, 2, 2, 1, 1, 5, 5, 2.5, 2.5, 0.6, 0.6]
const RADIUS = [0.1, 0.1, 0.12, 0.06, 0.1, 0.065, 0.065, 0.045, 0.045, 0.04, 0.04, 0.055, 0.055, 0.045, 0.045, 0.03, 0.03]
// Отрезки, которые держат длину: таз и грудь рамами, голова, руки, ноги, стопы.
export const RIGID = [
  [P.HIP_L, P.HIP_R], [P.HIP_L, P.SPINE], [P.HIP_R, P.SPINE],
  [P.SPINE, P.NECK], [P.SPINE, P.SHOULDER_L], [P.SPINE, P.SHOULDER_R], [P.NECK, P.SHOULDER_L], [P.NECK, P.SHOULDER_R],
  [P.SHOULDER_L, P.SHOULDER_R], [P.NECK, P.HEAD],
  [P.SHOULDER_L, P.ELBOW_L], [P.ELBOW_L, P.WRIST_L], [P.SHOULDER_R, P.ELBOW_R], [P.ELBOW_R, P.WRIST_R],
  [P.HIP_L, P.KNEE_L], [P.KNEE_L, P.ANKLE_L], [P.HIP_R, P.KNEE_R], [P.KNEE_R, P.ANKLE_R],
  [P.ANKLE_L, P.TOE_L], [P.ANKLE_R, P.TOE_R],
]
// Расстояния в пределах [min, max] от стоячей длины: изгиб и скрутка спины, сгиб локтей и колен, голеностоп, голова,
// ноги не проходят друг сквозь друга.
const RANGE = [
  [P.HIP_L, P.SHOULDER_L, 0.8, 1.06], [P.HIP_R, P.SHOULDER_R, 0.8, 1.06],
  [P.HIP_L, P.SHOULDER_R, 0.84, 1.06], [P.HIP_R, P.SHOULDER_L, 0.84, 1.06],
  [P.SHOULDER_L, P.WRIST_L, 0.3, 1], [P.SHOULDER_R, P.WRIST_R, 0.3, 1],
  [P.HIP_L, P.ANKLE_L, 0.42, 1], [P.HIP_R, P.ANKLE_R, 0.42, 1],
  [P.KNEE_L, P.TOE_L, 0.86, 1.1], [P.KNEE_R, P.TOE_R, 0.86, 1.1],
  [P.SPINE, P.HEAD, 0.86, 1.02], [P.SHOULDER_L, P.HEAD, 0.78, 1.15], [P.SHOULDER_R, P.HEAD, 0.78, 1.15],
  [P.KNEE_L, P.KNEE_R, 0.6, 4], [P.ANKLE_L, P.ANKLE_R, 0.5, 6],
]
const GRAVITY = 9.81
const SUBSTEP = 1 / 120
const ITER = 4
const FRICTION = 0.7
const AIR_DAMP = 0.4 // 1/с
const GROUND_DAMP = 6
const SLEEP_SPEED = 0.12
const SLEEP_TIME = 0.6
const MAX_SUB = 6
// Первые доли секунды тело держит форму (колени и спина не складываются сразу): валится «доской», потом обмякает.
const STIFF_TIME = 0.35
const STIFF = [[P.HIP_L, P.ANKLE_L], [P.HIP_R, P.ANKLE_R], [P.HIP_L, P.SHOULDER_L], [P.HIP_R, P.SHOULDER_R], [P.HIP_L, P.NECK], [P.HIP_R, P.NECK], [P.SPINE, P.KNEE_L], [P.SPINE, P.KNEE_R]]

export function makeRagdoll(points, scale = 1, vel = {}, o = {}) {
  const n = RP_COUNT, x = Float64Array.from(points), p = new Float64Array(n * 3), w = new Float64Array(n)
  const vx = vel.vx || 0, vy = vel.vy || 0, vz = vel.vz || 0
  for (let i = 0; i < n; i++) {
    // верх тела получает толчок сильнее (удар приходится в корпус)
    const k = i === P.SPINE || i === P.NECK || i === P.HEAD || (i >= P.SHOULDER_L && i <= P.WRIST_R) ? 1 : i === P.HIP_L || i === P.HIP_R ? 0.45 : 0
    p[i * 3] = x[i * 3] - vx * k * SUBSTEP; p[i * 3 + 1] = x[i * 3 + 1] - vy * k * SUBSTEP; p[i * 3 + 2] = x[i * 3 + 2] - vz * k * SUBSTEP
    w[i] = 1 / MASS[i]
  }
  const rest = (a, b) => Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2])
  const rigid = RIGID.map(([a, b]) => [a, b, rest(a, b)])
  const range = RANGE.map(([a, b, lo, hi]) => { const r = rest(a, b); return [a, b, r * lo, r * hi] })
  const stiff = STIFF.map(([a, b]) => { const r = rest(a, b); return [a, b, r * 0.93, r * 1.02] })
  return { x, p, w, rigid, range, stiff, stiffT: o.stiff !== undefined ? o.stiff : STIFF_TIME, scale, r: RADIUS.map((v) => v * scale), sleep: false, still: 0, acc: 0, t: 0 }
}

function solve(R, a, b, lo, hi) {
  const x = R.x, w = R.w
  const dx = x[b * 3] - x[a * 3], dy = x[b * 3 + 1] - x[a * 3 + 1], dz = x[b * 3 + 2] - x[a * 3 + 2]
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9
  const target = d < lo ? lo : d > hi ? hi : d
  if (target === d) return
  const k = (d - target) / d / (w[a] + w[b])
  x[a * 3] += dx * k * w[a]; x[a * 3 + 1] += dy * k * w[a]; x[a * 3 + 2] += dz * k * w[a]
  x[b * 3] -= dx * k * w[b]; x[b * 3 + 1] -= dy * k * w[b]; x[b * 3 + 2] -= dz * k * w[b]
}

function substep(R, h, ground) {
  const x = R.x, p = R.p, n = RP_COUNT
  for (let i = 0; i < n; i++) {
    const o = i * 3
    const gy = typeof ground === 'function' ? ground(x[o], x[o + 2]) : ground
    const onGround = x[o + 1] - R.r[i] <= gy + 0.002
    const damp = 1 - (onGround ? GROUND_DAMP : AIR_DAMP) * h
    const vx = (x[o] - p[o]) * damp, vy = (x[o + 1] - p[o + 1]) * damp, vz = (x[o + 2] - p[o + 2]) * damp
    p[o] = x[o]; p[o + 1] = x[o + 1]; p[o + 2] = x[o + 2]
    x[o] += vx; x[o + 1] += vy - GRAVITY * h * h; x[o + 2] += vz
  }
  for (let it = 0; it < ITER; it++) {
    for (const [a, b, l] of R.rigid) solve(R, a, b, l, l)
    for (const [a, b, lo, hi] of R.range) solve(R, a, b, lo, hi)
    if (R.t < R.stiffT) for (const [a, b, lo, hi] of R.stiff) solve(R, a, b, lo, hi)
    for (let i = 0; i < n; i++) {
      const o = i * 3
      const gy = (typeof ground === 'function' ? ground(x[o], x[o + 2]) : ground) + R.r[i]
      if (x[o + 1] < gy) {
        x[o + 1] = gy
        // трение: сдвиг вдоль земли за подшаг гасится
        x[o] = p[o] + (x[o] - p[o]) * (1 - FRICTION)
        x[o + 2] = p[o + 2] + (x[o + 2] - p[o + 2]) * (1 - FRICTION)
      }
    }
  }
}

export function stepRagdoll(R, dt, ground = 0) {
  if (R.sleep) return R
  R.acc += Math.min(0.1, dt)
  R.t += dt
  let k = 0
  while (R.acc >= SUBSTEP && k < MAX_SUB) { substep(R, SUBSTEP, ground); R.acc -= SUBSTEP; k++ }
  if (k === MAX_SUB) R.acc = 0
  // сон: все точки почти стоят дольше SLEEP_TIME
  let vmax = 0
  for (let i = 0; i < RP_COUNT * 3; i++) vmax = Math.max(vmax, Math.abs(R.x[i] - R.p[i]) / SUBSTEP)
  R.still = vmax < SLEEP_SPEED * R.scale ? R.still + dt : 0
  if (R.still > SLEEP_TIME || R.t > 6) R.sleep = true
  return R
}
