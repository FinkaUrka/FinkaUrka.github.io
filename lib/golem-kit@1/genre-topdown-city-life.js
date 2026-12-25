/*
 * genre-topdown-city-life.js: прохожие и полиция города (genre-topdown-city.js) без three и DOM.
 *
 * Прохожий { id, b (квартал), s (место на петле тротуара), dir, x, z, a, st: walk | cross | flee | back, look }:
 * ходит по тротуару вокруг квартала, на углу иногда переходит дорогу к соседнему кварталу (поток перед ним
 * тормозит; у светофора идёт, когда машинам той улицы красный), от выстрелов, взрыва и машины рядом бежит прочь, потом возвращается на тротуар. Сбит быстрой машиной
 * или убит: с него падают деньги, герою розыск.
 * Полиция: машины погони (ctl 'cop') едут к герою по дорогам (driveGo), вблизи напрямую и на таран; герой пешком
 * или стоит: высаживают пеших (враги темы cop, с четырёх звёзд swat). Патруль ездит в потоке и вступает в погоню.
 * Розыск снят: машины погони уходят в поток, пешие успокаиваются и уходят из мира вдали от героя.
 * K: состояние города (genre-topdown-city.js), core: его ядро.
 * Улица с уровня глаз (O.eye, камера behind): видов прохожих вдвое больше, у каждого свой рост (tall); часть стоит
 * группами по двое-трое лицом друг к другу (stand), гуляющие иногда останавливаются у витрины; стоящий рядом с
 * героем оборачивается к нему, идущий навстречу обходит его; на ствол, наведённый в упор (H.aimAt), бегут прочь.
 */
import { steer } from './genre-topdown-city-cars.js'
import { driveGo, nearNode, lanePoint, loopPoint, loopNeighbor, lightOf, LOOP, LOOP_CORNERS, LOOP_X, LOOP_Z } from './genre-topdown-city-plan.js'

export const PED_LOOKS = 6
// Групп стоящих на улицу с уровня глаз (доля от числа прохожих) и сколько они стоят (с).
const GROUPS = 0.22, STAND = [9, 26]
const PED_R = 0.38
// Машин погони по звёздам; пеших полицейских разом не больше FOOT (на телефоне погоня и пеших меньше: кадры).
const CHASE = [0, 1, 2, 2, 3, 4], CHASE_TOUCH = [0, 1, 2, 2, 2, 3]
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }
const sideOf = (s) => (s < LOOP_CORNERS[1] ? 0 : s < LOOP_CORNERS[2] ? 1 : s < LOOP_CORNERS[3] ? 2 : 3)

export function makeLife(core) {
  const { c, O, R, emit } = core
  // С уровня глаз прохожих в 2,6 раза гуще (дальних рисует толпа набора: дёшево), улица не пустая.
  const want = Math.min(core.touch ? (O.eye ? 40 : 22) : (O.eye ? 70 : 40), Math.round(c.blocks.length * 2.5 * O.people * (O.eye ? 2.6 : 1))), FOOT = core.touch ? 4 : 6
  let K = null

  // ---------- прохожие ----------
  function addPed(b, s, dir) {
    const p = loopPoint(b, s), ped = { id: core.uid(), b: b.id, s, dir, x: p[0], z: p[1], a: Math.atan2(p[3] * dir, p[2] * dir), sp: 1.3 + R() * 0.6, st: 'walk', t: 0, look: Math.floor(R() * (O.eye ? PED_LOOKS * 2 : PED_LOOKS)), r: PED_R, tx: 0, tz: 0, nb: -1, ns: 0, moving: true }
    if (O.eye) { ped.tall = 0.9 + R() * 0.2; ped.off = 0 }
    K.peds.push(ped)
    return ped
  }
  function spawnPed(min) {
    const H = core.hero()
    for (let tries = 0; tries < 8; tries++) {
      const b = c.blocks[Math.floor(R() * c.blocks.length)], s = R() * LOOP, p = loopPoint(b, s)
      if (Math.hypot(p[0] - H.x, p[1] - H.z) >= min) return addPed(b, s, R() < 0.5 ? 1 : -1)
    }
    return null
  }
  function flee(p, x, z, t) {
    if (p.st !== 'flee') p.t = 0
    p.st = 'flee'; p.t = Math.max(p.t, t); p.fx = x; p.fz = z
  }
  // Испуг: прохожие ближе r бегут от точки t секунд.
  function scare(x, z, r, t = 3) { for (const p of K.peds) if (Math.hypot(p.x - x, p.z - z) < r) flee(p, x, z, t + R()) }
  // Ствол героя наведён на прохожего (улица с уровня глаз, прицел по взгляду камеры): тот и стоящие рядом бегут.
  function aimed(H) {
    if (!O.eye || K.car || !(H.aimAt > 0)) return
    const ax = Math.cos(H.aim), az = Math.sin(H.aim)
    for (const p of K.peds) {
      if (p.st === 'flee') continue
      const dx = p.x - H.x, dz = p.z - H.z, f = dx * ax + dz * az, l = Math.abs(dx * az - dz * ax)
      if (f > 0.5 && f < 14 && l < 0.9) scare(p.x, p.z, 3.5, 2.5)
    }
  }
  // car: сбит машиной — вид отбрасывает тело по её скорости (vx, vz в событии).
  function killPed(p, by, car) {
    const i = K.peds.indexOf(p)
    if (i < 0) return
    K.peds.splice(i, 1)
    const fx = car ? Math.cos(car.a) : 0, fz = car ? Math.sin(car.a) : 0, s = car ? car.s || 0 : 0
    emit('pedDown', { id: p.id, x: p.x, z: p.z, by, vx: car ? fx * car.v - fz * s : 0, vz: car ? fz * car.v + fx * s : 0 })
    core.dropCash(p.x, p.z, 5 + R() * 25)
    scare(p.x, p.z, 10)
    if (by === 'hero') core.crime(1, 'ped')
  }
  // Ближняя точка петли своего квартала: s.
  function loopNear(b, x, z) {
    const dx = Math.max(-LOOP_X, Math.min(LOOP_X, x - b.x)), dz = Math.max(-LOOP_Z, Math.min(LOOP_Z, z - b.z))
    const gx = LOOP_X - Math.abs(dx), gz = LOOP_Z - Math.abs(dz)
    if (gz < gx) return dz < 0 ? dx + LOOP_X : LOOP_CORNERS[2] + (LOOP_X - dx)
    return dx > 0 ? LOOP_CORNERS[1] + dz + LOOP_Z : LOOP_CORNERS[3] + (LOOP_Z - dz)
  }
  // Светофор у перехода из (x0, z0) в (x1, z1): идти можно, когда улице, которую переходят, красный (переход
  // вдоль x пересекает улицу вдоль z и наоборот). Без светофора всегда можно.
  function walkOk(x0, z0, x1, z1) {
    const n = nearNode(c, (x0 + x1) / 2, (z0 + z1) / 2)
    return !n.light || lightOf(n, Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 1 : 0, core.S().t) === 2
  }
  function go(p, tx, tz, sp, dt) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz)
    if (d < 0.15) return true
    const k = Math.min(1, sp * dt / d)
    p.x += dx * k; p.z += dz * k; p.a = Math.atan2(dz, dx)
    return false
  }
  // Группа: двое-трое стоят у тротуара лицом друг к другу (улица с уровня глаз).
  function group(min) {
    const H = core.hero()
    for (let tries = 0; tries < 6; tries++) {
      const b = c.blocks[Math.floor(R() * c.blocks.length)], s = R() * LOOP, q = loopPoint(b, s)
      if (Math.hypot(q[0] - H.x, q[1] - H.z) < min) continue
      const n = 2 + (R() < 0.4 ? 1 : 0), t = STAND[0] + R() * (STAND[1] - STAND[0]), list = []
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R(), p = addPed(b, s, R() < 0.5 ? 1 : -1)
        p.x = q[0] + Math.cos(a) * 0.55; p.z = q[1] + Math.sin(a) * 0.55; p.st = 'stand'; p.t = t + R() * 2; p.a = Math.atan2(q[1] - p.z, q[0] - p.x); p.moving = false; p.cx = q[0]; p.cz = q[1]
        list.push(p)
      }
      return list
    }
    return null
  }
  // Ближе этого к герою стоящий оборачивается, идущий обходит.
  const NOTICE = 3.2, PASS = 1.15
  function stepPeds(dt) {
    const H = core.hero(), heroOn = !K.car && !(H.down > 0)
    for (const p of K.peds) {
      const b = c.blocks[p.b]
      p.moving = true
      if (p.st === 'stand') {
        p.moving = false
        const dh = Math.hypot(H.x - p.x, H.z - p.z)
        // Герой рядом: смотрит на него; ушёл: снова к своим.
        const wa = heroOn && dh < NOTICE ? Math.atan2(H.z - p.z, H.x - p.x) : Math.atan2(p.cz - p.z, p.cx - p.x)
        p.a += wrap(wa - p.a) * Math.min(1, dt * 4)
        if ((p.t -= dt) <= 0) { p.st = 'back'; p.s = loopNear(b, p.x, p.z); const q = loopPoint(b, p.s); p.tx = q[0]; p.tz = q[1] }
        continue
      }
      if (p.st === 'walk' && O.eye) {
        // Навстречу герою: шаг в сторону (к дороге или к стене), потом обратно на тропу.
        const q = loopPoint(b, p.s), dh = Math.hypot(H.x - p.x, H.z - p.z), ahead = (H.x - p.x) * Math.cos(p.a) + (H.z - p.z) * Math.sin(p.a)
        const want = heroOn && dh < PASS + 1.2 && ahead > -0.3 ? (((H.x - q[0]) * -q[3] + (H.z - q[1]) * q[2]) * p.dir > 0 ? -0.85 : 0.85) : 0
        p.off += (want - p.off) * Math.min(1, dt * 5)
        // Иногда встаёт у витрины на несколько секунд (лицом к дому).
        if (R() < dt * 0.012) { p.st = 'stand'; p.t = 3 + R() * 5; p.moving = false; p.cx = b.x; p.cz = b.z; continue }
      }
      if (p.st === 'walk') {
        const k0 = sideOf(p.s)
        let s = p.s + p.dir * p.sp * dt
        const out = s < 0 || s >= LOOP
        s = ((s % LOOP) + LOOP) % LOOP
        const k1 = sideOf(s)
        if (k1 !== k0 || out) {
          // Угол: иногда через дорогу к соседнему кварталу, той же стороной дальше.
          const corner = p.dir > 0 ? k1 : k0, nb = R() < 0.35 ? loopNeighbor(c, b, corner, p.dir) : null
          const ns = !nb ? 0 : p.dir > 0 ? LOOP_CORNERS[(corner + 3) % 4] : (corner === 3 ? LOOP : LOOP_CORNERS[corner + 1]) - 0.01, q = nb ? loopPoint(nb, ns) : null
          // Машина едет к переходу: прохожий не выходит под колёса, идёт дальше вокруг квартала.
          if (nb && !K.cars.some((o) => Math.abs(o.v) > 2 && Math.hypot(o.x - (p.x + q[0]) / 2, o.z - (p.z + q[1]) / 2) < 12) && walkOk(p.x, p.z, q[0], q[1])) {
            p.st = 'cross'; p.tx = q[0]; p.tz = q[1]; p.nb = nb.id; p.ns = ns
            continue
          }
        }
        p.s = s
        const q = loopPoint(b, s), off = p.off || 0
        p.x = q[0] - q[3] * off * p.dir; p.z = q[1] + q[2] * off * p.dir; p.a = Math.atan2(q[3] * p.dir, q[2] * p.dir)
        // Шаг в сторону от героя: мелочи улицы твёрдые (скамейка, вазон), прохожий не входит в них.
        if (O.eye && Math.abs(off) > 0.3) core.baseCollide(p, PED_R)
      } else if (p.st === 'cross') {
        if (go(p, p.tx, p.tz, p.sp * 1.15, dt)) { p.b = p.nb; p.s = p.ns; p.st = 'walk' }
      } else if (p.st === 'flee') {
        const dx = p.x - p.fx, dz = p.z - p.fz, d = Math.hypot(dx, dz) || 1
        p.x += dx / d * 4.6 * dt; p.z += dz / d * 4.6 * dt; p.a = Math.atan2(dz, dx)
        core.baseCollide(p, PED_R)
        if ((p.t -= dt) <= 0) {
          // Обратно на тротуар ближнего квартала.
          let best = b, bd = 1e9
          for (const q of c.blocks) { const dd = Math.abs(q.x - p.x) + Math.abs(q.z - p.z); if (dd < bd) { bd = dd; best = q } }
          p.b = best.id; p.s = loopNear(best, p.x, p.z); p.st = 'back'
          const q = loopPoint(best, p.s)
          p.tx = q[0]; p.tz = q[1]
        }
      } else if (go(p, p.tx, p.tz, p.sp * 1.3, dt)) p.st = 'walk'
    }
  }
  // Водитель брошенной машины выбегает и бежит прочь.
  function driverOut(car) {
    const b = c.blocks.reduce((u, q) => (Math.abs(q.x - car.x) + Math.abs(q.z - car.z) < Math.abs(u.x - car.x) + Math.abs(u.z - car.z) ? q : u))
    const p = addPed(b, loopNear(b, car.x, car.z), 1)
    p.x = car.x + Math.sin(car.a) * (car.hw + 0.6); p.z = car.z - Math.cos(car.a) * (car.hw + 0.6)
    flee(p, car.x, car.z, 3.5)
  }

  // ---------- наезды ----------
  function runOver() {
    const S = core.S(), H = S.hero
    for (const car of K.cars) {
      const v = Math.abs(car.v)
      if (v < 2.5 || car.dead) continue
      const fx = Math.cos(car.a), fz = Math.sin(car.a), mine = car === K.car
      const touch = (o, r) => {
        if (Math.abs(o.x - car.x) > car.hl + r + 0.2 || Math.abs(o.z - car.z) > car.hl + r + 0.2) return false
        for (const k of [-1, 0, 1]) if (Math.hypot(o.x - car.x - fx * car.d * k, o.z - car.z - fz * car.d * k) < car.r + r) return true
        return false
      }
      // С уровня глаз: машина героя летит на прохожего (через 0,7 с будет рядом): отпрыгивает заранее.
      if (O.eye && mine && v > 4) {
        const ax = car.x + fx * Math.sign(car.v) * v * 0.7, az = car.z + fz * Math.sign(car.v) * v * 0.7
        for (const p of K.peds) if (p.st !== 'flee' && Math.abs(p.x - ax) < 4 && Math.abs(p.z - az) < 4) {
          const t = Math.max(0, Math.min(1, ((p.x - car.x) * (ax - car.x) + (p.z - car.z) * (az - car.z)) / ((ax - car.x) ** 2 + (az - car.z) ** 2 || 1)))
          // Прочь от ближней точки пути машины: вбок с её дороги.
          const qx = car.x + (ax - car.x) * t, qz = car.z + (az - car.z) * t
          if (Math.hypot(p.x - qx, p.z - qz) < 2.2) flee(p, qx - fz * 0.01, qz + fx * 0.01, 1.2)
        }
      }
      for (const p of K.peds.slice()) {
        if (Math.abs(p.x - car.x) > 6 || Math.abs(p.z - car.z) > 6) continue
        if (touch(p, PED_R)) { if (v > 5) { killPed(p, mine ? 'hero' : 'car', car); car.v *= 0.94 } else flee(p, car.x, car.z, 1.2) } else if (mine && v > 6 && p.st !== 'flee') flee(p, car.x, car.z, 1.5)
      }
      if (v > 4) for (const e of S.enemies.slice()) if (e.hp > 0 && touch(e, e.r)) {
        const d = Math.hypot(e.x - car.x, e.z - car.z) || 1
        core.damage(e, v * 9, (e.x - car.x) / d, (e.z - car.z) / d, 2)
        car.v *= 0.92; core.hurtCar(car, 2)
      }
      // Машина на ходу бьёт пешего героя.
      if (!K.car && !mine && car.ctl !== 'parked' && v > 3.5 && !(H.down > 0) && touch(H, 0.45)) {
        if (core.hurt(v * 2.2, car.x, car.z, H)) { H.vx += fx * Math.sign(car.v) * 7; H.vz += fz * Math.sign(car.v) * 7 }
        if (car.ctl === 'ai') car.stun = 1.2
      }
    }
  }

  // ---------- полиция ----------
  const cops = () => core.S().enemies.filter((e) => e.cop && !e.calm && e.hp > 0)
  const copsNear = (x, z, r) => cops().some((e) => Math.hypot(e.x - x, e.z - z) < r) || K.cars.some((o) => o.ctl === 'cop' && Math.hypot(o.x - x, o.z - z) < r + 6)
  // Видит ли героя полиция: пеший в 20 м или машина погони в 24 м, без домов на линии.
  function seen() {
    const H = core.hero()
    for (const e of cops()) if (Math.hypot(e.x - H.x, e.z - H.z) < 20 && core.clear(e.x, e.z, H.x, H.z, 0)) return true
    for (const o of K.cars) if (o.police && (o.ctl === 'cop' || o.crew > 0) && !o.dead && Math.hypot(o.x - H.x, o.z - H.z) < 24 && core.clear(o.x, o.z, H.x, H.z, 0)) return true
    return false
  }
  function spawnFoot(kind, x, z) {
    const at = core.nav.near(x, z), e = core.spawn(kind, at)
    if (e) e.cop = true
    return e
  }
  // Высадка: пешие у машины, сама машина остаётся стоять.
  function deploy(car) {
    const room = FOOT - cops().length, n = Math.min(car.crew, Math.max(0, room)), kind = K.stars >= 4 && core.T.enemies.swat ? 'swat' : 'cop'
    for (let i = 0; i < n; i++) { const s = (i ? 1 : -1) * (car.hw + 0.9); spawnFoot(kind, car.x - Math.sin(car.a) * s, car.z + Math.cos(car.a) * s) }
    if (n > 0 || car.burn > 0) { car.crew = 0; car.ctl = 'parked' }
    if (n > 0) emit('deploy', { car: car.id, x: car.x, z: car.z, n })
  }
  // Охрана банка у входа.
  function guards(pl) { if (cops().length < FOOT - 1) for (const s of [-1, 1]) spawnFoot('cop', pl.x + s * 2.4, pl.z + 0.6) }
  // Банда задания: n врагов вокруг точки, ждут героя.
  function gang(id, x, z, n, tag) {
    const out = []
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + R(), at = core.nav.near(x + Math.cos(a) * (2 + R() * 3), z + Math.sin(a) * (2 + R() * 3)), e = core.spawn(id, at)
      if (e) { e.idle = true; e.gang = tag; out.push(e) }
    }
    return out
  }
  // Машина погони: к герою (или туда, где его видели) по дорогам, вблизи напрямую.
  function copDrive(car, dt) {
    const H = core.hero(), d = Math.hypot(H.x - car.x, H.z - car.z)
    if (car.back > 0) { car.back -= dt; steer(car, dt, car.a + Math.PI - 0.6, 1, false, 6); return }
    const direct = K.seen && d < 22 && core.clear(car.x, car.z, H.x, H.z, 0.6)
    const tx = K.seen ? H.x : K.last[0], tz = K.seen ? H.z : K.last[1]
    const g = direct ? [H.x + (H.vx || 0) * 0.3, H.z + (H.vz || 0) * 0.3] : driveGo(c, car.x, car.z, car.a, tx, tz)
    let ta = Math.atan2(g[1] - car.z, g[0] - car.x), vt = car.vmax, brake = false
    if (Math.abs(wrap(ta - car.a)) > 0.7) vt = 7
    // К перекрёстку не быстрее, чем можно повернуть.
    else if (!direct && Math.hypot(g[0] - car.x, g[1] - car.z) < 13) vt = 8.5
    // Чужая машина впереди: объехать левее и сбавить; машину героя таранит.
    const o = core.traffic.ahead(car, K.cars.filter((q) => q !== K.car), 9)
    if (o) { vt = Math.min(vt, (o.d < 3 ? 3 : 8) + o.v); ta -= 0.55 }
    const slow = !K.car || Math.abs(K.car.v) < 3
    if (direct && d < 8.5 && slow) { brake = true; if (Math.abs(car.v) < 1.5 && car.crew > 0) deploy(car) }
    // Потерян след: доехали до места, где видели, дальше к ближнему перекрёстку у героя.
    if (!K.seen && Math.hypot(tx - car.x, tz - car.z) < 9) { const n = nearNode(c, H.x + (R() - 0.5) * 50, H.z + (R() - 0.5) * 50); K.last = [n.x, n.z] }
    if (Math.abs(car.v) < 0.6 && !brake) { if ((car.stuck += dt) > 1.2) { car.stuck = 0; car.back = 0.9 } } else car.stuck = 0
    steer(car, dt, ta, brake ? 0 : 1, brake, vt)
    if ((car.honk -= dt) <= 0 && d < 30) { car.honk = 1.6; emit('siren', { x: car.x, z: car.z, car: car.id }) }
  }
  // Машина погони у края города, не ближе 30 м к герою.
  function spawnChase() {
    const H = core.hero()
    // Сперва патруль из потока не дальше 70 м.
    let car = K.cars.filter((o) => o.police && o.ctl === 'ai' && o.crew > 0 && !o.dead).sort((u, v) => core.dist(u, H) - core.dist(v, H))[0]
    if (car && core.dist(car, H) < 70) core.traffic.release(car)
    else {
      const far = c.nodes.filter((n) => { const dd = Math.hypot(n.x - H.x, n.z - H.z); return dd > 30 && dd < 75 }), n = (far.length ? far : c.nodes)[Math.floor(R() * (far.length || c.nodes.length))]
      const to = c.nodes[n.nb.slice().sort((u, v) => Math.hypot(c.nodes[u].x - H.x, c.nodes[u].z - H.z) - Math.hypot(c.nodes[v].x - H.x, c.nodes[v].z - H.z))[0]], p = lanePoint(n, to, 0.2)
      if (K.cars.some((o) => Math.abs(o.x - p[0]) + Math.abs(o.z - p[1]) < 8)) return null
      car = core.addCar('car', p[0], p[1], p[2])
      car.police = true; car.vmax = 15
    }
    car.ctl = 'cop'; car.crew = 2; car.stuck = 0; car.back = 0; car.honk = 0; car.rev = false
    return car
  }
  // Розыск снят: погоня уходит в поток, пешие успокаиваются.
  function calm() {
    for (const o of K.cars) {
      if (o.ctl !== 'cop') continue
      const n = nearNode(c, o.x, o.z), fx = Math.cos(o.a), fz = Math.sin(o.a)
      const to = n.nb.slice().sort((u, v) => ((c.nodes[v].x - n.x) * fx + (c.nodes[v].z - n.z) * fz) - ((c.nodes[u].x - n.x) * fx + (c.nodes[u].z - n.z) * fz))[0]
      o.ctl = 'ai'; o.from = n.id; o.to = to; o.next = -1; o.wait = 0; o.pass = 0
    }
    for (const e of core.S().enemies) if (e.cop) { e.calm = true; e.idle = true }
  }
  function police(dt) {
    const S = core.S(), H = S.hero
    if (K.stars > 0 && (K.copT -= dt) <= 0) {
      K.copT = 3.5
      const n = K.cars.reduce((s, o) => s + (o.ctl === 'cop' ? 1 : 0), 0)
      if (n < (core.touch ? CHASE_TOUCH : CHASE)[K.stars] + (O.police >= 1.5 ? 1 : 0)) spawnChase()
    }
    // Вдали от героя пешие и брошенные машины полиции уходят из мира.
    for (const e of S.enemies.slice()) if (e.cop && Math.hypot(e.x - H.x, e.z - H.z) > (e.calm ? 26 : 48)) core.drop(e)
    if (!K.stars) for (let i = K.cars.length - 1; i >= 0; i--) { const o = K.cars[i]; if (o.police && o.ctl === 'parked' && o !== K.car && core.dist(o, H) > 55) K.cars.splice(i, 1) }
  }
  // Взрыв: прохожие в радиусе гибнут (by: взрыв от оружия героя), остальные бегут.
  function blast(x, z, r, mine) {
    for (const p of K.peds.slice()) if (Math.hypot(p.x - x, p.z - z) < r) killPed(p, mine ? 'hero' : 'boom')
    scare(x, z, r + 12)
  }
  return {
    scare, killPed, driverOut, deploy, guards, gang, copDrive, calm, seen, copsNear, blast,
    reset() {
      K = core.K
      const g = O.eye ? Math.round(want * GROUPS / 2.4) : 0
      for (let i = 0; i < g; i++) group(6)
      for (let i = K.peds.length; i < want; i++) spawnPed(6)
    },
    step(dt) {
      stepPeds(dt)
      aimed(core.hero())
      runOver()
      if (O.police) police(dt)
      if (K.peds.length < want && (K.pedT -= dt) <= 0) {
        K.pedT = 2.5
        // С уровня глаз часть новых встаёт группой (вдали от героя, за кадром).
        if (O.eye && K.peds.filter((p) => p.st === 'stand').length < want * GROUPS) group(30); else spawnPed(36)
      }
    },
  }
}
