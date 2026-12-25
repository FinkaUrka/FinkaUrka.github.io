/*
 * genre-fps-tac-gold.js: the gold of a tactical match and the gun paints it buys (theme tactical.gold, on by default).
 * No three, no DOM: the store is Golem.store (get, set), tests give a plain object.
 *
 *   tacGoldOf(won, kills, rounds) -> gold of one match: GOLD.win or GOLD.lose, + GOLD.kill a kill of the hero,
 *                                   + GOLD.round a round won (bomb); not more than GOLD.cap
 *   tacHeroKills(rows, fallback)  -> the kills of the hero as the table counts them (the row with me: true); the
 *                                   blast of the charge is nobody's kill there, so the gold and the table agree
 *   const W = makeGold(store)       W.gold, W.paint, W.owns(id), W.add(n), W.pick(id) -> { ok, why, price, have }
 *   TAC_PAINTS                      [{ id, price, swatch: [main, light] }]: the paints of look3d-guns.js PAINTS (steel
 *                                   is free and owned), the swatch colours of the lobby strip
 *   paintName(id, lang)             the name in the lobby
 *
 * The lobby (genre-fps-tac-lobby.js paints) shows the gold and a strip of paints: a tap puts a paint on the gun of the
 * lobby to look at, an owned one is put on at once; a new one is bought only by its button. The view of the gun in
 * the hands (genre-fps-view.js) and in the lobby takes T.tac.paint.
 */
export const GOLD = { win: 30, lose: 10, kill: 2, round: 4, cap: 90 }
export const TAC_PAINTS = [
  { id: 'steel', price: 0, swatch: ['#434854', '#8d95a6'] }, { id: 'sand', price: 120, swatch: ['#a8916c', '#d8c39a'] },
  { id: 'forest', price: 200, swatch: ['#4c5a38', '#8a9a6a'] }, { id: 'arctic', price: 300, swatch: ['#cfd7df', '#f4f7fa'] },
  { id: 'crimson', price: 450, swatch: ['#8a272d', '#d0545a'] }, { id: 'gilded', price: 800, swatch: ['#caa346', '#f3d77a'] },
]
const NAMES = {
  ru: { steel: 'Сталь', sand: 'Пустыня', forest: 'Лес', arctic: 'Снег', crimson: 'Багрянец', gilded: 'Позолота' },
  en: { steel: 'Steel', sand: 'Desert', forest: 'Forest', arctic: 'Arctic', crimson: 'Crimson', gilded: 'Gilded' },
  pt: { steel: 'Aço', sand: 'Deserto', forest: 'Floresta', arctic: 'Ártico', crimson: 'Carmesim', gilded: 'Dourado' },
}
const KEY = { gold: 'tacGold', own: 'tacPaints', paint: 'tacPaint' }
const int = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0)

export const paintName = (id, lang) => (NAMES[lang] || NAMES.en)[id] || id
export const paintOf = (id) => TAC_PAINTS.find((p) => p.id === id) || null

export function tacHeroKills(rows, fallback) {
  const me = Array.isArray(rows) ? rows.find((r) => r && r.me) : null
  return me ? int(me.kills) : int(fallback)
}

export function tacGoldOf(won, kills, rounds) {
  const n = (won ? GOLD.win : GOLD.lose) + GOLD.kill * int(kills) + GOLD.round * int(rounds)
  return Math.min(GOLD.cap, n)
}

export function makeGold(store) {
  const S = store && typeof store.get === 'function' ? store : { get: (k, d) => d, set() {} }
  const read = () => {
    const own = S.get(KEY.own, null)
    const list = Array.isArray(own) ? own.filter((id) => paintOf(id)) : []
    if (!list.includes('steel')) list.unshift('steel')
    const cur = S.get(KEY.paint, 'steel')
    return { gold: int(S.get(KEY.gold, 0)), own: list, paint: list.includes(cur) ? cur : 'steel' }
  }
  return {
    get gold() { return read().gold },
    get paint() { return read().paint },
    owns: (id) => read().own.includes(id),
    add(n) { const g = read().gold + int(n); S.set(KEY.gold, g); return g },
    // The lobby pick: an owned paint is put on; a new one is bought when the gold is enough, else nothing changes.
    pick(id) {
      const p = paintOf(id), r = read()
      if (!p) return { ok: false, why: 'unknown', price: 0, have: r.gold }
      if (r.own.includes(id)) { S.set(KEY.paint, id); return { ok: true, why: 'own', price: 0, have: r.gold } }
      if (r.gold < p.price) return { ok: false, why: 'gold', price: p.price, have: r.gold }
      S.set(KEY.gold, r.gold - p.price)
      S.set(KEY.own, r.own.concat(id))
      S.set(KEY.paint, id)
      return { ok: true, why: 'bought', price: p.price, have: r.gold - p.price }
    },
  }
}
