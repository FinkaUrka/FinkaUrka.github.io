/*
 * genre-flight-ground.js: земля и море движка полётов genre-flight.js: сетка рельефа по высоте мира
 * (genre-flight-land.js) с цветами по виду мира, высоте и крутизне, дальнее кольцо до горизонта, океан с волнами
 * и бликами солнца (по океану Lumina Fighter Jets), полоса и авианосец.
 * Собирает genre-flight-world.js.
 *
 *   makeTerrain(L, T, W, tier) -> { mesh, dispose }       // ближняя сетка и дальнее кольцо одним мешем
 *   makeOcean(L, T, W, o) -> { mesh, update(t, cam, jet, sunDir), detail(tier), dispose }
 *   makeRunway(L, W) -> Group | null; makeCarrier(L, W) -> Group | null
 */
import * as THREE from 'three'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const col = (c) => new THREE.Color(c)
function h2(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const FLAT = { lowpoly: 1, voxel: 1, '8bit': 1, '16bit': 1, '32bit': 1, minimal: 1 }

// ---------- рельеф ----------
const GRID = { high: 256, mid: 176, low: 112 }

// Цвет точки рельефа: вид мира, высота h, крутизна s (0 ровно .. 1 стена), x и z для лоскутов полей.
function painter(T, W, L) {
  const P = (L.palette && L.palette.ground) || '#5a8a40'
  const g0 = col(P)
  const C = {
    sand: col('#d8c79a'), wetSand: col('#b9a77a'), grass: col('#557f3a'), jungle: col('#2f5e34'), rock: col('#6b6660'), darkRock: col('#4c4a48'),
    snow: col('#eef3f8'), dirt: col('#8a6d4a'), field: [col('#6f9a3e'), col('#93a845'), col('#c9b45a'), col('#7d8f3a'), col('#a0773f'), col('#5f8a40')],
    canyon: [col('#b5603a'), col('#c8794a'), col('#9c4b2e'), col('#d49a68'), col('#a8562f')], canyonFloor: col('#8a6a48'),
    desert: [col('#e0bf84'), col('#d2a868'), col('#c99a5c')], mesa: col('#a8653d'), city: col('#7f8a72'), cityPave: col('#8c8c88'),
    alp: col('#5f7f45'), forest: col('#3e5f34'),
  }
  const c = new THREE.Color()
  const k = W.kind
  const toonMix = T.style === 'real' ? 0.08 : 0.22
  return function paint(x, z, h, s) {
    switch (k) {
      case 'ocean':
      case 'islands':
        if (h < 2.5) c.copy(C.wetSand)
        else if (h < 9) c.copy(C.sand)
        else if (h < 190) c.copy(C.jungle).lerp(C.grass, sstep(40, 160, h))
        else c.copy(C.grass).lerp(C.rock, sstep(190, 300, h))
        if (s > 0.55 && h > 9) c.lerp(C.rock, sstep(0.55, 0.85, s))
        break
      case 'fields': {
        const fx = Math.floor(x / 210 + Math.sin(z / 900) * 0.6), fz = Math.floor(z / 170)
        c.copy(C.field[Math.floor(h2(fx, fz) * C.field.length)])
        if (h2(fx * 3, fz * 7) < 0.18) c.lerp(C.forest, 0.85)
        c.lerp(C.rock, sstep(0.45, 0.8, s))
        c.lerp(C.rock, sstep(320, 520, h)); c.lerp(C.snow, sstep(780, 950, h))
        break
      }
      case 'city': {
        const d = Math.hypot(x, z)
        c.copy(C.alp).lerp(C.city, sstep(W.R * 0.55, W.R * 0.12, d))
        if (d < W.R * 0.4 && h2(Math.floor(x / 90), Math.floor(z / 90)) < 0.5) c.lerp(C.cityPave, 0.5)
        c.lerp(C.rock, sstep(0.45, 0.8, s)); c.lerp(C.snow, sstep(600, 760, h))
        break
      }
      case 'desert':
        c.copy(C.desert[Math.floor(h2(Math.floor(x / 400), Math.floor(z / 260)) * 3)])
        c.lerp(C.mesa, sstep(110, 220, h)); c.lerp(C.darkRock, sstep(0.6, 0.9, s) * 0.6)
        break
      case 'canyon': {
        const band = Math.floor((h + Math.sin(x / 300) * 6) / 22)
        c.copy(C.canyon[((band % 5) + 5) % 5])
        c.lerp(C.canyonFloor, sstep(90, 50, h))
        if (s < 0.25 && h > 250) c.lerp(C.dirt, 0.45)
        break
      }
      case 'snow':
        c.copy(C.snow).lerp(C.rock, sstep(0.5, 0.8, s)); c.lerp(col('#c9d6df'), sstep(400, 150, h) * 0.5)
        break
      case 'mountains':
      default:
        c.copy(C.alp).lerp(C.forest, sstep(200, 420, h) * (1 - sstep(700, 900, h)))
        c.lerp(C.rock, Math.max(sstep(800, 1050, h), sstep(0.5, 0.78, s)))
        c.lerp(C.snow, sstep(1150, 1350, h) * (1 - sstep(0.75, 0.95, s)))
        break
    }
    return c.lerp(g0, toonMix)
  }
}

// Сетка n x n на квадрате side со смещением; skip(i, j, ...) прячет клетку (под водой, внутри ближней сетки).
function gridGeometry(W, T, L, n, side, inner, sink) {
  const half = side / 2, step = side / n
  const N1 = n + 1
  const pos = new Float32Array(N1 * N1 * 3), colr = new Float32Array(N1 * N1 * 3), hs = new Float32Array(N1 * N1)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -half + i * step, z = -half + j * step, k = j * N1 + i
    const h = W.height(x, z)
    hs[k] = h
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z
  }
  const paint = painter(T, W, L)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const k = j * N1 + i
    const hx = hs[j * N1 + Math.min(n, i + 1)] - hs[j * N1 + Math.max(0, i - 1)]
    const hz = hs[Math.min(n, j + 1) * N1 + i] - hs[Math.max(0, j - 1) * N1 + i]
    const s = clamp(Math.hypot(hx, hz) / (step * 2) / 1.6, 0, 1)
    const c = paint(pos[k * 3], pos[k * 3 + 2], hs[k], s)
    colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b
    // Дальнее кольцо чуть ниже: без мерцания на стыке с ближней сеткой.
    if (sink) pos[k * 3 + 1] -= sink
  }
  const idx = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * N1 + i, b = a + 1, c = a + N1, d = c + 1
    if (inner && Math.abs(-half + (i + 0.5) * step) < inner && Math.abs(-half + (j + 0.5) * step) < inner) continue
    if (W.sea && hs[a] < -2 && hs[b] < -2 && hs[c] < -2 && hs[d] < -2) continue
    idx.push(a, c, b, b, c, d)
  }
  if (!idx.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(colr, 3))
  g.setIndex(N1 * N1 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

export function makeTerrain(L, T, W, tier = 'high') {
  const group = new THREE.Group()
  group.name = 'flight-terrain'
  if (W.space) return { mesh: group, dispose() {} }
  const flat = !!FLAT[T.style]
  const mat = T.style === 'real' || flat
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: flat })
    : new THREE.MeshLambertMaterial({ vertexColors: true })
  const n = GRID[tier] || GRID.mid
  const near = gridGeometry(W, T, L, n, W.size, 0, 0)
  if (near) { const m = new THREE.Mesh(near, mat); m.receiveShadow = true; m.name = 'terrain-near'; group.add(m) }
  // Дальнее кольцо: клетка size/16, до трёх размеров ближней сетки; внутренний квадрат пустой.
  const farN = 48
  const far = gridGeometry(W, T, L, farN, W.size * 3, W.size / 2, 4)
  if (far) { const m = new THREE.Mesh(far, mat); m.name = 'terrain-far'; group.add(m) }
  return {
    mesh: group,
    dispose() { if (near) near.dispose(); if (far) far.dispose(); mat.dispose() },
  }
}

// ---------- океан ----------
// Круговая сетка вокруг камеры: густо у камеры, редко к горизонту.
function radialSea(outer, segs) {
  const radii = [0]
  let r = 4
  while (r < outer) { radii.push(r); r *= 1.075 }
  radii.push(outer)
  const pos = [], idx = []
  for (let k = 0; k < radii.length; k++) {
    if (k === 0) { pos.push(0, 0, 0); continue }
    for (let s = 0; s < segs; s++) { const a = (s / segs) * Math.PI * 2; pos.push(Math.cos(a) * radii[k], 0, Math.sin(a) * radii[k]) }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s)
  for (let k = 1; k < radii.length - 1; k++) {
    const a0 = 1 + (k - 1) * segs, b0 = 1 + k * segs
    for (let s = 0; s < segs; s++) {
      const s1 = (s + 1) % segs
      idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

export function makeOcean(L, T, W, o = {}) {
  if (!W.sea) return null
  const night = T.time === 'night' || !!(L.look && L.look.night)
  const storm = T.weather === 'storm' || T.weather === 'rain'
  const C = o.colors
  const deep = col(night ? '#01070f' : storm ? '#0f2a3a' : '#042848'), shallow = col(night ? '#062030' : storm ? '#2b5560' : '#0d8da8')
  const geo = radialSea(o.outer || 40000, 128)
  const fog = L.scene.fog
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.46, 0.38, -0.8) },
      uSunColor: { value: C ? C.sun.clone().multiplyScalar(night ? 0.35 : 1) : col('#fff5e0') },
      uWaterDeep: { value: deep }, uWaterShallow: { value: shallow },
      uSkyHorizon: { value: C ? C.horizon.clone() : col('#cce7f7') }, uSkyTop: { value: C ? C.top.clone() : col('#0a3c85') },
      uFogColor: { value: fog && fog.color ? fog.color.clone() : col('#98c9e8') }, uFogNear: { value: fog && fog.near ? fog.near : 2000 }, uFogFar: { value: fog && fog.far ? fog.far : 20000 },
      uCloudLight: { value: C ? C.cLight.clone() : col('#fff8ee') }, uCloudDark: { value: C ? C.cDark.clone() : col('#3a4b60') },
      uCloudDensity: { value: clamp(0.25 + (T.world.clouds || 0) * 0.45, 0, 1) },
      uCarrierPos: { value: W.carrier ? new THREE.Vector3(W.carrier.x, 0, W.carrier.z) : new THREE.Vector3(0, -1e5, 0) },
      uCarrierSize: { value: W.carrier ? new THREE.Vector2(W.carrier.wid * 0.5, W.carrier.len * 0.5) : new THREE.Vector2(1, 1) },
      uJetPos: { value: new THREE.Vector3(0, 1000, 0) }, uJetSpeed: { value: 0 }, uDetail: { value: 1 },
      uWave: { value: storm ? 1.8 : 1 },
    },
    vertexShader: `
      uniform float uTime; uniform float uWave;
      varying vec3 vWorldPos; varying float vWaveH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float d = length(wp.xz - cameraPosition.xz);
        float damp = clamp(1.0 - d / 10000.0, 0.0, 1.0);
        float p1 = wp.x * 0.018 + wp.z * 0.015 + uTime * 1.15;
        float p2 = wp.x * -0.033 + wp.z * 0.026 + uTime * 1.55;
        float p3 = wp.x * 0.062 - wp.z * 0.048 + uTime * 2.10;
        float p4 = wp.x * 0.105 + wp.z * 0.092 - uTime * 2.65;
        float w1 = pow(max(0.0001, sin(p1) * 0.5 + 0.5), 1.55) * 1.75 - 0.85;
        float w2 = pow(max(0.0001, sin(p2) * 0.5 + 0.5), 1.45) * 0.88 - 0.42;
        float w3 = sin(p3) * 0.25;
        float w4 = cos(p4) * 0.13;
        float h = (w1 + w2 + w3 + w4) * damp * uWave;
        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveH = h;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uWaterDeep; uniform vec3 uWaterShallow;
      uniform vec3 uSkyHorizon; uniform vec3 uSkyTop; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
      uniform vec3 uCloudLight; uniform vec3 uCloudDark; uniform float uCloudDensity;
      uniform vec3 uCarrierPos; uniform vec2 uCarrierSize; uniform vec3 uJetPos; uniform float uJetSpeed; uniform float uDetail;
      varying vec3 vWorldPos; varying float vWaveH;
      const mat2 SEA_ROT = mat2(1.6, 1.2, -1.2, 1.6);
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float seaOctave(vec2 uv, float choppy) {
        uv += noise(uv) * 1.15;
        vec2 wv = 1.0 - abs(sin(uv)); vec2 swv = abs(cos(uv));
        wv = mix(wv, swv, wv);
        float inner = pow(max(0.0001, wv.x * wv.y), 0.65);
        return pow(max(0.0001, 1.0 - inner), choppy);
      }
      float seaMap(vec2 p) {
        vec2 uv = p * vec2(0.045, 0.058);
        float t = uTime * 0.62;
        float h = seaOctave(uv + t, 3.4) * 0.68;
        if (uDetail > 0.25) { uv = SEA_ROT * uv; h += seaOctave(uv * 1.85 - t * 1.05, 2.2) * 0.34; }
        if (uDetail > 0.75) { uv = SEA_ROT * uv; h += seaOctave(uv * 2.0 + t * 1.45, 1.4) * 0.16; }
        return h;
      }
      vec3 calcWaterNormal(vec2 p, float dist) {
        float fade = clamp(1.0 - dist / 8200.0, 0.12, 1.0);
        float e = mix(0.28, 2.2, clamp(dist / 3600.0, 0.0, 1.0));
        float h0 = seaMap(p); float hx = seaMap(p + vec2(e, 0.0)); float hz = seaMap(p + vec2(0.0, e));
        float amp = 1.15 * fade / max(e, 0.28);
        return normalize(vec3((h0 - hx) * amp, 1.0, (h0 - hz) * amp));
      }
      void main() {
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.001);
        vec3 N = calcWaterNormal(vWorldPos.xz, dist);
        vec3 L = normalize(uSunDir);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.025 + 0.975 * pow(max(0.0001, 1.0 - ndotv), 4.5);
        float crest = clamp(vWaveH * 0.46 + 0.45, 0.0, 1.0);
        float backScatter = pow(max(0.0001, dot(V, -L)), 2.8) * 0.56 + pow(max(0.0001, dot(N, L)), 2.0) * 0.25;
        vec3 waterCol = mix(uWaterDeep, uWaterShallow, clamp(crest * 0.58 + backScatter * 0.52 + (1.0 - ndotv) * 0.18, 0.0, 1.0));
        vec3 R = reflect(-V, N);
        float ry = clamp(R.y, 0.0001, 1.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(ry, 0.46));
        if (R.y > 0.025) {
          vec2 cuv = R.xz / (R.y + 0.16) * 0.78 + vec2(uTime * 0.0038, uTime * 0.0018);
          float cRef = noise(cuv * 1.2) * 0.65 + noise(cuv * 2.9) * 0.35;
          float cThresh = mix(0.70, 0.45, uCloudDensity);
          float cMask = smoothstep(cThresh, cThresh + 0.24, cRef) * smoothstep(0.025, 0.22, R.y);
          skyRefl = mix(skyRefl, mix(uCloudDark, uCloudLight, 0.58 + 0.35 * cRef), cMask * 0.62);
        }
        skyRefl += uSunColor * pow(max(0.0001, dot(R, L)), 14.0) * 0.42;
        vec3 color = mix(waterCol, skyRefl, clamp(fresnel * 0.68, 0.0, 0.78));
        vec3 H = normalize(L + V);
        color += uSunColor * (pow(max(0.0001, dot(N, H)), 520.0) * 4.5 + pow(max(0.0001, dot(N, H)), 48.0) * 0.46);
        float foamNoise = noise(vWorldPos.xz * 0.24 + vec2(uTime * 0.45, -uTime * 0.22));
        float whitecap = smoothstep(1.06, 1.56, vWaveH + foamNoise * 0.58) * clamp(1.0 - dist / 3000.0, 0.0, 1.0);
        float streak = noise(vec2(vWorldPos.x * 0.095, vWorldPos.z * 0.018 - uTime * 0.08));
        float langmuir = smoothstep(0.76, 0.92, streak) * 0.14 * clamp(1.0 - dist / 2400.0, 0.0, 1.0);
        color = mix(color, vec3(0.91, 0.96, 1.0), clamp(whitecap * 0.48 + langmuir, 0.0, 0.65));
        // Пена вдоль борта авианосца.
        float foam = 0.0;
        vec2 relC = vWorldPos.xz - uCarrierPos.xz;
        if (abs(relC.x) < uCarrierSize.x + 10.0 && abs(relC.y) < uCarrierSize.y + 16.0) {
          float edge = smoothstep(uCarrierSize.x - 14.0, uCarrierSize.x - 4.0, abs(relC.x)) + smoothstep(uCarrierSize.y - 20.0, uCarrierSize.y + 6.0, abs(relC.y));
          foam = clamp(edge, 0.0, 1.0) * noise(vWorldPos.xz * 0.35 + uTime * 1.2) * 0.68;
        }
        // Брызги под низко летящей машиной.
        if (uJetPos.y < 55.0 && uJetSpeed > 40.0) {
          float jDist = length(vWorldPos.xz - uJetPos.xz);
          float altFactor = 1.0 - smoothstep(4.0, 55.0, uJetPos.y);
          float ringR = 14.0 + (55.0 - uJetPos.y) * 0.35;
          float ring = (1.0 - smoothstep(ringR * 0.3, ringR, jDist)) * altFactor;
          foam = max(foam, ring * smoothstep(0.25, 0.72, noise(vWorldPos.xz * 0.42 - uTime * 3.5)) * 0.88);
        }
        color = mix(color, vec3(0.89, 0.96, 1.0), clamp(foam, 0.0, 0.92));
        float fogAmt = smoothstep(uFogNear, uFogFar, dist);
        color = mix(color, uFogColor, fogAmt);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.name = 'flight-ocean'
  mesh.renderOrder = -10
  const U = mat.uniforms
  return {
    mesh,
    update(t, cam, jet, sunDir) {
      U.uTime.value = t
      if (cam) mesh.position.set(cam.x, 0, cam.z)
      if (sunDir) U.uSunDir.value.copy(sunDir)
      if (jet && jet.pos) { U.uJetPos.value.set(jet.pos[0], jet.pos[1], jet.pos[2]); U.uJetSpeed.value = jet.speed || 0 } else U.uJetPos.value.y = 1000
      const f = L.scene.fog
      if (f && f.color) { U.uFogColor.value.copy(f.color); if (f.near !== undefined) { U.uFogNear.value = f.near; U.uFogFar.value = f.far } }
    },
    detail(tier) { U.uDetail.value = tier === 'low' ? 0 : tier === 'mid' ? 0.5 : 1 },
    dispose() { geo.dispose(); mat.dispose() },
  }
}

// ---------- полоса ----------
export function makeRunway(L, W) {
  const R = W.runway
  if (!R) return null
  const g = new THREE.Group()
  g.name = 'flight-runway'
  g.position.set(R.x, R.y + 0.35, R.z)
  g.rotation.y = R.yaw || 0
  const asphalt = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.92, metalness: 0 })
  const paint = new THREE.MeshStandardMaterial({ color: '#e8ebee', roughness: 0.8, metalness: 0 })
  const shoulder = new THREE.MeshStandardMaterial({ color: '#6b6a5e', roughness: 1, metalness: 0 })
  const base = new THREE.Mesh(new THREE.BoxGeometry(R.wid * 1.5, 1.2, R.len + 60), shoulder)
  base.position.y = -0.7
  base.receiveShadow = true
  const strip = new THREE.Mesh(new THREE.BoxGeometry(R.wid, 0.3, R.len), asphalt)
  strip.receiveShadow = true
  g.add(base, strip)
  // Разметка: осевая пунктиром, полосы порога у обоих концов, полосы зоны касания.
  const parts = []
  const box = (w, l, x, z) => { const b = new THREE.BoxGeometry(w, 0.06, l); b.translate(x, 0.18, z); parts.push(b) }
  for (let z = -R.len / 2 + 90; z < R.len / 2 - 90; z += 60) box(0.9, 30, 0, z)
  for (const s of [-1, 1]) {
    for (let i = -5; i <= 5; i++) if (i) box(1.6, 30, i * 3.6, s * (R.len / 2 - 22))
    for (const d of [150, 300]) { box(2.2, 22, -8, s * (R.len / 2 - d)); box(2.2, 22, 8, s * (R.len / 2 - d)) }
  }
  box(0.6, R.len - 10, -R.wid / 2 + 1.2, 0); box(0.6, R.len - 10, R.wid / 2 - 1.2, 0)
  const marks = new THREE.Mesh(mergeBoxes(parts), paint)
  g.add(marks)
  // Огни по краям: одна пачка.
  const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.2), toneMapped: false })
  const step = 50, n = Math.floor(R.len / step) + 1
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), lightMat, n * 2)
  const m = new THREE.Matrix4()
  for (let i = 0; i < n; i++) for (const s of [0, 1]) { m.makeTranslation((s ? 1 : -1) * (R.wid / 2 + 2), 0.3, -R.len / 2 + i * step); lights.setMatrixAt(i * 2 + s, m) }
  g.add(lights)
  return g
}
function mergeBoxes(list) {
  let nv = 0, ni = 0
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint32Array(ni)
  let vo = 0, io = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3); nrm.set(g.attributes.normal.array, vo * 3)
    const I = g.index.array
    for (let k = 0; k < I.length; k++) idx[io + k] = vo + I[k]
    vo += g.attributes.position.count; io += I.length
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

// ---------- авианосец (по авианосцу Lumina, без номеров и надписей) ----------
function deckTexture() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512; c.height = 1024
  const x = c.getContext('2d')
  x.fillStyle = '#2d333a'; x.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 9000; i++) { const v = 34 + (i % 26); x.fillStyle = `rgb(${v},${v + 3},${v + 7})`; x.fillRect((i * 397) % 512, (i * 613 + Math.floor(i / 140) * 29) % 1024, 2, 2) }
  const skid = x.createLinearGradient(150, 600, 220, 950)
  skid.addColorStop(0, 'rgba(8,10,13,0)'); skid.addColorStop(0.5, 'rgba(8,10,13,0.58)'); skid.addColorStop(1, 'rgba(8,10,13,0.12)')
  x.fillStyle = skid; x.fillRect(90, 560, 175, 410)
  x.strokeStyle = '#e0ddd2'; x.lineWidth = 7; x.strokeRect(21, 21, 470, 982)
  x.strokeStyle = '#eab826'; x.lineWidth = 4; x.setLineDash([18, 12]); x.strokeRect(35, 35, 442, 954); x.setLineDash([])
  for (const cx of [210, 310]) { x.fillStyle = '#15191e'; x.fillRect(cx - 5, 48, 10, 470); x.strokeStyle = '#ecc232'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 18, 48); x.lineTo(cx - 18, 518); x.moveTo(cx + 18, 48); x.lineTo(cx + 18, 518); x.stroke() }
  x.save(); x.translate(185, 580); x.rotate(-0.14)
  x.strokeStyle = '#edf0f5'; x.lineWidth = 6; x.strokeRect(-72, -330, 144, 680)
  x.strokeStyle = '#ecc028'; x.setLineDash([28, 22]); x.lineWidth = 5; x.beginPath(); x.moveTo(0, -320); x.lineTo(0, 340); x.stroke(); x.setLineDash([])
  x.fillStyle = '#101318'
  for (let w = 0; w < 4; w++) x.fillRect(-69, 150 + w * 44, 138, 4)
  x.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function makeCarrier(L, W) {
  const C = W.carrier
  if (!C) return null
  const D = C.deck, wid = C.wid, len = C.len
  const group = new THREE.Group()
  group.name = 'flight-carrier'
  group.position.set(C.x, 0, C.z)
  group.rotation.y = C.yaw || 0
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x5c6874, roughness: 0.62, metalness: 0.36 })
  const redHull = new THREE.MeshStandardMaterial({ color: 0x732828, roughness: 0.7, metalness: 0.2 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x2c343e, roughness: 0.55, metalness: 0.55 })
  const tex = deckTexture()
  const deckMat = new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : 0x30363d, roughness: 0.82, metalness: 0.12 })
  const add = (geo, mat, x, y, z, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; group.add(m); return m }
  const k = len / 344
  add(new THREE.BoxGeometry(wid * 0.6, 9, len * 0.9), redHull, 0, 1.5, 0)
  add(new THREE.BoxGeometry(wid * 0.7, D - 5, len * 0.95), hullMat, 0, (D - 5) / 2 + 5 - 0.5, 0)
  // Нос клином.
  const bow = new THREE.Shape()
  bow.moveTo(-wid * 0.35, 0); bow.lineTo(wid * 0.35, 0); bow.lineTo(wid * 0.18, 46 * k); bow.lineTo(-wid * 0.18, 46 * k); bow.closePath()
  const bg = new THREE.ExtrudeGeometry(bow, { depth: D - 6, bevelEnabled: false })
  bg.rotateX(-Math.PI / 2)
  add(bg, hullMat, 0, 4.5, -len * 0.47)
  add(new THREE.BoxGeometry(wid, 1.8, len), deckMat, 0, D - 0.9, 0)
  add(new THREE.BoxGeometry(wid * 0.22, 1.6, len * 0.5), deckMat, -wid * 0.48, D - 0.92, len * 0.12, 0.14)
  // Отбойник за катапультой.
  const jbd = add(new THREE.BoxGeometry(11.5, 4, 0.6), dark, -2.5, D + 1.5, len * 0.27)
  jbd.rotation.x = -0.58
  // Надстройка: башня, галереи, мостик, антенны, мачта и вращающийся радар.
  const island = new THREE.Group()
  island.position.set(wid * 0.41, D, len * 0.13)
  const ia = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; island.add(m); return m }
  ia(new THREE.BoxGeometry(13.5, 18, 46), hullMat, 0, 9, 0)
  for (const cy of [12, 19.5]) ia(new THREE.BoxGeometry(15.6, 0.65, 48), dark, -0.5, cy, 0)
  ia(new THREE.BoxGeometry(10.8, 11.5, 29), hullMat, 0, 23.5, 2)
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1c2a, roughness: 0.08, metalness: 0.92, emissive: 0x1b4652, emissiveIntensity: 0.85 })
  ia(new THREE.BoxGeometry(11.4, 2.5, 17), glass, -0.5, 25, -2.5)
  ia(new THREE.BoxGeometry(4.2, 2.4, 8.5), glass, -5.6, 21, -7)
  const panel = new THREE.MeshStandardMaterial({ color: 0x7c8894, roughness: 0.4, metalness: 0.45 })
  for (const rz of [-11, 12]) { const s = ia(new THREE.BoxGeometry(6.2, 6.2, 0.75), panel, -6.85, 14.5, rz); s.rotation.y = Math.PI / 2 }
  const white = new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.35, metalness: 0.1 })
  for (const sz of [-6, 10]) ia(new THREE.SphereGeometry(2.1, 14, 12), white, 0.5, 31, sz)
  ia(new THREE.CylinderGeometry(0.42, 1.5, 22, 8), dark, 0, 39, 3)
  ia(new THREE.BoxGeometry(11, 0.55, 0.55), dark, 0, 41.5, 3)
  const radar = new THREE.Group()
  radar.position.set(0, 47.5, 3)
  radar.add(new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.5, 0.75), new THREE.MeshStandardMaterial({ color: 0xdbe4ec, roughness: 0.35, metalness: 0.55 })))
  island.add(radar)
  ia(new THREE.SphereGeometry(0.65, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.25, 0.2), toneMapped: false }), 0, 50.6, 3)
  group.add(island)
  // Огни по краю палубы: зелёные, у носа жёлтые.
  const green = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 2.5, 1.0), toneMapped: false })
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.25), toneMapped: false })
  const lg = new THREE.BoxGeometry(0.55, 0.35, 0.9)
  const zs = []
  for (let z = -len / 2 + 12; z <= len / 2 - 8; z += 22) zs.push(z)
  for (const mat of [green, amber]) {
    const list = zs.filter((z) => (z < -len * 0.25) === (mat === amber))
    const im = new THREE.InstancedMesh(lg, mat, list.length * 2)
    const m = new THREE.Matrix4()
    list.forEach((z, i) => { m.makeTranslation(-wid / 2 + 1.5, D + 0.18, z); im.setMatrixAt(i * 2, m); m.makeTranslation(wid / 2 - 1.5, D + 0.18, z); im.setMatrixAt(i * 2 + 1, m) })
    group.add(im)
  }
  group.userData.radar = radar
  return group
}
