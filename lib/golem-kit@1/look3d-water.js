/*
 * look3d-water.js: стилизованная вода look3d (под мостом, под обрывом, открытое море).
 *
 * Один шейдер на плоскости с сеткой 4x4, свет и тени сцены (lights: true), туман three:
 *   - зыбь в вершинах (две синусоиды), мелкие волны в пикселях (сумма 2-4 синусоид по ступени);
 *     low-poly: грани (вершины сдвинуты, нормаль грани плюс наклон треугольных ячеек), воксели
 *     и пиксель по сетке, мультяшный и аниме ступенями света и пены;
 *   - у берега светлее и бирюзовее, вдали глубже; френель: под острым углом вода берёт цвет неба;
 *   - блик солнца, белые гребни на волнах, пена у берегов, опор моста и стен обрыва;
 *   - тень от моста и предметов мягче, чем на земле.
 * Где суша: карта берега сверху (shore). Рельеф и срез опор по уровню воды рисуются в цель
 * 256x256 (на low 128x128) ортокамерой сверху, затем размытие: r мелководье, g близость суши.
 * Карта перерисовывается, когда вода переезжает за камерой (шаг 8) или меняется рельеф и ряды
 * моста: несколько раз в секунду на бегу, проход стоит доли миллисекунды.
 */
import * as THREE from 'three'
import { mix, shade } from './look3d-base.js'

// Ступени качества: waves мелких волн в пикселе (0: ни волн, ни гребней), shore размер карты берега.
// soft: программный WebGL (сервер бота, L.soft): без мелких волн, граней-ячеек, блика и гребней (их код
// вырезан из шейдера), кадр считает процессор.
export const WATER_TIERS = { high: { waves: 4, shore: 256 }, mid: { waves: 3, shore: 256 }, low: { waves: 2, shore: 128 }, soft: { waves: 0, shore: 128 } }
// Вид по стилю: facet грани (low-poly), grid шаг сетки узора (пиксель, воксели), bands ступени
// света и пены (0 плавно), crest сила белых гребней, foam пены, spec блика, fresnel отражения неба,
// swell высота зыби, jitter сдвиг вершин для граней.
export const WATER_STYLE = {
  lowpoly: { facet: 1, grid: 0, bands: 0, crest: 0.85, foam: 1, spec: 1.1, fresnel: 0.55, swell: 1, jitter: 1 },
  voxel: { facet: 1, grid: 0.5, bands: 3, crest: 0.6, foam: 1, spec: 1, fresnel: 0.5, swell: 0.6, jitter: 0 },
  toon: { facet: 0, grid: 0, bands: 3, crest: 0.7, foam: 1, spec: 1, fresnel: 0.5, swell: 0.8, jitter: 0 },
  clay: { facet: 0, grid: 0, bands: 0, crest: 0.5, foam: 1, spec: 0.5, fresnel: 0.45, swell: 0.7, jitter: 0 },
  anime: { facet: 0, grid: 0, bands: 3, crest: 0.8, foam: 1, spec: 1.2, fresnel: 0.6, swell: 0.8, jitter: 0 },
  pixel: { facet: 0, grid: 0.35, bands: 2, crest: 0.7, foam: 1, spec: 1, fresnel: 0.45, swell: 0.6, jitter: 0 },
  // Ретро: 8 и 16 бит в 3D как pixel; 32 бита: грани и ступени, без блика (приставка без отражений).
  '8bit': { facet: 0, grid: 0.5, bands: 2, crest: 0.6, foam: 1, spec: 0.6, fresnel: 0.4, swell: 0.5, jitter: 0 },
  '16bit': { facet: 0, grid: 0.35, bands: 2, crest: 0.7, foam: 1, spec: 1, fresnel: 0.45, swell: 0.6, jitter: 0 },
  '32bit': { facet: 1, grid: 0, bands: 3, crest: 0.5, foam: 0.8, spec: 0.4, fresnel: 0.35, swell: 0.7, jitter: 1 },
  minimal: { facet: 0, grid: 0, bands: 0, crest: 0.35, foam: 0.75, spec: 0.7, fresnel: 0.45, swell: 0.6, jitter: 0 },
  neon: { facet: 0, grid: 0, bands: 0, crest: 0.4, foam: 0.6, spec: 1.4, fresnel: 0.5, swell: 0.7, jitter: 0 },
  // Реализм (look3d-real.js): гладкая тёмная вода, сильнее блик и отражение, меньше пены.
  real: { facet: 0, grid: 0, bands: 0, crest: 0.3, foam: 0.45, spec: 1.3, fresnel: 0.65, swell: 0.6, jitter: 0 },
}

// waterLook(look, deep, tier) -> параметры воды: цвета (deep, shallow линейные; foam, skyLo, skyHi
// цвета экрана), сила гребней, пены, блика, френеля, вид по стилю и ступени.
export function waterLook(look, deep, tier = 'high') {
  const p = look.palette, st = WATER_STYLE[look.style] || WATER_STYLE.toon, t = WATER_TIERS[tier] || WATER_TIERS.mid
  const night = !!look.night, set = look.setting
  const lagoon = set === 'desert' ? '#4fd6c4' : set === 'fantasy' ? '#62e0e6' : '#43c6dc'
  const shallow = night ? mix(deep, set === 'cyberpunk' || set === 'retro' ? p.glow : p.horizon, 0.3) : shade(mix(deep, lagoon, 0.55), 0.06)
  return {
    deep, shallow,
    foam: night ? mix(p.horizon, '#ffffff', 0.45) : '#f2fbff',
    skyHi: p.sky, skyLo: mix(p.horizon, p.sky, 0.35),
    spec: night ? p.glow : p.sun,
    crest: st.crest * (night ? 0.5 : 1), foamK: st.foam * (night ? 0.6 : 1), specK: st.spec, fresnel: st.fresnel * (night ? 0.7 : 1),
    facet: st.facet, grid: st.grid, bands: st.bands, swell: st.swell, jitter: st.jitter,
    waves: t.waves, shore: t.shore,
  }
}

// Срез геометрии плоскостью y (местные координаты ряда): отрезки по контуру опор, каждый лентой
// ширины w над водой. Пусто, если ничего не пересекает воду.
export function crossSection(geo, y, w = 0.3) {
  const pos = geo.attributes.position, idx = geo.index
  const n = idx ? idx.count : pos.count
  const out = []
  const v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = idx ? idx.getX(i + k) : i + k
      v[k][0] = pos.getX(j); v[k][1] = pos.getY(j); v[k][2] = pos.getZ(j)
    }
    const pts = []
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3]
      if ((a[1] - y) * (b[1] - y) < 0) { const t = (y - a[1]) / (b[1] - a[1]); pts.push(a[0] + t * (b[0] - a[0]), a[2] + t * (b[2] - a[2])) }
    }
    if (pts.length !== 4) continue
    const dx = pts[2] - pts[0], dz = pts[3] - pts[1], len = Math.hypot(dx, dz)
    if (len < 1e-4) continue
    const nx = (-dz / len) * w, nz = (dx / len) * w, yy = y + 0.5
    const A = [pts[0] + nx, yy, pts[1] + nz], B = [pts[0] - nx, yy, pts[1] - nz], C = [pts[2] - nx, yy, pts[3] - nz], D = [pts[2] + nx, yy, pts[3] + nz]
    out.push(...A, ...B, ...C, ...A, ...C, ...D)
  }
  if (!out.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  return g
}

const WATER_VERT = `uniform float uTime; uniform float uSwell;
varying vec3 vWorld; varying vec2 vGrad;
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
  vec3 transformed = position;
  vec4 wq = modelMatrix * vec4(transformed, 1.0);
#ifdef JITTER
  vec2 cell = floor(wq.xz / 4.0 + 0.5);
  transformed.x += (fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5) - 0.5) * 1.8;
  transformed.z += (fract(sin(dot(cell, vec2(39.35, 11.13))) * 24634.6) - 0.5) * 1.8;
#endif
  // Зыбь: две синусоиды по миру (как раньше), высота uSwell.
  float a1 = wq.x * 0.45 + uTime * 1.3, a2 = wq.z * 0.37 + wq.x * 0.21 + uTime;
  transformed.y += (sin(a1) * 0.16 + cos(a2) * 0.16) * uSwell;
  vGrad = vec2(cos(a1) * 0.072 - sin(a2) * 0.0336, -sin(a2) * 0.0592) * uSwell;
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  vec3 transformedNormal = normalMatrix * objectNormal;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  vWorld = worldPosition.xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`

const WATER_FRAG = `uniform float uTime;
uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSpec;
uniform vec3 uFoam; uniform vec3 uSkyLo; uniform vec3 uSkyHi;
uniform vec4 uLook; uniform vec4 uShoreBox; uniform sampler2D uShore;
#ifdef MIRROR
uniform sampler2D tMirror; uniform mat4 uMirM; uniform float uMirK;
#endif
varying vec3 vWorld; varying vec2 vGrad;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + 1.0), f.x), f.y); }
// Мелкие волны: высота и наклон (dh/dx, dh/dz) суммы синусоид.
vec3 waves(vec2 p, float t) {
  vec3 r = vec3(0.0);
#if WAVES > 0
  vec2 d; float ph;
  d = vec2(0.94, 0.33); ph = dot(d, p) * 1.25 + t * 1.6; r += vec3(0.06 * sin(ph), 0.075 * d * cos(ph));
  d = vec2(-0.51, 0.86); ph = dot(d, p) * 1.7 + t * 2.1; r += vec3(0.045 * sin(ph), 0.0765 * d * cos(ph));
#if WAVES > 2
  d = vec2(0.24, -0.97); ph = dot(d, p) * 2.6 + t * 2.7; r += vec3(0.03 * sin(ph), 0.078 * d * cos(ph));
#endif
#if WAVES > 3
  d = vec2(-0.91, -0.41); ph = dot(d, p) * 3.6 + t * 3.3; r += vec3(0.018 * sin(ph), 0.0648 * d * cos(ph));
#endif
#endif
  return r;
}
float bands(float x) {
#if BANDS > 0
  return floor(x * float(BANDS) + 0.5) / float(BANDS);
#else
  return x;
#endif
}
void main() {
  vec2 p = vWorld.xz;
#if GRID > 0
  p = (floor(p / GRIDSTEP) + 0.5) * GRIDSTEP;
#endif
  float t = uTime;
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  // Мелкая рябь гаснет вдали (пиксель больше волны): без мерцания у горизонта.
  float near = 1.0 - smoothstep(18.0, 70.0, dist);
#ifdef FACET
  // Грани: треугольные ячейки (сторона около 1.4, вытянуты поперёк волны), у каждой наклон
  // мелких волн в её середине: узор связный, как гранёные гребни, а не мозаика. Плюс грань зыби.
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
#if WAVES > 0
  vec2 q = vec2(p.x * 0.55, p.y * 0.9); q.x += q.y * 0.5;
  vec2 cell = floor(q), f = fract(q);
  float up = step(f.y, f.x);
  vec2 id = cell * 2.0 + up;
  vec2 cq = cell + mix(vec2(0.3333, 0.6667), vec2(0.6667, 0.3333), up);
  vec3 w = waves(vec2((cq.x - cq.y * 0.5) / 0.55, cq.y / 0.9), t);
  float r1 = h12(id);
  n = normalize(n + vec3(-w.y, 0.0, -w.z) * 1.7 * near + vec3(r1 - 0.5, 0.0, h12(id + 7.1) - 0.5) * 0.06 * near);
  float crestH = w.x / 0.153 + (r1 - 0.5) * 0.25;
#endif
#else
  vec3 w = waves(p, t);
  float crestH = w.x / 0.153;
  vec2 g = vGrad + w.yz * near;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
#endif
  // Берег: r мелководье (1 у кромки), g близость суши после размытия.
  vec2 sh = vec2(0.0);
  if (uShoreBox.w > 0.5) sh = texture2D(uShore, vec2((vWorld.x - uShoreBox.x) * uShoreBox.z + 0.5, (uShoreBox.y - vWorld.z) * uShoreBox.z + 0.5)).rg;
  float shallow = smoothstep(0.12, 0.95, sh.r);
  vec3 base = mix(uDeep, uShallow, shallow);
  vec3 nV = normalize((viewMatrix * vec4(n, 0.0)).xyz);
  float shadow = getShadowMask();
  vec3 irr = vec3(0.0), spec = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
  irr += getHemisphereLightIrradiance(hemisphereLights[0], nV);
#endif
#if NUM_DIR_LIGHTS > 0
  DirectionalLight dl = directionalLights[0];
  float ndl = max(dot(nV, dl.direction), 0.0);
  // Толща воды светится ровнее земли: половина света от солнца не зависит от наклона; тень мягче.
  float lit = mix(0.45, 1.0, shadow);
  irr += dl.color * (0.5 + 0.5 * ndl) * lit;
#if WAVES > 0
  vec3 vV = normalize((viewMatrix * vec4(V, 0.0)).xyz);
  float sp = pow(max(dot(reflect(-dl.direction, nV), vV), 0.0), 90.0);
#if BANDS > 0
  sp = smoothstep(0.3, 0.45, sp) * 1.4;
#endif
  spec = uSpec * sp * uLook.z * shadow * (0.35 + 0.65 * near) * 3.0;
#endif
#endif
  vec3 col = base * irr * RECIPROCAL_PI + spec;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Дальше цвета экрана: отражение неба (френель), гребни и пена, как небо look3d.
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float fr = 1.0 - ndv;
  fr = uLook.w * fr * fr * fr * fr;
  vec3 R = reflect(-V, n);
  vec3 skyC = mix(uSkyLo, uSkyHi, 0.3 + 0.7 * clamp(R.y * 3.0, 0.0, 1.0));
#ifdef MIRROR
  // Настоящее отражение мира (look3d-mirror.js, A.wet({ water: true })) вместо цвета неба, сдвиг по наклону волны.
  vec4 mq = uMirM * vec4(vWorld.x, vWorld.y, vWorld.z, 1.0);
  skyC = mix(skyC, texture2D(tMirror, mq.xy / mq.w + n.xz * 0.12).rgb, 0.9);
  fr = clamp(fr * 1.6 + 0.12, 0.0, 1.0) * uMirK;
#endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, skyC, clamp(bands(fr), 0.0, 0.75));
  // Гребни (белые чёрточки на вершинах мелких волн) вблизи и пена у суши, рваные шумом; дальняя
  // открытая вода их не считает (дёшево на слабом устройстве и в программном WebGL бота).
  float prox = sh.g, crest = 0.0, foam = 0.0;
#if WAVES > 0
  float cn = near;
  if (cn > 0.0 || prox > 0.02) {
    float nz = vnoise(p * 0.55 + vec2(t * 0.07, -t * 0.05));
#ifdef FACET
    // Грани крупные: светлеет только верх гребня и наполовину, иначе белые треугольники.
    crest = smoothstep(0.78, 0.95, crestH * 0.75 + (nz - 0.5) * 0.6) * uLook.x * cn * 0.6;
    float wob = h12(id) * 2.0;
#else
    crest = smoothstep(0.62, 0.86, crestH * 0.75 + (nz - 0.5) * 0.7) * uLook.x * cn;
    float wob = nz * 3.0;
#endif
#if BANDS > 0
    crest = step(0.35, crest) * uLook.x * cn;
#endif
    if (prox > 0.02) {
      // Пена: сплошная кромка у суши и полосы, бегущие к берегу.
      float band = smoothstep(0.03, 0.42, prox);
      float rim = smoothstep(0.3, 0.44, prox + (nz - 0.5) * 0.12);
      float stripe = sin(prox * 24.0 - t * 1.7 + wob) * 0.5 + 0.5;
#if BANDS > 0
      stripe = smoothstep(0.62, 0.72, stripe);
#else
      stripe = smoothstep(0.7, 0.86, stripe);
#endif
      foam = max(rim, stripe * band * 0.8) * uLook.y;
    }
  }
#else
  // Программный WebGL бота: только кромка пены у суши, без шума и полос.
  foam = smoothstep(0.3, 0.44, prox) * uLook.y;
#endif
  float sf = mix(0.78, 1.0, shadow);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFoam * sf, clamp(max(foam, crest * 0.7), 0.0, 1.0));
  #include <fog_fragment>
}`

const SHORE_VERT = `varying float vY;
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vec4 w = modelMatrix * p;
  vY = w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const SHORE_FRAG = `uniform float uWater; uniform float uDepth; varying float vY;
void main() { gl_FragColor = vec4(clamp((vY - uWater + uDepth) / uDepth, 0.0, 1.0), step(uWater, vY), 0.0, 1.0); }`
const BLUR_VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
// Гаусс на 9 текселей за 5 выборок (линейная выборка между парами).
const BLUR_FRAG = `uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec4 s = texture2D(src, vUv) * 0.227;
  s += (texture2D(src, vUv + dir * 1.385) + texture2D(src, vUv - dir * 1.385)) * 0.316;
  s += (texture2D(src, vUv + dir * 3.23) + texture2D(src, vUv - dir * 3.23)) * 0.0703;
  gl_FragColor = s;
}`

// makeWater(L, { y, color, ground, solids, version }) -> { mesh, update(dt, cx, cz), quality(q), shoreRenders }.
// ground: меш рельефа (острова и берега), solids(): ряды моста и обрыва (InstancedMesh), version():
// номер перестройки рельефа. Без рендерера (тесты под node) карта берега не строится.
export function makeWater(L, o) {
  const { look, scene, renderer } = L
  const fog = look.fog
  const S = Math.ceil((fog[1] * 2 + 60) / 8) * 8, n = Math.round(S / 4)
  let tier = L.soft ? 'soft' : L.quality || 'high'
  let wl = waterLook(look, o.color, tier)
  const rawC = (hex) => new THREE.Color().setHex(parseInt(String(hex).slice(1, 7), 16), THREE.LinearSRGBColorSpace)
  if (L.pixelPass) L.pixelPass.addColors([shade(o.color, -0.2), o.color, wl.shallow, shade(wl.shallow, 0.18), wl.foam])
  const g = new THREE.PlaneGeometry(S, S, n, n).rotateX(-Math.PI / 2)
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uSwell: { value: wl.swell },
    uDeep: { value: new THREE.Color(wl.deep) }, uShallow: { value: new THREE.Color(wl.shallow) }, uSpec: { value: new THREE.Color(wl.spec) },
    uFoam: { value: rawC(wl.foam) }, uSkyLo: { value: rawC(wl.skyLo) }, uSkyHi: { value: rawC(wl.skyHi) },
    uLook: { value: new THREE.Vector4(wl.crest, wl.foamK, wl.specK, wl.fresnel) },
    uShoreBox: { value: new THREE.Vector4(0, 0, 1 / S, 0) }, uShore: { value: null },
    tMirror: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 1 },
  }])
  let mirrored = false
  const defines = () => {
    const d = { WAVES: wl.waves, BANDS: wl.bands, GRID: wl.grid > 0 ? 1 : 0, GRIDSTEP: (wl.grid || 1).toFixed(3) }
    if (wl.facet) d.FACET = 1
    if (wl.jitter) d.JITTER = 1
    if (mirrored) d.MIRROR = 1
    return d
  }
  const mat = new THREE.ShaderMaterial({ uniforms, defines: defines(), vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, lights: true, fog: true })
  const mesh = new THREE.Mesh(g, mat)
  mesh.position.y = o.y
  mesh.receiveShadow = true
  mesh.userData.water = wl
  scene.add(mesh)

  // ---------- карта берега ----------
  let shore = null, key = '', renders = 0
  const sections = new Map()
  function shoreKit(size) {
    const opt = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }
    const k = {
      size,
      rt: new THREE.WebGLRenderTarget(size, size, { ...opt, depthBuffer: true }),
      a: new THREE.WebGLRenderTarget(size, size, opt),
      b: new THREE.WebGLRenderTarget(size, size, opt),
      cam: new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 0.1, 400),
      scene: new THREE.Scene(),
      hm: new THREE.ShaderMaterial({ uniforms: { uWater: { value: o.y }, uDepth: { value: 3 } }, vertexShader: SHORE_VERT, fragmentShader: SHORE_FRAG, side: THREE.DoubleSide }),
      blur: new THREE.ShaderMaterial({ uniforms: { src: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: BLUR_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false }),
      quad: null, qscene: new THREE.Scene(), ground: null, rows: new Map(),
    }
    k.cam.up.set(0, 0, -1)
    k.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), k.blur)
    k.quad.frustumCulled = false
    k.qscene.add(k.quad)
    if (o.ground) {
      k.ground = new THREE.Mesh(o.ground.geometry, k.hm)
      k.ground.matrixAutoUpdate = false; k.ground.matrixWorldAutoUpdate = false; k.ground.frustumCulled = false
      k.scene.add(k.ground)
    }
    return k
  }
  // Ряд моста или обрыва: срез по уровню воды лентами, те же матрицы, что у ряда.
  function rowSection(k, im) {
    if (k.rows.has(im)) return k.rows.get(im)
    let geo = sections.get(im.geometry)
    if (geo === undefined) { geo = crossSection(im.geometry, o.y); sections.set(im.geometry, geo) }
    let m = null
    if (geo) {
      m = new THREE.InstancedMesh(geo, k.hm, im.count)
      m.instanceMatrix = im.instanceMatrix
      m.frustumCulled = false
      k.scene.add(m)
    }
    k.rows.set(im, m)
    return m
  }
  function renderShore(cx, cz) {
    const k = shore
    k.cam.position.set(cx, o.y + 60, cz)
    k.cam.lookAt(cx, o.y, cz)
    k.cam.updateMatrixWorld()
    if (k.ground) { k.ground.geometry = o.ground.geometry; k.ground.visible = o.ground.visible !== false; k.ground.matrixWorld.copy(o.ground.matrixWorld) }
    for (const im of o.solids ? o.solids() : []) { const m = rowSection(k, im); if (m) m.count = im.count }
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, sm = renderer.shadowMap.enabled
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha()
    renderer.autoClear = true; renderer.shadowMap.enabled = false
    renderer.setClearColor(0x000000, 1)
    renderer.setRenderTarget(k.rt)
    renderer.render(k.scene, k.cam)
    k.blur.uniforms.src.value = k.rt.texture; k.blur.uniforms.dir.value.set(1.6 / k.size, 0)
    renderer.setRenderTarget(k.a); renderer.render(k.qscene, k.cam)
    k.blur.uniforms.src.value = k.a.texture; k.blur.uniforms.dir.value.set(0, 1.6 / k.size)
    renderer.setRenderTarget(k.b); renderer.render(k.qscene, k.cam)
    renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.shadowMap.enabled = sm
    renderer.setClearColor(cc, ca)
    uniforms.uShore.value = k.b.texture
    uniforms.uShoreBox.value.set(cx, cz, 1 / S, 1)
    renders++
  }
  function dropShore() {
    if (!shore) return
    for (const t of [shore.rt, shore.a, shore.b]) t.dispose()
    shore.hm.dispose(); shore.blur.dispose(); shore.quad.geometry.dispose()
    shore = null; key = ''
    uniforms.uShoreBox.value.w = 0
  }

  return {
    mesh,
    get look() { return wl },
    get shoreRenders() { return renders },
    // mirror(texture, matrix, k): отражение мира от look3d-mirror.js; null возвращает цвет неба.
    mirror(tex, m, k = 1) {
      if (!!tex !== mirrored) { mirrored = !!tex; mat.defines = defines(); mat.needsUpdate = true }
      uniforms.tMirror.value = tex
      if (tex) { uniforms.uMirM.value.copy(m); uniforms.uMirK.value = k }
    },
    // update(dt, cx, cz): время волн, вода за камерой шагом 8, карта берега при переезде и перестройке.
    update(dt, cx, cz) {
      uniforms.uTime.value += dt
      mesh.position.x = Math.round(cx / 8) * 8
      mesh.position.z = Math.round(cz / 8) * 8
      if (!renderer || !renderer.setRenderTarget) return
      const rows = o.solids ? o.solids() : []
      let kk = mesh.position.x + ':' + mesh.position.z + ':' + (o.version ? o.version() : 0)
      for (const im of rows) kk += ':' + im.instanceMatrix.version
      if (kk === key) return
      if (!shore) shore = shoreKit(wl.shore)
      if (o.ground && o.ground.updateMatrixWorld) o.ground.updateMatrixWorld()
      renderShore(mesh.position.x, mesh.position.z)
      key = kk
    },
    // Ступень качества: волн в пикселе меньше, карта берега меньше.
    quality(q) {
      if (q === tier || L.soft) return
      tier = q
      const nl = waterLook(look, o.color, q)
      const resize = nl.shore !== wl.shore
      wl = nl
      mat.defines = defines(); mat.needsUpdate = true
      if (resize) dropShore()
    },
    dispose() { dropShore(); g.dispose(); mat.dispose() },
  }
}
