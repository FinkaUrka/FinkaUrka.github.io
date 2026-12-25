/*
 * look3d-city-lib.js: модели города (папка golem-city@1 рядом с набором: дома, дальние дома, машины, мелочи улицы
 * Kenney, CC0; собирает scripts/golem-city-lib.mjs). Загрузка один раз на страницу, экран загрузки ждёт её
 * (Golem.loading); не пришла — null, игра остаётся с прежними фигурами.
 *
 *   const lib = await loadCityLib()      // null, если папки нет (архив без моделей, файл открыт без сервера)
 *   lib.geo('house_a')                    // BufferGeometry в метрах: position, normal, color (линейные), _slot
 *   lib.wheel('sedan'), lib.info('sedan') // колесо машины и запись манифеста (size, wheels, main, kind, floors)
 *   lib.names('houses')                   // имена моделей пака
 * Метка вершины _slot: 1 — главный цвет (стена, краска машины), 3 — стекло.
 */
import * as THREE from 'three'

export const CITY_DIR = 'golem-city@1'
export const CITY_PACKS = ['houses', 'far', 'cars', 'props']

const gltfModule = () => import('three/addons/loaders/GLTFLoader.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/loaders/GLTFLoader.js', import.meta.url).href))
const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)

/** Адрес папки моделей города: рядом с golem-kit@1 (lib/golem-city@1/) или lib/ у страницы (архив игры). */
export function cityBase(here, doc) {
  const u = String(here || '').replace(/[?#].*$/, '')
  if (/\/golem-kit@[^/]+\/[^/]*$/.test(u)) return new URL('../' + CITY_DIR + '/', u).href
  try { return new URL('lib/' + CITY_DIR + '/', doc && doc.baseURI).href } catch (_) { return null }
}

// Геометрия файла (квантованная, со своей матрицей узла) -> обычные Float32 в метрах.
export function bakeGeometry(src, m) {
  const g = new THREE.BufferGeometry(), P = src.attributes.position, n = P.count
  const pos = new Float32Array(n * 3), v = new THREE.Vector3()
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const N = src.attributes.normal
  if (N) {
    const nm = new THREE.Matrix3().getNormalMatrix(m), nrm = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z }
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  }
  const C = src.attributes.color, col = new Float32Array(n * 3).fill(1)
  if (C) for (let i = 0; i < n; i++) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i) }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const S = src.attributes._slot, slot = new Uint8Array(n)
  if (S) for (let i = 0; i < n; i++) slot[i] = Math.round(S.getX(i))
  g.setAttribute('_slot', new THREE.BufferAttribute(slot, 1))
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1))
  g.computeBoundingBox(); g.computeBoundingSphere()
  return g
}

let shared = null
/** Модели города: обещание lib или null. Один раз на страницу. */
export function loadCityLib(o = {}) {
  if (shared) return shared
  shared = held((async () => {
    try {
      const base = o.base || cityBase(import.meta.url, typeof document !== 'undefined' ? document : null)
      if (!base || typeof fetch !== 'function') return null
      const man = await fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : null))
      if (!man || !man.packs) return null
      const { GLTFLoader } = await gltfModule()
      const loader = new GLTFLoader(), geo = new Map(), wheels = new Map()
      await Promise.all(CITY_PACKS.filter((k) => man.packs[k]).map(async (k) => {
        const g = await loader.loadAsync(base + man.packs[k].file)
        g.scene.updateMatrixWorld(true)
        g.scene.traverse((n) => {
          if (!n.isMesh) return
          const name = n.name.replace(/_\d+$/, '')
          const out = bakeGeometry(n.geometry, n.matrixWorld)
          // Узел колеса «имя__wheel» (точку в имени узла GLTFLoader вырезает).
          if (/__wheel$/.test(name)) wheels.set(name.replace(/__wheel$/, ''), out)
          else geo.set(name, out)
          n.geometry.dispose()
        })
      }))
      return {
        man,
        geo: (name) => geo.get(name) || null,
        wheel: (name) => wheels.get(name) || null,
        info: (name) => man.models[name] || null,
        names: (pack) => (man.packs[pack] ? man.packs[pack].models.filter((n) => geo.has(n)) : []),
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('golem-city: модели города не загрузились, остаются фигуры', e && e.message ? e.message : e)
      return null
    }
  })())
  return shared
}

/**
 * Склейка экземпляров геометрий в одну: list [{ geo, m (Matrix4), color(i, slot, rgb, x, y, z) -> правит rgb, glow(i, slot, p) -> 0..1,
 * surf(slot) -> номер поверхности реализма (необязательно) }].
 * Вершины в мире, нормали через матрицу нормалей (растяжение вдоль x у домов), атрибут glow для материала стиля; surf —
 * атрибут surf (look3d-real.js), если он есть хоть у одного экземпляра.
 */
export function mergeInto(list) {
  let nv = 0, ni = 0
  for (const it of list) { nv += it.geo.attributes.position.count; ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), glw = new Float32Array(nv), idx = new Uint32Array(ni)
  const sf = list.some((it) => it.surf) ? new Float32Array(nv) : null
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(), rgb = [0, 0, 0]
  let vo = 0, io = 0
  for (const it of list) {
    const g = it.geo, P = g.attributes.position.array, N = g.attributes.normal ? g.attributes.normal.array : null, C = g.attributes.color.array, S = g.attributes._slot.array, n = g.attributes.position.count
    nm.getNormalMatrix(it.m)
    for (let i = 0; i < n; i++) {
      v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(it.m)
      const o = (vo + i) * 3
      pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z
      if (N) { v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyMatrix3(nm).normalize(); nrm[o] = v.x; nrm[o + 1] = v.y; nrm[o + 2] = v.z } else nrm[o + 1] = 1
      rgb[0] = C[i * 3]; rgb[1] = C[i * 3 + 1]; rgb[2] = C[i * 3 + 2]
      if (it.color) it.color(i, S[i], rgb, pos[o], pos[o + 1], pos[o + 2])
      col[o] = rgb[0]; col[o + 1] = rgb[1]; col[o + 2] = rgb[2]
      glw[vo + i] = it.glow ? it.glow(S[i], pos[o], pos[o + 1], pos[o + 2]) : 0
      if (sf) sf[vo + i] = it.surf ? it.surf(S[i]) : 0
    }
    if (g.index) { const I = g.index.array; for (let k = 0; k < I.length; k++) idx[io + k] = vo + I[k]; io += I.length } else { for (let k = 0; k < n; k++) idx[io + k] = vo + k; io += n }
    vo += n
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setAttribute('glow', new THREE.BufferAttribute(glw, 1))
  if (sf) out.setAttribute('surf', new THREE.BufferAttribute(sf, 1))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingBox(); out.computeBoundingSphere()
  return out
}

/** Перекраска главного места (_slot 1) в цвет tint с сохранением светотени модели: яркость к главному цвету. */
export function tintSlot(geo, tint, mainLum = 0.85, slotWanted = 1) {
  const g = geo.clone(), C = g.attributes.color.array.slice(), S = g.attributes._slot.array
  for (let i = 0; i < S.length; i++) {
    if (S[i] !== slotWanted) continue
    const l = (0.2126 * C[i * 3] + 0.7152 * C[i * 3 + 1] + 0.0722 * C[i * 3 + 2]) / mainLum
    C[i * 3] = tint.r * l; C[i * 3 + 1] = tint.g * l; C[i * 3 + 2] = tint.b * l
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  return g
}
/** Яркость главного цвета манифеста (hex sRGB) в линейных каналах. */
export function lumOf(hex) {
  const c = new THREE.Color(hex || '#ffffff')
  return Math.max(0.05, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b)
}
