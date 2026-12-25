/*
 * genre-builder-bot.js: бот-проходчик движка genre-builder.js. Видит только снимок игры (sim.snapshot(), он же
 * Golem.test.state) и тему; решает, что строить и где.
 *   const bot = makeBot(T, skill); const a = bot.decide(state, seconds)
 *   -> { act: 'place', id, x, z } | { act: 'repair', x, z } | { act: 'speed' } | { act: 'wait' }
 * Одна политика в браузере (genre-builder.js жмёт ею клавиши: здание, курсор, постройка) и на node (apply).
 * Порядок нужд: починка, энергия, ресурс в минусе, жильё под работников, цели «построить», защита при набегах,
 * доход, радость, рост. Место: у дороги ближе к центру; нет места, дорога туда, где больше свободных клеток.
 * skill 1 «уверенный»: сразу и с защитой заранее; 0.5 «средний»: решает реже, защиту строит только по цели.
 */
import { placeReason, sides, F } from './genre-builder-sim.js'

export function makeBot(T, skill = 1) {
  const defs = T.defs, road = defs.find((d) => d.role === 'road'), money = T.money
  const flows = T.res.filter((r) => r.flow).map((r) => r.id), stocks = T.res.filter((r) => !r.flow).map((r) => r.id)
  const danger = T.events.some((e) => e.type === 'raid' || e.type === 'disaster')
  const firstDanger = danger ? T.events.find((e) => e.type === 'raid' || e.type === 'disaster').day : 99
  const good = skill >= 0.9, every = good ? 0.25 : 1.2
  const makersOf = (r) => defs.filter((d) => d.role !== 'hall' && d.role !== 'road' && d.makes[r])
  const usedBy = (r) => defs.some((d) => d.uses[r])
  const need = { coast: defs.some((d) => d.place === 'coast'), forest: defs.some((d) => d.place === 'forest'), rock: defs.some((d) => d.place === 'rock') }
  let last = { act: 'wait' }, lastT = -9

  function decide(s, t) {
    if (t - lastT < every) return { act: 'wait' }
    lastT = t
    last = think(s)
    return last
  }

  function think(s) {
    const { W, H } = s, get = (x, z) => (x < 0 || z < 0 || x >= W || z >= H ? 'x' : s.grid[z * W + x])
    if (s.speed < 4) return { act: 'speed' }
    const have = (id) => s.b.filter((b) => defs[b[0]].id === id).length
    const open = (d) => s.unlocked.includes(d.id) && (!d.max || have(d.id) < d.max)
    const lacks = (cost) => Object.keys(cost).find((k) => (s.res[k] || 0) < cost[k]) || ''
    const hall = s.b.find((b) => defs[b[0]].role === 'hall'), hd = defs[hall[0]], hx = hall[1] + hd.size / 2, hz = hall[2] + hd.size / 2
    // Решётка дорог: ряды через два от первой дороги, столбцы через три; постройки встают между ними.
    const z0 = hall[2] + hd.size, x0 = hall[1] - 1
    const lattice = (x, z) => ((z - z0) % 3 + 3) % 3 === 0 || ((x - x0) % 4 + 4) % 4 === 0
    // Запас потока: выпуск минус спрос плюс то, что уже строится.
    const spare = (f) => (s.flows[f] ? s.flows[f][0] - s.flows[f][1] : 0) + s.b.reduce((n, b) => n + (b[4] & F.build ? defs[b[0]].makes[f] || 0 : 0), 0)
    const left = (k) => { const g = s.goals.find((x) => x[0] === k); return g ? g[1] < g[2] : false }
    // Починка повреждённого, если денег с запасом.
    for (const b of s.b) if (b[4] & F.dmg) { const c = Math.max(5, Math.ceil((defs[b[0]].cost[money] || 20) * 0.3)); if (s.money >= c * 2) return { act: 'repair', x: b[1], z: b[2] } }
    const wants = []
    const want = (list) => { for (const d of [].concat(list)) if (d && open(d) && !wants.includes(d)) wants.push(d) }
    const building = s.b.some((b) => b[4] & F.build && defs[b[0]].role !== 'road')
    for (const f of flows) if (spare(f) < 1) want(makersOf(f))
    for (const r of stocks) if (r !== money && usedBy(r) && (s.net[r] < 1 || (s.order && s.order.ask[r] > s.res[r] && s.net[r] < 4))) want(makersOf(r).sort((a, b) => b.makes[r] - a.makes[r]))
    const urgent = wants.length
    const houses = defs.filter((d) => d.role === 'house' && d.pop).sort((a, b) => b.pop - a.pop)
    const grow = left('pop') || s.jobs > s.cap - 2
    if (s.pop >= s.cap - 1 && grow) want(houses)
    for (const [k, , n] of s.goals) { const d = defs.find((x) => x.id === k); if (d && have(k) < n) want(d) }
    const non = s.b.filter((b) => defs[b[0]].role !== 'road').length
    if (danger && good && s.day >= firstDanger - 1 && have((defs.find((d) => d.role === 'defense') || {}).id) < 1 + Math.floor(non / 14)) want(defs.filter((d) => d.role === 'defense'))
    const earners = defs.filter((d) => d.role === 'work' && d.makes[money])
    const nHouse = s.b.filter((b) => defs[b[0]].role === 'house').length
    if (earners.reduce((n, d) => n + have(d.id), 0) < 1 + Math.floor(nHouse / 3)) want(earners)
    const decor = defs.filter((d) => d.role === 'decor')
    if (nHouse >= 4 && decor.reduce((n, d) => n + have(d.id), 0) < nHouse / 5) want(decor)
    if (grow) want(houses)
    if (left(money)) want(earners)
    if (building && s.money < 60) return { act: 'wait' }
    let far = null
    for (let i = 0; i < wants.length; i++) {
      let d = wants[i]
      // Нужного потока не хватит: сначала его станция; не хватает ресурса на цену (дерево): его добыча.
      const lack = flows.find((f) => d.needs[f] && spare(f) < d.needs[f] && !d.makes[f])
      if (lack) { const p = makersOf(lack).find(open); if (!p) continue; d = p }
      const r0 = lacks(d.cost)
      if (r0 && r0 !== money && s.net[r0] < 1) { const p = makersOf(r0).find(open); if (p && !lacks(p.cost)) d = p }
      const spots = spotsFor(d)
      // Нет места срочной постройке (поток, ресурс в минусе): сразу дорога к ней, остальное подождёт.
      if (!spots.length) { far = far || d; if (i < urgent || d !== wants[i]) break; continue }
      if (lacks(d.cost)) return { act: 'wait' }
      return { act: 'place', id: d.id, x: spots[0][0], z: spots[0][1] }
    }
    // Ни одной нужной постройке нет места: дорога к первой из них.
    const r = far && roadTo(far)
    return r && !lacks(road.cost) ? { act: 'place', id: road.id, x: r[0], z: r[1] } : { act: 'wait' }

    function touches(x, z, n) { return sides(x, z, n).some(([i, j]) => get(i, j) === '#' || get(i, j) === 'H') }
    // Клетки особого места (вода, лес, скалы), которые нужны другим постройкам: жильё там не ставим.
    function special(x, z, n, d) {
      if (d.place !== 'land') return 0
      let k = 0
      for (let j = z - 1; j <= z + n; j++) for (let i = x - 1; i <= x + n; i++) { const c = get(i, j); if ((c === '~' && need.coast) || (c === 'T' && need.forest) || (c === 'R' && need.rock)) k++ }
      return k
    }
    function spotsFor(d) {
      const out = [], all = []
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        if (placeReason(get, d, x, z, W, H) || (d.needs.road && !touches(x, z, d.size))) continue
        const cx = x + d.size / 2, cz = z + d.size / 2
        let score = -Math.hypot(cx - hx, cz - hz) - special(x, z, d.size, d) * 1.5
        if (d.guard) for (const b of s.b) { const e = defs[b[0]], dd = Math.hypot(b[1] + e.size / 2 - cx, b[2] + e.size / 2 - cz); if (e.role !== 'road' && dd <= d.guard) score += e.guard ? -4 : 1.2 }
        if (d.joy) for (const b of s.b) { const e = defs[b[0]]; if (e.role === 'house' && Math.max(Math.abs(b[1] + 0.5 - cx), Math.abs(b[2] + 0.5 - cz)) <= d.joy + 0.5) score += 1.5 }
        let onGrid = false
        for (let j = z; j < z + d.size; j++) for (let i = x; i < x + d.size; i++) if (lattice(i, j)) onGrid = true
        ;(onGrid ? all : out).push([x, z, score])
      }
      // Особое место (у воды, у леса) можно и на решётке, если иначе никак.
      return (out.length || d.place === 'land' ? out : all).sort((a, b) => b[2] - a[2])
    }
    // Новая клетка дороги: по решётке от сети, открывает больше мест, ближе к центру или к нужному месту.
    function roadTo(d) {
      const mark = d.place === 'coast' ? '~' : d.place === 'forest' ? 'T' : d.place === 'rock' ? 'R' : ''
      const goal = []
      if (mark) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (get(x, z) === mark) goal.push([x, z])
      let best = null, bs = -1e9
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        if (get(x, z) !== '.' || !touches(x, z, 1)) continue
        let free = 0
        for (let j = z - 1; j <= z + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (get(i, j) === '.' && !lattice(i, j)) free++
        // Без цели: по решётке и туда, где больше места; с целью (вода, лес, скалы): прямо к ней.
        let score = goal.length ? -Math.min(...goal.map(([i, j]) => Math.hypot(i - x, j - z))) * 3 + free * 0.2 + (lattice(x, z) ? 0.5 : 0)
          : free * 1.2 - Math.hypot(x + 0.5 - hx, z + 0.5 - hz) * 0.4 - special(x, z, 1, road) * 0.5 + (lattice(x, z) ? 6 : 0)
        if (score > bs) { bs = score; best = [x, z] }
      }
      return best
    }
  }
  return { decide, get last() { return last } }
}

// Действие бота прямо в игре (node, точки проверки): без курсора и клавиш.
export function apply(sim, a) {
  if (!a || a.act === 'wait') return ''
  if (a.act === 'speed') return sim.setSpeed(sim.S.speed >= 4 ? 4 : sim.S.speed * 2) && ''
  if (a.act === 'repair') return sim.repair(a.x, a.z)
  if (a.act === 'place') return sim.place(a.id, a.x, a.z, 0)
  return ''
}
