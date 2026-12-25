/*
 * look3d-human-arms.js: руки и корпус людей кодом с оружием (look3d-human-motion.js): как держит пистолет, винтовку
 * или дубинку на ходу, прицел (обе руки к цели, корпус и голова поворачиваются к ней, наклон по высоте цели) и отдача
 * выстрела (пружина: руки и плечи подскакивают и возвращаются). Поверх шага и стойки, под ударом и пружиной удара.
 *
 *   M.hold = 'pistol' | 'rifle' | 'club' | ''      // что в правой руке (модель предмета — look3d-human-gear.js)
 *   M.aimOn = true; M.aimYaw, M.aimPitch            // цель в пространстве тела: поворот (+ влево, к +X) и высота, рад
 *   kick(M)                                         // выстрел: отдача
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { B, ARM, SIDE, BONE_COUNT, forward, solveTwoBone, aimBone } from './look3d-human-skel.js'

export const HOLDS = ['pistol', 'rifle', 'club']
// Предмет крупнее у стилей с крупными кистями (мульт, пластилин, воксель): читается издалека.
export const gearScale = (F) => (F && F.style === 'toon' ? 1.2 : F && (F.style === 'clay' || F.style === 'voxel') ? 1.15 : 1)
export const holdOf = (h) => (HOLDS.includes(h) ? h : h === 'gun' || h === 'blaster' || h === 'smg' ? 'pistol' : h === 'shotgun' || h === 'sniper' || h === 'musket' || h === 'crossbow' ? 'rifle' : h === 'bat' || h === 'axe' || h === 'sword' || h === 'knife' || h === 'mace' || h === 'baton' ? 'club' : '')

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler()
function blendE(pose, b, x, y, z, w) {
  if (w <= 0) return
  _q.fromArray(pose.q, b * 4)
  _q2.setFromEuler(_e.set(x, y, z, 'YXZ'))
  _q.slerp(_q2, Math.min(1, w)).toArray(pose.q, b * 4)
}
function mulE(pose, b, x, y, z) { _q.fromArray(pose.q, b * 4).multiply(_q2.setFromEuler(_e.set(x, y, z, 'YXZ'))).toArray(pose.q, b * 4) }

// Позы рук [плечо, предплечье, кисть] x, y, z (YXZ, рад). r — правая (в ней предмет), l — левая.
// carry: на ходу и в стойке; aim: прицел. Левая рука у пистолета и дубинки на ходу своя (мах шага остаётся).
export const ARM_POSES = {
  pistol: {
    carry: { r: [[-0.32, 0.05, -0.08], [-0.42, 0, 0], [-0.1, 0, 0]], l: null },
    aim: { r: [[-1.48, 0.32, 0], [-0.06, 0, 0], [0.02, 0, 0]], l: [[-1.3, -0.62, 0.05], [-0.62, 0, 0], [0, 0, 0]] },
  },
  rifle: {
    carry: { r: [[-0.42, 0.18, -0.12], [-1.12, 0, 0], [-0.05, 0, 0]], l: [[-0.78, -0.58, 0.05], [-1.0, 0, 0], [0, 0, 0]] },
    aim: { r: [[-0.95, 0.42, -0.42], [-0.72, 0, 0], [0.1, 0, 0]], l: [[-1.22, -0.55, 0.1], [-0.48, 0, 0], [0, 0, 0]] },
  },
  club: {
    carry: { r: [[-0.2, 0, -0.06], [-0.55, 0, 0], [-0.25, 0, 0]], l: null },
    aim: { r: [[-0.95, 0.25, -0.1], [-1.1, 0, 0], [0.2, 0, 0]], l: [[-0.7, -0.3, 0.1], [-1.4, 0, 0], [0, 0, 0]] },
  },
}

export function armsInit(M) {
  M.hold = M.hold || ''
  M.aimOn = false; M.aimW = 0; M.aimYaw = 0; M.aimPitch = 0
  M.rec = { p: 0, v: 0 }
}

// Выстрел: пружина отдачи (у винтовки сильнее и в плечо, у пистолета кистью вверх).
export function kick(M, power = 1) {
  if (!M.rec) armsInit(M)
  M.rec.v += (M.hold === 'rifle' ? 7 : 11) * power
}

// Поза рук с предметом и прицел; вес carry — пока не бьёт и не мёртв. Пишет поверх шага (M.pose).
export function armsPose(M, dt) {
  if (!M.rec) armsInit(M)
  const pose = M.pose, k = 1 - Math.exp(-dt / 0.12)
  M.aimW += ((M.aimOn ? 1 : 0) - M.aimW) * k
  const rc = M.rec
  rc.v += (-260 * rc.p - 22 * rc.v) * dt; rc.p += rc.v * dt
  if (Math.abs(rc.p) < 1e-5 && Math.abs(rc.v) < 1e-4) { rc.p = 0; rc.v = 0 }
  const set = ARM_POSES[M.hold]
  const aw = M.aimW
  if (!set && aw < 0.01) return
  const amp = M.amp || 0
  // Прицел: корпус к цели (поясница и грудь), голова доворачивает; высота — плечами.
  const yaw = clamp(M.aimYaw, -1.1, 1.1), pitch = clamp(M.aimPitch, -0.9, 0.9)
  // С винтовкой корпус боком (левое плечо вперёд, рука дотягивается до цевья), голова доворачивает обратно.
  const blade = M.hold === 'rifle' ? -0.18 - 0.22 * aw : 0
  if (aw > 0.01 || blade) {
    mulE(pose, B.spine, 0, yaw * 0.3 * aw + blade * 0.4, 0)
    mulE(pose, B.chest, -pitch * 0.12 * aw, yaw * 0.45 * aw + blade * 0.6, 0)
    mulE(pose, B.head, -pitch * 0.55 * aw, yaw * 0.2 * aw - blade, 0)
  }
  if (!set) return
  const r = rc.p
  for (const side of ['r', 'l']) {
    const s = side === 'r' ? 1 : 0, bones = ARM[s]
    const c = set.carry[side], a = set.aim[side]
    // на ходу левая рука без предмета машет, как шла; с винтовкой обе руки на ней
    const wc = c ? 1 - aw : 0
    if (c) for (let i = 0; i < 3; i++) blendE(pose, bones[i], c[i][0], c[i][1], c[i][2], wc * (i === 0 ? 1 - amp * 0.15 : 1))
    // присел: рука с предметом на колене, а не до земли
    if (c && wc > 0 && M.crouch > 0.01) { mulE(pose, bones[0], -0.5 * M.crouch * wc, 0, 0); mulE(pose, bones[1], -0.7 * M.crouch * wc, 0, 0) }
    // прицел: плечо поднимается на высоту цели и доворачивает остаток поворота (корпус берёт три четверти)
    if (a && aw > 0.01) for (let i = 0; i < 3; i++) blendE(pose, bones[i], a[i][0] - (i === 0 ? pitch : 0), a[i][1] + (i === 0 ? yaw * 0.25 : 0), a[i][2], aw)
  }
  // Отдача: грудь чуть назад (руки и ствол отдачу получают в gunRig).
  if (Math.abs(r) > 1e-4) mulE(pose, B.chest, -clamp(r, -0.5, 0.5) * (M.hold === 'rifle' ? 0.18 : 0.08), 0, 0)
}

// ---------- ствол в двух руках ----------
// Винтовка всегда, пистолет в прицеле: ствол живёт в осях груди (приклад у плеча, пистолет на вытянутых руках),
// обе кисти ставит IK двух костей на рукоять и цевьё. На ударе, в смерти и без прицела у пистолета ствол в кисти.
// M.gunW — доля, M.gunL — матрица ствола в осях кости груди (look3d-human.js рисует по ней предмет).
const _W = Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4())
const _I = new THREE.Matrix4()
const _m = new THREE.Matrix4(), _qc = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qz = new THREE.Quaternion()
const _sh = new THREE.Vector3(), _el = new THREE.Vector3(), _fg = new THREE.Vector3(), _re = new THREE.Vector3(), _pole = new THREE.Vector3(), _fw = new THREE.Vector3()
const _G = new THREE.Vector3(), _D = new THREE.Vector3(), _U = new THREE.Vector3(), _X = new THREE.Vector3(), _t = new THREE.Vector3(), _fd = new THREE.Vector3(), _th = new THREE.Vector3()
const _gp = new THREE.Vector3(), _gq = new THREE.Quaternion(), _gs = new THREE.Vector3(1, 1, 1), _ge = new THREE.Euler(), _cj = new THREE.Vector3()
const ZA = new THREE.Vector3(0, 0, 1)

// Место ствола в осях тела в покое (до поворота груди): хват, наклон (x: + вниз), поворот (y: + влево).
function gunPlace(F, kind, aim, pitch, yaw, out) {
  const k = F.k
  if (kind === 'rifle' && aim > 0.5) return out.set(-0.1 * k.wide, F.shY - 0.1 * k.torso, 0.3 * k.arms, -pitch * 0.88, yaw * 0.25)
  if (kind === 'rifle') return out.set(-0.11 * k.wide, F.shY - 0.3 * k.torso, 0.22 * k.arms, 0.42, 0.38)
  return out.set(-0.04 * k.wide, F.shY - 0.05 * k.torso, 0.47 * k.arms, -pitch * 0.88, yaw * 0.25)
}
const _pl = { x: 0, y: 0, z: 0, p: 0, yw: 0, set(x, y, z, p, yw) { this.x = x; this.y = y; this.z = z; this.p = p; this.yw = yw; return this } }
const _pa = { x: 0, y: 0, z: 0, p: 0, yw: 0, set: _pl.set }

// Рука s к запястью wrist (оси тела), кисть: пальцы fingers, большой палец thumb; доля w.
function reach(M, W, s, wrist, fingers, thumb, poleV, w) {
  const F = M.F, pose = M.pose, [ua, fa, ha] = ARM[s]
  _sh.setFromMatrixPosition(W[ua])
  solveTwoBone(_sh, wrist, F.upperArm, F.foreArm, poleV, _el, _re)
  _qz.setFromAxisAngle(ZA, -SIDE[s] * F.abd)
  _fw.subVectors(_re, _sh)
  aimBone(_sh, _el, _fw, _qa); _qa.multiply(_qz)
  aimBone(_el, _re, thumb, _qf); _qf.multiply(_qz)
  _fd.copy(_re).add(fingers)
  aimBone(_re, _fd, thumb, _qh); _qh.multiply(_qz)
  _qc.setFromRotationMatrix(W[B.chest])
  const put = (b, q, parentQ) => { _q.copy(parentQ).invert().multiply(q); _q2.fromArray(pose.q, b * 4).slerp(_q, w).toArray(pose.q, b * 4) }
  put(ua, _qa, _qc)
  put(fa, _qf, _qa)
  put(ha, _qh, _qf)
}

export function gunRig(M, dt) {
  const kind = M.hold, F = M.F
  const actW = M.act ? 1 - smoothW(M.act) : 1
  const want = M.dead ? 0 : kind === 'rifle' ? 1 : kind === 'pistol' ? M.aimW : 0
  M.gunW = want * actW
  if (M.gunW < 0.01) return
  const pose = M.pose
  forward(F, pose, _I, _W)
  // место ствола: прицел и переноска смешаны по доле прицела, отдача — назад и дулом вверх
  const aw = M.aimW, pitch = clamp(M.aimPitch, -0.9, 0.9), yaw = clamp(M.aimYaw, -1.1, 1.1), rr = clamp(M.rec.p, -0.5, 0.5)
  gunPlace(F, kind, 0, pitch, yaw, _pl); gunPlace(F, kind, 1, pitch, yaw, _pa)
  const l = (a, b) => a + (b - a) * (kind === 'rifle' ? aw : 1)
  _cj.set(F.J[B.chest * 3], F.J[B.chest * 3 + 1], F.J[B.chest * 3 + 2])
  // поворот ствола: на переноске в осях груди, в прицеле — прямо на цель в осях тела (наклон груди не сбивает прицел)
  _gq.setFromEuler(_ge.set(_pl.p - rr * 0.35, _pl.yw, 0, 'YXZ'))
  _qh.setFromEuler(_ge.set(-pitch - rr * 0.35, yaw, 0, 'YXZ'))
  _qc.setFromRotationMatrix(_W[B.chest]).invert()
  _qh.premultiply(_qc)
  _gq.slerp(_qh, kind === 'rifle' ? aw : 1)
  _gp.set(l(_pl.x, _pa.x), l(_pl.y, _pa.y), l(_pl.z, _pa.z)).sub(_cj)
  _D.set(0, 0, 1).applyQuaternion(_gq)
  _gp.addScaledVector(_D, -0.05 * rr)
  if (!M.gunL) M.gunL = new THREE.Matrix4()
  const gs = gearScale(F)
  M.gunL.compose(_gp, _gq, _gs.set(gs, gs, gs))
  // ствол в осях тела: грудь · место
  _m.multiplyMatrices(_W[B.chest], M.gunL)
  _G.setFromMatrixPosition(_m)
  _D.set(0, 0, 1).transformDirection(_m); _U.set(0, 1, 0).transformDirection(_m); _X.crossVectors(_U, _D)
  const gw = M.gunW, hk = F.hand * 0.42
  // правая: пальцы вниз по рукояти и чуть вперёд, большой палец вдоль ствола
  _th.copy(_D)
  _fd.copy(_U).multiplyScalar(-0.8).addScaledVector(_D, 0.35).normalize()
  _t.copy(_G).addScaledVector(_fd, -hk).addScaledVector(_U, kind === 'pistol' ? -0.035 : 0)
  _fg.copy(_fd)
  reach(M, _W, 1, _t, _fg, _th, _pole.set(-0.8, -0.55, -0.25), gw)
  // левая: под цевьём винтовки или снизу на рукояти пистолета
  // M.fore, M.foreY (optional): the fore-end of a longer gun model ahead of the grip and its height (m in gun axes)
  if (kind === 'rifle') {
    _fd.copy(_U).multiplyScalar(0.25).addScaledVector(_D, 0.55).addScaledVector(_X, -0.6).normalize()
    _t.copy(_G).addScaledVector(_D, M.fore > 0 ? M.fore : 0.25).addScaledVector(_U, typeof M.foreY === 'number' ? M.foreY : -0.01).addScaledVector(_fd, -hk)
    _th.copy(_U)
  } else {
    _fd.copy(_U).multiplyScalar(-0.6).addScaledVector(_D, 0.45).addScaledVector(_X, -0.3).normalize()
    _t.copy(_G).addScaledVector(_X, 0.035).addScaledVector(_U, -0.07).addScaledVector(_D, -0.02).addScaledVector(_fd, -hk)
    _th.copy(_D)
  }
  _fg.copy(_fd)
  reach(M, _W, 0, _t, _fg, _th, _pole.set(0.8, -0.6, -0.2), gw)
}
const smoothW = (A) => { const u = A.t / A.dur; return u < 0.12 ? u / 0.12 : u > 0.7 ? Math.max(0, 1 - (u - 0.7) / 0.3) : 1 }
