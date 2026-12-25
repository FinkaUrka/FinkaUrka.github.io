/*
 * look3d-human-motion.js: движения людей кодом (look3d-human.js): стойка с дыханием и переносом веса, ходьба и бег одной
 * походкой от скорости (плавно, без переключений), удар рукой или оружием, получение удара (пружина корпуса), падение.
 *
 * Шаг считается от пройденного пути: фаза растёт на скорость / длину цикла, стопа на опоре едет назад ровно со скоростью
 * тела, поэтому на земле она стоит (не скользит), пока человек идёт со своей скоростью; ноги ставит IK двух костей,
 * пятка и носок перекатываются (по мотивам PersonRig slop-newyork: доля опоры, удар пяткой, отрыв носка, покачивание таза).
 * Характер походки свой у каждого (look.gait: сутулость, наклон головы, размах рук, длина шага, пружинистость).
 * M.split (шутер во взрослом бою, Дима 01.12): ноги бегут по ходу, корпус целится — таз и ноги поворачиваются к
 * направлению хода (назад — пятится), поясница и грудь обратно к цели. Без флага (город, толпа) всё как было.
 *
 *   const M = makeMotion(frame, look)        // frame: frameOf(style), look: personLook(...)
 *   M.vT = 1.4                               // скорость тела, м/с в пространстве тела (рост делит look3d-human.js)
 *   act(M, 'attack') | act(M, 'hit', { dir }) | act(M, 'die', { dir })
 *   stepMotion(M, dt) -> M.pose              // повороты костей и сдвиг таза
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'
import { B, SIDE, ARM, LEG, makePose, jointOf, solveTwoBone, aimBone, aimForward } from './look3d-human-skel.js'
import { armsPose, gunRig } from './look3d-human-arms.js'
import { footGround, footSlope, footLift, feetLow, footBase, footLand, stairPlan } from './look3d-feet.js'

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const frac = (x) => x - Math.floor(x)
const TAU = Math.PI * 2

// Походка: доли опоры, высоты и углы (ходьба -> бег), длины цикла на метр ноги.
export const GAIT = {
  dutyWalk: 0.6, dutyRun: 0.36, runFrom: 1.9, runTo: 2.8,
  liftWalk: 0.09, liftRun: 0.2, bobWalk: 0.022, bobRun: 0.038, crouchRun: 0.05,
  heelStrike: -0.26, heelStrikeRun: -0.08, toeOffWalk: 0.62, toeOffRun: 0.95, heelOffWalk: 0.55, heelOffRun: 0.38,
  leanWalk: 0.04, leanRun: 0.2, swingWalk: 0.34, swingRun: 0.55, elbowWalk: 0.28, elbowRun: 1.45,
  minCycle: 0.5, leadWalk: 0.4, leadRun: 0.36,
}
const ACT = { attack: 0.55, swing: 0.75, hit: 0.45 }

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qi = new THREE.Quaternion()
const _qc = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qf = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3(), _hip = new THREE.Vector3(), _knee = new THREE.Vector3(), _ank = new THREE.Vector3(), _reach = new THREE.Vector3()
const _pole = new THREE.Vector3(), _pel = new THREE.Vector3(), _fd = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0)
const _j0 = new THREE.Vector3(), _j1 = new THREE.Vector3()

// Поворот кости из углов (x — наклон вперёд/назад, y — поворот, z — вбок), порядок YXZ.
function setE(pose, b, x, y, z) { _q.setFromEuler(_e.set(x, y, z, 'YXZ')).toArray(pose.q, b * 4) }
function mulE(pose, b, x, y, z) { _q.fromArray(pose.q, b * 4).multiply(_q2.setFromEuler(_e.set(x, y, z, 'YXZ'))).toArray(pose.q, b * 4) }

export function makeMotion(F, look = {}) {
  const g = look.gait || { hunch: 0.04, tilt: 0, swing: 1, stride: 1, bounce: 1, arms: 0, look: 0 }
  const legLen = F.thigh + F.shin
  return {
    F, g, fat: look.fat || 0, lam: legLen / 0.84,
    v: 0, vT: 0, phase: frac((look.seed || 0) * 0.618), t: (g.look || 0) % 50, amp: 0,
    shift: 0, shiftT: 0, shiftAt: 2 + ((g.look || 0) % 5),
    act: null, hitS: { p: 0, pv: 0, r: 0, rv: 0 }, flash: 0, attackN: 0,
    dead: false, fall: null, ragdoll: null,
    pose: makePose(),
    feet: [{ gz: 0, gx: 0, stance: true, y: 0, tw: 0 }, { gz: 0, gx: 0, stance: true, y: 0, tw: 0 }],
    stance0: (look.seed || 0) % 2 ? 0.06 : -0.06,
    // dir: куда идёт в осях тела (0 вперёд, π назад, ±π/2 вбок), turn: скорость поворота (рад/с), tph: фаза шагов
    // поворота на месте, crouch: доля приседа (crouchT — куда); hold, aim — руки с предметом (look3d-human-arms.js).
    dir: 0, dirX: 0, dirZ: 1, turn: 0, tph: 0, crouch: 0, crouchT: 0,
    // split: ноги к ходу, корпус к цели (legYaw — поворот таза и ног, back — пятится)
    split: false, legYaw: 0, back: false,
    hold: look.hold || '', aimOn: false, aimW: 0, aimYaw: 0, aimPitch: 0, rec: { p: 0, v: 0 },
  }
}
// Высота приседа: таз ниже на столько (м в осях тела), рост сидя ~0,64 стоячего (как зона попадания шутера).
export function crouchDrop(F) {
  const pel = F.J[B.pelvis * 3 + 1], legLen = F.thigh + F.shin
  return Math.min(0.36 * F.height * 0.92, pel - (F.ankleH + 0.28 * legLen))
}

// Действие: attack (удар рукой, руки по очереди), swing (удар оружием сверху), hit (получил удар, dir — откуда летел удар
// в пространстве тела, {x, z}), die (падение; dir как у hit). Вернёт длительность, с.
export function act(M, kind, o = {}) {
  if (M.dead && kind !== 'revive') return 0
  if (kind === 'revive') { M.dead = false; M.fall = null; M.ragdoll = null; M.act = null; M.hitS.p = M.hitS.r = M.hitS.pv = M.hitS.rv = 0; return 0 }
  if (kind === 'hit') {
    // в стойке удар заметнее (на ходу его гасит шаг)
    const d = o.dir || { x: 0, z: -1 }, k = (o.power || 1) * (1 + 0.6 * (1 - M.amp))
    const l = Math.hypot(d.x, d.z) || 1
    M.hitS.pv += (d.z / l) * 11 * k
    M.hitS.rv += (-d.x / l) * 8 * k
    M.flash = 1
    return ACT.hit
  }
  if (kind === 'die') {
    const d = o.dir || { x: 0, z: -1 }
    M.dead = true
    M.act = null
    M.flash = 1
    // удар спереди (летит в −Z тела) роняет на спину
    M.fall = { t: 0, back: d.z <= 0 ? 1 : -1, side: d.x > 0.3 ? -1 : d.x < -0.3 ? 1 : (M.phase > 0.5 ? 1 : -1), from: null }
    return 1.2
  }
  // свои приёмы вида (монстры, look3d-human-monster-motion.js): M.acts — { attack: 'lunge', lunge: 0.9, ... }
  const own = M.acts && (kind === 'attack' && M.acts.attack ? M.acts.attack : M.acts[kind] ? kind : null)
  if (own && M.acts[own]) {
    const d = M.acts[own] * (o.speed ? 1 / o.speed : 1)
    M.act = { kind: own, t: 0, dur: d, hand: M.attackN++ % 2 }
    return d
  }
  const swing = kind === 'swing'
  const dur = (swing ? ACT.swing : ACT.attack) * (o.speed ? 1 / o.speed : 1)
  M.act = { kind: swing ? 'swing' : 'attack', t: 0, dur, hand: swing ? 1 : (M.attackN++ % 2) }
  return dur
}

// ---------- шаг ----------
function gaitAt(M, v) {
  const lam = M.lam
  const r = smooth(GAIT.runFrom * lam, GAIT.runTo * lam, v)
  const Sw = lam * Math.min(1.7, Math.max(GAIT.minCycle, 0.55 + 0.6 * v / lam))
  const Sr = lam * (1.1 + 0.42 * v / lam)
  return { r, S: lerp(Sw, Sr, r) * M.g.stride, beta: lerp(GAIT.dutyWalk, GAIT.dutyRun, r) }
}

// Ступня: точка на земле (gz), наклон p (+ пятка вверх), по ним лодыжка. Пятка вверх — поворот вокруг подушечки,
// носок вверх — вокруг пятки (опора не скользит).
function ankleFrom(F, gx, gz, p, lift, out) {
  const ball = 0.13 * F.k.foot, heel = 0.07 * F.k.foot, h = F.ankleH
  if (p >= 0) out.set(gx, h * Math.cos(p) + ball * Math.sin(p), gz + ball + (h * Math.sin(p) - ball * Math.cos(p)))
  else out.set(gx, h * Math.cos(p) - heel * Math.sin(p), gz - heel + (h * Math.sin(p) + heel * Math.cos(p)))
  out.y += lift
  return out
}

// таз на ступенях: как быстро догоняет нужную высоту (1/с) и на сколько нога на опоре может быть недотянута (м в осях тела)
const PEL_RATE = 18, FEET_TOL = 0.06, STAIR_RUN = 0.5

function locomotion(M, dt) {
  const F = M.F, g = M.g, pose = M.pose, lam = M.lam
  const v = M.v
  const G = gaitAt(M, v)
  const amp = smooth(0.02, 0.4, v)
  M.amp = amp
  // Ноги к ходу, корпус к цели (M.split): таз и ноги до ±1,2 рад к направлению хода, ход назад — пятится лицом
  // к цели; дальше шаг в осях ног (почти всегда вперёд или назад, без шага боком крабом).
  const legY = M.split ? splitLegs(M, amp, dt) : 0
  const cd = legY ? M.dirX * Math.sin(legY) + M.dirZ * Math.cos(legY) : M.dirZ, sd = legY ? M.dirX * Math.cos(legY) - M.dirZ * Math.sin(legY) : M.dirX, side = Math.abs(sd)
  const S0 = G.S * (1 - 0.5 * side)
  // Лестница (look3d-feet.js stairPlan, Дима 04.12): шагом — «одна ступень»: длина шага по глубине проступи D,
  // ступня встаёт на середину проступи. На ровном и бегом шаг прежний.
  if (!M.gOn || G.r >= STAIR_RUN) M.stairHit = 0
  M.stairK = (M.stairK || 0) + ((M.stairHit ? 1 : 0) - (M.stairK || 0)) * Math.min(1, dt * 4)
  const D = M.stairD || 0
  M.stairW = M.stairK > 0.3
  const Sst = M.stairK > 1e-3 && D > 0 ? (lerp(S0, 2 * D, M.stairK) - S0) : 0
  const dSst = Sst - (M.SstPrev || 0)
  M.SstPrev = Sst
  M.phase = frac(M.phase + (v / (S0 + Sst)) * dt)
  const r = G.r, beta = G.beta, S = S0 + Sst, ph = M.phase
  // Присед: таз ниже, одна нога вперёд, другая на носке сзади (колено почти у земли).
  M.crouch += (M.crouchT - M.crouch) * (1 - Math.exp(-dt / 0.13))
  const cr = M.crouch
  // Поворот на месте шагами: опорная стопа стоит на земле (в осях тела её разворачивает назад на угол поворота),
  // поднятая возвращается к своему месту; так стопы переступают, а не крутятся.
  const turnA = smooth(0.5, 2, Math.abs(M.turn)) * (1 - amp) * (1 - cr)
  if (turnA > 0.01) M.tph = frac(M.tph + dt * (1.4 + 0.3 * Math.min(4, Math.abs(M.turn))))
  // перенос веса в стойке: раз в несколько секунд на другую ногу
  M.shiftAt -= dt
  if (M.shiftAt < 0) { M.shiftT = [-1, 0, 1, 1, -1][Math.floor(frac(Math.sin(M.t * 12.9898) * 43758.5) * 5)]; M.shiftAt = 3 + frac(M.t * 0.37) * 6 }
  M.shift += (M.shiftT - M.shift) * (1 - Math.exp(-dt / 0.9))
  const idle = 1 - amp
  // робот (g.stiff) не дышит и не оглядывается
  const breath = Math.sin(M.t * TAU * 0.23) * (1 - (g.stiff || 0))
  // таз
  const bobW = -GAIT.bobWalk * (0.5 - 0.5 * Math.cos(2 * TAU * (ph - beta / 2)))
  const bobR = -GAIT.bobRun * (0.5 + 0.5 * Math.cos(2 * TAU * (ph - beta / 2)))
  let py = (lerp(bobW, bobR, r) * g.bounce - GAIT.crouchRun * r) * lam * amp - 0.006 * idle * (1 + breath * 0.3) - cr * (M.cdrop || (M.cdrop = crouchDrop(F)))
  const px = 0.022 * lam * Math.cos(TAU * (ph - beta / 2)) * (1 - r) * amp + idle * M.shift * 0.028 * lam
  const yaw = -0.12 * Math.cos(TAU * ph) * amp * (1 - 0.3 * r)
  // присев, таз отходит назад (голова над стопами, а не впереди)
  const pz = -0.1 * cr * lam
  const roll = 0.045 * Math.cos(TAU * (ph - beta / 2)) * (1 - r) * amp + idle * M.shift * 0.035
  const tilt = 0.06 * amp + 0.06 * r
  _qp.setFromEuler(_e.set(tilt * 0.4, yaw + legY, roll, 'YXZ'))
  // ступни: цели по фазе (опора едет назад со скоростью тела), в стойке на ширине таза
  const tgt = []
  const lift = lerp(GAIT.liftWalk, GAIT.liftRun, r) * lam
  const lead = lerp(GAIT.leadWalk, GAIT.leadRun, r)
  for (const s of [0, 1]) {
    const p = frac(ph + s * 0.5)
    const sideX = SIDE[s] * F.hipX
    let gzM, pitch, lifted = 0, stance
    const hs = lerp(GAIT.heelStrike, GAIT.heelStrikeRun, r), to = lerp(GAIT.toeOffWalk, GAIT.toeOffRun, r), ho = lerp(GAIT.heelOffWalk, GAIT.heelOffRun, r)
    const fo = M.feet[s]
    if (fo.o === undefined) { fo.o = 0; fo.o0 = 0; fo.o1 = 0; fo.sw = false }
    if (p < beta) {
      const u = p / beta
      stance = true
      // на опоре стопа стоит в мире, хоть шаг и подстраивается под ступени
      if (fo.sw) { fo.sw = false; fo.o = fo.o1 }
      fo.o -= (lead - u) * beta * dSst
      // но не дальше, чем нога шагает обычно (на выходе с лестницы шаг удлиняется: стопа иначе оставалась далеко позади)
      // (запас — полступени: сдвиг к середине проступи остаётся)
      const g0 = (lead - u) * beta * S, room = 0.04 * lam + 0.55 * D * M.stairK
      fo.o = Math.max((lead - 1) * beta * S - room - g0, Math.min(lead * beta * S + room - g0, fo.o))
      gzM = g0 + fo.o
      pitch = u < 0.15 ? hs * (1 - smooth(0, 0.15, u)) : u > ho ? to * smooth(ho, 1, u) ** 1.5 : 0
    } else {
      const u = (p - beta) / (1 - beta)
      stance = false
      // в миг отрыва — куда встать: середина проступи у места постановки (на ровном — туда же, куда раньше)
      if (!fo.sw) {
        fo.sw = true; fo.o0 = fo.o
        // щуп там, где встанет стопа к концу шага: тело за шаг уйдёт вперёд на (1 − beta)·S; середина
        // стопы чуть ближе к себе, чем середина проступи (носок задней стопы не у подступенка в миг отрыва)
        // проступь — следующая за той, где стоит другая стопа (без перешагивания через ступень на входе)
        const gL = lead * beta * S + (1 - beta) * S, fb = M.feet[1 - s]
        const pref = M.stairD && fb.stance && fb.gz !== undefined ? (fb.gx || 0) * sd + fb.gz * cd + M.stairD - gL : 0
        const P = M.gOn && amp > 0.3 && r < STAIR_RUN ? stairPlan(M, SIDE[s] * F.hipX + gL * sd, gL * cd, sd, cd, 0.02 * F.k.foot, pref) : null
        if (P && P.D) { M.stairD = P.D; M.stairHit = 1; fo.o1 = P.o } else { fo.o1 = 0; if (P) M.stairHit = 0 }
      }
      fo.o = lerp(fo.o0, fo.o1, smooth(0, 1, u))
      gzM = (lead - 1) * beta * S + beta * S * (u - Math.sin(TAU * u) / TAU) + fo.o
      pitch = lerp(to, hs, smooth(0, 0.75, u))
      lifted = lift * Math.sin(Math.PI * u) ** 1.2 * (1 - 0.4 * smooth(0.6, 1, u))
      // хромает (зомби): эту ногу почти не поднимает и волочит носком
      if (M.limp && s === M.limpS) { lifted *= 1 - 0.85 * M.limp; pitch = lerp(pitch, 0.22, M.limp * 0.8) }
    }
    // хромая нога и на опоре почти не перекатывается (не отрывает пятку)
    if (M.limp && s === M.limpS && stance) pitch *= 1 - 0.6 * M.limp
    const gxM = SIDE[s] * F.hipX * lerp(0.92, 0.6, r) * (1 + 0.45 * side) * (g.wide || 1)
    const gxI = sideX * (1.02 + 0.25 * cr) + M.shift * 0.01, gzI = (s ? -1 : 1) * M.stance0 + cr * (s ? -0.2 : 0.17) * lam
    // шаг вдоль направления хода; вбок стопы не перекрещиваются
    // вбок: стопы врозь пошире и чуть вразбежку вперёд-назад (проходят друг мимо друга, не сталкиваясь)
    let gx = lerp(gxI, gxM + gzM * sd, amp), gz = lerp(gzI, gzM * cd + SIDE[s] * Math.sign(sd) * 0.06 * F.k.foot * side, amp)
    let pt = pitch * amp * cd + (s ? cr * 1.05 : 0)
    // поворот на месте: опорная копит угол, поднятая возвращается
    const ft = M.feet[s]
    const tu = frac(M.tph + s * 0.5), swingT = turnA > 0.01 && tu < 0.5
    if (swingT || amp > 0.3) ft.tw += (0 - ft.tw) * Math.min(1, dt * (swingT ? 9 : 4))
    else ft.tw = Math.max(-0.75, Math.min(0.75, ft.tw + M.turn * dt))
    // ноги к ходу (split): стопы повёрнуты вместе с тазом
    const tw = ft.tw - legY
    if (tw) { const c = Math.cos(-tw), sn = Math.sin(-tw), x0 = gx, z0 = gz; gx = x0 * c + z0 * sn; gz = -x0 * sn + z0 * c }
    let up = lifted * amp
    if (swingT) { up = Math.max(up, 0.055 * lam * Math.sin(TAU * tu) * turnA); pt -= 0.15 * turnA * Math.sin(TAU * tu) }
    const on = swingT ? false : stance || amp < 0.05
    // земля под стопой (look3d-feet.js): на опоре — под ней, в шаге — дугой к месту постановки
    let land = null
    if (M.gOn || M.gf) {
      const uS = swingT ? tu * 2 : p < beta ? 0 : (p - beta) / (1 - beta)
      const gl = lead * beta * S + (on ? 0 : ft.o1 || 0)
      const lx = swingT ? gxI : lerp(gxI, gxM + gl * sd, amp), lz = swingT ? gzI : lerp(gzI, gl * cd, amp)
      // земля там, где стопа встанет в мире: тело до постановки ещё пройдёт (1 − u)·(1 − beta)·S
      const gw = on || swingT ? 0 : (1 - uS) * (1 - beta) * S * amp
      footGround(M, s, 2, gx, gz, !on, uS, lx + gw * sd, lz + gw * cd, dt)
      // лодыжка там, куда стопа встанет (таз на ступенях опускается заранее, см. ниже)
      if (!on) {
        ankleFrom(F, lx, lz, 0, footLand(M, s), _ank); land = { x: _ank.x, y: _ank.y, z: _ank.z }
        // и высота лодыжки в миг отрыва (после отрыва таз отпускается от неё плавно)
        land.gy = ft.gW !== undefined ? (ft.gW - (M.gy0 || 0)) / (M.gk || 1) : _ank.y
      }
      pt -= footSlope(M, s)
      up += footLift(M, s, pt)
    }
    ankleFrom(F, gx, gz, pt, up, _ank)
    tgt.push({ x: _ank.x, y: _ank.y, z: _ank.z, pitch: pt, stance: on, tw, u: swingT || p < beta ? 0 : (p - beta) / (1 - beta), land })
    ft.gz = gz; ft.gx = gx; ft.stance = on; ft.pitch = pt; ft.y = _ank.y
  }
  // высота таза: не выше, чем дотянутся ноги на опоре
  jointOf(F, B.pelvis, _pel)
  let pelY = _pel.y + py + (M.gf ? feetLow(M, dt) : 0)
  const L = (F.thigh + F.shin) * 0.995
  // перепад высот ступней (0 — ровно): на ровном походка прежняя, на ступенях и склоне таз плавный
  const step = M.gf ? [0, 1].map((s) => smooth(0.02, 0.08, Math.abs(footLand(M, s) - footBase(M, 1 - s)) + Math.abs(footBase(M, s) - footBase(M, 1 - s)))) : null
  for (const s of [0, 1]) {
    const t = tgt[s]
    jointOf(F, LEG[s][0], _j0).sub(jointOf(F, B.pelvis, _j1)).applyQuaternion(_qp)
    const dx = t.x - (px + _j0.x), dz = t.z - (pz + _j0.z)
    const top = t.y + Math.sqrt(Math.max(0, L * L - dx * dx - dz * dz)) - _j0.y
    if (t.stance || amp < 0.5) {
      pelY = Math.min(pelY, top)
      if (M.gf) M.feet[s].gW = (M.gy0 || 0) + t.y * (M.gk || 1)
    } else if (M.gf) {
      // на ступенях нога в шаге держит таз плавно (Дима 04.12: тело шло ровно и потом скачком опускалось на ступень):
      // после отрыва отпускает по доле шага, к постановке тянет заранее по месту, куда встанет
      const k = step[s]
      if (t.land && k > 0) {
        const w0 = (1 - smooth(0, 0.3, t.u)) * k, topG = top - t.y + Math.min(t.y, t.land.gy)
        if (w0 > 0 && pelY > topG) pelY -= (pelY - topG) * w0
        const lz = t.land.z - (pz + _j0.z), lx = t.land.x - (px + _j0.x)
        const topL = t.land.y + Math.sqrt(Math.max(0, L * L - lx * lx - lz * lz)) - _j0.y, w1 = smooth(0.1, 1, t.u) * k
        if (pelY > topL) pelY -= (pelY - topL) * w1
      }
    }
  }
  // на ступенях таз в мире ещё и плавный по времени: остаток скачка (место постановки угадано не до сантиметра)
  // расходится на несколько кадров, нога на опоре на это время недотянута не больше чем на FEET_TOL
  if (M.gf) {
    const y0 = M.gy0 || 0, gk = M.gk || 1
    // доля «на ступенях» тоже плавная: на верхней площадке таз не прыгает, когда сглаживание кончается
    const k = (M.stepK = (M.stepK || 0) + (Math.max(step[0], step[1]) - (M.stepK || 0)) * Math.min(1, dt * 5))
    if (k > 1e-4 && M.pelW !== undefined && M.gOn) {
      const prev = (M.pelW - y0) / gk
      pelY = Math.min(prev + (pelY - prev) * (1 - k + k * Math.min(1, dt * PEL_RATE)), pelY + FEET_TOL)
    }
    M.pelW = y0 + pelY * gk
  }
  pose.off[0] = px; pose.off[1] = pelY - _pel.y; pose.off[2] = pz
  _qp.toArray(pose.q, B.pelvis * 4)
  // ноги IK
  for (const s of [0, 1]) {
    const [th, sh, ft] = LEG[s], t = tgt[s]
    jointOf(F, th, _hip).sub(_pel).applyQuaternion(_qp).add(_v.set(px, pelY, pz))
    _ank.set(t.x, t.y, t.z)
    _pole.set(SIDE[s] * 0.15, 0, 1).applyQuaternion(_qp).normalize()
    solveTwoBone(_hip, _ank, F.thigh, F.shin, _pole, _knee, _reach)
    aimBone(_hip, _knee, _pole, _qt)
    aimBone(_knee, _reach, _pole, _qs)
    const toe = SIDE[s] * 0.08 - (t.tw || 0)
    _fd.set(Math.sin(toe) * Math.cos(t.pitch), -Math.sin(t.pitch), Math.cos(toe) * Math.cos(t.pitch))
    aimForward(_fd, _up, _qf)
    _qi.copy(_qp).invert().multiply(_qt).toArray(pose.q, th * 4)
    _qi.copy(_qt).invert().multiply(_qs).toArray(pose.q, sh * 4)
    _qi.copy(_qs).invert().multiply(_qf).toArray(pose.q, ft * 4)
  }
  // корпус: наклон вперёд с бегом, сутулость, дыхание, встречный поворот плеч
  const lean = lerp(GAIT.leanWalk, GAIT.leanRun, r) * amp * (cd > 0 ? cd : cd * 0.5)
  // ноги к ходу (split): поясница и грудь доворачивают обратно, плечи к цели
  setE(pose, B.spine, lean * 0.5 + g.hunch * 0.5 + 0.012 * breath * idle + 0.4 * cr, -yaw * 0.9 - legY * 0.45, -roll * 0.5)
  setE(pose, B.chest, lean * 0.4 + g.hunch * 0.6 - 0.018 * breath * idle - tilt * 0.4 + 0.16 * cr, -yaw * 1.1 - legY * 0.55, -roll * 0.4)
  setE(pose, B.neck, -lean * 0.3 - g.hunch * 0.4 - 0.2 * cr, yaw * 0.3, 0)
  const look = idle * (1 - cr) * (1 - (g.stiff || 0) * 0.7) * 0.35 * Math.sin(M.t * 0.21 + g.look) * Math.sin(M.t * 0.13 + g.look * 0.5)
  setE(pose, B.head, -lean * 0.4 - g.hunch * 0.5 + 0.02 * Math.sin(TAU * 2 * ph) * amp * (1 - r) - 0.25 * cr, yaw * 0.6 + look, g.tilt)
  // руки: мах против ног, локти сгибаются на бегу (вбок и назад мах меньше)
  const sw = lerp(GAIT.swingWalk, GAIT.swingRun, r) * g.swing * amp * (0.35 + 0.65 * Math.abs(cd))
  const elbow = lerp(GAIT.elbowWalk, GAIT.elbowRun, r)
  const pa = TAU * (ph - 0.04)
  for (const s of [0, 1]) {
    const [ua, fa, ha] = ARM[s]
    const c = Math.cos(pa) * (s ? -1 : 1)
    const swing = sw * c - 0.12 * r * amp + 0.025 * breath * idle
    const abd = SIDE[s] * (0.04 + 0.16 * M.fat + 0.06 * r * amp + g.arms * (s ? -1 : 1) + idle * 0.02)
    setE(pose, ua, swing, -SIDE[s] * 0.15 * r * amp, abd)
    const bend = lerp(0.14, elbow, amp) + Math.max(0, -swing) * (0.6 - 0.45 * r) * amp + 0.9 * cr
    if (cr > 0.01) mulE(pose, ua, -0.55 * cr, 0, 0)
    setE(pose, fa, -bend, 0, 0)
    setE(pose, ha, -0.12 - 0.15 * r * amp, 0, SIDE[s] * 0.08)
  }
}

// Поворот таза и ног к ходу (M.split): направление хода в осях тела (dirX, dirZ), назад с запасом (пятится, пока
// не развернётся больше чем на ~92°), на месте и в приседе ноги под корпусом.
function splitLegs(M, amp, dt) {
  const a = Math.atan2(M.dirX, M.dirZ), aa = Math.abs(a)
  if (!M.back && aa > 2.05) M.back = true
  else if (M.back && aa < 1.6) M.back = false
  let want = M.back ? a - Math.sign(a) * Math.PI : a
  want = Math.max(-1.2, Math.min(1.2, want)) * smooth(0.15, 0.6, amp) * (1 - M.crouch)
  M.legYaw += (want - M.legYaw) * (1 - Math.exp(-dt / 0.14))
  return Math.abs(M.legYaw) < 1e-4 ? 0 : M.legYaw
}

// ---------- удар ----------
// Позы удара по времени u (0..1): замах, выпад, возврат. hand 0 — правая, 1 — левая (зеркально).
function attackPose(M, A) {
  const pose = M.pose, u = A.t / A.dur
  const wIn = smooth(0, 0.12, u), wOut = 1 - smooth(0.7, 1, u), w = wIn * wOut
  if (w <= 0) return
  const m = A.hand === 1 && A.kind !== 'swing' ? -1 : 1 // зеркало для левой руки
  const strike = smooth(0.32, 0.5, u), wind = smooth(0, 0.3, u) * (1 - strike)
  const [ua, fa] = ARM[m > 0 ? 1 : 0], [ua2, fa2] = ARM[m > 0 ? 0 : 1]
  _qc.fromArray(pose.q, B.chest * 4)
  if (A.kind === 'swing') {
    // оружие сверху наискосок: рука вверх и назад, затем вниз через корпус
    const yawC = -0.35 * wind + 0.6 * strike, leanC = -0.12 * wind + 0.32 * strike
    blendE(pose, B.chest, leanC, yawC, 0, w)
    blendE(pose, B.spine, leanC * 0.6, yawC * 0.5, 0, w)
    blendE(pose, ua, lerp(-2.7, -0.5, strike) * (wind + strike > 0 ? 1 : 0), 0.3 * strike, -0.25 - 0.3 * wind, w)
    blendE(pose, fa, lerp(-0.9, -0.15, strike), 0, 0, w)
    blendE(pose, ua2, -0.55, 0, 0.25, w)
    blendE(pose, fa2, -1.5, 0, 0, w)
  } else {
    // кулак: правое плечо назад, кулак у подбородка, выпад вперёд с поворотом корпуса
    const yawC = m * (-0.45 * wind + 0.5 * strike)
    blendE(pose, B.chest, 0.05 + 0.12 * strike, yawC, 0, w)
    blendE(pose, B.spine, 0.08 * strike, yawC * 0.5, 0, w)
    blendE(pose, B.head, -0.1 * strike, -yawC * 0.7, 0, w)
    blendE(pose, ua, lerp(0.35, -1.5, strike) - 0.25 * wind, 0, -m * lerp(0.35, 0.05, strike), w)
    blendE(pose, fa, lerp(-2.1, -0.08, strike), 0, 0, w)
    blendE(pose, ua2, -0.55, 0, m * 0.2, w)
    blendE(pose, fa2, -1.9, 0, 0, w)
  }
  pose.off[2] += 0.07 * M.lam * strike * w * (1 - M.amp)
  pose.off[1] -= 0.03 * M.lam * w * (1 - M.amp)
}
function blendE(pose, b, x, y, z, w) {
  _q.fromArray(pose.q, b * 4)
  _q2.setFromEuler(_e.set(x, y, z, 'YXZ'))
  _q.slerp(_q2, w).toArray(pose.q, b * 4)
}

// ---------- падение кодом (без рэгдолла) ----------
// Колени подкашиваются, тело валится вокруг стоп назад (или вперёд), отскок и покой.
function fallPose(M) {
  const F = M.F, pose = M.pose, f = M.fall, t = f.t
  const buckle = smooth(0, 0.32, t)
  const k = Math.min(1, Math.max(0, (t - 0.18) / 0.55))
  const th = (Math.PI / 2 - 0.06) * k * k * f.back * -1
  const bounce = t > 0.73 ? Math.sin(Math.min(1, (t - 0.73) / 0.3) * Math.PI) * 0.06 * Math.exp(-(t - 0.73) * 4) : 0
  const pivot = _v.set(0, F.ankleH * 0.6, -f.back * 0.05)
  jointOf(F, B.pelvis, _pel)
  const drop = (F.thigh + F.shin) * 0.22 * buckle * (1 - k)
  const rel = _j0.set(0, _pel.y - drop - pivot.y, 0)
  rel.applyAxisAngle(_j1.set(1, 0, 0), th)
  const lie = 0.12 * F.k.wide
  const y = Math.max(lie, pivot.y + rel.y) + bounce
  pose.off[0] = f.side * 0.05 * k; pose.off[1] = y - _pel.y; pose.off[2] = pivot.z + rel.z
  setE(pose, B.pelvis, th + (f.back > 0 ? -0.15 : 0.1) * buckle * (1 - k), f.side * 0.25 * k, f.side * 0.12 * k)
  const curl = (f.back > 0 ? 0.25 : -0.1)
  setE(pose, B.spine, 0.35 * buckle * (1 - k) + curl * k, 0, 0)
  setE(pose, B.chest, 0.15 * buckle * (1 - k) + curl * 0.5 * k, 0, 0)
  setE(pose, B.neck, 0.2 * buckle - (f.back > 0 ? 0.2 : -0.2) * k, 0, 0)
  setE(pose, B.head, 0.15 * buckle, f.side * 0.7 * k, f.side * 0.2 * k)
  for (const s of [0, 1]) {
    const [th1, sh, ft] = LEG[s], [ua, fa, ha] = ARM[s]
    const knee = 1.1 * buckle * (1 - k) + (s === (f.side > 0 ? 0 : 1) ? 0.55 : 0.12) * k
    setE(pose, th1, -knee * 0.75 - (f.back > 0 ? 0 : 0.2) * k, 0, SIDE[s] * 0.12 * k)
    setE(pose, sh, knee, 0, 0)
    setE(pose, ft, 0.3 * k, 0, 0)
    // руки безвольно вдоль тела (не «снежный ангел»): плечи чуть от корпуса, локти согнуты по-разному,
    // рука со стороны падения ложится на живот (на спину) или под грудь (лицом вниз)
    const lead = s === (f.side > 0 ? 0 : 1)
    // на спине руки лежат на земле по бокам (слегка назад), лицом вниз — чуть вперёд; локти согнуты немного
    const up = f.back > 0 ? (lead ? 0.05 : 0.18) : (lead ? -0.22 : -0.05)
    setE(pose, ua, up * k - 0.35 * buckle * (1 - k), 0, SIDE[s] * (0.24 * k + 0.18 * buckle * (1 - k)))
    setE(pose, fa, -0.3 - (lead ? 0.35 : 0.1) * k, 0, 0)
    setE(pose, ha, -0.25 - 0.2 * k, 0, SIDE[s] * 0.1 * k)
  }
}

// ---------- кадр ----------
export function stepMotion(M, dt) {
  dt = Math.min(0.1, Math.max(0, dt))
  M.t += dt
  M.flash = Math.max(0, M.flash - dt / 0.14)
  if (M.dead) {
    M.gunW = 0
    if (M.fall && !M.ragdoll) { M.fall.t = Math.min(1.4, M.fall.t + dt); fallPose(M) }
    return M.pose
  }
  M.v += (Math.max(0, M.vT) - M.v) * (1 - Math.exp(-dt / 0.25))
  locomotion(M, dt)
  armsPose(M, dt)
  // поза вида поверх шага (монстры: руки вперёд у зомби, тяжёлая стойка чудища, студень)
  if (M.kindPose) M.kindPose(M, dt)
  if (M.act) {
    M.act.t += dt
    if (!(M.actPose && M.actPose(M, M.act))) attackPose(M, M.act)
    if (M.act.t >= M.act.dur) M.act = null
  }
  // пружина удара: корпус и голова откидываются от удара и возвращаются
  // мягче и дольше (~0,5 с), в стойке ещё колени проседают и шаг назад
  const h = M.hitS
  h.pv += (-100 * h.p - 9.5 * h.pv) * dt; h.p += h.pv * dt
  h.rv += (-100 * h.r - 9.5 * h.rv) * dt; h.r += h.rv * dt
  if (Math.abs(h.p) + Math.abs(h.r) > 1e-4) {
    const P = Math.max(-0.65, Math.min(0.65, h.p)), R = Math.max(-0.55, Math.min(0.55, h.r)), still = 1 - M.amp
    mulE(M.pose, B.spine, P * 0.4, 0, R * 0.4)
    mulE(M.pose, B.chest, P * 0.6, R * 0.45, R * 0.55)
    mulE(M.pose, B.head, P * 0.8, 0, R * 0.7)
    for (const s of [0, 1]) { mulE(M.pose, ARM[s][0], -P * 0.7, 0, SIDE[s] * Math.abs(P) * 0.35); mulE(M.pose, ARM[s][1], -Math.abs(P) * 0.6, 0, 0) }
    M.pose.off[1] -= Math.abs(P) * (0.05 + 0.06 * still) * M.lam
    M.pose.off[2] += P * (0.04 + 0.07 * still) * M.lam
  }
  // ствол в двух руках (винтовка, пистолет в прицеле): кисти на рукоять и цевьё (IK), последним
  if (M.hold) gunRig(M, dt)
  else M.gunW = 0
  return M.pose
}
