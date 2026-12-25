/*
 * genre-blocks-save.js: сохранение мира из блоков (genre-blocks.js) в Golem.store. Без three и DOM.
 *
 * Мир не хранится целиком: он строится заново по зерну, а в хранилище лежат только правки (клетка и новый блок)
 * и состояние героя. Предел хранилища в кадре сайта 16 384 знака на ключ и 65 536 на всё (golem-kit.js), поэтому
 * правки пишутся коротко: клетки по возрастанию, разница с прошлой клеткой числом переменной длины (5 бит на
 * знак и знак продолжения), блок одним знаком; строка режется на PARTS кусков по PART знаков. Не влезло: over,
 * сохраняются первые по порядку клеток (движок говорит игроку один раз).
 *
 *   encodeEdits(Map место -> блок) -> { parts: [строка, ...], over }      decodeEdits(parts) -> [[место, блок], ...]
 *   themeSig(T) -> строка: мир темы тот же, что у сохранения (иначе сохранение не подходит)
 */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const VAL = new Map([...ABC].map((c, i) => [c, i]))
export const PART = 15000, PARTS = 3
export const SAVE_V = 1

export function encodeEdits(edits) {
  const keys = [...edits.keys()].sort((a, b) => a - b)
  let s = '', last = 0, over = false
  for (const k of keys) {
    let d = k - last, piece = ''
    do { const v = d & 31; d = Math.floor(d / 32); piece += ABC[v | (d > 0 ? 32 : 0)] } while (d > 0)
    piece += ABC[edits.get(k) & 63]
    if (s.length + piece.length > PART * PARTS) { over = true; break }
    s += piece; last = k
  }
  const parts = []
  for (let i = 0; i < s.length; i += PART) parts.push(s.slice(i, i + PART))
  return { parts, over, count: keys.length }
}

export function decodeEdits(parts) {
  const s = (Array.isArray(parts) ? parts : []).filter((p) => typeof p === 'string').join(''), out = []
  let i = 0, last = 0
  while (i < s.length) {
    let d = 0, mul = 1, v
    do { v = VAL.get(s[i++]); if (v === undefined) return out; d += (v & 31) * mul; mul *= 32 } while (v & 32 && i < s.length)
    const id = VAL.get(s[i++])
    if (id === undefined) return out
    last += d
    out.push([last, id])
  }
  return out
}

// Подпись мира темы: зерно, размер, биомы, поправки рельефа, свои блоки, число реликвий; с world.physics в мире
// есть гравий, поэтому подпись другая (у прежних тем она прежняя).
export function themeSig(T) {
  const w = T.world, find = T.goals.find((g) => g.type === 'find')
  const s = [SAVE_V, T.seed, T.mode, w.biomes.join('+'), w.size, w.hills, w.water, w.trees, w.ores, w.caves ? 1 : 0, find ? find.count : 0, T.reg.blocks.filter((b) => b && b.own).map((b) => b.key).join(',')].join('|') + (w.physics ? '|p' : '')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 0).toString(36)
}
