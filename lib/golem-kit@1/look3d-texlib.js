/*
 * look3d-texlib.js: библиотека нарисованных текстур поверхностей для look3d.js (docs/golem-plan.md,
 * «Библиотека текстур»).
 *
 * Текстуры нарисованы моделью картинок один раз на сеттинг и стиль (scripts/golem-texture-lib.mjs)
 * и лежат папкой golem-tex@1 рядом с набором на домене песочницы. Набор кладёт их сам:
 * - земля и дорога (у них есть uv): карта цвета и карта нормалей вместо текстуры кодом; разметка
 *   дороги (полосы, бордюр) остаётся слоем поверх, края грунтовки маской;
 * - склеенные детали (мост, ворота, перила, башни, замок, стены домов, ящики, бочки): у деталей
 *   метка поверхности (look3d-base.js tag: wall, wood, roof, metal), uv нет, поэтому картинка
 *   ложится тремя проекциями по осям предмета.
 * Цвет решают стиль и сеттинг: средний цвет текстуры приводится к цвету палитры, текстура даёт
 * рисунок. В списке look3d-texlib-data.js нет файла (не нарисован): как раньше, текстура кодом,
 * без запросов. Файл не загрузился: тоже как раньше, без ошибки (L.texlib.failed).
 * Слабый телефон (качество low): картинка до 512 и без карт нормалей.
 * Контраст рисунка по стилю (STYLE_LIGHT texK в look3d-light.js, look3d.js передаёт contrast): в toon
 * освещённое пересвечено (ступень света 1.0 и небо), рисунок бледнеет; яркость каждой точки рисунка
 * относительно среднего возводится в степень contrast (тон точки тот же: камень в траве не розовеет),
 * средний цвет остаётся цветом палитры. У lowpoly и прочих 1, как было.
 * look3d({ texlib: false }): без библиотеки.
 */
import * as THREE from 'three'
import { notilePatch } from './look3d-notile.js'
import { TEXLIB } from './look3d-texlib-data.js'
import { SURFS, mix } from './look3d-base.js'
import { roadTexture } from './look3d-tex.js'
import { styleMaterial } from './look3d-parts.js'

// Дороги с разметкой кодом: она ложится прозрачным слоем поверх текстуры библиотеки.
const LINED = { asphalt: 1, neon: 1, grid: 1, metal: 1 }
// Сторона текстуры на слабом телефоне.
const LOW_SIDE = 512
// Плитка деталей делит 4: перила ставятся через 4, пролёт моста 48 (look3d-land.js), рисунок без шва.
const PART_STEP = 4

// Папка библиотеки: рядом с папкой набора (песочница, публичная страница, архив через сервер);
// набор собран в страницу («Играть.html», адрес модуля = адрес страницы): lib/ у страницы.
export function texlibBase(here, doc) {
  const u = String(here || '').replace(/[?#].*$/, '')
  if (/\/golem-kit@[^/]+\/[^/]*$/.test(u)) return new URL('../' + TEXLIB.dir + '/', u).href
  try { return new URL('lib/' + TEXLIB.dir + '/', doc && doc.baseURI).href } catch (_) { return null }
}

// Множитель цвета материала (линейный): средний цвет текстуры avg становится цветом target.
// Пределы только от вырожденного среднего (почти чёрная картинка): нарисованные в палитре сеттинга
// текстуры дают множитель около 1.
export function tintOf(target, avg) {
  const t = new THREE.Color(target), a = new THREE.Color(avg)
  const k = (x, y) => Math.min(5, Math.max(0.1, x / Math.max(0.01, y)))
  return new THREE.Color(k(t.r, a.r), k(t.g, a.g), k(t.b, a.b))
}

// Плитка деталей: ближайшая, на которую делится PART_STEP.
export const partTile = (tile) => PART_STEP / Math.max(1, Math.round(PART_STEP / tile))

// Плитка дороги: шаг переезда step × p / q (p до 3, q до 4), ближайшая к плитке поверхности.
// Дорога тогда переезжает шагом step × p (кратно прежнему: разметка и края на месте), рисунок
// не прыгает. { tile, snap }.
export function roadTile(step, want) {
  let best = null
  for (let p = 1; p <= 3; p++) {
    for (let q = 1; q <= 4; q++) {
      const err = Math.abs(Math.log((step * p) / q / want))
      if (!best || err < best.err - 1e-9) best = { tile: (step * p) / q, snap: step * p, err }
    }
  }
  return { tile: best.tile, snap: best.snap }
}

// Цвет камня сеттинга (как кладка моста, look3d-set.js stoneOf): серо-бежевый, а не песочная «тропа».
export const stoneColor = (p) => mix(p.rock || p.path, p.path, 0.35)

let blank = null
function white() {
  if (!blank) { blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true }
  return blank
}

const VERT = '\nattribute float surf;\nvarying float vSurf;\nvarying vec3 vSurfP;\nvarying vec3 vSurfN;'
// Веса яркости (линейный цвет) для контраста рисунка по стилю.
const LUMA = 'vec3(0.2126, 0.7152, 0.0722)'
const FRAG = [
  'varying float vSurf;', 'varying vec3 vSurfP;', 'varying vec3 vSurfN;',
  `const vec3 SURF_Y = ${LUMA};`,
  'vec3 surfTri(sampler2D t, vec3 p, vec3 dx, vec3 dy, vec3 w) {',
  '  return textureGrad(t, p.zy, dx.zy, dy.zy).rgb * w.x + textureGrad(t, p.xz, dx.xz, dy.xz).rgb * w.y + textureGrad(t, p.xy, dx.xy, dy.xy).rgb * w.z;',
  '}',
].join('\n')

// Материал склеек с поверхностями библиотеки поверх материала стиля: цвет вершин умножается на
// рисунок (текстура / её средний цвет). Три проекции по осям предмета, вес по нормали; uSurfK 0,
// пока картинка не пришла. surfs: [{ id, tile, avg }], U: общие униформы (карты меняются на ходу).
export function surfaceMaterial(base, surfs, U = {}, contrast = 1) {
  const m = base.clone()
  const prev = base.onBeforeCompile
  U.uSurfC = U.uSurfC || { value: contrast > 0 ? contrast : 1 }
  for (const s of surfs) {
    U['uSurfMap' + s.id] = U['uSurfMap' + s.id] || { value: white() }
    U['uSurfK' + s.id] = U['uSurfK' + s.id] || { value: 0 }
    U['uSurfAvg' + s.id] = { value: new THREE.Color(s.avg) }
    U['uSurfS' + s.id] = { value: 1 / partTile(s.tile) }
  }
  const pick = surfs.map((s, i) => `  ${i ? 'else ' : ''}if (sid == ${s.id}.0) { float ss = uSurfS${s.id}; st = surfTri(uSurfMap${s.id}, vSurfP * ss, sdx * ss, sdy * ss, sw); sa = uSurfAvg${s.id}; sk = uSurfK${s.id}; }`)
  const uni = ['uniform float uSurfC;', ...surfs.map((s) => `uniform sampler2D uSurfMap${s.id}; uniform vec3 uSurfAvg${s.id}; uniform float uSurfS${s.id}; uniform float uSurfK${s.id};`)]
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    for (const k of Object.keys(U)) sh.uniforms[k] = U[k]
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vSurfP = transformed; vSurfN = objectNormal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', ...uni, FRAG].join('\n'))
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        // Производные до ветвления: внутри него они не определены.
        'vec3 sdx = dFdx(vSurfP), sdy = dFdy(vSurfP);',
        'if (vSurf > 0.5) {',
        '  vec3 sw = abs(normalize(vSurfN)); sw *= sw; sw *= sw; sw /= sw.x + sw.y + sw.z;',
        '  float sid = floor(vSurf + 0.5); vec3 st = vec3(1.0), sa = vec3(1.0); float sk = 0.0;',
        ...pick,
        // рисунок / средний цвет; контраст стиля uSurfC: яркость точки к средней в степени uSurfC - 1
        // (при 1 множитель 1, как было), тон точки не меняется
        '  vec3 sr = st / max(sa, vec3(0.02));',
        '  sr *= clamp(pow(max(dot(st, SURF_Y), 1e-4) / max(dot(sa, SURF_Y), 1e-4), uSurfC - 1.0), 0.3, 2.5);',
        '  diffuseColor.rgb *= mix(vec3(1.0), clamp(sr, 0.0, 2.5), sk);',
        '}',
      ].join('\n'))
  }
  const ids = surfs.map((s) => s.id).join('')
  m.customProgramCacheKey = () => 'golem-surf-' + m.type + '-' + ids
  m.userData.look = base.userData.look
  // ownMaterial (вспышка попадания, look3d-fx.js) копирует с картами: clone() onBeforeCompile не берёт.
  m.userData.own = () => {
    const c = m.clone()
    c.onBeforeCompile = m.onBeforeCompile
    c.customProgramCacheKey = m.customProgramCacheKey
    c.userData.look = m.userData.look
    c.userData.own = m.userData.own
    return c
  }
  return m
}

// Контраст рисунка земли и дороги (обычная карта map): mid средний цвет (цвет палитры); точка
// умножается на (её яркость / яркость mid) в степени k - 1: светлое светлее, тёмное темнее, тон
// тот же. Поверх прежнего onBeforeCompile стиля, свой ключ программы. k около 1: не трогает.
export function contrastPatch(m, mid, k) {
  if (!m || !(k > 0) || Math.abs(k - 1) < 0.01) return false
  if (m.userData.texK) { m.userData.texK.uTexMid.value.copy(mid); m.userData.texK.uTexK.value = k; return true }
  const U = { uTexMid: { value: new THREE.Color().copy(mid) }, uTexK: { value: k } }
  m.userData.texK = U
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    sh.uniforms.uTexMid = U.uTexMid
    sh.uniforms.uTexK = U.uTexK
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTexMid;\nuniform float uTexK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= clamp(pow(max(dot(diffuseColor.rgb, ' + LUMA + '), 1e-4) / max(dot(uTexMid, ' + LUMA + '), 1e-4), uTexK - 1.0), 0.3, 2.5);')
  }
  m.customProgramCacheKey = () => (key ? key.call(m) : m.type) + '-texk'
  m.needsUpdate = true
  return true
}
// Средний цвет закрашенной карты: множитель материала × средний цвет картинки (линейные).
const midOf = (tint, avg) => tint.clone().multiply(new THREE.Color(avg))

// Номера поверхностей в атрибуте surf склейки.
function idsOf(arr) {
  const out = []
  for (let i = 0; i < arr.length; i++) { const v = Math.round(arr[i]); if (v && !out.includes(v)) out.push(v) }
  return out
}

// makeTexLib(look, { quality, bump, off, data, base }) -> { list, has, surface, forRoad, ground, road, material, loaded, failed }
export function makeTexLib(look, o = {}) {
  const data = o.data || TEXLIB
  // Пластилин (look3d-clay.js) берёт текстуры мультяшного стиля.
  const style = (data.alias && data.alias[look.style]) || (look.style === 'clay' ? 'toon' : look.style)
  const set = (data.sets && data.sets[look.setting]) || {}
  const list = []
  if (!o.off) {
    for (const name of Object.keys(set)) {
      const [role, tile, kinds, stone] = set[name], key = look.setting + '-' + style + '-' + name, avg = data.have && data.have[key]
      if (avg) list.push({ key, name, role, tile: +tile || 2, kinds: String(kinds || '').split(' ').filter(Boolean), avg, id: SURFS[role] || 0, stone: !!stone })
    }
  }
  const low = o.quality === 'low'
  const contrast = o.contrast > 0 ? o.contrast : 1
  const normals = !low
  const bump = o.bump > 0 ? o.bump : 0.3
  const p = look.palette
  const api = { list, base: null, loaded: [], failed: [], contrast }
  if (list.length) api.base = o.base || texlibBase(import.meta.url, globalThis.document)
  const files = new Map()

  // Файл библиотеки текстурой, один раз на файл; null, если не загрузился.
  function file(name, srgb) {
    let job = files.get(name)
    if (job) return job
    job = new Promise((done) => {
      try { new THREE.TextureLoader().load(api.base + name, done, undefined, () => done(null)) } catch (_) { done(null) }
    }).then((t) => {
      if (!t) { api.failed.push(name); return null }
      const q = globalThis.Golem && globalThis.Golem.quality
      if (low && q && q.shrink) { const img = q.shrink(t.image, LOW_SIDE); if (img && img !== t.image) t.image = img }
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 4
      t.needsUpdate = true
      api.loaded.push(name)
      return t
    })
    files.set(name, job)
    return job
  }
  const pair = (s) => Promise.all([file(s.key + '.jpg', true), normals ? file(s.key + '_n.jpg', false) : null])
  // Своя копия со своим повтором: картинка общая.
  const rep = (t, u, v) => { const c = t.clone(); c.repeat.set(u, v); c.needsUpdate = true; return c }

  api.has = (role) => list.some((s) => s.role === role)
  api.surface = (role) => list.find((s) => s.role === role) || null
  api.forRoad = (kind) => list.find((s) => s.kinds.includes(kind)) || null

  // Земля: m материал плоскости или рельефа; uv-единица unit метров (у плоскости её размер, у
  // рельефа 8: look3d-land.js ставит m.userData.uvUnit), color цвет палитры.
  api.ground = (m, color, unit) => api.paint(m, api.surface('ground'), color, unit)
  // Любая поверхность библиотеки s (api.surface, api.forRoad) на материал с uv-единицей unit метров: асфальт и
  // плитка города (genre-topdown-city-view.js) без разметки дороги L.road.
  api.paint = (m, s, color, unit) => {
    if (!s || !m) return false
    if (!m.userData.uvUnit) m.userData.uvUnit = unit
    pair(s).then(([map, nrm]) => {
      if (!map) return
      const k = m.userData.uvUnit / s.tile
      m.map = rep(map, k, k)
      if (m.emissiveMap) m.emissiveMap = m.map
      m.color.copy(tintOf(color, s.avg))
      contrastPatch(m, midOf(m.color, s.avg), contrast)
      // Без сетки повторов (look3d-notile.js): вариант плитки по шуму мира и мягкий тон ±6 %, без пятен грязи.
      if (o.notile !== false) notilePatch(m, { tier: o.quality || 'high', stone: s.stone })
      m.normalMap = nrm ? rep(nrm, k, k) : null
      if (nrm && m.normalScale) m.normalScale.set(bump, bump)
      m.userData.texTile = s.tile
      m.needsUpdate = true
    })
    return true
  }

  // Дорога L.road: { kind, lanes, width, len, tile (шаг дороги вдоль), path (цвет настила моста),
  // texLook, mask (холст дороги кодом: прозрачные края грунтовки) }.
  api.road = (mesh, r) => {
    const s = api.forRoad(r.kind)
    if (!s || !mesh) return false
    const m = mesh.material
    // Плитка текстуры своя (крупные плиты моста), дорога переезжает кратным ей шагом (roadTile).
    const rt = roadTile(r.tile, s.tile), T = rt.tile
    mesh.userData.tile = rt.snap
    // Цвет: камень (плиты, мостовая) к камню сеттинга, доски к дереву, остальное к «тропе» палитры.
    const color = s.stone ? stoneColor(p) : r.kind === 'planks' ? mix(p.wood || p.path, p.path, 0.4) : r.path || p.path
    pair(s).then(([map, nrm]) => {
      if (!map) return
      const u = r.width / T, v = r.len / T
      if (r.mask) {
        const mk = maskOf(r.mask)
        if (mk) { mk.repeat.set(1, r.len / r.tile); m.alphaMap = mk }
      }
      m.map = rep(map, u, v)
      m.color.copy(tintOf(color, s.avg))
      contrastPatch(m, midOf(m.color, s.avg), contrast)
      m.normalMap = nrm ? rep(nrm, u, v) : null
      if (nrm && m.normalScale) m.normalScale.set(bump, bump)
      if (LINED[r.kind]) overlay(mesh, r)
      m.needsUpdate = true
    })
    return true
  }

  // Края грунтовки: белое там, где у холста дороги кодом есть цвет (alphaMap берёт зелёный канал).
  function maskOf(src) {
    const d = globalThis.document
    if (!d || !src || !src.width) return null
    const c = d.createElement('canvas')
    c.width = src.width; c.height = src.height
    const x = c.getContext('2d')
    if (!x) return null
    x.drawImage(src, 0, 0)
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height)
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#000000'; x.fillRect(0, 0, c.width, c.height)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }

  // Разметка кодом прозрачным слоем над дорогой (тот же меш-плоскость, чуть ближе к камере).
  function overlay(mesh, r) {
    const lines = roadTexture(r.texLook || look, r.kind, r.lanes, { lines: true })
    const om = styleMaterial({ ...look, rim: 0 }, '#ffffff')
    om.map = lines.map
    om.map.repeat.set(1, r.len / r.tile)
    om.alphaTest = 0.5
    om.polygonOffset = true; om.polygonOffsetFactor = -4; om.polygonOffsetUnits = -4
    const ov = new THREE.Mesh(mesh.geometry, om)
    ov.receiveShadow = true
    ov.raycast = () => {}
    ov.userData.texlibLines = true
    mesh.add(ov)
  }

  // Материал склеек деталей (look3d-parts.js materialFor): null, если у склейки нет поверхностей
  // с текстурой в библиотеке. Картинки грузятся по первой нужной склейке, только свои.
  const parts = list.filter((s) => s.id)
  const U = {}
  let pmat = null
  api.material = (baseMat, g) => {
    if (!parts.length || !g || !g.attributes || !g.attributes.surf) return null
    const ids = g.userData.surfIds || (g.userData.surfIds = idsOf(g.attributes.surf.array))
    const use = parts.filter((s) => ids.includes(s.id))
    if (!use.length) return null
    if (!pmat) pmat = surfaceMaterial(baseMat, parts, U, contrast)
    for (const s of use) {
      if (s.asked) continue
      s.asked = true
      file(s.key + '.jpg', true).then((t) => { if (t) { U['uSurfMap' + s.id].value = t; U['uSurfK' + s.id].value = 1 } })
    }
    return pmat
  }
  return api
}
