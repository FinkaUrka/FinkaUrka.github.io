/*
 * genre-behind-battle-land.js: земля арены режима «бой на технике» (genre-behind-battle-*.js). Чистая мультяшная
 * земля без фотографий: гладкий рельеф по A.heightAt (нормали сглажены), цвет из двух-трёх тонов вида арены,
 * смешанных крупным мягким шумом (пятна светлее и темнее), на склонах темнее и в цвет камня, грунтовые дороги
 * мягкими полосами с колеями по проездам между стартами (пути по сетке арены A.route, огибают дома и камни).
 * Туман сцены как у всего мира.
 *
 *   const land = makeBattleLand(L, A, T)   // { mesh, material, kind, roads }
 *
 * Дороги лежат в карте расстояний (DataTexture 256 на 256 по всей земле): шейдер рисует полосу по расстоянию до
 * осевой с неровным краем и две колеи. Земля набора L.ground скрыта (не спорит с нашей и не мерцает под ней).
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Тона вида арены: основной, светлые пятна, тёмные пятна, склоны (камень, глина), дорога.
const LAND = {
  field: { base: '#7bb04b', light: '#98c45e', dark: '#5f9440', slope: '#7f7563', road: '#b38d5c' },
  town: { base: '#86a95b', light: '#9dbb6a', dark: '#6c8f4a', slope: '#8a8070', road: '#a99a83' },
  desert: { base: '#e2bb7c', light: '#efcd92', dark: '#cfa265', slope: '#b98a5c', road: '#c69c69' },
  canyon: { base: '#d3a372', light: '#e1b585', dark: '#ba895c', slope: '#a8704a', road: '#c9a17a' },
  snow: { base: '#eef3f8', light: '#ffffff', dark: '#d3dde9', slope: '#9aa3ad', road: '#bac3cd' },
  ruins: { base: '#889b5f', light: '#9cad6e', dark: '#6d7f4b', slope: '#857a6a', road: '#9e8e77' },
  industrial: { base: '#8f8c82', light: '#a29e92', dark: '#77746c', slope: '#7a756c', road: '#6c6a65' },
}
// Время года поверх тонов арены: зимой снег (склоны и дороги свои), осенью жухлая трава там, где была зелёная.
const AUTUMN = { base: '#a68c4e', light: '#bfa05c', dark: '#866f3d' }
const GREEN = ['field', 'town', 'ruins']
export function landTones(kind, season) {
  const K = LAND[kind] || LAND.field
  if (season === 'winter') return { ...K, base: LAND.snow.base, light: LAND.snow.light, dark: LAND.snow.dark, road: kind === 'industrial' || kind === 'town' ? '#9aa1aa' : LAND.snow.road }
  if (season === 'autumn' && GREEN.includes(kind)) return { ...K, ...AUTUMN }
  return K
}
// Карта дорог: размер, дальность расстояния в ней (м), полуширина дороги (м).
const RN = 256, RMAX = 10, ROAD_W = 2.6

export function makeBattleLand(L, A, T) {
  const THREE = L.THREE
  const kind = LAND[A.kind] ? A.kind : 'field'
  const K = landTones(kind, T.seasonNow)
  const low = L.quality === 'low'

  // ---------- рельеф ----------
  // Шаг сетки земли около 3 м (4,5 м на слабом), не реже прежнего: большая карта не становится угловатой.
  const size = (A.half + 50) * 2, seg = Math.round(Math.min(low ? 160 : 256, Math.max(low ? 96 : 160, size / (low ? 4.5 : 3))))
  const geo = new THREE.PlaneGeometry(size, size, seg, seg)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, A.heightAt(pos.getX(i), pos.getZ(i)))
  geo.computeVertexNormals()

  // ---------- дороги ----------
  const roads = roadLines(A, T)
  const roadTex = roadMap(THREE, roads, size)

  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, flatShading: false })
  const col = (c) => new THREE.Color(c)
  const U = {
    uBase: { value: col(K.base) }, uLight: { value: col(K.light) }, uDark: { value: col(K.dark) }, uSlope: { value: col(K.slope) },
    uRoadC: { value: col(K.road) }, uRoad: { value: roadTex }, uSize: { value: size }, uRMax: { value: RMAX }, uRW: { value: ROAD_W },
  }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBW; varying float vBNy;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBW = (modelMatrix * vec4(transformed, 1.0)).xyz; vBNy = normalize(mat3(modelMatrix) * objectNormal).y;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBW; varying float vBNy;
uniform vec3 uBase; uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uSlope; uniform vec3 uRoadC;
uniform sampler2D uRoad; uniform float uSize; uniform float uRMax; uniform float uRW;
float bH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bH(i), bH(i + vec2(1.0, 0.0)), f.x), mix(bH(i + vec2(0.0, 1.0)), bH(i + vec2(1.0, 1.0)), f.x), f.y); }
float bF(vec2 p) { return bN(p) * 0.55 + bN(p * 2.03 + 13.1) * 0.3 + bN(p * 4.1 + 7.7) * 0.15; }`)
      .replace('#include <map_fragment>', `
vec2 w = vBW.xz;
// Крупные мягкие пятна: тёмные и светлые тона поверх основного, мелкий шум едва заметен.
float big = bF(w * 0.014), mid = bF(w * 0.045 + 5.3), fine = bN(w * 0.35);
vec3 g = mix(uDark, uBase, smoothstep(0.28, 0.58, big));
g = mix(g, uLight, smoothstep(0.52, 0.78, mid) * 0.75);
g *= 0.97 + 0.06 * fine;
// Склоны: камень или глина, чем круче, тем больше.
float slope = 1.0 - clamp(vBNy, 0.0, 1.0);
g = mix(g, uSlope, smoothstep(0.1, 0.32, slope) * 0.85);
// Дороги: расстояние до осевой из карты, край неровный, по полосе две колеи потемнее.
float d = texture2D(uRoad, w / uSize + 0.5).r * uRMax;
float wob = (bN(w * 0.22) - 0.5) * 1.4;
float band = 1.0 - smoothstep(uRW - 0.9, uRW + 0.7, d + wob);
float rut = (1.0 - smoothstep(0.12, 0.42, abs(d - 1.15))) * band;
vec3 road = uRoadC * (0.94 + 0.12 * fine) * (1.0 - 0.14 * rut);
g = mix(g, road, band * 0.92);
diffuseColor.rgb = g;`)
  }
  mat.customProgramCacheKey = () => 'gbt-land-v2'

  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  mesh.name = 'battle-land'
  L.scene.add(mesh)
  // Земля набора бежит за камерой плоскостью: под нашей она только мерцала бы.
  if (L.ground) L.ground.visible = false
  // Сменить время года без пересборки: только тона в шейдере.
  function setSeason(season) {
    const k = landTones(kind, season)
    U.uBase.value.set(k.base); U.uLight.value.set(k.light); U.uDark.value.set(k.dark); U.uSlope.value.set(k.slope); U.uRoadC.value.set(k.road)
  }
  return { mesh, material: mat, kind, roads, setSeason }
}

// Осевые дорог: середина от нашего старта к их старту и два фланга, у захвата ещё к базам. Каждая по сетке
// проезда (A.route огибает дома и камни), без сетки прямая. Список ломаных [[x, z], ...].
function roadLines(A, T) {
  const h = A.half, us = A.spawns.us[0], them = A.spawns.them[0]
  const r = seeded((T.seed || 7) * 977 + 3)
  const wants = [[[us.x, us.z], [them.x, them.z]]]
  for (const s of [-1, 1]) {
    const x = s * h * (0.5 + r() * 0.15)
    wants.push([[x * 0.6, us.z - 6], [x, h * 0.25], [x, -h * 0.25], [x * 0.6, them.z + 6]])
  }
  // Поперечная через середину поля.
  wants.push([[-h * 0.8, (r() - 0.5) * h * 0.3], [h * 0.8, (r() - 0.5) * h * 0.3]])
  const out = []
  for (const pts of wants) {
    const line = []
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const path = A.route ? A.route(a[0], a[1], b[0], b[1]) : null
      const seg = path && path.length ? [a, ...path] : [a, b]
      for (const p of seg) if (!line.length || Math.hypot(p[0] - line[line.length - 1][0], p[1] - line[line.length - 1][1]) > 0.5) line.push([p[0], p[1]])
    }
    if (line.length > 1) out.push(smooth(line))
  }
  return out
}
// Сгладить углы ломаной (два прохода срезания углов): дорога плавно поворачивает.
function smooth(line) {
  let p = line
  for (let k = 0; k < 2; k++) {
    const q = [p[0]]
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1]
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    q.push(p[p.length - 1])
    p = q
  }
  return p
}
// Карта расстояний до ближайшей осевой: 0 на осевой, 1 = RMAX метров и дальше.
function roadMap(THREE, roads, size) {
  const data = new Uint8Array(RN * RN * 4)
  const segs = []
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) segs.push([l[i][0], l[i][1], l[i + 1][0], l[i + 1][1]])
  // Каждый отрезок отмечает расстояние только в своей рамке (плюс RMAX): быстро и на длинных дорогах.
  const cell = size / RN, dist = new Float32Array(RN * RN).fill(RMAX)
  const at = (v) => clamp(Math.floor((v + size / 2) / cell), 0, RN - 1)
  for (const [ax, az, bx, bz] of segs) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1
    const i0 = at(Math.min(ax, bx) - RMAX), i1 = at(Math.max(ax, bx) + RMAX), j0 = at(Math.min(az, bz) - RMAX), j1 = at(Math.max(az, bz) + RMAX)
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) * cell - size / 2
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * cell - size / 2
        const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1)
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
        if (d < dist[j * RN + i]) dist[j * RN + i] = d
      }
    }
  }
  for (let n = 0; n < RN * RN; n++) { const v = Math.round((dist[n] / RMAX) * 255), o = n * 4; data[o] = data[o + 1] = data[o + 2] = v; data[o + 3] = 255 }
  // Ряды карты идут по z мира вниз: v = z / size + 0.5 совпадает с j без переворота.
  const tex = new THREE.DataTexture(data, RN, RN, THREE.RGBAFormat)
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}
function seeded(s) { let x = s % 2147483647 || 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647) }
