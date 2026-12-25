/*
 * look3d-toon-grass.js: трава травинками для мультяшных стилей look3d (приём 2 «мульт, но качественный»).
 *
 *   const g = makeGrass(L, { mask: (x, z) => true })   // look3d.js зовёт сам, L.grass — её ручка
 *
 * Тысячи травинок одним вызовом отрисовки: InstancedMesh из пучков (7 травинок в пучке, по 3 звена). Пучки
 * лежат в квадрате вокруг точки внимания (L.focus) и переезжают на его другой край, когда камера уходит (как
 * окружение look3d), на землю по L.heightAt; маска (дорога, вода, пол движка) прячет пучок нулевым размером.
 * В шейдере: цвет от земли к кончику (цвет в вершинах), общий ветер мира порывами (look3d-wind.js, по мотивам
 * folio-2025 (Bruno Simon), MIT: шум по месту бежит по направлению ветра) и мелкая дрожь своя у травинки, травинки клонятся от героя (TOON_U.uHero), гуще у игрока и реже вдали (часть травинок
 * гаснет по расстоянию, дальние сжимаются к корню). Свет, тени и туман — материала стиля (рампа сеттинга).
 * Плотность по ступени качества (GRASS_TIERS): на телефоне меньше пучков и меньше квадрат.
 * Только травяные сеттинги (GRASS_SETTINGS) днём; выключатель темы: grass: false.
 */
import * as THREE from 'three'
import { styleMaterial } from './look3d-parts.js'
import { TOON_U, isToonish } from './look3d-toon.js'
import { WIND_GLSL, WIND_U } from './look3d-wind.js'

export const GRASS_SETTINGS = { nature: 1, medieval: 1, fantasy: 1, modern: 0.7 }
// tufts пучков, size сторона квадрата (м), blades травинок в пучке.
export const GRASS_TIERS = { high: { tufts: 2400, size: 40, blades: 7 }, mid: { tufts: 1300, size: 32, blades: 6 }, low: { tufts: 520, size: 24, blades: 5 } }

// Выключатель темы движка: grass: false или look: { grass: false } (сырой объект темы).
export const grassOf = (raw) => !(raw && (raw.grass === false || (raw.look && typeof raw.look === 'object' && raw.look.grass === false)))

// Нужна ли трава: мультяшный стиль, травяной сеттинг, не ночь, тема не выключила.
export function grassWanted(look, o = {}) {
  if (o.grass === false || look.grass === false) return false
  if (!isToonish(look) || look.night || look.style === 'voxel') return false
  return !!GRASS_SETTINGS[look.setting]
}

const rnd = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)

// Пучок: blades травинок, у каждой 3 звена (7 вершин), корень в aBlade.xy, своя случайность в aBlade.z.
// ground: свой цвет земли движка (газон «Мира» темнее палитры сеттинга), иначе земля палитры.
export function tuftGeometry(look, blades = 7, seed = 3, ground = null) {
  const r = rnd(seed), p = ground ? { ...look.palette, ground } : look.palette
  // Корень цвета земли (чуть темнее), кончик светлее и теплее; разброс кончиков от жёлтого к свежему.
  const root = new THREE.Color(p.ground).multiplyScalar(0.7)
  const tipA = new THREE.Color(p.ground).lerp(new THREE.Color('#fff6b0'), 0.3).multiplyScalar(0.9)
  const tipB = new THREE.Color(p.ground).multiplyScalar(0.95)
  const pos = [], col = [], bl = [], idx = [], nrm = []
  const c = new THREE.Color()
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.22, rx = Math.cos(a) * d, rz = Math.sin(a) * d
    const h = 0.3 + r() * 0.3, w = 0.045 + r() * 0.025, yaw = r() * Math.PI, lean = (r() - 0.5) * 0.5
    const cx = Math.cos(yaw), cz = Math.sin(yaw), lx = Math.cos(yaw + Math.PI / 2), lz = Math.sin(yaw + Math.PI / 2)
    const tip = c.copy(tipA).lerp(tipB, r()).clone(), k = r()
    const base = pos.length / 3
    const ring = [[0, 1], [0.38, 0.8], [0.72, 0.5]]
    for (const [t, ww] of ring) {
      const off = lean * t * t * h
      for (const s of [-1, 1]) {
        pos.push(rx + cx * w * ww * s + lx * off, t * h, rz + cz * w * ww * s + lz * off)
        c.copy(root).lerp(tip, Math.pow(t, 0.8)); col.push(c.r, c.g, c.b)
        bl.push(rx, rz, k); nrm.push(0, 1, 0)
      }
    }
    pos.push(rx + lx * lean * h, h, rz + lz * lean * h); col.push(tip.r, tip.g, tip.b); bl.push(rx, rz, k); nrm.push(0, 1, 0)
    for (let s = 0; s < 2; s++) { const i = base + s * 2; idx.push(i, i + 1, i + 3, i, i + 3, i + 2) }
    idx.push(base + 4, base + 5, base + 6)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(bl, 3))
  g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

const VERT = `vec4 gW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
vec4 gR = modelMatrix * instanceMatrix * vec4(aBlade.x, 0.0, aBlade.y, 1.0);
float gHt = clamp(transformed.y * 2.2, 0.0, 1.4);
float gD = distance(gR.xz, uGrassC.xz);
float gKeep = step(aBlade.z, 1.0 - smoothstep(uGrassFar * 0.3, uGrassFar, gD) * 0.8);
float gS = gKeep * (1.0 - smoothstep(uGrassFar * 0.75, uGrassFar, gD));
gW.xyz = gR.xyz + (gW.xyz - gR.xyz) * gS;
vec2 gBend = (windAt(gR.xz) * 0.22 + uWind.xy * sin(dot(gR.xz, vec2(-0.41, 0.57)) - uTime * 2.7 + aBlade.z * 6.28) * 0.035 * (0.3 + uWind.z)) * uGrassWind;
vec2 gAway = gR.xz - uHero.xz; float gHd = length(gAway);
gBend += gAway / max(gHd, 1e-3) * (1.0 - smoothstep(0.25, 1.2, gHd)) * step(abs(uHero.y - gR.y), 1.6) * 0.6;
float gK = gHt * gHt * gS;
gW.xz += gBend * gK;
gW.y -= dot(gBend, gBend) * gK * 0.3;
vec4 mvPosition = viewMatrix * gW;
gl_Position = projectionMatrix * mvPosition;`

// Материал: материал стиля (рампа, тени, туман) с ветром и героем в вершинах.
export function grassMaterial(look, far) {
  const m = styleMaterial({ ...look, rim: 0, clay: 0 })
  m.side = THREE.DoubleSide
  const prev = m.onBeforeCompile
  m.userData.grass = { far: { value: far }, wind: { value: 1 }, center: { value: new THREE.Vector3() } }
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    sh.uniforms.uHero = TOON_U.uHero; sh.uniforms.uTime = TOON_U.uTime; sh.uniforms.uGrassC = m.userData.grass.center
    sh.uniforms.uGrassFar = m.userData.grass.far; sh.uniforms.uGrassWind = m.userData.grass.wind; sh.uniforms.uWind = WIND_U.uWind
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_GLSL + '\nattribute vec3 aBlade;\nuniform vec3 uHero;\nuniform vec3 uGrassC;\nuniform float uTime;\nuniform float uGrassFar;\nuniform float uGrassWind;\nvarying vec3 vGrassUp;')
      .replace('#include <project_vertex>', VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrassUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <worldpos_vertex>', '#if defined( USE_SHADOWMAP ) || defined( USE_ENVMAP ) || defined( DISTANCE ) || ( NUM_SPOT_LIGHT_COORDS > 0 )\nvec4 worldPosition = gW;\n#endif')
    // Свет как у земли: нормаль вверх с обеих сторон травинки (иначе обратная сторона тёмная).
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassUp;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vGrassUp);')
      // Альфа цели 0.5: постобработка не кладёт на траву затенение стыков (look3d-post.js), свечение слабее.
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.5;')
  }
  const key = m.customProgramCacheKey
  m.customProgramCacheKey = () => (key ? key.call(m) : '') + '-grass'
  return m
}

// makeGrass(L, { mask, tier, seed }) -> { mesh, update(), mask(fn), tier(q), set(on), count, visible }
export function makeGrass(L, o = {}) {
  const look = L.look
  let tierName = GRASS_TIERS[o.tier] ? o.tier : GRASS_TIERS[L.quality] ? L.quality : 'mid'
  const dens = GRASS_SETTINGS[look.setting] || 1
  const maxT = GRASS_TIERS.high
  const geo = tuftGeometry(look, maxT.blades, o.seed || 3)
  const mat = grassMaterial(look, maxT.size * 0.5)
  const n = Math.round(maxT.tufts * dens)
  const mesh = new THREE.InstancedMesh(geo, mat, n)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.castShadow = false
  mesh.userData.hull = true // обводку и тени окружения не трогать
  mesh.name = 'golem-grass'
  const r = rnd(o.seed || 11)
  const items = []
  for (let i = 0; i < n; i++) items.push({ u: r(), v: r(), s: 0.75 + r() * 0.6, ry: r() * Math.PI * 2, x: 0, z: 0, on: false })
  let mask = o.mask || null, size = maxT.size, cx = NaN, cz = NaN, enabled = true, anchor = null, scale = 1, sizeK = 1
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3()
  const heightAt = (x, z) => (L.heightAt ? L.heightAt(x, z) : 0)
  function write(i) {
    const it = items[i]
    const ok = !mask || mask(it.x, it.z)
    m4.compose(v3.set(it.x, ok ? heightAt(it.x, it.z) : -50, it.z), q.setFromAxisAngle(up, it.ry), s3.setScalar(ok ? it.s * scale : 0))
    mesh.setMatrixAt(i, m4)
  }
  // Точка в квадрате вокруг (fx, fz): каждый пучок держит своё место в клетке size x size.
  const wrap = (u, f) => { const a = f - size / 2; return a + ((((u * size - a) % size) + size) % size) }
  function place(fx, fz, all) {
    let changed = false
    for (let i = 0; i < mesh.count; i++) {
      const it = items[i], x = wrap(it.u, fx), z = wrap(it.v, fz)
      if (!all && x === it.x && z === it.z) continue
      it.x = x; it.z = z; write(i); changed = true
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true
  }
  function tier(qn) {
    tierName = GRASS_TIERS[qn] ? qn : tierName
    const t = GRASS_TIERS[tierName]
    size = t.size * sizeK
    mesh.count = Math.max(1, Math.min(n, Math.round(t.tufts * dens)))
    mat.userData.grass.far.value = size * 0.5 * (anchor ? 1.6 : 1)
    // Меньше травинок в пучке на слабой ступени: индексы пучка идут по травинкам, рисуем начало.
    geo.setDrawRange(0, t.blades * 15)
    cx = NaN
    return api
  }
  const api = {
    mesh, material: mat, geometry: geo,
    get count() { return mesh.count },
    get tierName() { return tierName },
    get visible() { return mesh.visible },
    // Камера ушла на 0.5 м: пучки, оказавшиеся за краем квадрата, переезжают на другой край.
    update(focus) {
      if (anchor) focus = anchor
      if (!enabled || !focus) return
      mat.userData.grass.center.value.set(focus.x, 0, focus.z)
      if (Math.abs(focus.x - cx) < 0.5 && Math.abs(focus.z - cz) < 0.5) return
      const all = !(cx === cx)
      cx = focus.x; cz = focus.z
      place(cx, cz, all)
    },
    // Маска земли движка: (x, z) -> true, где трава к месту (не дорога, не вода, не пол).
    mask(fn) { mask = fn || null; cx = NaN; return api },
    refresh() { cx = NaN; return api },
    tier,
    // Своя карта (защита башнями, стройка): fit({ scale, size, center: [x, z] }) — травинки крупнее (камера высоко),
    // квадрат на всю карту и стоит на месте, а не ездит за камерой.
    fit(f = {}) {
      scale = f.scale || 1; sizeK = f.size ? f.size / GRASS_TIERS.high.size : 1
      anchor = f.center ? new THREE.Vector3(f.center[0], 0, f.center[1]) : null
      return tier(tierName)
    },
    wind(k) { mat.userData.grass.wind.value = k; return api },
    // Цвет травы под землю движка: tint('#74b052', 0.8) — корень и кончики от этого цвета, а не от палитры сеттинга.
    // k: множитель яркости (свой пол движка темнее палитры, светлые кончики на нём выглядят седыми).
    tint(color, k = 1) { geo.setAttribute('color', tuftGeometry(look, maxT.blades, o.seed || 3, '#' + new THREE.Color(color).multiplyScalar(k).getHexString()).getAttribute('color')); return api },
    set(on) { enabled = !!on; mesh.visible = enabled; cx = NaN; return api },
  }
  tier(tierName)
  return api
}
