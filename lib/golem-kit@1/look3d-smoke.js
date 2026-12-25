/*
 * look3d-smoke.js: мягкий дым для look3d.js — клубы-спрайты к камере одной пачкой (InstancedBufferGeometry, один
 * вызов отрисовки на весь дым). Дима 01.12: дым в городе «очень странный» (гранёные шары с обводкой, «вата»).
 *
 *   const sm = makeSmoke(L, { max })         // max клубов (по умолчанию 220, телефон и low 110)
 *   sm.puff([x, y, z], 'burn' | 'engine' | 'tire' | 'dust' | 'boom' | 'fire' | 'gun', { k, vx, vz })   // один клуб
 *   sm.smoke(at, o)                          // как L.fx.smoke (место, { color(s), count, size, up, life, speed })
 *   sm.update(dt)                            // каждый кадр
 *
 * Клуб: мягкое пятно из шума (текстура кодом 64×64, своя для каждого клуба поворотом и сдвигом), растёт и тает,
 * поднимается и сносится ветром, цвет по источнику: горящая машина — густой тёмный, мотор — серый, шины — белёсый,
 * пыль — тёплая, огонь — свечение (сложение) с переходом в дым. Ночью дым темнее, огонь светит как был.
 * Смесь «свет + прозрачность» одним проходом: цвет умножен на прозрачность, у огня прозрачность к нулю (сложение).
 */
import * as THREE from 'three'

// Источник -> [цвет начала, цвет конца, размер, рост, жизнь, подъём, разброс, прозрачность, свечение].
export const SMOKE_KINDS = {
  burn: ['#2e2c2a', '#4d4a47', 1.3, 2.6, 3, 2.2, 0.5, 0.8, 0],
  engine: ['#9a9a9e', '#c4c4c8', 0.55, 2.2, 1.7, 1.3, 0.25, 0.5, 0],
  tire: ['#e4e2de', '#f2f0ec', 0.6, 2.6, 1.3, 0.35, 0.7, 0.42, 0],
  dust: ['#b9a88e', '#cdbfa8', 0.5, 2.2, 1.1, 0.4, 0.8, 0.45, 0],
  boom: ['#4a4440', '#7a7570', 1.4, 2.8, 2.6, 1.6, 2.4, 0.7, 0],
  fire: ['#ffc060', '#ff4a10', 0.8, 0.7, 0.6, 2.2, 0.3, 0.95, 0.6],
  gun: ['#d8d6d2', '#eeeeec', 0.25, 2.4, 0.7, 0.5, 0.35, 0.4, 0],
  spray: ['#e6eef4', '#f6f9fb', 0.35, 2.6, 0.9, 0.5, 0.3, 0.5, 0],
}

const VERT = `
attribute vec4 iPos;   // x y z размер
attribute vec4 iCol;   // r g b прозрачность
attribute vec2 iRot;   // поворот, свечение
varying vec2 vUv; varying vec4 vCol; varying float vGlow;
#include <fog_pars_vertex>
void main() {
  float c = cos(iRot.x), s = sin(iRot.x);
  vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iPos.w;
  vec4 mvPosition = modelViewMatrix * vec4(iPos.xyz, 1.0);
  mvPosition.xy += p;
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv; vCol = iCol; vGlow = iRot.y;
  #include <fog_vertex>
}`
const FRAG = `
uniform sampler2D map; uniform float uLight;
varying vec2 vUv; varying vec4 vCol; varying float vGlow;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  // Низ клуба темнее, верх светлее: объём без света сцены.
  vec3 c = vCol.rgb * mix(0.78, 1.12, vUv.y) * t.r * mix(uLight, 1.0, vGlow);
  // Туман до умножения на прозрачность (иначе прозрачный край клуба красится туманом). Цвета уже в sRGB.
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float ff = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    c = mix(c, pow(fogColor, vec3(1.0 / 2.2)), ff * (1.0 - vGlow * 0.6));
  #endif
  gl_FragColor = vec4(c * a, a * (1.0 - vGlow));
}`

// Текстура клуба: мягкое пятно, края рваные шумом, внутри пятна светлее и темнее (r — яркость, a — плотность).
function puffTexture() {
  const N = 64, data = new Uint8Array(N * N * 4)
  const rnd = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1, d = Math.hypot(dx, dy)
    let f = 0, amp = 0.5, fr = 3
    for (let o = 0; o < 4; o++) { f += noise(dx * fr + 9.1, dy * fr + 4.7) * amp; amp *= 0.5; fr *= 2 }
    const edge = Math.max(0, 1 - d * d * (1.15 + (f - 0.45) * 1.1))
    const a = Math.pow(edge, 1.6) * (0.55 + f * 0.9)
    const i = (y * N + x) * 4
    data[i] = Math.round(Math.min(1, 0.7 + f * 0.5) * 255); data[i + 1] = data[i + 2] = 255
    data[i + 3] = Math.round(Math.min(1, a) * 255)
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true
  return tex
}

export function makeSmoke(L, o = {}) {
  const low = L.quality === 'low' || !!(globalThis.Golem && globalThis.Golem.isTouch)
  const N = o.max || (low ? 110 : 220)
  const night = L.real ? L.real.time === 'night' : !!(L.look && L.look.night)
  const geo = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  geo.setAttribute('uv', quad.attributes.uv)
  const iPos = new Float32Array(N * 4), iCol = new Float32Array(N * 4), iRot = new Float32Array(N * 2)
  const att = (a, n) => { const b = new THREE.InstancedBufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b }
  geo.setAttribute('iPos', att(iPos, 4)); geo.setAttribute('iCol', att(iCol, 4)); geo.setAttribute('iRot', att(iRot, 2))
  geo.instanceCount = 0
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: puffTexture() }, uLight: { value: night ? 0.5 : 1 } }]),
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'golem-smoke'
  L.scene.add(mesh)
  // Клубы: место, скорость, возраст, жизнь, размер, рост, поворот, цвета, прозрачность, свечение.
  const P = []
  for (let i = 0; i < N; i++) P.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, s: 0, g: 0, r: 0, rv: 0, c0: new THREE.Color(), c1: new THREE.Color(), a: 0, glow: 0, live: false })
  let next = 0, alive = 0
  const wind = [0.35, 0.12]
  function spawn(x, y, z, def, k, vx, vz, col0, col1) {
    const p = P[next]; next = (next + 1) % N
    if (!p.live) alive++
    const sp = def[6]
    p.x = x + (Math.random() - 0.5) * 0.3 * sp; p.y = y; p.z = z + (Math.random() - 0.5) * 0.3 * sp
    p.vx = (Math.random() - 0.5) * sp + (vx || 0); p.vz = (Math.random() - 0.5) * sp + (vz || 0); p.vy = def[5] * (0.7 + Math.random() * 0.6)
    p.t = 0; p.life = def[4] * (0.75 + Math.random() * 0.5) * (k > 1 ? Math.sqrt(k) : 1)
    p.s = def[2] * (0.75 + Math.random() * 0.5) * k; p.g = def[3]
    p.r = Math.random() * 6.28; p.rv = (Math.random() - 0.5) * 0.9
    p.c0.set(col0 || def[0]); p.c1.set(col1 || def[1])
    if (night && !def[8]) { p.c0.multiplyScalar(0.55); p.c1.multiplyScalar(0.55) }
    p.a = def[7]; p.glow = def[8]; p.live = true
    return p
  }
  function puff(at, kind = 'engine', q = {}) {
    const def = SMOKE_KINDS[kind] || SMOKE_KINDS.engine
    return spawn(at[0], at[1], at[2], def, q.k || 1, q.vx, q.vz)
  }
  // Совместимость с L.fx.smoke: место (Object3D с ride — у задних колёс, точка, Vector3), цвета источника.
  const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion()
  function smoke(at, o2 = {}) {
    const R = at && at.userData && at.userData.ride
    const pts = R ? R.rear.map((q) => at.localToWorld(q.clone())) : [at && at.isObject3D ? at.getWorldPosition(new THREE.Vector3()) : Array.isArray(at) ? new THREE.Vector3(+at[0] || 0, +at[1] || 0, +at[2] || 0) : at]
    const n = o2.count || 2, colors = [].concat(o2.colors || o2.color || (night ? '#57516f' : '#cfcac2'))
    const back = R ? v3.set(0, 0, 1).applyQuaternion(at.getWorldQuaternion(q4)) : null
    const sp = o2.speed === undefined ? 1.2 : o2.speed
    for (const q of pts) for (let k = 0; k < n; k++) {
      const c = new THREE.Color(colors[k % colors.length]), hsl = {}
      c.getHSL(hsl)
      // Яркое тёплое (вспышка взрыва): свечение; остальное дым своего цвета.
      const hot = hsl.l > 0.55 && hsl.s > 0.5 && (hsl.h < 0.17 || hsl.h > 0.95)
      const def = [colors[k % colors.length], colors[(k + 1) % colors.length], (o2.size || 0.32) * 2.4, 2.2, (o2.life || 0.9) * 1.5, o2.up === undefined ? 0.9 : o2.up, sp, hot ? 0.85 : 0.55, hot ? 1 : 0]
      spawn(q.x, q.y + 0.1, q.z, def, 1, back ? back.x * sp : 0, back ? back.z * sp : 0)
    }
  }
  const col = new THREE.Color()
  function update(dt) {
    if (!alive) { geo.instanceCount = 0; mesh.visible = false; return }
    let n = 0
    alive = 0
    for (const p of P) {
      if (!p.live) continue
      p.t += dt
      if (p.t >= p.life) { p.live = false; continue }
      alive++
      const f = p.t / p.life, k = Math.exp(-1.6 * dt)
      p.vx = p.vx * k + wind[0] * dt; p.vz = p.vz * k + wind[1] * dt; p.vy = p.vy * Math.exp(-0.9 * dt) + (p.glow ? 0.6 : 0.25) * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.rv * dt
      const size = p.s * (1 + p.g * Math.sqrt(f))
      // Быстро проявляется, долго тает; огонь гаснет раньше.
      const a = p.a * Math.min(1, f * 8) * (p.glow ? (1 - f) * (1 - f) : 1 - f * f)
      col.copy(p.c0).lerp(p.c1, f).convertLinearToSRGB() // шейдер без перевода цвета: hex как есть
      const i4 = n * 4
      iPos[i4] = p.x; iPos[i4 + 1] = p.y; iPos[i4 + 2] = p.z; iPos[i4 + 3] = size
      iCol[i4] = col.r; iCol[i4 + 1] = col.g; iCol[i4 + 2] = col.b; iCol[i4 + 3] = a
      iRot[n * 2] = p.r; iRot[n * 2 + 1] = p.glow * (1 - f)
      n++
    }
    geo.instanceCount = n; mesh.visible = n > 0
    if (n) for (const k of ['iPos', 'iCol', 'iRot']) { const b = geo.attributes[k]; b.needsUpdate = true; b.clearUpdateRanges(); b.addUpdateRange(0, n * (k === 'iRot' ? 2 : 4)) }
  }
  return { puff, smoke, update, mesh, get alive() { return alive } }
}
