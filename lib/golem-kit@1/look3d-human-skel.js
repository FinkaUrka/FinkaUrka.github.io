/*
 * look3d-human-skel.js: скелет людей кодом (look3d-human.js): 17 костей, суставы по пропорциям стиля,
 * прямая кинематика, IK ноги и упаковка матриц кожи в строку текстуры (поза для шейдера).
 *
 * Пространство тела: метры, человек стоит в начале координат лицом в +Z, его левая сторона +X. Снаружи
 * (look3d-human.js) повёрнут на пол-оборота: в наборе «вперёд» это −Z, как у героя и машин.
 * Поза кости в покое без поворота (оси кости = оси тела): нога и рука смотрят вниз (−Y), стопа вперёд (+Z).
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'

export const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
export const BONE_COUNT = BONES.length
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]))
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
// Стороны: 0 левая (+X), 1 правая (−X).
export const SIDE = [1, -1]
export const ARM = [[B.upperArmL, B.foreArmL, B.handL], [B.upperArmR, B.foreArmR, B.handR]]
export const LEG = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]]

// Пропорции стилей. head голова, legs длина ног, arms рук, torso корпуса, limb толщина рук и ног, wide ширина корпуса,
// hand кисти, foot стопы, neck шея. Мульт и пластилин: голова крупнее, ноги короче, руки и ноги толще (как у игрушки),
// реализм и неон — живые пропорции (неон чуть стройнее и выше), воксель — кубики Minecraft.
export const PROPS = {
  real: { head: 1, legs: 1, arms: 1, torso: 1, limb: 1, wide: 1, hand: 1, foot: 1, neck: 1 },
  toon: { head: 1.55, legs: 0.8, arms: 0.88, torso: 0.9, limb: 1.25, wide: 1.08, hand: 1.45, foot: 1.35, neck: 0.45 },
  clay: { head: 1.4, legs: 0.76, arms: 0.86, torso: 0.92, limb: 1.4, wide: 1.14, hand: 1.4, foot: 1.4, neck: 0.5 },
  voxel: { head: 1.45, legs: 0.86, arms: 0.92, torso: 0.95, limb: 1.45, wide: 1.1, hand: 1.2, foot: 1.2, neck: 0.25 },
  neon: { head: 0.96, legs: 1.05, arms: 1.02, torso: 1, limb: 0.9, wide: 0.96, hand: 1, foot: 1, neck: 1 },
}
export const STYLE_KEYS = Object.keys(PROPS)
// Стиль набора -> стиль людей: чего нет в списке, рисуется ближайшим.
const STYLE_ALIAS = { anime: 'toon', lowpoly: 'toon', minimal: 'toon', pixel: 'voxel', '8bit': 'voxel', '16bit': 'voxel', '32bit': 'voxel' }
export const humanStyle = (s) => (PROPS[s] ? s : STYLE_ALIAS[s] || 'toon')
// Тела видов монстров (look3d-human-kinds.js): множители к пропорциям стиля. Зомби — тело человека.
// brute чудище (мощный корпус, длинные толстые руки, короткие ноги, голова меньше), alien пришелец (длинные тонкие
// руки и ноги, большая голова на длинной шее), robot робот (крепкий, шире), blob слизень (короткие ноги в теле).
export const KIND_PROPS = {
  human: null,
  brute: { head: 0.8, legs: 0.86, arms: 1.2, torso: 1.1, limb: 1.4, wide: 1.36, hand: 1.4, foot: 1.25, neck: 0.55 },
  alien: { head: 1.2, legs: 1.1, arms: 1.18, torso: 0.92, limb: 0.62, wide: 0.8, hand: 1.25, foot: 0.85, neck: 1.6 },
  robot: { head: 0.92, legs: 1, arms: 1.02, torso: 1.04, limb: 1.12, wide: 1.14, hand: 1.1, foot: 1.15, neck: 0.9 },
  blob: { head: 1, legs: 0.5, arms: 0.8, torso: 1.05, limb: 1.2, wide: 1.3, hand: 1, foot: 1, neck: 0.4 },
}
export const BODY_KINDS = Object.keys(KIND_PROPS)
export const bodyKind = (k) => (KIND_PROPS[k] !== undefined ? k : 'human')

// Размеры тела стиля (метры, до масштаба роста): суставы покоя и мерки для лофта, движений и рэгдолла.
// kind: тело вида (KIND_PROPS), по умолчанию человек.
export function frameOf(style, kind = 'human') {
  const ks = PROPS[humanStyle(style)], km = KIND_PROPS[bodyKind(kind)]
  const k = km ? Object.fromEntries(Object.keys(ks).map((n) => [n, ks[n] * km[n]])) : ks
  const ankleH = 0.08 * Math.sqrt(k.foot)
  const shin = 0.42 * k.legs, thigh = 0.42 * k.legs
  const hipY = ankleH + shin + thigh
  const crotchY = hipY - 0.075 * k.legs
  const neckBase = hipY + 0.545 * k.torso // плечевой пояс и основание шеи
  const neckLen = 0.09 * k.neck
  const neckY = hipY + 0.58 * k.torso
  const headJ = neckY + neckLen // основание черепа
  const headH = 0.235 * k.head // от подбородка до макушки
  const headR = 0.1 * k.head
  // центр головы; подбородок ниже основания черепа на 0,32 высоты головы, макушка выше на 0,68
  const headC = [0, headJ + headH * 0.18, 0.012 * k.head]
  const shX = 0.185 * k.wide, shY = hipY + 0.51 * k.torso
  const upperArm = 0.3 * k.arms, foreArm = 0.255 * k.arms, hand = 0.18 * k.arms * Math.sqrt(k.hand)
  const abd = 0.14
  const hipX = 0.09 * k.wide
  const footLen = 0.25 * k.foot, toeZ = 0.18 * k.foot, heelZ = -0.07 * k.foot
  const J = new Float64Array(BONE_COUNT * 3)
  const set = (b, x, y, z) => { J[b * 3] = x; J[b * 3 + 1] = y; J[b * 3 + 2] = z }
  set(B.pelvis, 0, hipY + 0.04 * k.torso, 0)
  set(B.spine, 0, hipY + 0.17 * k.torso, -0.005)
  set(B.chest, 0, hipY + 0.33 * k.torso, -0.01)
  set(B.neck, 0, neckY, -0.015)
  set(B.head, 0, headJ, -0.012)
  for (const s of [0, 1]) {
    const sx = SIDE[s], [ua, fa, ha] = ARM[s], [th, sh, ft] = LEG[s]
    const ex = sx * (shX + Math.sin(abd) * upperArm), ey = shY - Math.cos(abd) * upperArm
    set(ua, sx * shX, shY, -0.015)
    set(fa, ex, ey, -0.015)
    set(ha, ex + sx * Math.sin(abd) * foreArm, ey - Math.cos(abd) * foreArm, -0.015)
    set(th, sx * hipX, hipY, 0)
    set(sh, sx * hipX, ankleH + shin, 0)
    set(ft, sx * hipX, ankleH, 0)
  }
  const top = headC[1] + headH * 0.5
  return {
    style: humanStyle(style), kind: bodyKind(kind), k, J, ankleH, shin, thigh, hipY, hipX, crotchY, neckY, neckBase, headJ, headH, headR, headC,
    shX, shY, upperArm, foreArm, hand, abd, footLen, toeZ, heelZ, height: top,
    neckTop: headJ + 0.035 * k.neck, waistY: hipY + 0.2 * k.torso,
  }
}

export const jointOf = (F, b, out = new THREE.Vector3()) => out.set(F.J[b * 3], F.J[b * 3 + 1], F.J[b * 3 + 2])

// Поза: повороты костей (кватернионы относительно покоя, в осях родителя) и сдвиг таза.
export function makePose() {
  const q = new Float32Array(BONE_COUNT * 4)
  for (let i = 0; i < BONE_COUNT; i++) q[i * 4 + 3] = 1
  return { q, off: new Float32Array(3) }
}
export function copyPose(src, dst) { dst.q.set(src.q); dst.off.set(src.off); return dst }

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion()
// Смесь поз a и b с долей t (по каждой кости сферически), в out; mask: список костей, остальные из a.
export function blendPose(a, b, t, out, mask) {
  if (out !== a) copyPose(a, out)
  if (t <= 0) return out
  const list = mask || null
  const n = list ? list.length : BONE_COUNT
  for (let k = 0; k < n; k++) {
    const i = list ? list[k] : k
    _qa.fromArray(a.q, i * 4); _qb.fromArray(b.q, i * 4)
    _qa.slerp(_qb, Math.min(1, t)).toArray(out.q, i * 4)
  }
  if (!list || list.includes(0)) for (let j = 0; j < 3; j++) out.off[j] = a.off[j] + (b.off[j] - a.off[j]) * Math.min(1, t)
  return out
}

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3()
const _place = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _ps = new THREE.Vector3(), _pp = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

// Матрица места: точка, поворот yaw (0 — лицом в −Z, как в наборе), рост scale.
export function placeMatrix(x, y, z, yaw, scale, out = _place) {
  _pq.setFromAxisAngle(UP, yaw + Math.PI)
  return out.compose(_pp.set(x, y, z), _pq, _ps.set(scale, scale, scale))
}

// Мировые матрицы костей (world: массив Matrix4) по позе; place: матрица места (placeMatrix).
export function forward(F, pose, place, world) {
  const J = F.J
  for (let i = 0; i < BONE_COUNT; i++) {
    const p = PARENT[i]
    let x = J[i * 3], y = J[i * 3 + 1], z = J[i * 3 + 2]
    if (p >= 0) { x -= J[p * 3]; y -= J[p * 3 + 1]; z -= J[p * 3 + 2] } else { x += pose.off[0]; y += pose.off[1]; z += pose.off[2] }
    _t.makeTranslation(x, y, z)
    _q.fromArray(pose.q, i * 4)
    _r.makeRotationFromQuaternion(_q)
    _m.multiplyMatrices(_t, _r)
    world[i].multiplyMatrices(p >= 0 ? world[p] : place, _m)
  }
  return world
}

// Матрицы кожи (мир кости · масштаб формы · обратная покоя) построчно в row: 3 текселя RGBA на кость.
// headK: масштаб головы (у ребёнка голова крупнее тела).
export function packSkin(F, world, row, off, headK = 1) {
  const J = F.J
  for (let i = 0; i < BONE_COUNT; i++) {
    _m.copy(world[i])
    if (i === B.head && headK !== 1) _m.scale(_v.set(headK, headK, headK))
    _m.multiply(_t.makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]))
    const e = _m.elements, o = off + i * 12
    // строки матрицы 3x4 (столбцовое хранение three: e[0], e[4], e[8], e[12] — первая строка)
    row[o] = e[0]; row[o + 1] = e[4]; row[o + 2] = e[8]; row[o + 3] = e[12]
    row[o + 4] = e[1]; row[o + 5] = e[5]; row[o + 6] = e[9]; row[o + 7] = e[13]
    row[o + 8] = e[2]; row[o + 9] = e[6]; row[o + 10] = e[10]; row[o + 11] = e[14]
  }
}

// IK двух костей: от сустава a до цели t длинами l1, l2; колено (локоть) в сторону pole. Пишет колено в knee,
// цель, до которой реально дотянулись, в reach. Вернёт долю вытяжения (1 — нога прямая).
const _d = new THREE.Vector3(), _p = new THREE.Vector3()
export function solveTwoBone(a, t, l1, l2, pole, knee, reach) {
  _d.subVectors(t, a)
  let len = _d.length()
  const max = (l1 + l2) * 0.9995, min = Math.abs(l1 - l2) + 1e-4
  const stretch = len / (l1 + l2)
  if (len < 1e-6) { _d.set(0, -1, 0); len = 1e-6 }
  const dir = _d.multiplyScalar(1 / len)
  len = Math.min(max, Math.max(min, len))
  reach.copy(a).addScaledVector(dir, len)
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  _p.copy(pole).addScaledVector(dir, -pole.dot(dir))
  if (_p.lengthSq() < 1e-10) _p.set(0, 0, 1).addScaledVector(dir, -dir.z)
  _p.normalize()
  knee.copy(a).addScaledVector(dir, x).addScaledVector(_p, h)
  return stretch
}

// Поворот кости, у которой ось −Y идёт от from к to, а +Z смотрит к fwd (колено, носок): кватернион в осях тела.
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4()
export function aimBone(from, to, fwd, out) {
  _by.subVectors(from, to).normalize()
  _bz.copy(fwd).addScaledVector(_by, -fwd.dot(_by))
  if (_bz.lengthSq() < 1e-10) _bz.set(0, 0, 1).addScaledVector(_by, -_by.z)
  _bz.normalize()
  _bx.crossVectors(_by, _bz)
  _bm.makeBasis(_bx, _by, _bz)
  return out.setFromRotationMatrix(_bm)
}
// То же по оси +Z (стопа: от пятки к носку), +Y к up.
export function aimForward(dir, up, out) {
  _bz.copy(dir).normalize()
  _by.copy(up).addScaledVector(_bz, -up.dot(_bz))
  if (_by.lengthSq() < 1e-10) _by.set(0, 1, 0)
  _by.normalize()
  _bx.crossVectors(_by, _bz)
  _bm.makeBasis(_bx, _by, _bz)
  return out.setFromRotationMatrix(_bm)
}
