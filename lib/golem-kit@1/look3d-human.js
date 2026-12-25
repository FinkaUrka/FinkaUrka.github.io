/*
 * look3d-human.js: люди кодом для 3D-игр (этап 1, рядом со старыми L.character и L.crowd; они остаются по умолчанию).
 *
 *   import { makeHumans } from '/lib/golem-kit@1/look3d-human.js'
 *   const H = makeHumans(L)                         // L из look3d(): стиль, сцена, камера, качество
 *   const p = H.add({ seed: 7, gender: 'f', top: 'jacket', at: [0, 0, 0], yaw: 0 })
 *   p.play('walk') | p.play('run') | p.play('idle')  // скорость шага (идёт сам, лицом по yaw; 0 — в −Z)
 *   p.attack() | p.attack({ kind: 'swing' }) | p.hit({ from: врага позиция }) | p.die({ from }) | p.revive()
 *   p.die({ dir: { x, z }, power, up, slump })    // dir — куда летел удар (мир), up — подброс (взрыв), slump — оседает
 *   const c = H.crowd({ count: 60, center: [0, 0], radius: 14 })   // бродят сами (look3d-human-crowd.js)
 *   в цикле: H.update(dt)                           // до L.render
 *
 * Тело (look3d-human-body.js) одно на стиль: вся толпа рисуется одним вызовом на ступень детализации (вблизи и вдали),
 * плюс обводка у мульта и тень. Поза, палитра и одежда каждого — строка текстуры (look3d-human-mat.js). Стили: toon,
 * real, clay, voxel, neon (остальные стили набора — ближайшим). Свой ход: p.drive = false, игра двигает p.position
 * сама, скорость шага считается по смещению (ноги не скользят). Привязать оружие: p.bone('handR', matrix4).
 */
import * as THREE from 'three'
import { BONE_COUNT, B, frameOf, humanStyle, forward, packSkin, placeMatrix, jointOf } from './look3d-human-skel.js'
import { personLook } from './look3d-human-look.js'
import { humanGeometry } from './look3d-human-body.js'
import { humanMaterials, POSE_W, PAL, PAL_AT, PAR_AT } from './look3d-human-mat.js'
import { makeMotion, stepMotion, act } from './look3d-human-motion.js'
import { makeRagdoll, stepRagdoll, RP, RP_COUNT } from './look3d-human-ragdoll.js'
import { makeCrowd } from './look3d-human-crowd.js'
import { makeGear, gripMatrix, muzzleOf } from './look3d-human-gear.js'
import { holdOf, kick } from './look3d-human-arms.js'
import { monsterLook, kindOf, BODY_OF } from './look3d-human-kinds.js'
import { setupKind } from './look3d-human-monster-motion.js'
import { beastLook, beastKindOf } from './look3d-beast-look.js'
import { beastFrame, isBeast } from './look3d-beast-skel.js'
import { makeBeastMotion } from './look3d-beast-motion.js'
import { feetFor, feetOn, groundCache } from './look3d-feet.js'

export const MAX_PEOPLE = 128
const ACTS_ANY = { lunge: 1, claw: 1, slam: 1, bite: 1, leap: 1, swipe: 1, rear: 1, gore: 1 }
// Движения: у зверя свои (look3d-beast-motion.js), у людей и монстров — look3d-human-motion.js.
const actOf = (M) => M.actFn || act
const stepOf = (M) => M.stepFn || stepMotion
// Скорости шага на метр роста стиля (м/с): идёт, бежит.
export const SPEED = { idle: 0, walk: 1.35, run: 3.7 }
// Ступени качества: до какой дали детально, рэгдоллов сразу, тень у дальних.
export const TIERS = {
  high: { near: 22, rag: 6, farShadow: true, animFar: 1 },
  mid: { near: 15, rag: 4, farShadow: false, animFar: 3 },
  low: { near: 10, rag: 2, farShadow: false, animFar: 3 },
}
// Кто двигает человека: self — идёт сам со скоростью p.speed; game — игра ставит p.position, шаг по смещению;
// still — стоит на месте и шагает со скоростью p.speed (беговая дорожка стенда).
export const driveOf = (d) => (d === 'game' || d === false ? 'game' : d === 'still' ? 'still' : 'self')
export const capOf = (n) => Math.max(1, Math.min(MAX_PEOPLE, Math.ceil((+n || 64) / 16) * 16))

const _col = new THREE.Color()
const _sph = new THREE.Sphere(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4()
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3()
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3()
const _gm = new THREE.Matrix4(), _gm2 = new THREE.Matrix4()

function instGeo(base, cap) {
  const g = new THREE.InstancedBufferGeometry()
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])
  g.setIndex(base.index)
  const rows = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
  rows.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('hRow', rows)
  g.instanceCount = 0
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  return g
}

export function makeHumans(L, o = {}) {
  const Golem = globalThis.Golem
  const look = L.look || (Golem && Golem.looks ? Golem.looks.get(o.style || 'toon', o.setting) : null)
  if (!look) throw new Error('makeHumans: нужен L из look3d() или Golem.looks')
  const style = humanStyle(o.style || look.style)
  const F = frameOf(style)
  const cap = capOf(o.max)
  const data = new Float32Array(POSE_W * cap * 4)
  const tex = new THREE.DataTexture(data, POSE_W, cap, THREE.RGBAFormat, THREE.FloatType)
  tex.minFilter = tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  const mats = humanMaterials(look, tex, { night: () => !!(L.real && L.real.time === 'night') })
  const group = new THREE.Group()
  group.name = 'golem-humans'
  // Тело вида (люди и зомби — human, монстры — свои): по пачке на тело и ступень, заводятся с первым такого вида.
  const bodies = {}
  // o.bodies (optional): own body geometries of a game, { name: (style, lod) => BufferGeometry in the attributes of
  // look3d-human-body.js }, used by add({ body: name }) on the human skeleton of the style. Without it nothing changes.
  const own = o.bodies && typeof o.bodies === 'object' ? o.bodies : null
  const ownBody = (name) => (own && typeof name === 'string' && typeof own[name] === 'function' ? name : '')
  const makeLods = (body) => [0, 1].map((lod) => {
    const g = instGeo(ownBody(body) ? own[body](style, lod) : humanGeometry(style, lod, body), cap)
    const mesh = new THREE.Mesh(g, mats.main)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.customDepthMaterial = mats.depth
    mesh.name = 'golem-humans-' + body + lod
    group.add(mesh)
    let hull = null
    if (mats.hull) { hull = new THREE.Mesh(g, mats.hull); hull.frustumCulled = false; group.add(hull) }
    return { g, mesh, hull, rows: g.attributes.hRow, n: 0 }
  })
  const lodsOf = (body) => bodies[body] || (bodies[body] = makeLods(body))
  lodsOf('human')
  const allLods = () => Object.values(bodies).flat()
  // Предметы в руке (пистолет, винтовка, дубинка): по сетке экземпляров на вид на всю толпу.
  const gear = makeGear(look, cap)
  group.add(gear.group)
  if (L.scene && o.add !== false) L.scene.add(group)
  const people = []
  const free = []
  for (let i = cap - 1; i >= 0; i--) free.push(i)
  let tier = TIERS[L.quality] || TIERS.mid
  // nearK: камера далеко, а люди на экране крупные (вид сверху) — ближняя ступень дальше
  const nearK = o.nearScale > 0 ? o.nearScale : 1
  let frame = 0
  let ragLive = 0
  const world = () => Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4())
  // Ноги по земле (look3d-feet.js): o.ground (x, z, y) => высота | null, иначе рельеф L.heightAt, пока тело стоит на нём;
  // o.feet: false или ?gfeet=0 — прежние ноги по ровной плоскости тела.
  const feetOK = o.feet !== false && feetOn()
  let groundFn = typeof o.ground === 'function' ? o.ground : null
  // рельеф с кэшем по клетке 3 см (ступня на опоре стоит на месте); новый L.heightAt — новый кэш
  let land = null, landSrc = null
  const landOf = () => { if (typeof L.heightAt !== 'function') return null; if (landSrc !== L.heightAt) { landSrc = L.heightAt; land = groundCache(landSrc) } return land }

  function writeLook(p) {
    const lk = p.look, o4 = p.row * POSE_W * 4, c = lk.colors
    const put = (i, hex) => { _col.set(hex); const k = o4 + (PAL_AT + i) * 4; data[k] = _col.r; data[k + 1] = _col.g; data[k + 2] = _col.b; data[k + 3] = 1 }
    put(PAL.skin, c.skin); put(PAL.hair, c.hair); put(PAL.top, c.top); put(PAL.bottom, c.bottom); put(PAL.shoes, c.shoes)
    put(PAL.accent, c.accent); put(PAL.gear, c.gear); put(PAL.eye, c.eye); put(PAL.pack, c.pack)
    put(PAL.horn, c.horn || '#e8dcc0'); put(PAL.shell, c.shell || '#5a4a3a'); put(PAL.glow, c.glow || c.accent)
    const a = o4 + PAR_AT * 4
    data[a] = lk.fem; data[a + 1] = lk.fat; data[a + 2] = lk.neck; data[a + 3] = lk.sleeve
    data[a + 4] = lk.pants; data[a + 5] = lk.mask; data[a + 6] = 0; data[a + 7] = style === 'neon' ? 1 : 0
    // зомби: рваная одежда, пятна кожи, кровь (look3d-human-mat.js); свечение
    data[a + 9] = lk.torn || 0; data[a + 10] = lk.rot || 0; data[a + 11] = lk.blood || 0; data[a + 12] = lk.glowK || 0
  }

  function add(opts = {}) {
    if (!free.length) { try { console.warn('[golem-kit] humans: предел', cap, 'человек') } catch (_) {} return null }
    const row = free.pop()
    const seed = opts.seed !== undefined ? opts.seed : Math.floor(Math.random() * 1e6)
    // вид: человек или монстр (look3d-human-kinds.js); тело вида — своя пачка и свои пропорции (pF)
    // зверь на четырёх ногах (look3d-beast-*.js): свой скелет, тело и движения в той же толпе
    const lk = beastKindOf(opts.kind) ? beastLook(seed, opts, style) : kindOf(opts.kind) === 'human' ? { ...personLook(seed, opts, style), kind: 'human', body: 'human' } : monsterLook(seed, opts, style)
    // голова крупнее или мельче (make_character: head 0,75..1,4)
    if (+opts.head > 0) lk.headK = (lk.headK || 1) * Math.min(1.4, Math.max(0.75, +opts.head))
    const mine = !lk.beast && lk.kind === 'human' ? ownBody(opts.body) : ''
    const body = mine || (lk.beast ? lk.body : BODY_OF[lk.kind] || 'human')
    const pF = body === 'human' || mine ? F : isBeast(body) ? beastFrame(style, body) : frameOf(style, body)
    const scale = lk.height / pF.height
    const at = opts.at || [0, 0, 0]
    lodsOf(body)
    const p = {
      row, seed, look: lk, scale, F: pF, style, kind: lk.kind, body,
      position: new THREE.Vector3(at[0], at[1] || 0, at[2] || 0),
      yaw: opts.yaw || 0, speed: 0, drive: driveOf(opts.drive), visible: true,
      M: lk.beast ? makeBeastMotion(pF, lk) : setupKind(makeMotion(pF, lk), lk), world: world(), rag: null, far: false, dist: 0, acc: 0, last: null,
      play(name) {
        if (name === 'attack' || name === 'swing' || ACTS_ANY[name]) return p.attack({ kind: name })
        if (name === 'hit') return p.hit()
        if (name === 'die') return p.die()
        if (name === 'revive') return p.revive()
        if (SPEED[name] !== undefined) p.speed = SPEED[name] * p.scale
        return p
      },
      // a.kind: 'attack' (у монстра — приём вида), 'swing', 'lunge', 'claw', 'slam'
      attack(a = {}) { actOf(p.M)(p.M, a.kind || 'attack', a); return p },
      hit(a = {}) { actOf(p.M)(p.M, 'hit', { dir: bodyDir(p, a), power: a.power }); return p },
      die(a = {}) { dieOf(p, a); return p },
      revive() { if (p.rag && !p.rag.done) ragLive--; p.rag = null; actOf(p.M)(p.M, 'revive'); return p },
      get dead() { return p.M.dead },
      get moving() { return p.M.amp > 0.1 },
      // Предмет в правой руке: 'pistol' | 'rifle' | 'club' | '' (look3d-human-gear.js рисует его у кисти).
      get hold() { return p.M.hold },
      set hold(v) { p.M.hold = p.M.beast ? '' : holdOf(v) },
      // Присед (рост ~0,64 стоячего): p.crouch = true.
      get crouch() { return p.M.crouchT > 0.5 },
      set crouch(v) { p.M.crouchT = v ? 1 : 0 },
      // Прицел в точку мира (Vector3 или {x, y, z}); null — опустить. Корпус, голова и руки к цели.
      aim(at) { p.aimAt = at ? (p.aimAt || new THREE.Vector3()).set(at.x, at.y, at.z) : null; p.M.aimOn = !!at; return p },
      // Выстрел: отдача; вернёт дуло в мире (для вспышки), без ствола — кисть.
      shoot(power = 1, out) { kick(p.M, power); return p.muzzle(out) },
      muzzle(out = new THREE.Vector3()) { const m = muzzleOf(p.M.hold); return m ? out.set(m[0], m[1], m[2]).applyMatrix4(gunWorld(p, _gm)) : out.setFromMatrixPosition(p.world[B.handR]) },
      // Мировая матрица предмета в руке (ствол +Z).
      gearMatrix(out = new THREE.Matrix4()) { return gunWorld(p, out) },
      // Мировая матрица кости (для оружия в руке и т. п.).
      bone(name, out = new THREE.Matrix4()) { return out.copy(p.world[B[name] !== undefined ? B[name] : 0]) },
      remove() { remove(p) },
    }
    p.hold = opts.hold || opts.weapon || ''
    if (opts.crouch) p.crouch = true
    if (opts.speed !== undefined) p.speed = opts.speed
    else if (opts.move) p.play(opts.move)
    writeLook(p)
    people.push(p)
    tex.needsUpdate = true
    return p
  }

  function remove(p) {
    const i = people.indexOf(p)
    if (i < 0) return
    if (p.rag && !p.rag.done) ragLive--
    people.splice(i, 1)
    free.push(p.row)
  }

  // Предмет в мире: в кисти (gripMatrix) или ствол в осях груди (две руки, M.gunL), между ними по доле M.gunW.
  function gunWorld(p, out) {
    const w = p.M.gunW || 0
    if (w < 0.999 || !p.M.gunL) gripMatrix(p.F, p.M.hold, p.world[B.handR], out)
    if (w <= 0.001 || !p.M.gunL || p.rag) return out
    _gm2.multiplyMatrices(p.world[B.chest], p.M.gunL)
    if (w >= 0.999) return out.copy(_gm2)
    out.decompose(_v, _q, _s); _gm2.decompose(_w, _q2, _x)
    return out.compose(_v.lerp(_w, w), _q.slerp(_q2, w), _s.lerp(_x, w))
  }

  // Направление удара (мир) -> пространство тела (перёд +Z).
  function bodyDir(p, a) {
    let dx = 0, dz = 0
    if (a.dir) { dx = a.dir.x; dz = a.dir.z }
    else if (a.from) { dx = p.position.x - a.from.x; dz = p.position.z - a.from.z }
    else { const t0 = p.yaw + Math.PI; dx = -Math.sin(t0); dz = -Math.cos(t0) } // по умолчанию удар спереди
    const th = p.yaw + Math.PI, c = Math.cos(th), s = Math.sin(th)
    return { x: dx * c - dz * s, z: dx * s + dz * c }
  }

  // Смерть: ближним рэгдолл (пока хватает предела), остальным падение кодом.
  function dieOf(p, a) {
    if (p.M.dead) return
    const d = bodyDir(p, a)
    actOf(p.M)(p.M, 'die', { dir: d })
    const want = a.ragdoll !== undefined ? a.ragdoll : o.ragdoll !== false
    // слизню рэгдолл не нужен (ног не видно), падает кодом
    if (!want || p.body === 'blob' || p.M.beast || ragLive >= tier.rag || p.dist > tier.near * nearK * 1.5) return
    const pts = new Float64Array(RP_COUNT * 3)
    // кости по текущей позе (человек мог ещё не обновиться ни разу)
    forward(p.F, p.M.pose, placeMatrix(p.position.x, p.position.y, p.position.z, p.yaw, p.scale), p.world)
    jointsOf(p, pts)
    const th = p.yaw + Math.PI
    const fwd = p.M.v * p.scale
    let vx = Math.sin(th) * fwd, vz = Math.cos(th) * fwd
    const l = Math.hypot(d.x, d.z) || 1, c = Math.cos(th), s = Math.sin(th)
    const push = (a.power || 1) * 3.2 * p.scale
    vx += ((d.x * c + d.z * s) / l) * push; vz += ((-d.x * s + d.z * c) / l) * push
    // up: подброс (взрыв), slump: оседает на месте (тело сразу мягкое, колени подламываются)
    p.rag = makeRagdoll(pts, p.scale, { vx, vy: (a.up !== undefined ? a.up : 0.8) * p.scale, vz }, a.slump ? { stiff: 0 } : undefined)
    ragLive++
  }

  // Мировые точки рэгдолла по текущим костям.
  function jointsOf(p, out) {
    const w = p.world, F = p.F
    const put = (i, b, lx = 0, ly = 0, lz = 0) => { _v.set(lx, ly, lz).applyMatrix4(w[b]); out[i * 3] = _v.x; out[i * 3 + 1] = _v.y; out[i * 3 + 2] = _v.z }
    put(RP.HIP_L, B.thighL); put(RP.HIP_R, B.thighR); put(RP.SPINE, B.chest); put(RP.NECK, B.head)
    put(RP.HEAD, B.head, 0, F.headC[1] - F.headJ, F.headC[2])
    put(RP.SHOULDER_L, B.upperArmL); put(RP.SHOULDER_R, B.upperArmR); put(RP.ELBOW_L, B.foreArmL); put(RP.ELBOW_R, B.foreArmR)
    put(RP.WRIST_L, B.handL); put(RP.WRIST_R, B.handR); put(RP.KNEE_L, B.shinL); put(RP.KNEE_R, B.shinR)
    put(RP.ANKLE_L, B.footL); put(RP.ANKLE_R, B.footR)
    put(RP.TOE_L, B.footL, 0, -F.ankleH * 0.7, F.toeZ * 0.8); put(RP.TOE_R, B.footR, 0, -F.ankleH * 0.7, F.toeZ * 0.8)
  }

  // Кости по точкам рэгдолла: рамы таза и груди, конечности по направлению отрезков.
  function ragWorld(p) {
    const x = p.rag.x, w = p.world, s = p.scale, F = p.F
    const TOE_A = Math.atan2(F.ankleH * 0.7, F.toeZ * 0.8)
    const pt = (i, v) => v.set(x[i * 3], x[i * 3 + 1], x[i * 3 + 2])
    const frame = (b, pos, X, Y) => {
      _y.copy(Y).normalize(); _x.copy(X).addScaledVector(_y, -X.dot(_y)).normalize(); _z.crossVectors(_x, _y)
      w[b].makeBasis(_x, _y, _z).scale(_s.set(s, s, s)).setPosition(pos)
    }
    const hl = pt(RP.HIP_L, new THREE.Vector3()), hr = pt(RP.HIP_R, new THREE.Vector3())
    const mid = hl.clone().add(hr).multiplyScalar(0.5)
    const sp = pt(RP.SPINE, new THREE.Vector3()), nk = pt(RP.NECK, new THREE.Vector3())
    const X = hl.clone().sub(hr), Yp = sp.clone().sub(mid)
    frame(B.pelvis, mid, X, Yp)
    const pelvisUp = jointOf(F, B.pelvis, new THREE.Vector3()).y - F.hipY
    w[B.pelvis].setPosition(mid.clone().add(_v.set(0, pelvisUp * s, 0).applyQuaternion(_q.setFromRotationMatrix(w[B.pelvis]))))
    const sl = pt(RP.SHOULDER_L, new THREE.Vector3()), sr = pt(RP.SHOULDER_R, new THREE.Vector3())
    frame(B.chest, sp, sl.clone().sub(sr), nk.clone().sub(sp))
    // поясница и шея — между соседями
    const between = (b, a, c, from) => {
      _q.setFromRotationMatrix(w[a]); _q2.setFromRotationMatrix(w[c]); _q.slerp(_q2, 0.5)
      _v.copy(jointOf(F, b, new THREE.Vector3())).sub(jointOf(F, from, new THREE.Vector3())).multiplyScalar(s).applyQuaternion(_q.clone())
      w[b].compose(_w.setFromMatrixPosition(w[from]).add(_v), _q, _s.set(s, s, s))
    }
    const hd = pt(RP.HEAD, new THREE.Vector3())
    frame(B.head, nk, sl.clone().sub(sr), hd.clone().sub(nk))
    between(B.spine, B.pelvis, B.chest, B.pelvis)
    between(B.neck, B.chest, B.head, B.chest)
    const limb = (b, from, to, fwdB) => {
      const a = pt(from, new THREE.Vector3()), c = pt(to, new THREE.Vector3())
      const Y = a.clone().sub(c)
      _z.setFromMatrixColumn(w[fwdB], 2)
      const Xv = new THREE.Vector3().crossVectors(Y, _z)
      if (Xv.lengthSq() < 1e-8) Xv.setFromMatrixColumn(w[fwdB], 0)
      frame(b, a, Xv, Y)
    }
    limb(B.upperArmL, RP.SHOULDER_L, RP.ELBOW_L, B.chest); limb(B.foreArmL, RP.ELBOW_L, RP.WRIST_L, B.upperArmL)
    limb(B.upperArmR, RP.SHOULDER_R, RP.ELBOW_R, B.chest); limb(B.foreArmR, RP.ELBOW_R, RP.WRIST_R, B.upperArmR)
    w[B.handL].copy(w[B.foreArmL]).setPosition(pt(RP.WRIST_L, _v)); w[B.handR].copy(w[B.foreArmR]).setPosition(pt(RP.WRIST_R, _v))
    limb(B.thighL, RP.HIP_L, RP.KNEE_L, B.pelvis); limb(B.shinL, RP.KNEE_L, RP.ANKLE_L, B.thighL)
    limb(B.thighR, RP.HIP_R, RP.KNEE_R, B.pelvis); limb(B.shinR, RP.KNEE_R, RP.ANKLE_R, B.thighR)
    for (const [b, a, t, sh] of [[B.footL, RP.ANKLE_L, RP.TOE_L, B.shinL], [B.footR, RP.ANKLE_R, RP.TOE_R, B.shinR]]) {
      const an = pt(a, new THREE.Vector3()), dir = pt(t, new THREE.Vector3()).sub(an).normalize()
      _y.setFromMatrixColumn(w[sh], 1)
      _x.crossVectors(_y, dir).normalize(); _y.crossVectors(dir, _x)
      _m.makeBasis(_x, _y, dir)
      _q.setFromRotationMatrix(_m).multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), -TOE_A))
      w[b].compose(an, _q, _s.set(s, s, s))
    }
  }

  function update(dt, cam = L.camera) {
    frame++
    if (L.quality && TIERS[L.quality]) tier = TIERS[L.quality]
    if (cam) { cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm) }
    const cx = cam ? cam.position.x : 0, cz = cam ? cam.position.z : 0, cy = cam ? cam.position.y : 0
    const lods = allLods()
    for (const l of lods) l.n = 0
    gear.begin()
    for (const p of people) {
      // спрятанный (запас пула игры) не считается вовсе; вернётся — шаг начнётся заново, без скачка скорости
      if (!p.visible) { p.acc = 0; p.last = null; p.lastYaw = undefined; continue }
      p.dist = Math.hypot(p.position.x - cx, p.position.y - cy, p.position.z - cz)
      p.far = p.dist > tier.near * nearK
      // ход сам или скорость по смещению (тогда и направление: вбок, назад)
      const th = p.yaw + Math.PI
      p.drive = driveOf(p.drive)
      // p.dir: куда идёт сам в осях тела (0 вперёд, π назад, π/2 влево); у игры направление по смещению
      const da = p.dir || 0, bx0 = Math.sin(da), bz0 = Math.cos(da)
      if (p.drive === 'self' && !p.M.dead) { const c = Math.cos(th), s = Math.sin(th); p.position.x += (bx0 * c + bz0 * s) * p.speed * dt; p.position.z += (-bx0 * s + bz0 * c) * p.speed * dt }
      else if (p.drive === 'game') {
        if (p.last) {
          const dx = p.position.x - p.last.x, dz = p.position.z - p.last.z, d = Math.hypot(dx, dz)
          // скачок (телепорт, новое место из пула) — не шаг
          const v = dt > 0 && d < 3 ? d / dt : 0
          p.speed += (v - p.speed) * Math.min(1, dt * 12)
          if (d > 1e-5 && d < 3) { const c = Math.cos(th), s = Math.sin(th), bx = dx * c - dz * s, bz = dx * s + dz * c, k = Math.min(1, dt * 8); p.M.dirX += (bx / d - p.M.dirX) * k; p.M.dirZ += (bz / d - p.M.dirZ) * k }
        } else p.last = new THREE.Vector3()
        p.last.copy(p.position)
      }
      if (p.drive !== 'game') { const k = Math.min(1, dt * 8); p.M.dirX += (bx0 - p.M.dirX) * k; p.M.dirZ += (bz0 - p.M.dirZ) * k }
      { const l = Math.hypot(p.M.dirX, p.M.dirZ) || 1; p.M.dirX /= l; p.M.dirZ /= l }
      // скорость поворота (шаги на месте)
      if (p.lastYaw === undefined) p.lastYaw = p.yaw
      let dy = p.yaw - p.lastYaw
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2
      p.lastYaw = p.yaw
      p.M.turn += ((dt > 0 && Math.abs(dy) < 1.5 ? dy / dt : 0) - p.M.turn) * Math.min(1, dt * 10)
      // прицел: поворот и высота цели в осях тела
      if (p.aimAt) {
        const ax = p.aimAt.x - p.position.x, az = p.aimAt.z - p.position.z, c = Math.cos(th), s = Math.sin(th)
        const bx = ax * c - az * s, bz = ax * s + az * c
        p.M.aimYaw = Math.atan2(bx, bz)
        p.M.aimPitch = Math.atan2(p.aimAt.y - (p.position.y + p.F.shY * p.scale * (1 - 0.35 * p.M.crouch)), Math.max(0.3, Math.hypot(ax, az)))
      }
      // ближние двигаются каждый кадр, дальние через 1–2 кадра, невидимые раз в 4 кадра (дешевле)
      p.acc += dt
      const vis = p.visible && (!cam || _fr.intersectsSphere(_sph.set(_v.set(p.position.x, p.position.y + p.look.height * 0.5, p.position.z), p.look.height * 0.75)))
      const every = !vis ? 4 : p.far ? tier.animFar : 1
      if ((frame + p.row) % every === 0 || p.rag) {
        const step = p.acc
        p.acc = 0
        p.M.vT = p.speed / p.scale
        feetFor(p, feetOK && vis && !p.far ? groundFn || landOf() : null, !groundFn)
        stepOf(p.M)(p.M, step)
        if (p.rag) {
          stepRagdoll(p.rag, step, p.position.y)
          ragWorld(p)
          if (p.rag.sleep && !p.rag.done) { p.rag.done = true; ragLive-- }
        } else {
          forward(p.F, p.M.pose, placeMatrix(p.position.x, p.position.y, p.position.z, p.yaw, p.scale), p.world)
        }
        if (vis) {
          packSkin(p.F, p.world, data, p.row * POSE_W * 4, p.look.headK)
          data[p.row * POSE_W * 4 + (PAR_AT + 2) * 4] = p.M.flash
        }
      }
      if (!vis) continue
      const l = bodies[p.body][p.far ? 1 : 0]
      l.rows.array[l.n++] = p.row
      if (p.M.hold) gear.put(p.M.hold, gunWorld(p, _gm), p.F, true)
    }
    gear.end()
    for (const l of lods) {
      l.g.instanceCount = l.n
      l.rows.needsUpdate = true
      l.mesh.visible = l.n > 0
      if (l.hull) l.hull.visible = l.n > 0
    }
    for (const b of Object.values(bodies)) b[1].mesh.castShadow = tier.farShadow
    tex.needsUpdate = true
  }

  const H = {
    look, style, frame: F, group, people, tex, cap,
    add, remove, update,
    crowd: (c = {}) => makeCrowd(H, c),
    get count() { return people.length },
    get drawn() { let a = 0, b = 0; for (const l of Object.values(bodies)) { a += l[0].n; b += l[1].n } return [a, b] },
    // тела видов (пачки): каждое — вызов отрисовки на ступень
    get bodies() { return Object.keys(bodies) },
    get ragdolls() { return ragLive },
    // земля под ногами: (x, z, y) => высота | null (groundRay из look3d-feet.js — лучом по своим сеткам); null — рельеф
    get ground() { return groundFn },
    set ground(fn) { groundFn = typeof fn === 'function' ? fn : null },
    get feet() { return feetOK },
    gear,
    dispose() { group.removeFromParent(); gear.dispose(); for (const l of allLods()) l.g.dispose(); tex.dispose(); mats.main.dispose(); mats.depth.dispose(); if (mats.hull) mats.hull.dispose() },
  }
  return H
}
export default makeHumans
