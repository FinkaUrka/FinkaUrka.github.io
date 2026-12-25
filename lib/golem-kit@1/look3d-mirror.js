/*
 * look3d-mirror.js: настоящее отражение на горизонтальной плоскости (мокрый пол с лужами, спокойная вода look3d-water.js).
 * Зовут через atmos: A.wet({ y: 0, puddles: 0.6 }). Материал пола не трогается: поверх кладётся прозрачный слой, который
 * темнит мокрое и прибавляет отражение по френелю (сильнее под острым углом).
 *
 *   y высота пола; puddles 0..1 доля пола под лужами (1: залито всё); area сторона квадрата, at его середина
 *   (без area и at слой едет за камерой: мокро везде, к краю в 40 м сходит на нет);
 *   strength сила отражения; dark потемнение мокрого; ripple рябь; rain 0..1 круги от капель; blur размытость 0..1;
 *   color цвет воды (hex) — тонкий подкрас; seed рисунок луж; hide список предметов, которых в отражении нет.
 *   water: true — отражение в воде набора (L.road({ bridge }), море), слой не нужен.
 *
 * Сцена рисуется второй раз зеркальной камерой: high половина разрешения каждый кадр, mid треть через кадр, low без
 * второго прохода (мокрое блестит цветом неба). Тени во втором проходе те же, заново не считаются.
 */
import * as THREE from 'three'

export const MIRROR_TIERS = { high: { scale: 2, every: 1, samples: 4 }, mid: { scale: 3, every: 2, samples: 0 }, low: null }

const VERT = `uniform mat4 uTexM; varying vec4 vM; varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vM = uTexM * w; gl_Position = projectionMatrix * viewMatrix * w; }`
const FRAG = `uniform sampler2D tMirror; uniform float uHas; uniform vec3 uSkyLo; uniform vec3 uSkyHi; uniform vec3 uTint;
uniform float uPud; uniform float uK; uniform float uDark; uniform float uRip; uniform float uRain; uniform float uBlur; uniform float uTime; uniform float uSeed; uniform vec3 uFogP; uniform vec2 uHalf; uniform vec2 uMid; uniform float uEdge;
varying vec4 vM; varying vec3 vW;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
// Круги от капель: в клетке 0.7 м капля раз в период, наклон воды кольцом.
vec2 drops(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p / 0.7 + float(k) * 7.3, c = floor(q), f = fract(q) - 0.5;
    float r = h1(c + 3.0), ph = fract(t * 0.9 + r), on = step(h1(c + floor(t * 0.9 + r)), uRain);
    vec2 o = (vec2(h1(c + 11.0), h1(c + 17.0)) - 0.5) * 0.5, v = f - o;
    float l = length(v), ring = exp(-pow((l - ph * 0.42) * 26.0, 2.0)) * (1.0 - ph);
    g += v / max(l, 1e-3) * ring * on;
  }
  return g;
}
void main() {
  vec2 p = vW.xz, e = uHalf - abs(p - uMid);
  // Маска луж: низины крупного шума с рваным краем; вокруг лужи мокрая кайма.
  float n = ns(p * 0.32 + uSeed) * 0.62 + ns(p * 0.9 - uSeed) * 0.28 + ns(p * 3.1 + uSeed) * 0.1;
  float lim = mix(0.12, 0.9, uPud);
  float pud = uPud > 0.995 ? 1.0 : smoothstep(lim, lim - 0.05, n), damp = uPud > 0.995 ? 1.0 : smoothstep(lim + 0.16, lim - 0.02, n);
  float edge = smoothstep(0.0, uEdge, min(e.x, e.y));
  if (damp * edge < 0.004) discard;
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
  float near = 1.0 - smoothstep(8.0, 40.0, dist);
  vec2 g = (vec2(ns(p * 2.3 + uTime * 0.35), ns(p * 2.3 - uTime * 0.31 + 9.0)) - 0.5) * 0.03 * uRip;
  if (uRain > 0.0) g += drops(p, uTime) * 0.09 * near;
  // Вне лужи пол шершавый: отражение размыто и слабее.
  float rough = clamp(uBlur + (1.0 - pud) * 0.75, 0.0, 1.0);
  float fr = 1.0 - clamp(V.y, 0.0, 1.0); fr = 0.06 + 0.94 * pow(fr, 4.0);
  float k = clamp(fr * uK, 0.0, 0.95) * mix(0.28, 1.0, pud) * damp * edge;
  vec3 sky = mix(uSkyLo, uSkyHi, clamp(V.y * 1.4, 0.0, 1.0)), ref = sky;
  if (uHas > 0.5) {
    vec2 uv = vM.xy / vM.w + vec2(0.45, 1.0) * g * (0.3 + 1.0 / (1.0 + dist * 0.25));
    float lod = rough * 4.5;
    // Вертикальное вытягивание у шершавого пола, как у мокрого асфальта: три выборки вниз по экрану.
    ref = textureLod(tMirror, uv, lod).rgb;
    if (rough > 0.05) { vec2 s = vec2(0.0, 0.018 * rough); ref = (ref * 2.0 + textureLod(tMirror, uv + s, lod).rgb + textureLod(tMirror, uv - s, lod).rgb) * 0.25; }
  }
  ref = mix(ref, ref * uTint, 0.6);
  float tr = (1.0 - k) * (1.0 - uDark * damp * edge * mix(0.55, 1.0, pud));
  // Туман: вдали слоя не видно.
  float fog = uFogP.z > 0.0 ? 1.0 - exp(-uFogP.z * uFogP.z * dist * dist) : smoothstep(uFogP.x, uFogP.y, dist);
  gl_FragColor = vec4(ref * k * (1.0 - fog), mix(tr, 1.0, fog));
}`

const raw = (c) => { const t = (c && c.isColor ? c.clone() : new THREE.Color(c || '#8fa6b8')).convertLinearToSRGB(); return new THREE.Vector3(t.r, t.g, t.b) }

// mirrorCamera(cam, y, out): камера, отражённая в плоскости y, с ближней плоскостью по воде (под водой ничего не рисуется).
const R0 = new THREE.Matrix4(), PL = new THREE.Plane(), V4 = new THREE.Vector4(), Q = new THREE.Vector4()
export function mirrorCamera(cam, y, out) {
  // Отражение мира по y: M = Refl(y) * camWorld; левая тройка осей исправляется переворотом X камеры и картинки.
  R0.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1)
  out.matrixWorld.multiplyMatrices(R0, cam.matrixWorld)
  const e = out.matrixWorld.elements
  e[0] = -e[0]; e[1] = -e[1]; e[2] = -e[2]
  out.matrixWorldInverse.copy(out.matrixWorld).invert()
  out.projectionMatrix.copy(cam.projectionMatrix)
  out.near = cam.near; out.far = cam.far
  // Косая ближняя плоскость (Ленгиель), как в Reflector three.js.
  // Чуть ниже пола: сдвинутая рябью выборка у стены попадает на стену, а не в небо под ней.
  PL.setComponents(0, 1, 0, -(y - 0.15)).applyMatrix4(out.matrixWorldInverse)
  V4.set(PL.normal.x, PL.normal.y, PL.normal.z, PL.constant)
  const p = out.projectionMatrix.elements
  Q.set((Math.sign(V4.x) + p[8]) / p[0], (Math.sign(V4.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
  V4.multiplyScalar(2 / V4.dot(Q))
  p[2] = V4.x; p[6] = V4.y; p[10] = V4.z + 1 - 0.003; p[14] = V4.w
  out.projectionMatrixInverse.copy(out.projectionMatrix).invert()
  return out
}

// Сдвиг слоя по глубине. Полотно дорог у движков сдвинуто само (до -3, genre-world-scene.js): слой берёт чуть больше, иначе
// лужа рвётся поперёк дороги. Где таких дорог нет, сдвиг малый: с большим лужа залезала на ковёр и порог.
export function depthShift(scene) {
  let f = -1, u = -1
  scene.traverse((m) => {
    if (!m.isMesh || !m.receiveShadow) return
    for (const k of [].concat(m.material)) if (k && k.polygonOffset && k.depthWrite && !k.isMeshBasicMaterial) { f = Math.min(f, k.polygonOffsetFactor - 0.4); u = Math.min(u, k.polygonOffsetUnits - 1) }
  })
  return { polygonOffsetFactor: f, polygonOffsetUnits: u }
}

export function makeWet(L, o = {}) {
  const { renderer, scene } = L
  const water = o.water && L.waterSurface && L.waterSurface.mirror ? L.waterSurface : null
  const y = o.y !== undefined ? o.y : water ? water.mesh.position.y : 0
  const follow = !o.area && !o.at
  const area = o.area || (follow ? 80 : 60), mid = o.at || [0, 0]
  const cam = new THREE.PerspectiveCamera()
  cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false
  const texM = new THREE.Matrix4(), size = new THREE.Vector2()
  let rt = null, T = null, frame = 0
  const sky = L.palette ? L.palette.sky : '#8fa6b8'
  const num = (v, d) => (v === undefined ? d : +v)
  const un = {
    uTexM: { value: texM }, tMirror: { value: null }, uHas: { value: 0 }, uSkyLo: { value: raw(scene.fog ? scene.fog.color : sky) }, uSkyHi: { value: raw(sky) }, uTint: { value: raw(o.color || '#ffffff') },
    uPud: { value: num(o.puddles, 0.55) }, uK: { value: num(o.strength, 1) }, uDark: { value: num(o.dark, 0.35) }, uRip: { value: num(o.ripple, 0.5) }, uRain: { value: num(o.rain, 0) }, uBlur: { value: num(o.blur, 0) },
    uTime: { value: 0 }, uSeed: { value: ((o.seed || 1) * 7.13) % 97 }, uFogP: { value: new THREE.Vector3(1e5, 1e6, 0) }, uHalf: { value: new THREE.Vector2(area / 2, area / 2) }, uMid: { value: new THREE.Vector2(mid[0], mid[1]) }, uEdge: { value: follow ? 14 : 0.4 },
  }
  let mesh = null
  if (!water) {
    const m = new THREE.ShaderMaterial({
      uniforms: un, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, ...depthShift(scene),
      // Цвет: отражение + пол * прозрачность; альфу цели (вес свечения и затенения look3d-post.js) не менять.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    })
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(area, area).rotateX(-Math.PI / 2), m)
    mesh.position.set(mid[0], y + 0.01, mid[1])
    mesh.renderOrder = -1
    mesh.userData.hull = true; mesh.userData.noReveal = true; mesh.userData.realSkip = true
    scene.add(mesh)
  }
  function target(w, h) {
    if (rt && rt.width === w && rt.height === h) return
    if (rt) rt.dispose()
    rt = new THREE.WebGLRenderTarget(w, h, { samples: T.samples, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    rt.texture.internalFormat = 'RGBA8'
    // Цвета экрана, как в основной цели look3d-post.js.
    rt.isXRRenderTarget = true
    un.tMirror.value = rt.texture
  }
  function place(main) {
    if (!follow || !mesh) return
    const e = main.matrixWorld.elements
    mesh.position.x = e[12]; mesh.position.z = e[14]; un.uMid.value.set(e[12], e[14])
  }
  // На low постобработки нет и render() не зовут: слой сам замечает смену ступени, едет за камерой и живёт по часам.
  if (mesh) {
    mesh.frustumCulled = false
    mesh.onBeforeRender = (r, s, c) => {
      if (api.sync) api.sync()
      if (T) return
      place(c); mesh.updateMatrixWorld()
      un.uTime.value = (performance.now() / 1000) % 3600
    }
  }
  const api = {
    mesh, uniforms: un, sync: null,
    get on() { return un.uHas.value > 0.5 },
    set(q = {}) { const K = { puddles: 'uPud', strength: 'uK', dark: 'uDark', ripple: 'uRip', rain: 'uRain', blur: 'uBlur' }; for (const k of Object.keys(K)) if (q[k] !== undefined) un[K[k]].value = +q[k]; return api },
    tier(q) { const n = MIRROR_TIERS[q] || null; if (n !== T && rt) { rt.dispose(); rt = null } T = n; un.uHas.value = 0; if (water) water.mirror(null); return api },
    render(sc, main, time) {
      un.uTime.value = time
      const f = sc.fog
      if (f) { un.uFogP.value.set(f.near || 0, f.far || 1, f.isFogExp2 ? f.density : 0); un.uSkyLo.value.copy(raw(f.color)) }
      main.updateMatrixWorld()
      place(main)
      if (!T || (mesh && !mesh.visible)) return
      // Камера под плоскостью или слой выключен: отражать нечего.
      if (main.matrixWorld.elements[13] <= y + 0.02) { un.uHas.value = 0; return }
      if (un.uHas.value > 0.5 && frame++ % T.every) return
      renderer.getDrawingBufferSize(size)
      target(Math.max(1, Math.round(size.x / T.scale)), Math.max(1, Math.round(size.y / T.scale)))
      mirrorCamera(main, y, cam)
      texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      const hidden = [mesh, water && water.mesh, ...(o.hide || [])].filter((m) => m && m.visible)
      for (const m of hidden) m.visible = false
      const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(rt)
      renderer.render(sc, cam)
      renderer.setRenderTarget(prev)
      renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need
      for (const m of hidden) m.visible = true
      un.uHas.value = 1
      if (water) water.mirror(rt.texture, texM, un.uK.value)
    },
    dispose() { if (rt) rt.dispose(); if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose() } if (water) water.mirror(null) },
  }
  return api
}

export default makeWet
