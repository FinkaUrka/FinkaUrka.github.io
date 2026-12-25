/*
 * look3d-bounce.js: отражённый свет солнца (один отскок) для look3d-atmos.js, ступень high.
 *
 * 1. Сцена глазами солнца (та же рамка, что у карты теней) в цель 64x64: цвет освещённых мест и глубина.
 * 2. Сетка проб NX x NY x NZ вокруг рамки: каждая проба собирает свет с 256 освещённых точек (цвет, нормаль, расстояние)
 *    и хранит цвет и главное направление. Пробы лежат листами по высоте в одной текстуре.
 * 3. Проход по экрану: точка и нормаль из глубины, свет пробы делится на свет, который там уже есть. Получается множитель:
 *    тень рядом с красным ковром на солнце розовеет, освещённое место почти не меняется. Цвет материала знать не нужно.
 * Шаги 1 и 2 раз в EVERY кадров, новый свет подмешивается плавно. Стены отскоку не мешают (пробы без заслонов), поэтому
 * сила умеренная, а свет идёт только от лицевой стороны освещённого места.
 */
import * as THREE from 'three'
import { HAND_DEPTH } from './look3d-post.js'

const NX = 16, NY = 6, NZ = 16, RSM = 64, EVERY = 6
const VERT = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

// Лист пробы: по X страницы высоты, по Y сетка z; верхняя половина текстуры — направления.
const PROBES = `uniform sampler2D tCol; uniform sampler2D tDep; uniform mat4 uInv; uniform vec3 uMin; uniform vec3 uSize; uniform float uCell;
uniform sampler2D tPrev; uniform float uMix; varying vec2 vUv;
vec3 at(vec2 uv) { vec4 w = uInv * vec4(uv * 2.0 - 1.0, textureLod(tDep, uv, 0.0).x * 2.0 - 1.0, 1.0); return w.xyz / w.w; }
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  bool dirs = px.y >= ${NZ}; int iz = dirs ? px.y - ${NZ} : px.y, iy = px.x / ${NX}, ix = px.x - iy * ${NX};
  vec3 P = uMin + (vec3(float(ix), float(iy), float(iz)) + 0.5) / vec3(${NX}.0, ${NY}.0, ${NZ}.0) * uSize;
  vec3 sum = vec3(0.0), dir = vec3(0.0);
  const float px1 = 1.0 / ${RSM}.0;
  for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) {
    vec2 uv = (vec2(float(x), float(y)) + 0.5) / 16.0;
    float d = textureLod(tDep, uv, 0.0).x;
    if (d > 0.9995) continue;
    // На краю предмета соседи лежат на другой глубине: нормаль там ложная, точка пропускается.
    vec3 Q = at(uv), qx = at(uv + vec2(px1, 0.0)) - Q, qy = at(uv + vec2(0.0, px1)) - Q, n = cross(qx, qy);
    if (max(dot(qx, qx), dot(qy, qy)) > uCell * 0.5) continue;
    float nl = length(n);
    if (nl < 1e-6) continue;
    n /= nl;
    vec3 v = P - Q; float r2 = dot(v, v), r = sqrt(r2);
    float w = max(dot(n, v) / max(r, 1e-3), 0.0) * uCell / (r2 + uCell) * smoothstep(0.2, 1.6, r);
    vec3 c = textureLod(tCol, uv, 2.0).rgb; c *= c;
    sum += c * w; dir -= v / max(r, 1e-3) * w * dot(c, vec3(0.3, 0.6, 0.1));
  }
  vec4 now = dirs ? vec4(dir / max(dot(sum, vec3(0.3, 0.6, 0.1)), 1e-4), 1.0) : vec4(sum * 0.3183, 1.0);
  gl_FragColor = mix(texture2D(tPrev, vUv), now, uMix);
}`

const APPLY = `uniform sampler2D tDepth; uniform sampler2D tProbe; uniform mat4 uInv; uniform vec3 uCam; uniform vec2 texel; uniform vec3 uMin; uniform vec3 uSize;
uniform vec3 uSunDir; uniform float uSunK; uniform vec3 uAmb; uniform sampler2D tShadow; uniform mat4 uShadowM;
varying vec2 vUv;
#include <packing>
vec3 wp(vec2 uv) { vec4 w = uInv * vec4(uv * 2.0 - 1.0, textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0, 1.0); return w.xyz / w.w; }
vec4 page(vec3 g, float iy, float off) {
  vec2 q = vec2(clamp(g.x, 0.5, ${NX}.0 - 0.5) + iy * ${NX}.0, clamp(g.z, 0.5, ${NZ}.0 - 0.5) + off);
  return textureLod(tProbe, q / vec2(${NX * NY}.0, ${NZ * 2}.0), 0.0);
}
void main() {
  float d = textureLod(tDepth, vUv, 0.0).x;
  if (d > 0.9999 || d < ${HAND_DEPTH.toFixed(4)}) { gl_FragColor = vec4(0.0); return; }
  vec3 P = wp(vUv), r = wp(vUv + vec2(texel.x, 0.0)) - P, l = P - wp(vUv - vec2(texel.x, 0.0)), u = wp(vUv + vec2(0.0, texel.y)) - P, b = P - wp(vUv - vec2(0.0, texel.y));
  vec3 N = normalize(cross(dot(r, r) < dot(l, l) ? r : l, dot(u, u) < dot(b, b) ? u : b));
  vec3 g = (P + N * 0.35 - uMin) / uSize;
  vec3 e = min(g, 1.0 - g);
  float edge = smoothstep(0.0, 0.12, min(e.x, e.z)) * smoothstep(-0.15, 0.0, e.y);
  if (edge <= 0.0) { gl_FragColor = vec4(0.0); return; }
  g *= vec3(${NX}.0, ${NY}.0, ${NZ}.0);
  float gy = clamp(g.y - 0.5, 0.0, ${NY - 1}.0), y0 = floor(gy), y1 = min(y0 + 1.0, ${NY - 1}.0), ty = gy - y0;
  vec3 E = mix(page(g, y0, 0.0).rgb, page(g, y1, 0.0).rgb, ty), D = mix(page(g, y0, ${NZ}.0).xyz, page(g, y1, ${NZ}.0).xyz, ty);
  E *= max(0.35 + 0.65 * dot(N, D), 0.0);
  // Сколько света тут уже есть: небо и солнце, если точка не в тени.
  vec4 s = uShadowM * vec4(P + N * 0.06, 1.0); vec3 q = s.xyz / s.w;
  float lit = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? step(q.z - 0.003, unpackRGBAToDepth(textureLod(tShadow, q.xy, 0.0))) : 1.0;
  vec3 have = uAmb + uSunK * lit * max(dot(N, uSunDir), 0.0);
  gl_FragColor = vec4(min(E / have, vec3(2.5)) * edge, 1.0);
}`

export function makeBounce(L, o = {}) {
  const { renderer, scene } = L
  const half = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const rsm = new THREE.WebGLRenderTarget(RSM, RSM, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter, depthTexture: new THREE.DepthTexture(RSM, RSM) })
  rsm.texture.internalFormat = 'RGBA8'; rsm.isXRRenderTarget = true
  let pa = half(NX * NY, NZ * 2), pb = half(NX * NY, NZ * 2), out = half(1, 1)
  const cam = new THREE.OrthographicCamera(); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false
  const box = { min: new THREE.Vector3(), size: new THREE.Vector3(32, 12, 32) }, mid = new THREE.Vector3(Infinity, 0, 0), m4 = new THREE.Matrix4(), v = new THREE.Vector3()
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false })
  const pm = mat(PROBES, { tCol: { value: rsm.texture }, tDep: { value: rsm.depthTexture }, uInv: { value: new THREE.Matrix4() }, uMin: { value: box.min }, uSize: { value: box.size }, uCell: { value: 4 }, tPrev: { value: null }, uMix: { value: 1 } })
  const am = mat(APPLY, { tDepth: { value: null }, tProbe: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, texel: { value: new THREE.Vector2() }, uMin: { value: box.min }, uSize: { value: box.size }, uSunDir: { value: new THREE.Vector3() }, uSunK: { value: 1 }, uAmb: { value: new THREE.Vector3(1, 1, 1) }, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() } })
  let frame = 0
  // Цвет сцены глазами солнца: без тумана (камера солнца в 40 м) и без пересчёта теней.
  function sunView(sun) {
    const sc = sun.shadow.camera
    cam.matrixWorld.copy(sc.matrixWorld); cam.matrixWorldInverse.copy(sc.matrixWorldInverse)
    cam.projectionMatrix.copy(sc.projectionMatrix); cam.projectionMatrixInverse.copy(sc.projectionMatrixInverse)
    const f = scene.fog, keep = f && [f.near, f.far, f.density]
    if (f) { if (f.isFogExp2) f.density = 0; else { f.near = 1e6; f.far = 2e6 } }
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false
    renderer.setRenderTarget(rsm)
    renderer.render(scene, cam)
    renderer.setRenderTarget(prev)
    renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need
    if (f) { if (f.isFogExp2) f.density = keep[2]; else { f.near = keep[0]; f.far = keep[1] } }
  }
  return {
    render(main, inv, eye, pass) {
      const sun = L.sun, map = sun && sun.castShadow && renderer.shadowMap.enabled && renderer.shadowMap.type !== THREE.VSMShadowMap && sun.shadow.map
      if (!map) return null
      const sc = sun.shadow.camera, w = sc.right - sc.left
      if (frame++ % EVERY === 0) {
        sunView(sun)
        // Сетка проб стоит на шаге своей клетки: уехала за героем — свет считается заново без смешивания.
        const cell = w / NX, t = sun.target.position
        v.set(Math.round(t.x / cell) * cell, t.y, Math.round(t.z / cell) * cell)
        const moved = v.distanceToSquared(mid) > 1e-6
        mid.copy(v)
        box.size.set(w, o.height || 12, w); box.min.set(v.x - w / 2, v.y - 1, v.z - w / 2)
        pm.uniforms.uInv.value.copy(cam.projectionMatrixInverse).premultiply(cam.matrixWorld)
        pm.uniforms.uCell.value = (w / 16) * ((sc.top - sc.bottom) / 16)
        pm.uniforms.tPrev.value = pa.texture
        pm.uniforms.uMix.value = moved ? 1 : 0.3
        pass(pm, pb)
        const x = pa; pa = pb; pb = x
      }
      const hw = Math.max(1, Math.round(main.width / 2)), hh = Math.max(1, Math.round(main.height / 2)), u = am.uniforms
      if (out.width !== hw || out.height !== hh) out.setSize(hw, hh)
      u.tDepth.value = main.depthTexture; u.tProbe.value = pa.texture
      u.uInv.value.copy(inv); u.uCam.value.copy(eye); u.texel.value.set(1 / main.width, 1 / main.height)
      u.uSunDir.value.subVectors(sun.position, sun.target.position).normalize()
      u.tShadow.value = map.texture; u.uShadowM.value.copy(sun.shadow.matrix)
      // Доли неба и солнца: свет пробы мерян в долях солнца (белое на солнце = 1).
      const hemi = o.hemi, k = Math.max(0.2, sun.intensity)
      u.uSunK.value = 1
      const a = hemi ? Math.max(0.06, (hemi.intensity * 0.5) / k) : 0.25
      u.uAmb.value.set(a, a, a)
      pass(am, out)
      return out.texture
    },
    dispose() { for (const t of [rsm, pa, pb, out]) t.dispose(); pm.dispose(); am.dispose() },
  }
}

export default makeBounce
