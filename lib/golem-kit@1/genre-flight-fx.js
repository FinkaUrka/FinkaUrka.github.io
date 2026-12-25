/*
 * genre-flight-fx.js: частицы движка полётов genre-flight.js в масштабе неба (взрывы на десятки метров, дым на
 * километр, брызги воды, ловушки, следы ракет), трассеры пуль и линии ветра у камеры на скорости. Частицы
 * look3d (L.fx) сделаны под сцены в несколько метров, здесь свои: одна InstancedMesh на смешивание (свет и дым),
 * квадраты поворачиваются к камере в шейдере, дымка гасит их вдали.
 *
 *   const fx = makeFlightFx(L, { fogFar, tier })
 *   fx.emit(kind, at, o)      // kind: smoke | fire | flash | spark | spray | dust | trail | flak | flare | vapor | debris
 *   fx.boom(at, size, o)      // взрыв: вспышка, огонь, дым, искры (o.water: столб брызг)
 *   fx.tracers(list, cam)     // пули из S.shots: светящиеся чёрточки
 *   fx.wind(cam, vel, k)      // линии ветра у камеры (k 0..1)
 *   fx.update(dt, cam); fx.setTier(tier); fx.dispose()
 */
import * as THREE from 'three'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const CAP = { high: 2600, mid: 1600, low: 900 }

// Виды частиц: цвет в начале и в конце, прозрачность, размер (м) в начале и в конце, жизнь (с), сопротивление,
// тяжесть (м/с², минус: всплывает), свет (сложение) или дым (обычное смешивание).
const KINDS = {
  smoke: { c0: [0.32, 0.31, 0.3], c1: [0.55, 0.54, 0.53], a0: 0.55, a1: 0, s0: 6, s1: 30, life: 4.5, drag: 0.6, grav: -2, add: false },
  black: { c0: [0.08, 0.07, 0.07], c1: [0.22, 0.21, 0.2], a0: 0.7, a1: 0, s0: 8, s1: 42, life: 6, drag: 0.5, grav: -3, add: false },
  fire: { c0: [1.6, 0.9, 0.35], c1: [0.9, 0.18, 0.04], a0: 1, a1: 0, s0: 5, s1: 2, life: 0.55, drag: 1.5, grav: -6, add: true },
  flash: { c0: [3.2, 2.6, 1.6], c1: [1.4, 0.5, 0.1], a0: 1, a1: 0, s0: 14, s1: 30, life: 0.22, drag: 0, grav: 0, add: true },
  spark: { c0: [2.4, 1.6, 0.6], c1: [1.2, 0.3, 0.05], a0: 1, a1: 0, s0: 1.2, s1: 0.4, life: 1.1, drag: 0.3, grav: 9.8, add: true },
  spray: { c0: [0.92, 0.96, 1], c1: [0.85, 0.9, 0.95], a0: 0.75, a1: 0, s0: 4, s1: 16, life: 2.2, drag: 0.6, grav: 9.8, add: false },
  dust: { c0: [0.52, 0.45, 0.36], c1: [0.62, 0.57, 0.5], a0: 0.6, a1: 0, s0: 5, s1: 26, life: 3.2, drag: 0.8, grav: -0.5, add: false },
  trail: { c0: [0.9, 0.9, 0.9], c1: [0.75, 0.75, 0.78], a0: 0.5, a1: 0, s0: 2.2, s1: 11, life: 3.6, drag: 0.4, grav: -0.3, add: false },
  flak: { c0: [0.12, 0.11, 0.1], c1: [0.3, 0.29, 0.28], a0: 0.8, a1: 0, s0: 6, s1: 18, life: 2.4, drag: 1, grav: -0.5, add: false },
  flare: { c0: [3, 2.6, 2], c1: [2.2, 1, 0.3], a0: 1, a1: 0.3, s0: 4, s1: 2.4, life: 0.25, drag: 0, grav: 0, add: true },
  vapor: { c0: [1, 1, 1], c1: [1, 1, 1], a0: 0.32, a1: 0, s0: 0.8, s1: 2.6, life: 0.7, drag: 0, grav: 0, add: false },
  debris: { c0: [0.1, 0.09, 0.08], c1: [0.1, 0.09, 0.08], a0: 1, a1: 1, s0: 1.4, s1: 1, life: 2.4, drag: 0.1, grav: 9.8, add: false },
  glow: { c0: [2.6, 1.6, 0.6], c1: [2.6, 1.2, 0.4], a0: 0.9, a1: 0, s0: 2.6, s1: 1.4, life: 0.06, drag: 0, grav: 0, add: true },
}

const VERT = `
attribute vec4 iPos;   // xyz, размер
attribute vec4 iCol;   // rgb, прозрачность
attribute float iRot;
varying vec4 vCol;
varying vec2 vUv;
varying float vFog;
uniform float uFogNear, uFogFar;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos.xyz, 1.0);
  float c = cos(iRot), s = sin(iRot);
  vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  mv.xy += p * iPos.w;
  gl_Position = projectionMatrix * mv;
  vCol = iCol;
  vUv = uv;
  vFog = 1.0 - smoothstep(uFogNear, uFogFar, -mv.z);
}`
const FRAG = `
varying vec4 vCol;
varying vec2 vUv;
varying float vFog;
uniform float uSoft;
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  float a = smoothstep(1.0, uSoft, r);
  float o = vCol.a * a * vFog;
  if (o < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, o);
}`

function makePool(L, n, additive, fog) {
  const geo = new THREE.InstancedBufferGeometry()
  const q = new THREE.PlaneGeometry(1, 1)
  geo.index = q.index
  geo.setAttribute('position', q.attributes.position)
  geo.setAttribute('uv', q.attributes.uv)
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
  const col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
  const rot = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
  pos.setUsage(THREE.DynamicDrawUsage); col.setUsage(THREE.DynamicDrawUsage); rot.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('iPos', pos); geo.setAttribute('iCol', col); geo.setAttribute('iRot', rot)
  geo.instanceCount = 0
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uFogNear: { value: fog[0] }, uFogFar: { value: fog[1] }, uSoft: { value: additive ? 0.0 : 0.15 } },
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = additive ? 12 : 10
  L.scene.add(mesh)
  return { mesh, geo, pos, col, rot, n, list: [] }
}

export function makeFlightFx(L, o = {}) {
  const fog = [Math.max(200, (o.fogFar || 12000) * 0.25), o.fogFar || 12000]
  let tier = o.tier || 'high', cap = CAP[tier] || CAP.high
  const lit = makePool(L, CAP.high, true, fog), dim = makePool(L, CAP.high, false, fog)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  function emit(kind, at, e = {}) {
    const K = KINDS[kind] || KINDS.smoke
    const pool = K.add ? lit : dim
    if (pool.list.length >= cap) { if (kind === 'trail' || kind === 'vapor' || kind === 'smoke') return; pool.list.shift() }
    const s = e.size || 1
    const v = e.vel ? [e.vel[0], e.vel[1], e.vel[2]] : [0, 0, 0]
    const sp = e.spread || 0
    if (sp) { v[0] += (rnd() - 0.5) * sp; v[1] += (rnd() - 0.5) * sp; v[2] += (rnd() - 0.5) * sp }
    pool.list.push({ K, x: at[0], y: at[1], z: at[2], v, t: 0, life: K.life * (e.life || 1) * (0.8 + rnd() * 0.4), s, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 1.2, tint: e.tint || null })
  }
  // Взрыв размера size (1 = ракета по самолёту, 3 = бомба, 4 = гибель большой машины).
  function boom(at, size = 1, e = {}) {
    if (e.water) {
      for (let i = 0; i < 26 * size; i++) emit('spray', at, { vel: [(rnd() - 0.5) * 30 * size, 25 + rnd() * 45 * size, (rnd() - 0.5) * 30 * size], size: size * (0.8 + rnd()) })
      emit('flash', at, { size: size * 0.6 })
      return
    }
    emit('flash', at, { size })
    for (let i = 0; i < 10 * size; i++) emit('fire', at, { vel: [(rnd() - 0.5) * 40 * size, (rnd() - 0.3) * 30 * size, (rnd() - 0.5) * 40 * size], size: size * (1.4 + rnd() * 1.6) })
    for (let i = 0; i < 8 * size; i++) emit(e.dark === false ? 'smoke' : 'black', at, { vel: [(rnd() - 0.5) * 16 * size, rnd() * 10 * size, (rnd() - 0.5) * 16 * size], size: size * (0.7 + rnd() * 0.7) })
    for (let i = 0; i < 14 * size; i++) emit('spark', at, { vel: [(rnd() - 0.5) * 90 * size, rnd() * 70 * size, (rnd() - 0.5) * 90 * size], size: 1 + rnd() })
    if (e.ground) for (let i = 0; i < 8 * size; i++) emit('dust', at, { vel: [(rnd() - 0.5) * 30, 6 + rnd() * 18, (rnd() - 0.5) * 30], size: size * (0.8 + rnd()) })
    if (e.debris) for (let i = 0; i < 10; i++) emit('debris', at, { vel: [(rnd() - 0.5) * 70, 20 + rnd() * 50, (rnd() - 0.5) * 70], size: 0.6 + rnd() * 1.4 })
  }

  // ---------- трассеры ----------
  const TR = 760
  const trGeo = new THREE.BoxGeometry(1, 1, 1)
  const trMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })
  const tr = new THREE.InstancedMesh(trGeo, trMat, TR)
  tr.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  tr.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TR * 3), 3)
  tr.frustumCulled = false
  tr.count = 0
  tr.renderOrder = 13
  L.scene.add(tr)
  const TRC = { cannon: [2.6, 1.5, 0.45], mg: [2.4, 2, 0.6], laser: [0.6, 2.2, 3], fire: [3, 1.2, 0.3], flak: [1.6, 0.6, 0.2] }
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), vz = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3(), mid = new THREE.Vector3(), scl = new THREE.Vector3()
  function tracers(list, cam, laserCol) {
    let n = 0
    for (const s of list) {
      if (n >= TR) break
      // Каждая вторая пуля пулемёта без трассера (как в ленте), лазер и огонь всегда.
      if ((s.kind === 'mg' || s.kind === 'cannon') && s.n % 2) continue
      dir.set(s.vel[0], s.vel[1], s.vel[2])
      const sp = dir.length()
      if (sp < 1) continue
      dir.multiplyScalar(1 / sp)
      const d = Math.hypot(s.pos[0] - cam.x, s.pos[1] - cam.y, s.pos[2] - cam.z)
      // Толщина растёт с расстоянием (видно и за километр), длина от скорости.
      const w = s.kind === 'fire' ? 2.6 : clamp(0.18 + d * 0.0016, 0.18, 2.4) * (s.kind === 'laser' ? 1.6 : 1)
      const lgt = s.kind === 'fire' ? 3.5 : Math.min(sp * 0.03, 40)
      mid.set(s.pos[0] - dir.x * lgt * 0.5, s.pos[1] - dir.y * lgt * 0.5, s.pos[2] - dir.z * lgt * 0.5)
      qq.setFromUnitVectors(vz, dir)
      scl.set(w, w, lgt)
      m4.compose(mid, qq, scl)
      tr.setMatrixAt(n, m4)
      const c = s.kind === 'laser' && laserCol && s.team !== undefined ? laserCol[s.team] : TRC[s.kind] || TRC.mg
      tr.instanceColor.setXYZ(n, c[0], c[1], c[2])
      n++
    }
    tr.count = n
    tr.instanceMatrix.needsUpdate = true
    tr.instanceColor.needsUpdate = true
  }

  // ---------- ветер у камеры ----------
  const WN = 70
  const wPos = new Float32Array(WN * 6)
  const wGeo = new THREE.BufferGeometry()
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3))
  const wMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  const wLines = new THREE.LineSegments(wGeo, wMat)
  wLines.frustumCulled = false
  L.scene.add(wLines)
  const wSeed = Array.from({ length: WN }, () => [rnd(), rnd(), rnd()])
  let wT = 0
  function wind(cam, vel, k) {
    wMat.opacity = Math.pow(clamp(k, 0, 1), 1.5) * 0.22
    wLines.visible = k > 0.02
    if (!wLines.visible) return
    const sp = Math.hypot(vel[0], vel[1], vel[2]) || 1
    const fx = vel[0] / sp, fy = vel[1] / sp, fz = vel[2] / sp
    // Базис поперёк скорости.
    let ux = 0, uy = 1, uz = 0
    if (Math.abs(fy) > 0.9) { ux = 1; uy = 0 }
    let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl
    const ax = ry * fz - rz * fy, ay = rz * fx - rx * fz, az = rx * fy - ry * fx
    const span = 60, len = 2 + 8 * k
    for (let i = 0; i < WN; i++) {
      const s = wSeed[i]
      const along = ((s[2] * span - wT * sp * 0.5) % span + span) % span - span * 0.3
      const ang = s[0] * 6.283, r = 10 + s[1] * 26
      const ox = Math.cos(ang) * r, oy = Math.sin(ang) * r
      const px = cam.x + rx * ox + ax * oy + fx * along, py = cam.y + ry * ox + ay * oy + fy * along, pz = cam.z + rz * ox + az * oy + fz * along
      wPos.set([px, py, pz, px - fx * len, py - fy * len, pz - fz * len], i * 6)
    }
    wGeo.attributes.position.needsUpdate = true
  }

  // ---------- шаг ----------
  function fill(pool, dt) {
    let n = 0
    const P = pool.pos.array, C = pool.col.array, R = pool.rot.array
    const out = []
    for (const p of pool.list) {
      p.t += dt
      if (p.t >= p.life) continue
      const K = p.K, k = p.t / p.life
      const dr = Math.max(0, 1 - K.drag * dt)
      p.v[0] *= dr; p.v[2] *= dr; p.v[1] = p.v[1] * dr - K.grav * dt
      p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt
      p.rot += p.spin * dt
      const size = (K.s0 + (K.s1 - K.s0) * Math.sqrt(k)) * p.s
      const a = K.a0 + (K.a1 - K.a0) * k
      const c0 = p.tint || K.c0
      P[n * 4] = p.x; P[n * 4 + 1] = p.y; P[n * 4 + 2] = p.z; P[n * 4 + 3] = size
      C[n * 4] = c0[0] + (K.c1[0] - c0[0]) * k; C[n * 4 + 1] = c0[1] + (K.c1[1] - c0[1]) * k; C[n * 4 + 2] = c0[2] + (K.c1[2] - c0[2]) * k; C[n * 4 + 3] = a
      R[n] = p.rot
      n++
      out.push(p)
    }
    pool.list = out
    pool.geo.instanceCount = n
    pool.pos.needsUpdate = true; pool.col.needsUpdate = true; pool.rot.needsUpdate = true
  }
  function update(dt, cam) {
    wT += dt
    fill(lit, dt); fill(dim, dt)
  }
  function setTier(t) { tier = t; cap = CAP[t] || CAP.high }
  function dispose() {
    for (const p of [lit, dim]) { L.scene.remove(p.mesh); p.geo.dispose(); p.mesh.material.dispose() }
    L.scene.remove(tr); trGeo.dispose(); trMat.dispose()
    L.scene.remove(wLines); wGeo.dispose(); wMat.dispose()
  }
  function clear() { lit.list = []; dim.list = []; tr.count = 0 }
  return { emit, boom, tracers, wind, update, setTier, dispose, clear }
}
