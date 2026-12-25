/*
 * genre-blocks-goal.js: цели движка «мир из блоков» (genre-blocks.js) по шагам темы. Без three и DOM.
 *
 * Шаги идут по очереди: gather (добыть или сделать предмет), build (поставить блоки), survive (пережить ночи
 * подряд), find (найти реликвии). Счёт шага:
 *   gather   сколько предмета получено с начала шага (то, что уже лежало в рюкзаке, в счёт);
 *   build    сколько поставленных игроком блоков стоит в мире сейчас (сломал свой блок — счёт меньше);
 *   survive  ночей подряд без гибели;
 *   find     найдено реликвий.
 * Последний шаг сделан: победа. Тема без шагов (sandbox): цели нет, победы нет.
 */
import { goalText } from './genre-blocks-theme.js'

export function makeGoal(T, sim) {
  const steps = T.goals
  const cur = () => (sim.S.free ? null : steps[sim.S.goal.i] || null)
  const need = (g) => (g.type === 'survive' ? g.nights : g.count)
  // Счёт шага сейчас.
  function have(g) {
    const S = sim.S
    if (g.type === 'gather') return Math.max(S.goal.got, sim.count(g.item))
    if (g.type === 'build') return sim.built(g.block)
    if (g.type === 'survive') return S.goal.got
    return S.found.length
  }
  function begin() {
    const S = sim.S, g = cur()
    S.goal.got = g && g.type === 'gather' ? sim.count(g.item) : 0
  }
  function check() {
    const S = sim.S
    for (let guard = 0; guard < steps.length + 1; guard++) {
      const g = cur()
      if (!g || S.won || S.lost) return
      if (have(g) < need(g)) return
      sim.emit('goal', { n: S.goal.i + 1, of: steps.length, kind: g.type, text: goalText(T, g, need(g)) })
      S.goal.i++
      S.score += 100
      begin()
      if (S.goal.i >= steps.length) { S.won = true; sim.emit('won', {}); return }
    }
  }
  return {
    cur, begin, check,
    // События игры: получен предмет, ночь пережита, герой погиб.
    got(key, n) { const g = cur(); if (g && g.type === 'gather' && g.item === key) sim.S.goal.got += n },
    dawn() { const g = cur(); if (g && g.type === 'survive') sim.S.goal.got++ },
    died() { const g = cur(); if (g && g.type === 'survive') sim.S.goal.got = 0 },
    snap() {
      const g = cur(), S = sim.S
      if (!g) return { i: S.goal.i, n: steps.length, type: 'sandbox', have: 0, need: 0, text: T.texts.sandbox }
      const h = Math.min(have(g), need(g))
      return { i: S.goal.i, n: steps.length, type: g.type, item: g.item || g.block || '', have: h, need: need(g), text: goalText(T, g, h) }
    },
  }
}
