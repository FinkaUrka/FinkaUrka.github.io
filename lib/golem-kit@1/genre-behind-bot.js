/*
 * genre-behind-bot.js: боты-проходчики движка genre-behind.js. Видят снимок игры (sim.snapshot(), он же
 * Golem.test.state) и тему (трасса и уровень строятся из темы заново, они те же), решают, какие кнопки
 * держать: ровно те, что у игрока (стрелки, занос, ускорение, прыжок).
 *
 *   const bot = raceBot(T, track, skill)  ->  bot.decide(state, сек) -> { left, right, up, down, drift, boost }
 *   const bot = platBot(T, level, skill)  ->  bot.decide(state, сек) -> { left, right, up, down, jump }
 *   keysToRace(k), keysToPlat(k): кнопки в ввод игры (как Golem.input.axis: диагональ нормирована).
 *
 * skill 1 «уверенный»: решает каждые 50 мс, жмёт нитро на прямых, заходит в крутые повороты заносом;
 * skill 0.5 «средний»: решает реже, руль грубее, нитро бережёт, занос не умеет.
 * Боевая гонка (тема weapons, genre-behind-war.js): без оружия бот едет за ящиком, мины объезжает, оружие пускает
 * по обстановке (кнопка fire): ракету и пулемёт по машине впереди, мину перед машиной позади, щит под ракету.
 */
import { makeTrack } from './genre-behind-track.js'
import { crateRows } from './genre-behind-war.js'

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// ---------- гонка ----------
export function raceBot(T, trackIn, skill = 1) {
  const track = trackIn || makeTrack(T)
  const L = track.L, half = track.half, good = skill >= 0.9, every = good ? 0.05 : 0.1
  let last = { up: true }, lastT = -9, lane = 0, drifting = false, heldWp = '', heldT = 0
  const ahead = (from, s) => { let d = s - from; if (d < -L / 2) d += L; if (d > L / 2) d -= L; return d }
  const crates = T.weapons ? crateRows(track) : []
  // Полоса, ближайшая к нужной и свободная от помех [впереди, смещение, ширина, мина]; свободной нет: где помех
  // меньше. Мина ближе 2,5 м от полосы: почти наверняка взрыв; до ширины w нежелательно. Ближний ряд мин важнее
  // дальнего (до дальнего бот ещё успеет сменить полосу).
  const clearLane = (want, list, lim) => {
    let first = Infinity
    for (const b of list) if (b[3] && b[0] < first) first = b[0]
    let best = want, bc = Infinity
    for (let x = -lim; x <= lim + 1e-6; x += 0.5) {
      let cost = Math.abs(x - want)
      for (const [d, off, w, mine] of list) {
        const g = Math.abs(x - off)
        if (!mine) { if (g < w) cost += 20 + (w - g) * 10; continue }
        cost += (d <= first + 12 ? 1 : 0.3) * (g < 2.5 ? 100 + (2.5 - g) * 40 : g < w ? (w - g) * 8 : 0)
      }
      if (cost < bc) { bc = cost; best = x }
    }
    return best
  }

  function decide(s, t) {
    if (!s || s.mode !== 'race') return {}
    if (t - lastT < every) return { ...last, boost: false, fire: false }
    lastT = t
    last = think(s, t)
    return last
  }

  function think(s, t) {
    if (s.phase !== 'race') return { up: true }
    const v = Math.abs(s.speed)
    // Полоса: бонус впереди (нитро нужнее монеты), объезд препятствий и машин.
    let want = 0, best = 99
    track.items.forEach((it, i) => {
      if (!s.items[i]) return
      const d = ahead(s.s, it.s)
      if (d < 8 || d > 45) return
      let pr = it.kind === 'boost' ? (s.nitro < 3 ? 0 : 3) : it.kind === 'repair' ? (s.goal === 'escape' && s.hp < T.goal.hits ? -1 : 3) : 1
      if (!good && it.kind === 'coin') pr = 5
      if (pr < 3 && d + pr * 20 < best) { best = d + pr * 20; want = it.off }
    })
    const blockers = []
    track.obstacles.forEach((o, i) => { if (s.obst[i]) { const d = ahead(s.s, o.s); if (d > 0 && d < 32) blockers.push([d, o.off, 2.6]) } })
    for (const [role, p, off] of s.cars) { const d = p - s.p; if (role !== 'c' && d > 0 && d < 16) blockers.push([d, off, 2.9]) }
    for (const [, off, w] of blockers) if (Math.abs(want - off) < w) want = off + (off > 0 ? -w - 0.4 : w + 0.4)
    // Боевая гонка: без оружия ящик нужнее бонуса; мины впереди объезжать по свободной полосе.
    // Мину бот видит за 80 м: на новую полосу машина выходит около секунды.
    const war = s.war, mines = war ? war.mines.map(([ms, off]) => [ahead(s.s, ms), off, 3.4, true]).filter(([d]) => d > -2 && d < 80) : []
    if (war && !war.wp) crates.forEach((r, i) => {
      if (!war.crates[i]) return
      const d = ahead(s.s, r.s), score = d - 15 + Math.abs(r.off - lane) * 0.2
      if (d > 8 && d < 45 && score < best) { best = score; want = r.off }
    })
    if (mines.length) want = clearLane(want, blockers.concat(mines), half - 1.6)
    want = clamp(want, -half + 1.6, half - 1.6)
    lane += (want - lane) * (good ? 0.5 : 0.25)
    // Руль: на точку впереди по полосе. У мин доруливает по настоящему смещению машины: полоса нужна точно.
    const look = 6 + v * 0.45, q = track.at(s.s + look), aim = mines.length ? clamp(lane + (lane - s.off) * 0.9, -half + 1, half - 1) : lane
    const tx = q.x + q.rx * aim, tz = q.z + q.rz * aim
    const e = wrapA(Math.atan2(-(tx - s.x), -(tz - s.z)) - s.yaw)
    const steer = clamp(-e * 2.6, -1, 1), dead = good ? 0.12 : 0.28
    // Скорость: безопасная по кривизне впереди; с заносом поворот круче, можно быстрее.
    let kmax = 0, kfar = 0
    for (let d = 4; d < 14 + v * 1.1; d += 3) kmax = Math.max(kmax, track.at(s.s + d).k)
    for (let d = 4; d < 70; d += 4) kfar = Math.max(kfar, track.at(s.s + d).k)
    if (good && kmax > 0.085 && v > 18 && Math.abs(steer) > 0.5) drifting = true
    if (drifting && (kmax < 0.03 || v < 10)) drifting = false
    const safe = kmax > 0.01 ? (drifting ? 3.1 : 2.2) / kmax : 99
    const brake = v > safe * (good ? 1.06 : 0.98)
    const nitro = s.nitro > 0 && s.boost <= 0 && v > 14 && kfar < (good ? 0.03 : 0.022) && (good || s.nitro >= 2 || (s.goal === 'escape' && s.hp <= 1))
    const chase = s.goal === 'escape' && s.cars.some(([r, p]) => r === 'c' && s.p - p < 18)
    return { left: steer < -dead, right: steer > dead, up: !brake, down: brake && v > 6, drift: drifting, boost: nitro || (chase && s.nitro > 0 && s.boost <= 0), fire: !!war && shoot(s, war, mines, kmax, t) }
  }
  // Оружие в ход: по машине впереди, мину перед машиной позади, щит под ракету или мину, которую не объехать;
  // залежалось дольше 8 с: пустить, чтобы взять новое.
  function shoot(s, war, mines, kmax, t) {
    if (war.wp !== heldWp) { heldWp = war.wp; heldT = t }
    if (!war.wp || war.spin) return false
    const near = (lo, hi, side) => s.cars.some(([role, p, off]) => role !== 't' && p - s.p > lo && p - s.p < hi && (side === undefined || Math.abs(off - s.off) < side))
    if (t - heldT > 8) return true
    if (war.wp === 'rocket') return near(7, 60)
    if (war.wp === 'gun') return kmax < 0.06 && near(4, 30, 3.2)
    if (war.wp === 'mine') return near(-40, -12)
    return (war.threat > 0 && war.threat < 32) || mines.some(([d, off]) => d > 0 && d < 9 && Math.abs(off - s.off) < 2.4) || (s.goal === 'escape' && near(-8, 2))
  }
  return { decide, get last() { return last } }
}

// Кнопки в ввод гонки: руль и газ цифровые, как у клавиатуры.
export function keysToRace(k = {}) {
  return { steer: (k.right ? 1 : 0) - (k.left ? 1 : 0), gas: (k.up ? 1 : 0) - (k.down ? 1 : 0), drift: !!k.drift, boost: !!k.boost, fire: !!k.fire }
}

// ---------- платформер ----------
// Луч от точки по направлению (ux, uz) через платформу: [вход, выход] или null.
function rayThrough(p, x, z, ux, uz) {
  if (p.shape === 'round') {
    const ox = x - p.cx, oz = z - p.cz, b = ox * ux + oz * uz, c = ox * ox + oz * oz - p.r * p.r, D = b * b - c
    if (D < 0) return null
    const q = Math.sqrt(D)
    return [-b - q, -b + q]
  }
  const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), dx = x - p.cx, dz = z - p.cz
  const pu = dx * cs - dz * sn, pv = -(dx * sn + dz * cs), du = ux * cs - uz * sn, dv = -(ux * sn + uz * cs)
  let t0 = -Infinity, t1 = Infinity
  for (const [o, d, hh] of [[pu, du, p.w / 2], [pv, dv, p.d / 2]]) {
    if (Math.abs(d) < 1e-6) { if (Math.abs(o) > hh) return null; continue }
    let a = (-hh - o) / d, b = (hh - o) / d
    if (a > b) [a, b] = [b, a]
    t0 = Math.max(t0, a); t1 = Math.min(t1, b)
  }
  return t0 <= t1 ? [t0, t1] : null
}

const inside = (p, x, z) => { const r = rayThrough(p, x, z, 1, 0); return !!r && r[0] <= 0 && r[1] >= 0 }

export function platBot(T, levelIn, skill = 1, hero = { speed: 6, jump: 9, g: 28, h: 1.3 }) {
  const lv = levelIn
  const good = skill >= 0.9, every = good ? 0.05 : 0.09
  let last = {}, lastT = -9, jumpAt = -9, hop = '', at = 0, back = false, hopTo = null
  // Платформа сейчас (из снимка, если рядом) и через tau секунд (движущаяся по косинусу).
  function plat(s, id, tau = 0) {
    const p = lv.plats[id], dyn = s.plats.find((q) => q[0] === id)
    const out = { id, shape: p.shape, w: p.w, d: p.d, r: p.r, yaw: p.yaw, cx: dyn ? dyn[1] : p.x, top: dyn ? dyn[2] : p.y, cz: dyn ? dyn[3] : p.z, on: dyn ? !!dyn[4] : true, p }
    if (p.move && tau) {
      const k = 0.5 - 0.5 * Math.cos(((s.t + tau + p.move.phase) * Math.PI * 2) / p.move.period)
      out.cx = p.x + p.move.x * k; out.cz = p.z + p.move.z * k; out.top = p.y + p.move.y * k
    }
    return out
  }
  // Сколько пролетим по горизонтали, пока не опустимся до высоты top (от текущих y и vy).
  const flight = (y, vy, top) => { const D = vy * vy + 2 * hero.g * (y - top); return D < 0 ? -1 : ((vy + Math.sqrt(D)) / hero.g) * hero.speed }
  // Ключи по направлению в осях камеры (как M.steer: 8 сторон).
  function keys(s, dx, dz) {
    const len = Math.hypot(dx, dz)
    if (len < 0.15) return {}
    const c = Math.cos(s.camYaw), sn = Math.sin(s.camYaw)
    const lx = (dx * c - dz * sn) / len, ly = (-dx * sn - dz * c) / len
    return { right: lx > 0.38, left: lx < -0.38, up: ly > 0.38, down: ly < -0.38 }
  }

  function decide(s, t) {
    if (!s || s.mode !== 'platform') return {}
    if (t - lastT < every) return { ...last, jump: false }
    lastT = t
    last = think(s, t)
    if (last.jump) { jumpAt = t; if (s.ground >= 0) { hop = last.hop || ''; hopTo = last.hopTo || null } }
    return last
  }

  function think(s, t) {
    if (s.respawn) return {}
    const onGround = s.ground >= 0
    // Где мы на маршруте: платформа под ногами (на ней точно), в воздухе прошлая.
    if (onGround && lv.route.indexOf(s.ground) >= 0) at = lv.route.indexOf(s.ground)
    else if (!back && s.ri > at) at = Math.min(s.ri, lv.route.length - 1) // батут подбросил: дальше по ходу
    // Сбор: пропущенные предметы позади, а впереди их не осталось: назад по маршруту.
    const collect = T.goal.type === 'collect'
    if (collect && onGround) {
      const left = lv.items.map((it, i) => (s.items[i] && it.kind === 'goal' ? lv.route.indexOf(it.plat) : -9)).filter((q) => q >= 0)
      back = s.got < s.need && left.length > 0 && !left.some((q) => q >= at)
    }
    const ri = back ? Math.max(1, at) : at, step = back ? -1 : 1
    const lastP = !back && ri >= lv.route.length - 1
    const curId = onGround ? s.ground : lv.route[ri]
    const cur = plat(s, curId)
    // Цель: предмет на своей платформе (собрать), иначе следующая по маршруту, у выхода сам выход.
    let tx, tz, tgt = null, item = null
    if (onGround && collect) {
      let bd = 99
      lv.items.forEach((it, i) => {
        if (!s.items[i] || it.plat !== curId) return
        const d = Math.hypot(it.x - s.x, it.z - s.z)
        if (d < bd) { bd = d; item = it }
      })
      // Своя платформа поехала: предмет едет с ней.
      if (item && cur.p.move) item = { ...item, x: item.x + cur.cx - cur.p.x, z: item.z + cur.cz - cur.p.z }
    }
    if (item) { tx = item.x; tz = item.z }
    else if (lastP) { tx = lv.exit.x; tz = lv.exit.z }
    else {
      const id = lv.route[ri + step], q = plat(s, id)
      // Движущаяся цель: где она будет, когда долетим (дорога до края и полёт).
      const tau = onGround ? Math.min(2, Math.hypot(q.cx - s.x, q.cz - s.z) / hero.speed + 0.15) : Math.max(0, flight(s.y, s.vy, q.top) / hero.speed)
      tgt = plat(s, id, tau)
      tx = tgt.cx; tz = tgt.cz
      // Длинная платформа: целиться у ближнего края (дальше шипы и враги), а не в середину.
      const ld = Math.hypot(tx - s.x, tz - s.z) || 1, into = rayThrough(tgt, s.x, s.z, (tx - s.x) / ld, (tz - s.z) / ld)
      if (into && into[0] > 0 && ld - into[0] > 1.7) { const k = (into[0] + 1.6) / ld; tx = s.x + (tx - s.x) * k; tz = s.z + (tz - s.z) * k }
    }
    const dx = tx - s.x, dz = tz - s.z, dist = Math.hypot(dx, dz) || 1e-6, ux = dx / dist, uz = dz / dist
    const k = keys(s, dx, dz)
    // Прыжок через шипы или врага: приземлиться на свою же платформу дальше по её оси (не улететь с конца).
    const landOn = (len) => {
      const fx = -Math.sin(cur.yaw), fz = -Math.cos(cur.yaw), sg = fx * ux + fz * uz >= 0 ? 1 : -1
      const v = (s.x - cur.cx) * fx + (s.z - cur.cz) * fz, lim = (cur.shape === 'round' ? cur.r : cur.d / 2) - 1
      const v2 = clamp(v + sg * len, -lim, lim), u0 = (s.x - cur.cx) * Math.cos(cur.yaw) - (s.z - cur.cz) * Math.sin(cur.yaw)
      return { id: curId, x: cur.cx + fx * v2 + Math.cos(cur.yaw) * u0, z: cur.cz + fz * v2 - Math.sin(cur.yaw) * u0 }
    }
    if (onGround && t - jumpAt > 0.3) {
      // Враг рядом впереди: прыжок на него (колючку перепрыгнуть двойным); летун над головой не мешает.
      for (const [, fx, fy, fz, kind] of s.foes) {
        const ex = fx - s.x, ez = fz - s.z, along = ex * ux + ez * uz, side = Math.abs(ex * uz - ez * ux)
        if (Math.abs(fy - s.y) > 0.8 || kind === 'flyer') continue
        if ((along > 0 && side < 1.3 && along < (kind === 'spiky' ? 2.8 : 2.6)) || Math.hypot(ex, ez) < 1.5) return { ...k, jump: true, hop: kind === 'spiky' ? 'spiky' : 'foe', hopTo: landOn(kind === 'spiky' ? 5.4 : 3.8) }
      }
      // Шипы на своей платформе прямо по ходу.
      for (const sp of lv.spikes) {
        if (sp.plat !== curId) continue
        const v = -((s.x - cur.cx) * Math.sin(cur.yaw) + (s.z - cur.cz) * Math.cos(cur.yaw)), fwd = -(ux * Math.sin(cur.yaw) + uz * Math.cos(cur.yaw))
        const ahead = fwd > 0 ? sp.at - sp.depth / 2 - v : v - (sp.at + sp.depth / 2)
        if (ahead > -0.1 && ahead < 0.9 && Math.abs(fwd) > 0.3) return { ...k, jump: true, hop: 'spikes', hopTo: landOn(3.6) }
      }
    }
    // Край под ногами по ходу: прыгнуть к цели, если она в ту сторону и достижима, иначе назад к середине.
    if (onGround && !item) {
      const sp = Math.hypot(s.vx, s.vz)
      if (sp > 1.5) {
        const vx = s.vx / sp, vz = s.vz / sp, ex = rayThrough(cur, s.x, s.z, vx, vz)
        if (ex && ex[1] < 0.35 && (!tgt || vx * ux + vz * uz < 0.4)) return keys(s, cur.cx - s.x, cur.cz - s.z)
      }
    }
    // Предмет высоко над платформой: встать под него и прыгнуть.
    if (item) {
      const sp = Math.hypot(s.vx, s.vz)
      if (onGround && sp > 1.5) { const ex = rayThrough(cur, s.x, s.z, s.vx / sp, s.vz / sp); if (ex && ex[1] < 0.35) return keys(s, cur.cx - s.x, cur.cz - s.z) }
      return { ...k, jump: onGround && item.y - s.y > 1.6 && dist < 0.55 && t - jumpAt > 0.4, hop: 'item', hopTo: { x: item.x, z: item.z } }
    }
    if (!tgt) return k
    const rise = tgt.top - s.y
    if (onGround) {
      const single = flight(s.y, hero.jump, tgt.top), dbl = single < 0 ? 5.2 : single + 2.4
      // Зазор до цели по прямой из точки (край своей платформы по пути и вход в цель).
      const gapFrom = (x, z) => {
        const ddx = tgt.cx - x, ddz = tgt.cz - z, dd = Math.hypot(ddx, ddz) || 1e-6, vx = ddx / dd, vz = ddz / dd
        const out = rayThrough(cur, x, z, vx, vz), into = rayThrough(tgt, x, z, vx, vz)
        const edge = out ? Math.max(0, out[1]) : 0, enter = into ? Math.max(0, into[0]) : dd
        return { gap: Math.max(0, enter - edge), edge, into }
      }
      const g = gapFrom(s.x, s.z)
      if (g.gap < 0.25 && rise < 0.35) return k
      // Откуда прыгать: точка своей платформы, ближайшая к цели (конец мостика, край у парома).
      let lx, lz
      if (cur.shape === 'round') { const ddx = tgt.cx - cur.cx, ddz = tgt.cz - cur.cz, dd = Math.hypot(ddx, ddz) || 1; lx = cur.cx + (ddx / dd) * Math.max(0, cur.r - 0.5); lz = cur.cz + (ddz / dd) * Math.max(0, cur.r - 0.5) }
      else {
        const cs = Math.cos(cur.yaw), sn = Math.sin(cur.yaw), ddx = tgt.cx - cur.cx, ddz = tgt.cz - cur.cz
        const u = clamp(ddx * cs - ddz * sn, -cur.w / 2 + 0.5, cur.w / 2 - 0.5), v = clamp(-(ddx * sn + ddz * cs), -cur.d / 2 + 0.5, cur.d / 2 - 0.5)
        lx = cur.cx + u * cs - v * sn; lz = cur.cz - u * sn - v * cs
      }
      const gl = gapFrom(lx, lz), toL = keys(s, lx - s.x, lz - s.z), dl = Math.hypot(lx - s.x, lz - s.z)
      // Своя или чужая платформа движется: только одиночный прыжок с запасом; на движущуюся прыгать, когда она
      // у своей стоянки (начало хода: там медленно) и не уедет за посадку.
      const moving = tgt.p.move || cur.p.move
      const kAt = (q, tt) => 0.5 - 0.5 * Math.cos(((tt + q.move.phase) * Math.PI * 2) / q.move.period)
      const tau = (dl + gl.gap) / hero.speed + 0.55
      const parked = !tgt.p.move || (kAt(tgt.p, s.t + tau) < 0.2 && kAt(tgt.p, s.t + tau + 0.8) < 0.55)
      const can = (q) => tgt.on && parked && (!moving || q.into) && q.gap <= (moving ? single * 0.85 : dbl * 0.92)
      // Нельзя сейчас: ждать у места прыжка.
      if (!can(gl) && !can(g)) return dl > 0.35 ? toL : {}
      // Отсюда по прямой далеко: сначала к месту прыжка.
      if (!can(g)) return toL
      return { ...k, jump: g.edge < (good ? 0.5 : 0.4) && t - jumpAt > 0.25, hop: 'gap' }
    }
    // В воздухе: двойной прыжок у вершины, если иначе не долетим или не поднимемся (прыжок через шипы и врага
    // приземляется на свою же платформу дальше по оси: там двойной не нужен, кроме колючки).
    if (hopTo && !onGround && (hop === 'spikes' || hop === 'foe' || hop === 'spiky' || hop === 'item')) {
      const hk = keys(s, hopTo.x - s.x, hopTo.z - s.z)
      if (hop === 'spiky' && s.jumps === 1 && s.vy < 1.5 && t - jumpAt > 0.18) return { ...hk, jump: true }
      return hk
    }
    if (s.jumps === 1 && s.vy < 2.2 && t - jumpAt > 0.18 && (hop === 'gap' || hop === '' || !inside(cur, s.x, s.z))) {
      const into = rayThrough(tgt, s.x, s.z, ux, uz), over = into && into[0] <= 0 && into[1] > 0.3
      const reach = flight(s.y, s.vy, tgt.top), enter = into ? into[0] : dist
      if (!over && (reach < 0 || enter + 0.15 > reach)) return { ...k, jump: true }
    }
    return k
  }
  return { decide, get last() { return last } }
}

// Кнопки в ввод платформера: стрелки как Golem.input.axis (диагональ нормирована), прыжок нажатием.
export function keysToPlat(k = {}) {
  let x = (k.right ? 1 : 0) - (k.left ? 1 : 0), y = (k.down ? 1 : 0) - (k.up ? 1 : 0)
  const l = Math.hypot(x, y)
  if (l > 1) { x /= l; y /= l }
  return { x, y, jump: !!k.jump, turn: 0 }
}
