/*
 * look3d-sky.js: небо look3d.js одним шейдером на сфере вокруг камеры.
 *
 * - Градиент сеттинга (зенит, горизонт, низ), ореол солнца, ретро-солнце полосами, планета.
 * - Диск солнца с мягким ореолом с той же стороны, откуда светит солнце сцены, но всегда впереди
 *   (-z) и в кадре игровой камеры: не дальше maxAz от направления вперёд и не выше maxEl. Как на
 *   концепте: солнце в углу кадра, а лица к камере освещены (свет сбоку и сзади). Low-poly:
 *   многоугольник, воксели: квадрат.
 * - Облака в шейдере: каждое из 4 шаров с плоским низом у основания, освещены со стороны солнца.
 *   Low-poly: грани, воксели: квадраты, мультяшный и аниме: две-три ступени, пиксель: ступени
 *   (сетку даёт его проход). Плывут медленно. Число облаков по ступени качества (SKY_TIERS).
 * Небо рисуется последним из непрозрачного (renderOrder 1000, глубина на дальней плоскости):
 * шейдер считает только пиксели, где не легло ничего другого. L.sky (панорама) заменяет материал
 * и возвращает небо в начало кадра (look3d-gltf.js).
 */
import { rng, mix } from './look3d-base.js'

// Облака по ступени: high 7, mid 6, low 4 (шейдер считает только пиксели неба, проверка облака
// по описанной окружности, внутри 4 шара); soft: программный WebGL бота, облаков нет совсем
// (их код вырезан из шейдера: эмулятор считает и выключенные ветки).
export const SKY_TIERS = { high: { clouds: 7 }, mid: { clouds: 6 }, low: { clouds: 4 }, soft: { clouds: 0 } }
// Вид солнца и облаков по стилю: sides углов у диска (0 круг), facet грани облаков, box квадратные
// облака, bands ступени света облаков (0 плавно).
export const SKY_STYLE = {
  toon: { sides: 0, bands: 3 }, lowpoly: { sides: 8, facet: 1 }, voxel: { sides: 4, box: 1, bands: 3 },
  minimal: { sides: 0 }, pixel: { sides: 0, bands: 2 }, anime: { sides: 0, bands: 2 }, clay: { sides: 0 }, neon: { sides: 0 },
}
const MAX_CLOUDS = 7
const deg = Math.PI / 180

// skyOf(look, light, tier) -> { sun: { size, halo, sides } | null, clouds, facet, box, bands }.
// Диск: днём на земле (не ночь, не под водой, не ретро-солнце). Облака: у сеттингов с look.clouds.
export function skyOf(look, light = {}, tier = 'high') {
  const st = SKY_STYLE[look.style] || SKY_STYLE.toon
  const day = !look.night && look.setting !== 'underwater' && !look.sunDisc
  // Диск: днём; в программном WebGL бота (soft) вместо него прежний ореол (дешевле).
  const sun = day && light.sunDisc !== false && tier !== 'soft' ? { size: (light.sunSize || 2.3) * deg, halo: light.sunHalo === undefined ? 1 : light.sunHalo, sides: st.sides || 0 } : null
  const t = SKY_TIERS[tier] || SKY_TIERS.mid
  return { sun, clouds: look.clouds && light.clouds !== false ? Math.min(MAX_CLOUDS, t.clouds) : 0, facet: !!st.facet, box: !!st.box, bands: st.bands || 0 }
}

// Направление диска: впереди (-z), со стороны света (знак x), азимут не дальше maxAz от «вперёд»,
// высота не больше maxEl. Свет сзади-справа даёт диск впереди-справа.
export function sunDiscDir(dir, maxEl = 11, maxAz = 34) {
  const [x, y, z] = dir
  const az = Math.min(Math.atan2(Math.abs(x), Math.abs(z) || 1e-6), maxAz * deg) * (x < 0 ? -1 : 1)
  const el = Math.min(Math.asin(Math.max(-1, Math.min(1, y))), maxEl * deg)
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]
}

// Облака: n штук по кругу (больше впереди, -z), основание на высоте 3..12 градусов; каждое из 4
// шаров. Отдаёт clouds [az, el центра, радиус охвата, высота основания] и puffs [az, el, r, 0]
// по 4 на облако (углы в радианах, az 0 впереди, плюс вправо). sun [az, el]: облако не на диске.
export function cloudLayout(n, seed = 7, sun = null) {
  const r = rng(seed)
  const clouds = new Float32Array(MAX_CLOUDS * 4), puffs = new Float32Array(MAX_CLOUDS * 16)
  for (let i = 0; i < n; i++) {
    // Впереди веером через раз слева и справа, последние позади.
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2)
    let az = i < 6 ? side * (14 + k * 26 + r() * 14) * deg : (150 + r() * 60) * deg
    const w = (7 + r() * 7 - k * 0.8) * deg, base = (3 + r() * 7 + (w / deg > 11 ? 2 : 0)) * deg
    if (sun && Math.abs(az - sun[0]) < w + 5 * deg && Math.abs(base - sun[1]) < w) az += (az > sun[0] ? 1 : -1) * (w + 6 * deg)
    const ps = [[0, 0.3, 0.55], [-0.36, 0.22, 0.42], [0.36, 0.2, 0.45], [0.1, 0.5, 0.32]]
    let top = 0
    ps.forEach(([dx, dy, rr], j) => {
      const pr = w * rr * (0.85 + r() * 0.3)
      const pa = az + w * dx * (0.85 + r() * 0.3), pe = base + w * dy
      puffs.set([pa, pe, pr, 0], (i * 4 + j) * 4)
      top = Math.max(top, pe + pr)
    })
    clouds.set([az, (base + top) / 2, w * 1.15 + (top - base) / 2, base], i * 4)
  }
  return { clouds, puffs }
}

const SKY_VERT = `varying vec3 vDir;
void main() { vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`

const SKY_FRAG = `#define PI 3.14159265
uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunCol; uniform vec3 sunDir; uniform float disc; uniform float haze;
uniform float planet; uniform vec3 planetCol; uniform vec3 ringCol; uniform float skyGlow;
uniform vec3 sunDisc; uniform vec3 sunCore; uniform vec3 discDir;
uniform vec4 uCloud[${MAX_CLOUDS}]; uniform vec4 uPuff[${MAX_CLOUDS * 4}]; uniform int uNC; uniform float uDrift;
uniform vec3 cloudLit; uniform vec3 cloudDark; uniform vec3 cloudSun;
varying vec3 vDir;
float wrapA(float a) { return mod(a + PI, 2.0 * PI) - PI; }
void main() {
  vec3 d = normalize(vDir), sd = normalize(sunDir);
  float h = d.y;
  // Размер пикселя в радианах: сглаживание края диска и облаков (вне ветвлений).
  float px = max(length(fwidth(d)), 1e-5);
  vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h * 2.2, 0.0, 1.0), 0.7)) : mix(mid, bottom, clamp(-h * 5.0, 0.0, 1.0));
  float s = max(dot(d, sd), 0.0), glow = skyGlow;
#ifdef SUN_DISC
  {
    // Диск и ореол: ядро светлее, вокруг тёплое свечение двумя спадами (узкий и широкий).
    vec3 dd = normalize(discDir);
    float cs = dot(d, dd);
    // Дальше 40 градусов от диска ореол меньше 1 %: там не считаем (плавно гаснет к краю).
    if (cs > 0.75) {
      vec3 su = normalize(cross(dd, vec3(0.0, 1.0, 0.0))), sv = cross(su, dd);
      vec2 q = vec2(dot(d, su), dot(d, sv));
      float r = length(q);
      if (sunDisc.z > 2.5) { float seg = 2.0 * PI / sunDisc.z; r *= cos(mod(atan(q.y, q.x) + seg * 0.5, seg) - seg * 0.5); }
      c += sunCol * (exp(-r / (sunDisc.x * 1.3)) * 0.5 + exp(-r / (sunDisc.x * 5.5)) * 0.2 + pow(cs, 6.0) * 0.08 * haze) * sunDisc.y * smoothstep(0.75, 0.82, cs);
      float k = clamp((sunDisc.x - r) / px + 0.5, 0.0, 1.0);
      c = mix(c, sunCore, k);
      glow = mix(glow, 1.0, k);
    }
  }
#else
  c += sunCol * (pow(s, 12.0) * 0.28 * haze + pow(s, 900.0) * 0.9 * (1.0 - disc));
#endif
  if (disc > 0.5) {
    float a = acos(clamp(dot(d, sd), -1.0, 1.0)), r = 0.2;
    if (a < r) {
      float y = clamp((d.y - (sd.y - r)) / (2.0 * r), 0.0, 1.0);
      vec3 sc = mix(vec3(1.0, 0.25, 0.55), vec3(1.0, 0.9, 0.35), y);
      if (y > 0.55 || fract(y * 9.0) > 0.42) c = sc;
    }
    c += vec3(1.0, 0.4, 0.6) * pow(s, 6.0) * 0.25;
  }
#if CLOUDS > 0
  if (uNC > 0 && h > -0.01 && h < 0.66) {
    // Облака: шар впереди всех (наибольшая высота сферы) даёт нормаль, плоский низ у основания.
    float el = asin(h), az = atan(d.x, -d.z) - uDrift, ce = cos(el);
    float best = -1.0, sdist = 1e9, base = 0.0, rot = 0.0;
    vec3 n = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < CLOUDS; i++) {
      if (i >= uNC) break;
      vec4 cl = uCloud[i];
      float dx = wrapA(az - cl.x) * ce, dy = el - cl.y;
      if (dx * dx + dy * dy > cl.z * cl.z) continue;
      for (int j = 0; j < 4; j++) {
        vec4 p = uPuff[i * 4 + j];
        vec2 o = vec2(wrapA(az - p.x) * ce, (el - p.y) * 1.3);
#ifdef CLOUD_BOX
        float l = max(abs(o.x), abs(o.y));
#else
        float l = length(o);
#endif
        sdist = min(sdist, max(l - p.z, cl.w - el));
        if (l < p.z && el > cl.w) {
          float hz = sqrt(1.0 - (l * l) / (p.z * p.z));
          if (hz * p.z > best) { best = hz * p.z; n = vec3(o / p.z, hz); base = cl.w; rot = float(i * 4 + j) * 2.39; }
        }
      }
    }
    float a = clamp(0.5 - sdist / px, 0.0, 1.0);
    if (a > 0.0) {
#ifdef CLOUD_FACET
      // Low-poly: нормаль шара округляется до грани (6 секторов, 3 пояса), сектора свои у шара.
      float ang = atan(n.y, n.x) + rot, seg = 2.0 * PI / 6.0;
      ang = (floor(ang / seg) + 0.5) * seg - rot;
      float t = n.z > 0.8 ? 0.93 : n.z > 0.42 ? 0.64 : 0.28, sq = sqrt(1.0 - t * t);
      n = vec3(cos(ang) * sq, sin(ang) * sq, t);
#endif
#ifdef CLOUD_BOX
      n = abs(n.x) > abs(n.y) ? (abs(n.x) > 0.55 ? vec3(sign(n.x) * 0.7, 0.0, 0.7) : vec3(0.0, 0.0, 1.0)) : (abs(n.y) > 0.55 ? vec3(0.0, sign(n.y) * 0.7, 0.7) : vec3(0.0, 0.0, 1.0));
#endif
      float lit = clamp(dot(normalize(n), cloudSun) * 0.6 + 0.45, 0.0, 1.0);
      lit *= mix(0.78, 1.0, clamp((el - base) / 0.05, 0.0, 1.0));
#if CLOUD_BANDS > 0
      lit = clamp(floor(lit * float(CLOUD_BANDS) + 0.35) / float(CLOUD_BANDS - 1) * 0.85 + 0.12, 0.0, 1.0);
#endif
      vec3 cc = mix(cloudDark, cloudLit, lit);
      // У горизонта облако тонет в дымке.
      cc = mix(cc, mid, (1.0 - smoothstep(0.0, 0.14, el)) * 0.55);
      c = mix(c, cc, a);
      glow = mix(glow, 0.5, a);
    }
  }
#endif
  if (planet > 0.5) {
    // Планета: диск с освещённым краем и кольцо, всё в шейдере неба.
    vec3 pd = normalize(vec3(-0.55, 0.42, -1.0)), u = normalize(cross(pd, vec3(0.0, 1.0, 0.0))), v = cross(u, pd);
    vec2 q = vec2(dot(d, u), dot(d, v)) / 0.17;
    float r2 = dot(q, q), front = step(0.0, dot(d, pd));
    vec2 rq = vec2(q.x * 0.94 + q.y * 0.34, (q.y * 0.94 - q.x * 0.34) * 3.2);
    float ring = smoothstep(0.08, 0.0, abs(length(rq) - 1.65)) * front;
    if (ring > 0.0 && (rq.y > 0.0 || r2 > 1.0)) c = mix(c, ringCol, ring * 0.85);
    if (r2 < 1.0 && front > 0.5) {
      vec3 nn = vec3(q, sqrt(1.0 - r2));
      float l = clamp(dot(nn, normalize(vec3(0.6, 0.5, 0.6))), 0.0, 1.0);
      vec3 pc = planetCol * (0.25 + 0.95 * l) + vec3(0.25) * pow(1.0 - nn.z, 3.0);
      pc *= 0.9 + 0.1 * sin(q.y * 14.0 + q.x * 3.0);
      c = pc;
      if (ring > 0.0 && rq.y <= 0.0) c = mix(c, ringCol, ring * 0.85);
    }
  }
  // Альфа неба: вес в свечении постобработки (look3d-post.js), чтобы светлое небо не тонуло в ореоле.
  gl_FragColor = vec4(c, glow);
}`

// makeSky(THREE, look, light, { rawColor, sunDir, lightDir, tier, horizon, soft }) -> { mesh, update(dt), tier(q) }.
// rawColor: цвет как есть (небо пишет цвета экрана без тона). sunDir: ореол и ретро-солнце.
// soft: программный WebGL, ступень soft навсегда (без облаков).
export function makeSky(THREE, look, light, o) {
  const p = look.palette, raw = o.rawColor, hz = o.horizon || p.horizon
  const cfg = skyOf(look, light, o.soft ? 'soft' : o.tier)
  const dd = sunDiscDir(o.lightDir || [-0.5, 0.45, -1], light.sunMaxEl || 11)
  const sunAz = Math.atan2(dd[0], -dd[2]), sunEl = Math.asin(dd[1])
  const lay = cloudLayout(MAX_CLOUDS, o.seed || 7, cfg.sun ? [sunAz, sunEl] : null)
  const vec4s = (arr) => Array.from({ length: arr.length / 4 }, (_, i) => new THREE.Vector4(arr[i * 4], arr[i * 4 + 1], arr[i * 4 + 2], arr[i * 4 + 3]))
  // Свет облаков: сбоку со стороны солнца, сверху, к зрителю (солнце впереди: облака светлее с краю).
  const side = Math.max(-1, Math.min(1, sunAz / (60 * deg)))
  const night = look.night
  // Ночью облака подсвечены горизонтом (город, неон), днём белые с тёплым краем и голубой тенью.
  const lit = night ? mix(p.horizon, '#ffffff', 0.22) : mix('#ffffff', p.sun, 0.25)
  const dark = night ? mix(p.sky, p.horizon, 0.35) : mix(mix(p.sky, '#ffffff', 0.5), '#8fa6c8', 0.25)
  const uniforms = {
    top: { value: raw(p.sky) }, mid: { value: raw(hz) }, bottom: { value: raw(mix(hz, p.ground, 0.45)) },
    sunCol: { value: raw(p.sun) }, sunDir: { value: o.sunDir }, disc: { value: look.sunDisc ? 1 : 0 }, haze: { value: light.haze },
    planet: { value: look.planet ? 1 : 0 }, planetCol: { value: raw(p.scenery) }, ringCol: { value: raw(p.gold) }, skyGlow: { value: light.skyGlow },
    sunDisc: { value: new THREE.Vector3(cfg.sun ? cfg.sun.size : 0, cfg.sun ? cfg.sun.halo : 0, cfg.sun ? cfg.sun.sides : 0) },
    sunCore: { value: raw(mix('#fff8d8', p.sun, 0.35)) }, discDir: { value: new THREE.Vector3(...dd) },
    uCloud: { value: vec4s(lay.clouds) }, uPuff: { value: vec4s(lay.puffs) }, uNC: { value: cfg.clouds }, uDrift: { value: 0 },
    cloudLit: { value: raw(lit) }, cloudDark: { value: raw(dark) }, cloudSun: { value: new THREE.Vector3(side * 0.55, 0.7, 0.45).normalize() },
  }
  const defines = {}
  if (cfg.facet) defines.CLOUD_FACET = 1
  if (cfg.box) defines.CLOUD_BOX = 1
  defines.CLOUD_BANDS = cfg.bands || 0
  // Код диска и облаков только там, где они бывают (облака сеттинга на любой ступени, кроме soft).
  if (cfg.sun) defines.SUN_DISC = 1
  defines.CLOUDS = !o.soft && skyOf(look, light, 'high').clouds > 0 ? MAX_CLOUDS : 0
  const mat = new THREE.ShaderMaterial({ uniforms, defines, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat)
  mesh.frustumCulled = false
  // После всего непрозрачного: дальняя плоскость и проверка глубины, считаются только пиксели неба.
  mesh.renderOrder = 1000
  return {
    mesh,
    config: cfg,
    update(dt) { uniforms.uDrift.value += dt * 0.0035 },
    tier(q) { const c = skyOf(look, light, o.soft ? 'soft' : q); uniforms.uNC.value = c.clouds; return c },
  }
}
