/*
 * genre-topdown-city-biz.js: бизнесы города (genre-topdown-city.js) без three и DOM.
 *
 * Бизнес: место плана с видом biz (поля name, look, price, income, every из темы city.businesses). Купить: постоять
 * у входа пешком DEAL секунд, когда денег хватает (не хватает: событие noCash с ценой, вход остывает 4 с). Свой
 * бизнес платит доход раз в every секунд (событие cash с why 'income'), на карте и над входом знак владельца.
 * Бизнес не грабится вовсе (грабятся только магазин и банк), значит и свой не ограбить; тревоги, охраны и розыска
 * у входа нет.
 * Состояние в K (состояние города): owned [номера мест], deal { i, t, need } идёт сделка, bizT [с до дохода].
 * События: bought { i, name, price, income, every, x, z, n (сколько своих), m (сколько всего) }.
 *   const biz = makeBiz(core); biz.reset(); biz.at(i, pl, dt) у входа; biz.step(dt) доход
 */
export const DEAL = 1.5

export function makeBiz(core) {
  const { c, emit } = core
  // Номера мест-бизнесов в плане города.
  const list = []
  c.places.forEach((p, i) => { if (p.kind === 'biz') list.push(i) })
  let K = null
  const owns = (i) => K.owned.includes(i)
  // Герой у входа бизнеса i (место pl не остывает): сделка идёт, пока он стоит пешком.
  function at(i, pl, dt) {
    if (owns(i) || K.car || core.S().won) return
    if (K.money < pl.price) { K.cool[i] = 4; K.deal = null; core.spend(pl.price); return }
    if (!K.deal || K.deal.i !== i) K.deal = { i, t: 0, need: DEAL }
    if ((K.deal.t += dt) < DEAL) return
    K.deal = null
    if (!core.spend(pl.price)) return
    K.owned.push(i); K.bizT[i] = pl.every
    emit('bought', { i, name: pl.name, price: pl.price, income: pl.income, every: pl.every, x: pl.x, z: pl.z, n: K.owned.length, m: list.length })
  }
  return {
    list, at, owns,
    reset() { K = core.K; K.owned = []; K.deal = null; K.bizT = c.places.map(() => 0) },
    // Доход своих бизнесов; сделка рвётся, когда герой отошёл от входа или сел в машину.
    step(dt) {
      if (K.deal && (K.at !== K.deal.i || K.car)) K.deal = null
      let sum = 0
      for (const i of K.owned) if ((K.bizT[i] -= dt) <= 0) { K.bizT[i] += c.places[i].every; sum += c.places[i].income }
      if (sum) core.earn(sum, 'income')
    },
    // Самый дешёвый ещё не купленный бизнес: место плана или null.
    cheapest() {
      let best = null
      for (const i of list) if (!owns(i) && (!best || c.places[i].price < best.price)) best = c.places[i]
      return best
    },
  }
}
