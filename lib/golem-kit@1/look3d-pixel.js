/*
 * look3d-pixel.js: пиксель-арт для look3d.js (стиль pixel). Сцена рисуется в цель с глубиной
 * в половину разрешения (художественный пиксель 2 CSS-пикселя), потом один проход по экрану:
 *   тон и цвет вывода как у обычного рендера;
 *   контур в 1 пиксель: силуэт темнее своего цвета, выпуклое ребро светлее, вогнутое темнее.
 *   Глубина и излом поверхности из одной глубины (1/z линейна по экрану на плоскости), без
 *   второго рендера нормалей;
 *   палитра сеттинга (до 32 цветов) и упорядоченный дизеринг Байера между двумя ближайшими.
 * Цвета персонажей (L.character) добавляются ступенями, чтобы розовый герой не стал бежевым.
 * Цель помечена как цель WebXR: тон и sRGB ставят сами материалы (как на экране), проход получает
 * цвета экрана. С look3d-post (o.post) до палитры ещё свечение и цветокоррекция сеттинга.
 * Нет float-цели у устройства: null, look3d рисует без постобработки.
 */
import * as THREE from 'three'
import { GRADE, gradeUniforms, applyGrade } from './look3d-post.js'

const VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const FRAG = () => `uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 res; uniform float near; uniform float far;
uniform vec3 pal[48]; uniform int palN; uniform float dither; uniform float edges;
uniform sampler2D tBloom; uniform float uBloom;
${GRADE}
varying vec2 vUv;
const float B4[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
// 1/z: на плоскости меняется по экрану линейно, вторая разность ноль.
float iz(vec2 o) { float d = texture2D(tDepth, vUv + o / res).x; return (far - d * (far - near)) / (near * far); }
// Выпуклость в точке: >0 точка ближе прямой через соседей.
float bend(float a, float c, float b) { return (2.0 * c - a - b) / c; }
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  bool sky = texture2D(tDepth, vUv).x > 0.99999;
  if (uBloom > 0.0) c += texture2D(tBloom, vUv).rgb * uBloom;
  c = clamp(grade(c), 0.0, 1.0);
  if (edges > 0.5 && !sky) {
    float w = iz(vec2(0.0)), l = iz(vec2(-1.0, 0.0)), r = iz(vec2(1.0, 0.0)), b = iz(vec2(0.0, -1.0)), t = iz(vec2(0.0, 1.0));
    float ll = iz(vec2(-2.0, 0.0)), rr = iz(vec2(2.0, 0.0)), bb = iz(vec2(0.0, -2.0)), tt = iz(vec2(0.0, 2.0));
    float ex = bend(l, w, r), ey = bend(b, w, t);
    float sil = max(ex, ey);
    if (sil > 0.045) {
      // Силуэт: тёмный оттенок своего цвета с уходом в холод.
      c = c * vec3(0.42, 0.4, 0.52);
    } else {
      // Излом: из двух соседних пикселей метку получает тот, что ближе к ребру (линия в 1 пиксель).
      float exl = bend(ll, l, w), exr = bend(w, r, rr), eyb = bend(bb, b, w), eyt = bend(w, t, tt);
      float cx = (abs(ex) > 0.004 && abs(ex) >= abs(exl) && abs(ex) > abs(exr)) ? ex : 0.0;
      float cy = (abs(ey) > 0.004 && abs(ey) >= abs(eyb) && abs(ey) > abs(eyt)) ? ey : 0.0;
      float cr = abs(cx) > abs(cy) ? cx : cy;
      if (cr > 0.0) c = min(vec3(1.0), c * 1.22 + 0.035);
      else if (cr < 0.0) c *= 0.8;
    }
  }
  // Палитра: два ближайших цвета, порог Байера решает, какой из них в этом пикселе.
  vec3 c1 = pal[0], c2 = pal[0];
  float d1 = 1e9, d2 = 1e9;
  for (int i = 0; i < 48; i++) {
    if (i >= palN) break;
    vec3 e = c - pal[i];
    float d = dot(e * e, vec3(2.0, 4.0, 3.0));
    if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = pal[i]; }
    else if (d < d2) { d2 = d; c2 = pal[i]; }
  }
  vec3 s = c2 - c1;
  float k = clamp(dot(c - c1, s) / max(1e-5, dot(s, s)), 0.0, 1.0);
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  float th = (B4[q.x + q.y * 4] + 0.5) / 16.0;
  // Мёртвая зона: почти совпал с цветом палитры, заливка ровная, шахматка только на переходах.
  gl_FragColor = vec4((k - 0.2) * dither * 1.7 > th ? c2 : c1, 1.0);
}`

const toRGB = (hex) => { const n = parseInt(String(hex).slice(1, 7), 16) || 0; return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255) }

// pixelPass(renderer, palette, { dither, edges }) -> { render(scene, camera), setPalette, dispose } или null.
export function pixelPass(renderer, palette, o = {}) {
  const ext = renderer.extensions
  if (!ext || !(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'))) return null
  const size = new THREE.Vector2()
  const depth = new THREE.DepthTexture(1, 1)
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, depthTexture: depth, colorSpace: THREE.SRGBColorSpace })
  rt.isXRRenderTarget = true
  const post = o.post || null
  const pal = Array.from({ length: 48 }, () => new THREE.Vector3())
  const uniforms = {
    tColor: { value: rt.texture }, tDepth: { value: depth }, res: { value: new THREE.Vector2(1, 1) },
    near: { value: 0.1 }, far: { value: 100 }, pal: { value: pal }, palN: { value: 0 },
    dither: { value: o.dither === undefined ? 1 : o.dither }, edges: { value: o.edges === false ? 0 : 1 },
    tBloom: { value: null }, uBloom: { value: 0 }, ...gradeUniforms(),
  }
  // Палитра сеттинга (до 32) и ступени цветов персонажей игры (addColors), всего до 48.
  let base = [], extra = []
  const setPalette = (list) => {
    base = (list || []).slice(0, 32)
    const l = base.concat(extra).slice(0, 48)
    l.forEach((h, i) => pal[i].copy(toRGB(h)))
    uniforms.palN.value = l.length
  }
  const addColors = (list) => {
    const fresh = (list || []).filter((h) => typeof h === 'string' && !base.includes(h) && !extra.includes(h))
    if (!fresh.length || base.length + extra.length >= 48) return
    extra = extra.concat(fresh)
    setPalette(base)
  }
  setPalette(palette)
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG(), depthTest: false, depthWrite: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const scene2 = new THREE.Scene()
  scene2.add(quad)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return {
    target: rt,
    uniforms,
    setPalette,
    addColors,
    render(scene, camera) {
      renderer.getDrawingBufferSize(size)
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y)
      uniforms.res.value.copy(size)
      uniforms.near.value = camera.near
      uniforms.far.value = camera.far
      const prev = renderer.getRenderTarget()
      renderer.setRenderTarget(rt)
      renderer.render(scene, camera)
      if (post) {
        post.info.passes = 2 // сцена и палитра; свечение добавит своё
        applyGrade(uniforms, post.params)
        const b = post.active !== false && post.params.bloom > 0.001
        uniforms.tBloom.value = b ? post.bloomFrom(rt.texture, size.x, size.y) : rt.texture
        uniforms.uBloom.value = b ? post.bloomK() : 0
      }
      renderer.setRenderTarget(prev)
      renderer.render(scene2, cam)
    },
    dispose() { rt.dispose(); depth.dispose(); mat.dispose(); quad.geometry.dispose() },
  }
}
