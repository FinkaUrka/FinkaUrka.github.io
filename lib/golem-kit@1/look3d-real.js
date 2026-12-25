/*
 * look3d-real.js: стиль «реализм» (style: 'real') поверх look3d.js.
 * По мотивам Lumina Zombies (luminabench.com), с разрешения автора: материалы MeshStandardMaterial с картами нормалей и шероховатости, нарисованными кодом
 * (look3d-real-tex.js), отражения окружения (PMREM из неба с огоньками ламп), ACES с экспозицией 1,35 ночью, туман
 * FogExp2 тёмно-бирюзовый (0x0e1a22), луна направленным светом с тенью и полусферный свет, пул точечных ламп постоянного
 * размера (шейдер не пересобирается, каждому кадру — ближние лампы, как LPOOL у них), вспышки выстрелов светом, кровь и
 * следы пуль декалями (InstancedMesh), плёночное зерно и виньетка (look3d-post.js), тени по ступени качества.
 *
 *   const L = look3d({ style: 'real', setting })   // сам грузит этот модуль; или сразу:
 *   const R = realLook(L, { time: 'night' })        // { surface, surfaces, surfOf, lamp, flash, blood, hole, gunMaterial, update, tier }
 *
 * Время: night (по умолчанию у ночного вида), dusk/dawn сумерки, day день. Ступени (REAL_TIERS, как QPS у них):
 * high 8 ламп, текстуры 512, все тени каждый кадр; mid 3 лампы, 256, DPR до 1,25, тени только от неподвижного (стены,
 * ящики, бочки) и пересчёт, когда сдвинулась луна; low 2 лампы, без карт нормалей, зерна и теней. Ступень идёт за L.quality (Golem.quality), смена — пересборка пула и материалов один раз.
 */
import * as THREE from 'three'
import { styleMaterial } from './look3d-parts.js'
import { realTextures, decalTextures, REAL_SURFS, REAL_SCALE, REAL_METAL, REAL_LAYERS, REAL_TILE_MODE, REAL_TILE_Q } from './look3d-real-tex.js'
import { NOTILE_GLSL, notileDefines, notileOff } from './look3d-notile.js'
import { REAL_SPOT_GLSL } from './look3d-real-spot.js'

export { REAL_SURFS }
export const REAL_TIERS = {
  high: { lights: 8, tex: 512, normal: true, grain: 0.045, shadows: 'all', dpr: 2, holes: 220, blood: 48 },
  mid: { lights: 3, tex: 256, normal: true, grain: 0.035, shadows: 'static', dpr: 1.25, holes: 120, blood: 32 },
  low: { lights: 2, tex: 256, normal: false, grain: 0, shadows: 'none', dpr: 1, holes: 60, blood: 16 },
}
export const realTier = (q) => REAL_TIERS[q] || REAL_TIERS.mid
// Свет по времени суток: туман (цвет, плотность), экспозиция, луна или солнце, полусфера, сила отражений, лампы.
export const REAL_TIME = {
  night: { fog: '#0e1a22', density: 0.034, exposure: 1.35, sun: '#9db5d6', sunK: 1.2, sky: '#5a7890', ground: '#0b0e10', hemiK: 1.7, env: 0.75, lampK: 1, zenith: '#03070a', moon: true, wet: 0.85 },
  dusk: { fog: '#3a3640', density: 0.024, exposure: 1.2, sun: '#ffab70', sunK: 1.6, sky: '#8a8fb0', ground: '#1a1614', hemiK: 1, env: 0.8, lampK: 0.8, zenith: '#1c2038', moon: false, wet: 0.85 },
  day: { fog: '#b4bec6', density: 0.011, exposure: 1, sun: '#fff1dc', sunK: 2.6, sky: '#cfe0f0', ground: '#6a6052', hemiK: 1.5, env: 0.6, lampK: 0, zenith: null, moon: false, wet: 1 },
}
export const realTime = (look, time) => (time === 'dusk' || time === 'dawn' ? 'dusk' : time === 'night' || (!time && look && look.night) ? 'night' : time === 'day' ? 'day' : look && look.night ? 'night' : 'day')

const SKY_VERT = `varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`
// Ночное небо: к горизонту цвет тумана, вверх темнее, ореол вокруг луны, слабые облака из шума.
const SKY_FRAG = `uniform vec3 uFog; uniform vec3 uTop; uniform vec3 uMoon; uniform float uMoonK; varying vec3 vDir;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(uFog, uTop, smoothstep(0.0, 0.55, d.y));
  float m = max(dot(d, uMoon), 0.0);
  c += vec3(0.55, 0.65, 0.8) * (pow(m, 900.0) * 6.0 + pow(m, 40.0) * 0.18 + pow(m, 6.0) * 0.05) * uMoonK;
  vec2 q = d.xz / max(0.12, d.y) * 1.4;
  float cl = n(q) * 0.6 + n(q * 2.3) * 0.3 + n(q * 5.1) * 0.1;
  c = mix(c, uFog * 1.25 + vec3(0.02, 0.025, 0.03) * pow(m, 4.0) * uMoonK, smoothstep(0.5, 0.85, cl) * 0.55 * smoothstep(0.02, 0.25, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

const lin = (hex) => new THREE.Color(hex)

// realLook(L, { time }): ставит стиль на готовый look3d. Повторный вызов отдаёт тот же объект.
export function realLook(L, o = {}) {
  if (L.real) return L.real
  const scene = L.scene, renderer = L.renderer, camera = L.camera, look = L.look
  const timeKey = realTime(look, o.time), TM = REAL_TIME[timeKey]
  let tier = realTier(L.quality), tierKey = L.quality
  const startTier = tier
  const R = { THREE, time: timeKey, params: TM, get tier() { return tierKey }, get lights() { return pool.length } }
  L.real = R

  // ---------- рендерер, туман, свет ----------
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = o.exposure || TM.exposure
  // Мягкие тени (PCFSoft, как у них) на high; на телефоне обычный PCF с радиусом look3d: дешевле.
  renderer.shadowMap.type = tierKey === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
  const fogColor = lin(o.fog || TM.fog)
  scene.fog = new THREE.FogExp2(fogColor, o.density || TM.density)
  scene.background = fogColor
  if (L.sun) { L.sun.color.set(TM.sun); L.sun.intensity = TM.sunK; L.sun.shadow.bias = -0.0004; L.sun.shadow.normalBias = 0.04 }
  if (L.hemi) { L.hemi.color.set(TM.sky); L.hemi.groundColor.set(TM.ground); L.hemi.intensity = TM.hemiK }
  // Ночное небо своё (луна, облака); дневное — небо look3d с дымкой цвета тумана.
  let dome = null
  if (TM.zenith) {
    for (const c of scene.children) if (c.renderOrder === 1000 && c.isMesh && c.material && c.material.isShaderMaterial) c.visible = false
    const dir = new THREE.Vector3(...(L.light && L.light.dir ? L.light.dir : [-0.45, 0.55, -0.7])).normalize()
    dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      uniforms: { uFog: { value: fogColor.clone() }, uTop: { value: lin(TM.zenith) }, uMoon: { value: dir }, uMoonK: { value: TM.moon ? 1 : 0 } },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    }))
    dome.frustumCulled = false; dome.renderOrder = 1000
    scene.add(dome)
  }
  // Пост: зерно и виньетка, чуть контраста и холода (сплит-тон у них).
  if (L.post && L.post.set) L.post.set({ grain: tier.grain, vignette: timeKey === 'day' ? 0.35 : 0.6, vignetteColor: '#000000', contrast: 0.08, saturation: timeKey === 'day' ? -0.04 : -0.1, lift: timeKey === 'day' ? '#060a10' : '#04080c', tint: timeKey === 'night' ? '#e8f0ff' : '#fff6ea', bloom: timeKey === 'day' ? 0.22 : 0.55, threshold: timeKey === 'day' ? 0.9 : 0.62 })

  // ---------- поверхности ----------
  const tex = o.textures === false ? null : realTextures(startTier.tex)
  const mats = new Set()
  const shared = {
    tRA: { value: tex ? tex.albedo : null }, tRN: { value: tex ? tex.normal : null },
    uScale: { value: REAL_SCALE.slice() }, uMetal: { value: REAL_METAL.slice() },
    uRoughK: { value: TM.wet }, uNrmK: { value: 1 }, uSeed: { value: ((o.seed || 1) * 0.6180339) % 1 * 50 }, uMacK: { value: o.macro == null ? 1 : o.macro }, uTMode: { value: REAL_TILE_MODE.slice() }, uTQ: { value: REAL_TILE_Q.map((q) => new THREE.Vector2(q[0], q[1])) }, uMap: { value: Array.from({ length: REAL_LAYERS }, (_, i) => i) }, uMean: { value: tex ? tex.mean : new Array(REAL_LAYERS).fill(0.5) },
  }
  // Проекция по главной оси нормали мира (стены, пол и ящики уровня стоят по осям): одна выборка на карту, а не три.
  // Разбиение повторов по ступени (look3d-notile.js); ?gtile=0 или { tile: false } — прежняя плитка.
  const tileOff = o.tile === false || notileOff()
  const ntDefs = () => notileDefines(tierKey === 'high' || tierKey === 'low' ? tierKey : 'mid', { off: tileOff })
  const NT_KEYS = ['REAL_TILE', 'REAL_FAR', 'REAL_SPOT']
  R.notile = () => ({ off: tileOff, ...ntDefs() })
  R.seed = (n) => { shared.uSeed.value = ((n || 1) * 0.6180339) % 1 * 50; return R }
  function inject(m, layer) {
    const prev = m.onBeforeCompile
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r)
      Object.assign(sh.uniforms, shared)
      const fixed = layer !== null && layer !== undefined
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${fixed ? '' : 'attribute float surf;'}\nvarying float vSurf;\nvarying vec3 vRWP;\nvarying vec3 vRWN;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 rwp = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
  rwp = batchingMatrix * rwp;
  #endif
  #ifdef USE_INSTANCING
  rwp = instanceMatrix * rwp;
  #endif
  rwp = modelMatrix * rwp; vRWP = rwp.xyz;
  #ifdef USE_BATCHING
  vRWN = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * objectNormal);
  #else
  vRWN = normalize(mat3(modelMatrix) * objectNormal);
  #endif
  vSurf = ${fixed ? layer.toFixed(1) : 'surf'};`)
      const nrm = m.defines && m.defines.REAL_NRM
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform highp sampler2DArray tRA; uniform highp sampler2DArray tRN; uniform float uScale[${REAL_LAYERS}]; uniform float uMetal[${REAL_LAYERS}];
uniform float uRoughK; uniform float uNrmK; uniform float uMacK; uniform float uTMode[${REAL_LAYERS}]; uniform vec2 uTQ[${REAL_LAYERS}]; uniform float uMap[${REAL_LAYERS}]; uniform float uMean[${REAL_LAYERS}]; varying float vSurf; varying vec3 vRWP; varying vec3 vRWN;
${NOTILE_GLSL}${REAL_SPOT_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 rN = normalize(vRWN) * (gl_FrontFacing ? 1.0 : -1.0), rA = abs(rN), rU, rV;
  if (rA.x > rA.y && rA.x > rA.z) { rU = vec3(0.0, 0.0, -sign(rN.x)); rV = vec3(0.0, -1.0, 0.0); }
  else if (rA.y > rA.z) { rU = vec3(1.0, 0.0, 0.0); rV = vec3(0.0, 0.0, sign(rN.y)); }
  else { rU = vec3(sign(rN.z), 0.0, 0.0); rV = vec3(0.0, -1.0, 0.0); }
  int rI = int(clamp(floor(vSurf + 0.5), 0.0, ${REAL_LAYERS - 1}.0));${fixed ? '' : ' rI = int(uMap[rI]);'}
  vec2 rQ = vec2(dot(vRWP, rU), dot(vRWP, rV));
  vec3 rUV = vec3(rQ / uScale[rI], float(rI));
  float rW = 0.0;
  #ifdef REAL_TILE
  NT rT = ntSet(rUV.xy, uTMode[rI], uTQ[rI]);
  vec4 rAl = ntArr(tRA, rT, rUV.z, rW);
  #else
  vec4 rAl = texture(tRA, rUV);
  #endif
  #ifdef REAL_FAR
  // Вдали тот же рисунок в 3,7 раза крупнее (повёрнут): плитка не складывается в сетку до горизонта.
  float rFd = smoothstep(12.0, 45.0, distance(vRWP, cameraPosition));
  vec4 rAf = texture(tRA, vec3(mat2(0.6, -0.8, 0.8, 0.6) * rUV.xy * 0.27 + 0.31, rUV.z));
  rAl = mix(rAl, vec4(rAf.rgb * (dot(rAl.rgb, vec3(0.333)) + 0.05) / (dot(rAf.rgb, vec3(0.333)) + 0.05), rAf.a), rFd * 0.5 * step(3.5, uTMode[rI]));
  #endif
  diffuseColor.rgb *= rAl.rgb * 1.3;
  // Крупная вариация по миру (9–25 м): светлее/темнее, сырые пятна темнее и глаже, выгоревшие светлее и теплее.
  // Координаты шума общие для всех граней (не по оси проекции): на склонах рельефа нет ступенек по треугольникам.
  vec2 rMq = vRWP.xz + vRWP.y * vec2(0.71, 0.53);
  float rM1 = ntF(rMq * 0.045 + uSeed), rM2 = ntN(rMq * 0.11 + 31.0 + uSeed);
  float rMac = ((rM1 - 0.5) * 0.9 + (rM2 - 0.5) * 0.45) * uMacK;
  float rDamp = smoothstep(0.58, 0.82, ntN(rMq * 0.06 + 5.3 + uSeed * 1.3)) * uMacK;
  float rBurn = smoothstep(0.62, 0.86, ntN(rMq * 0.05 + 71.0 - uSeed)) * uMacK * (1.0 - rDamp);
  diffuseColor.rgb *= (1.0 + rMac * 0.42) * mix(vec3(1.0), vec3(0.74, 0.76, 0.8), rDamp * 0.55) * mix(vec3(1.0), vec3(1.14, 1.08, 0.96), rBurn * 0.6);
  // Сырость глаже только на ровном: на склонах блик солнца по траве выглядит стеклом.
  float rWet = rDamp * 0.3 * smoothstep(0.7, 0.95, rN.y), rFlat = 0.0;
  #ifdef REAL_SPOT
  realSpot(rQ, rN, rI, diffuseColor.rgb, rWet, rFlat);
  #endif`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * (0.45 + 0.55 * rAl.a) * uRoughK, 0.16, 1.0), 0.04, clamp(rWet, 0.0, 1.0));')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(metalness, uMetal[rI]) * (1.0 - rFlat);')
      // Лужа ровная: нормаль к нормали поверхности (и без карты нормалей).
      const flat = '\n  normal = normalize(mix(normal, normalize((viewMatrix * vec4(rN, 0.0)).xyz), rFlat));'
      if (!nrm) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + flat)
      if (nrm) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  #ifndef REAL_TILE
  #define REAL_TILE 0
  #endif
  #if REAL_TILE > 1
  vec3 rn = ntArrN(tRN, rT, rUV.z, rW);
  #else
  vec3 rn = texture(tRN, rUV).xyz * 2.0 - 1.0;
  #endif
  rn.xy *= uNrmK;
  normal = normalize((viewMatrix * vec4(normalize(rU * rn.x + rV * rn.y + rN * max(rn.z, 0.2)), 0.0)).xyz);` + flat)
    }
    const key = m.customProgramCacheKey ? m.customProgramCacheKey() : ''
    m.customProgramCacheKey = () => key + '|real' + (layer === null || layer === undefined ? 'a' : layer) + (m.defines && m.defines.REAL_NRM ? 'n' : '') + 't' + ((m.defines && m.defines.REAL_TILE) || 0) + (m.defines && m.defines.REAL_FAR ? 'f' : '') + (m.defines && m.defines.REAL_SPOT ? 's' : '')
    m.defines = Object.assign(m.defines || {}, tier.normal ? { REAL_NRM: 1 } : {}, ntDefs())
    m.roughness = 1; m.metalness = 0; m.userData.realLayer = 1
    mats.add(m)
    return m
  }
  // surface('concrete', '#8a8a8a') — материал одного меша (пол, земля, дверь); surfaces(mat, g) — склейка с атрибутом surf.
  R.surfOf = (name) => (typeof name === 'number' ? name : REAL_SURFS[name] === undefined ? 0 : REAL_SURFS[name])
  R.surface = (kind, color) => {
    if (!tex) return styleMaterial(look, color || '#ffffff')
    return inject(styleMaterial(look, color || '#ffffff'), R.surfOf(kind))
  }
  // remap({ wall: 'brick' }): номер поверхности склейки -> другая поверхность (стены библиотеки по эпохе: камень, кирпич).
  // Ключи — имена REAL_SURFS и wall (номер 1 библиотеки текстур look3d-texlib.js).
  R.remap = (map) => { for (const [k, v] of Object.entries(map || {})) { const i = k === 'wall' ? 1 : R.surfOf(k); shared.uMap.value[i] = R.surfOf(v) } return R }
  // inject(mat, kind): поверхность поверх своего материала (дорога с разметкой на карте: рисунок асфальта умножается на неё).
  R.inject = (m, kind) => (tex && m && !m.userData.realLayer ? inject(m, R.surfOf(kind)) : m)
  const surfCache = new Map()
  R.surfaces = (mat) => {
    if (!tex) return null
    if (!surfCache.has(mat)) { const m = styleMaterial(look); inject(m, null); surfCache.set(mat, m) }
    return surfCache.get(mat)
  }
  // Ствол от первого лица: металл блестит и отражает окружение (цвет в вершинах).
  let gunMat = null
  R.gunMaterial = () => {
    if (!gunMat) { gunMat = styleMaterial(look); gunMat.metalness = 0.55; gunMat.roughness = 0.38; gunMat.envMapIntensity = 1.4 }
    return gunMat
  }

  // ---------- отражения: PMREM из неба и огоньков ламп ----------
  let env = null, envDirty = true
  function bake() {
    envDirty = false
    if (!renderer.getRenderTarget) return
    try {
      const es = new THREE.Scene()
      const top = TM.zenith ? lin(TM.zenith) : lin(L.palette.sky), mid = fogColor.clone(), bot = lin(TM.ground)
      es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: { t: { value: top }, m: { value: mid }, b: { value: bot }, s: { value: lin(TM.sun) }, sd: { value: new THREE.Vector3(...(L.light && L.light.dir ? L.light.dir : [0, 1, 0])).normalize() }, sk: { value: TM.moon ? 0.6 : timeKey === 'day' ? 3 : 1.4 } },
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 t; uniform vec3 m; uniform vec3 b; uniform vec3 s; uniform vec3 sd; uniform float sk; varying vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = d.y > 0.0 ? mix(m, t, smoothstep(0.0, 0.6, d.y)) : mix(m, b, smoothstep(0.0, 0.3, -d.y)); c += s * pow(max(dot(d, sd), 0.0), 64.0) * sk; gl_FragColor = vec4(c, 1.0); }',
      })))
      // Лампы мелкими тёплыми огоньками на дальней оболочке (у них: не большими шарами рядом с зондом).
      const lg = new THREE.SphereGeometry(1, 8, 6), c0 = camera.position
      for (const l of lamps.slice(0, 24)) {
        const d = l.p.clone().sub(c0); d.y = Math.max(d.y, 2); d.normalize().multiplyScalar(40)
        const s = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: l.color.clone().multiplyScalar(0.5 * TM.lampK) })); s.position.copy(d); s.scale.setScalar(1.8); es.add(s)
      }
      const pm = new THREE.PMREMGenerator(renderer)
      const next = pm.fromScene(es, 0.02).texture
      pm.dispose()
      if (env) env.dispose()
      env = next
      scene.environment = env
      scene.environmentIntensity = TM.env
    } catch (e) { try { console.warn('[golem-kit] real env', e) } catch (_) {} }
  }
  R.bake = () => { envDirty = true; return R }

  // ---------- лампы: пул постоянного размера ----------
  const lamps = [], flashes = []
  let pool = []
  function makePool(n) {
    for (const p of pool) scene.remove(p)
    pool = []
    for (let i = 0; i < n; i++) { const p = new THREE.PointLight(0xffffff, 0, 12, 2); p.castShadow = false; scene.add(p); pool.push(p) }
  }
  // lamp(at, { color, intensity, distance, flicker }): лампа мира; горит, когда она среди ближних.
  R.lamp = (at, lo = {}) => {
    const l = { p: new THREE.Vector3(at[0] ?? at.x, at[1] ?? at.y, at[2] ?? at.z), color: new THREE.Color(lo.color || '#ffcf8a'), k: (lo.intensity || 9) * TM.lampK, dist: lo.distance || 12, flicker: lo.flicker || 0, ph: Math.random() * 100, on: true }
    if (l.k > 0) { lamps.push(l); if (lo.halo !== false) halo(l) }
    envDirty = true
    return l
  }
  // follow(obj, [x, y, z], { color, intensity, distance }): лампа едет за предметом (фары машины игрока ночью).
  const follows = []
  R.follow = (obj, off, lo = {}) => { const l = R.lamp([0, -100, 0], { ...lo, halo: false }); follows.push({ obj, off: new THREE.Vector3(...off), l }); return l }
  // Ореолы ламп в сыром воздухе (TX.glow у них): все одной точечной отрисовкой, складываются со светом.
  let halos = null
  const haloPos = [], haloCol = []
  function halo(l) {
    const dt1 = decalTextures()
    if (!dt1 || !dt1.glow) return
    haloPos.push(l.p.x, l.p.y, l.p.z); haloCol.push(l.color.r * 0.55, l.color.g * 0.55, l.color.b * 0.55)
    if (!halos) {
      halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: dt1.glow, size: 2.4, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }))
      halos.frustumCulled = false; halos.renderOrder = 3
      scene.add(halos)
    }
    halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3))
    halos.geometry.setAttribute('color', new THREE.Float32BufferAttribute(haloCol, 3))
  }
  // flash(at, color, intensity, life): короткий свет (выстрел, взрыв, искры), всегда раньше ламп.
  R.flash = (at, color = '#ffc070', k = 14, life = 0.07, dist = 9) => {
    if (flashes.length > 6) flashes.shift()
    flashes.push({ p: new THREE.Vector3(at[0] ?? at.x, at[1] ?? at.y, at[2] ?? at.z), color: new THREE.Color(color), k, life, t: 0, dist })
  }
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3()
  let clock = 0
  function assign(dt) {
    clock += dt
    let i = 0
    for (let f = flashes.length - 1; f >= 0; f--) {
      const fl = flashes[f]; fl.t += dt
      if (fl.t >= fl.life) { flashes.splice(f, 1); continue }
      if (i >= pool.length) continue
      const p = pool[i++], u = 1 - fl.t / fl.life
      p.position.copy(fl.p); p.color.copy(fl.color); p.intensity = fl.k * u * u; p.distance = fl.dist
    }
    if (lamps.length && i < pool.length) {
      camera.getWorldDirection(fwd)
      const cp = camera.position
      for (const l of lamps) { tmp.subVectors(l.p, cp); const d = tmp.length(); l.score = d - l.dist * 0.6 + (tmp.dot(fwd) < 0 && d > l.dist ? 40 : 0) }
      lamps.sort((a, b) => a.score - b.score)
      for (const l of lamps) {
        if (i >= pool.length) break
        const p = pool[i++]
        let k = l.k
        if (l.flicker) { const t = clock * 9 + l.ph, w = Math.sin(t) * Math.sin(t * 2.7 + 1.3); k *= w > 0.92 - l.flicker * 0.5 ? 0.15 : 1 - l.flicker * 0.25 * Math.abs(Math.sin(t * 0.37)) }
        // Дальняя лампа гаснет плавно у края списка: место в пуле переходит без щелчка.
        p.position.copy(l.p); p.color.copy(l.color); p.intensity = k; p.distance = l.dist
      }
    }
    for (; i < pool.length; i++) pool[i].intensity = 0
  }

  // ---------- декали: кровь на полу, следы пуль по нормали ----------
  const dt0 = decalTextures()
  const holes = { n: tier.holes, i: 0, m: null }, blood = { n: tier.blood, i: 0, m: null }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), zAx = new THREE.Vector3(0, 0, 1), yUp = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3()
  function pad(o, geo, mat) {
    o.m = new THREE.InstancedMesh(geo, mat, o.n)
    o.m.frustumCulled = false; o.m.renderOrder = 2; o.m.userData.hull = true
    m4.makeScale(0, 0, 0)
    for (let i = 0; i < o.n; i++) o.m.setMatrixAt(i, m4)
    scene.add(o.m)
  }
  if (dt0) {
    pad(holes, new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshStandardMaterial({ map: dt0.hole, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    pad(blood, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: dt0.blood, transparent: true, depthWrite: false, roughness: 0.3, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
  }
  // hole(at, normal): след пули на стене или полу.
  R.hole = (at, n) => {
    if (!holes.m) return
    const nn = v.set(n ? n.x ?? n[0] : 0, n ? n.y ?? n[1] : 1, n ? n.z ?? n[2] : 0).normalize()
    q.setFromUnitVectors(zAx, nn).multiply(q2.setFromAxisAngle(zAx, Math.random() * Math.PI * 2))
    const s = 0.8 + Math.random() * 0.45
    m4.compose(tmp.set(at.x ?? at[0], at.y ?? at[1], at.z ?? at[2]).addScaledVector(nn, 0.012), q, sc.set(s, s, s))
    holes.m.setMatrixAt(holes.i, m4); holes.i = (holes.i + 1) % holes.n; holes.m.instanceMatrix.needsUpdate = true
  }
  // blood(at, size, color): лужа на полу (у каждой своя высота, чтобы не мерцали друг в друге).
  R.blood = (at, size = 1.4, color) => {
    if (!blood.m) return
    q.setFromAxisAngle(yUp, Math.random() * Math.PI * 2)
    m4.compose(tmp.set(at.x ?? at[0], (at.y ?? at[1]) + 0.016 + blood.i * 0.0002, at.z ?? at[2]), q, sc.set(size, 1, size))
    blood.m.setMatrixAt(blood.i, m4)
    if (color) { blood.m.setColorAt(blood.i, new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25)); blood.m.instanceColor.needsUpdate = true } else if (blood.m.instanceColor) { blood.m.setColorAt(blood.i, new THREE.Color('#ffffff')); blood.m.instanceColor.needsUpdate = true }
    blood.i = (blood.i + 1) % blood.n; blood.m.instanceMatrix.needsUpdate = true
  }

  // ---------- кадр ----------
  let frame = 0
  const sunWas = new THREE.Vector3(Infinity, 0, 0)
  function applyTier() {
    tier = realTier(L.quality); tierKey = L.quality
    // Днём ламп нет (горят только вспышки): пул на две вспышки.
    makePool(TM.lampK > 0 ? tier.lights : Math.min(2, tier.lights))
    for (const m of mats) {
      const want = !!tier.normal
      if (!!(m.defines && m.defines.REAL_NRM) !== want) { if (want) m.defines.REAL_NRM = 1; else delete m.defines.REAL_NRM; m.needsUpdate = true }
      const nd = ntDefs()
      for (const k of NT_KEYS) if ((m.defines[k] || 0) !== (nd[k] || 0)) { if (nd[k]) m.defines[k] = nd[k]; else delete m.defines[k]; m.needsUpdate = true }
    }
    if (L.post && L.post.set) L.post.set({ grain: tier.grain })
    renderer.shadowMap.autoUpdate = tier.shadows === 'all'
    renderer.shadowMap.needsUpdate = true
    castAt = -1e9
    // Меньше пикселей на телефоне (у них предел пикселей по ступени): DPR ступени, не выше, чем дал look3d.
    const G = globalThis.Golem
    if (G && G.fit && tier.dpr < 2 && !L.soft) G.fit(renderer, { camera, maxDpr: Math.min(tier.dpr, renderer.getPixelRatio() || tier.dpr) })
  }
  // Неподвижное, что бросает тень и на mid: склейка уровня, бочки, двери, окружение (InstancedMesh).
  const statics = new WeakSet()
  R.staticCasters = (list) => { for (const o of list || []) if (o) o.traverse((n) => statics.add(n)); castAt = -1e9; return R }
  let castAt = -1e9
  function casters() {
    const only = tier.shadows === 'static'
    scene.traverse((n) => {
      if (!n.isMesh) return
      if (only && n.castShadow && !statics.has(n) && !n.isInstancedMesh) { n.castShadow = false; n.userData.realCast = true }
      else if (!only && n.userData.realCast) { n.castShadow = true; n.userData.realCast = false }
    })
  }
  applyTier()
  R.update = (dt) => {
    if (L.quality !== tierKey) applyTier()
    if (envDirty) bake()
    frame++
    if (dome) dome.position.copy(camera.position)
    for (const f of follows) if (f.obj.parent) f.l.p.copy(f.off).applyMatrix4(f.obj.matrixWorld)
    assign(dt)
    // mid: тени только от неподвижного и пересчёт, когда сдвинулась рамка луны (у них shadowMap.autoUpdate=false);
    // новые враги и предметы тень не бросают (проверка раз в полсекунды).
    if (frame - castAt > 30) { castAt = frame; casters() }
    if (tier.shadows === 'static' && L.sun && L.sun.position.distanceToSquared(sunWas) > 1e-6) { renderer.shadowMap.needsUpdate = true; sunWas.copy(L.sun.position) }
  }
  // Кадр look3d: стиль обновляется перед отрисовкой (L.render зовут игры и движки).
  const render0 = L.render
  let last = 0
  L.render = () => { const t = performance.now(), dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t; R.update(dt); render0() }
  // Склейки деталей (L.parts.mesh со своими метками surf) берут поверхности стиля.
  L.surfaces = R.surfaces
  return R
}

export default realLook
