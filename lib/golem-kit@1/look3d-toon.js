/*
 * look3d-toon.js: «мульт, но качественный» для мультяшных стилей look3d (toon, anime, clay; LUT и у lowpoly,
 * voxel, minimal). Свои приёмы и свой код (образец уровня: Summer Afternoon, только идея):
 *   рампа ступенек: свет по таблице, у которой тень с оттенком неба сеттинга (прохладная), свет тёплый,
 *     края ступенек мягкие (узкий переход); MeshToonMaterial берёт из неё цвет, а не серую яркость;
 *   ободок света (rim): узкая светлая кромка по краю силуэта со стороны солнца;
 *   таблица цвета (LUT 32³ полоской 1024x32, строится кодом из палитры сеттинга): последний проход
 *     постобработки (look3d-post.js), сочные середины, мягкие (не чёрные) тени, тёплые света.
 * Общие униформы (солнце в координатах камеры, герой для травы) одни на страницу: TOON_U.
 * DOM не нужен: тесты гоняют модуль под node.
 */
import * as THREE from 'three'

// Стили со своей рампой (MeshToonMaterial) и сила таблицы цвета по стилю (0: без неё).
export const RAMP_STYLES = { toon: 1, anime: 1, clay: 1 }
export const LUT_STYLES = { toon: 1, anime: 1, clay: 1, lowpoly: 0.85, voxel: 0.8, minimal: 0.6 }
export const isToonish = (look) => !!(look && !look.pixel && !look.ps1 && !look.real && LUT_STYLES[look.style])

// Таблица сеттинга: shade откуда брать холодный тон тени (sky | horizon), cool сила холода в тени,
// warm тепло света, lift подъём теней в LUT, sat сочность середин, curve мягкая S-кривая, hue сдвиг тени к тону.
export const TOON_SET = {
  nature: { shade: 'sky', cool: 0.42, warm: 0.16, lift: 0.07, sat: 0.15, curve: 0.18, hue: 0.12 },
  medieval: { shade: 'sky', cool: 0.38, warm: 0.22, lift: 0.07, sat: 0.12, curve: 0.2, hue: 0.12 },
  fantasy: { shade: 'sky', cool: 0.5, warm: 0.12, lift: 0.09, sat: 0.14, curve: 0.14, hue: 0.16 },
  desert: { shade: 'sky', cool: 0.36, warm: 0.26, lift: 0.06, sat: 0.12, curve: 0.2, hue: 0.12 },
  modern: { shade: 'sky', cool: 0.36, warm: 0.14, lift: 0.07, sat: 0.12, curve: 0.18, hue: 0.1 },
  space: { shade: 'horizon', cool: 0.45, warm: 0.06, lift: 0.06, sat: 0.14, curve: 0.16, hue: 0.14 },
  underwater: { shade: 'horizon', cool: 0.5, warm: 0.04, lift: 0.08, sat: 0.14, curve: 0.1, hue: 0.16 },
  cyberpunk: { shade: 'horizon', cool: 0.5, warm: 0.04, lift: 0.05, sat: 0.12, curve: 0.14, hue: 0.14 },
  retro: { shade: 'horizon', cool: 0.5, warm: 0.06, lift: 0.05, sat: 0.12, curve: 0.14, hue: 0.14 },
}
// Ступени стиля: края по coord = dotNL * 0.5 + 0.5, яркость полос, ширина перехода (мягкий край).
// clay: мягкий свет без резких ступеней (широкий переход), пастельная LUT.
export const TOON_BANDS = {
  3: { edges: [0.42, 0.62], levels: [0.3, 0.68, 1], soft: 0.03 },
  2: { edges: [0.5], levels: [0.36, 1], soft: 0.025 },
  clay: { edges: [0.36, 0.62], levels: [0.42, 0.74, 1], soft: 0.12 },
}
const CLAY_LUT = { lift: 0.1, sat: 0.04, curve: 0.04, pastel: 0.06, warm: 0.14, shade: 'warm' }

// Общие униформы: солнце в координатах камеры (ободок со стороны света), герой и время (трава).
export const TOON_U = {
  uSunView: { value: new THREE.Vector3(0, 1, 0) },
  uHero: { value: new THREE.Vector3(0, -999, 0) },
  uFocus: { value: new THREE.Vector3() },
  uTime: { value: 0 },
}

const lin = (hex) => new THREE.Color(hex) // r170: цвет из hex сразу в линейном
const lum = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
// Тон с яркостью 1: цвет делит на свою яркость (меняет оттенок, а не силу).
function tone(hex, k) {
  const c = lin(hex), l = Math.max(0.03, lum(c))
  return [1 + (c.r / l - 1) * k, 1 + (c.g / l - 1) * k, 1 + (c.b / l - 1) * k]
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// Цвета рампы: по каждой ступени [r, g, b] (линейные, тень холодная, свет тёплый). Для тестов и текстуры.
export function rampColors(look) {
  const p = look.palette, s = TOON_SET[look.setting] || TOON_SET.nature
  const b = look.style === 'clay' ? TOON_BANDS.clay : TOON_BANDS[look.bands === 2 ? 2 : 3]
  const coolSrc = s.shade === 'horizon' ? p.horizon : mixHex(p.sky, '#6f8cff', 0.25)
  const cold = tone(coolSrc, s.cool), warm = tone(mixHex(p.sun || '#fff4dc', '#ffc477', 0.5), s.warm)
  const n = b.levels.length
  return b.levels.map((v, i) => {
    const t = n === 1 ? 1 : i / (n - 1) // 0 тень ... 1 свет
    const k = [0, 1, 2].map((j) => (cold[j] * (1 - t) + warm[j] * t))
    // Средняя полоса почти без холода: холод в глубокой тени.
    const c = t > 0 && t < 1 ? k.map((x) => 1 + (x - 1) * 0.45) : k
    return c.map((x) => x * v)
  })
}
function mixHex(a, b, t) {
  const x = new THREE.Color(a), y = new THREE.Color(b)
  return '#' + x.lerp(y, t).getHexString()
}

const rampCache = new Map()
// Текстура рампы 256x1 (half float, линейный фильтр): ступени с узким мягким переходом.
export function rampTexture(look) {
  const key = look.style + '|' + look.setting + '|' + look.bands + '|' + (look.palette && look.palette.sky)
  if (rampCache.has(key)) return rampCache.get(key)
  const b = look.style === 'clay' ? TOON_BANDS.clay : TOON_BANDS[look.bands === 2 ? 2 : 3]
  const cols = rampColors(look), W = 256, data = new Uint16Array(W * 4)
  for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W
    let c = cols[0]
    for (let e = 0; e < b.edges.length; e++) {
      const k = smooth(b.edges[e] - b.soft, b.edges[e] + b.soft, x)
      c = c.map((v, j) => v + (cols[e + 1][j] - v) * k)
    }
    for (let j = 0; j < 3; j++) data[i * 4 + j] = THREE.DataUtils.toHalfFloat(Math.max(0, c[j]))
    data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1)
  }
  const tex = new THREE.DataTexture(data, W, 1, THREE.RGBAFormat, THREE.HalfFloatType)
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  tex.userData.colors = cols
  rampCache.set(key, tex)
  return tex
}

// Куски шейдера для patch() в look3d-parts.js: свет MeshToonMaterial из цветной рампы и ободок со стороны солнца.
export const RAMP_PARS = `uniform sampler2D uRamp;
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  float dotNL = dot( normal, lightDirection );
  return texture2D( uRamp, vec2( dotNL * 0.5 + 0.5, 0.5 ) ).rgb;
}`
export const RIM_TOON = `float rimV = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
float rimF = smoothstep(0.58, 0.74, rimV) * saturate(dot(normal, uSunView) * 0.8 + 0.45) * uRim * 0.75;`

// ---------- таблица цвета (LUT) ----------

// Мультяшная цветокоррекция одной точки (цвета экрана 0..1): мягкие цветные тени, сочные середины,
// тёплые света, мягкая S-кривая; clay пастельнее. Отдаёт [r, g, b] без NaN и в 0..1.
export function toonGradeFn(look) {
  const p = look.palette, base = TOON_SET[look.setting] || TOON_SET.nature
  const s = look.style === 'clay' ? { ...base, ...CLAY_LUT } : base
  // Тень: оттенок неба или горизонта; у пластилина тёплая (терракота с солнцем).
  const sh = new THREE.Color(s.shade === 'warm' ? mixHex(p.sun || '#fff0d6', '#c9805a', 0.6) : s.shade === 'horizon' ? p.horizon : p.sky).convertLinearToSRGB()
  const shadeC = [sh.r, sh.g, sh.b], shL = shadeC[0] * 0.3 + shadeC[1] * 0.59 + shadeC[2] * 0.11 || 0.5
  const shTone = shadeC.map((v) => v / Math.max(0.05, shL))
  const wm = new THREE.Color(mixHex(p.sun || '#fff4dc', '#ffd08a', 0.5)).convertLinearToSRGB()
  const wmL = wm.r * 0.3 + wm.g * 0.59 + wm.b * 0.11 || 1
  const wmTone = [wm.r / wmL, wm.g / wmL, wm.b / wmL]
  const pastel = s.pastel || 0
  return (r, g, b) => {
    let c = [r, g, b]
    let L = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    // Мягкая S-кривая: середина контрастнее, края не рвутся (curve < 0 мягче, для clay).
    c = c.map((x) => x + s.curve * x * (1 - x) * (x - 0.5) * 2)
    // Тени: оттенок неба сеттинга вместо серого (hue) и подъём (lift): тень мягкая, не чёрная.
    const dk = Math.pow(1 - Math.min(1, L), 2)
    c = c.map((x, i) => x * (1 + (shTone[i] - 1) * s.hue * dk) + s.lift * shadeC[i] * dk * dk)
    // Сочные середины: насыщенность сильнее всего в середине яркости.
    L = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    const mid = 4 * L * (1 - L)
    c = c.map((x) => L + (x - L) * (1 + s.sat * mid))
    // Тёплые света.
    const hi = smooth(0.5, 1, L) * s.warm * 0.5
    c = c.map((x, i) => x * (1 + (wmTone[i] - 1) * hi))
    // Пастель (clay): чуть молочнее, без кислотных пиков.
    if (pastel) c = c.map((x) => x + (0.92 - x) * pastel * (0.4 + 0.6 * L))
    return c.map((x) => (x > 0 ? (x < 1 ? x : 1) : 0))
  }
}

// Данные LUT: size³ клеток полоской (size*size) x size, RGBA8. По x: срез синего * size + красный, по y: зелёный.
export function lutData(look, size = 32) {
  const f = toonGradeFn(look), W = size * size, d = new Uint8Array(W * size * 4)
  for (let g = 0; g < size; g++) for (let b = 0; b < size; b++) for (let r = 0; r < size; r++) {
    const c = f(r / (size - 1), g / (size - 1), b / (size - 1)), i = (g * W + b * size + r) * 4
    d[i] = Math.round(c[0] * 255); d[i + 1] = Math.round(c[1] * 255); d[i + 2] = Math.round(c[2] * 255); d[i + 3] = 255
  }
  return d
}
const lutCache = new Map()
export function lutTexture(look, size = 32) {
  const key = look.style + '|' + look.setting + '|' + (look.palette && look.palette.sky) + '|' + size
  if (lutCache.has(key)) return lutCache.get(key)
  const t = new THREE.DataTexture(lutData(look, size), size * size, size, THREE.RGBAFormat)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.generateMipmaps = false
  t.needsUpdate = true
  t.userData.size = size
  lutCache.set(key, t)
  return t
}
// Выборка из полоски в шейдере (две соседние клетки синего, между ними смешение).
export const LUT_GLSL = `uniform sampler2D tLut; uniform float uLut; uniform float uLutN;
vec3 lutLook(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  float n = uLutN, b = c.b * (n - 1.0), b0 = floor(b), b1 = min(b0 + 1.0, n - 1.0);
  vec2 uv = vec2((c.r * (n - 1.0) + 0.5) / (n * n), (c.g * (n - 1.0) + 0.5) / n);
  vec3 a = texture2D(tLut, uv + vec2(b0 / n, 0.0)).rgb, d = texture2D(tLut, uv + vec2(b1 / n, 0.0)).rgb;
  return mix(a, d, b - b0);
}`

// Солнце в координатах камеры для ободка: зовёт look3d.js каждый кадр.
const _v = new THREE.Vector3()
export function toonFrame(camera, lightDir, focus, dt) {
  _v.copy(lightDir).transformDirection(camera.matrixWorldInverse)
  TOON_U.uSunView.value.copy(_v)
  if (focus) TOON_U.uFocus.value.copy(focus)
  TOON_U.uTime.value = (TOON_U.uTime.value + (dt || 0)) % 1000
}
