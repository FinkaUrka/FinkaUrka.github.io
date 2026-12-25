/*
 * genre-steer.js: общее движение толпы для боя движков жанров (genre-fps-sim.js, genre-topdown-sim.js,
 * genre-rpg-sim.js). Без three и DOM, только числа: тот же код в браузере и в тестах на node.
 *
 * Зачем: раньше враги сходились в одну точку и только потом расталкивались. Теперь как в Godot (NavigationAgent:
 * обход соседей заранее, modules/navigation_3d/nav_map_3d.cpp), но проще: не полный RVO, а время до столкновения
 * и боковая поправка скорости. Плюс наша добавка: места вокруг цели, чтобы ближний бой окружал героя, а лишние
 * ждали на внешнем кольце. Расталкивание после шага остаётся страховкой (pairs).
 *
 *   const crowd = makeCrowd()                     // сетка соседей, клетка 2 м
 *   crowd.begin()                                 // раз в шаг: пусто
 *   const i = crowd.add(x, z, vx, vz, r, w)       // тело: место, скорость прошлого шага, радиус, вес (тяжёлого обходят шире)
 *   crowd.avoid(i, wx, wz, out, bias)             // желаемая скорость -> out[0], out[1]; out[2] боковая поправка -1..1,
 *                                                 // out[3] торможение 0..1
 *   swerve(wx, wz, lat, slow, out)                // та же поправка по запомненным числам: обход считают раз в
 *                                                 // AVOID_DT с, между расчётами тело держит прежнюю поправку
 *   crowd.near(x, z, rad, out) -> n               // номера тел в круге
 *   crowd.pairs((i, j) => ...)                    // пары i < j, что могут касаться: до 96 тел отсев прямым
 *                                                 // перебором (в куче на 60 тел быстрее клеток), дальше по сетке
 *
 *   const ring = makeRing(8)                      // 8 мест по кругу у цели
 *   ring.assign(list, open, keep)                 // list: тела с полями id, sa (угол от цели), sd (расстояние),
 *                                                 // sw (половина своей ширины на кольце, рад), slot (-1: нет места)
 *   waitRings(list, rho, gap)                     // кому места не хватило: радиус своего кольца ожидания в поле wr
 *   ringPoint(sa, sd, ta, rho, out)               // куда идти к месту под углом ta: прямо или дугой вокруг цели
 *
 *   subSteps(dt), moveSteps(speed, dt)            // на сколько подшагов делить шаг боя и ход быстрого тела
 *
 * Вторая ось зовётся z (мир 3D сверху); движку 2D (x, y) подходит так же: передаёт y вместо z.
 */

// Шаг боя не длиннее 1/30 с: длинный кадр (слабый телефон, предел набора 0,05 с) делится на равные подшаги.
export const SUB_DT = 1 / 30
// Тело за один подшаг хода не дальше 0,3 м: таран 14 м/с не проскакивает тонкую стену и укрытие.
export const MOVE_MAX = 0.3
export const subSteps = (dt) => (dt > SUB_DT + 1e-4 ? Math.min(4, Math.ceil(dt / SUB_DT - 1e-3)) : 1)
export const moveSteps = (speed, dt) => (speed * dt > MOVE_MAX ? Math.min(8, Math.ceil(speed * dt / MOVE_MAX - 1e-6)) : 1)

// Обход соседей одному телу пересчитывают раз в 0,05 с (как восприятие у врагов раз в 0,15 с): между расчётами
// swerve с запомненными числами. На 60 кадрах это каждый третий шаг, на длинном кадре каждый второй подшаг.
export const AVOID_DT = 0.05
// Желаемая скорость (wx, wz) с боковой поправкой lat (-1..1, плюс: вправо от хода) и торможением slow (0..1).
// Обходя, тело не тормозит ниже 0,8 хода: в сторону идёт уверенно.
export function swerve(wx, wz, lat, slow, out) {
  out[0] = wx; out[1] = wz
  // Нет поправки или числа не заданы (тело без памяти обхода): скорость как есть.
  if (!(Math.abs(lat) <= 1) || !(slow > 0 && slow <= 1) || (lat === 0 && slow === 1)) return out
  const s = Math.sqrt(wx * wx + wz * wz)
  if (!(s > 0.05)) return out
  const ux = wx / s, uz = wz / s, ox = ux * slow - uz * lat, oz = uz * slow + ux * lat, ol = Math.sqrt(ox * ox + oz * oz) || 1
  const m = s * (Math.abs(lat) > 0.1 ? Math.max(slow, 0.8) : slow)
  out[0] = ox / ol * m; out[1] = oz / ol * m
  return out
}

export const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a }

// Сетка соседей и упреждающий обход. o: { cell (м), max (соседей на тело), horizon (с, на сколько вперёд смотреть),
// direct (до скольких тел пары для расталкивания отбирать прямым перебором, 96) }.
export function makeCrowd(o = {}) {
  const cell = o.cell > 0.2 ? o.cell : 2, inv = 1 / cell, MAX = Math.max(1, Math.min(16, o.max | 0 || 8)), HOR = o.horizon > 0 ? o.horizon : 0.9
  // Личное место: обходят с запасом 12 % к сумме радиусов. Сила боковой поправки.
  const PAD = 1.12, GAIN = 1.25
  let cap = 64, n = 0, maxR = 0
  let X = new Float64Array(cap), Z = new Float64Array(cap), VX = new Float64Array(cap), VZ = new Float64Array(cap), R = new Float64Array(cap), W = new Float64Array(cap)
  let CX = new Int32Array(cap), CZ = new Int32Array(cap), next = new Int32Array(cap)
  // Клетки в таблице на 1024 ячейки (мир без краёв, без Map): цепочка тел ячейки, у тела своя клетка (CX, CZ),
  // чужие по совпадению номера ячейки пропускаются. used: занятые ячейки, чтобы очищать только их.
  const MASK = 1023, heads = new Int32Array(MASK + 1).fill(-1), used = []
  const slot = (cx, cz) => (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) & MASK
  const nb = new Int32Array(MAX), nd = new Float64Array(MAX), cand = [], PAIRS_DIRECT = o.direct >= 0 ? o.direct : 96

  function grow() {
    const more = (a, T) => { const b = new T(cap * 2); b.set(a); return b }
    X = more(X, Float64Array); Z = more(Z, Float64Array); VX = more(VX, Float64Array); VZ = more(VZ, Float64Array); R = more(R, Float64Array); W = more(W, Float64Array)
    CX = more(CX, Int32Array); CZ = more(CZ, Int32Array); next = more(next, Int32Array)
    cap *= 2
  }
  function begin() { for (let k = 0; k < used.length; k++) heads[used[k]] = -1; used.length = 0; n = 0; maxR = 0 }
  function add(x, z, vx = 0, vz = 0, r = 0.4, w = 1) {
    if (n === cap) grow()
    const i = n++, cx = Math.floor(x * inv) | 0, cz = Math.floor(z * inv) | 0, h = slot(cx, cz)
    X[i] = x; Z[i] = z; VX[i] = vx; VZ[i] = vz; R[i] = r; W[i] = w; CX[i] = cx; CZ[i] = cz
    if (heads[h] < 0) used.push(h)
    next[i] = heads[h]
    heads[h] = i
    if (r > maxR) maxR = r
    return i
  }
  // Номера тел, чей центр в круге (x, z, rad): в out, вернёт число.
  function near(x, z, rad, out) {
    let c = 0
    const x0 = Math.floor((x - rad) * inv), x1 = Math.floor((x + rad) * inv), z0 = Math.floor((z - rad) * inv), z1 = Math.floor((z + rad) * inv), r2 = rad * rad
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      for (let j = heads[slot(cx, cz)]; j >= 0; j = next[j]) {
        if (CX[j] !== cx || CZ[j] !== cz) continue
        const dx = X[j] - x, dz = Z[j] - z
        if (dx * dx + dz * dz <= r2) out[c++] = j
      }
    }
    return c
  }
  // Желаемая скорость (wx, wz) тела i с обходом ближних соседей (до MAX из тех, с кем сближается): у кого время
  // до столкновения меньше horizon, от того боковая поправка (в сторону, с которой и так пройдём; в лоб: правее,
  // bias помнит сторону). Смотрит не дальше 2 м хода: дальний сосед успеет уйти. Горячее место шага: корень
  // из суммы квадратов вместо Math.hypot (в V8 он в разы медленнее).
  function avoid(i, wx, wz, out, bias = 0) {
    out[0] = wx; out[1] = wz; out[2] = 0; out[3] = 1
    const s = Math.sqrt(wx * wx + wz * wz)
    if (!(s > 0.05) || !(i >= 0 && i < n)) return out
    const x = X[i], z = Z[i], r = R[i], ux = wx / s, uz = wz / s, range = r + maxR + Math.min(2, s * HOR) + 0.3, range2 = range * range
    const x0 = Math.floor((x - range) * inv), x1 = Math.floor((x + range) * inv), z0 = Math.floor((z - range) * inv), z1 = Math.floor((z + range) * inv)
    let c = 0
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      for (let j = heads[slot(cx, cz)]; j >= 0; j = next[j]) {
        if (j === i || CX[j] !== cx || CZ[j] !== cz) continue
        const dx = X[j] - x, dz = Z[j] - z, d2 = dx * dx + dz * dz
        if (d2 > range2 || (c === MAX && d2 >= nd[c - 1])) continue
        // Расходятся (сосед сзади или уходит): не мешает и места среди ближних не занимает.
        if (dx * (wx - VX[j]) + dz * (wz - VZ[j]) <= 0) continue
        // Вставка по расстоянию (при равном по номеру): ближние MAX.
        let k = c < MAX ? c++ : MAX - 1
        while (k > 0 && (nd[k - 1] > d2 || (nd[k - 1] === d2 && nb[k - 1] > j))) { nd[k] = nd[k - 1]; nb[k] = nb[k - 1]; k-- }
        nd[k] = d2; nb[k] = j
      }
    }
    if (!c) return out
    let lat = 0, slow = 1
    for (let k = 0; k < c; k++) {
      const j = nb[k], px = X[j] - x, pz = Z[j] - z, pp = nd[k], rr = (r + R[j]) * PAD
      const vx = wx - VX[j], vz = wz - VZ[j], b = px * vx + pz * vz
      let tau = 0
      if (pp > rr * rr) {
        const a = vx * vx + vz * vz
        if (a < 1e-6) continue
        const disc = b * b - a * (pp - rr * rr)
        if (disc <= 0) continue
        tau = (b - Math.sqrt(disc)) / a
        if (tau >= HOR) continue
      }
      // От соседа к себе в миг встречи; боковая часть поперёк своего хода (право: (-uz, ux)).
      let nx = vx * tau - px, nz = vz * tau - pz
      const nl = Math.sqrt(nx * nx + nz * nz) || 1
      nx /= nl; nz /= nl
      let l = nz * ux - nx * uz
      if (Math.abs(l) < 0.12) {
        const cr = pz * ux - px * uz
        l = Math.abs(cr) > 0.05 ? (cr > 0 ? -0.5 : 0.5) : bias < 0 ? -0.5 : 0.5
      }
      const kf = (1 - tau / HOR) * W[j]
      lat += l * kf
      // Сосед прямо по ходу и уже близко: сбавить, а не давить в спину.
      if ((px * ux + pz * uz) > 0.75 * Math.sqrt(pp) && tau < HOR * 0.35) slow = Math.min(slow, 0.55 + 0.45 * tau / (HOR * 0.35))
    }
    if (lat === 0 && slow === 1) return out
    lat = Math.max(-1, Math.min(1, lat * GAIN))
    swerve(wx, wz, lat, slow, out)
    out[2] = lat; out[3] = slow
    return out
  }
  // Пары i < j, что могут касаться (сумма радиусов · k с запасом на сдвиг за проход), в том же порядке, что
  // перебор всех пар. Места тел за проход меняет вызывающий: точную проверку делает он по живым местам.
  // До PAIRS_DIRECT тел пары отбираются прямым перебором с тем же отсевом по расстоянию: в плотной куче на
  // 40-60 тел это быстрее обхода клеток (замерено), сетка выигрывает на сотнях.
  function pairs(fn, k = 1.05) {
    if (n <= PAIRS_DIRECT) {
      for (let i = 0; i < n; i++) {
        const q = (R[i] + maxR) * k + 0.5, x = X[i], z = Z[i]
        for (let j = i + 1; j < n; j++) if (Math.abs(X[j] - x) <= q && Math.abs(Z[j] - z) <= q) fn(i, j)
      }
      return
    }
    for (let i = 0; i < n; i++) {
      const q = (R[i] + maxR) * k + 0.5, x = X[i], z = Z[i]
      const x0 = Math.floor((x - q) * inv), x1 = Math.floor((x + q) * inv), z0 = Math.floor((z - q) * inv), z1 = Math.floor((z + q) * inv)
      let c = 0
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        for (let j = heads[slot(cx, cz)]; j >= 0; j = next[j]) if (j > i && CX[j] === cx && CZ[j] === cz && Math.abs(X[j] - x) <= q && Math.abs(Z[j] - z) <= q) cand[c++] = j
      }
      for (let a = 1; a < c; a++) { const v = cand[a]; let b = a - 1; while (b >= 0 && cand[b] > v) { cand[b + 1] = cand[b]; b-- } cand[b + 1] = v }
      for (let a = 0; a < c; a++) fn(i, cand[a])
    }
  }
  return { begin, add, near, avoid, pairs, get count() { return n }, cell, max: MAX, horizon: HOR }
}

// Места вокруг цели: n мест через равный угол (место k под углом k · 2π / n). Ближний бой занимает места и окружает
// цель, кому места не хватило, ждёт на внешнем кольце (это решает движок: slot === -1).
export function makeRing(n = 8) {
  const N = Math.max(3, Math.min(16, n | 0 || 8)), STEP = Math.PI * 2 / N
  const held = new Array(N).fill(null), rest = []
  // Крупное тело шире своего места: соседние места (до двух в каждую сторону) с ним не делит.
  const fits = (c, k) => {
    for (let d = 1; d <= 2; d++) for (let s = -1; s <= 1; s += 2) {
      const h = held[((k + s * d) % N + N) % N]
      if (h && h !== c && d * STEP < (c.sw + h.sw) * 0.98) return false
    }
    return true
  }
  // Кто дошёл (не дальше keep от цели) и чьё место открыто, место держит; остальные по очереди от ближнего
  // берут свободное место, ближайшее по углу к своему направлению от цели. open[k] === 0: место в стене.
  function assign(list, open, keep = 3.5) {
    held.fill(null); rest.length = 0
    for (const c of list) {
      const k = c.slot
      if (k >= 0 && k < N && c.sd <= keep && !held[k] && (!open || open[k]) && fits(c, k)) held[k] = c
      else { c.slot = -1; rest.push(c) }
    }
    rest.sort((a, b) => a.sd - b.sd || a.id - b.id)
    for (const c of rest) {
      let best = -1, bc = 9
      for (let k = 0; k < N; k++) {
        if (held[k] || (open && !open[k]) || !fits(c, k)) continue
        const da = Math.abs(wrapAngle(c.sa - k * STEP))
        if (da < bc) { bc = da; best = k }
      }
      if (best >= 0) { held[best] = c; c.slot = best }
    }
    return held
  }
  return { n: N, step: STEP, angle: (k) => k * STEP, assign, held }
}

// Кольца ожидания: тем из list, кому места не хватило (slot < 0), радиус своего кольца в поле wr. Ближние встают
// на первое кольцо (радиус rho плюс свой радиус), когда оно полно (тела с запасом 20 % по окружности), следующие
// на кольцо дальше на gap: толпа ждёт рядами, а не давит в одну линию. r: поле радиуса тела.
const waiting = []
export function waitRings(list, rho, gap = 1.2) {
  waiting.length = 0
  for (const c of list) if (c.slot < 0) waiting.push(c)
  waiting.sort((a, b) => a.sd - b.sd || a.id - b.id)
  let ring = 0, used = 0
  for (const c of waiting) {
    const w = (c.r || 0.4) * 2.4, len = Math.PI * 2 * (rho + ring * gap + (c.r || 0.4))
    if (used + w > len && used > 0) { ring++; used = 0 }
    used += w
    c.wr = rho + ring * gap + (c.r || 0.4)
  }
  return ring + 1
}

// Куда идти телу (угол sa и расстояние sd от цели) к месту под углом ta на кольце радиуса rho: место в своей
// стороне (до ~50°): прямо к нему; иначе дугой вокруг цели (не сквозь неё). out: смещение точки от цели.
export function ringPoint(sa, sd, ta, rho, out) {
  const da = wrapAngle(ta - sa), LIM = 0.9
  if (Math.abs(da) <= LIM) { out[0] = Math.cos(ta) * rho; out[1] = Math.sin(ta) * rho; return out }
  const a = sa + (da > 0 ? LIM : -LIM), r = Math.max(rho + 0.7, Math.min(sd, rho + 2))
  out[0] = Math.cos(a) * r; out[1] = Math.sin(a) * r
  return out
}

// Радиус своего кольца: тело радиуса r у цели радиуса tr бьёт с reach (от края цели). Стоит в досягаемости с
// запасом и так, чтобы n тел своего размера помещались по кругу; hw: половина своей ширины на кольце (рад).
export function ringRadius(r, tr, reach, n = 8, gap = 0.2) {
  const fit = r * 1.02 / Math.sin(Math.PI / n), far = Math.max(tr + r + 0.05, tr + reach - 0.15)
  const rho = Math.min(far, Math.max(tr + r + gap, fit))
  return { rho, hw: Math.asin(Math.min(1, r / rho)) }
}
