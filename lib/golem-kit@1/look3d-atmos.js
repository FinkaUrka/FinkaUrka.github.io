/*
 * look3d-atmos.js: воздух и отражённый свет поверх look3d.js (и любой сцены three.js). Включается только вызовом.
 *
 *   import { atmos } from '/lib/golem-kit@1/look3d-atmos.js'
 *   const A = atmos(L, { preset: 'room' })                 // L = look3d(...); room | dusk | night | day | underwater
 *   A.wet({ y: 0, puddles: 0.6 })                          // мокрый пол: лужи с настоящим отражением (look3d-mirror.js)
 *   const b = A.beam({ at: [0, 8, 0], dir: [1, -0.2, 0], angle: 8, length: 40, color: '#ffe6b0' })   // луч фонаря, маяка, фар
 *   A.glow([3, 4, 1], { color: '#ffb060', strength: 1 })   // ореол лампы в воздухе
 *   A.set({ shafts: 0.5 })                                 // на ходу
 * Своя сцена без look3d: const A = atmos({ renderer, scene, camera, sun }, { ... }); в кадре A.render() вместо renderer.render.
 * Игра на движке жанра (js/extra.js, после старта уровня): atmos({ preset: 'room' }) сам берёт сцену движка.
 *
 * Как устроено (всё после отрисовки сцены, материалы игры не трогаются):
 *   лучи (shafts): шаги вдоль взгляда до глубины пикселя, на каждом шаге проверка карты теней солнца, поэтому луч идёт
 *     ровно через окна, щели и листву. Считается в части разрешения, размывается с учётом глубины;
 *   конусы (beam) и ореолы (glow): там же, по формуле, тени им не нужны;
 *   отражённый свет (bounce, только high): сцена глазами солнца 64x64, освещённые места светят в сетку проб вокруг
 *     героя, тень рядом с солнечным пятном получает его цвет. Пересчёт раз в несколько кадров.
 * Ступени: high всё; mid лучи дешевле, без bounce; low без лучей и зеркала (мокрый пол блестит цветом неба); у бота с
 * программным WebGL модуль не рисует ничего.
 */
import * as THREE from 'three'
import { HAND_DEPTH, makePost } from './look3d-post.js'
import { makeWet } from './look3d-mirror.js'
import { makeBounce } from './look3d-bounce.js'

export const ATMOS_TIERS = {
  high: { scale: 2, steps: 22, bounce: true },
  mid: { scale: 4, steps: 12, bounce: false },
  low: null,
}
// shafts сила, density густота воздуха (доля света, рассеянная на метре), g вытянутость к солнцу (0 со всех сторон, 0.8 только
// у диска), dist дальность шагов, dust неровность воздуха 0..1, bounce сила отражённого света.
// cap предел силы прямо на солнце: в помещении лучи яркие, под открытым небом дымка не должна засветить полнеба.
export const ATMOS_PRESETS = {
  room: { shafts: 2.8, density: 0.05, g: 0.35, dist: 26, dust: 0.45, bounce: 1, cap: 4 },
  dusk: { shafts: 0.7, density: 0.026, g: 0.6, dist: 34, dust: 0.35, bounce: 0.8, cap: 2 },
  day: { shafts: 0.35, density: 0.018, g: 0.55, dist: 34, dust: 0.3, bounce: 0.8, cap: 1.4 },
  night: { shafts: 0.18, density: 0.03, g: 0.5, dist: 28, dust: 0.5, bounce: 0.4, cap: 2 },
  underwater: { shafts: 1.1, density: 0.05, g: 0.2, dist: 26, dust: 0.7, bounce: 0.5, cap: 2 },
}
export const MAX_BEAMS = 4
// Пресет по сеттингу и времени суток: его берут движки жанров, когда включают воздух сами (look3d.js, 17.12).
const NIGHT_TIME = { night: 1, midnight: 1 }
const DUSK_TIME = { dusk: 1, sunset: 1, evening: 1, dawn: 1, sunrise: 1 }
// scene: если игра сама сделала ночь (тёмный фон или туман), дневная дымка высветлила бы её, берём ночной пресет.
export function atmosPresetFor(look, o = {}, scene = null) {
  const t = String((o && o.time) || '').toLowerCase()
  if (look && look.setting === 'underwater') return 'underwater'
  if (NIGHT_TIME[t] || (look && look.night) || darkScene(scene)) return 'night'
  if (DUSK_TIME[t]) return 'dusk'
  return 'day'
}
function darkScene(scene) {
  const c = scene && ((scene.background && scene.background.isColor && scene.background) || (scene.fog && scene.fog.color))
  return !!c && 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b < 0.03
}
export const MAX_GLOWS = 8

export function atmosParams(o = {}) {
  const base = ATMOS_PRESETS[o.preset] || ATMOS_PRESETS.dusk
  const num = (v, d, lo, hi) => (v === true || v === undefined ? d : v === false || v === null ? 0 : Math.min(hi, Math.max(lo, +v || 0)))
  return {
    shafts: num(o.shafts, base.shafts, 0, 6),
    density: num(o.density, base.density, 0, 0.5),
    g: num(o.g, base.g, 0, 0.9),
    dist: num(o.dist, base.dist, 4, 120),
    dust: num(o.dust, base.dust, 0, 1),
    bounce: num(o.bounce, base.bounce, 0, 3),
    cap: num(o.cap, base.cap, 0.5, 8),
    color: o.color || null,
  }
}

const VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const AIR = `uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam; uniform float uTime;
uniform sampler2D tShadow; uniform mat4 uShadowM; uniform float uSunOn; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunK;
uniform float uDensity; uniform float uG; uniform float uCap; uniform float uDist; uniform float uDust; uniform highp sampler3D tNoise;
uniform int uBeams; uniform vec4 uBeamP[${MAX_BEAMS}]; uniform vec4 uBeamD[${MAX_BEAMS}]; uniform vec3 uBeamC[${MAX_BEAMS}];
uniform int uGlows; uniform vec4 uGlowP[${MAX_GLOWS}]; uniform vec3 uGlowC[${MAX_GLOWS}];
varying vec2 vUv;
#include <packing>
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float air(vec3 p) { return mix(1.0, texture(tNoise, p * 0.045 + vec3(0.011, -0.006, 0.008) * uTime).r * 2.0, uDust); }
// Свет солнца в точке воздуха: карта теней; у края её рамки гаснет, за рамкой лучей нет.
float sunAt(vec3 p) {
  vec4 s = uShadowM * vec4(p, 1.0);
  vec3 q = s.xyz / s.w;
  vec2 e = min(q.xy, 1.0 - q.xy);
  float edge = smoothstep(0.0, 0.12, min(e.x, e.y));
  if (edge <= 0.0 || q.z > 1.0) return 0.0;
  return step(q.z - 0.002, unpackRGBAToDepth(textureLod(tShadow, q.xy, 0.0))) * edge;
}
void main() {
  float d = textureLod(tDepth, vUv, 0.0).x;
  vec4 w = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec3 ray = w.xyz / w.w - uCam;
  float depth = d < ${HAND_DEPTH.toFixed(4)} ? 0.4 : length(ray);
  ray = normalize(ray);
  float far = d > 0.99999 ? 1e4 : depth;
  vec3 sum = vec3(0.0);
  float j = ign(gl_FragCoord.xy);
  if (uSunOn > 0.0) {
    float end = min(far, uDist), dt = end / float(STEPS), acc = 0.0, all = 1e-4;
    for (int i = 0; i < STEPS; i++) {
      float t = (float(i) + j) * dt;
      vec3 p = uCam + ray * t;
      float m = air(p) * exp(-uDensity * t);
      acc += sunAt(p) * m; all += m;
    }
    // Лучи видны рядом с тенью. Там, где воздух освещён весь, это просто дымка, её вдвое меньше.
    acc *= 1.0 - 0.5 * acc / all;
    float c = dot(ray, uSunDir), g = uG;
    // Хеньи — Гринстейн, приведённый к 1 при взгляде под 90 градусов: g меняет направление, а не общую силу.
    float ph = pow((1.0 + g * g) / max(1.0 + g * g - 2.0 * g * c, 1e-3), 1.5);
    // Предел: даже если в сцене никто не бросает тень и воздух освещён весь, кадр не выгорает в белое.
    float k = acc * dt * uDensity * min(ph, uCap) * uSunK;
    sum += uSunCol * 0.62 * (1.0 - exp(-k / 0.62));
  }
  for (int i = 0; i < ${MAX_BEAMS}; i++) {
    if (i >= uBeams) break;
    // Конус: вход и выход луча взгляда из квадратного уравнения, внутри 6 шагов.
    vec3 A = uBeamP[i].xyz, D = uBeamD[i].xyz, co = uCam - A;
    float len = uBeamP[i].w, k = uBeamD[i].w;
    float dv = dot(ray, D), cv = dot(co, D), k2 = k * k;
    float a = dv * dv - k2, b = dv * cv - dot(ray, co) * k2, c = cv * cv - dot(co, co) * k2;
    float disc = b * b - a * c, t0 = 0.0, t1 = min(far, 400.0);
    bool inside = cv > 0.0 && c > 0.0;
    if (disc > 0.0 && abs(a) > 1e-6) {
      float s = sqrt(disc), r0 = (-b - s) / a, r1 = (-b + s) / a;
      if (r0 > r1) { float q = r0; r0 = r1; r1 = q; }
      bool h0 = cv + dv * r0 > 0.0, h1 = cv + dv * r1 > 0.0;
      if (a < 0.0) { if (!h0 || !h1) continue; t0 = max(t0, r0); t1 = min(t1, r1); }
      else if (inside) { if (h0 && r0 > 0.0) t1 = min(t1, r0); else if (h1 && r1 > 0.0) t1 = min(t1, r1); }
      else if (h1 && !h0) t0 = max(t0, r1);
      else if (h0 && !h1) t1 = min(t1, r0);
      else continue;
    } else if (!inside) continue;
    // По длине конуса: плоскости у вершины и на конце.
    if (abs(dv) > 1e-5) { float p0 = -cv / dv, p1 = (len - cv) / dv; t0 = max(t0, min(p0, p1)); t1 = min(t1, max(p0, p1)); }
    if (t1 <= t0) continue;
    float dt = (t1 - t0) / 6.0, acc = 0.0;
    for (int n = 0; n < 6; n++) {
      vec3 p = uCam + ray * (t0 + (float(n) + j) * dt) - A;
      float h = dot(p, D), ca = h / max(length(p), 1e-3);
      // Ярче у оси и у лампы; энергия расходится с расстоянием, но не в ноль у конца, как у прожектора в тумане.
      acc += smoothstep(k, mix(k, 1.0, 0.75), ca) * air(p + A) * pow(1.0 - clamp(h / len, 0.0, 1.0), 1.4) / (1.0 + h * 0.12);
    }
    sum += uBeamC[i] * acc * dt * 0.16;
  }
  for (int i = 0; i < ${MAX_GLOWS}; i++) {
    if (i >= uGlows) break;
    // Интеграл 1 / (r^2 + s^2) вдоль взгляда до глубины: ореол обрезается стеной перед лампой.
    vec3 q = uGlowP[i].xyz - uCam;
    float b = dot(q, ray), s = sqrt(max(dot(q, q) - b * b, 0.0) + uGlowP[i].w * uGlowP[i].w);
    sum += uGlowC[i] * (atan((min(far, 400.0) - b) / s) + atan(b / s)) / s * uGlowP[i].w * 0.42 * (1.0 - smoothstep(4.0, 22.0, s / uGlowP[i].w));
  }
  gl_FragColor = vec4(sum, min(far, 900.0));
}`

// Размытие 4x4 выборками с весом по глубине: шум шагов уходит, луч не вылезает за край предмета.
const SOFT = `uniform sampler2D src; uniform vec2 texel; varying vec2 vUv;
void main() {
  vec4 c = texture2D(src, vUv); float z = c.a, ws = 0.0; vec3 s = vec3(0.0);
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec4 q = textureLod(src, vUv + (vec2(float(x), float(y)) - 0.5 * DIRK) * texel, 0.0);
    float w = 1.0 / (0.02 + abs(q.a - z) / max(z, 0.5));
    s += q.rgb * w; ws += w;
  }
  gl_FragColor = vec4(s / ws, z);
}`

let noise3 = null
function noiseTexture() {
  if (noise3) return noise3
  // Облачный шум 32^3: сумма двух сглаженных решёток, бесшовный; среднее 0.5.
  const n = 32, a = new Uint8Array(n * n * n)
  let s = 7
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const grid = (m) => { const g = Float32Array.from({ length: m * m * m }, rnd); return (x, y, z) => {
    const f = (v) => { const u = (v / n) * m, i = Math.floor(u), t = u - i; return [i % m, (i + 1) % m, t * t * (3 - 2 * t)] }
    const [x0, x1, tx] = f(x), [y0, y1, ty] = f(y), [z0, z1, tz] = f(z), at = (i, j, k) => g[i + m * (j + m * k)], L = (p, q, t) => p + (q - p) * t
    return L(L(L(at(x0, y0, z0), at(x1, y0, z0), tx), L(at(x0, y1, z0), at(x1, y1, z0), tx), ty), L(L(at(x0, y0, z1), at(x1, y0, z1), tx), L(at(x0, y1, z1), at(x1, y1, z1), tx), ty), tz)
  } }
  const g1 = grid(4), g2 = grid(9)
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) a[i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (g1(x, y, z) * 0.65 + g2(x, y, z) * 0.35 - 0.5) * 1.6)))
  noise3 = new THREE.Data3DTexture(a, n, n, n)
  noise3.format = THREE.RedFormat
  noise3.minFilter = noise3.magFilter = THREE.LinearFilter
  noise3.wrapS = noise3.wrapT = noise3.wrapR = THREE.RepeatWrapping
  noise3.needsUpdate = true
  return noise3
}

const vec = (v, d = [0, 0, 0]) => (v && v.isVector3 ? v.clone() : new THREE.Vector3(...(Array.isArray(v) ? v : d)))
// Место источника: [x, y, z], Vector3 или Object3D (тогда источник едет за предметом).
const track = (at, out) => (at && at.isObject3D ? at.getWorldPosition(out) : out.copy(at))
// Цвет экрана (проходы работают после тона и sRGB): hex как есть.
const screenColor = (c) => { const t = c && c.isColor ? c.clone().convertLinearToSRGB() : new THREE.Color(c || '#ffffff').convertLinearToSRGB(); return new THREE.Vector3(t.r, t.g, t.b) }

// Воздух у движков жанров сам (look3d.js): пресет по сеттингу, ореолы фонарей ночью и в сумерки, мокрый ровный пол
// ночью и в дождь (L.wetFloor = { y, rain, area, at } ставит движок, который знает, что пол ровный).
export function autoAtmos(L, look, o = {}) {
  const preset = atmosPresetFor(look, o, L.scene)
  const A = atmos(L, { preset })
  const dark = preset === 'night' || preset === 'dusk'
  if (dark && L.lamps) {
    const add = (s) => A.glow(s.at, { color: s.color || '#ffcf8a', strength: preset === 'night' ? 1 : 0.6, size: 0.4 })
    for (const s of L.lamps) add(s)
    L.onLamp = add
  }
  const f = L.wetFloor
  if (f && (preset === 'night' || f.rain)) A.wet({ y: f.y || 0, puddles: f.rain ? 0.7 : 0.4, rain: f.rain ? 0.7 : 0, ...(f.area ? { area: f.area, at: f.at } : {}) })
  return A
}

export function atmos(L, o = {}) {
  // Игра на движке жанра: atmos({ preset }) или atmos(null, {...}) берёт сцену движка (Golem.stage3d).
  if (!L || !L.renderer) { o = L || o; L = globalThis.Golem && globalThis.Golem.stage3d }
  if (!L || !L.renderer) throw new Error('atmos: call after look3d() or pass { renderer, scene, camera, sun }')
  if (L.atmosphere) return L.atmosphere.set(o)
  const { renderer, scene, camera } = L
  // Своя сцена без look3d: постобработка набора заводится здесь же, кадр рисует A.render().
  const own = L.postfx === undefined
  const post = own ? (o.post === false ? null : makePost(renderer).set({ ao: 0.6, ...(o.post || {}) })) : L.postfx
  const Golem = globalThis.Golem
  const tierOf = () => (L.soft ? 'low' : L.quality || (Golem && Golem.quality && Golem.quality.tier) || 'high')
  let P = atmosParams(o), src = { ...o }, tierKey = null, T = null, time = 0, bounce = null
  const beams = [], glows = []
  const u = {
    tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 },
    tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uSunOn: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() }, uSunK: { value: 1 },
    uDensity: { value: 0 }, uG: { value: 0 }, uCap: { value: 2 }, uDist: { value: 30 }, uDust: { value: 0 }, tNoise: { value: noiseTexture() },
    uBeams: { value: 0 }, uBeamP: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uBeamD: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) }, uBeamC: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector3()) },
    uGlows: { value: 0 }, uGlowP: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector4()) }, uGlowC: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector3()) },
  }
  const base = { vertexShader: VERT, depthTest: false, depthWrite: false }
  const airM = new THREE.ShaderMaterial({ ...base, uniforms: u, fragmentShader: AIR, defines: { STEPS: 22 } })
  const softM = new THREE.ShaderMaterial({ ...base, uniforms: { src: { value: null }, texel: { value: new THREE.Vector2() } }, fragmentShader: SOFT, defines: { DIRK: '1.0' } })
  const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  let a = null, b = null
  const wets = []
  const v1 = new THREE.Vector3()
  const float = !!(renderer.extensions && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')))

  function applyTier() {
    tierKey = tierOf()
    T = float && post ? ATMOS_TIERS[tierKey] || null : null
    if (T) { airM.defines.STEPS = T.steps; airM.needsUpdate = true }
    for (const w of wets) w.tier(post ? tierKey : 'low')
  }
  function fill() {
    const sun = L.sun, map = sun && sun.castShadow && renderer.shadowMap.enabled && renderer.shadowMap.type !== THREE.VSMShadowMap && sun.shadow.map
    const on = P.shafts > 0.001 && !!map
    u.uSunOn.value = on ? 1 : 0
    if (on) {
      u.tShadow.value = map.texture
      u.uShadowM.value.copy(sun.shadow.matrix)
      u.uSunDir.value.subVectors(sun.position, sun.target.position).normalize()
      u.uSunCol.value.copy(P.color ? screenColor(P.color) : screenColor(sun.color)); u.uSunK.value = P.shafts
    }
    u.uDensity.value = P.density; u.uG.value = P.g; u.uCap.value = P.cap; u.uDist.value = P.dist; u.uDust.value = P.dust
    let n = 0
    for (const s of beams) {
      if (!s.on || n >= MAX_BEAMS) continue
      track(s.at, v1)
      u.uBeamP.value[n].set(v1.x, v1.y, v1.z, s.length)
      if (s.target) track(s.target, s.dir).sub(v1)
      else if (s.at.isObject3D && s.local) s.dir.copy(s.local).transformDirection(s.at.matrixWorld)
      v1.copy(s.dir).normalize()
      u.uBeamD.value[n].set(v1.x, v1.y, v1.z, Math.cos(s.angle * Math.PI / 180))
      u.uBeamC.value[n].copy(s.color).multiplyScalar(s.strength); n++
    }
    u.uBeams.value = n
    // Ореолы: ближние к камере, если их больше, чем мест.
    const near = glows.filter((s) => s.on)
    for (const s of near) { track(s.at, s.p); s.d = s.p.distanceToSquared(camera.position) }
    if (near.length > MAX_GLOWS) near.sort((x, y) => x.d - y.d)
    const m = Math.min(MAX_GLOWS, near.length)
    for (let i = 0; i < m; i++) { const s = near[i]; u.uGlowP.value[i].set(s.p.x, s.p.y, s.p.z, s.size); u.uGlowC.value[i].copy(s.color).multiplyScalar(s.strength) }
    u.uGlows.value = m
    return on || n > 0 || m > 0
  }

  const hook = {
    get needsDepth() { return !!T && (P.shafts > 0.001 || P.bounce > 0.001 || beams.length > 0 || glows.length > 0) },
    before(sc, cam) {
      if (tierOf() !== tierKey) applyTier()
      const now = performance.now() / 1000
      time = now % 3600
      for (const w of wets) w.render(sc, cam, time)
    },
    // Отдаёт постобработке текстуры воздуха и отражённого света (null: в этом кадре нет).
    after(main, cam, pass) {
      const out = { air: null, bounce: null }
      if (!T || !main.depthTexture) return out
      cam.updateMatrixWorld()
      const inv = u.uInv.value.copy(cam.projectionMatrixInverse).premultiply(cam.matrixWorld)
      cam.getWorldPosition(u.uCam.value)
      u.uTime.value = time
      u.tDepth.value = main.depthTexture
      if (T.bounce && P.bounce > 0.001 && L.sun) {
        if (!bounce) bounce = makeBounce(L, { hemi: L.hemi })
        out.bounce = bounce.render(main, inv, u.uCam.value, pass); out.bounceK = P.bounce
      }
      if (!fill()) return out
      if (!a) { a = rt(); b = rt() }
      const w = Math.max(1, Math.round(main.width / T.scale)), h = Math.max(1, Math.round(main.height / T.scale))
      if (a.width !== w || a.height !== h) { a.setSize(w, h); b.setSize(w, h) }
      pass(airM, a)
      softM.uniforms.src.value = a.texture
      softM.uniforms.texel.value.set(1 / w, 1 / h)
      pass(softM, b)
      out.air = b.texture
      return out
    },
  }
  if (post) post.atmos = hook

  const A = {
    get params() { return P },
    get tier() { return tierKey },
    get active() { return !!T },
    set(n = {}) { src = { ...src, ...n }; P = atmosParams(src); return A },
    // beam({ at, dir | target, angle (полуугол, градусы), length, color, strength }): at предмет — луч едет и
    // поворачивается с ним (dir тогда в его осях). Отдаёт ручку: b.on, b.dir, b.strength, b.remove().
    beam(q = {}) {
      const s = { at: q.at && q.at.isObject3D ? q.at : vec(q.at), dir: vec(q.dir, [0, -1, 0]), local: q.at && q.at.isObject3D ? vec(q.dir, [0, 0, -1]) : null, target: q.target ? (q.target.isObject3D ? q.target : vec(q.target)) : null, angle: Math.min(60, Math.max(1, q.angle || 12)), length: q.length || 24, color: screenColor(q.color || '#fff0c8'), strength: q.strength === undefined ? 1 : q.strength, on: true, remove() { const i = beams.indexOf(s); if (i >= 0) beams.splice(i, 1) } }
      beams.push(s)
      return s
    },
    glow(at, q = {}) {
      const s = { at: at && at.isObject3D ? at : vec(at), p: new THREE.Vector3(), color: screenColor(q.color || '#ffcf8a'), strength: q.strength === undefined ? 1 : q.strength, size: q.size || 0.35, on: true, remove() { const i = glows.indexOf(s); if (i >= 0) glows.splice(i, 1) } }
      glows.push(s)
      return s
    },
    // wet({ y, puddles, area, at, strength, dark, ripple, rain, water }): мокрый пол или вода с отражением (look3d-mirror.js).
    wet(q = {}) {
      // Тот же слой второй раз («Сыграть ещё» зовёт старт уровня снова): меняем его, а не кладём поверх.
      const key = [q.water ? 'water' : q.y || 0, q.at || '', q.area || ''].join('|'), was = wets.find((s) => s.key === key)
      if (was) return was.set(q)
      const w = makeWet(L, q)
      w.key = key
      w.tier(post ? tierKey : 'low'); w.sync = () => { if (tierOf() !== tierKey) applyTier() }
      // Программный WebGL бота: слой на весь экран дорог, игре он не нужен.
      if (w.mesh && L.soft) w.mesh.visible = false
      wets.push(w)
      return w
    },
    render() { if (!own) return L.render(); if (post && tierOf() !== 'low') post.render(scene, camera); else renderer.render(scene, camera) },
    dispose() { if (post) post.atmos = null; for (const w of wets) w.dispose(); if (bounce) bounce.dispose(); if (a) { a.dispose(); b.dispose() } airM.dispose(); softM.dispose(); if (own && post) post.dispose(); L.atmosphere = null },
  }
  L.atmosphere = A
  if (own && post) post.level(tierOf())
  applyTier()
  return A
}

export default atmos
