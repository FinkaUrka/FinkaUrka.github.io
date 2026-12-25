/*
 * genre-topdown-city-cars.js: машины города (genre-topdown-city.js) без three и DOM: ход, поток по полосам,
 * столкновения.
 *
 * Машина: { id, kind, x, z, a (курс, радианы: atan2 по z и x), v (скорость вдоль курса, назад с минусом), hp, max,
 *   ctl: 'ai' поток | 'hero' герой за рулём | 'cop' погоня | 'parked' стоит, burn (горит, с до взрыва), dead (остов),
 *   police, hl, hw (полуразмеры), r и d (три круга тела: в середине и на d вперёд и назад) }.
 * Ход аркадный: steer(car, dt, курс цели, газ 0..1, тормоз) доворачивает к курсу и газует; цель сзади на малой
 * скорости: задний ход с доворотом, дальше снова вперёд (разворот в три приёма сам). Так ездят поток, погоня и
 * пожарная; герой — руль, газ, тормоз и ручник (genre-topdown-city-drive.js). car.wheel: угол передних колёс для вида.
 * Поток: машина едет по правой полосе ребра from -> to, на перекрёстке выбирает следующее (прямо чаще), перед
 * перекрёстком берёт его себе (один поток разом), держит дистанцию до того, что впереди (машина, герой, пешеход),
 * стоит дольше: сигналит, ещё дольше и встречная свободна: объезжает.
 * Светофор (узел плана с light, тема city.lights): на красный и жёлтый машина ждёт у стоп-линии и не сигналит; на
 * зелёный встречные потоки прямо и направо едут разом, левый поворот берёт перекрёсток себе одному.
 * Заторы: на улицу, где уже стоит очередь, машина не въезжает (хвост запер бы перекрёсток), а если выезд занят
 * дольше 2,5 с, выбирает другую улицу; пока машина на перекрёстке, он её; ждут друг друга по кругу: младшая проползает.
 * Столкновения: круги тела о дома, деревья, столбы, край города и другие машины; удар — импульс с отскоком и
 * вращением (genre-topdown-city-phys.js), отнимает прочность (событие crash с точкой удара и prop: во что).
 * Физика (Дима 01.12): разгон тяжелее к пределу, накат и торможение с инерцией, снос s и вращение w у каждой машины;
 * на скорости в крутом повороте машину сносит, тормоз с рулём на скорости — занос (ручник).
 */
import { ROAD, LANE, lightOf } from './genre-topdown-city-plan.js'
import { move, wallHit, carHit } from './genre-topdown-city-phys.js'

export const TURN_R = 4.2
// Вид машины: полуразмеры, круги тела, предел скорости, прочность, масса (машина 1), сцепление (м/с²).
export const CAR_KINDS = {
  car: { hl: 2.35, hw: 1.1, r: 1.1, d: 1.25, vmax: 17, hp: 100, mass: 1, grip: 24 },
  truck: { hl: 2.8, hw: 1.15, r: 1.15, d: 1.6, vmax: 13, hp: 160, mass: 2.2, grip: 19 },
  // Грузовик и пожарная потока (model: truck | firetruck): длинные, тяжёлые, медленные.
  lorry: { hl: 3.3, hw: 1.25, r: 1.2, d: 2.05, vmax: 12, hp: 240, mass: 3.4, grip: 16 },
}
export const CRUISE = 8.5
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
// Точки тела по курсу (k: -1 зад, 0 середина, 1 перёд) без нового массива на каждом шаге: кадр города не мусорит
// (сборка мусора давала подвисания реализма, замер 01.12 вечером).
const K3 = [-1, 0, 1], K3B = [-1, 1, 0]

export function newCar(id, kind, x, z, a, o = {}) {
  const k = CAR_KINDS[kind] || CAR_KINDS.car
  // Все поля сразу (и те, что ставят потом руль, погоня, пожар и цель), o — поверх готовых: у всех машин одна форма
  // объекта. Иначе V8 видит разные «карты» объекта, бросает оптимизацию collide и ahead (deopt: wrong map), и шаг
  // города мусорит числами: сборка мусора давала подвисания реализма (замер 01.12 вечером).
  const car = {
    id, kind: CAR_KINDS[kind] ? kind : 'car', x, z, a, v: 0, s: 0, w: 0, slip: 0, mass: k.mass, grip: k.grip, hl: k.hl, hw: k.hw, r: k.r, d: k.d, vmax: k.vmax, hp: k.hp, max: k.hp, ctl: 'parked', police: false, tone: 0, color: '',
    burn: 0, dead: 0, rev: false, stun: 0, from: -1, to: -1, next: -1, held: -1, heldT: 0, wait: 0, honk: 0, pass: 0, blocker: null, stuck: 0, back: 0, crew: 0, hitT: 0, cruise: CRUISE, lx: x, lz: z, fullT: 0,
    wheel: 0, moved: false, skid: 0, own: false, model: '', mark: false, siren: false, smolder: false, goal: null, spray: 0, doneT: 0,
  }
  for (const key in o) car[key] = o[key]
  return car
}

// Руль и газ по курсу цели ta: gas 0..1 (0: накат), brake: тормоз. Цель сзади и скорость мала: задний ход.
// Разгон слабеет к пределу скорости (мотор), накат гасит скорость медленно (стоящая на ручнике — быстрее);
// тормоз с рулём на скорости — ручник: тормозит мягче, руль круче, сцепление ниже (занос).
export function steer(car, dt, ta, gas, brake, vmax = car.vmax) {
  const d = wrap(ta - car.a), ad = Math.abs(d)
  const turn = gas > 0.05 ? clamp(d * 5, -1, 1) : 0, slide = brake && turn && Math.abs(car.v) > 7 ? Math.abs(turn) : 0
  let vt = 0, acc = car.ctl === 'parked' ? 7 : 4
  if (brake) acc = slide ? 13 : 24
  else if (gas > 0.05) {
    if (car.rev ? ad > 1.1 : ad > 2 && car.v < 2.5) { car.rev = true; vt = -5.5; acc = car.v > 0 ? 24 : 9 }
    else if (ad > 1.9 && car.v > 2.5) { car.rev = false; vt = 0; acc = 20 }
    else { car.rev = false; vt = vmax * Math.min(1, gas) * (ad > 0.9 ? 0.55 : 1); acc = car.v < 0 ? 22 : car.v > vt ? 8 : 4 + 9 * (1 - 0.6 * clamp(car.v / (car.vmax || 17), 0, 1)) }
  } else car.rev = false
  car.v += clamp(vt - car.v, -acc * dt, acc * dt)
  const yaw = turn * Math.min(Math.abs(car.v), slide ? 11 : 9) / TURN_R * (slide ? 1.3 : 1)
  // Колёса для вида (look3d-ride): угол, что дал бы этот поворот у машины с базой 1,15·hl (на заднем ходу наоборот).
  car.wheel = turn ? Math.atan(turn * car.hl * 1.15 / TURN_R * Math.min(1, (slide ? 11 : 9) / (Math.abs(car.v) || 1e-3)) * (slide ? 1.3 : 1)) * (car.v < -0.05 ? -1 : 1) : 0
  move(car, dt, yaw, slide)
}

// Скорость, с которой ещё можно встать за d метров.
const stopSpeed = (d) => (d <= 0 ? 0 : Math.sqrt(12 * d))
const NONE = []

/**
 * Поток и столкновения. C: { c (план города), R(), emit(type, data), blocks (дома), covers, W, D, time(),
 *   bodies() -> [{ x, z, r }] пешие на дороге (герой, пешеходы, враги) }.
 */
export function makeTraffic(C) {
  const c = C.c, nodes = c.nodes
  // Кто на перекрёстке: cars машины, что его держат; from и t0: въезд и начало колонны (без светофора); left и ax:
  // левый поворот и улица едущих, want и wantT: кто ждёт левого поворота (со светофором).
  const holds = nodes.map(() => ({ cars: [], from: -1, t0: 0, left: false, ax: 0, want: 0, wantT: 0 }))
  const reset = () => { for (const h of holds) { h.cars.length = 0; h.from = -1; h.want = 0 } }

  // Поворот на перекрёстке B при пути A -> B -> N: 0 прямо, 1 направо, -1 налево, 2 разворот.
  function turnOf(A, B, N) {
    const ux = Math.sign(B.x - A.x), uz = Math.sign(B.z - A.z), wx = Math.sign(N.x - B.x), wz = Math.sign(N.z - B.z)
    if (ux === wx && uz === wz) return 0
    if (ux === -wx && uz === -wz) return 2
    return ux * wz - uz * wx > 0 ? 1 : -1
  }
  function pickNext(car) {
    const A = nodes[car.from], B = nodes[car.to], list = B.nb.filter((id) => id !== A.id)
    if (!list.length) return A.id
    let sum = 0
    const w = list.map((id) => { const k = turnOf(A, B, nodes[id]) === 0 ? 3 : 1.4; sum += k; return k })
    let r = C.R() * sum
    for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) return list[i]
    return list[0]
  }
  const inBox = (B, o) => Math.abs(o.x - B.x) < ROAD / 2 + o.hl && Math.abs(o.z - B.z) < ROAD / 2 + o.hl
  // Убрать из списка тех, кто перекрёсток уже не держит: вышла из потока, взяла следующий перекрёсток или 7 с не
  // подтверждала и на нём не стоит. Пока машина на перекрёстке, он её: раньше через 7 с его брала другая, въезжала
  // навстречу, и они запирали друг друга посреди перекрёстка. Встала на нём за тем, что само не уедет (брошенная
  // машина, остов, пеший): через 7 с остальные едут в объезд.
  function prune(B, h, t) {
    for (let i = h.cars.length - 1; i >= 0; i--) {
      const o = h.cars[i]
      if (o.ctl !== 'ai' || o.held !== B.id || o.dead || (t - o.heldT > 7 && (!inBox(B, o) || (o.wait > 4 && o.blocker && o.blocker.ctl !== 'ai')))) h.cars.splice(i, 1)
    }
  }
  const take = (B, h, car, t) => { h.cars.push(car); car.held = B.id; car.heldT = t; return true }
  // Перекрёсток себе: свободен, свой, либо его держит колонна с того же въезда (к ней можно примкнуть 4 с).
  function reserve(B, car) {
    const h = holds[B.id], t = C.time()
    prune(B, h, t)
    if (h.cars.includes(car)) { car.heldT = t; return true }
    if (!h.cars.length) { h.from = car.from; h.t0 = t; return take(B, h, car, t) }
    return h.from === car.from && t - h.t0 < 4 ? take(B, h, car, t) : false
  }
  // Перекрёсток со светофором: красный и жёлтый не пускают; на зелёный едущие прямо и направо держат его вместе
  // (встречные не пересекаются), левый поворот (left) один: ждёт, пока перекрёсток опустеет, и пока он ждёт,
  // новые к едущим не добавляются (иначе встречный поток не даст повернуть до конца зелёного).
  function reserveLit(B, car, left, ax) {
    const h = holds[B.id], t = C.time()
    prune(B, h, t)
    if (h.cars.includes(car)) { car.heldT = t; return true }
    if (lightOf(B, ax, t) !== 0) return false
    const waited = h.want && h.want !== car.id && t - h.wantT < 0.5
    if (!h.cars.length ? left || !waited : !h.left && !left && h.ax === ax && !waited) {
      if (!h.cars.length) { h.left = left; h.ax = ax }
      if (h.want === car.id) h.want = 0
      return take(B, h, car, t)
    }
    if (left) { h.want = car.id; h.wantT = t }
    return false
  }
  const holding = (B, car) => holds[B.id].cars.includes(car)
  function release(car) {
    if (car.held < 0) return
    const h = holds[car.held], i = h.cars.indexOf(car)
    if (i >= 0) h.cars.splice(i, 1)
    car.held = -1
  }
  // Круг ожидания: машины потока стоят и ждут друг друга по кругу (от помехи o по цепочке помех обратно к car).
  // true у младшей по номеру в круге: она проползает.
  function looped(car, o) {
    let min = car.id
    for (let i = 0; i < 6 && o && o !== car && o.ctl === 'ai' && o.wait > 1.5 && Math.abs(o.v) < 1; i++) { if (o.id < min) min = o.id; o = o.blocker }
    return o === car && min === car.id
  }

  // Что впереди машины в её коридоре: { d: свободно метров, v: скорость того вдоль курса, o }. Коридор по курсу
  // машины или по полосе F [x0, z0, ux, uz, сдвиг вправо]: в повороте курс метёт по соседним полосам, полоса нет.
  // calm: стоящие машины потока не в счёт (свою полосу смотрит коридор полосы, а стоящая в чужой полосе у своей
  // стоп-линии не помеха: иначе выезжающая с перекрёстка чуть косо вставала перед ней, а та ждала перекрёсток).
  function ahead(car, cars, reach, F, calm) {
    const fx = F ? F[2] : Math.cos(car.a), fz = F ? F[3] : Math.sin(car.a), x0 = F ? F[0] : car.x, z0 = F ? F[1] : car.z, lat = F ? F[4] : 0
    // Лучшее (ближнее) в трёх числах, объект ответа один в конце: без нового объекта и замыкания на каждую точку.
    let bd = Infinity, bv = 0, bo = null
    for (let n = cars.length, ci = 0; ci < n; ci++) {
      const o = cars[ci]
      if (o === car || Math.abs(o.x - car.x) + Math.abs(o.z - car.z) > reach + 8 || (calm && o.ctl === 'ai' && Math.abs(o.v) < 0.5)) continue
      const ox = Math.cos(o.a), oz = Math.sin(o.a), v = Math.max(0, o.v * (ox * fx + oz * fz))
      for (let i = 0; i < 3; i++) {
        const k = K3[i], dx = o.x + ox * o.d * k - x0, dz = o.z + oz * o.d * k - z0, f = dx * fx + dz * fz
        if (f <= 0 || f > reach + o.r || Math.abs(dz * fx - dx * fz - lat) > car.hw + o.r * 0.5 + 0.1) continue
        const d = f - car.hl - o.r
        if (d < bd) { bd = d; bv = v; bo = o }
      }
    }
    const bodies = C.bodies()
    for (let n = bodies.length, i = 0; i < n; i++) {
      const b = bodies[i], r = b.r || 0.45, dx = b.x - x0, dz = b.z - z0, f = dx * fx + dz * fz
      if (f <= 0 || f > reach + r || Math.abs(dz * fx - dx * fz - lat) > car.hw + r * 0.5 + 0.1) continue
      const d = f - car.hl - r
      if (d < bd) { bd = d; bv = 0; bo = b }
    }
    return bo ? { d: bd, v: bv, o: bo } : null
  }

  // Шаг машины потока.
  function drive(car, dt, cars) {
    if (car.stun > 0) { car.stun -= dt; car.wait = 0; steer(car, dt, car.a, 0, true); return }
    // Сдаёт назад ровно (упёрлась в чужую машину вплотную): даёт ей место выехать.
    if (car.back > 0) { car.back -= dt; car.v += clamp(-2.5 - car.v, -9 * dt, 9 * dt); move(car, dt, 0, 0); return }
    if (car.next < 0) car.next = pickNext(car)
    let A = nodes[car.from], B = nodes[car.to], N = nodes[car.next]
    let ex = Math.sign(B.x - A.x), ez = Math.sign(B.z - A.z), len = Math.abs(B.x - A.x) + Math.abs(B.z - A.z)
    let s = (car.x - A.x) * ex + (car.z - A.z) * ez
    const turn = turnOf(A, B, N), at = len - (turn === 1 ? ROAD / 2 + 2 : turn === -1 ? 1.5 : turn === 2 ? ROAD / 2 : 0)
    if (s >= at) {
      car.from = B.id; car.to = N.id; car.next = -1; car.pass = 0
      A = B; B = N; ex = Math.sign(B.x - A.x); ez = Math.sign(B.z - A.z); len = Math.abs(B.x - A.x) + Math.abs(B.z - A.z)
      s = (car.x - A.x) * ex + (car.z - A.z) * ez
    }
    // Перекрёсток позади: отпустить.
    if (car.held === A.id && s > ROAD / 2 + car.hl + 0.5) release(car)
    let vt = car.cruise
    const lineA = Math.atan2(ez, ex), off = car.pass > 0 ? -LANE : LANE, look = 4 + Math.abs(car.v) * 0.35, st = s + look
    const ta = Math.atan2(A.z + ez * st + ex * off - car.z, A.x + ex * st - ez * off - car.x)
    const turning = Math.abs(wrap(lineA - car.a)) > 0.3
    if (turning) vt = Math.min(vt, 4.5)
    if (car.next >= 0 && turnOf(A, B, nodes[car.next]) !== 0 && s > len - 14) vt = Math.min(vt, 4.5)
    // Перед перекрёстком: занят чужим потоком, значит ждать у края.
    // Выезд занят стоящей машиной: на перекрёсток не въезжать (иначе затор запирает все четыре стороны).
    const box = len - ROAD / 2 - (s + car.hl), ax = ex ? 0 : 1
    if (box < 7.5 && box > -1) {
      if (car.next < 0) car.next = pickNext(car)
      let full = exitFull(car, cars, B, nodes[car.next])
      // Выезд занят очередью дольше 2,5 с: другой улицей (иначе четыре очереди вокруг квартала, где каждая
      // первая машина ждёт места в следующей, стоят вечно).
      if (full && (car.fullT += dt) > 2.5) {
        car.fullT = 0
        const alt = B.nb.filter((id) => id !== A.id && id !== car.next && !exitFull(car, cars, B, nodes[id]))
        if (alt.length) { car.next = alt[Math.floor(C.R() * alt.length)]; full = false }
      } else if (!full) car.fullT = 0
      if (full && holding(B, car)) release(car)
      // Встать перед стоп-линией: нос в 3 м от перекрёстка, за переходом.
      if (full || queued(car, cars, A, ex, ez, s, len) || !(B.light ? reserveLit(B, car, turnOf(A, B, nodes[car.next]) < 0 || turnOf(A, B, nodes[car.next]) === 2, ax) : reserve(B, car))) vt = Math.min(vt, stopSpeed(box - 3))
    }
    // Впереди красный или жёлтый: очередь у светофора не затор (не сигналить, не объезжать, не считать ожидание).
    const red = B.light && lightOf(B, ax, C.time()) !== 0 && !holding(B, car)
    // Помеха на своей полосе (далеко) и прямо по курсу (вплотную: чуть косой курс иначе цепляет встречную полосу).
    // В повороте курс метёт по машинам у соседних стоп-линий: по курсу смотрим только пеших.
    const reach = 10 + Math.abs(car.v) * 1.6, gl = ahead(car, cars, reach, [A.x + ex * s, A.z + ez * s, ex, ez, off]), gh = turning ? ahead(car, NONE, 3.2) : ahead(car, cars, 6, null, true)
    const g = !gl ? gh : !gh || gl.d < gh.d ? gl : gh
    let hard = false
    if (g) {
      const free = g.d - 2.2
      // Машины потока ждут друг друга по кругу дольше 3 с: младшая по номеру проползает (заденут: растолкает).
      if (car.wait > 3 && looped(car, g.o)) vt = Math.min(vt, 2.5)
      else vt = Math.min(vt, free <= 0 ? 0 : stopSpeed(free) * 0.8 + g.v)
      hard = g.d < 1.2
      if (g.d < 4.5 && g.v < 0.5 && Math.abs(car.v) < 1) { car.wait += red ? 0 : dt; car.blocker = g.o } else car.wait = Math.max(0, car.wait - dt * 2)
    } else car.wait = Math.max(0, car.wait - dt * 2)
    // Стоит за помехой: гудок, потом объезд по встречной, если она свободна и перекрёсток не рядом. Очередь
    // потока не объезжают: объезд только того, что само не уедет (брошенная машина, остов, пеший).
    car.honk -= dt
    if (car.wait > 1.2 && car.honk <= 0 && !red && (!car.blocker || car.blocker.ctl !== 'ai' || car.wait > 6)) { car.honk = 2.6 + C.R() * 2.5; C.emit('horn', { x: car.x, z: car.z, car: car.id }) }
    if (car.pass > 0) {
      car.pass -= dt
      const b = car.blocker
      if (!b || (b.x - A.x) * ex + (b.z - A.z) * ez < s - car.hl - 3) car.pass = 0
    } else if (car.wait > 2.6 && car.blocker && car.blocker.ctl !== 'ai' && s > 5 && s < len - 13 && oncomingFree(car, cars, A, ex, ez, s)) { car.pass = 5; car.wait = 0 }
    else if (car.wait > 4 && g && g.d < 1 && car.blocker && car.blocker.ctl && car.blocker.ctl !== 'ai') { car.back = 1.3; car.wait = 1.5 }
    steer(car, dt, ta, vt > 0.2 ? 1 : 0, vt <= 0.2, vt)
    if (hard && car.v > 0) car.v = Math.max(0, car.v - 30 * dt)
  }
  // Перед машиной на её полосе до перекрёстка есть другая: перекрёсток берёт только первая в очереди (иначе
  // вторая, взяв его, пока первая ждёт места на выезде, держит его за спиной первой, и обе стоят).
  function queued(car, cars, A, ex, ez, s, len) {
    for (const o of cars) {
      if (o === car) continue
      const so = (o.x - A.x) * ex + (o.z - A.z) * ez
      if (so > s && so < len - ROAD / 2 + 1 && Math.abs(-(o.x - A.x) * ez + (o.z - A.z) * ex - LANE) < 1.7) return true
    }
    return false
  }
  // На выезде с перекрёстка B в сторону N стоит машина, и своей за ней не встать, не заперев перекрёсток. Или на
  // всей улице до следующего перекрёстка уже две машины и хоть одна стоит: третья встала бы хвостом на перекрёстке
  // (улица вмещает две-три), а четыре таких очереди вокруг квартала запирают друг друга навсегда.
  function exitFull(car, cars, B, N) {
    const wx = Math.sign(N.x - B.x), wz = Math.sign(N.z - B.z), end = Math.abs(N.x - B.x) + Math.abs(N.z - B.z) - ROAD / 2
    let queue = 0, stands = false
    for (const o of cars) {
      if (o === car) continue
      const rx = o.x - B.x, rz = o.z - B.z, along = rx * wx + rz * wz
      if (along <= ROAD / 2 - 0.5 || along >= end || Math.abs(-rx * wz + rz * wx - LANE) >= 1.7) continue
      const slow = Math.abs(o.v) <= 1.2
      if (slow && along < ROAD / 2 + 10) return true
      queue++; stands = stands || slow
    }
    return queue >= 2 && stands
  }
  // Встречная полоса свободна на объезд: никого от 6 м позади до 30 м впереди.
  function oncomingFree(car, cars, A, ex, ez, s) {
    for (const o of cars) {
      if (o === car) continue
      const so = (o.x - A.x) * ex + (o.z - A.z) * ez, lo = -(o.x - A.x) * ez + (o.z - A.z) * ex
      if (so > s - 6 && so < s + 30 && lo > -LANE - 2 && lo < 0.2) return false
    }
    return true
  }

  // ---------- столкновения ----------
  const P = [0, 0]
  // Круг (x, z, r) и прямоугольник b: вектор выталкивания в P, true если задел.
  function boxPush(x, z, r, b) {
    const px = clamp(x, b.x - b.w, b.x + b.w), pz = clamp(z, b.z - b.d, b.z + b.d), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz)
    if (d >= r) return false
    if (d > 1e-6) { P[0] = dx / d * (r - d); P[1] = dz / d * (r - d); return true }
    const ex = b.w - Math.abs(x - b.x), ez = b.d - Math.abs(z - b.z)
    if (ex < ez) { P[0] = (x < b.x ? -1 : 1) * (ex + r); P[1] = 0 } else { P[0] = 0; P[1] = (z < b.z ? -1 : 1) * (ez + r) }
    return true
  }
  // Удар о неподвижное: сдвиг (px, pz) круга k машины; импульс с отскоком и разворотом (genre-topdown-city-phys.js),
  // прочность (событие crash в точке удара; prop: столб, дерево и др. из мелочей улицы, иначе стена).
  function bump(car, k, px, pz, prop) {
    const into = wallHit(car, k, px, pz)
    if (into > 4.5) {
      const l = Math.hypot(px, pz) || 1, fx = Math.cos(car.a), fz = Math.sin(car.a)
      crash(car, null, into, car.x + fx * car.d * k - px / l * car.r, car.z + fz * car.d * k - pz / l * car.r, prop || 'wall')
    }
  }
  function crash(a, b, k, x, z, prop) {
    const t = C.time()
    if (t - a.hitT < 0.25) return
    a.hitT = t
    if (b) b.hitT = t
    const dmg = Math.max(0, (k - (b ? 3 : 4.5)) * (b ? 2.6 : 3.2))
    C.emit('crash', { x: x === undefined ? a.x : x, z: z === undefined ? a.z : z, k, car: a.id, other: b ? b.id : 0, dmg, prop: b ? 'car' : prop || 'wall' })
    C.hurtCar(a, dmg, b)
    if (b) C.hurtCar(b, dmg, a)
  }
  const still = (car) => Math.abs(car.v) < 0.05 && !car.s && !car.w && !car.moved
  function collide(cars) {
    const W = C.W, D = C.D
    for (const car of cars) {
      if (car.ctl === 'parked' && still(car)) continue
      car.moved = false
      const fx = Math.cos(car.a), fz = Math.sin(car.a)
      for (let ki = 0; ki < 3; ki++) {
        const k = K3B[ki]
        let x = car.x + fx * car.d * k, z = car.z + fz * car.d * k
        for (const b of C.blocks) if (Math.abs(x - b.x) < b.w + car.r && Math.abs(z - b.z) < b.d + car.r && boxPush(x, z, car.r, b)) { bump(car, k, P[0], P[1]); x += P[0]; z += P[1] }
        for (const t of C.covers) { const dx = x - t.x, dz = z - t.z, rr = t.r + car.r; if (dx >= rr || dx <= -rr || dz >= rr || dz <= -rr) continue; const d = Math.hypot(dx, dz); if (d < rr && d > 1e-6) { const o = (rr - d) / d; bump(car, k, dx * o, dz * o, t.prop || 'tree'); x += dx * o; z += dz * o } }
        const ox = x < -W + car.r ? -W + car.r - x : x > W - car.r ? W - car.r - x : 0, oz = z < -D + car.r ? -D + car.r - z : z > D - car.r ? D - car.r - z : 0
        if (ox || oz) bump(car, k, ox, oz)
      }
    }
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i]
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j], reach = a.hl + b.hl + 0.4
        if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach) continue
        if (still(a) && still(b)) continue
        pair(a, b)
      }
    }
  }
  // Две машины: круги расталкиваются по весу (стоящая на месте тяжелее), удар — импульс в точке касания по массам,
  // обеим вращение (genre-topdown-city-phys.js): задетую отбрасывает и разворачивает.
  function pair(a, b) {
    const ax = Math.cos(a.a), az = Math.sin(a.a), bx = Math.cos(b.a), bz = Math.sin(b.a)
    let hit = false, nx = 0, nz = 0, cx = 0, cz = 0, deep = 0
    for (let ii = 0; ii < 3; ii++) for (let jj = 0; jj < 3; jj++) {
      const i = K3[ii], j = K3[jj], px = a.x + ax * a.d * i, pz = a.z + az * a.d * i
      const dx = b.x + bx * b.d * j - px, dz = b.z + bz * b.d * j - pz, d = Math.hypot(dx, dz), rr = a.r + b.r - 0.15
      if (d >= rr || d < 1e-6) continue
      const o = (rr - d) / d, ha = a.dead || a.ctl === 'parked' ? 2 : 1, hb = b.dead || b.ctl === 'parked' ? 2 : 1, wa = hb / (ha + hb)
      a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * (1 - wa); b.z += dz * o * (1 - wa)
      hit = true
      if (rr - d > deep) { deep = rr - d; nx = dx / d; nz = dz / d; cx = px + nx * a.r; cz = pz + nz * a.r }
    }
    if (!hit) return
    a.moved = b.moved = true
    // Медленный толчок (до 1,5 м/с) скорость не гасит: стоящую машину можно сдвинуть, очередь не дрожит.
    const close = carHit(a, b, cx, cz, nx, nz, 1.5)
    if (close <= 3) return
    if (a.ctl === 'ai') a.stun = Math.max(a.stun, 1.4)
    if (b.ctl === 'ai') b.stun = Math.max(b.stun, 1.4)
    crash(a, b, close, cx, cz)
  }
  return { drive, collide, release, reset, ahead, turnOf, holds }
}
