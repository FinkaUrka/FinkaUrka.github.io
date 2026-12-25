/*
 * look3d-notile.js: земля и стены без видимой сетки повторов (шейдерные куски для onBeforeCompile).
 *
 * Приёмы (всё по мировым координатам, без новых текстур):
 *   - разбиение повторов: шум по миру выбирает вариант плитки (свой поворот и сдвиг); два соседних варианта
 *     смешиваются мягко с учётом рисунка (выборка без повтора по И. Килесу, textureGrad: без шва мип-уровней);
 *   - крупная вариация: низкочастотный шум 9–25 м — светлее/темнее, сырые и выгоревшие пятна, своя шероховатость;
 *   - вдали тот же рисунок крупнее (второй масштаб с переходом по расстоянию), вблизи деталь;
 *   - одиночные пятна по сиду уровня на земле: лужи (блестят), масло на асфальте, трещины, грязь, листья.
 *
 *   NOTILE_GLSL                       // функции ntH ntN ntF ntSet ntArr ntArrN nt2 nt2N (вставлять после #include <common>)
 *   notileDefines(tier, { off, soft })  // { REAL_TILE: 2|1, REAL_FAR, REAL_SPOT } по ступени качества
 *   notilePatch(mat, { tone, off })   // обычная карта map (библиотека текстур, мульт): разбиение + мягкий тон, без пятен
 *   notileOff()                       // ?gtile=0 в адресе: прежняя плитка (сравнение «до / после»)
 *
 * Ступени: high — разбиение карты цвета и нормалей, дальний масштаб, пятна; mid (телефон) — разбиение только цвета, пятна;
 * low — только крупная вариация (одна выборка, как раньше, плюс шум).
 */

export const NOTILE_GLSL = `
uniform float uSeed;
float ntH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ntN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ntH(i), ntH(i + vec2(1.0, 0.0)), f.x), mix(ntH(i + vec2(0.0, 1.0)), ntH(i + vec2(1.0, 1.0)), f.x), f.y); }
float ntF(vec2 p) { return ntN(p) * 0.65 + ntN(p * 2.13 + 17.0) * 0.35; }
// Вариант плитки: режим md 0 как есть, 1 отражение по x, 2 по обеим осям, 3 ещё и повороты на 90°, 4 любой поворот
// (рисунок без швов: земля, асфальт). Кладка и плитка не поворачиваются: швы остаются на месте.
mat2 ntR(float i, float md) {
  float h = ntH(vec2(i, 7.1)), sx = ntH(vec2(i, 4.4)) < 0.5 ? -1.0 : 1.0, sy = ntH(vec2(i, 5.6)) < 0.5 ? -1.0 : 1.0;
  if (md > 3.5) { float a = h * 6.2832; float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
  if (md > 2.5 && h < 0.5) return mat2(0.0, sx, sy, 0.0);
  if (md > 1.5) return mat2(sx, 0.0, 0.0, sy);
  if (md > 0.5) return mat2(sx, 0.0, 0.0, 1.0);
  return mat2(1.0);
}
// Сдвиг варианта кратен шагу рисунка qz (доля плитки; 0 — любой).
vec2 ntO(float i, vec2 qz) { vec2 o = vec2(ntH(vec2(i, 1.3)), ntH(vec2(i, 2.9))) * 4.0; return mix(o, floor(o / max(qz, vec2(1e-3))) * qz, step(vec2(1e-3), qz)); }
struct NT { vec2 a; vec2 b; mat2 ra; mat2 rb; float f; vec2 dx; vec2 dy; };
// p: координаты в плитках. Вариант плитки по шуму (без сетки: шум повёрнут к осям).
NT ntSet(vec2 p, float md, vec2 qz) {
  NT t; vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.42 + uSeed * 3.7;
  float k = ntF(q) * 9.0; float i = floor(k); t.f = fract(k);
  t.ra = ntR(i, md); t.rb = ntR(i + 1.0, md);
  t.a = t.ra * p + ntO(i, qz); t.b = t.rb * p + ntO(i + 1.0, qz);
  t.dx = dFdx(p); t.dy = dFdy(p); return t;
}
vec4 ntArr(highp sampler2DArray t, NT n, float L, out float w) {
  vec4 a = textureGrad(t, vec3(n.a, L), n.ra * n.dx, n.ra * n.dy);
  vec4 b = textureGrad(t, vec3(n.b, L), n.rb * n.dx, n.rb * n.dy);
  w = smoothstep(0.2, 0.8, n.f - 0.1 * dot(a.rgb - b.rgb, vec3(1.0)));
  return mix(a, b, w);
}
// Нормаль в пространстве текстуры: поворот варианта назад (v * M = M^T v).
vec3 ntArrN(highp sampler2DArray t, NT n, float L, float w) {
  vec3 a = textureGrad(t, vec3(n.a, L), n.ra * n.dx, n.ra * n.dy).xyz * 2.0 - 1.0; a.xy = a.xy * n.ra;
  vec3 b = textureGrad(t, vec3(n.b, L), n.rb * n.dx, n.rb * n.dy).xyz * 2.0 - 1.0; b.xy = b.xy * n.rb;
  return mix(a, b, w);
}
vec4 nt2(sampler2D t, NT n, out float w) {
  vec4 a = textureGrad(t, n.a, n.ra * n.dx, n.ra * n.dy);
  vec4 b = textureGrad(t, n.b, n.rb * n.dx, n.rb * n.dy);
  w = smoothstep(0.2, 0.8, n.f - 0.1 * dot(a.rgb - b.rgb, vec3(1.0)));
  return mix(a, b, w);
}
vec3 nt2N(sampler2D t, NT n, float w) {
  vec3 a = textureGrad(t, n.a, n.ra * n.dx, n.ra * n.dy).xyz * 2.0 - 1.0; a.xy = a.xy * n.ra;
  vec3 b = textureGrad(t, n.b, n.rb * n.dx, n.rb * n.dy).xyz * 2.0 - 1.0; b.xy = b.xy * n.rb;
  return mix(a, b, w);
}
`

export const notileOff = () => {
  try { return /[?&]gtile=0(&|$)/.test(String(globalThis.location && globalThis.location.search || '')) } catch (_) { return false }
}

// Определения шейдера по ступени: high всё, mid (телефон) без разбиения нормалей и дальнего масштаба, low только крупная вариация.
export function notileDefines(tier, o = {}) {
  if (o.off) return {}
  if (tier === 'low') return {}
  if (tier === 'mid') return o.soft ? { REAL_TILE: 1 } : { REAL_TILE: 1, REAL_SPOT: 1 }
  return o.soft ? { REAL_TILE: 2 } : { REAL_TILE: 2, REAL_FAR: 1, REAL_SPOT: 1 }
}

// Обычная карта map (земля библиотеки текстур look3d-texlib.js, мультяшные стили): разбиение повторов на ступенях
// mid/high и мягкий тон ±tone по крупному шуму мира. Без пятен грязи: мульт не становится «грязным».
// Повторный вызов только обновляет ступень. Вернёт false, если материалу нечего менять.
export function notilePatch(m, o = {}) {
  if (!m || o.off || notileOff()) return false
  const tier = o.tier || 'high', defs = notileDefines(tier, { soft: true })
  if (m.userData.notile) { m.userData.notile.tier = tier; return true }
  // mode 4 (любой поворот) для земли без швов; плиты и мостовая (o.stone) только отражаются, сдвиг на целую плитку.
  const U = { uSeed: { value: o.seed || 0 }, uNtTone: { value: o.tone == null ? 0.06 : o.tone }, uNtMode: { value: o.stone ? 2 : 4 }, uNtQ: { value: o.stone ? 1 : 0 } }
  m.userData.notile = { tier, U }
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey
  const tile = defs.REAL_TILE || 0
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    Object.assign(sh.uniforms, U)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNtW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 ntw = vec4(transformed, 1.0);\n#ifdef USE_BATCHING\nntw = batchingMatrix * ntw;\n#endif\n#ifdef USE_INSTANCING\nntw = instanceMatrix * ntw;\n#endif\nvNtW = (modelMatrix * ntw).xyz;')
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNtTone; uniform float uNtMode; uniform float uNtQ;\nvarying vec3 vNtW;' + NOTILE_GLSL)
    if (tile && f.includes('#include <map_fragment>')) {
      // Своя выборка карты до map_fragment, сам кусок three без USE_MAP (не выбирает второй раз); строка include
      // остаётся на месте — заплатки поверх неё (контраст рисунка contrastPatch) работают как раньше.
      f = f.replace('#include <map_fragment>', `#ifdef USE_MAP
  NT ntS = ntSet(vMapUv, uNtMode, vec2(uNtQ)); float ntW;
  vec4 sampledDiffuseColor = nt2(map, ntS, ntW);
  diffuseColor *= sampledDiffuseColor;
#undef USE_MAP
#define NT_MAP_OFF
#endif
#include <map_fragment>`).replace('#include <color_fragment>', `#ifdef NT_MAP_OFF
#define USE_MAP
#endif
#include <color_fragment>`)
      if (tile > 1) f = f.replace('#include <normal_fragment_maps>', `#if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_MAP)
  vec3 mapN = nt2N(normalMap, ntS, ntW); mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
#else
#include <normal_fragment_maps>
#endif`)
    }
    // Мягкий тон по миру (12–30 м), в обе стороны вокруг 1: средний цвет земли не меняется.
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n  { vec2 nq = vNtW.xz; diffuseColor.rgb *= 1.0 + uNtTone * ((ntF(nq * 0.04 + uSeed) - 0.5) * 2.0 + (ntN(nq * 0.11 + 9.0) - 0.5)); }')
    sh.fragmentShader = f
  }
  // Приставка, а не хвост: прежние ключи заплаток (…-texk) остаются концом ключа.
  // Ключ three по умолчанию — текст onBeforeCompile: берём прежний текст, иначе ключ менялся бы от нашей обёртки.
  const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), prevKey = String(prev)
  m.customProgramCacheKey = () => 'nt' + tile + '|' + (own && key ? key.call(m) : prevKey)
  m.needsUpdate = true
  return true
}
