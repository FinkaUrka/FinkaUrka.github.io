/*
 * look3d-feet.js: ноги по земле у людей, монстров и зверей кодом (look3d-human.js, шаг — look3d-human-motion.js и
 * look3d-beast-motion.js). Шаг по-прежнему идёт по фазе (ноги через одну, лапы парами), а земля под ступнёй своя:
 *   - на опоре ступня стоит на высоте земли под собой (склон, ступенька, ящик);
 *   - в шаге ступня идёт дугой от места отрыва к месту, куда встанет (туда заранее смотрит луч), и не ниже земли под
 *     собой: на ступеньку вверх поднимается заранее, со ступеньки вниз не проваливается сквозь край;
 *   - таз (у зверя круп и холка отдельно) по нижней опорной высоте ног без дуги шага, но не выше, чем дотянется нога на
 *     опоре; нога в шаге заранее тянет таз к месту постановки и после отрыва отпускает плавно, остаток скачка расходится
 *     на несколько кадров (look3d-human-motion.js, look3d-beast-motion.js; Дима 04.12: тело шло ровно и телепортировалось
 *     на ступень); зверь на склоне наклоняется сам (передние ноги выше задних).
 *
 *   makeHumans(L, { ground })                 // ground: (x, z, y) => высота земли под точкой или null (мимо)
 *   H.ground = groundRay([лестница, ящики])   // земля лучом вниз по своим сеткам: лестницы, пандусы, ящики
 *   по умолчанию — L.heightAt (холмы look3d), пока тело стоит на рельефе (игра ставит y = L.heightAt под ним)
 *   ?gfeet=0 в адресе или makeHumans(L, { feet: false }) — прежние ноги по ровной плоскости тела.
 * Высоты считаются в осях тела от его подошвы; тело в прыжке (выше земли больше чем на полноги) или ушедшее под землю
 * (гибель «уходит в пол») ноги по земле не ставит. Дальние (ступень вдали) — по ровной плоскости, как раньше.
 * Без DOM: тесты гоняют под node.
 */
import * as THREE from 'three'

// lim: доля длины ноги, на которую ступня тянется вниз или вверх от подошвы тела; rate: как быстро ступня догоняет
// землю (1/с); base: как быстро таз догоняет высоту ног; high: доля от нижней ступни к верхней (таз человека); arc: добавка к дуге шага на долю перепада
// высот; land: как быстро таз узнаёт высоту места постановки (1/с), near: шаг усреднения там вдоль хода (м); slope: предел наклона стопы по склону (рад); agree: насколько тело может стоять не на рельефе L.heightAt (м),
// чтобы ноги по нему ещё ставились (на ящике или платформе выше рельефа — по ровной плоскости тела).
// Лестница (человек): baseHuman — base для таза человека;
// cone, coneN — сколько щупать вдоль пути шага (м) и точек, coneDown — крутизна схода с края (вверх к подступенку —
// под 45°); arcDown — дуга шага вниз по ступеням (доля перепада); toeEnd — доля начала шага (пол только под
// подушечкой) и конца (пол без носка).
export const FEET = { lim: 0.5, rate: 26, base: 9, baseHuman: 16, high: 0.3, land: 30, near: 0.07, arc: 0.6, slope: 0.45, agree: 0.06, cone: 0.2, coneN: 5, coneDown: 3, arcDown: 0.15, toeEnd: 0.18 }

/** Ноги по земле включены: ?gfeet=0 в адресе выключает (href — для тестов). */
export function feetOn(href) {
  const src = href !== undefined ? String(href || '') : (typeof location !== 'undefined' && location ? String(location.search || '') + String(location.hash || '') : '')
  const m = /[?&#]gfeet=([01])(?:&|$)/.exec(src)
  return m ? m[1] === '1' : true
}

const DOWN = new THREE.Vector3(0, -1, 0)
// скачок тела за кадр меньше этого (м) — ступенька, а не телепорт
const JUMP_M = 0.45

/**
 * Земля лучом вниз по своим сеткам: groundRay(objects, { up, far, cell }) -> (x, z, y) => высота или null.
 * Луч идёт с высоты y + up (y — подошва тела) вниз на up + far: ступенька выше тела на up ещё найдётся, потолок
 * над головой — нет. Ответы кэшируются по клетке cell (м): земля неподвижна, ступня на опоре луча не тратит.
 * cache: false — без кэша (движется сама земля); g.clear() — сбросить кэш (уровень перестроен).
 */
export function groundRay(objects, o = {}) {
  const list = [].concat(objects || []).filter(Boolean)
  const up = o.up > 0 ? o.up : 0.8, far = o.far > 0 ? o.far : 2.5, cell = o.cell > 0 ? o.cell : 0.04
  const ray = new THREE.Raycaster()
  ray.firstHitOnly = true
  const at = new THREE.Vector3(), hits = []
  const cache = new Map()
  const g = (x, z, y = 0) => {
    // ключ числом (строка на каждый луч стоила дороже самого луча); луч из середины своей полосы высоты 0,25 м
    const ix = Math.round(x / cell), iz = Math.round(z / cell), iy = Math.round(y / 0.25)
    const key = o.cache === false ? 0 : ((ix + 32768) * 65536 + iz + 32768) * 256 + ((iy + 128) & 255) + 1
    if (key) { const c = cache.get(key); if (c !== undefined) return c }
    ray.set(at.set(x, iy * 0.25 + up, z), DOWN)
    ray.far = up + far
    hits.length = 0
    ray.intersectObjects(list, true, hits)
    let h = null
    for (const hit of hits) { if (hit.object && hit.object.visible === false) continue; h = hit.point.y; break }
    if (key) { if (cache.size > 20000) cache.clear(); cache.set(key, h) }
    return h
  }
  g.clear = () => cache.clear()
  g.objects = list
  g.ray = true
  return g
}

/**
 * Кэш неподвижной земли по клетке cell (м): ступня на опоре стоит на месте, рельеф не пересчитывается каждый кадр.
 * fn: (x, z) => высота (L.heightAt).
 */
export function groundCache(fn, cell = 0.03) {
  const cache = new Map()
  const g = (x, z) => {
    const key = Math.round(x / cell) * 4194304 + Math.round(z / cell) + 2097152
    let h = cache.get(key)
    if (h === undefined) { if (cache.size > 20000) cache.clear(); h = fn(x, z); cache.set(key, h === undefined ? null : h) }
    return h
  }
  g.clear = () => cache.clear()
  return g
}

// ---------- состояние ступней ----------

// Высоты ступней и таза хранятся в мире (м): игра ставит тело на ступеньку скачком, а ступня на опоре стоит, где стоит,
// и таз поднимается плавно. В оси тела (от подошвы тела, в его единицах) — при чтении.
const Y0 = (M) => (M.gy0 !== undefined ? M.gy0 : 0), K = (M) => M.gk || 1
const toBody = (M, w) => (w - Y0(M)) / K(M)
function stateOf(M, n) {
  let s = M.gf
  if (!s || s.h.length !== n) {
    const y = Y0(M)
    s = M.gf = { h: new Float64Array(n).fill(y), hf: new Float64Array(n).fill(y), from: new Float64Array(n).fill(y), b: new Float64Array(n).fill(y), land: new Float64Array(n).fill(y), sw: new Uint8Array(n), slope: new Float64Array(n), gb: y, gbF: y, gbH: y }
  }
  return s
}

// Земля в точке тела (оси тела): мимо — плоскость тела (0), дальше досягаемости — на пределе (лапа тянется, сколько может).
const ease01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

function probe(M, x, z) {
  const h = M.ground(x, z)
  return h === null || h === undefined || !Number.isFinite(h) ? 0 : h > M.glim ? M.glim : h < -M.glim ? -M.glim : h
}

/**
 * Высота земли под ступнёй i в осях тела (от подошвы тела). x, z — лодыжка сейчас; swing — в шаге, u — доля шага
 * (0..1), lx, lz — куда встанет. У стопы человека (M.soleB, M.soleF — пятка назад и подушечка вперёд от лодыжки)
 * земля мерится под пяткой и под подушечкой отдельно (носок не уходит в подступенок), у лапы — в одной точке.
 * Вернёт высоту под пяткой (у лапы — под лапой); под подушечкой — footLift. Без земли (M.gOn false) плавно
 * возвращается к 0: прежняя ровная плоскость.
 */
export function footGround(M, i, n, x, z, swing, u, lx, lz, dt) {
  if (!M.gOn && !M.gf) return 0
  const s = stateOf(M, n), y0 = Y0(M), k = K(M)
  let wb = 0, wf = 0, slope = 0, floor = -Infinity, base = 0
  if (M.gOn && M.ground) {
    const bk = M.soleB || 0, fr = M.soleF || 0, sole = bk + fr > 0
    if (!swing) {
      wb = probe(M, x, z - bk); wf = sole ? probe(M, x, z + fr) : wb
      s.from[i] = y0 + Math.max(wb, wf) * k
      base = Math.max(wb, wf)
      // наклон стопы по склону (носок выше пятки — вверх по склону), на ступеньке — не круче предела
      if (sole) slope = Math.max(-FEET.slope, Math.min(FEET.slope, Math.atan2(wf - wb, bk + fr)))
    } else {
      const under = (px, pz) => (sole ? Math.max(probe(M, px, pz - bk), probe(M, px, pz + fr), probe(M, px, pz)) : probe(M, px, pz))
      if (!s.sw[i]) s.from[i] = Math.max(s.h[i], s.hf[i])
      const from = toBody(M, s.from[i]), hc = !sole || !M.stairW ? under(x, z) : u > 1 - FEET.toeEnd ? Math.max(probe(M, x, z - bk), probe(M, x, z)) : u < FEET.toeEnd ? probe(M, x, z + fr) : under(x, z), hl = probe(M, lx, lz + (fr - bk) / 2), e = u * u * (3 - 2 * u), d = hl - from
      base = from + d * e
      // пол под стопой к концу шага — без носка: носок у подступенка следующей ступени не подбрасывает стопу в кадр
      // постановки (встаёт она по середине, см. hl); в начале шага — под подушечкой (последней опорой): подушечка за
      // краем ступени вниз, пятка над верхней — в кадр отрыва стопа не подскакивает на высоту ступени (только шагом
      // по ступеням, M.stairW: стопа ставится по середине проступи, look3d-human-motion.js)
      // место постановки — под серединой стопы (как на опоре: носок у подступенка следующей ступени не в счёт);
      // место постановки едет с телом и переходит через край ступени скачком: высота там для таза — средняя по
      // соседству вдоль хода и плавно во времени
      const hb = (hl + probe(M, lx - M.dirX * FEET.near, lz - M.dirZ * FEET.near) + probe(M, lx + M.dirX * FEET.near, lz + M.dirZ * FEET.near)) / 3
      if (!s.sw[i]) s.land[i] = s.from[i]
      s.land[i] += (y0 + hb * k - s.land[i]) * Math.min(1, dt * FEET.land)
      // к подступенку стопа поднимается заранее, с края сходит плавно (конус вдоль пути к месту постановки: вперёд
      // под 45°, назад круче),
      // а не подскакивает и не падает в кадр, когда край ступени проходит под ней
      let hr = hc
      const ex = lx - x, ez = lz - z, el = Math.hypot(ex, ez)
      if (el > 1e-3) {
        const ux = ex / el, uz = ez / el
        for (let j = 1; j <= FEET.coneN; j++) {
          const t = (j / FEET.coneN) * FEET.cone
          // вперёд — носок, не дальше места постановки (за ним следующая ступень, на неё не тянуться)
          if (t <= el) hr = Math.max(hr, probe(M, x + ux * t, z + uz * t + fr) - t)
          hr = Math.max(hr, under(x - ux * t, z - uz * t) - t * FEET.coneDown)
        }
      }
      // дуга над перепадом: вверх — с запасом, вниз — низкая (край держит конус, стопа идёт вниз сразу за ним)
      wb = wf = Math.max(from + d * e, hr) + Math.abs(d) * (d > 0 ? FEET.arc : FEET.arcDown) * Math.sin(Math.PI * Math.min(1, Math.max(0, u)))
      floor = y0 + hc * k
    }
  }
  s.sw[i] = swing ? 1 : 0
  // на опоре земля под ступнёй неподвижна: ступня встаёт на неё сразу (без зазора в кадр касания), в шаге — плавно
  // к концу шага ступня человека догоняет землю быстрее: к постановке без остатка (иначе на опоре досела бы в кадр)
  const r = Math.min(1, dt * FEET.rate), rs = M.gOn && !swing ? 1 : M.gOn && M.soleF ? r + (1 - r) * ease01((u - 0.75) / 0.25) : r
  s.h[i] += (y0 + wb * k - s.h[i]) * rs
  s.hf[i] += (y0 + wf * k - s.hf[i]) * rs
  // в шаге не ниже земли под собой (край ступеньки под носком): без запаздывания
  if (s.h[i] < floor) s.h[i] = floor
  if (s.hf[i] < floor) s.hf[i] = floor
  s.slope[i] += (slope - s.slope[i]) * r
  // опорная высота ступни без дуги шага (для таза): на опоре земля под ней, в шаге плавно от места отрыва к месту постановки
  s.b[i] += (y0 + base * k - s.b[i]) * r
  return toBody(M, s.h[i])
}

/**
 * Подъём лодыжки стопы человека над подошвой тела при наклоне стопы p (+ пятка вверх: опора на подушечке, − носок
 * вверх: опора на пятке): ниже нельзя — и пятка, и подушечка над землёй под собой.
 */
export function footLift(M, i, p) {
  const s = M.gf
  if (!s) return 0
  const hb = toBody(M, s.h[i]), hf = toBody(M, s.hf[i]), len = (M.soleB || 0) + (M.soleF || 0)
  return p < 0 ? Math.max(hb, hf - len * Math.sin(-p)) : Math.max(hf, hb - len * Math.sin(p))
}

/** Высота ступни i в осях тела: середина пятки и подушечки (для таза). */
export const footMid = (M, i) => (M.gf ? (toBody(M, M.gf.h[i]) + toBody(M, M.gf.hf[i])) / 2 : 0)

// Ступени для шага «одна ступень» (Дима 04.12): span — сколько щупать вперёд и назад от места постановки (м),
// step — шаг щупа, rise — перепад между соседними точками, с которого это край ступени, depth — допустимая глубина
// проступи (мельче и глубже — не лестница).
export const STAIR = { span: 0.45, step: 0.025, rise: 0.035, depth: [0.18, 0.7] }

/**
 * Лестница у места постановки: щуп вдоль хода (dx, dz) через (x, z) в осях тела. Вернёт { o, D }: D — глубина
 * проступи (0 — не лестница), o — сдвиг вдоль хода к середине ближайшей проступи. Звать раз на шаг (в миг отрыва);
 * pref — прошлый сдвиг (берётся проступь ближе к нему).
 */
export function stairPlan(M, x, z, dx, dz, mid = 0, pref = 0) {
  if (!M.gOn || !M.ground) return null
  const n = Math.round(STAIR.span / STAIR.step), edges = []
  let prev = NaN
  for (let i = -n; i <= n; i++) {
    const t = i * STAIR.step, h = M.ground(x + dx * t, z + dz * t), y = h === null || h === undefined || !Number.isFinite(h) ? NaN : h
    if (Number.isFinite(prev) && Number.isFinite(y) && Math.abs(y - prev) > STAIR.rise) edges.push(t - STAIR.step / 2)
    prev = y
  }
  if (!edges.length) return { o: 0, D: 0 }
  let D = M.stairD || 0
  if (edges.length > 1) {
    const gaps = []
    for (let i = 1; i < edges.length; i++) gaps.push(edges[i] - edges[i - 1])
    gaps.sort((a, b) => a - b)
    D = gaps[gaps.length >> 1]
  }
  if (!(D >= STAIR.depth[0] && D <= STAIR.depth[1])) return { o: 0, D: 0 }
  // середины проступей: между краями и по краям с той и другой стороны
  const cs = [edges[0] - D / 2, edges[edges.length - 1] + D / 2]
  for (let i = 1; i < edges.length; i++) if (edges[i] - edges[i - 1] > 0.6 * D) cs.push((edges[i] + edges[i - 1]) / 2)
  // ближайшая к прошлому выбору (pref — прошлый сдвиг): шаг в шаг по ступеням, без перескока через одну
  let best = cs[0]
  const aim = mid + pref
  for (const c of cs) if (Math.abs(c - aim) < Math.abs(best - aim)) best = c
  return { o: best - mid, D }
}

/** Опорная высота ступни i в осях тела без дуги шага: земля под ней, в шаге от места отрыва к месту постановки. */
export const footBase = (M, i) => (M.gf ? toBody(M, M.gf.b[i]) : 0)

/** Высота земли там, куда встанет ступня i в шаге, в осях тела (на опоре — под ней). */
export const footLand = (M, i) => (M.gf ? (M.gf.sw[i] ? toBody(M, M.gf.land[i]) : toBody(M, M.gf.b[i])) : 0)

/**
 * Высота таза над землёй у двух ног в осях тела (Дима 04.12: тело на лестнице шло ровно и потом скачком): по нижней
 * опорной высоте ступней, без дуги шага, плавно. На лестнице вверх таз поднимается, когда задняя нога отрывается от
 * нижней ступени, вниз — опускается, пока передняя идёт к нижней ступени; ни одна нога не тянется дальше своей длины.
 */
export function feetLow(M, dt) {
  const s = M.gf
  if (!s) return 0
  const a = footBase(M, 0), b = footBase(M, 1), lo = Math.min(a, b), want = lo + FEET.high * (Math.max(a, b) - lo)
  return feetBase(M, 'gb', want, want, dt, FEET.baseHuman)
}

/** Плавная средняя высота группы ступней (таз, круп или холка) в осях тела: key — 'gb' | 'gbF' | 'gbH'. */
export function feetBase(M, key, a, b, dt, rate = FEET.base) {
  const s = M.gf
  if (!s) return 0
  const y0 = Y0(M), want = y0 + (M.gOn ? (a + b) / 2 : 0) * K(M)
  s[key] += (want - s[key]) * Math.min(1, dt * rate)
  return toBody(M, s[key])
}

/** Наклон стопы i по склону (рад, + носок вверх). */
export const footSlope = (M, i) => (M.gf ? M.gf.slope[i] : 0)

/**
 * Поставить земле тело p (look3d-human.js, перед шагом): M.ground — земля в осях тела, M.gOn — ставить ли ноги
 * по ней в этом кадре. G: (x, z, y) => высота или null (нет земли: ноги плавно к плоскости тела); strict: G — рельеф
 * по умолчанию (L.heightAt), тогда ноги по нему, только если тело на нём стоит. Звать каждый шаг, и без земли тоже.
 */
export function feetFor(p, G, strict) {
  const M = p.M
  const sc = p.scale || 1, P = p.position
  const legL = M.beast ? Math.min(p.F.upper + p.F.fore, p.F.thigh + p.F.shin) : p.F.thigh + p.F.shin
  const lim = FEET.lim * legL
  // скачок тела больше полноги и больше JUMP_M (новое место из пула, телепорт): ступни и таз переезжают вместе с ним;
  // ступенька у коротких ног (кабан, кошка, ребёнок) — не телепорт, иначе корпус прыгал на неё целиком
  if (M.gf && M.gy0 !== undefined && Math.abs(P.y - M.gy0) > Math.max(lim * sc, JUMP_M)) {
    const d = P.y - M.gy0, s = M.gf
    for (const a of [s.h, s.hf, s.from]) for (let i = 0; i < a.length; i++) a[i] += d
    s.gb += d; s.gbF += d; s.gbH += d
    // и плавные высоты таза, крупа и холки, высоты ног в миг отрыва (look3d-human-motion.js, look3d-beast-motion.js)
    if (M.pelW !== undefined) M.pelW += d
    if (M.yRW !== undefined && M.yMode !== 0) { M.yRW += d; M.yFW += d }
    if (M.gW && M.yMode !== 0) for (let i = 0; i < M.gW.length; i++) M.gW[i] += d
    if (M.feet) for (const f of M.feet) if (f.gW !== undefined) f.gW += d
  }
  M.gy0 = P.y; M.gk = sc
  if (!G || M.dead || p.rag) { M.gOn = false; return false }
  const c = G(P.x, P.z, P.y)
  const dc = c === null || c === undefined ? NaN : (c - P.y) / sc
  M.gOn = Number.isFinite(dc) && Math.abs(dc) < (strict ? FEET.agree / sc : lim)
  if (!M.gOn) return false
  M.glim = legL * 1.2
  // стопа человека: пятка назад и подушечка вперёд от лодыжки (как ankleFrom в look3d-human-motion.js)
  M.soleB = M.beast ? 0 : 0.07 * p.F.k.foot
  M.soleF = M.beast ? 0 : 0.13 * p.F.k.foot
  if (!M.ground || M.groundOf !== p) {
    M.groundOf = p
    // оси тела -> мир: поворот на yaw + π (placeMatrix), масштаб p.scale; ответ — в осях тела от подошвы
    M.ground = (bx, bz) => {
      const th = p.yaw + Math.PI, co = Math.cos(th), si = Math.sin(th), k = p.scale || 1, Q = p.position
      const y = M.groundSrc(Q.x + (bx * co + bz * si) * k, Q.z + (-bx * si + bz * co) * k, Q.y)
      return y === null || y === undefined ? null : (y - Q.y) / k
    }
  }
  M.groundSrc = G
  return true
}
