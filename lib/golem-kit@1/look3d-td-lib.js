/*
 * look3d-td-lib.js: модели «защиты башнями» (папка golem-td@1 рядом с набором: части башен, орудия, деревья и камни
 * Kenney Tower Defense Kit, CC0; собирает scripts/golem-td-lib.mjs). Грузится тем же загрузчиком паков, что мир
 * (look3d-world-lib.js); экран загрузки ждёт. Нет папки (архив без моделей, файл без сервера) или ?gtd=0 — null,
 * башни остаются фигурами из деталей (genre-td-towers3d.js).
 *
 *   const lib = await loadTdLib()       // { geo(name), info(name), has(name) } или null
 */
import { loadWorldLib, worldBase } from './look3d-world-lib.js'

export const TD_DIR = 'golem-td@1'
export const TD_PACKS = ['towers', 'decor']

/** Адрес папки golem-td@1: рядом с golem-kit@1 или lib/ у страницы. */
export function tdBase(here, doc) {
  const w = worldBase(here, doc)
  return w ? w.replace(/golem-world@1\/$/, TD_DIR + '/') : null
}

let shared = null
export function loadTdLib() {
  if (shared) return shared
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
    if (q && /^(0|off|no)$/.test(q.get('gtd') || '')) return (shared = Promise.resolve(null))
  } catch (_) {}
  const base = tdBase(import.meta.url, typeof document !== 'undefined' ? document : null)
  shared = base ? loadWorldLib(TD_PACKS, [], { base }) : Promise.resolve(null)
  return shared
}
