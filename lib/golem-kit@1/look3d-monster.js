/*
 * look3d-monster.js: «свой монстр» для бестиария (docs/golem-engine-godot-2026-11-27.md, этап 4). Из модели
 * библиотеки делает своего врага: насадки (рога, шипы, броня, шлем, крылья, хвост), светящиеся глаза, поворот
 * оттенка, тон особи и пропорции. Разбор полей темы — genre-monster.js, зовёт look3d-bestiary.js.
 *
 * Скорость (замер: docs/golem-models-quaternius-2026-11-27.md, «Этап 4»):
 * - насадки вклеены в геометрию тела: вершины насадки целиком привязаны к кости, у которой она растёт (вес 1),
 *   и ходят за ней в анимации. Лишних сеток, материалов и вызовов отрисовки нет; обводка и тень берут ту же
 *   геометрию;
 * - цвет вида и тон особи — свой буфер цвета вершин при общих остальных атрибутах и общем материале;
 * - пропорции — множители масштаба нескольких костей после шага анимации (кости считаются один раз за шаг).
 *
 * Место насадки ищется по самой модели в позе покоя: область головы (вершины кости головы) и туловища (кости
 * хребта), их середина и размах без выбросов (уши, свои рога), точка поверхности в нужную сторону. Размах меряется
 * по площади граней, точка — пересечением луча с гранями: у моделей из кубиков (Giant, Skeleton, Zombie) вершин на
 * больших гранях почти нет, зато их много в лице, и мерка по вершинам давала голову «толщиной с лицо». Насадка
 * утоплена основанием в тело, поэтому не висит в воздухе; ходит как вершина тела, у которой стоит.
 * Оси модели: +y вверх, +z вперёд (лицо), как в файле glTF.
 */
import * as THREE from 'three'
import { merge } from './look3d-parts.js'
import { hueMatrix } from './genre-monster.js'

// Метки вершин: 1 главный цвет модели, 2 второй, 3 глаза, 4 насадка своего цвета (цвет темы её не красит),
// 5 кожа (человек библиотеки: поле skin).
export const SLOT_MAIN = 1, SLOT_SECOND = 2, SLOT_EYE = 3, SLOT_PART = 4, SLOT_SKIN = 5
const IVORY = '#e8dfc6', STEEL = '#8f98a3', GOLD = '#f0c04a', CREST = '#c8402c'
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const Y = new THREE.Vector3(0, 1, 0)
const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
const dirOf = (x, y, z) => new THREE.Vector3(x, y, z).normalize()

// ---------- тело в позе покоя ----------

// Тело в позе покоя по всем скелетным сеткам модели: положения вершин в осях модели, главная кость вершины,
// матрицы «вершина геометрии -> оси модели» по костям каждой сетки. Сеток у модели бывает несколько (тело, крылья,
// оружие), у каждой свой список костей: кости здесь под общими номерами, у сетки — свои (loc).
// meshes: SkinnedMesh копии модели до первого шага анимации; inner: узел модели (g.model); rig: скелет вне сцены или null.
export function restPose(meshes, inner, rig) {
  const list = [].concat(meshes)
  let space = null
  if (!rig) { inner.updateWorldMatrix(true, true); space = new THREE.Matrix4().copy(inner.matrixWorld).invert() }
  const bones = [], ids = new Map()
  let n = 0
  const per = list.map((mesh) => {
    const sk = mesh.skeleton, from = n
    n += mesh.geometry.attributes.position.count
    const loc = sk.bones.map((b) => { let i = ids.get(b); if (i === undefined) { i = bones.length; bones.push(b); ids.set(b, i) } return i })
    const M = sk.bones.map((b, i) => {
      const m = new THREE.Matrix4()
      if (space) m.multiplyMatrices(space, b.matrixWorld); else m.copy(b.matrixWorld)
      return m.multiply(sk.boneInverses[i]).multiply(mesh.bindMatrix)
    })
    return { geo: mesh.geometry, from, loc, M }
  })
  const P = new Float32Array(n * 3), dom = new Uint16Array(n), own = new Uint8Array(n)
  const p = new THREE.Vector3(), q = new THREE.Vector3(), acc = new THREE.Vector3()
  per.forEach((m, k) => {
    const pos = m.geo.attributes.position, si = m.geo.attributes.skinIndex, sw = m.geo.attributes.skinWeight
    for (let i = 0; i < pos.count; i++) {
      const v = m.from + i
      p.fromBufferAttribute(pos, i)
      acc.set(0, 0, 0)
      let best = -1, sum = 0
      for (let c = 0; c < 4; c++) {
        const w = sw.getComponent(i, c)
        if (!(w > 0)) continue
        const b = si.getComponent(i, c)
        acc.addScaledVector(q.copy(p).applyMatrix4(m.M[b]), w)
        sum += w
        if (w > best) { best = w; dom[v] = m.loc[b] }
      }
      if (sum > 0) acc.multiplyScalar(1 / sum); else { acc.copy(p).applyMatrix4(m.M[0]); dom[v] = m.loc[0] }
      P[v * 3] = acc.x; P[v * 3 + 1] = acc.y; P[v * 3 + 2] = acc.z
      own[v] = k
    }
  })
  // Треугольники всех сеток под общими номерами вершин: по ним площадь областей и лучи к поверхности.
  let tn = 0
  for (const m of per) tn += m.geo.index ? m.geo.index.count : m.geo.attributes.position.count
  const T = new Uint32Array(tn - (tn % 3))
  let ti = 0
  for (const m of per) { const idx = m.geo.index, cnt = idx ? idx.count : m.geo.attributes.position.count; for (let i = 0; i + 2 < cnt; i += 3) for (let c = 0; c < 3; c++) T[ti++] = m.from + (idx ? idx.getX(i + c) : i + c) }
  const parent = bones.map((b) => { const i = ids.get(b.parent); return i === undefined ? -1 : i })
  const byName = new Map(bones.map((b, i) => [norm(b.name), i]))
  // Привязка вершины: сетка k, четыре её кости (номера сетки) и их веса (сумма 1).
  const skin = (v) => {
    const m = per[own[v]], i = v - m.from, si = m.geo.attributes.skinIndex, sw = m.geo.attributes.skinWeight, sk = [0, 0, 0, 0, 0, 0, 0, 0]
    let sum = 0
    for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > 0) { sk[c] = si.getComponent(i, c); sk[4 + c] = w; sum += w } }
    if (!(sum > 0)) return null
    for (let c = 4; c < 8; c++) sk[c] /= sum
    return { k: own[v], sk }
  }
  // Привязка целиком к одной кости (общий номер): в сетке, где эта кость есть.
  const rigid = (b) => {
    for (let k = 0; k < per.length; k++) { const i = per[k].loc.indexOf(b); if (i >= 0) return { k, sk: [i, 0, 0, 0, 1, 0, 0, 0] } }
    return null
  }
  return { n, P, dom, T, per, bones, parent, skin, rigid, bone: (name) => { const i = byName.get(norm(name)); return i === undefined ? -1 : i } }
}

// Область модели: вершины с меткой mask, её грани, середина и размах без выбросов (trim — доля отбрасываемых с
// каждого края по оси). Размах меряется по точкам, разложенным по граням поровну на площадь (не по вершинам: у куба
// их восемь, у бровей и носа сотни). band: брать только точки не дальше band от оси модели по x (хребет).
// boxy: область скорее коробка, чем шар (у коробки много поверхности в углах, вне вписанного овала).
function region(R, mask, trim = 0.08, band = Infinity) {
  const { P, T } = R, list = [], tris = []
  for (let i = 0; i < R.n; i++) if (mask[i]) list.push(i)
  if (!list.length) return null
  let total = 0
  const area = []
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2]
    if (mask[a] + mask[b] + mask[c] < 2) continue
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]
    const A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    tris.push(t); area.push(A); total += A
  }
  // Точки по граням: грань делится на m x m равных частей, точка в середине каждой; вес точки — её доля площади
  // грани (мелкая грань даёт одну лёгкую точку, крупная много тяжёлых: густота вершин на мерку не влияет).
  const pts = [[], [], []], wts = [], unit = total / 2500
  for (let k = 0; k < tris.length && unit > 0; k++) {
    const t = tris[k], m = Math.min(12, Math.max(1, Math.round(Math.sqrt(area[k] / unit)))), w = area[k] / (m * m)
    const A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3
    const put = (u, v) => {
      const q = 1 - u - v, x = P[A] * q + P[B] * u + P[C] * v
      if (Math.abs(x) > band) return
      pts[0].push(x); pts[1].push(P[A + 1] * q + P[B + 1] * u + P[C + 1] * v); pts[2].push(P[A + 2] * q + P[B + 2] * u + P[C + 2] * v); wts.push(w)
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) {
      put((i + 1 / 3) / m, (j + 1 / 3) / m)
      if (j < m - i - 1) put((i + 2 / 3) / m, (j + 2 / 3) / m)
    }
  }
  // Граней нет (или все вне полосы): меряем по вершинам, вес у всех один.
  if (pts[0].length < 12) { pts[0].length = pts[1].length = pts[2].length = wts.length = 0; for (const i of list) if (Math.abs(P[i * 3]) <= band) { for (let k = 0; k < 3; k++) pts[k].push(P[i * 3 + k]); wts.push(1) } }
  const n = pts[0].length
  if (!n) return null
  let sum = 0
  for (let i = 0; i < n; i++) sum += wts[i]
  // Края по доле веса: веса точек раскладываются по 256 корзинам вдоль оси (сортировка точек не нужна).
  const lo = [0, 0, 0], hi = [0, 0, 0], skip = n < 40 ? 0 : sum * trim, BINS = 256, bins = new Float64Array(BINS)
  for (let k = 0; k < 3; k++) {
    const col = pts[k]
    let mn = Infinity, mx = -Infinity
    for (let i = 0; i < n; i++) { if (col[i] < mn) mn = col[i]; if (col[i] > mx) mx = col[i] }
    const span = mx - mn
    lo[k] = mn; hi[k] = mx
    if (!(span > 0) || !(skip > 0)) continue
    bins.fill(0)
    for (let i = 0; i < n; i++) bins[Math.min(BINS - 1, Math.floor(((col[i] - mn) / span) * BINS))] += wts[i]
    let acc = 0, b = 0
    while (b < BINS - 1 && acc + bins[b] <= skip) acc += bins[b++]
    lo[k] = mn + (span * b) / BINS
    acc = 0; b = BINS - 1
    while (b > 0 && acc + bins[b] <= skip) acc += bins[b--]
    hi[k] = mn + (span * (b + 1)) / BINS
  }
  const c = v3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)
  // Модели симметричны: середина по x — ось модели, а не середина выборки.
  c.x = Math.abs(c.x) < (hi[0] - lo[0]) * 0.2 ? 0 : c.x
  const r = v3(Math.max(1e-4, (hi[0] - lo[0]) / 2), Math.max(1e-4, (hi[1] - lo[1]) / 2), Math.max(1e-4, (hi[2] - lo[2]) / 2))
  let corner = 0
  for (let i = 0; i < n; i++) { const x = (pts[0][i] - c.x) / r.x, z = (pts[2][i] - c.z) / r.z; if (x * x + z * z > 1.25) corner += wts[i] }
  return { list, tris, c, r, core: { c, r }, boxy: corner / sum > 0.18 }
}

// Луч из точки o по единичному d через грани области: самое дальнее пересечение не дальше limit (first: самое
// ближнее из всех). -> { t: расстояние, tri: номер грани в R.T } или null.
function cast(R, reg, ox, oy, oz, dx, dy, dz, limit = Infinity, first = false) {
  const { P, T } = R
  let best = null
  for (const t of reg.tris) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2]
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-12) continue
    const inv = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2], u = (sx * px + sy * py + sz * pz) * inv
    if (u < 0 || u > 1) continue
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv
    if (v < 0 || u + v > 1) continue
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv
    if (dist > 1e-6 && dist <= limit && (!best || (first ? dist < best.t : dist > best.t))) best = { t: dist, tri: t }
  }
  return best
}
// Ядро области по наружной поверхности: с пяти сторон (бока, перед, зад, верх; низ — шестая) к области идут лучи
// сеткой 9 x 9, у каждого берётся первая грань. Граница стороны — 70-я доля попаданий наружу: выступ, который
// занимает меньше трети вида с этой стороны (брови, уши, плюмаж, хохол), рамку не раздвигает, а внутренние грани
// и густота вершин не влияют совсем. boxy: бок плоский (у коробки все лучи сбоку попадают на одну глубину).
// -> { c, r, boxy } или null (лучи мимо).
function shell(R, reg) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const i of reg.list) for (let k = 0; k < 3; k++) { const v = R.P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v }
  const N = 9, { P, T } = R, tris = reg.tris, nt = tris.length
  // Рамки граней по осям: луч идёт вдоль оси, грань вне его точки на двух других осях отсеивается четырьмя сравнениями.
  const bb = new Float32Array(nt * 6)
  for (let q = 0; q < nt; q++) {
    const t = tris[q]
    for (let k = 0; k < 3; k++) { const a = P[T[t] * 3 + k], b = P[T[t + 1] * 3 + k], c = P[T[t + 2] * 3 + k]; bb[q * 6 + k * 2] = Math.min(a, b, c); bb[q * 6 + k * 2 + 1] = Math.max(a, b, c) }
  }
  // Лучи вдоль оси axis со стороны sign: координаты первых (самых наружных) граней, по возрастанию «наружу».
  const scan = (axis, sign) => {
    const a = (axis + 1) % 3, b = (axis + 2) % 3, out = []
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const pa = lo[a] + ((hi[a] - lo[a]) * (i + 0.5)) / N, pb = lo[b] + ((hi[b] - lo[b]) * (j + 0.5)) / N
      let best = sign > 0 ? -Infinity : Infinity
      for (let q = 0; q < nt; q++) {
        if (pa < bb[q * 6 + a * 2] || pa > bb[q * 6 + a * 2 + 1] || pb < bb[q * 6 + b * 2] || pb > bb[q * 6 + b * 2 + 1]) continue
        // Точка луча в проекции грани: доли вершин, по ним координата вдоль оси.
        const t = tris[q], A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3
        const bx = P[B + a] - P[A + a], by = P[B + b] - P[A + b], cx = P[C + a] - P[A + a], cy = P[C + b] - P[A + b], det = bx * cy - cx * by
        if (Math.abs(det) < 1e-12) continue
        const px = pa - P[A + a], py = pb - P[A + b], u = (px * cy - cx * py) / det, v = (bx * py - px * by) / det
        if (u < 0 || v < 0 || u + v > 1) continue
        const h = P[A + axis] + (P[B + axis] - P[A + axis]) * u + (P[C + axis] - P[A + axis]) * v
        if (sign > 0 ? h > best : h < best) best = h
      }
      if (Number.isFinite(best)) out.push(best)
    }
    return out.sort((x, y) => (sign > 0 ? x - y : y - x))
  }
  const at = (list, f) => list[Math.min(list.length - 1, Math.floor(list.length * f))]
  const xs = scan(0, 1), zf = scan(2, 1), zb = scan(2, -1), yt = scan(1, 1), yb = scan(1, -1)
  if (xs.length < 6 || zf.length < 6 || zb.length < 6 || yt.length < 6 || yb.length < 6) return null
  const x = Math.abs(at(xs, 0.7)), z1 = at(zf, 0.7), z0 = at(zb, 0.7), y1 = at(yt, 0.7), y0 = at(yb, 0.7)
  if (!(x > 0 && z1 > z0 && y1 > y0)) return null
  return { c: v3(0, (y0 + y1) / 2, (z0 + z1) / 2), r: v3(x, (y1 - y0) / 2, (z1 - z0) / 2), boxy: Math.abs(at(xs, 0.3)) / Math.abs(at(xs, 0.8)) > 0.85 }
}

// Вершина грани, ближайшая к точке: её веса ведут насадку.
function nearOf(R, tri, x, y, z) {
  let v = -1, d = Infinity
  for (let c = 0; c < 3; c++) { const i = R.T[tri + c], g = Math.hypot(R.P[i * 3] - x, R.P[i * 3 + 1] - y, R.P[i * 3 + 2] - z); if (g < d) { d = g; v = i } }
  return v
}

// Поверхность области в сторону dir от её середины: луч из середины, самая дальняя грань на нём не дальше 1,35
// размаха области (уши, свои рога, кончик крыла не уводят насадку на себя). Луч мимо (середина вне тела, дыра в
// сетке): вершина, которая дальше всех в эту сторону и ближе всех к оси луча. core: мерить от ядра области
// (насадки головы). -> { at: точка, v: вершина для весов }.
function surface(R, reg, dir, cos = 0.8, core = false) {
  const { c, r } = core ? reg.core : reg, e = 1 / Math.hypot(dir.x / r.x, dir.y / r.y, dir.z / r.z)
  // В пределе граней нет (поверхность дальше овала области: длинная морда): первая грань на луче.
  const hit = cast(R, reg, c.x, c.y, c.z, dir.x, dir.y, dir.z, e * 1.35) || cast(R, reg, c.x, c.y, c.z, dir.x, dir.y, dir.z, Infinity, true)
  if (hit) { const at = c.clone().addScaledVector(dir, hit.t); return { at, v: nearOf(R, hit.tri, at.x, at.y, at.z) } }
  let best = -1, top = -Infinity, near = -1, nd = Infinity
  for (const i of reg.list) {
    const x = R.P[i * 3] - c.x, y = R.P[i * 3 + 1] - c.y, z = R.P[i * 3 + 2] - c.z
    const len = Math.hypot(x, y, z), along = x * dir.x + y * dir.y + z * dir.z
    const gap = Math.hypot(x - dir.x * e, y - dir.y * e, z - dir.z * e)
    if (gap < nd) { nd = gap; near = i }
    if (len < 1e-6 || along / len < cos || along > e * 1.35) continue
    const score = along - 1.5 * Math.sqrt(Math.max(0, len * len - along * along))
    if (score > top) { top = score; best = i }
  }
  const v = best >= 0 ? best : near
  return v < 0 ? { at: c.clone().addScaledVector(dir, e * 0.9), v } : { at: v3(R.P[v * 3], R.P[v * 3 + 1], R.P[v * 3 + 2]), v }
}

// Край области вдоль оси: луч издалека с обратной стороны через точку (x, y, z) по d, самая дальняя грань — та
// поверхность, что смотрит по d (спина для d назад, хребет для d вверх). -> { at, v } или null (на этой прямой тела нет).
function edge(R, reg, x, y, z, d) {
  const far = (reg.r.x + reg.r.y + reg.r.z) * 6
  const hit = cast(R, reg, x - d.x * far, y - d.y * far, z - d.z * far, d.x, d.y, d.z)
  if (!hit) return null
  const at = v3(x + d.x * (hit.t - far), y + d.y * (hit.t - far), z + d.z * (hit.t - far))
  return { at, v: nearOf(R, hit.tri, at.x, at.y, at.z) }
}

// Области модели: голова (кость головы и её потомки), туловище (кости от корня до головы и кости с именем тела),
// хребет (всё, кроме головы, в полосе у оси модели: спина, шея, хвост) и всё тело. У слизи и мелких (голова и тело —
// одно) голова — вся модель. Хребет меряется по полосе граней, а не по костям: у модели из малого числа вершин
// (тираннозавр) спину ведут кости шеи, ног и хвоста, и область костей туловища выходит клочком у плеч.
export function bodyMap(R, def) {
  const head = R.bone(def.sockets && def.sockets.head)
  const under = (b, top) => { for (let i = b; i >= 0; i = R.parent[i]) if (i === top) return true; return false }
  const spine = new Set()
  for (let i = head >= 0 ? R.parent[head] : -1; i >= 0; i = R.parent[i]) spine.add(i)
  R.bones.forEach((b, i) => { if (/^(body|torso|back|hips|abdomen|chest|thorax|spine)\d*$/.test(norm(b.name)) && !(head >= 0 && under(i, head))) spine.add(i) })
  const all = new Uint8Array(R.n).fill(1), inHead = new Uint8Array(R.n), inTrunk = new Uint8Array(R.n), inRest = new Uint8Array(R.n)
  let hv = 0, tv = 0
  for (let i = 0; i < R.n; i++) {
    if (head >= 0 && under(R.dom[i], head)) { inHead[i] = 1; hv++ } else { inRest[i] = 1; if (spine.has(R.dom[i])) { inTrunk[i] = 1; tv++ } }
  }
  const whole = region(R, all, 0.03)
  // Голова без своих вершин или почти вся модель — слизь: насадки головы встают на верх всей модели.
  const blob = def.arch === 'blob' || hv < R.n * 0.04 || hv > R.n * 0.8
  const headReg = (!blob && region(R, inHead)) || whole
  const trunkReg = (!blob && tv >= Math.max(24, R.n * 0.02) && region(R, inTrunk)) || whole
  // Плотная рамка головы (для шлема): почти без отбрасывания.
  const headFull = (!blob && region(R, inHead, 0.02)) || whole
  // Ядро головы: по нему встают шлем, корона, рога, клыки и гребень.
  const core = shell(R, headReg)
  if (core) { headReg.core = headFull.core = { c: core.c, r: core.r }; headReg.boxy = headFull.boxy = core.boxy }
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < R.n; i++) { lo = Math.min(lo, R.P[i * 3 + 1]); hi = Math.max(hi, R.P[i * 3 + 1]) }
  // Полоса хребта: шире половины туловища не берём (руки и ноги в неё не попадают).
  const band = trunkReg === whole ? whole.r.x * 0.3 : trunkReg.r.x * 0.6
  const ridge = region(R, blob ? all : inRest, 0.04, band) || trunkReg
  return { head: headReg, headFull, trunk: trunkReg, ridge, whole, blob, headBone: head, height: hi - lo, upright: !blob && ridge.r.y > ridge.r.z * 1.1 }
}

// ---------- детали насадок ----------

const quat = new THREE.Quaternion(), eul = new THREE.Euler(), mat = new THREE.Matrix4(), ax = new THREE.Vector3(), az = new THREE.Vector3()
// Поворот детали: её ось +y смотрит по dir; side — куда смотрит её ось x (для плоских деталей), иначе как выйдет.
function turn(dir, side) {
  if (side) {
    az.crossVectors(side, dir)
    if (az.lengthSq() < 1e-8) return turn(dir)
    az.normalize()
    ax.crossVectors(dir, az).normalize()
    quat.setFromRotationMatrix(mat.makeBasis(ax, dir, az))
  } else quat.setFromUnitVectors(Y, dir)
  eul.setFromQuaternion(quat, 'XYZ')
  return [eul.x, eul.y, eul.z]
}
// Конус длиной len от точки base по dir, утоплен основанием на sink своей длины.
const spike = (color, base, dir, len, rad, sink = 0.22, side, flat) => ({
  shape: 'cone', color, glow: 0, s: [rad, len / 2, flat || rad], r: turn(dir, side),
  p: base.clone().addScaledVector(dir, len * (0.5 - sink)).toArray(),
})

// Перепонка крыла: плоская деталь с вырезами по заднему краю (как у летучей мыши). Корень в начале, размах по +x
// (side = 1) или по -x, верх по +y, толщина по z; размеры в долях размаха. Одна геометрия на сторону.
const wingCache = new Map()
function wingGeo(side) {
  let g = wingCache.get(side)
  if (g) return g
  const pts = [[0, 0.1], [0.3, 0.58], [1, 0.8], [0.8, 0.3], [0.6, 0.4], [0.5, -0.02], [0.3, 0.14], [0, -0.14]]
  const shape = new THREE.Shape()
  // Зеркальная сторона обходится в обратном порядке: грани остаются лицом наружу.
  const list = side > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse()
  list.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
  g.translate(0, 0, -0.5)
  wingCache.set(side, g)
  return g
}

// Привязка насадки { k: сетка, sk: [кость x4, вес x4] }: как у вершины, у которой она стоит. Насадка ходит как эта точка тела, даже
// когда её ведут несколько костей сразу (слизь сжимается и тянется: за одной костью насадка уезжала с места).
// Вершина на потомке головы (ухо) — сама голова: ухо не должно качать рог. Вершины нет — кость fallback.
function skinAt(R, map, v, fallback) {
  if (v < 0) return fallback >= 0 ? R.rigid(fallback) : null
  if (map.headBone >= 0) for (let i = R.parent[R.dom[v]]; i >= 0; i = R.parent[i]) if (i === map.headBone) return R.rigid(map.headBone)
  return R.skin(v)
}

// Мерка головы для рогов, клыков и гребня: средний поперечник, но не больше 0,45 роста модели.
const headSize = (map) => Math.min((map.head.core.r.x + map.head.core.r.y + map.head.core.r.z) * (2 / 3), map.height * 0.45)

// Насадки: имя -> детали по точкам крепления. ctx: { R, map, def, main, second }; o: { color, size }.
// -> [{ skin, slot, pieces }]
const BUILD = {
  horns({ R, map }, o) {
    const hs = headSize(map) * o.size, out = []
    for (const s of [1, -1]) {
      const a = surface(R, map.head, dirOf(s * 0.62, 0.78, 0), 0.8, true), grow = dirOf(s * 0.45, 0.86, -0.22)
      out.push({ skin: skinAt(R, map, a.v, map.headBone), slot: SLOT_PART, pieces: [spike(o.color || IVORY, a.at, grow, hs * 0.62, hs * 0.13, 0.28)] })
    }
    return out
  },
  horn({ R, map }, o) {
    const hs = headSize(map) * o.size
    const a = surface(R, map.head, dirOf(0, 0.55, 0.83), 0.8, true)
    return [{ skin: skinAt(R, map, a.v, map.headBone), slot: SLOT_PART, pieces: [spike(o.color || IVORY, a.at, dirOf(0, 0.62, 0.78), hs * 0.78, hs * 0.12, 0.25)] }]
  },
  tusks({ R, map }, o) {
    const hs = headSize(map) * o.size, out = []
    for (const s of [1, -1]) {
      const a = surface(R, map.head, dirOf(s * 0.45, -0.5, 0.74), 0.8, true)
      out.push({ skin: skinAt(R, map, a.v, map.headBone), slot: SLOT_PART, pieces: [spike(o.color || IVORY, a.at, dirOf(s * 0.32, 0.38, 0.87), hs * 0.42, hs * 0.075, 0.3)] })
    }
    return out
  },
  crest({ R, map, second }, o) {
    const hs = headSize(map) * o.size, out = [], X = v3(1, 0, 0)
    const steps = [[38, 0.46], [8, 0.64], [-24, 0.58], [-56, 0.44]]
    for (const [deg, len] of steps) {
      const t = (deg * Math.PI) / 180, d = dirOf(0, Math.cos(t), Math.sin(t)), a = surface(R, map.head, d, 0.86, true)
      out.push({ skin: skinAt(R, map, a.v, map.headBone), slot: o.color || !second ? SLOT_PART : SLOT_SECOND, pieces: [spike(o.color || second || CREST, a.at, d, hs * len, hs * 0.06, 0.3, X, hs * 0.2)] })
    }
    return out
  },
  crown({ R, map }, o) {
    const head = { ...map.head, ...map.head.core }, rad = Math.min(head.r.x, head.r.z) * 0.92 * o.size, col = o.color || GOLD
    // Обод лежит на голове: высота поверхности под ободом (лучи сверху в шести точках обода), не выше 1,3 размаха
    // головы (хохол, плюмаж, уши). У круглой головы поверхность под ободом ниже макушки, у кубика — сама макушка.
    const ys = []
    let hold = -1
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2, e = edge(R, head, head.c.x + Math.sin(t) * rad * 0.85, head.c.y, head.c.z + Math.cos(t) * rad * 0.85, Y)
      if (e && e.at.y <= head.c.y + head.r.y * 1.3) { ys.push(e.at.y); hold = e.v }
    }
    ys.sort((a, b) => a - b)
    const y = ys.length ? ys[ys.length >> 1] : head.c.y + head.r.y, bh = rad * 0.55
    // Обруч (сплошной: макушка внутри него) и шесть зубцов по ободу, на углах обруча.
    const pieces = [{ shape: 'cyl', color: col, glow: 0, s: [rad, bh / 2, rad], r: [0, 0, 0], p: [head.c.x, y + bh * 0.25, head.c.z] }]
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2, base = v3(head.c.x + Math.sin(t) * rad * 0.82, y + bh * 0.7, head.c.z + Math.cos(t) * rad * 0.82)
      pieces.push(spike(col, base, dirOf(Math.sin(t) * 0.18, 1, Math.cos(t) * 0.18), rad * 0.85, rad * 0.26, 0.12))
    }
    return [{ skin: skinAt(R, map, hold, map.headBone >= 0 ? map.headBone : R.dom[head.list[0]]), slot: SLOT_PART, pieces }]
  },
  helmet({ R, map }, o) {
    const boxy = map.head.boxy, f = { ...(boxy ? map.head.core : map.headFull.core), boxy }, col = o.color || STEEL, k = (boxy ? 1.12 : 1.28) * o.size, top = surface(R, map.head, Y, 0.9, true)
    // Шлем закрывает голову от середины до макушки с запасом; макушка — поверхность без своих рогов, ушей и плюмажа.
    const base = f.c.y + f.r.y * 0.1, h = Math.max(f.r.y * 0.5, Math.min(top.at.y, f.c.y + f.r.y * 1.25) - base) * 1.18
    const wx = f.r.x * k, wz = f.r.z * k, pieces = []
    if (f.boxy) {
      // Голова кубиком: шлем коробкой (купол на кубе оставлял углы головы снаружи и читался плоской шапкой).
      pieces.push({ shape: 'box', color: col, glow: 0, s: [wx, h / 2, wz], r: [0, 0, 0], p: [f.c.x, base + h / 2, f.c.z] })
      pieces.push({ shape: 'box', color: col, glow: 0, s: [wx * 1.08, f.r.y * 0.07, wz * 1.08], r: [0, 0, 0], p: [f.c.x, base, f.c.z] })
    } else {
      pieces.push({ shape: 'dome', color: col, glow: 0, s: [wx * 1.07, h, wz * 1.07], r: [0, 0, 0], p: [f.c.x, base, f.c.z] })
      pieces.push({ shape: 'cyl', color: col, glow: 0, s: [wx * 1.15, f.r.y * 0.07, wz * 1.15], r: [0, 0, 0], p: [f.c.x, base, f.c.z] })
    }
    // Гребень по макушке спереди назад и наносник: по ним шлем читается шлемом, а не шапкой. У слизи (голова —
    // всё тело, глаз посередине) наносника нет.
    pieces.push({ shape: 'box', color: col, glow: 0, s: [wx * 0.1, h * 0.14, wz * 0.82], r: [0, 0, 0], p: [f.c.x, base + h * (f.boxy ? 1.04 : 0.98), f.c.z] })
    if (!map.blob) {
      pieces.push({ shape: 'box', color: col, glow: 0, s: [wx * 0.13, f.r.y * 0.3, wz * 0.07], r: [0, 0, 0], p: [f.c.x, base - f.r.y * 0.24, f.c.z + wz * (f.boxy ? 1.02 : 0.98)] })
    }
    return [{ skin: skinAt(R, map, top.v, map.headBone), slot: SLOT_PART, pieces }]
  },
  spikes({ R, map }, o) {
    const t = map.ridge, out = [], N = 5, col = o.color || IVORY, back = v3(0, 0, -1)
    // Стоячее тело: шипы по туловищу (кости хребта), а не по всей полосе до колен; нет своего туловища — верх полосы.
    const own = map.trunk !== map.whole, hi = own ? map.trunk.c.y + map.trunk.r.y * 0.95 : t.c.y + t.r.y * 0.85, lo = own ? map.trunk.c.y - map.trunk.r.y * 0.95 : t.c.y - t.r.y * 0.1
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), big = 0.55 + 0.45 * Math.sin(Math.PI * (0.15 + u * 0.7))
      if (map.upright) {
        // Вдоль спины сверху вниз: точка на спине на этой высоте.
        const e = edge(R, t, t.c.x, hi - (hi - lo) * u, t.c.z, back)
        if (!e) continue
        const len = map.height * 0.26 * big * o.size
        out.push({ skin: skinAt(R, map, e.v, -1), slot: SLOT_PART, pieces: [spike(col, e.at, dirOf(0, 0.35, -1), len, len * 0.26, 0.25)] })
      } else {
        // Вдоль хребта от шеи к хвосту: точка на спине в этом срезе.
        const e = edge(R, t, t.c.x, t.c.y, t.c.z + t.r.z * (0.8 - u * 1.6), Y)
        if (!e) continue
        const len = map.height * 0.22 * big * o.size
        out.push({ skin: skinAt(R, map, e.v, -1), slot: SLOT_PART, pieces: [spike(col, e.at, dirOf(0, 1, -0.3), len, len * 0.26, 0.25)] })
      }
    }
    return out
  },
  armor({ R, map }, o) {
    const t = map.trunk, out = [], col = o.color || STEEL, k = o.size
    if (map.upright) {
      // Наплечники на углах туловища и нагрудник (пластина со скруглёнными краями).
      const rp = Math.min(t.r.x * 0.62, t.r.y * 0.62, map.height * 0.11) * k
      for (const s of [1, -1]) {
        const a = surface(R, t, dirOf(s * 0.8, 0.6, 0), 0.75)
        out.push({ skin: skinAt(R, map, a.v, R.dom[t.list[0]]), slot: SLOT_PART, pieces: [{ shape: t.boxy ? 'box' : 'dome', color: col, glow: 0, s: t.boxy ? [rp * 1.1, rp * 0.6, rp * 1.25] : [rp * 1.15, rp * 0.95, rp * 1.15], r: [0, 0, s * -0.35], p: [a.at.x, a.at.y - rp * (t.boxy ? 0.1 : 0.35), a.at.z] }] })
      }
      const c = surface(R, t, dirOf(0, 0.2, 0.98), 0.75), thick = Math.min(t.r.x * 0.3, t.r.z * 0.3, map.height * 0.05) * k, cw = Math.min(t.r.x * 0.86, map.height * 0.2) * k, ch = Math.min(t.r.y * 0.62, map.height * 0.16) * k
      out.push({ skin: skinAt(R, map, c.v, R.dom[t.list[0]]), slot: SLOT_PART, pieces: [{ shape: 'box', color: col, glow: 0, s: [cw, ch, thick], r: [0, 0, 0], p: [t.c.x, c.at.y, c.at.z - thick * 0.35] }] })
    } else {
      // Пластины вдоль спины внахлёст: по хребту, шириной с тело в этом срезе.
      const g = map.ridge, body = map.blob ? map.whole : t
      for (const u of [0.25, 0.5, 0.75]) {
        const e = edge(R, g, g.c.x, g.c.y, g.c.z + g.r.z * (0.75 - u * 1.5), Y)
        if (!e) continue
        const h = map.height * 0.16 * k, wide = Math.min(Math.max(body.r.x, map.height * 0.12), map.height * 0.3) * 1.05 * k, long = Math.min(g.r.z * 0.34, map.height * 0.3) * k
        out.push({ skin: skinAt(R, map, e.v, -1), slot: SLOT_PART, pieces: [{ shape: 'dome', color: col, glow: 0, s: [wide, h, long], r: [0, 0, 0], p: [g.c.x, e.at.y - h * 0.7, e.at.z] }] })
      }
    }
    return out
  },
  wings({ R, map, def, main }, o) {
    // У модели свои крылья: вторые не нужны.
    if (def.sockets && (def.sockets.wingR || def.sockets.wingL)) return []
    const t = map.trunk, out = [], col = o.color || main, slot = o.color ? SLOT_PART : SLOT_MAIN
    const span = map.height * (map.upright ? 0.5 : 0.7) * o.size
    for (const s of [1, -1]) {
      let at, skin
      if (map.upright) { const a = surface(R, t, dirOf(s * 0.4, 0.5, -0.77), 0.7); at = a.at; skin = skinAt(R, map, a.v, R.dom[t.list[0]]) }
      else {
        const e = edge(R, map.ridge, t.c.x, t.c.y, t.c.z + t.r.z * 0.25, Y)
        if (!e) continue
        at = v3(t.c.x + s * t.r.x * 0.35, e.at.y, e.at.z); skin = skinAt(R, map, e.v, -1)
      }
      // Перепонка лицом назад и вперёд, отведена назад: крыло видно со спины и с лица, а не ребром. Корень утоплен в спину.
      out.push({ skin, slot, dark: 0.6, pieces: [{ shape: wingGeo(s), color: col, glow: 0, s: [span, span, span * 0.03], r: [0.12, s * 0.42, 0], p: [at.x - s * span * 0.06, at.y - span * 0.08, at.z + span * 0.04] }] })
    }
    return out
  },
  tail({ R, map, def, main }, o) {
    // У модели свой хвост: второй не нужен.
    if (def.sockets && def.sockets.tail) return []
    const t = map.trunk, col = o.color || main, slot = o.color ? SLOT_PART : SLOT_MAIN
    const a = map.upright ? surface(R, t, dirOf(0, -0.62, -0.78), 0.7) : surface(R, t, dirOf(0, 0.05, -1), 0.7)
    const rad = Math.min(t.r.x * 0.5, t.r.z * 0.5, map.height * 0.08) * o.size, len = Math.min(map.upright ? t.r.y * 2.3 : t.r.z * 1.3, map.height * 0.5) * o.size
    const d1 = dirOf(0, -0.3, -1), d2 = dirOf(0, 0.45, -1), knee = a.at.clone().addScaledVector(d1, len * 0.62)
    const pieces = [
      spike(col, a.at, d1, len, rad, 0.2),
      { shape: 'ball', color: col, glow: 0, s: [rad * 0.52, rad * 0.52, rad * 0.52], r: [0, 0, 0], p: knee.toArray() },
      spike(col, knee, d2, len * 0.62, rad * 0.5, 0.12),
    ]
    return [{ skin: skinAt(R, map, a.v, R.dom[t.list[0]]), slot, pieces }]
  },
}

// Главный цвет места модели '#hex' (самый частый у вершин с меткой).
function slotColor(geo, want) {
  const col = geo.attributes.color, slot = geo.attributes._slot
  if (!col || !slot) return null
  const count = new Map(), c = new THREE.Color()
  let best = null, top = 0
  for (let i = 0; i < col.count; i++) {
    if (slot.getX(i) !== want) continue
    const h = '#' + c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHexString(), k = (count.get(h) || 0) + 1
    count.set(h, k)
    if (k > top) { top = k; best = h }
  }
  return best
}

// Детали насадок вида: [{ skin: { k, sk }, slot, geo }] — геометрии в осях модели в позе покоя; k — сетка, в которую
// насадка вклеится. look: { geo } стиля набора.
export function ownParts(R, def, add, look) {
  const src = R.per.reduce((a, m) => (m.geo.attributes.position.count > a.attributes.position.count ? m.geo : a), R.per[0].geo)
  const map = bodyMap(R, def), main = slotColor(src, SLOT_MAIN) || '#8a8a8a', second = slotColor(src, SLOT_SECOND)
  // Склейка деталей набора выбирает число граней по размеру детали в метрах сцены, а модели лежат в своих единицах
  // (робот ростом 0,7, тираннозавр 15): детали собираются в мерке «рост 1,7» и возвращаются в единицы модели.
  const unit = Math.max(1e-4, map.height / 1.7), out = []
  for (const it of add || []) {
    const build = BUILD[it.part]
    if (!build) continue
    for (const gr of build({ R, map, def, main, second }, { color: it.color, size: it.size || 1 })) {
      if (!gr.skin || !gr.pieces.length) continue
      const pieces = gr.pieces.map((pc) => ({ ...pc, s: pc.s.map((v) => v / unit), p: pc.p.map((v) => v / unit) }))
      const geo = merge(pieces, { geo: look && look.geo ? look.geo : 'smooth', ao: 0.18 }).scale(unit, unit, unit)
      // Перепонка крыла темнее тела: цвет тела в вершинах, перекраска держит это отношение.
      if (gr.dark) { const c = geo.attributes.color; for (let i = 0; i < c.count * 3; i++) c.array[i] *= gr.dark }
      out.push({ skin: gr.skin, slot: gr.slot, geo })
    }
  }
  return out
}

// Геометрия сетки k со вклеенными насадками и свечением глаз (исходная геометрия общая у копий и не меняется).
// parts — насадки этой сетки из ownParts, eyes — светятся ли вершины с меткой глаз. Нечего вклеивать и глаз в сетке
// нет: null. Атрибуты — свои массивы в том же сжатом виде, что у исходной (нормали, цвета и веса в байтах:
// KHR_mesh_quantization), вершина остаётся лёгкой для видеокарты. Положение — числа с точкой: насадка выходит за
// пределы сжатых целых тела.
export function ownShape(k, R, parts, eyes) {
  const src = R.per[k].geo, M = R.per[k].M, tag = src.attributes._slot
  let lit = false
  if (eyes && tag) for (let i = 0; i < tag.count && !lit; i++) lit = tag.getX(i) === SLOT_EYE
  if (!parts.length && !lit) return null
  let extra = 0, extraIdx = 0
  for (const p of parts) { extra += p.geo.attributes.position.count; extraIdx += p.geo.index.count }
  const n0 = src.attributes.position.count, n = n0 + extra
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(src.attributes)) {
    const size = a.itemSize, from = a.isInterleavedBufferAttribute ? a.data.array : a.array
    // Нормали обводки набор считает числами с точкой: в байты, как нормали файла.
    const packed = name === 'onrm' && from instanceof Float32Array, keep = name !== 'position' && !(from instanceof Float32Array)
    const b = new THREE.BufferAttribute(new (packed ? Int8Array : keep ? from.constructor : Float32Array)(n * size), size, packed || (keep && a.normalized))
    for (let i = 0; i < n0; i++) for (let k = 0; k < size; k++) b.setComponent(i, k, a.getComponent(i, k))
    out.setAttribute(name, b)
  }
  const glow = new Uint8Array(n), slot = out.attributes._slot
  if (eyes && slot) for (let i = 0; i < n0; i++) if (slot.array[i] === SLOT_EYE) glow[i] = 255
  out.setAttribute('glow', new THREE.BufferAttribute(glow, 1, true))
  // Байтовые веса: сумма весов вершины насадки ровно 255 (шейдер веса не нормирует).
  const W = out.attributes.skinWeight, bytes = W.normalized && W.array instanceof Uint8Array
  const whole = (w) => { const q = w.map((x) => Math.round(x * 255)); let top = 0; for (let c = 1; c < 4; c++) if (q[c] > q[top]) top = c; q[top] += 255 - (q[0] + q[1] + q[2] + q[3]); return q }
  const A = out.attributes, rest = new THREE.Matrix4(), back = new THREE.Matrix4(), nm = new THREE.Matrix3(), p = new THREE.Vector3(), q = new THREE.Vector3()
  const srcIdx = src.index, i0 = srcIdx ? srcIdx.count : n0
  const idx = n > 65535 ? new Uint32Array(i0 + extraIdx) : new Uint16Array(i0 + extraIdx)
  for (let i = 0; i < i0; i++) idx[i] = srcIdx ? srcIdx.getX(i) : i
  let vo = n0, io = i0
  for (const part of parts) {
    const g = part.geo, cnt = g.attributes.position.count
    // Из осей модели в оси геометрии через кости точки крепления (смесь их матриц по весам): в покое вершина
    // встаёт туда, где её собрали, дальше ходит за этими костями, как сама точка тела.
    const sk = part.skin.sk, re = rest.elements, wq = bytes ? whole(sk.slice(4)) : null, w = wq ? wq.map((x) => x / 255) : sk.slice(4)
    re.fill(0)
    for (let j = 0; j < 4; j++) if (w[j] > 0) { const e = M[sk[j]].elements; for (let c = 0; c < 16; c++) re[c] += e[c] * w[j] }
    back.copy(rest).invert()
    nm.setFromMatrix4(rest).transpose()
    for (let i = 0; i < cnt; i++) {
      const v = vo + i
      p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(back)
      A.position.setXYZ(v, p.x, p.y, p.z)
      q.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize()
      if (A.normal) A.normal.setXYZ(v, q.x, q.y, q.z)
      if (A.onrm) { q.fromBufferAttribute(g.attributes.onrm, i).applyMatrix3(nm).normalize(); A.onrm.setXYZ(v, q.x, q.y, q.z) }
      if (A.color) A.color.setXYZ(v, g.attributes.color.getX(i), g.attributes.color.getY(i), g.attributes.color.getZ(i))
      if (slot) slot.array[v] = part.slot
      A.skinIndex.setXYZW(v, sk[0], sk[1], sk[2], sk[3])
      if (wq) W.array.set(wq, v * 4); else W.setXYZW(v, w[0], w[1], w[2], w[3])
      glow[v] = g.attributes.glow ? Math.round((g.attributes.glow.getX(i) || 0) * 255) : 0
    }
    const gi = g.index.array
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo
    vo += cnt; io += gi.length
    g.dispose()
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  if (src.groups.length) {
    for (const gr of src.groups) out.addGroup(gr.start, gr.count, gr.materialIndex)
    if (extraIdx) out.addGroup(i0, extraIdx, src.groups[0].materialIndex)
  }
  out.boundingBox = src.boundingBox; out.boundingSphere = src.boundingSphere
  return out
}

// Правка цветов вершин после перекраски (tintedColors): поворот оттенка вида (hue: вся модель, кроме мест,
// перекрашенных цветом темы, глаз и насадок своего цвета), тон особи (light, tone: главное и второе место),
// цвет глаз, цвет кожи (skin: вершины с меткой кожи; тон особи меняет её яркость). arr — цвета по три на вершину,
// правится на месте.
export function retone(arr, slot, o) {
  const mh = o.hue ? hueMatrix(o.hue) : null, mt = o.tone ? hueMatrix(o.tone) : null, light = o.light > 0 ? o.light : 1
  const eye = o.eyes ? new THREE.Color(o.eyes) : null, skin = o.skin ? new THREE.Color(o.skin) : null
  const rot = (m, i) => {
    const r = arr[i], g = arr[i + 1], b = arr[i + 2]
    arr[i] = Math.min(1, Math.max(0, m[0] * r + m[1] * g + m[2] * b)); arr[i + 1] = Math.min(1, Math.max(0, m[3] * r + m[4] * g + m[5] * b)); arr[i + 2] = Math.min(1, Math.max(0, m[6] * r + m[7] * g + m[8] * b))
  }
  for (let v = 0, n = slot.count; v < n; v++) {
    const s = slot.getX(v), i = v * 3
    if (s === SLOT_EYE) { if (eye) { arr[i] = eye.r; arr[i + 1] = eye.g; arr[i + 2] = eye.b } continue }
    if (s === SLOT_PART) continue
    if (s === SLOT_SKIN) {
      if (skin) { arr[i] = skin.r; arr[i + 1] = skin.g; arr[i + 2] = skin.b } else if (mh) rot(mh, i)
      if (light !== 1) { arr[i] = Math.min(1, arr[i] * light); arr[i + 1] = Math.min(1, arr[i + 1] * light); arr[i + 2] = Math.min(1, arr[i + 2] * light) }
      continue
    }
    const body = s === SLOT_MAIN || s === SLOT_SECOND
    if (mh && !((s === SLOT_MAIN && o.c1) || (s === SLOT_SECOND && o.c2))) rot(mh, i)
    if (!body) continue
    if (mt) rot(mt, i)
    if (light !== 1) { arr[i] = Math.min(1, arr[i] * light); arr[i + 1] = Math.min(1, arr[i + 1] * light); arr[i + 2] = Math.min(1, arr[i + 2] * light) }
  }
  return arr
}

// ---------- пропорции ----------

// Кости пропорций модели: bones — кости скелета, def — запись бестиария, scale — { head, body, arms, legs }.
// -> [{ bone, f: Vector3 }] — множители масштаба кости.
export function boneFactors(bones, def, scale) {
  const fx = new Map(), by = (name) => (name ? bones.find((b) => norm(b.name) === norm(name)) : null) || null
  const mul = (b, x, y, z) => { if (!b) return; const f = fx.get(b) || v3(1, 1, 1); f.x *= x; f.y *= y; f.z *= z; fx.set(b, f) }
  const S = def.sockets || {}, head = by(S.head)
  const spine = new Set()
  for (let b = head && head.parent; b && b.isBone; b = b.parent) spine.add(b)
  if (scale.head) mul(head, scale.head, scale.head, scale.head)
  if (scale.body) {
    // Туловище крупнее, а то, что на нём растёт (шея, плечи), остаётся своего размера и разъезжается шире.
    const t = by(S.back), k = scale.body
    mul(t, k, k, k)
    if (t) for (const c of t.children) if (c.isBone) mul(c, 1 / k, 1 / k, 1 / k)
  }
  if (scale.arms) {
    // Рука от плеча: вверх от кисти до кости, растущей из хребта. У летуна без рук — крылья.
    const k = scale.arms, hands = [by(S.handR), by(S.handL)].filter(Boolean)
    const tips = hands.length ? hands : [by(S.wingR), by(S.wingL)].filter(Boolean)
    for (let b of tips) {
      while (b.parent && b.parent.isBone && !spine.has(b.parent) && b.parent !== by(S.back)) b = b.parent
      if (b.parent && b.parent.isBone) mul(b, k, k, k)
    }
  }
  if (scale.legs) {
    // Ноги толще или тоньше, длина прежняя: у многих моделей стопа ведётся отдельной костью от корня, и нога
    // другой длины оторвалась бы от стопы. Ось кости — куда смотрит её дочерняя кость.
    const k = scale.legs, leg = (b) => /leg|thigh|calf|shin/.test(norm(b.name)) && !/foot|feet|pole|target|toe|ik|end$/.test(norm(b.name))
    for (const b of bones) {
      if (!leg(b) || (b.parent && b.parent.isBone && leg(b.parent))) continue
      const kid = b.children.find((c) => c.isBone), p = kid ? kid.position : null
      const along = !p ? 1 : Math.abs(p.x) > Math.abs(p.y) && Math.abs(p.x) > Math.abs(p.z) ? 0 : Math.abs(p.z) > Math.abs(p.y) ? 2 : 1
      mul(b, along === 0 ? 1 : k, along === 1 ? 1 : k, along === 2 ? 1 : k)
    }
  }
  return [...fx].map(([bone, f]) => ({ bone, f }))
}

// Пропорции на копии модели: g — объект L.gltf (mixer, rig, model). Клип каждый шаг пишет масштаб кости заново
// (или не пишет совсем, если он не менялся), поэтому перед шагом кость получает прежнее значение клипа, после —
// оно же на множитель. Кости пересчитываются один раз, как и без пропорций. -> число костей с множителем.
export function ownBones(g, def, scale) {
  if (!g || !g.mixer || !scale) return 0
  const root = g.rig ? g.rig.root : g.model, bones = []
  root.traverse((n) => { if (n.isBone) bones.push(n) })
  const list = boneFactors(bones, def, scale).map((x) => ({ ...x, raw: x.bone.scale.clone() }))
  if (!list.length) return 0
  const mixer = g.mixer, step = mixer.update.bind(mixer)
  mixer.update = (dt) => {
    for (const x of list) x.bone.scale.copy(x.raw)
    const r = step(dt)
    for (const x of list) { x.raw.copy(x.bone.scale); x.bone.scale.multiply(x.f) }
    return r
  }
  for (const x of list) x.bone.scale.multiply(x.f)
  if (g.rig) g.rig.update()
  return list.length
}
