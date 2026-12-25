/*
 * genre-builder-town.js: стартовый посёлок движка «стройка» (Дима 01.12.2026: карта на старте не пустая, город сверху
 * сразу читается городом). Без DOM: зовёт genre-builder-sim.js в reset, если тема не просит пустую (town: false).
 *
 *   const lots = starterTown(T, { W, H, hall, ok(def, x, z), add(def, x, z) })   // клетки стоянки (индексы z * W + x)
 *
 * Квартал под главным зданием по решётке дорог бота (genre-builder-bot.js: ряды через два от первой дороги, столбцы
 * через три), чтобы не отнять у него места: две улицы вниз, поперечная, стоянка 2x2 из клеток дороги (на ней стоят
 * машины, genre-builder-life.js), два дома в квартале и один у главного здания самым дешёвым жильём темы, сквер, если
 * есть украшение. Что не встало (вода, лес, край карты), пропускается: посёлок меньше, игра та же.
 */
const price = (d) => Object.values(d.cost || {}).reduce((a, v) => a + v, 0)

export function starterTown(T, w) {
  const defs = T.defs, road = defs.find((d) => d.role === 'road')
  const house = defs.filter((d) => d.role === 'house' && d.pop && d.size === 1 && d.place === 'land' && !d.unlock).sort((a, b) => price(a) - price(b))[0]
  const decor = defs.find((d) => d.role === 'decor' && d.size === 1 && d.place === 'land' && !d.unlock)
  const x0 = w.hall.x - 1, z0 = w.hall.z + w.hall.def.size
  const put = (def, x, z) => (def && w.ok(def, x, z) ? (w.add(def, x, z), true) : false)
  // Улицы квартала: столбцы x0 и x0 + 4 вниз на три клетки, поперечная на третьей.
  for (let k = 1; k <= 3; k++) { put(road, x0, z0 + k); put(road, x0 + 4, z0 + k) }
  for (let k = 1; k <= 3; k++) put(road, x0 + k, z0 + 3)
  // Стоянка: четыре клетки дороги в квартале, только целиком.
  const lot = [[x0 + 1, z0 + 1], [x0 + 2, z0 + 1], [x0 + 1, z0 + 2], [x0 + 2, z0 + 2]], lots = []
  if (lot.every(([x, z]) => w.ok(road, x, z))) for (const [x, z] of lot) { w.add(road, x, z); lots.push(z * w.W + x) }
  if (house) { put(house, x0 + 3, z0 + 1); put(house, x0 + 3, z0 + 2); put(house, x0 + w.hall.def.size + 1, z0 - 1) || put(house, x0 - 1, z0 - 1) }
  if (decor) put(decor, x0 - 1, z0 + 1)
  return lots
}
