/*
 * look3d-world.js: общий материал мира для мультяшных стилей и проявление мира кругом (приём 2 задания bruno-look).
 * По мотивам folio-2025 (Bruno Simon), MIT: sources/Game/Materials/MeshDefaultMaterial.js и Reveal.js, переведено с
 * TSL (WebGPU) на GLSL куском onBeforeCompile поверх материала стиля (look3d-parts.js patch), свет и ступени стиля свои.
 *
 * Слои материала мира (toon, anime, clay, lowpoly, voxel, minimal; реализм и пиксели не трогает):
 *   отражённый от земли свет: низ предметов у земли берёт цвет земли палитры (light bounce);
 *   цветные тени: тень от предмета (карта теней) и «своя» тень по нормали отдельно, обе с оттенком тени палитры
 *     (холод неба сеттинга, как у рампы ступенек), а не серые; у рампы своя тень уже ступенькой, слой её не дублирует;
 *   подкраска у воды: светлая полоса пены там, где предмет входит в воду (уровень воды ставит look3d-land.js);
 *   туман: прежний туман three (Fog сцены).
 * Проявление: в начале уровня мир проступает кругом от героя (за кругом пусто, по краю светящееся кольцо),
 * 2 с; кусок шейдера доклеивается к каждому материалу сцены до его первой сборки (makeReveal). Выключатель темы
 * reveal: false; бот, съёмка (navigator.webdriver) и программный WebGL без него; ?greveal=1 включает для снимков.
 * DOM не нужен для униформ и кусков шейдера: тесты гоняют модуль под node.
 */
import * as THREE from 'three'
import { TOON_U, TOON_SET, RAMP_STYLES } from './look3d-toon.js'

// Сила слоёв по стилю: bounce отражённый свет, shade цветная тень от предмета, core своя тень по нормали (у рампы 0).
export const WORLD_STYLES = {
  toon: { bounce: 0.42, shade: 0.5, core: 0 },
  anime: { bounce: 0.4, shade: 0.5, core: 0 },
  clay: { bounce: 0.34, shade: 0.42, core: 0 },
  lowpoly: { bounce: 0.42, shade: 0.5, core: 0.4 },
  voxel: { bounce: 0.38, shade: 0.5, core: 0.4 },
  minimal: { bounce: 0.3, shade: 0.42, core: 0.32 },
}
export const worldWanted = (look) => !!(look && !look.pixel && !look.ps1 && !look.real && look.mat !== 'neon' && WORLD_STYLES[look.style])

// Общие униформы мира (одни на страницу, как TOON_U).
export const WORLD_U = {
  uBounceC: { value: new THREE.Color(0, 0, 0) },
  uBounceH: { value: 1.6 },
  uShadeTone: { value: new THREE.Color(1, 1, 1) },
  uShadeLift: { value: new THREE.Color(0, 0, 0) },
  uShadeK: { value: 0 },
  uCoreK: { value: 0 },
  uWaterY: { value: -1e4 },
  uWaterW: { value: 0.16 },
  uFoamC: { value: new THREE.Color(1, 1, 1) },
}
export const REVEAL_U = {
  uRevealC: { value: new THREE.Vector3(0, 0, 1e6) },
  uRevealW: { value: 0.35 },
  uRevealCol: { value: new THREE.Color(2.4, 1.6, 2.8) },
}

const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
// Тон цвета с яркостью 1 и силой k (как в look3d-toon.js): меняет оттенок, не яркость.
function toneOf(hex, k) {
  const c = new THREE.Color(hex), l = Math.max(0.03, lum(c))
  return new THREE.Color(1 + (c.r / l - 1) * k, 1 + (c.g / l - 1) * k, 1 + (c.b / l - 1) * k)
}

// Числа и цвета слоёв для стиля и палитры (тесты и перекраска): отражённый свет земли, тон и подъём тени, пена.
export function worldParams(look, pal) {
  const p = pal || look.palette, s = WORLD_STYLES[look.style] || WORLD_STYLES.toon, set = TOON_SET[look.setting] || TOON_SET.nature
  const shadeSrc = set.shade === 'horizon' ? p.horizon : new THREE.Color(p.sky).lerp(new THREE.Color('#7a6cff'), 0.15).getHex()
  const night = look.night ? 0.55 : 1
  return {
    bounce: new THREE.Color(p.ground).multiplyScalar(s.bounce * night),
    tone: toneOf(shadeSrc, Math.min(0.5, set.cool * 0.6)),
    lift: new THREE.Color(shadeSrc).multiplyScalar(0.025 * night),
    shade: s.shade, core: RAMP_STYLES[look.style] ? 0 : s.core,
    foam: new THREE.Color(p.sky).lerp(new THREE.Color('#ffffff'), 0.75),
    ring: new THREE.Color(p.glow || p.accent || '#ffffff').lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(2.2),
  }
}

// Ставит униформы мира под стиль и палитру (look3d.js при сборке, L.repaint при перекраске).
export function applyWorld(look, pal) {
  const w = worldParams(look, pal)
  WORLD_U.uBounceC.value.copy(w.bounce)
  WORLD_U.uShadeTone.value.copy(w.tone)
  WORLD_U.uShadeLift.value.copy(w.lift)
  WORLD_U.uShadeK.value = w.shade
  WORLD_U.uCoreK.value = w.core
  WORLD_U.uFoamC.value.copy(w.foam)
  REVEAL_U.uRevealCol.value.copy(w.ring)
  return w
}

// L.repaint(next): next — цвета темы { leaf, wood, ground, ... }, имя сеттинга ('desert') или null (назад к палитре
// сборки). Детали перекрашивает палитра мира (L.cells), здесь ещё земля (множитель её материала), трава, свет от
// земли снизу и слои мира. Небо и туман не трогает. Отдаёт число перекрашенных клеток.
export function repaintWorld(L, next) {
  const look = L.look, pal = L.cells, G = globalThis.Golem
  const named = typeof next === 'string' && G && G.looks ? G.looks.get(look.style, next).palette : next || null
  const base = pal ? pal.base : look.palette
  const p = { ...base, ...(named || {}) }
  const n = pal ? pal.repaint(named) : 0
  if (look.world) applyWorld(look, p)
  const a = new THREE.Color(base.ground), b = new THREE.Color(p.ground)
  const gm = L.ground && L.ground.material
  if (gm && gm.color) gm.color.setRGB(Math.min(3, b.r / Math.max(0.01, a.r)), Math.min(3, b.g / Math.max(0.01, a.g)), Math.min(3, b.b / Math.max(0.01, a.b)))
  if (L.hemi) L.hemi.groundColor.copy(b).multiplyScalar(0.65)
  if (L.grass && L.grass.tint && named && named.ground) L.grass.tint(named.ground)
  return n
}

// ---------- куски шейдера ----------
const POS_VERT = `{ vec4 gwp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  gwp = batchingMatrix * gwp;
#endif
#ifdef USE_INSTANCING
  gwp = instanceMatrix * gwp;
#endif
  vGolemW = ( modelMatrix * gwp ).xyz; }`
const DIR_SHADOW = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;'
export const WORLD_FRAG = `{
  vec3 gN = normalize( inverseTransformDirection( normal, viewMatrix ) );
  float gUp = clamp( 1.0 - max( 0.0, vGolemW.y ) / uBounceH, 0.0, 1.0 );
  outgoingLight += diffuseColor.rgb * uBounceC * smoothstep( -0.25, 0.85, -gN.y ) * gUp * gUp;
  float gNL = dot( normal, uSunView );
  float gCore = smoothstep( 0.12, -0.3, gNL ) * uCoreK;
  // Тень от предмета красит только грани к солнцу: обратные уже в своей тени (рампа или core), без двойного холода.
  float gS = clamp( max( gCore, ( 1.0 - gShadow ) * uShadeK * smoothstep( -0.05, 0.3, gNL ) ), 0.0, 1.0 );
  outgoingLight = mix( outgoingLight, outgoingLight * uShadeTone + diffuseColor.rgb * uShadeLift, gS );
  float gWl = 1.0 - smoothstep( uWaterW * 0.35, uWaterW, abs( vGolemW.y - uWaterY ) );
  outgoingLight = mix( outgoingLight, uFoamC * max( 0.6, dot( outgoingLight, vec3( 0.33 ) ) * 1.25 ), gWl * 0.8 );
}`

// Слои мира в шейдер материала стиля (зовёт patch в look3d-parts.js). ramp: у материала уже есть uSunView.
export function worldShader(sh, ramp) {
  for (const k of Object.keys(WORLD_U)) sh.uniforms[k] = WORLD_U[k]
  if (!ramp) sh.uniforms.uSunView = TOON_U.uSunView
  const lights = THREE.ShaderChunk.lights_fragment_begin
  const caught = lights.includes(DIR_SHADOW)
    ? lights.replace(DIR_SHADOW, 'gSh = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= gSh; gShadow = min( gShadow, gSh );')
    : lights
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGolemW;')
    .replace('#include <fog_vertex>', POS_VERT + '\n#include <fog_vertex>')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', ['#include <common>', 'varying vec3 vGolemW;', 'uniform vec3 uBounceC; uniform float uBounceH; uniform vec3 uShadeTone; uniform vec3 uShadeLift; uniform float uShadeK; uniform float uCoreK;', 'uniform float uWaterY; uniform float uWaterW; uniform vec3 uFoamC;', ramp ? '' : 'uniform vec3 uSunView;'].join('\n'))
    .replace('#include <lights_fragment_begin>', 'float gShadow = 1.0; float gSh = 1.0;\n' + caught)
    .replace('#include <opaque_fragment>', WORLD_FRAG + '\n#include <opaque_fragment>')
}

// ---------- проявление мира кругом ----------
const RV_VERT = `{ vec4 grp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  grp = batchingMatrix * grp;
#endif
#ifdef USE_INSTANCING
  grp = instanceMatrix * grp;
#endif
  vGolemRv = ( modelMatrix * grp ).xz; }`
// Радиус 0: проявления нет (униформа по умолчанию ничего не прячет).
const RV_FRAG = `if ( uRevealC.z > 0.0 ) { float grd = distance( vGolemRv, uRevealC.xy );
  if ( grd > uRevealC.z ) discard;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, uRevealCol, step( uRevealC.z - uRevealW, grd ) ); }`

// Доклеить проявление к материалу (до первой сборки: потом нужна пересборка). Свой шейдер без нужных кусков
// (небо, постобработка) пропускается. Ключ программы: прежний + '-rv', чтобы чужие программы не смешались.
// Пометка в WeakSet, а не в userData: clone() копирует userData, а onBeforeCompile нет.
const RV_DONE = new WeakSet()
export function revealMaterial(m) {
  if (!m || RV_DONE.has(m)) return false
  RV_DONE.add(m)
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey
  const own = key !== THREE.Material.prototype.customProgramCacheKey
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r)
    const v = sh.vertexShader, f = sh.fragmentShader
    if (v.includes('vGolemRv') || !v.includes('#include <begin_vertex>') || !v.includes('#include <fog_vertex>') || !f.includes('#include <fog_fragment>')) return
    for (const k of Object.keys(REVEAL_U)) sh.uniforms[k] = REVEAL_U[k]
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGolemRv;').replace('#include <fog_vertex>', RV_VERT + '\n#include <fog_vertex>')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGolemRv;\nuniform vec3 uRevealC; uniform float uRevealW; uniform vec3 uRevealCol;').replace('#include <fog_fragment>', '#include <fog_fragment>\n' + RV_FRAG)
  }
  m.customProgramCacheKey = function () { return (own ? key.call(this) : String(prev || '')) + '-rv' }
  return true
}

// Выключатель темы: reveal: false или look: { reveal: false } (сырой объект темы).
export const revealOf = (raw) => !(raw && (raw.reveal === false || (raw.look && typeof raw.look === 'object' && raw.look.reveal === false)))

// Ход круга по времени (с): быстро до островка вокруг героя, короткая пауза, потом всё быстрее до тумана.
const DUR = 2, NEAR = 4
export function revealRadius(t, max) {
  if (t < 0.55) { const u = t / 0.55 - 1; return NEAR * (1 + 2.2 * u * u * u + 1.2 * u * u) }
  if (t < 0.8) return NEAR
  const u = Math.min(1, (t - 0.8) / (DUR - 0.8))
  return NEAR + (max - NEAR) * Math.pow(u, 2.6)
}
// makeReveal(L, { on }) -> { start(at), update(dt), active }: старт сам при «Начать игру» (__golemProbe.menu.starts)
// и на втором кадре игры без меню; L.reveal(at) зовёт движок на новом уровне. Кусок шейдера доклеивается ко всем
// материалам с первых кадров (потом раз в 20 кадров и каждый кадр, пока идёт круг): в меню сцена уже собрана, и
// пересборка программ на старте дала бы рывок.
export function makeReveal(L, o = {}) {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('greveal') : null
  const robot = typeof navigator !== 'undefined' && navigator.webdriver
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const on = q === '1' || (q !== '0' && o.on !== false && !L.soft && !robot && !calm)
  let t = -1, seen = null, frame = 0, max = 60
  const C = REVEAL_U.uRevealC.value
  C.z = 0
  function patchAll() {
    L.scene.traverse((n) => {
      if (!n.material || n.userData.noReveal) return
      for (const m of [].concat(n.material)) revealMaterial(m)
    })
  }
  function start(at) {
    if (!on) return false
    const p = at || (L.focusTarget && L.focusTarget()) || L.focus
    C.set(p.x, p.z, 0.4)
    max = Math.max(30, (L.scene.fog && L.scene.fog.far) || 60)
    t = 0
    patchAll()
    return true
  }
  return {
    get active() { return t >= 0 },
    get on() { return on },
    start,
    update(dt) {
      frame++
      const probe = globalThis.__golemProbe, menu = probe && probe.menu
      const s = menu ? menu.starts : -1
      if (on && frame === 2 && (!menu || menu.state === 'play')) start()
      else if (on && menu && seen !== null && s !== seen && s > 0) start()
      seen = s
      if (!on) return
      if (t >= 0 || frame < 4 || frame % 20 === 0) patchAll()
      if (t < 0) return
      t += dt
      // Как у Bruno: островок 4 м с отскоком (back.out), потом разлёт до тумана (back.in); в конце радиус 0: круга нет.
      C.z = t >= DUR ? 0 : Math.max(0.3, revealRadius(t, max))
      if (t >= DUR) t = -1
    },
  }
}
