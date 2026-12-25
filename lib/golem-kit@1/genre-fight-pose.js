/*
 * genre-fight-pose.js: движения бойца файтинга в 3D. Живые клипы набора (джеб, кросс, падение, подъём) и свои ключевые
 * позы (genre-fight-keys.js): таз, наклон, стопы, кулаки и направление клинка, руки и ноги решает IK двух костей.
 * Ключи пекутся один раз (bakePoses), дальше каждый кадр только смесь поз.
 *
 *   const B = bakePoses(K, makeRig(K, 'male'))     // позы одни на оба пола: повороты и доля роста
 *   const A = makeActor(B, { weapon: 'one' })      // one, two, bow, '' (кулаки)
 *   A.step(p, dt, kind) -> { pose, spinX, spinY, act, k, trail }
 */
import { makePose, copyPose, sample, blend } from './genre-fight-rig.js'
import { KEYS, ACTS, W_ACTS, B_ACTS } from './genre-fight-keys.js'

const U = 0.0183, RAD = Math.PI / 180

// ---------- печь: ключи в позы ----------
export function bakePoses(K, R, two = 0) {
  const T = K.THREE, M = K.moves, out = {}, info = {}, bone = R.bone
  const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), q = () => new T.Quaternion(), X = v(1, 0, 0), Y = v(0, 1, 0)
  const rot = (yaw, lean) => q().setFromAxisAngle(X, lean * RAD).multiply(q().setFromAxisAngle(Y, yaw * RAD))
  const at = (b) => b.getWorldPosition(v()), wq = (b) => b.getWorldQuaternion(q())
  // Поворот кости в мире на dq и поворот кости в мире до want.
  const turn = (b, dq) => { const p = wq(b.parent); b.quaternion.premultiply(p.clone().invert().multiply(dq).multiply(p)); b.updateWorldMatrix(false, true) }
  const face = (b, want) => { b.quaternion.copy(wq(b.parent).invert().multiply(want)); b.updateWorldMatrix(false, true) }
  const between = (a, b) => q().setFromUnitVectors(a, b)
  function reach(a, b, c, target, pole) {
    const A = at(a), B = at(b), C = at(c), l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = target.clone().sub(A)
    const L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.004, d.length()))
    d.normalize()
    const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
    const mid = A.clone().addScaledVector(d, ca * l1).addScaledVector(n, sa * l1), end = A.clone().addScaledVector(d, L)
    turn(a, between(B.sub(A).normalize(), mid.sub(A).normalize()))
    const B2 = at(b)
    turn(b, between(at(c).sub(B2).normalize(), end.sub(B2).normalize()))
  }
  R.group.position.set(0, 0, 0); R.group.rotation.set(0, 0, 0); R.group.scale.set(1, 1, 1); R.group.updateMatrixWorld(true)
  // Ось клинка в кисти: поперёк ладони, от мизинца к указательному.
  const axis = {}
  for (const s of ['l', 'r']) axis[s] = at(bone['index_01_' + s]).sub(at(bone['pinky_01_' + s])).normalize().applyQuaternion(wq(bone['hand_' + s]).invert())
  const read = () => ({ lf: at(bone.foot_l), rf: at(bone.foot_r), lh: at(bone.hand_l), rh: at(bone.hand_r), hip: at(bone.pelvis), lfq: wq(bone.foot_l), rfq: wq(bone.foot_r), hq: wq(bone.Head) })
  const place = (a, old, ankle) => (a[3] ? old.clone().add(v((a[2] || 0) * U, a[1] * U, a[0] * U)) : v((a[2] || 0) * U, a[1] * U + ankle, a[0] * U))

  function body(k, b, stand) {
    if (k.hip || k.yaw || k.lean) {
      const h = !k.hip ? b.hip : k.hip[2] ? b.hip.clone().add(v(0, k.hip[1] * U, k.hip[0] * U)) : v(b.hip.x, k.hip[1] * U, k.hip[0] * U)
      bone.pelvis.position.copy(bone.pelvis.parent.worldToLocal(h.clone())); bone.pelvis.updateWorldMatrix(false, true)
      turn(bone.pelvis, rot(k.yaw || 0, (k.lean || 0) * 0.35))
    }
    if (k.lean || k.twist) for (const n of ['spine_01', 'spine_02', 'spine_03']) turn(bone[n], rot((k.twist || 0) / 3, ((k.lean || 0) * 0.65) / 3))
    // Голова смотрит на соперника, куда бы ни повернулся корпус.
    const want = rot(k.head ? k.head[1] : 0, k.head ? k.head[0] : 0).multiply(stand.hq)
    turn(bone.neck_01, q().slerp(want.clone().multiply(wq(bone.Head).invert()), 0.45)); face(bone.Head, want)
  }
  function leg(s, k, b, stand) {
    const ank = stand[s + 'f'].y, to = k[s + 'f'] ? place(k[s + 'f'], b[s + 'f'], ank) : b[s + 'f'].clone(), toe = k[s + 't'] || 0, sg = s === 'l' ? 1 : -1
    const foot = bone['foot_' + s], raised = to.y > ank + 8 * U, yaw = (k.yaw || 0) * RAD, keep = foot.quaternion.clone()
    if (!raised) to.y += Math.sin(Math.max(0, toe) * RAD) * 0.1
    reach(bone['thigh_' + s], bone['calf_' + s], foot, to, v(Math.sin(yaw) + sg * 0.25, raised ? 0.5 : 0.12, Math.cos(yaw)).normalize())
    if (!raised) return face(foot, rot((k.yaw || 0) * 0.45, toe).multiply(stand[s + 'fq']))
    foot.quaternion.copy(keep); foot.updateWorldMatrix(false, true)
    const side = at(foot).sub(at(bone['calf_' + s])).normalize().cross(v(Math.sin(yaw), 0, Math.cos(yaw)))
    if (toe && side.lengthSq() > 0.05) turn(foot, q().setFromAxisAngle(side.normalize(), toe * RAD * 0.6))
  }
  function arm(s, k, b) {
    if (!k[s + 'h']) return
    const to = place(k[s + 'h'], b[s + 'h'], 0), sg = s === 'l' ? 1 : -1, sh = at(bone['upperarm_' + s])
    reach(bone['upperarm_' + s], bone['lowerarm_' + s], bone['hand_' + s], to, v(sg * 0.55, to.y > sh.y + 0.15 ? -0.2 : -1, to.distanceTo(sh) > 0.4 ? -0.5 : -0.35).normalize())
  }
  function bake(name) {
    if (out[name]) return out[name]
    const k = KEYS[name], P = makePose(M), clip = Array.isArray(k.from)
    if (clip) sample(M, k.from[0], k.from[1], P); else copyPose(bake(k.from), P)
    R.set(P); R.group.updateMatrixWorld(true)
    const b = read(), stand = info.stand || (info.stand = b), w = k.w || (!clip && info[k.from].w) || null
    body(k, b, stand)
    for (const s of ['l', 'r']) { if (!clip) leg(s, k, b, stand); arm(s, k, b) }
    if (w) {
      const a = w[0] * RAD, c = Math.cos(w[1] * RAD), h = bone.hand_r
      turn(h, between(axis.r.clone().applyQuaternion(wq(h)), v(Math.sin(w[1] * RAD), Math.sin(a) * c, Math.cos(a) * c)))
      // Двуручное: левая рука на древке в two метрах от правой вдоль клинка.
      if (two) { const sh = at(bone.upperarm_l), to = at(h).add(v(Math.sin(w[1] * RAD), Math.sin(a) * c, Math.cos(a) * c).multiplyScalar(two)); to.x += 0.03; reach(bone.upperarm_l, bone.lowerarm_l, bone.hand_l, to, v(0.6, to.y > sh.y + 0.15 ? -0.2 : -1, -0.35).normalize()) }
    }
    info[name] = { ...read(), w }
    out[name] = R.get(P)
    return P
  }
  for (const n of Object.keys(KEYS)) bake(n)
  return { M, pose: out, axis }
}

// ---------- кадр бойца ----------
const ease = (t) => t * t * (3 - 2 * t), snap = (t) => 1 - (1 - t) * (1 - t)
const LAY = { fall: 1, down: 1, ko: 1 }
// Фаза удара: замах 0..1, удар 1..2, возврат 2..3.
export function movePhase(mv) {
  const S = Math.max(1, mv.s || 1), A = Math.max(1, mv.a || 1), Z = Math.max(1, mv.r || 1), t = mv.t || 0
  return t < S ? t / S : t < S + A ? 1 + (t - S) / A : Math.min(3, 2 + (t - S - A) / Z)
}
export function makeActor(B, o = {}) {
  const M = B.M, bow = o.weapon === 'bow', armed = !!o.weapon && !bow, table = bow ? B_ACTS : armed ? W_ACTS : ACTS
  const cur = makePose(M), from = makePose(M), last = makePose(M), res = { pose: last, spinX: 0, spinY: 0, act: 'idle', k: 0, trail: false }
  let key = '', fade = 1, fadeT = 0.08, clock = Math.random() * 2, dashT = 0, dashDir = 1, hit = 'hitH', downT = 0, hits = 0
  copyPose(B.pose[table.idle.keys[0]], last)
  const P = (k) => B.pose[k]
  function loop(a, t) { const n = a.keys.length, f = ((((t / a.loop) % 1) + 1) % 1) * n, i = Math.floor(f) % n; blend(P(a.keys[i]), P(a.keys[(i + 1) % n]), ease(f - Math.floor(f)), cur) }
  function phase(a, k) {
    if (a.clip) { const c = a.clip, i = Math.min(2, Math.floor(k)), u = k - i; sample(M, c[0], c[i + 1] + (c[i + 2] - c[i + 1]) * (i ? u : u * u), cur); return }
    const L = a.keys
    let i = 0
    while (i < L.length - 1 && L[i + 1][0] <= k) i++
    if (i >= L.length - 1) { copyPose(P(L[L.length - 1][1]), cur); return }
    const to = L[i + 1][0], u = (k - L[i][0]) / (to - L[i][0] || 1)
    blend(P(L[i][1]), P(L[i + 1][1]), to >= 1 && to <= 1.3 ? snap(u) : ease(u), cur)
  }
  const turns = (s, k) => (s ? s[2] * Math.max(0, Math.min(1, (k - s[0]) / (s[1] - s[0]))) * RAD : 0)
  // Что делает боец: [действие, ключ смены, секунды перехода].
  function pick(p, kind) {
    const mv = p.move
    if (p.st === 'attack' && mv) {
      const n = mv.n, own = { rise: 'uppercut', rush: 'rush', super: 'super' }[n]
      let a = own ? kind || own : n
      if (!table[a]) a = own || 'hp'
      return [a, a + p.mid, 0.045]
    }
    if (LAY[p.st]) return ['lay', 'lay', 0.07]
    if (p.st === 'getup') return ['getup', 'getup', 0.07]
    if (p.st === 'hit') { const a = p.stun > 30 ? 'dizzy' : p.low ? 'chit' : hit; return [a, 'hit' + hits + (a === 'dizzy' ? 'd' : ''), a === 'dizzy' ? 0.2 : 0.04] }
    if (p.st === 'block') return [p.low ? 'cblock' : 'block', p.low ? 'cblock' : 'block', 0.05]
    if (p.st === 'win') return ['win', 'win', 0.25]
    if (p.st === 'air') return ['air', 'air', 0.08]
    if (dashT > 0 && p.st === 'stand') { const a = dashDir > 0 ? 'dash' : 'back'; return [a, a, 0.06] }
    if (p.st === 'crouch') return [p.guard ? 'cblock' : 'crouch', p.guard ? 'cblock' : 'crouch', 0.09]
    if (p.guard) return ['block', 'block', 0.08]
    return p.walk ? ['walk', 'walk', 0.1] : ['idle', 'idle', 0.12]
  }
  function air(p) { const u = Math.max(-1, Math.min(1, (p.vy || 0) / 7)), w = armed ? 'w_' : ''; blend(P(w + 'tuck'), P(u > 0 ? w + 'up' : armed ? 'w_up' : 'fall'), Math.abs(u), cur) }
  // Падение: клип отлёта, пока летит, потом лежит.
  function lay(p, dt) {
    downT += dt
    const fly = p.y > 0.5
    sample(M, 'Hit_Knockback', fly ? Math.min(0.36, 0.06 + downT * 0.75) : Math.min(0.83, Math.max(0.4, 0.36 + downT * 0.5)), cur)
    if (fly) cur.p[2] -= Math.max(0, cur.p[2] - 0.35) * 0.75
  }
  return {
    /** Удар принят: kind hitH (в голову) или hitB (в корпус). */
    hit(kind) { hit = kind; hits++ },
    dash(dir) { dashT = 0.2; dashDir = dir },
    step(p, dt, kind) {
      clock += dt; if (dashT > 0) dashT -= dt
      const [name, id, f] = pick(p, kind), a = table[name], k = p.st === 'attack' && p.move ? movePhase(p.move) : 0
      if (id !== key) { if (id === 'lay') downT = 0; copyPose(last, from); fade = 0; fadeT = f; key = id }
      res.spinX = res.spinY = 0
      if (name === 'air') air(p)
      else if (name === 'lay') lay(p, dt)
      else if (name === 'getup') sample(M, 'LayToIdle', 0.35 + (1 - Math.max(0, p.timer || 0) / 16) * 1.1, cur)
      else if (a.loop) loop(a, name === 'walk' && p.walk < 0 ? -clock : clock)
      else { phase(a, k); res.spinX = turns(a.spinX, k); res.spinY = turns(a.spinY, k) }
      if (name === 'dizzy') blend(cur, P('hitB'), 0.25 + Math.sin(clock * 5) * 0.12, cur)
      fade = Math.min(1, fade + dt / fadeT)
      if (fade < 1) blend(from, cur, ease(fade), last); else copyPose(cur, last)
      res.act = name; res.k = k; res.trail = !!(a && a.trail) && k > 0.55 && k < 2.25
      return res
    },
  }
}
