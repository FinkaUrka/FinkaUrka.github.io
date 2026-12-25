/*
 * look3d-beast-motion.js: движения зверя на четырёх ногах (look3d-beast-skel.js) для толпы look3d-human.js.
 *
 *   const M = makeBeastMotion(F, look)   // F: beastFrame, look: beastLook
 *   M.vT = 2                             // скорость тела, м/с в пространстве тела
 *   actBeast(M, 'attack' | 'bite' | 'leap' | 'swipe' | 'rear' | 'gore' | 'hit' | 'die' | 'revive', { dir })
 *   stepBeast(M, dt) -> M.pose
 * Шаг от скорости одной походкой без переключений: шаг (по очереди, как у собаки), рысь (диагональные пары), галоп
 * (задние, затем передние, с полётом). Лапа на опоре стоит на земле (едет назад со скоростью тела), ноги ставит IK
 * двух костей, плюсна и пясть сгибаются (лапа в полёте подогнута). Корпус качается и гнётся на галопе, высота и наклон
 * крупа и холки — по ногам на опоре; голова держится ровно, оглядывается, у волка в покое пасть приоткрыта.
 * Удары: укус (рывок шеей, пасть открыта и щёлкает), прыжок-атака (присел, прыжок вперёд с вытянутыми лапами,
 * приземление), удар лапой (встаёт на дыбы чуть, лапа сверху вниз), встать на дыбы и ударить двумя лапами (медведь),
 * удар клыками снизу вверх (кабан). Получил удар — корпус и голова дёргаются (пружина), смерть — заваливается на бок.
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { B, SIDE, ARM, LEG, BONE_COUNT, makePose, forward, solveTwoBone, aimBone } from './look3d-human-skel.js'
import { footGround, footMid, feetBase, footBase, footLand } from './look3d-feet.js'

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const frac = (x) => x - Math.floor(x)
const TAU = Math.PI * 2
// Фаза постановки лап [LF, RF, LH, RH]: шаг, рысь, галоп.
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0, 0.5, 0.5, 0], GALLOP = [0.62, 0.52, 0.1, 0]
const wrapLerp = (a, b, t) => { let d = b - a; d -= Math.round(d); return a + d * t }

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qp = new THREE.Quaternion()
const _e = new THREE.Euler(), _m = new THREE.Matrix4()
const _root = new THREE.Vector3(), _tgt = new THREE.Vector3(), _knee = new THREE.Vector3(), _reach = new THREE.Vector3(), _paw = new THREE.Vector3()
const _pole = new THREE.Vector3(), _fwd = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3()
const IDENT = new THREE.Matrix4()

function setE(pose, b, x, y, z) { _q.setFromEuler(_e.set(x, y, z, 'YXZ')).toArray(pose.q, b * 4) }
function mulE(pose, b, x, y, z) { _q.fromArray(pose.q, b * 4).multiply(_q2.setFromEuler(_e.set(x, y, z, 'YXZ'))).toArray(pose.q, b * 4) }
function blendE(pose, b, x, y, z, w) {
  if (w <= 0) return
  _q.fromArray(pose.q, b * 4); _q2.setFromEuler(_e.set(x, y, z, 'YXZ')); _q.slerp(_q2, Math.min(1, w)).toArray(pose.q, b * 4)
}

export function makeBeastMotion(F, look = {}) {
  const g = look.gait || { stride: 1, bounce: 1, look: 0, low: 0, heavy: 0, sway: 0 }
  return {
    F, g, beast: true, kind: F.kind, lam: F.lam, fat: look.fat || 0,
    v: 0, vT: 0, phase: frac((look.seed || 0) * 0.618), t: (g.look || 0) % 50, amp: 0, run: 0, off: WALK.slice(),
    act: null, acts: look.acts || {}, attackN: 0, hitS: { p: 0, pv: 0, r: 0, rv: 0 }, flash: 0, dead: false, fall: null,
    pose: makePose(), world: Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4()),
    dir: 0, dirX: 0, dirZ: 1, turn: 0, tph: 0, crouch: 0, crouchT: 0, hold: '', aimOn: false, aimW: 0, aimYaw: 0, aimPitch: 0, gunW: 0, rec: { p: 0, v: 0 },
    lookYaw: 0, lookT: 0, mouth: 0,
    stepFn: stepBeast, actFn: actBeast,
  }
}

/** Действие зверя (как act людей): вернёт длительность, с. */
export function actBeast(M, kind, o = {}) {
  if (M.dead && kind !== 'revive') return 0
  if (kind === 'revive') { M.dead = false; M.fall = null; M.act = null; M.hitS.p = M.hitS.r = M.hitS.pv = M.hitS.rv = 0; return 0 }
  if (kind === 'hit') {
    const d = o.dir || { x: 0, z: -1 }, k = (o.power || 1) * (1 + 0.5 * (1 - M.amp)), l = Math.hypot(d.x, d.z) || 1
    M.hitS.pv += (d.z / l) * 9 * k; M.hitS.rv += (-d.x / l) * 9 * k; M.flash = 1
    return 0.45
  }
  if (kind === 'die') {
    const d = o.dir || { x: 0, z: -1 }
    M.dead = true; M.act = null; M.flash = 1
    M.fall = { t: 0, side: d.x > 0.2 ? -1 : d.x < -0.2 ? 1 : M.phase > 0.5 ? 1 : -1 }
    return 1.2
  }
  const A = M.acts
  let name = kind === 'attack' || kind === 'slam' ? A[kind] : kind
  if (kind === 'swing' || kind === 'claw' || kind === 'lunge') name = A.attack
  // волк и кошка: каждый третий удар — прыжок
  if (kind === 'attack' && A.leap && M.attackN % 3 === 2) name = 'leap'
  if (!name || !A[name]) name = A.attack
  const dur = (A[name] || 0.6) * (o.speed ? 1 / o.speed : 1)
  M.act = { kind: name, t: 0, dur, hand: M.attackN++ % 2 }
  return dur
}

// ---------- шаг ----------
// Ступени и склон (look3d-feet.js): доля «лапы на разной высоте» 0..1, плавно по времени (на ровном 0 — походка прежняя).
function stepOf(M, dt) {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < 4; i++) for (const h of [footBase(M, i), footLand(M, i)]) { if (h < lo) lo = h; if (h > hi) hi = h }
  const k = smooth(0.02 * M.lam, 0.08 * M.lam, hi - lo)
  return (M.stepK = (M.stepK || 0) + (k - (M.stepK || 0)) * Math.min(1, dt * 5))
}
// Плавно к нужной высоте: не выше нужной больше чем на TOL (нога недотянута), ниже — сколько угодно (нога согнута).
const EASE = 18, EASE_UP = 30, TOL = 0.08
function easeTo(want, prev, dt, lam) {
  return Math.min(prev + (want - prev) * Math.min(1, dt * EASE), want + TOL * lam)
}

function locomotion(M, dt) {
  const F = M.F, g = M.g, pose = M.pose, lam = M.lam, J = F.J
  const v = M.v, amp = smooth(0.02, 0.35, v)
  M.amp = amp
  const rt = smooth(1.3 * lam, 2.1 * lam, v), rg = smooth(3.3 * lam, 4.6 * lam, v)
  M.run = rg
  const beta = lerp(lerp(0.64, 0.45, rt), 0.32, rg)
  // шаг не длиннее, чем дотянутся лапы на опоре (иначе на галопе грудь проседает)
  const reach = Math.min(F.upper + F.fore, F.thigh + F.shin)
  const S = Math.min(reach * 3.4 / Math.max(0.6, beta / 0.32), Math.max(0.6 * lam, lam * (0.9 + 0.42 * v / lam)) * g.stride)
  // поворот на месте: переступает (фаза идёт, лапы почти на месте)
  const turnA = smooth(0.4, 1.6, Math.abs(M.turn)) * (1 - amp)
  M.phase = frac(M.phase + (v / S + turnA * 1.1) * dt)
  for (let i = 0; i < 4; i++) M.off[i] = wrapLerp(wrapLerp(WALK[i], TROT[i], rt), GALLOP[i], rg)
  const ph = M.phase, idle = 1 - amp
  const liftH = lam * lerp(lerp(0.1, 0.13, rt), 0.2, rg) * (1 - 0.3 * g.heavy)
  // корпус: качание вверх-вниз (рысь — дважды за шаг, галоп — полёт), наклон на галопе, крадётся (кошка)
  const breath = Math.sin(M.t * TAU * 0.3)
  const bob = lam * g.bounce * amp * (lerp(0.012 * Math.cos(2 * TAU * ph), 0.022 * Math.cos(2 * TAU * ph), rt) * (1 - rg) + 0.055 * Math.sin(TAU * (ph - 0.15)) * rg)
  const low = lam * (0.06 * g.low * amp * (1 - rg) + 0.12 * M.crouch)
  const flex = 0.16 * rg * Math.sin(TAU * (ph - 0.05)) // спина гнётся на галопе
  const roll = (0.03 + 0.05 * g.sway) * Math.sin(TAU * ph) * amp * (1 - rg)
  // лапы: цели на земле
  const tg = []
  for (let i = 0; i < 4; i++) {
    const front = i < 2, s = i % 2, x0 = SIDE[s] * (front ? F.fx : F.hx), z0 = front ? F.zS : F.zH
    const p = frac(ph - M.off[i])
    let gz, lift = 0, u, stance
    if (p < beta) { u = p / beta; stance = true; gz = (0.5 - u) * beta * S }
    else { u = (p - beta) / (1 - beta); stance = false; gz = -0.5 * beta * S + beta * S * (u - Math.sin(TAU * u) / TAU); lift = liftH * Math.sin(Math.PI * u) ** 1.2 }
    if (turnA > 0.01 && !stance) lift = Math.max(lift * amp, 0.05 * lam * Math.sin(Math.PI * u) * turnA)
    else lift *= amp
    gz *= amp
    const e = 0.5 * beta * S * amp
    const t = { x: x0 + gz * M.dirX * (front ? 1 : 1), z: z0 + gz * M.dirZ, y: lift, stance: stance || amp < 0.05, u, front, i, lx: x0 + e * M.dirX, lz: z0 + e * M.dirZ }
    // земля под лапой (look3d-feet.js): на опоре — под ней, в шаге — дугой к месту, куда лапа встанет
    if (M.gOn || M.gf) { const sw = !t.stance || (turnA > 0.01 && lift > 0); t.y += footGround(M, i, 4, t.x, t.z, sw, sw ? u : 0, t.lx, t.lz, dt) }
    tg.push(t)
  }
  // высота крупа и холки: не выше, чем дотянутся лапы на опоре; на склоне и ступенях — по нижней опорной высоте своих
  // лап без дуги шага (Дима 04.12: тело шло ровно и потом скачком опускалось на ступень)
  if (M.gf) stepOf(M, dt)
  if (!M.gW) M.gW = new Float64Array(4)
  const lowF = M.gf ? Math.min(footBase(M, 0), footBase(M, 1)) : 0, lowH = M.gf ? Math.min(footBase(M, 2), footBase(M, 3)) : 0
  const gF = M.gf ? feetBase(M, 'gbF', lowF, lowF, dt) : 0, gH = M.gf ? feetBase(M, 'gbH', lowH, lowH, dt) : 0
  let yR = F.hpY + bob - low - 0.004 * breath * idle + gH, yF = F.shY + bob * (1 - 0.6 * rg) + lam * 0.04 * rg * Math.sin(TAU * (ph - 0.55)) - low * 1.2 + gF
  // высоты в миг отрыва и прошлого кадра храним в мире (по земле тело переставляют по ступеням), без земли — в осях тела
  const y0 = M.gf ? M.gy0 || 0 : 0, gk = M.gf ? M.gk || 1 : 1
  for (const t of tg) {
    const legL = t.front ? (F.upper + F.fore) * 0.995 : (F.thigh + F.shin) * 0.995
    // пясть (плюсна) под тем же углом, что ставит legsIK: скакательный сустав позади лапы (на опоре в конце шага
    // ещё дальше), до него и тянется нога; на лестнице вниз задняя нога иначе не доставала до ступени
    const end = t.stance ? smooth(0.7, 1, t.u) : 0, ang = t.front ? 0.1 - 0.5 * end : 0.3 + 0.25 * end, len = t.front ? F.pastern : F.meta
    const hy = len * Math.cos(ang), root = t.front ? F.zS : F.zH
    const topAt = (y, z) => y + hy + Math.sqrt(Math.max(0, legL * legL - (z - len * Math.sin(ang) - root) ** 2))
    let y = t.front ? yF : yR
    if (t.stance || amp <= 0.5) {
      y = Math.min(y, topAt(t.y, t.z))
      M.gW[t.i] = y0 + t.y * gk
    } else {
      // лапа в шаге держит корпус плавно (Дима 04.12: круп прыгал на 10–50 см в кадр, когда задняя лапа отрывалась
      // и вставала, и на ровном тоже): после отрыва отпускает по доле шага от высоты в миг отрыва, к постановке тянет
      // заранее по месту, куда встанет
      const top0 = topAt(Math.min(t.y, (M.gW[t.i] - y0) / gk), t.z), top1 = topAt(footLand(M, t.i), t.lz)
      const w0 = 1 - smooth(0, 0.3, t.u), w1 = smooth(0.1, 1, t.u)
      if (y > top0) y -= (y - top0) * w0
      if (y > top1) y -= (y - top1) * w1
    }
    if (t.front) yF = y; else yR = y
  }
  // круп и холка ещё и плавные по времени: остаток скачка расходится на несколько кадров
  // (в прыжке и без земли под телом — нет: тело летит само)
  const mode = M.gf ? (M.gOn ? 1 : 2) : 0
  if (M.yRW !== undefined && mode !== 2 && M.yMode === mode) { yR = easeTo(yR, (M.yRW - y0) / gk, dt, M.lam); yF = easeTo(yF, (M.yFW - y0) / gk, dt, M.lam) }
  M.yRW = y0 + yR * gk; M.yFW = y0 + yF * gk; M.yMode = mode
  const Dl = F.zS - F.zH
  const pitch = Math.asin(Math.max(-0.6, Math.min(0.6, ((yR - F.hpY) - (yF - F.shY)) / Dl)))
  pose.off[0] = 0; pose.off[1] = yR - F.hpY; pose.off[2] = 0
  setE(pose, B.pelvis, pitch - flex * 0.5, 0, roll)
  setE(pose, B.spine, flex * 0.6, 0, -roll * 0.5)
  setE(pose, B.chest, flex * 0.4 + 0.01 * breath * idle, 0, -roll * 0.5)
  // голова: держится ровно, на бегу ниже, оглядывается в покое
  M.lookT -= dt
  if (M.lookT < 0) { M.lookT = 1.5 + frac(Math.sin(M.t * 7.13) * 43758.5) * 3; M.lookYawT = (frac(Math.sin(M.t * 3.7) * 9631.3) - 0.5) * 1.1 }
  M.lookYaw += ((M.lookYawT || 0) * idle - M.lookYaw) * Math.min(1, dt * 2.5)
  const headBob = 0.05 * Math.sin(TAU * 2 * ph) * amp * (1 - rg) + 0.07 * Math.sin(TAU * (ph - 0.3)) * rg
  setE(pose, B.neck, -pitch * 0.7 + 0.18 * rt + 0.12 * rg + headBob + 0.06 * g.low * amp, M.lookYaw, 0)
  // волк в покое дышит открытой пастью
  M.mouth = M.kind === 'wolf' ? (0.07 + 0.04 * Math.sin(M.t * 11)) * idle + 0.12 * rg : 0.05 * rg
  setE(pose, B.head, -0.15 * rt * (1 - rg) - 0.12 * rg, 0, 0)
  // удар: сначала корпус (лапы на опоре останутся на земле), потом IK ног, потом лапы удара поверх
  if (M.act) attackPose(M, M.act, false)
  legsIK(M, tg, dt)
  if (M.act) attackPose(M, M.act, true)
}

// IK ног: корпус посчитан (кости ног без поворота), корни ног в мире тела; запястье и скакательный сустав над лапой.
function legsIK(M, tg, dt = 1 / 60) {
  const F = M.F, pose = M.pose, W = M.world
  for (let i = 0; i < 4; i++) { const bs = i < 2 ? ARM[i] : LEG[i - 2]; for (const b of bs) setE(pose, b, 0, 0, 0) }
  forward(F, pose, IDENT, W)
  // по земле (look3d-feet.js): корпус наклонён, плечи и бёдра ушли от прикидки высоты — если лапа на опоре не
  // достаёт до своей ступени, корпус ниже ровно на нехватку (на лестнице вниз передние ноги иначе висят в воздухе)
  if (M.gf && M.gOn && (Math.abs(footMid(M, 0)) + Math.abs(footMid(M, 1)) + Math.abs(footMid(M, 2)) + Math.abs(footMid(M, 3)) > 0.004)) {
    let drop = 0
    const y0 = M.gy0 || 0, gk = M.gk || 1
    for (let i = 0; i < 4; i++) {
      const t = tg[i]
      const front = t.front, b0 = (front ? ARM[i] : LEG[i - 2])[0], end = t.stance ? smooth(0.7, 1, t.u) : 0
      const ang = front ? 0.1 - 0.5 * end : 0.3 + 0.25 * end, len = front ? F.pastern : F.meta, L = (front ? F.upper + F.fore : F.thigh + F.shin) * 0.995
      _root.setFromMatrixPosition(W[b0])
      // нехватка до лапы в (x, y, z) с весом w; вбок или вдаль ниже не поможет (вес плавно к нулю)
      const needAt = (x, y, z, w) => {
        const dx = x - _root.x, dz = z - len * Math.sin(ang) - _root.z, r = (dx * dx + dz * dz) / (L * L)
        const k = w * (1 - smooth(0.8, 0.95, r))
        if (k <= 0) return
        const need = k * (_root.y - (y + len * Math.cos(ang) + Math.sqrt(Math.max(0, L * L - dx * dx - dz * dz))))
        if (need > drop) drop = need
      }
      if (t.stance) needAt(t.x, t.y, t.z, 1)
      else {
        // лапа в шаге: заранее по месту постановки, после отрыва — плавно от места отрыва (корпус без скачка)
        needAt(t.lx, footLand(M, i), t.lz, smooth(0.1, 1, t.u))
        if (M.gW) needAt(t.x, Math.min(t.y, (M.gW[i] - y0) / gk), t.z, 1 - smooth(0, 0.3, t.u))
      }
    }
    drop = Math.min(drop, 0.25 * M.lam)
    // опускается сразу, поднимается обратно плавно (без скачка корпуса вверх)
    const k = M.stepK || 0, d0 = M.dropS || 0
    M.dropS = k > 1e-4 && drop < d0 ? d0 + (drop - d0) * (1 - k + k * Math.min(1, dt * EASE_UP)) : drop
    if (M.dropS > 1e-4) { pose.off[1] -= M.dropS; forward(F, pose, IDENT, W) }
  } else if (M.dropS) {
    M.dropS = Math.max(0, M.dropS - dt * M.lam)
    if (M.dropS > 1e-4) { pose.off[1] -= M.dropS; forward(F, pose, IDENT, W) }
  }
  for (let i = 0; i < 4; i++) {
    const t = tg[i], front = t.front, [b0, b1, b2] = front ? ARM[i] : LEG[i - 2]
    _root.setFromMatrixPosition(W[b0])
    _qp.setFromRotationMatrix(_m.extractRotation(W[front ? B.chest : B.pelvis]))
    // наклон пясти (плюсны): на опоре почти отвесно, перед отрывом и в полёте подогнута назад
    const end = t.stance ? smooth(0.7, 1, t.u) : 0, sw = t.stance ? 0 : Math.sin(Math.PI * t.u)
    const ang = front ? 0.1 - 0.5 * end - 1.25 * sw * M.amp : 0.3 + 0.25 * end + 0.55 * sw * M.amp
    const len = front ? F.pastern : F.meta
    _paw.set(t.x, t.y, t.z)
    _tgt.set(t.x, t.y + len * Math.cos(ang), t.z - len * Math.sin(ang))
    _pole.set(0, 0, front ? -1 : 1)
    solveTwoBone(_root, _tgt, front ? F.upper : F.thigh, front ? F.fore : F.shin, _pole, _knee, _reach)
    aimBone(_root, _knee, _fwd, _qa)
    aimBone(_knee, _reach, _fwd, _qb)
    _v.copy(_paw).sub(_tgt).add(_reach)
    aimBone(_reach, _v, _fwd, _qc)
    _q.copy(_qp).invert().multiply(_qa).toArray(pose.q, b0 * 4)
    _q.copy(_qa).invert().multiply(_qb).toArray(pose.q, b1 * 4)
    _q.copy(_qb).invert().multiply(_qc).toArray(pose.q, b2 * 4)
  }
}

// ---------- удары ----------
// limbs false: корпус, шея, пасть (до IK, лапы на опоре стоят); true: лапы удара поверх IK.
function attackPose(M, A, limbs) {
  const pose = M.pose, u = A.t / A.dur, lam = M.lam
  const w = smooth(0, 0.1, u) * (1 - smooth(0.82, 1, u))
  if (w <= 0) return
  let mouth = 0
  if (A.kind === 'bite' || A.kind === 'gore') {
    if (limbs) return
    const wind = smooth(0, 0.35, u) * (1 - smooth(0.35, 0.5, u)), go = smooth(0.35, 0.52, u) * (1 - smooth(0.7, 1, u))
    const gore = A.kind === 'gore'
    mulE(pose, B.neck, (-0.3 * wind + 0.5 * go) * w * (gore ? 1.2 : 1) - (gore ? 0.7 * smooth(0.5, 0.62, u) * (1 - smooth(0.75, 0.95, u)) * w : 0), 0, 0)
    mulE(pose, B.chest, (-0.08 * wind + 0.12 * go) * w, 0, 0)
    pose.off[2] += (0.22 * go - 0.06 * wind) * lam * w
    pose.off[1] -= 0.04 * go * lam * w
    mouth = gore ? 0 : 0.6 * smooth(0.08, 0.35, u) * (1 - smooth(0.44, 0.52, u))
  } else if (A.kind === 'leap') {
    const crouch = smooth(0, 0.28, u) * (1 - smooth(0.3, 0.4, u)), air = smooth(0.3, 0.42, u) * (1 - smooth(0.58, 0.7, u)), land = smooth(0.6, 0.7, u) * (1 - smooth(0.75, 0.95, u))
    if (limbs) {
      for (const s of [0, 1]) {
        const [ua, fa, ha] = ARM[s], [th, sh, ft] = LEG[s]
        blendE(pose, ua, -1.25, 0, 0, air * w); blendE(pose, fa, 0.35, 0, 0, air * w); blendE(pose, ha, -0.6, 0, 0, air * w)
        blendE(pose, th, 1.0, 0, 0, air * w); blendE(pose, sh, -0.2, 0, 0, air * w); blendE(pose, ft, 0.9, 0, 0, air * w)
      }
      return
    }
    const k = clamp01((u - 0.3) / 0.32), arc = Math.sin(Math.PI * k) * (u < 0.62 ? 1 : 0)
    pose.off[1] += (-0.16 * crouch + 0.42 * arc - 0.1 * land) * lam * w
    pose.off[2] += (0.95 * smooth(0.3, 0.6, u) * (1 - smooth(0.7, 1, u)) - 0.05 * crouch) * lam * w
    mulE(pose, B.pelvis, (0.18 * crouch - 0.25 * air) * w, 0, 0)
    mulE(pose, B.neck, (-0.25 * air + 0.15 * crouch) * w, 0, 0)
    mouth = 0.55 * smooth(0.25, 0.4, u) * (1 - smooth(0.6, 0.72, u))
  } else if (A.kind === 'swipe') {
    const up = smooth(0, 0.35, u) * (1 - smooth(0.38, 0.55, u)), hit = smooth(0.38, 0.55, u) * (1 - smooth(0.75, 1, u)), rear = smooth(0, 0.3, u) * (1 - smooth(0.6, 0.9, u))
    const [ua, fa, ha] = ARM[A.hand], m = SIDE[A.hand]
    if (limbs) {
      blendE(pose, ua, lerp(-1.9, -0.35, hit) * (up + hit > 0 ? 1 : 0), 0, m * (0.25 * up - 0.35 * hit), (up + hit) * w)
      blendE(pose, fa, lerp(0.5, 0.15, hit), 0, 0, (up + hit) * w)
      blendE(pose, ha, lerp(-1.2, -0.3, hit), 0, 0, (up + hit) * w)
      return
    }
    mulE(pose, B.pelvis, -0.22 * rear * w, 0, 0)
    pose.off[1] += 0.05 * rear * lam * w
    mulE(pose, B.neck, 0.2 * hit * w, -m * 0.25 * up * w, 0)
    pose.off[2] += 0.12 * hit * lam * w
    mouth = 0.5 * smooth(0.1, 0.4, u) * (1 - smooth(0.6, 0.85, u))
  } else if (A.kind === 'rear') {
    const up = smooth(0, 0.42, u) * (1 - smooth(0.5, 0.62, u)), slam = smooth(0.5, 0.62, u) * (1 - smooth(0.8, 1, u))
    if (limbs) { for (const s of [0, 1]) { const [ua, fa] = ARM[s]; blendE(pose, ua, lerp(-1.6, -0.6, slam), 0, SIDE[s] * 0.2, (up + slam) * w); blendE(pose, fa, 0.4, 0, 0, (up + slam) * w) } return }
    mulE(pose, B.pelvis, (-0.95 * up + 0.12 * slam) * w, 0, 0)
    mulE(pose, B.neck, (0.6 * up + 0.3 * slam) * w, 0, 0)
    pose.off[1] += (0.05 * up - 0.06 * slam) * lam * w
    pose.off[2] += 0.15 * slam * lam * w
    mouth = 0.55 * up
  }
  M.mouth = Math.max(M.mouth, mouth * w)
}

// ---------- смерть: подкашиваются ноги, заваливается на бок, отскок, лежит ----------
function fallPose(M) {
  const F = M.F, pose = M.pose, f = M.fall, t = f.t
  const buckle = smooth(0, 0.3, t), k = smooth(0.15, 0.75, t)
  const bounce = t > 0.75 ? Math.sin(Math.min(1, (t - 0.75) / 0.28) * Math.PI) * 0.04 * Math.exp(-(t - 0.75) * 4) : 0
  const lie = F.girth * 1.05 - F.J[B.pelvis * 3 + 1]
  pose.off[0] = 0; pose.off[1] = lerp(-F.hpY * 0.25 * buckle, lie, k) + bounce * F.lam; pose.off[2] = 0
  setE(pose, B.pelvis, 0.05 * buckle, 0, f.side * (Math.PI / 2 - 0.12) * k)
  setE(pose, B.spine, 0.05 * buckle, 0, 0)
  setE(pose, B.chest, -0.04 * k, 0, 0)
  setE(pose, B.neck, 0.35 * buckle - 0.2 * k, 0, -f.side * 0.45 * k)
  setE(pose, B.head, 0.1, 0, 0)
  for (const s of [0, 1]) {
    const [ua, fa, ha] = ARM[s], [th, sh, ft] = LEG[s], low = (s === 0) === (f.side > 0) ? 1 : 0
    setE(pose, ua, -0.2 * buckle - (0.35 + 0.2 * low) * k, 0, SIDE[s] * 0.1 * k)
    setE(pose, fa, 0.4 * buckle + 0.25 * k, 0, 0)
    setE(pose, ha, -0.3 * k, 0, 0)
    setE(pose, th, 0.3 * buckle + (0.35 + 0.15 * low) * k, 0, SIDE[s] * 0.1 * k)
    setE(pose, sh, -0.5 * buckle - 0.3 * k, 0, 0)
    setE(pose, ft, 0.4 * buckle + 0.3 * k, 0, 0)
  }
  M.mouth = 0.25 * k
  setE(pose, B.head, -M.mouth, 0, 0)
}

// ---------- кадр ----------
export function stepBeast(M, dt) {
  dt = Math.min(0.1, Math.max(0, dt))
  M.t += dt
  M.flash = Math.max(0, M.flash - dt / 0.14)
  if (M.dead) { if (M.fall) { M.fall.t = Math.min(1.4, M.fall.t + dt); fallPose(M) } return M.pose }
  M.v += (Math.max(0, M.vT) - M.v) * (1 - Math.exp(-dt / 0.3))
  M.crouch += (M.crouchT - M.crouch) * (1 - Math.exp(-dt / 0.15))
  if (M.act) M.act.t += dt
  locomotion(M, dt)
  if (M.act && M.act.t >= M.act.dur) M.act = null
  // пасть: голова вверх относительно шеи (нижняя челюсть на шее)
  mulE(M.pose, B.head, -M.mouth, 0, 0)
  // пружина удара: корпус и голова дёргаются от удара
  const h = M.hitS
  h.pv += (-90 * h.p - 9 * h.pv) * dt; h.p += h.pv * dt
  h.rv += (-90 * h.r - 9 * h.rv) * dt; h.r += h.rv * dt
  if (Math.abs(h.p) + Math.abs(h.r) > 1e-4) {
    const P = Math.max(-0.5, Math.min(0.5, h.p)), R = Math.max(-0.5, Math.min(0.5, h.r))
    mulE(M.pose, B.chest, P * 0.35, R * 0.3, R * 0.4)
    mulE(M.pose, B.neck, P * 0.6, R * 0.4, 0)
    mulE(M.pose, B.pelvis, 0, 0, R * 0.25)
    M.pose.off[1] -= Math.abs(P) * 0.05 * M.lam
    M.pose.off[2] -= P * 0.06 * M.lam
  }
  return M.pose
}
