/*
 * genre-topdown-city-goal.js: цель уровня «город» движка genre-topdown.js (objective.type 'city') без three и DOM.
 * Задания темы идут по очереди; за каждое плата, после последнего победа (endless: по кругу, плата растёт).
 *   deliver  забрать груз в точке и довезти до другой за время;
 *   race     пройти точки по порядку за время;
 *   heist    ограбить банк или магазин (постоять у входа) и добраться до убежища: там розыск снимается;
 *   escape   задание даёт звёзды розыска: оторваться от полиции или добраться до убежища;
 *   collect  собрать предметы по городу (можно на машине);
 *   fight    приехать на место и разбить банду (враги темы);
 *   steal    угнать помеченную машину и отогнать в гараж;
 *   earn     накопить сумму (грабежи, подобранное, задания, доход бизнесов);
 *   buy      купить бизнес (count: владеть столькими; без count ещё один): пока денег на самый дешёвый не хватает,
 *            ведёт зарабатывать, как earn, потом к его входу (постоять пешком).
 * Время вышло: задание начинается заново, жизнь не тратится. anchor(): куда вести стрелку и бота; snap(): строка
 * экрана (line), остаток времени, нужно ли пешком (foot); marks(): метки для вида (точка задания, предметы).
 * C: ядро боя (genre-topdown-sim.js) с полем city (genre-topdown-city.js).
 */
import { clock } from './genre-topdown-theme.js'
import { roadSpot } from './genre-topdown-city-plan.js'

export function cityGoal(C, focus) {
  const { T, S, LAY } = C, city = C.city, c = LAY.city, X = T.texts, G = T.objective, list = G.missions, K = S.city
  const span = Math.min(70, (c.W + c.D) * 0.55), r1 = (v) => Math.round(v * 10) / 10
  let i = 0, M = list[0], ph = 0, tl = -1, n = 0, m = 0, at = [S.hero.x, S.hero.z, 6], foot = false, rest = 0, cycle = 0
  let pts = [], items = null, car = null, pi = -1, tag = '', spawned = 0, base = 0, pickT = 0, lives0 = 0, shop = null
  const man = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
  const place = (kind) => c.places.find((p) => p.kind === kind) || null
  // Место на полосе в min..max метрах от точки q.
  const spot = (q, min, max) => roadSpot(c, C.R, q[0], q[1], min, max) || roadSpot(c, C.R, q[0], q[1], min * 0.5) || roadSpot(c, C.R, q[0], q[1], 0)
  const here = () => [S.hero.x, S.hero.z]
  const fill = (s, o) => s.replace('{n}', o.n).replace('{m}', o.m).replace('{name}', o.name)

  function hint() {
    switch (M.type) {
      case 'deliver': return ph ? X.drop : X.pick
      case 'race': return fill(X.toFinish, { n: Math.min(m, n + 1), m })
      case 'heist': return ph ? X.hide : fill(X.goRob, { name: pi >= 0 ? c.places[pi].name : X.bank })
      case 'escape': return X.hide
      case 'collect': return M.item ? M.item + ': ' + n + ' / ' + m : fill(X.items, { n, m })
      case 'fight': return fill(X.gang, { n, m })
      case 'steal': return ph ? X.toGarage : X.takeCar
      case 'buy': return (!shop ? X.buy : ph ? fill(X.goBuy, { name: shop.name }) : fill(X.save, { n: '$' + Math.max(0, shop.price - K.money) })) + (m > 1 ? ' ' + n + '/' + m : '')
      default: return fill(X.save, { n: '$' + Math.max(0, M.cash - (K.earned - base)) })
    }
  }
  const say = () => C.emit('missionStep', { text: hint(), x: at[0], z: at[1] })
  // Угон: стоящая машина не ближе 20 м (не своя и не полиции); нет таких: любая из потока.
  function pickCar() {
    const h = S.hero, ok = (o) => !o.dead && !(o.burn > 0) && !o.police && !o.own && o !== K.car
    const far = (o) => Math.hypot(o.x - h.x, o.z - h.z) > 20
    const pool = K.cars.filter((o) => ok(o) && o.ctl === 'parked' && far(o)), any = pool.length ? pool : K.cars.filter((o) => ok(o) && far(o))
    if (car) car.mark = false
    car = any.length ? any[Math.floor(C.R() * any.length)] : null
    ph = 0
    if (car) { car.mark = true; at = [car.x, car.z, 2.5] }
  }
  // Куда уходить от полиции: убежище или гараж (что дальше, но не ближе 55 м), иначе дальняя улица. Добрался:
  // розыск снят (как в ограблении).
  function fleeAt() {
    const h = S.hero, far = (p) => (p ? Math.hypot(p.x - h.x, p.z - h.z) : 0), a = place('home'), b = place('garage'), p = far(a) >= far(b) ? a : b
    if (p && far(p) > 55) { at = [p.x, p.z, p.r + 0.8]; return }
    const q = spot(here(), 60, 1e9)
    at = [q.x, q.z, 4]
  }
  function nearItem() {
    const h = S.hero
    let best = null, bd = 1e9
    for (const it of items) { if (it.got) continue; const d = Math.hypot(it.x - h.x, it.z - h.z); if (d < bd) { bd = d; best = it } }
    if (best) at = [best.x, best.z, 1.2]
  }
  // Заработок: ближний магазин или банк, где касса на месте; нет таких: деньги на тротуаре.
  function earnAt() {
    const h = S.hero
    pickT = 2; foot = false
    let best = null, bd = 1e9
    c.places.forEach((p, k) => { if ((p.kind !== 'shop' && p.kind !== 'bank') || K.cool[k] > 0) return; const d = Math.hypot(p.x - h.x, p.z - h.z); if (d < bd) { bd = d; best = p } })
    if (best) { at = [best.x, best.z, 0.8]; foot = true; return }
    const cash = S.drops.filter((p) => p.kind === 'cash').sort((u, v) => Math.hypot(u.x - h.x, u.z - h.z) - Math.hypot(v.x - h.x, v.z - h.z))[0]
    at = cash ? [cash.x, cash.z, 1] : [h.x, h.z, 6]
  }
  // Покупка: самый дешёвый свободный бизнес; денег хватает: к его входу пешком, иначе зарабатывать.
  function buyAt(quiet) {
    const was = ph, old = shop
    shop = city.biz.cheapest()
    n = K.owned.length
    ph = shop && K.money >= shop.price ? 1 : 0
    if (!shop) return
    if (ph) { at = [shop.x, shop.z, 0.8]; foot = true; pickT = 0.5 } else earnAt()
    if (!quiet && (ph !== was || shop !== old)) say()
  }
  function gangSpot() {
    const h = S.hero, lots = c.blocks.filter((b) => b.kind !== 'houses' && b.id !== c.lot0).sort((u, v) => Math.hypot(v.x - h.x, v.z - h.z) - Math.hypot(u.x - h.x, u.z - h.z))
    if (lots.length) return [lots[0].x, lots[0].z]
    const p = spot(here(), 35, span)
    return [p.x, p.z]
  }

  function begin(k, again) {
    i = k; M = list[i]; ph = 0; tl = -1; n = 0; m = 0; foot = false; items = null; rest = 0
    if (car) car.mark = false
    car = null
    S.wave = i + 1
    if (M.type === 'deliver') { const p = spot(here(), 25, span); at = [p.x, p.z, 3.2] }
    else if (M.type === 'race') {
      pts = []
      let q = here(), total = 0
      for (let j = 0; j < M.points; j++) { const p = spot(q, 30, span); total += man(q, [p.x, p.z]); q = [p.x, p.z]; pts.push(q) }
      m = pts.length; at = [pts[0][0], pts[0][1], 4]; tl = M.time || Math.round(total / 6.5 + 14)
    } else if (M.type === 'heist') {
      const p = place(M.place) || place('bank') || place('shop')
      pi = c.places.indexOf(p); K.cool[pi] = 0; K.robbed = -1
      at = [p.x, p.z, 0.8]; foot = true
    } else if (M.type === 'escape') {
      // Погоня выезжает сразу; пока она едет, розыск сам не гаснет (запас 12 с).
      city.crime(0, 'mission', M.stars); K.unseen = -12; K.copT = 0; lives0 = K.lives
      fleeAt()
    }
    else if (M.type === 'collect') {
      items = []
      for (let j = 0; j < M.count; j++) { const p = spot(here(), 12, span + 20); items.push({ x: p.x, z: p.z, got: false }) }
      m = items.length; tl = M.time || -1
      nearItem()
    } else if (M.type === 'fight') { const p = gangSpot(); at = [p[0], p[1], 9]; m = M.count; tag = 'g' + cycle + '_' + i; spawned = 0 }
    else if (M.type === 'steal') pickCar()
    else if (M.type === 'buy') { m = Math.min(city.biz.list.length, M.count || K.owned.length + 1); shop = null; buyAt(true) }
    else { base = K.earned; earnAt() }
    if (!again) { C.giveGuns(i + 1); C.emit('mission', { n: i + 1, m: list.length, kind: M.type, name: M.name, text: hint() }) }
  }
  function done() {
    const pay = Math.round(M.pay * (1 + 0.25 * cycle))
    if (car) car.mark = false
    if (pay) city.earn(pay, 'mission')
    C.emit('missionDone', { n: i + 1, m: list.length, pay, name: M.name })
    rest = 2.2
  }
  function fail() {
    C.emit('missionFail', { n: i + 1, name: M.name })
    begin(i, true)
  }
  function next() {
    if (i + 1 < list.length) begin(i + 1)
    else if (G.endless) { cycle++; begin(0) } else C.win()
  }

  function step(dt) {
    if (S.won || S.lost) return
    if (rest > 0) { if ((rest -= dt) <= 0) next(); return }
    if (tl > 0 && (tl -= dt) <= 0) return fail()
    const h = S.hero, inCar = !!K.car, d = Math.hypot(h.x - at[0], h.z - at[1])
    switch (M.type) {
      case 'deliver':
        if (d >= at[2]) break
        if (ph) { done(); break }
        { const p = spot(at, span * 0.7, 1e9); ph = 1; tl = M.time || Math.round(man(at, [p.x, p.z]) / 6 + 12); at = [p.x, p.z, 3.2]; say() }
        break
      case 'race':
        if (d >= at[2]) break
        if (++n >= m) done(); else { at = [pts[n][0], pts[n][1], 4]; say() }
        break
      case 'heist':
        if (!ph && K.robbed === pi) { const p = place('home') || place('garage'); ph = 1; foot = false; at = [p.x, p.z, p.r + 0.8]; say() }
        else if (ph && d < at[2] + (inCar ? 1.5 : 0)) { city.clearWanted(true); done() }
        break
      case 'escape':
        // Жизнь потеряна: розыск сняла больница, а не побег, задание заново.
        if (K.lives < lives0) fail(); else if (!K.stars) done(); else if (d < at[2] + (inCar ? 1.5 : 0)) { city.clearWanted(true); done() }
        break
      case 'collect':
        for (const it of items) if (!it.got && Math.hypot(h.x - it.x, h.z - it.z) < (inCar ? 2.7 : 1.7)) { it.got = true; n++; C.emit('item', { x: it.x, z: it.z, n, m }) }
        if (n >= m) done(); else nearItem()
        break
      case 'fight': {
        if (!ph && d < 16) ph = 1
        if (!ph) break
        const alive = S.enemies.reduce((s, e) => s + (e.gang === tag ? 1 : 0), 0)
        n = spawned - alive
        if (spawned < m && alive < 5) spawned += city.gang(M.enemy || T.city.gang[Math.floor(C.R() * T.city.gang.length)] || 'cop', at[0], at[1], Math.min(m - spawned, 5 - alive), tag).length
        else if (n >= m) done()
        break
      }
      case 'steal':
        if (!car || car.dead || car.burn > 0 || !K.cars.includes(car)) { pickCar(); break }
        if (!ph) { at[0] = car.x; at[1] = car.z; if (K.car === car) { const p = place('garage'); ph = 1; at = [p.x, p.z, 3.4]; say() } }
        else if (K.car !== car) { ph = 0; at = [car.x, car.z, 2.5] }
        else if (d < at[2] && Math.abs(car.v) < 6) done()
        break
      case 'buy':
        n = K.owned.length
        if (n >= m) done(); else if ((pickT -= dt) <= 0 || !shop || city.biz.owns(c.places.indexOf(shop))) buyAt()
        break
      default:
        if (K.earned - base >= M.cash) done(); else if ((pickT -= dt) <= 0) earnAt()
    }
  }

  S.waves = list.length
  begin(/^m\d+$/.test(focus) ? Math.max(0, Math.min(list.length - 1, +focus.slice(1) - 1)) : 0)
  return {
    step,
    // Третье число: насколько близко подойти боту и стрелке (банду держать на расстоянии, в точку входить).
    anchor: () => [at[0], at[1], M.type === 'fight' ? at[2] : Math.min(1, at[2])],
    snap: () => ({
      // Строка экрана: задание и подсказка с остатком времени; в итоге забега деньги.
      phase: M.type + ph, kind: M.type, step: ph, line: S.won || S.lost ? X.cash + ': $' + K.money : rest > 0 ? X.done : M.name + ' · ' + hint() + (tl > 0 ? ' ' + clock(tl) : ''),
      left: tl > 0 ? r1(tl) : -1, n: i + 1, m: list.length, foot: foot || (M.type === 'steal' && !ph), prog: [n, m], cycle, car: car ? car.id : 0,
    }),
    // Метки для вида: точка задания и несобранные предметы.
    marks: () => (rest > 0 ? [] : items ? items.filter((it) => !it.got).map((it) => ({ x: it.x, z: it.z, r: 1.2, kind: 'item' })) : [{ x: at[0], z: at[1], r: at[2], kind: M.type === 'steal' && !ph ? 'car' : M.type === 'escape' ? 'flee' : 'spot' }]),
    save: () => ({}),
  }
}
