/*
 * genre-topdown-city.js: жизнь города движка genre-topdown.js (arena: 'city') без three и DOM.
 *
 *   const city = makeCity(C)      // C: ядро боя из genre-topdown-sim.js (см. ниже)
 *   city.reset()                  // новый забег: машины на парковках, поток, пешеходы, деньги, жизни
 *   city.drive(H, dt, inp)        // герой: E сесть и выйти; за рулём inp.pedal { gas, back, turn } (из-за спины) или
 *                                 // курс стиком (сверху), inp.brake — ручник; true: он в машине
 *   city.step(dt)                 // поток, погоня, пешеходы, наезды, розыск, места, пополнение
 *
 * Состояние S.city: { money, heat, stars, seen, unseen, lives, cars, peds, car (машина героя), rob, at, ... }.
 * Машины и поток: genre-topdown-city-cars.js; пешеходы и полиция: genre-topdown-city-life.js.
 * Розыск: проступки копят heat (стрельба при свидетелях, сбитый или убитый прохожий, угон на глазах, убитый
 * полицейский, ограбление), звёзды = целая часть (до 5). Полиция едет по числу звёзд, у героя высаживает пеших.
 * Никто из полиции не видит героя 5 с и ещё по 1,5 с на звезду: розыск снят. Гараж перекрашивает и снимает сразу.
 * Места: магазин и банк грабятся, если постоять у входа пешком; больница лечит за деньги; гараж чинит машину.
 * Бизнесы (тема city.businesses): купить у входа пешком, свой платит доход (genre-topdown-city-biz.js).
 * Светофоры (тема city.lights): поток ждёт красный (genre-topdown-city-cars.js), погоня и герой едут как хотят;
 * lights 'strict': герой въехал на перекрёсток на красный при полиции рядом (патруль или пеший): звезда.
 * Жизни: здоровье кончилось, жизнь минус, герой у больницы без розыска и без десятой части денег; жизней нет: поражение.
 * События: enter exit jack horn crash burn carBoom carHit pedDown wanted escaped cash robStart robbed healed repaired carShot
 * noCash wasted deploy siren bought fireCall fireOut (отклик в genre-topdown-city-feel.js).
 * Пожары и пожарная (01.12): genre-topdown-city-fire.js; физика машин: genre-topdown-city-phys.js.
 * C: { T, LAY, nav, emit, R(), S (геттер), HERO_R, touch, hurt, damage, spawn, explode, collide, clear, uid(), anchor(), drop(e) }.
 */
import { newCar, steer, makeTraffic, CRUISE } from './genre-topdown-city-cars.js'
import { driveGo, roadSpot, walkSpot, nearNode, lightOf, ROAD } from './genre-topdown-city-plan.js'
import { makeLife } from './genre-topdown-city-life.js'
import { makeBiz } from './genre-topdown-city-biz.js'
import { makeFire } from './genre-topdown-city-fire.js'
import { pedals, aimDrive } from './genre-topdown-city-drive.js'
import { arcadeStep } from './genre-ballcar.js'

export const STAR_MAX = 5
// Сколько оттенков кузова у машин потока (цвет даёт вид).
export const CAR_TONES = 8
export const COSTS = { heal: 50, repair: 100 }
const r1 = (v) => Math.round(v * 10) / 10
// Луч (ox, oz) + t·(dx, dz) и круг: ближнее t >= 0 или -1.
function rayCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz, b = fx * dx + fz * dz, q = fx * fx + fz * fz - r * r
  if (q < 0) return 0
  const h = b * b - q
  if (h < 0) return -1
  const t = -b - Math.sqrt(h)
  return t >= 0 ? t : -1
}

export function makeCity(C) {
  const T = C.T, c = C.LAY.city, O = T.city, W = c.W, D = c.D
  let K = null, bodies = []
  // Аркадная езда героя: включает genre-topdown-city-ramps.js (cityArcade), ground: опора с трамплинами или null.
  const arc = { on: !!O.arcade, ground: null }
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const edges = c.nx * (c.nz + 1) + c.nz * (c.nx + 1)
  const flow = Math.min(C.touch ? 26 : 44, Math.round(edges * 0.85 * O.traffic))
  const traffic = makeTraffic({ c, R: C.R, emit: C.emit, blocks: C.LAY.blocks, covers: C.LAY.covers, W, D, time: () => C.S.t, bodies: () => bodies, hurtCar: (car, dmg, by) => hurtCar(car, dmg, by) })
  const hero = () => C.S.hero
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const emit = C.emit

  function addCar(kind, x, z, a, o) {
    const car = newCar(C.uid(), kind, x, z, a, o)
    car.tone = Math.floor(C.R() * CAR_TONES)
    K.cars.push(car)
    return car
  }
  // Машина потока на свободной полосе не ближе min к герою; police: патруль; model: большая машина этой модели.
  // Поток: 7,5 % грузовики (lorry: модель truck, каждая третья — пожарная, одна на город), 8,5 % фургоны и пикапы.
  function spawnTraffic(min, police, model) {
    const H = hero()
    for (let tries = 0; tries < 6; tries++) {
      const p = roadSpot(c, C.R, H.x, H.z, min)
      if (!p || K.cars.some((o) => Math.abs(o.x - p.x) + Math.abs(o.z - p.z) < 9)) continue
      const r = police || model ? 1 : C.R()
      const car = addCar(model || r < 0.075 ? 'lorry' : r < 0.16 ? 'truck' : 'car', p.x, p.z, p.a, { ctl: 'ai', from: p.from, to: p.to })
      if (car.kind === 'lorry') car.model = model || (car.tone % 3 === 0 && !K.cars.some((o) => o.model === 'firetruck' && !o.dead) ? 'firetruck' : 'truck')
      car.cruise = CRUISE * (0.85 + C.R() * 0.3); car.v = car.cruise * 0.6
      if (police) { car.police = true; car.crew = 2; car.vmax = 15 }
      return car
    }
    return null
  }

  function reset() {
    const S = C.S
    traffic.reset()
    K = S.city = {
      money: O.cash, earned: 0, heat: 0, stars: 0, seen: false, unseen: 0, last: [S.hero.x, S.hero.z], lives: O.lives, cars: [], peds: [], car: null, useCd: 0,
      rob: null, robbed: -1, at: -1, cool: c.places.map(() => 0), shot: false, shotT: 0, copT: 0, pedT: 0, flowT: 0, cashT: 6, told: 0, jacks: 0,
      box: -1, px: S.hero.x, pz: S.hero.z, redT: -9,
    }
    biz.reset(); fire.reset()
    for (const b of c.bays) {
      if (!b.used) continue
      const car = addCar(b.own ? O.car.kind : 'car', b.x, b.z, b.a)
      if (b.own) { car.own = true; car.color = O.car.color; car.tone = -1 }
    }
    for (let i = 0; i < flow; i++) spawnTraffic(16, false)
    if (O.police) for (let i = 0; i < (c.blocks.length > 6 ? 2 : 1); i++) spawnTraffic(30, true)
    life.reset()
  }

  // ---------- розыск ----------
  // Свидетель у точки: прохожий ближе r, пеший полицейский или патруль рядом.
  function witness(x, z, r) {
    if (K.peds.some((p) => Math.hypot(p.x - x, p.z - z) < r)) return true
    if (C.S.enemies.some((e) => e.cop && !e.calm && Math.hypot(e.x - x, e.z - z) < 20)) return true
    return K.cars.some((o) => o.police && o.crew > 0 && !o.dead && Math.hypot(o.x - x, o.z - z) < 22)
  }
  // Проступок: +n к розыску, не ниже min звёзд.
  function crime(n, why, min) {
    if (!O.police) return
    const was = K.stars, H = hero()
    K.heat = Math.min(STAR_MAX + 0.9, Math.max(K.heat + n, min || 0))
    K.stars = Math.floor(K.heat)
    if (K.stars > 0) { K.unseen = 0; K.last = [H.x, H.z] }
    if (K.stars > was) emit('wanted', { n: K.stars, why: why || '' })
  }
  // Проезд на красный (lights 'strict'): машина героя въехала на перекрёсток со светофором с улицы, которой горит
  // красный (жёлтый не в счёт), быстрее 3 м/с, и это видит полиция (патруль с экипажем или пеший): звезда.
  function redRun(car, t) {
    const n = nearNode(c, car.x, car.z), inside = n.light && Math.abs(car.x - n.x) < ROAD / 2 && Math.abs(car.z - n.z) < ROAD / 2
    if (inside && K.box !== n.id && Math.abs(car.v) > 3 && t - K.redT > 4 && lightOf(n, Math.abs(K.px - n.x) >= ROAD / 2 ? 0 : 1, t) === 2) {
      const cop = K.cars.some((o) => o.police && o.crew > 0 && !o.dead && o !== car && Math.hypot(o.x - car.x, o.z - car.z) < 22) || C.S.enemies.some((e) => e.cop && !e.calm && Math.hypot(e.x - car.x, e.z - car.z) < 20)
      if (cop) { K.redT = t; crime(1, 'red') }
    }
    K.box = inside ? n.id : -1; K.px = car.x; K.pz = car.z
  }
  function clearWanted(quiet) {
    const had = K.stars > 0
    K.heat = 0; K.stars = 0; K.unseen = 0; K.seen = false
    life.calm()
    if (had && !quiet) emit('escaped', {})
  }

  // ---------- машины: урон, пожар, взрыв ----------
  function hurtCar(car, dmg, by) {
    if (car.dead || !(dmg > 0)) return
    // Погоня бьётся о стены вполсилы: иначе разбивает себя сама за три поворота.
    car.hp -= car.ctl === 'cop' && !by ? dmg * 0.4 : dmg
    if (by && by === K.car && car.police) crime(0.5, 'ram')
    if (car.hp > 0 || car.burn > 0) return
    car.hp = 0; car.burn = 3.5
    fire.start(car)
    emit('burn', { car: car.id, x: car.x, z: car.z, hero: car === K.car })
    if (car.ctl === 'ai') { traffic.release(car); car.ctl = 'parked'; life.driverOut(car) }
    if (car.ctl === 'cop') { car.ctl = 'parked'; life.deploy(car) }
  }
  function boom(car) {
    const H = hero()
    car.burn = 0; car.dead = 22; car.v = 0; car.mark = false
    if (car.ctl !== 'hero') car.ctl = 'parked'
    // Взрыв под героем: выбрасывает из машины и ранит (защита после выхода тут не действует).
    if (K.car === car) { leave(H, true); H.inv = 0; C.hurt(60, car.x, car.z, H) }
    emit('carBoom', { car: car.id, x: car.x, z: car.z })
    C.explode(car.x, car.z, 4.2, 110, 40, 'car')
  }
  // Взрыв боя задевает машины и прохожих.
  function blast(x, z, r, dmg, src) {
    // Взрыв снимает с машины рядом меньше половины прочности: цепочка взрывов по всей улице не идёт.
    for (const car of K.cars) if (!car.dead && Math.hypot(car.x - x, car.z - z) < r + car.hl) hurtCar(car, 45)
    life.blast(x, z, r, src === 'gun' || src === 'extra')
  }

  // ---------- герой и машина ----------
  const canEnter = (car) => !car.dead && !(car.burn > 0) && !(car.ctl === 'cop' && car.crew > 0)
  function nearCar(H, reach, slow, parked) {
    let best = null, bd = reach
    for (const car of K.cars) {
      if (!canEnter(car) || (slow && Math.abs(car.v) > slow) || (parked && car.ctl !== 'parked')) continue
      const d = dist(car, H) - (car.hl - 2.35)
      if (d < bd) { bd = d; best = car }
    }
    return best
  }
  function enter(H) {
    // Помеченная заданием машина рядом важнее ближней (на парковке соседние стоят вплотную).
    const car = K.cars.find((o) => o.mark && canEnter(o) && dist(o, H) < 4.2) || nearCar(H, 3.5)
    if (!car) return false
    if (car.ctl === 'ai') {
      traffic.release(car); life.driverOut(car); K.jacks++
      if (witness(car.x, car.z, 14)) crime(1, 'jack')
      emit('jack', { car: car.id, x: car.x, z: car.z })
    } else if (car.police && car.crew > 0 && witness(car.x, car.z, 14)) crime(1, 'jack')
    if (car.ctl === 'fire') fire.left(car)
    if (car.police) car.crew = 0
    car.ctl = 'hero'; car.stun = 0; car.rev = false; car.pass = 0
    K.car = car; K.rob = null
    H.x = car.x; H.z = car.z; H.vx = H.vz = 0; H.dashT = 0
    emit('enter', { car: car.id, x: car.x, z: car.z, police: !!car.police })
    return true
  }
  // Точка свободна для пешего: на сетке обхода, не вплотную к дому (клетка сетки у стены свободна, а герой с
  // его радиусом там зажат между стеной и машиной) и не в машине.
  const free = (x, z) => Math.abs(x) < W - 0.6 && Math.abs(z) < D - 0.6 && C.nav.free(x, z) && C.LAY.blocks.every((b) => Math.abs(x - b.x) > b.w + 0.6 || Math.abs(z - b.z) > b.d + 0.6) && !K.cars.some((o) => o !== K.car && Math.hypot(o.x - x, o.z - z) < o.hl + 0.5)
  function leave(H, force) {
    const car = K.car
    if (!car || (!force && Math.abs(car.v) > 9)) return false
    const fx = Math.cos(car.a), fz = Math.sin(car.a), s = car.hw + 0.85
    // Слева от водителя, справа, сзади, спереди: сперва сторона, где просторно (и на шаг дальше свободно: не в
    // щель между машиной и стеной), потом любая свободная; всё занято: ближняя свободная клетка.
    let at = null
    const sides = [[0, -s], [0, s], [-car.hl - 0.9, 0], [car.hl + 0.9, 0]].map(([u, v]) => [car.x + fx * u - fz * v, car.z + fz * u + fx * v, car.x + fx * u * 1.7 - fz * v * 1.9, car.z + fz * u * 1.7 + fx * v * 1.9])
    for (const q of sides) if (!at && free(q[0], q[1]) && free(q[2], q[3])) at = q
    for (const q of sides) if (!at && free(q[0], q[1])) at = q
    if (!at) at = C.nav.near(car.x - fz * -s, car.z + fx * -s)
    car.ctl = 'parked'; K.car = null
    H.x = at[0]; H.z = at[1]; H.vx = H.vz = 0; H.inv = Math.max(H.inv, 0.4)
    emit('exit', { car: car.id, x: H.x, z: H.z })
    return true
  }
  function drive(H, dt, inp) {
    if (H !== C.S.hero) return false
    K.useCd = Math.max(0, K.useCd - dt)
    // В воздухе (аркада) не выйти.
    if (inp.use && K.useCd <= 0 && !(K.car && K.car.air)) { K.useCd = 0.35; if (K.car) leave(H); else enter(H) }
    const car = K.car
    if (!car) return false
    // Руки игрока (genre-topdown-city-drive.js): из-за спины педали и руль (inp.pedal), сверху «куда показываю, туда
    // еду». Горит: руль и газ не слушаются, ручник да.
    const m = Math.hypot(inp.mx || 0, inp.mz || 0), hand = !!inp.brake, ta = Math.atan2(inp.mz || 0, inp.mx || 0)
    // tv: руль поверх игрока (занос аркады) или null; h: ручник.
    const run = (tv, h) => {
      if (car.burn > 0) pedals(car, dt, { hand: h })
      else if (inp.pedal) pedals(car, dt, { gas: inp.pedal.gas, back: inp.pedal.back, turn: tv === null ? inp.pedal.turn : tv, hand: h })
      else if (tv !== null) pedals(car, dt, { gas: Math.min(1, m), turn: tv, hand: h })
      else aimDrive(car, dt, ta, Math.min(1, m), h)
    }
    // Аркада (тема city.arcade или ?gball=1, genre-ballcar.js): ручник подбрасывает машину, с ним и рулём при посадке
    // занос с рывком, трамплины (genre-topdown-city-ramps.js) поднимают и бросают в полёт.
    if (arc.on) {
      const turn = inp.pedal ? inp.pedal.turn || 0 : m > 0.2 ? Math.max(-1, Math.min(1, wrapA(ta - car.a) * 2.2)) : 0
      arcadeStep(car, dt, { hold: hand, turn, burn: car.burn, emit }, run, arc.ground)
      if (car.drift) car.skid = Math.max(car.skid || 0, 0.8)
    } else run(null, hand)
    H.x = car.x; H.z = car.z; H.aim = car.a; H.moving = false; H.target = 0; C.S.target = 0
    H.vx = Math.cos(car.a) * car.v - Math.sin(car.a) * (car.s || 0); H.vz = Math.sin(car.a) * car.v + Math.cos(car.a) * (car.s || 0)
    H.inv = Math.max(0, H.inv - dt); H.dashCd = Math.max(0, H.dashCd - dt); H.dashT = 0
    return true
  }
  // Герой в машине: урон берёт машина.
  function shield(H, dmg, x, z) {
    if (!K.car || H !== C.S.hero) return false
    hurtCar(K.car, dmg * 0.8)
    emit('carHit', { x: K.car ? K.car.x : x, z: K.car ? K.car.z : z })
    return true
  }
  // Здоровье кончилось: жизнь минус и герой у больницы; жизней нет: false (поражение).
  function wasted(H) {
    if (H !== C.S.hero) return false
    if (K.lives <= 1) { K.lives = 0; return false }
    K.lives--
    if (K.car) { K.car.ctl = 'parked'; K.car = null }
    const pl = c.places.find((p) => p.kind === 'hospital'), at = pl ? C.nav.near(pl.x, pl.z + 0.4) : C.LAY.start
    H.x = at[0]; H.z = at[1]; H.vx = H.vz = 0; H.hp = H.max; H.inv = 3; H.dashT = 0
    clearWanted(true)
    K.money = Math.floor(K.money * 0.9); K.rob = null
    emit('wasted', { lives: K.lives, x: H.x, z: H.z })
    return true
  }
  // Круг (пеший герой, враг, прохожий) не входит в машины. true: упёрся.
  function collide(o, r) {
    if (K.car && o === C.S.hero) return false
    let hit = false
    for (const car of K.cars) {
      const reach = car.hl + r
      if (Math.abs(car.x - o.x) > reach || Math.abs(car.z - o.z) > reach) continue
      const fx = Math.cos(car.a), fz = Math.sin(car.a)
      for (const k of [-1, 0, 1]) {
        const dx = o.x - car.x - fx * car.d * k, dz = o.z - car.z - fz * car.d * k, d = Math.hypot(dx, dz), rr = car.r + r - 0.1
        if (d < rr) { const q = (rr - d) / (d || 1); o.x += (d ? dx : 1) * q; o.z += dz * q; hit = true }
      }
    }
    return hit
  }
  // Выстрел героя: машины и прохожие останавливают пулю.
  function rayHits(ox, oz, dx, dz, range, hits) {
    K.shot = true
    for (const car of K.cars) {
      if (Math.abs(car.x - ox) > range + 4 || Math.abs(car.z - oz) > range + 4) continue
      const fx = Math.cos(car.a), fz = Math.sin(car.a)
      let best = -1
      for (const k of [-1, 0, 1]) { const t = rayCircle(ox, oz, dx, dz, car.x + fx * car.d * k, car.z + fz * car.d * k, car.r * 0.9); if (t >= 0 && t < range && (best < 0 || t < best)) best = t }
      if (best >= 0) hits.push({ t: best, c: car, on: (g) => { hurtCar(car, g.dmg * 0.6); if (car.ctl === 'ai') { car.cruise = 13; car.honk = 0; car.wait = 2 } emit('carShot', { car: car.id, x: ox + dx * best, z: oz + dz * best, dx, dz }) } })
    }
    for (const p of K.peds) { const t = rayCircle(ox, oz, dx, dz, p.x, p.z, 0.45); if (t >= 0 && t < range) hits.push({ t, c: p, on: () => life.killPed(p, 'hero') }) }
  }
  // Пуля врага в машине: гаснет, машине урон вполсилы (за машиной можно укрыться).
  function stops(s) {
    for (const car of K.cars) {
      if (Math.abs(car.x - s.x) > car.hl + 0.3 || Math.abs(car.z - s.z) > car.hl + 0.3) continue
      const fx = Math.cos(car.a), fz = Math.sin(car.a)
      for (const k of [-1, 0, 1]) if (Math.hypot(s.x - car.x - fx * car.d * k, s.z - car.z - fz * car.d * k) < car.r * 0.9) { if (car !== K.car) hurtCar(car, s.dmg * 0.5); return car !== K.car }
    }
    return false
  }
  function swing(H, m) {
    for (const p of K.peds.slice()) if (Math.hypot(p.x - H.x, p.z - H.z) < m.range + 0.3) life.killPed(p, 'hero')
    for (const car of K.cars) if (dist(car, H) < m.range + car.hl * 0.6) hurtCar(car, m.dmg * 0.3)
  }

  // ---------- деньги ----------
  function earn(n, why, x, z) {
    n = Math.round(n)
    if (!n) return K.money
    K.money = Math.max(0, K.money + n)
    if (n > 0) { K.earned += n; C.S.score += n }
    const H = hero()
    emit('cash', { n, total: K.money, why: why || '', x: x === undefined ? H.x : x, z: z === undefined ? H.z : z })
    return K.money
  }
  const spend = (n) => { if (K.money < n) { if (C.S.t - K.told > 3) { K.told = C.S.t; emit('noCash', { need: n }) } return false } earn(-n, 'pay'); return true }
  const dropCash = (x, z, n) => { const p = C.nav.near(x, z); C.S.drops.push({ id: C.uid(), kind: 'cash', cash: Math.max(5, Math.round(n * O.loot / 5) * 5), x: p[0], z: p[1], life: 40 }) }

  // ---------- места ----------
  function places(dt) {
    const H = hero(), S = C.S
    K.at = -1
    for (let i = 0; i < c.places.length; i++) {
      const pl = c.places[i]
      if (K.cool[i] > 0) K.cool[i] -= dt
      if (Math.hypot(H.x - pl.x, H.z - pl.z) > pl.r + (K.car ? 1.2 : 0)) continue
      K.at = i
      if (K.cool[i] > 0) continue
      if (pl.kind === 'biz') biz.at(i, pl, dt)
      if (pl.kind === 'hospital' && !K.car && H.hp < H.max) { K.cool[i] = 4; if (spend(COSTS.heal)) { H.hp = H.max; emit('healed', { x: pl.x, z: pl.z }) } }
      if (pl.kind === 'garage' && K.car && Math.abs(K.car.v) < 5 && (K.car.hp < K.car.max * 0.95 || K.stars > 0)) {
        K.cool[i] = 5
        if (spend(COSTS.repair)) {
          const car = K.car
          car.hp = car.max; car.burn = 0; car.tone = (car.tone + 1 + Math.floor(C.R() * 3)) % CAR_TONES; car.color = ''
          // Перекраска снимает розыск, если рядом нет полиции.
          if (K.stars > 0 && !life.copsNear(H.x, H.z, 14)) clearWanted()
          emit('repaired', { x: pl.x, z: pl.z, car: car.id })
        }
      }
    }
    // Ограбление: постоять у входа магазина или банка пешком; тревога через 0,8 с, касса через 2,5 с (банк 4 с).
    const pl = K.at >= 0 ? c.places[K.at] : null
    if (pl && !K.car && (pl.kind === 'shop' || pl.kind === 'bank') && K.cool[K.at] <= 0 && !S.won) {
      const bank = pl.kind === 'bank'
      if (!K.rob || K.rob.i !== K.at) K.rob = { i: K.at, t: 0, need: bank ? 4 : 2.5, alarm: false }
      K.rob.t += dt
      if (!K.rob.alarm && K.rob.t > 0.8) {
        K.rob.alarm = true
        crime(1, 'rob')
        emit('robStart', { place: pl.kind, x: pl.x, z: pl.z })
        if (bank && O.police) life.guards(pl)
      }
      if (K.rob.t >= K.rob.need) {
        const cash = Math.round((bank ? 600 + C.R() * 600 : 100 + C.R() * 150) * O.loot / 10) * 10
        K.cool[K.at] = bank ? 120 : 60; K.robbed = K.at; K.rob = null
        earn(cash, 'rob', pl.x, pl.z)
        crime(0, 'rob', bank ? 3 : 2)
        emit('robbed', { place: pl.kind, cash, x: pl.x, z: pl.z })
      }
    } else K.rob = null
  }

  // ---------- шаг ----------
  function step(dt) {
    const S = C.S, H = S.hero
    // Пешие на дороге для потока: герой, прохожие, враги.
    bodies = []
    if (!K.car && !(H.down > 0)) bodies.push(H)
    for (const p of K.peds) bodies.push(p)
    for (const e of S.enemies) bodies.push(e)
    for (let i = K.cars.length - 1; i >= 0; i--) {
      const car = K.cars[i]
      // Остов стоит 22 с и исчезает, когда герой дальше 12 м; рядом с героем ещё 8 с и исчезает всё равно (раньше
      // остов, чьё время вышло рядом с героем, оставался навсегда: остовы погони запирали героя у входа банка).
      if (car.dead) { car.dead = car.dead - dt || -1e-6; if (car.dead <= 0 && (car.dead < -8 || dist(car, H) > 12)) K.cars.splice(i, 1); continue }
      if (car.burn > 0 && (car.burn -= dt) <= 0) { boom(car); continue }
      // Пожарная потушила и стоит: исчезает, когда герой далеко.
      if (car.doneT && car.ctl === 'parked' && S.t - car.doneT > 15 && dist(car, H) > 35) { K.cars.splice(i, 1); continue }
      if (car.ctl === 'ai') traffic.drive(car, dt, K.cars)
      else if (car.ctl === 'fire') fire.drive(car, dt)
      else if (car.ctl === 'cop') life.copDrive(car, dt)
      else if (car.ctl === 'parked' && (car.v || car.s || car.w)) { steer(car, dt, car.a, 0, false); if (Math.abs(car.v) < 0.05) car.v = 0 }
    }
    traffic.collide(K.cars)
    fire.step(dt)
    if (K.car) { H.x = K.car.x; H.z = K.car.z }
    life.step(dt)
    // Розыск: видит ли героя полиция; не видит достаточно долго: снят.
    if (K.shot) { K.shot = false; life.scare(H.x, H.z, 13, 2.5); if (K.shotT <= 0 && witness(H.x, H.z, 13)) { K.shotT = 0.8; crime(0.2, 'shot') } }
    K.shotT -= dt
    if (K.stars > 0) {
      K.seen = life.seen()
      if (K.seen) { K.unseen = Math.min(K.unseen, 0); K.last = [H.x, H.z] } else if ((K.unseen += dt) > 5 + 1.5 * K.stars) clearWanted()
    } else if (K.heat > 0) K.heat = Math.max(0, K.heat - dt * 0.04)
    places(dt)
    biz.step(dt)
    if (O.lights > 1 && O.police) { if (K.car) redRun(K.car, S.t); else K.box = -1 }
    // Пополнение потока вдали от героя; деньги на тротуарах.
    if ((K.flowT -= dt) <= 0) {
      K.flowT = 1.5
      const n = K.cars.reduce((s, o) => s + (o.ctl === 'ai' && !o.police ? 1 : 0), 0)
      if (n < flow) spawnTraffic(40, false)
      // Затор вдали: машина стоит дольше 12 с, её место занимает новая.
      const jam = K.cars.find((o) => o.ctl === 'ai' && o.wait > 12 && dist(o, H) > 45)
      if (jam) { traffic.release(jam); K.cars.splice(K.cars.indexOf(jam), 1) }
    }
    if ((K.cashT -= dt) <= 0) {
      K.cashT = 12
      if (S.drops.reduce((s, p) => s + (p.kind === 'cash' ? 1 : 0), 0) < 4) { const p = walkSpot(c, C.R), d = Math.hypot(p[0] - H.x, p[1] - H.z); if (d > 14 && d < 70) dropCash(p[0], p[1], 20 + C.R() * 40) }
    }
  }

  // Состояние для бота и Golem.test.state: числа и списки чисел.
  function snap() {
    const H = hero(), car = K.car, a = C.anchor(), near = car ? null : nearCar(H, 70, 1.5, true) || nearCar(H, 40, 1.5)
    const cars = K.cars.filter((o) => o !== car && !o.dead && Math.abs(o.x - H.x) + Math.abs(o.z - H.z) < 40).map((o) => [r1(o.x), r1(o.z), Math.round(o.a * 100) / 100, r1(o.v), Math.hypot(o.x - H.x, o.z - H.z)]).sort((u, v) => u[4] - v[4]).slice(0, 10).map((o) => o.slice(0, 4))
    return {
      money: K.money, stars: K.stars, lives: K.lives, seen: K.seen, at: K.at, rob: K.rob ? r1(K.rob.t / K.rob.need) : 0,
      car: car ? [r1(car.x), r1(car.z), Math.round(car.a * 100) / 100, r1(car.v), Math.round(car.hp / car.max * 100) / 100, car.burn > 0 ? 1 : 0] : null,
      near: near ? [r1(near.x), r1(near.z), r1(dist(near, H)), ...C.wayTo(near.x, near.z).map(r1)] : null, cars,
      go: car ? driveGo(c, car.x, car.z, car.a, a[0], a[1]).map(r1) : null,
      cops: C.S.enemies.reduce((s, e) => s + (e.cop && !e.calm ? 1 : 0), 0), road: ROAD, owned: K.owned.length,
    }
  }

  const core = {
    T, c, O, get K() { return K }, traffic, emit, hero, dist, witness, crime, clearWanted, hurtCar, addCar, spawnTraffic, earn, spend, dropCash, free, leave,
    S: () => C.S, R: C.R, spawn: C.spawn, damage: C.damage, hurt: C.hurt, clear: C.clear, nav: C.nav, drop: C.drop, baseCollide: C.collide, uid: C.uid, touch: C.touch,
  }
  const life = makeLife(core), biz = makeBiz(core), fire = makeFire(core)
  return {
    arcade(on, ground) { arc.on = !!on; arc.ground = ground || null },
    get arcadeOn() { return arc.on },
    reset, drive, step, shield, wasted, collide, rayHits, stops, swing, blast, snap, earn, spend, crime, clearWanted, dropCash, witness, nearCar, canEnter, plan: c, traffic, biz, fire,
    take: (p) => earn(p.cash, 'pickup', p.x, p.z),
    killed: (e, quiet) => { if (e.cop && !quiet) crime(1, 'cop', 2) },
    // Банда задания: n врагов вида id вокруг точки; метка tag на каждом.
    gang: (id, x, z, n, tag) => life.gang(id, x, z, n, tag),
    get K() { return K },
  }
}
