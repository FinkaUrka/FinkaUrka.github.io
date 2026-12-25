/*
 * genre-flight-sky.js: небо движка полётов genre-flight.js: купол неба (градиент в три цвета, солнце с ореолом,
 * облачный слой в шейдере с серебряной кромкой), звёзды ночью, космос (звёзды, туманность, планета с атмосферой,
 * астероиды) и облака из мягких спрайтов, сквозь которые можно пролететь (inCloud).
 * Собирает genre-flight-world.js; цвета из палитры look3d (небо, горизонт, солнце) и времени темы.
 *
 *   const sky = makeSkyDome(L, T, { radius, sunDir, below })    // купол: sky.mesh, sky.update(t, cam, sunDir)
 *   const space = makeSpace(L, T, W, { radius })                 // космос: space.group, space.update(dt, t, cam)
 *   const cl = makeClouds(L, T, W, { tier })                     // облака: cl.group, cl.update(dt, cam), cl.inCloud(x, y, z)
 */
import * as THREE from 'three'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
function rngOf(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const col = (c) => new THREE.Color(c)
const mixC = (a, b, k) => col(a).lerp(col(b), k)
const RETRO = { '8bit': 1, '16bit': 1, '32bit': 1 }

// Общий кусок шума для шейдеров.
const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm4(vec2 p) {
    float v = 0.0; float a = 0.5; mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.04; a *= 0.5; }
    return v;
  }
  float fbm2(vec2 p) { return noise(p) * 0.66 + noise(p * 2.13 + 3.7) * 0.34; }
`

// Цвета неба по палитре, времени и погоде: верх, середина, горизонт, солнце, светлый и тёмный цвет облаков.
export function skyColors(L, T) {
  const p = L.palette || {}
  const night = T.time === 'night' || !!(L.look && L.look.night)
  const sky = p.sky || '#5d9be0', hor = p.horizon || '#cfe4f7', sun = p.sun || '#fff5e0'
  let top = mixC(sky, night ? '#000008' : '#06225a', night ? 0.55 : 0.5), mid = col(sky), horizon = col(hor), sunC = col(sun)
  let cLight = night ? mixC(hor, '#1a2238', 0.6) : col('#fff8ee'), cDark = night ? col('#05070e') : col('#3a4b60')
  if (T.time === 'dawn' || T.time === 'dusk') { cLight = mixC('#ffe2c8', hor, 0.3); cDark = mixC('#3a3550', sky, 0.25) }
  const w = T.weather
  if (w === 'storm' || w === 'rain') {
    const g = w === 'storm' ? 0.55 : 0.35
    top.lerp(col('#2a3038'), g); mid.lerp(col('#59636e'), g); horizon.lerp(col('#8c96a0'), g); cLight.lerp(col('#9aa3ad'), g); cDark.lerp(col('#22282f'), g); sunC.multiplyScalar(1 - g * 0.8)
  } else if (w === 'snow' || w === 'fog') { mid.lerp(col('#b8c2cc'), 0.4); horizon.lerp(col('#dfe5ea'), 0.5); top.lerp(col('#8995a3'), 0.3) }
  else if (w === 'dust') { horizon.lerp(col('#d6b27a'), 0.55); mid.lerp(col('#c9a776'), 0.35); top.lerp(col('#7a6a55'), 0.25) }
  return { top, mid, horizon, sun: sunC, cLight, cDark, night }
}

// ---------- купол неба (по куполу Lumina Fighter Jets) ----------
export function makeSkyDome(L, T, o = {}) {
  const C = skyColors(L, T)
  const st = T.style
  const density = clamp(0.25 + (T.world ? T.world.clouds : 0.5) * 0.45 + (T.weather === 'storm' ? 0.35 : T.weather === 'rain' ? 0.25 : 0), 0, 1)
  const geo = new THREE.SphereGeometry(o.radius || 18500, 64, 40)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      uSunDir: { value: (o.sunDir || new THREE.Vector3(0.46, 0.38, -0.8)).clone().normalize() },
      uSkyTop: { value: C.top }, uSkyMid: { value: C.mid }, uSkyHorizon: { value: C.horizon }, uSunColor: { value: C.sun },
      uCloudLight: { value: C.cLight }, uCloudDark: { value: C.cDark }, uCloudDensity: { value: density },
      uBelow: { value: o.below ? o.below.clone() : C.horizon.clone() },
      uTime: { value: 0 }, uNight: { value: C.night ? 1 : 0 },
      uBands: { value: st === 'toon' || st === 'anime' || st === 'clay' ? 5 : st === 'lowpoly' ? 8 : 0 },
      uPoster: { value: RETRO[st] ? 6 : 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir; uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyHorizon; uniform vec3 uSunColor;
      uniform vec3 uCloudLight; uniform vec3 uCloudDark; uniform float uCloudDensity; uniform vec3 uBelow;
      uniform float uTime; uniform float uNight; uniform float uBands; uniform float uPoster;
      varying vec3 vWorldDir;
      ${NOISE}
      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float y = max(dir.y, 0.0001);
        float gy = pow(y, 0.36);
        float gt = pow(y, 0.92);
        // Мультяшные стили: градиент полосами.
        if (uBands > 0.5) { gy = floor(gy * uBands + 0.5) / uBands; gt = floor(gt * uBands + 0.5) / uBands; }
        vec3 sky = mix(uSkyHorizon, uSkyMid, gy);
        sky = mix(sky, uSkyTop, gt);
        float sunDot = max(dot(dir, sunDir), 0.0001);
        float day = 1.0 - uNight;
        float horizonSun = pow(max(0.0001, 1.0 - y), 6.0) * pow(sunDot, 2.5) * 0.32 * day;
        float mie = (pow(sunDot, 10.0) * 0.38 + pow(sunDot, 80.0) * 0.65) * mix(0.18, 1.0, day);
        float disc = smoothstep(mix(0.9989, 0.99955, uNight), mix(0.99965, 0.99985, uNight), sunDot) * mix(1.6, 3.2, day);
        sky += uSunColor * (mie + horizonSun + disc);
        // Звёзды ночью.
        if (uNight > 0.5 && dir.y > 0.0) {
          vec2 sp = dir.xz / (dir.y + 0.35) * 220.0;
          float s = hash(floor(sp));
          float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 40.0);
          sky += vec3(0.9, 0.95, 1.0) * step(0.9975, s) * tw * smoothstep(0.02, 0.25, dir.y) * 1.4;
        }
        // Облачный слой: плотность из шума, тень от солнца одним шагом, серебряная кромка.
        if (dir.y > 0.012 && uCloudDensity > 0.01) {
          vec2 uv = dir.xz / (dir.y + 0.14) * 0.78;
          uv += vec2(uTime * 0.0038, uTime * 0.0018);
          float thresh = mix(0.70, 0.45, uCloudDensity);
          float cBase = fbm4(uv * 1.15);
          float cDetail = fbm2(uv * 3.2 - vec2(cBase * 0.45, -cBase * 0.35));
          float c0 = cBase * 0.74 + cDetail * 0.26;
          float density = smoothstep(thresh, thresh + 0.25, c0);
          if (density > 0.005) {
            vec2 sunStep = sunDir.xz / max(sunDir.y + 0.28, 0.28) * 0.16;
            float cSun = smoothstep(thresh, thresh + 0.25, fbm2((uv + sunStep) * 1.15));
            float transmittance = exp(-cSun * 1.85);
            float silver = pow(sunDot, 7.0) * (1.0 - density * 0.52) * 0.95 * day;
            float lightAmt = clamp(0.16 + transmittance * 0.86 + (cDetail - 0.5) * 0.25, 0.0, 1.0);
            if (uBands > 0.5) lightAmt = floor(lightAmt * 3.0 + 0.5) / 3.0;
            vec3 cCol = mix(uCloudDark, uCloudLight, lightAmt);
            cCol += uSunColor * silver * 0.82;
            float horizonFade = smoothstep(0.012, 0.20, dir.y);
            sky = mix(sky, cCol, clamp(density * horizonFade * 0.96, 0.0, 1.0));
          }
        }
        // Ниже горизонта: цвет дымки (земля и море уходят в неё).
        if (dir.y < 0.0) sky = mix(uSkyHorizon, uBelow, clamp(-dir.y * 6.0, 0.0, 1.0));
        if (uPoster > 0.5) sky = floor(sky * uPoster + 0.5) / uPoster;
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  mesh.name = 'flight-sky'
  return {
    mesh, colors: C,
    update(t, cam, sunDir) {
      if (cam) mesh.position.copy(cam)
      mat.uniforms.uTime.value = t
      if (sunDir) mat.uniforms.uSunDir.value.copy(sunDir)
    },
    dispose() { geo.dispose(); mat.dispose() },
  }
}

// ---------- космос: звёзды, туманность, планета, астероиды ----------
export function makeSpace(L, T, W, o = {}) {
  const group = new THREE.Group()
  group.name = 'flight-space'
  const R = o.radius || 50000
  const rnd = rngOf((T.seed | 0) + 77)
  // Купол: тёмная синева, туманность из шума, звёзды разной яркости.
  const nebA = mixC(L.palette && L.palette.accent ? L.palette.accent : '#ff7a3d', '#6a2cff', 0.5), nebB = col('#1a6dff')
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uA: { value: nebA }, uB: { value: nebB }, uSeed: { value: (T.seed % 97) * 0.37 } },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uA; uniform vec3 uB; uniform float uSeed; varying vec3 vDir;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        vec2 p = vec2(atan(d.z, d.x) * 1.6, d.y * 3.2) + uSeed;
        float n = fbm4(p * 1.3);
        float band = exp(-pow(d.y * 2.6 - 0.4 * sin(d.x * 2.0 + uSeed), 2.0));
        vec3 c = vec3(0.004, 0.006, 0.016) + mix(uB, uA, smoothstep(0.35, 0.8, fbm4(p * 2.7 + 4.0))) * pow(n, 2.6) * band * 0.38;
        vec2 sp = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 260.0;
        float s = hash(floor(sp));
        c += vec3(0.85, 0.9, 1.0) * step(0.9965, s) * (0.6 + 0.8 * hash(floor(sp) + 3.1));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 0.9, 48, 32), domeMat)
  dome.frustumCulled = false
  dome.renderOrder = -1000
  group.add(dome)
  // Звёзды точками (крупные, видны и на телефоне).
  const n = 2400, pos = new Float32Array(n * 3), cs = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const u = rnd() * Math.PI * 2, v = Math.acos(rnd() * 2 - 1), r = R * 0.85
    pos[i * 3] = Math.sin(v) * Math.cos(u) * r; pos[i * 3 + 1] = Math.cos(v) * r; pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r
    const k = 0.5 + rnd() * 0.9, warm = rnd()
    cs[i * 3] = k * (warm > 0.8 ? 1 : 0.8); cs[i * 3 + 1] = k * 0.88; cs[i * 3 + 2] = k * (warm < 0.3 ? 1.1 : 0.9)
  }
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  sg.setAttribute('color', new THREE.BufferAttribute(cs, 3))
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false }))
  stars.frustumCulled = false
  stars.renderOrder = -999
  group.add(stars)

  // Планета: полосы из шума в цвета вершин, свет от солнца, ободок атмосферы.
  let planet = null, atmo = null
  if (W.planet) {
    const P = W.planet
    const pg = new THREE.SphereGeometry(P.r, 96, 64)
    const pp = pg.attributes.position, pc = new Float32Array(pp.count * 3)
    const gas = (T.seed % 3) === 0
    const tones = gas ? ['#c8a27a', '#e3cfae', '#9c6b4a', '#f0e2c8', '#b4835c'] : ['#1f4e8c', '#2f6aa8', '#3d7a3a', '#c9b88a', '#e9eef2']
    const tc = tones.map(col)
    const v = new THREE.Vector3()
    for (let i = 0; i < pp.count; i++) {
      v.fromBufferAttribute(pp, i).normalize()
      let c
      if (gas) {
        const b = (v.y * 6 + Math.sin(v.x * 5 + v.z * 3) * 0.35 + 10) % tones.length
        c = tc[Math.floor(b)].clone().lerp(tc[(Math.floor(b) + 1) % tc.length], b % 1)
      } else {
        const h = Math.sin(v.x * 7.1 + T.seed) * Math.cos(v.z * 5.3) + Math.sin(v.y * 9.7 + v.x * 3.1) * 0.6
        c = h > 0.55 ? (Math.abs(v.y) > 0.8 ? tc[4] : h > 0.95 ? tc[3] : tc[2]) : h > 0.3 ? tc[1] : tc[0]
        if (Math.abs(v.y) > 0.86) c = tc[4]
      }
      pc[i * 3] = c.r; pc[i * 3 + 1] = c.g; pc[i * 3 + 2] = c.b
    }
    pg.setAttribute('color', new THREE.BufferAttribute(pc, 3))
    planet = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, fog: false }))
    planet.position.set(P.x, P.y, P.z)
    planet.rotation.z = 0.35
    group.add(planet)
    const am = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uCol: { value: gas ? col('#ffd9a0') : col('#5fb4ff') } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main() { float f = pow(clamp(1.0 + dot(vN, vV), 0.0, 1.0), 3.0); gl_FragColor = vec4(uCol * f * 1.6, f); }`,
    })
    atmo = new THREE.Mesh(new THREE.SphereGeometry(P.r * 1.035, 64, 40), am)
    atmo.position.copy(planet.position)
    group.add(atmo)
  }

  // Астероиды: неровные многогранники одним вызовом, медленно вращаются.
  let rocks = null
  const spin = []
  if (W.rocks && W.rocks.length) {
    const g = new THREE.IcosahedronGeometry(1, 2)
    const p = g.attributes.position, v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const k = 1 + 0.22 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.3) + 0.1 * Math.sin(v.y * 7.0 + v.z * 5.0)
      v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    rocks = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#7a7268', roughness: 0.95, metalness: 0.05, flatShading: T.style !== 'real' }), W.rocks.length)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3()
    W.rocks.forEach((k, i) => {
      const r2 = rngOf(k.seed || i + 1)
      e.set(r2() * 6, r2() * 6, r2() * 6)
      spin.push({ e: e.clone(), w: [(r2() - 0.5) * 0.2, (r2() - 0.5) * 0.2, (r2() - 0.5) * 0.2], s: [k.r * (0.8 + r2() * 0.4), k.r * (0.7 + r2() * 0.4), k.r * (0.8 + r2() * 0.4)], p: [k.x, k.y, k.z] })
      q.setFromEuler(e); s.set(...spin[i].s)
      m.compose(new THREE.Vector3(k.x, k.y, k.z), q, s)
      rocks.setMatrixAt(i, m)
    })
    rocks.castShadow = false
    group.add(rocks)
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3()
  return {
    group,
    update(dt, t, cam) {
      if (cam) { dome.position.copy(cam); stars.position.copy(cam) }
      if (planet) planet.rotation.y += dt * 0.004
      if (rocks) {
        for (let i = 0; i < spin.length; i++) {
          const S = spin[i]
          S.e.x += S.w[0] * dt; S.e.y += S.w[1] * dt; S.e.z += S.w[2] * dt
          q4.setFromEuler(S.e); s4.set(S.s[0], S.s[1], S.s[2]); p4.set(S.p[0], S.p[1], S.p[2])
          rocks.setMatrixAt(i, m4.compose(p4, q4, s4))
        }
        rocks.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() })
    },
  }
}

// ---------- облака из мягких спрайтов ----------
// Текстура облака без холста (работает и без document): несколько долей с освещённым верхом и тенью снизу.
let cloudTex = null
function cumulusTexture() {
  if (cloudTex) return cloudTex
  const N = 128, data = new Uint8Array(N * N * 4)
  const lobes = [
    { x: 64, y: 72, r: 42, top: [244, 248, 252], bot: [152, 173, 196], a: 0.72 },
    { x: 38, y: 74, r: 29, top: [238, 244, 250], bot: [143, 164, 188], a: 0.68 },
    { x: 90, y: 74, r: 30, top: [238, 244, 250], bot: [143, 164, 188], a: 0.68 },
    { x: 56, y: 51, r: 33, top: [255, 255, 255], bot: [197, 213, 230], a: 0.82 },
    { x: 76, y: 56, r: 28, top: [255, 255, 255], bot: [191, 208, 226], a: 0.78 },
    { x: 64, y: 41, r: 22, top: [255, 255, 255], bot: [221, 232, 244], a: 0.76 },
  ]
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let r = 0, g = 0, b = 0, a = 0
    for (const lb of lobes) {
      const d = Math.hypot(px - lb.x, py - lb.y) / lb.r
      if (d >= 1) continue
      const la = lb.a * (d < 0.55 ? 1 : d < 0.85 ? 1 - (d - 0.55) / 0.3 * 0.75 : 0.25 * (1 - (d - 0.85) / 0.15))
      const k = clamp((py - (lb.y - lb.r * 0.28)) / (lb.r * 1.4), 0, 1)
      const cr = lb.top[0] + (lb.bot[0] - lb.top[0]) * k, cg = lb.top[1] + (lb.bot[1] - lb.top[1]) * k, cb = lb.top[2] + (lb.bot[2] - lb.top[2]) * k
      // Наложение «поверх».
      r = cr * la + r * (1 - la); g = cg * la + g * (1 - la); b = cb * la + b * (1 - la); a = la + a * (1 - la)
    }
    const o = ((N - 1 - py) * N + px) * 4
    const ia = a > 0.001 ? 1 / a : 0
    data[o] = clamp(r * ia, 0, 255); data[o + 1] = clamp(g * ia, 0, 255); data[o + 2] = clamp(b * ia, 0, 255); data[o + 3] = clamp(a * 255, 0, 255)
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  cloudTex = t
  return t
}

// Высота облачного слоя по машине: вертолёт и дракон летают ниже.
const BAND = { jet: 1, ship: 1, prop: 0.8, creature: 0.6, heli: 0.45 }
const COUNT = { high: 54, mid: 34, low: 18 }

export function makeClouds(L, T, W, o = {}) {
  const group = new THREE.Group()
  group.name = 'flight-clouds'
  const C = skyColors(L, T)
  const amount = clamp((T.world ? T.world.clouds : 0.6) * (T.weather === 'storm' ? 1.6 : T.weather === 'rain' ? 1.35 : T.weather === 'clear' ? 1 : 1.15), 0, 1.6)
  const max = Math.round(COUNT.high * amount)
  const tex = cumulusTexture()
  const band = BAND[W.craft] || 1
  const rnd = rngOf((T.seed | 0) * 13 + 5)
  const clusters = []
  const spread = W.R * 1.7
  for (let i = 0; i < max; i++) {
    const ang = (i / Math.max(1, max)) * Math.PI * 2 + (i % 7) * 0.23 + rnd() * 0.3
    const rad = 400 + rnd() * spread
    const cx = Math.cos(ang) * rad, cz = Math.sin(ang) * rad
    let cy = (480 + rnd() * 1270) * band
    const fl = W.floor(cx, cz)
    if (fl > -1e8) cy = Math.max(cy, fl + 160 * band + 60)
    const cluster = new THREE.Group()
    cluster.position.set(cx, cy, cz)
    const k = band * (0.8 + rnd() * 0.5)
    const puffs = 5 + (i % 4)
    const list = []
    for (let p = 0; p < puffs; p++) {
      const lower = p < 2
      const base = lower ? 0.44 : 0.52 + (p % 2) * 0.14
      const m = new THREE.SpriteMaterial({ map: tex, color: lower ? C.cDark.clone().lerp(C.cLight, 0.35) : C.cLight.clone(), transparent: true, opacity: base, depthWrite: false, fog: true })
      const sp = new THREE.Sprite(m)
      const sx = (460 + ((i * 59 + p * 103) % 480)) * k, sy = (190 + ((i * 37 + p * 71) % 175)) * k
      sp.scale.set(sx, sy, 1)
      sp.position.set(((p - puffs * 0.5) * 160 + Math.sin(i + p) * 85) * k, (lower ? -34 + p * 10 : 24 + p * 14) * k, Math.cos(i + p * 2) * 135 * k)
      cluster.add(sp)
      list.push({ sp, m, base, sx, sy })
    }
    group.add(cluster)
    clusters.push({ g: cluster, list, r: 900 * k, drift: 2 + rnd() * 3 })
  }
  let shown = clusters.length
  function setTier(tier) {
    shown = Math.min(clusters.length, Math.round((COUNT[tier] || COUNT.mid) * amount))
    clusters.forEach((c, i) => { c.g.visible = i < shown })
  }
  setTier(o.tier || 'high')
  const wp = new THREE.Vector3()
  return {
    group,
    setTier,
    // Дрейф по ветру и мягкое исчезание спрайтов у самой камеры (влёт в облако без резкой стенки).
    update(dt, cam) {
      for (let i = 0; i < shown; i++) {
        const c = clusters[i]
        c.g.position.x += c.drift * dt
        if (c.g.position.x > spread + 600) c.g.position.x -= (spread + 600) * 2
        if (!cam) continue
        const dc = c.g.position.distanceTo(cam)
        if (dc > c.r + 700) { for (const s of c.list) if (s.m.opacity !== s.base) s.m.opacity = s.base; continue }
        for (const s of c.list) {
          s.sp.getWorldPosition(wp)
          s.m.opacity = s.base * (0.12 + 0.88 * sstep(30, Math.max(120, s.sx * 0.45), wp.distanceTo(cam)))
        }
      }
    },
    // Насколько точка внутри облака 0..1: эллипсоиды долей, глубже к середине.
    inCloud(x, y, z) {
      let best = 0
      for (let i = 0; i < shown; i++) {
        const c = clusters[i], g = c.g.position
        if (Math.abs(x - g.x) > c.r || Math.abs(z - g.z) > c.r || Math.abs(y - g.y) > 320) continue
        for (const s of c.list) {
          const p = s.sp.position, sc = c.g.scale.x
          const dx = (x - g.x - p.x * sc) / (s.sx * 0.42), dy = (y - g.y - p.y * sc) / (s.sy * 0.38), dz = (z - g.z - p.z * sc) / (s.sx * 0.42)
          const d = dx * dx + dy * dy + dz * dz
          if (d < 1) best = Math.max(best, 1 - d)
        }
      }
      return Math.min(1, best * 1.6)
    },
    dispose() { for (const c of clusters) for (const s of c.list) s.m.dispose() },
  }
}
