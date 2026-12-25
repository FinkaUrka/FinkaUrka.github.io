/*
 * look3d-guns-reload.js: видимая перезарядка ствола от первого лица (look3d-guns.js; Дима 02.12: «ствол просто уходит
 * вниз за край и висит там… в играх его даже чуть повыше делают, чтобы было видно анимацию»; образец — Last Beacon).
 *
 * Ствол остаётся в кадре: чуть выше, поворот и наклон к центру, дулом вверх (reloadPose). Что движется — по хвату:
 *  - автомат, винтовка, пистолет-пулемёт, снайперка, плазма: свой магазин модели (часть сетки, magSplit) выходит вниз и
 *    падает, снизу вставляется новый;
 *  - пистолет: магазин кодом выходит из рукояти вниз, новый входит (у револьвера только поворот);
 *  - плазма и прочее энергетическое: светящаяся батарея выходит снизу позади рукояти и входит новая;
 *  - дробовик: патроны по одному снизу в окно, обрез — два патрона сзади в казённик.
 *  - револьвер: шесть гильз выходят назад и падают, снизу сзади входит заряжатель с шестью патронами.
 * Фазы (доля p = прошло / время перезарядки), Дима 04.12: «не достаётся магазин, непонятно что происходит»:
 *   0–0,14 ствол заваливается магазином к центру кадра и поднимается (гнездо магазина в кадре);
 *   0,14–0,36 старый магазин выпадает: падает вниз с ускорением и кувырком, уходит за край (щелчок 'out');
 *   0,36–0,44 пустое гнездо; 0,44–0,68 новый магазин снизу, носиком вперёд, встаёт в гнездо (щелчок 'in');
 *   0,68–0,76 досыл: ствол подскакивает от удара ладонью; 0,76–0,9 затвор: рывок назад с поворотом (щелчок 'bolt');
 *   0,86–1 ствол на место. Время — нынешнее время перезарядки оружия.
 *
 *   const sp = magSplit(pos, idx, hold, K)   разбор сетки модели: тело, магазин и места (единицы сетки = м × K)
 *   const r = reloadPose(p)                  { w, off, show, out, inn, seat, bolt } доли движений в фазе p
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// Наклон ствола при перезарядке (доля w): вбок к центру x, вверх y (≈6 % высоты кадра), чуть дальше z (м; к камере не
// приближаем — ствол на экране того же размера), дуло вверх rx, к центру ry, крен магазином к центру rz (рад).
// fall — на сколько падает старый магазин (м, за край кадра), drop — откуда снизу входит новый; seat и bolt — подскок
// ствола от досыла (м вверх) и рывок затвора (м назад и рад крена).
export const RELOAD = { x: -0.12, y: 0.16, z: -0.1, rx: 0.45, ry: 0.4, rz: -0.6, drop: 0.16, fall: 0.42, seat: 0.012, bolt: [0.022, 0.12], cues: [[0.16, 'out'], [0.68, 'in'], [0.8, 'bolt']] }
const MAG_HOLDS = new Set(['rifle', 'smg', 'sniper'])

// Фаза перезарядки p (0..1, или -1 — её нет): w — наклон ствола, off — насколько магазин вышел из гнезда (0 на месте,
// 1 внизу), show — показывать ли его (между выходом и входом его в кадре нет).
// out — старый магазин выпал на долю 0..1 (падение с ускорением), inn — новый вошёл (0 внизу, 1 в гнезде), seat и bolt —
// горки досыла и рывка затвора 0..1..0.
export function reloadPose(p) {
  if (!(p >= 0 && p <= 1)) return { w: 0, off: 0, show: true, out: 0, inn: 1, seat: 0, bolt: 0 }
  const w = smooth(0, 0.14, p) * (1 - smooth(0.86, 1, p))
  const out = clamp((p - 0.14) / 0.22, 0, 1), inn = smooth(0.44, 0.68, p)
  const hump = (a, d) => { const t = (p - a) / d; return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) }
  return { w, off: p < 0.4 ? out : 1 - inn, show: p < 0.36 || p >= 0.44, out: p < 0.4 ? out : 0, inn: p < 0.4 ? 1 : inn, seat: hump(0.68, 0.08), bolt: hump(0.76, 0.14) }
}

// Разбор сетки модели (позиции в единицах сетки: метр × K, ствол в -z, хват в z = 0). Профиль низа вдоль ствола:
// в каждом срезе 1 см — нижняя точка сечения модели (по рёбрам треугольников). Низкие места (ниже ствола на 4,5 см)
// делятся по гребням (между ними низ выше на 2,5 см): рукоять — место у хвата, магазин — ближайшее к ней другое место
// не длиннее 14 см и не у заднего края (там приклад); его треугольники уходят в mag. Ещё: низ рукояти (магазин кодом у
// пистолета и у пистолета-пулемёта с магазином в рукояти) и низ ствольной коробки у окна патронов дробовика.
export function magSplit(pos, idx, hold, K) {
  const n = pos.length / 3, step = 0.01 * K
  let z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < n; i++) { const z = pos[i * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z }
  const N = Math.max(1, Math.ceil((z1 - z0) / step) + 1), low = new Float64Array(N).fill(Infinity)
  const sz = (s) => z0 + (s + 0.5) * step
  // сечение треугольника плоскостью z = c: нижняя точка
  const Y = (a) => pos[a * 3 + 1], Z = (a) => pos[a * 3 + 2]
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]]
    const za = Math.min(Z(v[0]), Z(v[1]), Z(v[2])), zb = Math.max(Z(v[0]), Z(v[1]), Z(v[2]))
    for (let s = Math.max(0, Math.floor((za - z0) / step)); s <= Math.min(N - 1, Math.floor((zb - z0) / step)); s++) {
      const c = clamp(sz(s), za, zb)
      for (let e = 0; e < 3; e++) {
        const a = v[e], b = v[(e + 1) % 3], dz = Z(b) - Z(a)
        if (Math.abs(dz) < 1e-9) { if (Math.abs(Z(a) - c) < step) low[s] = Math.min(low[s], Y(a), Y(b)); continue }
        const k = (c - Z(a)) / dz
        if (k >= 0 && k <= 1) low[s] = Math.min(low[s], Y(a) + (Y(b) - Y(a)) * k)
      }
    }
  }
  const ok = [...low].filter(Number.isFinite).sort((a, b) => a - b)
  const R = ok.length ? ok[Math.floor(ok.length * 0.7)] : 0
  // низкие места и деление по гребням
  const runs = []
  for (let s = 0; s < N; s++) {
    if (!(low[s] < R - 0.045 * K)) continue
    const last = runs[runs.length - 1]
    if (last && last.s1 === s - 1) last.s1 = s; else runs.push({ s0: s, s1: s })
  }
  const regions = []
  for (const r of runs) {
    let a = r.s0
    for (let s = r.s0 + 1; s < r.s1; s++) {
      let lm = Infinity, rm = Infinity
      for (let q = a; q < s; q++) lm = Math.min(lm, low[q])
      for (let q = s + 1; q <= r.s1; q++) rm = Math.min(rm, low[q])
      const top = low[s]
      if (top > lm + 0.025 * K && top > rm + 0.025 * K && top >= low[s - 1] && top >= low[s + 1]) { regions.push({ s0: a, s1: s - 1 }); a = s + 1 }
    }
    regions.push({ s0: a, s1: r.s1 })
  }
  for (const r of regions) { r.y = Infinity; for (let s = r.s0; s <= r.s1; s++) r.y = Math.min(r.y, low[s]); r.z = (sz(r.s0) + sz(r.s1)) / 2 }
  const grip = regions.slice().sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0] || null
  const out = { body: idx, mag: null, R, grip: grip ? { y: grip.y, z: grip.z, d: (grip.s1 - grip.s0 + 1) * step } : null, port: null }
  const sp = clamp(Math.floor((-0.06 * K - z0) / step), 0, N - 1)
  out.port = { y: Number.isFinite(low[sp]) ? low[sp] : R, z: -0.06 * K }
  if (!MAG_HOLDS.has(hold)) return out
  // Сначала отдельной деталью сетки: магазин в моделях обычно свой остров (Дима 04.12 «не достаётся магазин»: по
  // профилю у изогнутого магазина автомата уходил только низ). Не нашёлся остров — профиль ниже.
  const isl = magIsland(pos, idx, R, K)
  if (isl) { out.body = isl.body; out.mag = isl.mag; return out }
  // У снайперки без отдельного магазина профиль ловит спусковую скобу с куском ложа: магазин кодом.
  if (hold === 'sniper') return out
  // Магазин: самое глубокое низкое место впереди хвата (до 20 см), у булл-папа — позади (до 30 см, не у приклада);
  // место растёт от него, пока низ низкий, и не заходит за хват (рукоять с магазином сливается в профиле).
  const deep = (a, b) => { let best = -1; for (let s = 0; s < N; s++) { const z = sz(s); if (z > a && z < b && low[s] < R - 0.045 * K && (best < 0 || low[s] < low[best])) best = s } return best }
  let d0 = deep(-0.2 * K, -0.005 * K), fwd = true
  if (d0 < 0) { d0 = deep(0.005 * K, 0.3 * K); fwd = false }
  if (d0 < 0 || (!fwd && d0 >= N - 4)) return out
  const m = { s0: d0, s1: d0, y: low[d0] }
  const side = (s) => (fwd ? sz(s) < -0.004 * K : sz(s) > 0.004 * K)
  while (m.s0 > 0 && low[m.s0 - 1] < R - 0.045 * K && side(m.s0 - 1)) m.s0--
  while (m.s1 < N - 1 && low[m.s1 + 1] < R - 0.045 * K && side(m.s1 + 1)) m.s1++
  m.z = (sz(m.s0) + sz(m.s1)) / 2
  if ((m.s1 - m.s0 + 1) * step > 0.16 * K) return out
  // Срез ствольной коробки над магазином: самый высокий низ рядом с местом (до 3 см с обеих сторон).
  let cut = -Infinity
  for (let s = Math.max(0, m.s0 - 3); s <= Math.min(N - 1, m.s1 + 3); s++) if ((s < m.s0 || s > m.s1) && Number.isFinite(low[s])) cut = Math.max(cut, low[s])
  if (!Number.isFinite(cut) || cut > R) cut = R
  cut -= 0.003 * K
  const za = sz(m.s0) - step * 0.6, zb = sz(m.s1) + step * 0.6
  // Треугольник магазина: все вершины в его полосе вдоль ствола, середина ниже среза на 4 мм, верх не выше среза на 2 см
  // (верх магазина уходит в гнездо коробки).
  const inZ = (v) => pos[v * 3 + 2] > za && pos[v * 3 + 2] < zb, Yv = (v) => pos[v * 3 + 1]
  const body = [], mag = []
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2]
    const yes = inZ(a) && inZ(b) && inZ(c) && (Yv(a) + Yv(b) + Yv(c)) / 3 < cut - 0.004 * K && Math.max(Yv(a), Yv(b), Yv(c)) < cut + 0.02 * K
    ;(yes ? mag : body).push(a, b, c)
  }
  // Только сам магазин: из выбранных треугольников — связный кусок с самым низким низом и другие куски магазина
  // (серединой в его полосе и ниже среза на 1 см: модель бывает собрана из несклеенных частей, Дима 04.12 «не
  // достаётся магазин» — уходил только низ); кусок спусковой скобы или рукояти у края полосы остаётся на стволе.
  const keep = magPieces(pos, mag, sz(m.s0) - step * 0.5, sz(m.s1) + step * 0.5, cut - 0.01 * K)
  for (let t = 0; t < mag.length; t += 3) if (!keep[t / 3]) body.push(mag[t], mag[t + 1], mag[t + 2])
  const only = []
  for (let t = 0; t < mag.length; t += 3) if (keep[t / 3]) only.push(mag[t], mag[t + 1], mag[t + 2])
  // Кусок — магазин, если в нём не меньше 8 треугольников и он высотой от 5 см (иначе это мелкая деталь вроде спусковой скобы: магазин кодом).
  let y0 = Infinity, y1 = -Infinity
  for (const v of only) { const y = pos[v * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (only.length < 24 || y1 - y0 < 0.05 * K) return out
  out.body = body; out.mag = { idx: only, y: m.y, top: cut, z: m.z }
  return out
}

// Острова сетки (связные куски, вершины склеены по месту): магазин — остров под ствольной коробкой (верх не выше
// линии низа R + 3 см: уходит в коробку; низ ниже её на 6 см; высотой от 6 см: спусковая скоба мельче), длиной
// вдоль ствола 3..16 см, серединой от 25 см впереди хвата до 30 см позади (сошки снайперки тонкие и далеко впереди,
// рукоять длиннее или мельче); из таких самый глубокий. К нему добавляются мелкие острова в его рамке (пятка, защёлка).
export function magIsland(pos, idx, R, K) {
  const parts = islands(pos, idx)
  const fit = parts.filter((p) => p.y1 <= R + 0.03 * K && p.y0 <= R - 0.06 * K && p.y1 - p.y0 >= 0.06 * K && p.z1 - p.z0 >= 0.03 * K && p.z1 - p.z0 <= 0.16 * K && (p.z0 + p.z1) / 2 > -0.25 * K && (p.z0 + p.z1) / 2 < 0.3 * K)
  if (!fit.length) return null
  const m = fit.reduce((a, b) => (b.y0 < a.y0 ? b : a)), e = 0.005 * K
  const take = new Set([m.id])
  for (const p of parts) if (p !== m && p.y0 >= m.y0 - e && p.y1 <= Math.min(m.y1, R) + e && p.z0 >= m.z0 - e && p.z1 <= m.z1 + e) take.add(p.id)
  const body = [], mag = []
  for (let t = 0; t < idx.length; t += 3) (take.has(parts.of[t / 3]) ? mag : body).push(idx[t], idx[t + 1], idx[t + 2])
  return { body, mag: { idx: mag, y: m.y0, top: m.y1, z: (m.z0 + m.z1) / 2 } }
}

function islands(pos, idx) {
  const key = (v) => Math.round(pos[v * 3] * 1e3) + ',' + Math.round(pos[v * 3 + 1] * 1e3) + ',' + Math.round(pos[v * 3 + 2] * 1e3)
  const par = new Map(), find = (a) => { while (par.get(a) !== a) { const g = par.get(par.get(a)); par.set(a, g); a = g } return a }
  const keys = Array.from(idx, key)
  for (const k of keys) if (!par.has(k)) par.set(k, k)
  for (let t = 0; t < keys.length; t += 3) { const a = find(keys[t]); par.set(find(keys[t + 1]), a); par.set(find(keys[t + 2]), find(a)) }
  const byRoot = new Map(), list = [], of = []
  for (let t = 0; t < keys.length; t += 3) {
    const r = find(keys[t])
    let p = byRoot.get(r)
    if (!p) { p = { id: list.length, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity }; byRoot.set(r, p); list.push(p) }
    of.push(p.id)
    for (let k = 0; k < 3; k++) { const v = idx[t + k], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); p.z0 = Math.min(p.z0, z); p.z1 = Math.max(p.z1, z) }
  }
  list.of = of
  return list
}

// Связные куски треугольников (вершины склеены по месту, 0,1 мм): какие треугольники в куске с самым низким низом
// или в куске, чья середина по z в [za, zb] и низ ниже yTop.
function magPieces(pos, tri, za, zb, yTop) {
  const key = (v) => Math.round(pos[v * 3] * 1e3) + ',' + Math.round(pos[v * 3 + 1] * 1e3) + ',' + Math.round(pos[v * 3 + 2] * 1e3)
  const par = new Map(), find = (a) => { while (par.get(a) !== a) { const g = par.get(par.get(a)); par.set(a, g); a = g } return a }
  const keys = tri.map(key)
  for (const k of keys) if (!par.has(k)) par.set(k, k)
  for (let t = 0; t < keys.length; t += 3) { const a = find(keys[t]); par.set(find(keys[t + 1]), a); par.set(find(keys[t + 2]), find(a)) }
  const low = new Map(), zs = new Map()
  for (let i = 0; i < tri.length; i++) {
    const r = find(keys[i]), y = pos[tri[i] * 3 + 1], z = pos[tri[i] * 3 + 2]
    if (!low.has(r) || y < low.get(r)) low.set(r, y)
    const q = zs.get(r) || [0, 0]; q[0] += z; q[1]++; zs.set(r, q)
  }
  let best = null
  for (const [r, y] of low) if (best === null || y < low.get(best)) best = r
  const ok = new Set([best])
  for (const [r, y] of low) { const q = zs.get(r), zc = q[0] / q[1]; if (y < yTop && zc >= za && zc <= zb) ok.add(r) }
  const keep = []
  for (let t = 0; t < tri.length; t += 3) keep.push(ok.has(find(keys[t])))
  return keep
}

// Детали магазина и патрона кодом (единицы сетки): магазин пистолета в рукояти, патрон дробовика.
export function pistolMag(grip, K, color) {
  const h = 0.05 * K, d = Math.min(0.016 * K, (grip.d / 2) * 0.7)
  return { parts: [['box', color, [0.0105 * K, h, d], [0, grip.y + h - 0.004 * K, grip.z]], ['box', '#9aa3b5', [0.0115 * K, 0.004 * K, d * 1.1], [0, grip.y - 0.002 * K, grip.z]]], h: 2 * h }
}
// Батарея энергетического оружия: светящийся брусок под стволом позади рукояти (в покое прячется, виден в перезарядке).
export function energyCell(sp, K, accent) {
  const y = sp.grip ? sp.grip.y * 0.45 : -0.05 * K
  return [['box', '#2b2f3a', [0.013 * K, 0.028 * K, 0.026 * K], [0, y, 0.085 * K]], ['box', accent, [0.014 * K, 0.006 * K, 0.027 * K], [0, y + 0.012 * K, 0.085 * K], null, 1]]
}
// Заряжатель револьвера: шесть патронов по кругу (ось вдоль ствола), в единицах сетки; z — задний срез барабана.
export function speedLoader(K, y, z) {
  const parts = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.0068 * K, yy = y + Math.sin(a) * 0.0068 * K
    parts.push(['cyl', '#d8b25a', [0.0026 * K, 0.009 * K, 0.0026 * K], [x, yy, z + 0.009 * K], [Math.PI / 2, 0, 0]])
  }
  parts.push(['cyl', '#2b2d36', [0.011 * K, 0.004 * K, 0.011 * K], [0, y, z + 0.021 * K], [Math.PI / 2, 0, 0]])
  return parts
}
export function shell(K) {
  return [['cyl', '#b3402e', [0.0095 * K, 0.017 * K, 0.0095 * K], [0, 0, 0], [Math.PI / 2, 0, 0]], ['cyl', '#d8b25a', [0.01 * K, 0.004 * K, 0.01 * K], [0, 0, 0.019 * K], [Math.PI / 2, 0, 0]]]
}
