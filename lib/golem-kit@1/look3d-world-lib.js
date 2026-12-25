/*
 * look3d-world-lib.js: модели мира движка «3D-мир из-за спины» (папка golem-world@1 рядом с набором: природа,
 * двор, кладбище, деревня, лагерь, предметы — Kenney, CC0; собирает scripts/golem-world-lib.mjs) и модели города
 * (golem-city@1, look3d-city-lib.js). Грузятся только нужные виду паки; экран загрузки ждёт (Golem.loading). Не
 * пришли — null, мир остаётся со своими деталями (genre-world-scene.js рисует запасные фигуры).
 *
 *   const lib = await loadWorldLib(['nature', 'grave'], ['props'])   // паки мира и паки города
 *   lib.geo('stone_cross'), lib.geo('c:lamp')                         // BufferGeometry в метрах (color, _slot)
 *   lib.info(name)
 */
import { bakeGeometry, cityBase } from './look3d-city-lib.js'

export const WORLD_DIR = 'golem-world@1'
const gltfModule = () => import('three/addons/loaders/GLTFLoader.js')
  .catch(() => import(new URL('../three@0.170.0/examples/jsm/loaders/GLTFLoader.js', import.meta.url).href))
const held = (p) => (globalThis.Golem && typeof globalThis.Golem.loading === 'function' ? globalThis.Golem.loading(p) : p)

/** Адрес папки golem-world@1: рядом с golem-kit@1 или lib/ у страницы (архив игры). */
export function worldBase(here, doc) {
  const c = cityBase(here, doc)
  return c ? c.replace(/golem-city@1\/$/, WORLD_DIR + '/') : null
}

const packs = new Map()
let loaderP = null
async function loadPack(base, man, pack, prefix) {
  const key = base + pack
  if (packs.has(key)) return packs.get(key)
  const p = (async () => {
    const out = new Map()
    if (!man || !man.packs || !man.packs[pack]) return out
    if (!loaderP) loaderP = gltfModule().then((m) => new m.GLTFLoader())
    const loader = await loaderP
    const g = await loader.loadAsync(base + man.packs[pack].file)
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((n) => {
      if (!n.isMesh) return
      const name = n.name.replace(/_\d+$/, '')
      if (/__wheel$/.test(name)) return
      out.set(prefix + name, bakeGeometry(n.geometry, n.matrixWorld))
      n.geometry.dispose()
    })
    return out
  })()
  packs.set(key, p)
  return p
}
const mans = new Map()
const manOf = (base) => { if (!mans.has(base)) mans.set(base, fetch(base + 'manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)); return mans.get(base) }

/** Модели мира: обещание lib или null (папки нет, файл без сервера). */
export function loadWorldLib(worldPacks = [], cityPacks = [], o = {}) {
  return held((async () => {
    try {
      if (typeof fetch !== 'function') return null
      const here = import.meta.url, doc = typeof document !== 'undefined' ? document : null
      const wb = o.base || worldBase(here, doc), cb = o.cityBase || cityBase(here, doc)
      const [wm, cm] = await Promise.all([wb ? manOf(wb) : null, cb && cityPacks.length ? manOf(cb) : null])
      if (!wm) return null
      const maps = await Promise.all([
        ...worldPacks.map((k) => loadPack(wb, wm, k, '')),
        ...(cm ? cityPacks.map((k) => loadPack(cb, cm, k, 'c:')) : []),
      ])
      const geo = new Map()
      for (const m of maps) for (const [k, v] of m) geo.set(k, v)
      return {
        geo: (name) => geo.get(name) || null,
        info: (name) => (name.startsWith('c:') ? (cm && cm.models[name.slice(2)]) : wm.models[name]) || null,
        has: (name) => geo.has(name),
        count: geo.size,
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('golem-world: модели мира не загрузились, остаются фигуры', e && e.message ? e.message : e)
      return null
    }
  })())
}
