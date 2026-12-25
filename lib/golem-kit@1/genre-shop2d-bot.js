/*
 * genre-shop2d-bot.js: бот игрока движка «мастерская, магазин, кухня» (genre-shop2d.js). Жмёт те же кнопки, что игрок
 * на клавиатуре: ящики 1-7 (s0..s6), станции A S D F (t0..t3), подносы Q W E R (p0..p3), мусор X (trash). Сервер
 * проверяет им игру, тесты гоняют его на node.
 *
 * Как играет: отдаёт готовый поднос гостю; выбрасывает подгоревшее; раздаёт подносы под заказы (самый нетерпеливый
 * гость первым), лишнее с подноса выбрасывает; готовое со станции кладёт на свой поднос; ставит на станцию то, чего
 * заказам не хватает; детали из ящиков кладёт на выбранный поднос (сначала выбирает его).
 *
 *   const brain = makeBrain(T, skill)   brain.decide(sim) -> 's2' | 't0' | 'p1' | 'trash' | null   actionCmd(a) -> команда
 */
import { recipeOf } from './genre-shop2d-sim.js'

export const ACTIONS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 't0', 't1', 't2', 't3', 'p0', 'p1', 'p2', 'p3', 'trash']
export const KEYS = {
  s0: ['Digit1', 'Numpad1'], s1: ['Digit2', 'Numpad2'], s2: ['Digit3', 'Numpad3'], s3: ['Digit4', 'Numpad4'], s4: ['Digit5', 'Numpad5'], s5: ['Digit6', 'Numpad6'], s6: ['Digit7', 'Numpad7'],
  t0: ['KeyA'], t1: ['KeyS'], t2: ['KeyD'], t3: ['KeyF'], p0: ['KeyQ'], p1: ['KeyW'], p2: ['KeyE'], p3: ['KeyR'], trash: ['KeyX', 'Backspace', 'Delete'],
}
export const KEY_LABEL = { s: ['1', '2', '3', '4', '5', '6', '7'], t: ['A', 'S', 'D', 'F'], p: ['Q', 'W', 'E', 'R'], trash: 'X' }

export function actionCmd(a) {
  if (a === 'trash') return { kind: 'trash' }
  const m = /^([stp])(\d)$/.exec(String(a || ''))
  if (!m) return null
  return { kind: m[1] === 's' ? 'src' : m[1] === 't' ? 'st' : 'plate', i: +m[2] }
}

const count = (list) => { const m = {}; for (const p of list) m[p] = (m[p] || 0) + 1; return m }
// Чего не хватает подносу до рецепта (null: на подносе лишнее).
function missing(recipe, parts) {
  const need = count(recipe.parts), have = count(parts), out = []
  for (const k of Object.keys(have)) if ((need[k] || 0) < have[k]) return null
  for (const k of Object.keys(need)) for (let i = have[k] || 0; i < need[k]; i++) out.push(k)
  return out
}

export function makeBrain(T, skill = 1) {
  let rnd = 9001
  const R = () => { rnd = (rnd * 1103515245 + 12345) >>> 0; return rnd / 4294967296 }
  function decide(sim) {
    const S = sim.S, rec = T.recipes
    if (S.over) return null
    // Небольшая ошибка среднего игрока: иногда пропускает ход.
    if (skill < 1 && R() > 0.5 + skill * 0.5) return null
    // 1. Готовый поднос, который кто-то ждёт: отдать.
    const wait = S.custs.filter((c) => c.state === 'wait').sort((a, b) => a.pat / a.max - b.pat / b.max)
    for (const c of wait) for (let k = 0; k < c.items.length; k++) {
      if (c.done[k]) continue
      const pi = S.plates.findIndex((p) => recipeOf(rec, p.parts) === c.items[k])
      if (pi >= 0) return 'p' + pi
    }
    // 2. Подгоревшее со станции: выбросить.
    for (let j = 0; j < S.stations.length; j++) if (S.stations[j].slots.some((s) => s.state === 'burnt')) return 't' + j
    // 3. Нужные рецепты по срочности (ждущие, потом идущие к прилавку) и подносы под них.
    const needs = []
    for (const c of wait.concat(S.custs.filter((c) => c.state === 'in'))) c.items.forEach((r, k) => { if (!c.done[k]) needs.push(r) })
    const plateOf = new Array(S.plates.length).fill(-1), used = new Set()
    S.plates.forEach((p, pi) => {
      if (!p.parts.length) return
      const k = needs.findIndex((r, n) => !used.has(n) && missing(rec[r], p.parts))
      if (k >= 0) { used.add(k); plateOf[pi] = needs[k] }
    })
    // Лишнее на подносе (никому не нужно): выбрать и выбросить.
    const stale = S.plates.findIndex((p, pi) => p.parts.length && plateOf[pi] < 0)
    if (stale >= 0 && needs.length) return S.sel === stale ? 'trash' : 'p' + stale
    needs.forEach((r, n) => { if (used.has(n)) return; const pi = plateOf.findIndex((v, i) => v < 0 && !S.plates[i].parts.length); if (pi >= 0) { plateOf[pi] = r; used.add(n) } })
    // Что нужно со станций: всего по заказам минус то, что уже на подносах.
    const want = {}
    const wantAll = (list) => { for (const m of list) want[m] = (want[m] || 0) + 1 }
    S.plates.forEach((p, pi) => { if (plateOf[pi] >= 0) wantAll(missing(rec[plateOf[pi]], p.parts) || []) })
    needs.forEach((r, n) => { if (!used.has(n)) wantAll(rec[r].parts) })
    // 4. Готовое со станции на свой поднос.
    for (let pi = 0; pi < S.plates.length; pi++) {
      const r = plateOf[pi]
      if (r < 0) continue
      const miss = missing(rec[r], S.plates[pi].parts) || []
      for (const m of miss) {
        const j = S.stations.findIndex((st) => st.out === m && st.slots.some((s) => s.state === 'ready'))
        if (j >= 0) return S.sel === pi ? 't' + j : 'p' + pi
      }
    }
    // 5. Поставить на станцию то, чего не хватает (с учётом того, что уже готовится).
    for (const st of S.stations) {
      const have = S.stations.filter((q) => q.out === st.out).reduce((a, q) => a + q.slots.filter((s) => s.state === 'cook' || s.state === 'ready').length, 0)
      if ((want[st.out] || 0) > have && st.slots.some((s) => s.state === 'idle')) { const i = S.sources.indexOf(st.in); if (i >= 0) return 's' + i }
    }
    // 6. Детали из ящиков на свой поднос.
    for (let pi = 0; pi < S.plates.length; pi++) {
      const r = plateOf[pi]
      if (r < 0) continue
      const miss = missing(rec[r], S.plates[pi].parts) || []
      for (const m of miss) {
        if (S.stations.some((st) => st.out === m)) continue
        const i = S.sources.indexOf(m)
        if (i >= 0) return S.sel === pi ? 's' + i : 'p' + pi
      }
    }
    return null
  }
  return { decide }
}
