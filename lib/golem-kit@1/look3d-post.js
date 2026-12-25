/*
 * look3d-post.js: постобработка look3d.js, лёгкая замена EffectComposer + UnrealBloomPass.
 *
 * Сцена рисуется в цель с MSAA сразу в цветах экрана: цель помечена isXRRenderTarget, и three
 * сам ставит материалам тон ACES и перевод в sRGB, как при выводе на экран. Поэтому небо,
 * частицы, обводка и всё с toneMapped: false выглядят так же, как без постобработки, а проходы
 * ниже работают с тем, что увидит игрок:
 *   свечение (bloom): яркое с мягким порогом, лестница уменьшений 1/2 ... 1/32 (dual filter:
 *     5 выборок вниз, 8 вверх), обратно складывается с весом radius; на mid с 1/4 и 3 ступени;
 *   затенение в углах и стыках (ao, только high): из глубины цели в половине разрешения, 10
 *     выборок по спирали в радиусе aoRadius (мир), нормаль из соседей; там же светлые выпуклые
 *     рёбра (ridge: излом 1/z, как контур пиксель-арта). Размытие 4 выборками в итоговом проходе;
 *     вдали гаснет (туман и так прячет);
 *   итог одним проходом: затенение и рёбра, свечение, яркость, контраст, насыщенность, тон (tint),
 *     цвет теней (lift), виньетка цветом сеттинга, шум против полос в градиентах неба, плёночное зерно (grain,
 *     только стиль реализм); у мультяшных стилей после цветокоррекции таблица цвета сеттинга (LUT 32³,
 *     look3d-toon.js, setLut), сила lut 0..1.
 * Пиксель-арт (look3d-pixel.js) берёт отсюда свечение (bloomFrom) и цветокоррекцию (GRADE).
 * Числа по сеттингам: look3d-light.js.
 */
import * as THREE from 'three'
import { LUT_GLSL } from './look3d-toon.js'

export const POST_DEFAULTS = { bloom: 0, threshold: 0.8, knee: 0.25, radius: 0.75, gain: 1, contrast: 0, saturation: 0, tint: '#ffffff', lift: '#000000', vignette: 0, vignetteColor: '#000000', grain: 0, ao: 0, aoRadius: 0.9, aoTint: '#5a6a8c', ridge: 0, lut: 0 }

const VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

// Яркое с мягким коленом (как в Unity) и первое уменьшение: 4 выборки покрывают 4x4 текселя.
// Альфа цели: вес в свечении (небо look3d пишет малую, предметы 1).
const PRE = `uniform sampler2D src; uniform vec2 texel; uniform float threshold; uniform float knee;
varying vec2 vUv;
vec3 pick(vec2 o) {
  vec4 s = texture2D(src, vUv + texel * o);
  vec3 c = s.rgb * s.a;
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - threshold + knee, 0.0, 2.0 * knee);
  rq = rq * rq / (4.0 * knee + 1e-4);
  return c * max(rq, br - threshold) / max(br, 1e-4);
}
void main() { gl_FragColor = vec4((pick(vec2(-1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0))) * 0.25, 1.0); }`

const DOWN = `uniform sampler2D src; uniform vec2 texel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(src, vUv).rgb * 4.0 + texture2D(src, vUv - texel).rgb + texture2D(src, vUv + texel).rgb
    + texture2D(src, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(src, vUv - vec2(texel.x, -texel.y)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`

// Вверх: шатёр из 8 выборок нижней ступени плюс своя ступень; radius: вес широкого ореола.
const UP = `uniform sampler2D src; uniform sampler2D base; uniform vec2 texel; uniform float radius; varying vec2 vUv;
void main() {
  vec2 t = texel;
  vec3 c = texture2D(src, vUv + vec2(-2.0 * t.x, 0.0)).rgb + texture2D(src, vUv + vec2(2.0 * t.x, 0.0)).rgb
    + texture2D(src, vUv + vec2(0.0, -2.0 * t.y)).rgb + texture2D(src, vUv + vec2(0.0, 2.0 * t.y)).rgb
    + (texture2D(src, vUv + t).rgb + texture2D(src, vUv - t).rgb + texture2D(src, vUv + vec2(t.x, -t.y)).rgb + texture2D(src, vUv + vec2(-t.x, t.y)).rgb) * 2.0;
  gl_FragColor = vec4(texture2D(base, vUv).rgb + c * (radius / 12.0), 1.0);
}`

// Цветокоррекция в цветах экрана, как ColorCorrection в Роблоксе: яркость и тон, контраст
// вокруг середины, насыщенность, подъём теней цветом (холодные тени при тёплом свете).
export const GRADE = `uniform float uGain; uniform float uContrast; uniform float uSat; uniform vec3 uTint; uniform vec3 uLift;
vec3 grade(vec3 c) {
  c *= uGain * uTint;
  c = (c - 0.5) * (1.0 + uContrast) + 0.5;
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.0 + uSat);
  c = max(c, 0.0);
  return c + uLift * (1.0 - min(c, 1.0));
}`

// Ближняя доля буфера глубины под ствол от первого лица (look3d-guns.js рисует его с gl.depthRange(0, HAND_DEPTH),
// чтобы он не уходил в стену). Мир туда не попадает: это ближе 11 см от камеры. Затенение такие точки пропускает:
// по сжатой глубине ствол «висит» в 10 см от глаз и клал бы на стену рядом тёмный ореол (снимок 28.11.2026).
export const HAND_DEPTH = 0.12

// Затенение (r, 1 открыто) и выпуклые рёбра (g) из глубины, половина разрешения. Позиция в
// пространстве камеры из глубины, нормаль по ближнему из соседей (без ореола на силуэтах),
// 10 выборок по спирали с поворотом от пикселя (шум уходит размытием итога).
const AO = `uniform sampler2D tDepth; uniform vec2 texel; uniform float near; uniform float far; uniform vec2 projXY;
const float HAND = ${HAND_DEPTH.toFixed(4)};
uniform float radius; uniform float strength;
varying vec2 vUv;
float vz(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).x; return (near * far) / ((far - near) * d - far); }
vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * projXY * -z, z); }
const float B4[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d > 0.9999 || d < HAND) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  float z = vz(vUv);
  vec3 P = vpos(vUv, z);
  vec2 ox = vec2(texel.x * 2.0, 0.0), oy = vec2(0.0, texel.y * 2.0);
  float zl = vz(vUv - ox), zr = vz(vUv + ox), zd = vz(vUv - oy), zu = vz(vUv + oy);
  vec3 ddx = abs(zr - z) < abs(z - zl) ? vpos(vUv + ox, zr) - P : P - vpos(vUv - ox, zl);
  vec3 ddy = abs(zu - z) < abs(z - zd) ? vpos(vUv + oy, zu) - P : P - vpos(vUv - oy, zd);
  vec3 N = normalize(cross(ddx, ddy));
  // Излом 1/z (на плоскости линеен по экрану): >0 выпуклое ребро, большой излом это силуэт.
  float ic = -1.0 / z, bx = (2.0 * ic + 1.0 / zl + 1.0 / zr) / ic, by = (2.0 * ic + 1.0 / zd + 1.0 / zu) / ic;
  float sil = max(abs(bx), abs(by));
  float ridge = sil > 0.06 ? 0.0 : clamp((max(bx, by) - 0.004) * 40.0, 0.0, 1.0);
  float rs = min(radius / (-z * projXY.y * 2.0), 0.1);
  // Поворот спирали по клетке Байера 4x4: размытие итога 4x4 сводит все 16 поворотов, шум уходит.
  ivec2 bq = ivec2(mod(gl_FragCoord.xy, 4.0));
  float ang = (B4[bq.x + bq.y * 4] + 0.5) / 16.0 * 6.2832;
  float occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float fi = (float(i) + 0.6) / 10.0, a = ang + float(i) * 2.39996;
    vec2 suv = vUv + vec2(cos(a) * projXY.y / projXY.x, sin(a)) * rs * fi;
    float sd = textureLod(tDepth, suv, 0.0).x;
    if (sd < HAND) continue;
    vec3 S = vpos(suv, (near * far) / ((far - near) * sd - far));
    vec3 v = S - P;
    float vv = dot(v, v);
    // Смещение растёт с расстоянием: ровная грань сама себя не затеняет (ошибка нормали и глубины).
    occ += max(dot(v, N) - 0.02 - 0.012 * -z, 0.0) / (vv + 0.02) * max(0.0, 1.0 - vv / (radius * radius * 4.0));
  }
  float fade = 1.0 - smoothstep(28.0, 60.0, -z);
  float ao = clamp(1.0 - strength * occ * 0.36, 0.0, 1.0);
  gl_FragColor = vec4(mix(1.0, ao, fade), ridge * fade, 0.0, 1.0);
}`

const COMP = `uniform sampler2D tColor; uniform sampler2D tBloom; uniform float uBloom;
uniform float uVig; uniform vec3 uVigCol; uniform float uDither; uniform float uGrain; uniform float uTime;
uniform sampler2D tAO; uniform vec2 aoTexel; uniform float uAO; uniform float uRidge; uniform vec3 uAOTint;
uniform sampler2D tAir; uniform float uAir; uniform sampler2D tBounce; uniform float uBounce;
${GRADE}
${LUT_GLSL}
varying vec2 vUv;
void main() {
  vec4 c4 = texture2D(tColor, vUv);
  vec3 c = c4.rgb;
  if (uAO > 0.0) {
    // Размытие 4 выборками между текселями (каждая берёт 2x2): окно 4x4 половинного разрешения.
    vec2 a = (texture2D(tAO, vUv - aoTexel).rg + texture2D(tAO, vUv + vec2(aoTexel.x, -aoTexel.y)).rg
      + texture2D(tAO, vUv + vec2(-aoTexel.x, aoTexel.y)).rg + texture2D(tAO, vUv + aoTexel).rg) * 0.25;
    // Трава (альфа 0.5, look3d-toon-grass.js) без затенения стыков: иначе поле серо-сиреневое.
    c *= mix(vec3(1.0), uAOTint, (1.0 - a.r) * uAO * smoothstep(0.6, 0.9, c4.a));
    c += a.g * uRidge * (c * 0.55 + 0.05);
  }
  // Отражённый свет и воздух (look3d-atmos.js): множитель к цвету точки и свет лучей экраном, чтобы не выгорало в белое.
  if (uBounce > 0.0) c *= 1.0 + texture2D(tBounce, vUv).rgb * uBounce;
  if (uAir > 0.0) { vec3 a = texture2D(tAir, vUv).rgb; a = a / (1.0 + 0.45 * a); c = c + a * max(1.0 - c, 0.0); }
  if (uBloom > 0.0) c += texture2D(tBloom, vUv).rgb * uBloom;
  c = grade(c);
  if (uLut > 0.0) c = mix(c, lutLook(c), uLut);
  // Виньетка как у темы (эллипс от центра чуть выше середины, 58% ... угол), но цветом сеттинга.
  vec2 q = (vUv - vec2(0.5, 0.55)) / vec2(0.5, 0.55);
  c = mix(c, uVigCol, uVig * smoothstep(0.58, 1.0, length(q) * 0.7071));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uDither;
  // Плёночное зерно (стиль реализм, как у Lumina Zombies): новый узор каждый кадр; 0 у остальных стилей.
  if (uGrain > 0.0) c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.3) * vec2(113.0, 71.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`

const linHex = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }

export function gradeUniforms() {
  return { uGain: { value: 1 }, uContrast: { value: 0 }, uSat: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() } }
}
// Параметры в униформы: tint нормируется по яркости (меняет тон, а не силу света).
export function applyGrade(u, p) {
  u.uGain.value = p.gain
  u.uContrast.value = p.contrast
  u.uSat.value = p.saturation
  const t = linHex(p.tint), l = Math.max(0.05, t[0] * 0.2126 + t[1] * 0.7152 + t[2] * 0.0722)
  u.uTint.value.set(t[0] / l, t[1] / l, t[2] / l)
  u.uLift.value.set(...linHex(p.lift))
}

// makePost(renderer) -> { params, set, level, render(scene, camera), bloomFrom(tex, w, h), info, dispose }.
export function makePost(renderer, o = {}) {
  const ext = renderer.extensions
  const float = !!(ext && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')))
  const params = { ...POST_DEFAULTS }
  const size = new THREE.Vector2()
  const msaa = o.samples === undefined ? 4 : o.samples
  let levels = 5, start = 1, main = null
  const target = () => new THREE.WebGLRenderTarget(1, 1, { type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const down = [], up = []
  for (let i = 0; i < 5; i++) { down.push(target()); up.push(target()) }
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  black.needsUpdate = true

  const shader = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false })
  const pre = shader(PRE, { src: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0.8 }, knee: { value: 0.25 } })
  const dn = shader(DOWN, { src: { value: null }, texel: { value: new THREE.Vector2() } })
  const upM = shader(UP, { src: { value: null }, base: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 0.75 } })
  const comp = shader(COMP, { tColor: { value: null }, tBloom: { value: black }, uBloom: { value: 0 }, uVig: { value: 0 }, uVigCol: { value: new THREE.Vector3() }, uDither: { value: 1 / 255 }, uGrain: { value: 0 }, uTime: { value: 0 }, tAO: { value: black }, aoTexel: { value: new THREE.Vector2() }, uAO: { value: 0 }, uRidge: { value: 0 }, uAOTint: { value: new THREE.Vector3(1, 1, 1) }, tAir: { value: black }, uAir: { value: 0 }, tBounce: { value: black }, uBounce: { value: 0 }, tLut: { value: black }, uLut: { value: 0 }, uLutN: { value: 32 }, ...gradeUniforms() })
  const aoM = shader(AO, { tDepth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 }, projXY: { value: new THREE.Vector2(1, 1) }, radius: { value: 0.9 }, strength: { value: 1 } })
  let aoRT = null, aoOn = false
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), comp)
  quad.frustumCulled = false
  const post = new THREE.Scene()
  post.add(quad)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const info = { passes: 0, bloomLevels: 0 }
  function pass(mat, tgt) { quad.material = mat; renderer.setRenderTarget(tgt); renderer.render(post, cam); info.passes++ }

  // Свечение из готовой картинки (цвета экрана) размером w x h; отдаёт текстуру ореола.
  function bloomFrom(tex, w, h) {
    const n = levels
    let src = tex, sw = w, sh = h
    for (let i = 0; i < n; i++) {
      const k = 2 ** (i + start), tw = Math.max(1, Math.round(w / k)), th = Math.max(1, Math.round(h / k))
      if (down[i].width !== tw || down[i].height !== th) { down[i].setSize(tw, th); up[i].setSize(tw, th) }
      const m = i ? dn : pre
      m.uniforms.src.value = src
      m.uniforms.texel.value.set(1 / sw, 1 / sh)
      pass(m, down[i])
      src = down[i].texture; sw = tw; sh = th
    }
    let lo = down[n - 1]
    for (let i = n - 2; i >= 0; i--) {
      upM.uniforms.src.value = lo.texture
      upM.uniforms.base.value = down[i].texture
      upM.uniforms.texel.value.set(0.5 / lo.width, 0.5 / lo.height)
      pass(upM, up[i])
      lo = up[i]
    }
    info.bloomLevels = n
    return lo.texture
  }
  // Сила ореола делится на сумму весов ступеней: radius меняет ширину, а не яркость.
  const bloomK = () => { let s = 0; for (let i = 0; i < levels; i++) s += params.radius ** i; return params.bloom / s }

  function set(p = {}) {
    for (const k of Object.keys(POST_DEFAULTS)) if (p[k] !== undefined) params[k] = p[k]
    pre.uniforms.threshold.value = params.threshold
    pre.uniforms.knee.value = Math.max(0.01, params.knee)
    upM.uniforms.radius.value = params.radius
    applyGrade(comp.uniforms, params)
    comp.uniforms.uVig.value = params.vignette
    comp.uniforms.uGrain.value = params.grain
    comp.uniforms.uVigCol.value.set(...linHex(params.vignetteColor))
    comp.uniforms.uAOTint.value.set(...linHex(params.aoTint))
    aoM.uniforms.radius.value = params.aoRadius
    comp.uniforms.uLut.value = comp.uniforms.tLut.value === black ? 0 : Math.max(0, Math.min(1, params.lut || 0))
    return api
  }
  // high: свечение с 1/2, 5 ступеней, затенение в стыках; mid: свечение с 1/4, 3 ступени
  // (вчетверо меньше пикселей), без затенения.
  function level(q) { if (q === 'mid') { levels = 3; start = 2 } else { levels = 5; start = 1 } aoOn = q === 'high'; return api }
  // Цель сцены: MSAA, цвета экрана; с глубиной текстурой, когда нужно затенение.
  function mainTarget(w, h, depth) {
    const t = new THREE.WebGLRenderTarget(w, h, { samples: msaa, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', depthTexture: depth ? new THREE.DepthTexture(w, h) : null })
    t.texture.internalFormat = 'RGBA8'
    // Как цель WebXR: тон и sRGB у материалов те же, что при выводе на экран.
    t.isXRRenderTarget = true
    return t
  }
  function aoPass(camera, w, h) {
    const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2))
    if (!aoRT) aoRT = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    if (aoRT.width !== hw || aoRT.height !== hh) aoRT.setSize(hw, hh)
    const u = aoM.uniforms, e = camera.projectionMatrix.elements
    u.tDepth.value = main.depthTexture
    u.texel.value.set(1 / w, 1 / h)
    u.near.value = camera.near; u.far.value = camera.far
    u.projXY.value.set(1 / e[0], 1 / e[5])
    pass(aoM, aoRT)
    comp.uniforms.tAO.value = aoRT.texture
    comp.uniforms.aoTexel.value.set(1 / hw, 1 / hh)
  }

  function render(scene, camera) {
    info.passes = 0
    renderer.getDrawingBufferSize(size)
    const ao = aoOn && params.ao > 0.001 && !!(camera && camera.projectionMatrix)
    // Воздух и отражения (look3d-atmos.js): до сцены зеркала, после неё лучи по глубине.
    const atm = api.atmos
    if (atm) atm.before(scene, camera)
    const depth = ao || !!(atm && atm.needsDepth)
    if (main && depth && !main.depthTexture) { main.dispose(); main = null }
    if (!main) main = mainTarget(size.x, size.y, depth)
    if (main.width !== size.x || main.height !== size.y) main.setSize(size.x, size.y)
    const prev = renderer.getRenderTarget()
    renderer.setRenderTarget(main)
    renderer.render(scene, camera)
    info.passes++
    comp.uniforms.tColor.value = main.texture
    comp.uniforms.uTime.value = (performance.now() / 1000) % 1000
    if (ao) aoPass(camera, size.x, size.y)
    comp.uniforms.uAO.value = ao ? params.ao : 0
    comp.uniforms.uRidge.value = ao ? params.ridge : 0
    if (!ao) comp.uniforms.tAO.value = black
    const at = atm && main.depthTexture ? atm.after(main, camera, pass) : null
    comp.uniforms.tAir.value = (at && at.air) || black; comp.uniforms.uAir.value = at && at.air ? 1 : 0
    comp.uniforms.tBounce.value = (at && at.bounce) || black; comp.uniforms.uBounce.value = at && at.bounce ? at.bounceK : 0
    const b = params.bloom > 0.001
    comp.uniforms.tBloom.value = b ? bloomFrom(main.texture, size.x, size.y) : black
    comp.uniforms.uBloom.value = b ? bloomK() : 0
    if (!b) info.bloomLevels = 0
    pass(comp, prev)
  }

  // Таблица цвета (DataTexture полоской n*n x n из look3d-toon.js); null убирает.
  function setLut(tex) {
    comp.uniforms.tLut.value = tex || black
    comp.uniforms.uLutN.value = (tex && tex.userData.size) || 32
    return set()
  }
  const api = {
    atmos: null, params, set, setLut, level, render, bloomFrom, bloomK, info,
    // Затенение в стыках идёт в этом кадре: ступень high и сила ao сеттинга.
    get ao() { return aoOn && params.ao > 0.001 },
    get target() { return main },
    dispose() {
      if (main) main.dispose()
      if (aoRT) aoRT.dispose()
      for (const t of [...down, ...up]) t.dispose()
      for (const m of [pre, dn, upM, comp, aoM]) m.dispose()
      quad.geometry.dispose(); black.dispose()
    },
  }
  return set()
}
