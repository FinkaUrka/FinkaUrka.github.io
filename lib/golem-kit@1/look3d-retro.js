/*
 * look3d-retro.js: 3D в стиле 32 бита (ранняя приставка с дисками, 24.11.2026). look3d({ style: '32bit' }) ставит сам:
 *   - сцена рисуется в малую цель: короткая сторона 240 строк, увеличение в целое число раз без сглаживания;
 *   - вершины на сетке этого экрана (дрожание, как у приставки без субпикселей): материалы набора и свои;
 *   - текстуры аффинно, без поправки на перспективу (плывут на больших гранях), без фильтрации и мип-уровней,
 *     не больше 256 точек по стороне (большие ужимаются ближайшим соседом);
 *   - туман ближе обычного (дальнее тонет, как у приставки), цвет 15 бит (5 бит на канал) с дизерингом Байера 4x4.
 * Чистая часть (размер цели, текст шейдеров, правка шейдера материала) проверяется в node: tests/golemRetro.test.mjs.
 * Нет float-цели у устройства: проход null, материалы всё равно с сеткой и аффинными текстурами.
 */
import * as THREE from 'three'

export const PS1 = { rows: 240, bits: 5, dither: 1, tex: 256, fog: [0.45, 0.72] }

// Малый экран для окна w x h: целое k (пикселей окна на точку), короткая сторона около rows.
export function ps1Size(w, h, rows = PS1.rows) {
  const short = Math.max(1, Math.min(w, h))
  const k = Math.max(1, Math.round(short / rows))
  return { k, w: Math.max(1, Math.ceil(w / k)), h: Math.max(1, Math.ceil(h / k)) }
}

// Правка шейдеров материала: сетка вершин (uPs1Grid: половина малого экрана) и аффинная основная текстура.
export function ps1Shader(sh, grid) {
  sh.uniforms.uPs1Grid = grid
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec2 uPs1Grid;\nvarying vec3 vPs1Uv;')
    .replace('#include <project_vertex>', [
      '#include <project_vertex>',
      '{ vec2 ndc = gl_Position.xy / gl_Position.w; gl_Position.xy = floor(ndc * uPs1Grid + 0.5) / uPs1Grid * gl_Position.w; }',
      '#ifdef USE_MAP',
      'vPs1Uv = vec3(vMapUv * gl_Position.w, gl_Position.w);',
      '#else',
      'vPs1Uv = vec3(0.0, 0.0, 1.0);',
      '#endif',
    ].join('\n'))
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPs1Uv;')
    .replace('#include <map_fragment>', '#define vMapUv (vPs1Uv.xy / vPs1Uv.z)\n#include <map_fragment>\n#undef vMapUv')
  return sh
}

// Можно ли править: обычные материалы three (у своих ShaderMaterial шейдер свой, их не трогаем).
const PATCHABLE = ['isMeshStandardMaterial', 'isMeshLambertMaterial', 'isMeshToonMaterial', 'isMeshPhongMaterial', 'isMeshBasicMaterial', 'isMeshMatcapMaterial']
export const ps1Patchable = (m) => !!m && !m.isShaderMaterial && PATCHABLE.some((k) => m[k])

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
// Вывод: точка малого экрана на k пикселей окна, 15-битный цвет с порогом Байера 4x4.
export const PS1_FRAG = [
  'uniform sampler2D tColor;',
  'uniform vec2 low;',
  'uniform float k;',
  'uniform float levels;',
  'uniform float dither;',
  'varying vec2 vUv;',
  'float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }',
  'float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
  'void main() {',
  '  vec2 cell = floor(gl_FragCoord.xy / k);',
  '  vec3 c = texture2D(tColor, (cell + 0.5) / low).rgb;',
  '  c = floor(clamp(c, 0.0, 1.0) * levels + 0.5 + (bayer4(cell) - 0.5) * dither) / levels;',
  '  gl_FragColor = vec4(c, 1.0);',
  '}',
].join('\n')

// Текстура как у приставки: ближайший сосед, без мип-уровней, не больше max по стороне.
export function ps1Texture(t, max = PS1.tex) {
  if (!t || t.userData.ps1) return false
  const img = t.image
  const w = img && (img.naturalWidth || img.videoWidth || img.width), h = img && (img.naturalHeight || img.videoHeight || img.height)
  if (!w || !h) return false
  if ((w > max || h > max) && typeof document !== 'undefined' && !t.isDataTexture && !t.isCompressedTexture) {
    const s = max / Math.max(w, h), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s))
    const x = c.getContext('2d')
    x.imageSmoothingEnabled = false
    try { x.drawImage(img, 0, 0, c.width, c.height); t.image = c } catch (_) { /* чужой источник: оставляем размер */ }
  }
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.anisotropy = 1
  t.userData.ps1 = 1
  t.needsUpdate = true
  return true
}

// ps1Pass(renderer, { dither, rows }) -> { render(scene, camera), patch(scene), addColors, setPalette, dispose, low } или null.
export function ps1Pass(renderer, o = {}) {
  const grid = { value: new THREE.Vector2(160, 120) }
  const seen = new WeakSet()
  // Материал: сетка вершин и аффинные текстуры; свой onBeforeCompile и ключ программы сохраняются.
  function patchMaterial(m) {
    if (seen.has(m)) return
    seen.add(m)
    for (const key of ['map', 'emissiveMap', 'alphaMap']) if (m[key]) ps1Texture(m[key], o.tex || PS1.tex)
    if (!ps1Patchable(m) || m.userData.ps1) return
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey
    m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); ps1Shader(sh, grid) }
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|ps1' }
    m.userData.ps1 = 1
    m.needsUpdate = true
  }
  let frame = 0
  function patch(scene) {
    scene.traverse((ob) => {
      const ms = ob.material
      if (!ms) return
      if (Array.isArray(ms)) ms.forEach(patchMaterial); else patchMaterial(ms)
    })
    if (scene.background && scene.background.isTexture) ps1Texture(scene.background, 512)
  }
  const ext = renderer.extensions
  const canFloat = !!(ext && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')))
  const size = new THREE.Vector2()
  let rt = null, mat = null, quad = null, scene2 = null, cam = null
  if (canFloat) {
    // Цель как у look3d-pixel: тон и sRGB ставят сами материалы (цель помечена как цель WebXR), вывод берёт цвета экрана.
    rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, colorSpace: THREE.SRGBColorSpace })
    rt.isXRRenderTarget = true
    mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: rt.texture }, low: { value: new THREE.Vector2(1, 1) }, k: { value: 1 }, levels: { value: (1 << PS1.bits) - 1 }, dither: { value: o.dither === undefined ? PS1.dither : o.dither } },
      vertexShader: VERT, fragmentShader: PS1_FRAG, depthTest: false, depthWrite: false,
    })
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    quad.frustumCulled = false
    scene2 = new THREE.Scene(); scene2.add(quad)
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  }
  const pass = {
    target: rt,
    grid,
    patch,
    low: { w: 1, h: 1, k: 1 },
    // Совместимость с проходом пиксель-арта (look3d и look3d-gltf зовут их у любого прохода).
    addColors() {},
    setPalette() {},
    render(scene, camera) {
      renderer.getDrawingBufferSize(size)
      const low = ps1Size(size.x, size.y, o.rows || PS1.rows)
      pass.low = low
      grid.value.set(low.w / 2, low.h / 2)
      if (frame++ % 20 === 0) patch(scene)
      if (!rt) { renderer.render(scene, camera); return }
      if (rt.width !== low.w || rt.height !== low.h) rt.setSize(low.w, low.h)
      mat.uniforms.low.value.set(low.w, low.h)
      mat.uniforms.k.value = low.k
      const prev = renderer.getRenderTarget()
      renderer.setRenderTarget(rt)
      renderer.render(scene, camera)
      renderer.setRenderTarget(prev)
      renderer.render(scene2, cam)
    },
    dispose() { if (rt) { rt.dispose(); mat.dispose(); quad.geometry.dispose() } },
  }
  return pass
}
