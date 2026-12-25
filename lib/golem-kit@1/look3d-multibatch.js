/*
 * look3d-multibatch.js: разные модели одной отрисовкой и упрощение вдали (BatchedMesh из three 0.170, без пакетов).
 *
 * InstancedMesh (look3d-batch.js, genre-builder-batch.js) рисует одним вызовом только одинаковые сетки. Здесь пачка —
 * все сетки одного материала: дома разных видов, участки мира, постройки. У каждой копии своя матрица, видимость и
 * (по желанию) цвет. Вне кадра копия не рисуется: отсечение своё, раз за кадр, с запасом на тень (у three оно на каждый
 * проход и с заливкой таблицы копий в видеокарту, на телефоне это дороже сэкономленных вызовов). Сдвинутая копия
 * заливает матрицы своей пачки заново, поэтому класть сюда лучше то, что стоит на месте. Вдали копия берёт упрощённую
 * сетку (до двух ступеней, вершины склеиваются по клеткам, считается здесь же понемногу за кадр), ступень по ошибке
 * на экране: чем дальше и мельче, тем грубее; на low грубее ближе.
 *
 *   const MB = multiBatchOf(L)            // одна на сцену L (null: ?gmb=0 в адресе или three без BatchedMesh)
 *   MB.add(mesh)                          // true: копия в пачке своего материала, mesh.visible = false
 *   MB.add(mesh, { lod: false })          // без упрощения
 *   MB.add(mesh, { material, key, color }) // свой общий материал пачки (ключ), цвет копии — живой THREE.Color
 *   MB.remove(mesh)                       // назад в обычную отрисовку
 *   batchTree(MB, group)                  // все сетки ветки (склейка L.parts.mesh с обводкой)
 *   MB.calls / MB.size / MB.stats()       // пачек, копий; { groups, copies, lone, lod: [n0, n1, n2], pending }
 *   MB.pause(true)                        // сравнение в той же сцене: сетки рисуются сами; pause(false) — снова пачкой
 *
 * Источник остаётся в сцене невидимым: место, родитель, лучи, столкновения, свой код игры работают как раньше. Пачка
 * сама перед каждой отрисовкой (scene.onBeforeRender) берёт его мировую матрицу и видимость родителей (в видеокарту
 * только при изменении); ушёл из сцены — копия прячется, через минуту вне сцены сетка возвращается в обычную
 * отрисовку. Сменил материал или сетку (одёжка реализма) — копия переезжает в свою пачку. Звать каждый кадр ничего
 * не нужно. Своя видимость самой сетки после add — через родителя или MB.remove.
 * Не идут в пачку: SkinnedMesh, InstancedMesh, BatchedMesh, массив материалов, морфы, обводка-оболочка с прозрачностью.
 */

export const MB_TIERS = { high: { tol: 0.006, budget: 90000 }, mid: { tol: 0.009, budget: 60000 }, low: { tol: 0.014, budget: 30000 } }
// Клетка упрощения ступени в долях радиуса сетки; ступень остаётся, если треугольников не больше 65 % прежней.
export const LOD_STEPS = [0.04, 0.1]
const KEEP = 0.65, MIN_TRIS = 240, PARK = 600

export const multiBatchOn = () => {
  try { return !/[?&]gmb=0(&|$)/.test(String((globalThis.location && globalThis.location.search) || '')) } catch (_) { return true }
}

export function batchable(m) {
  if (!m || !m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.isBatchedMesh || !m.geometry || !m.material) return false
  if (Array.isArray(m.material) || m.userData.noBatch) return false
  const g = m.geometry
  if (!g.attributes || !g.attributes.position || (g.morphAttributes && Object.keys(g.morphAttributes).length)) return false
  return true
}

// Подпись набора атрибутов: в одну пачку идут сетки с одинаковыми атрибутами.
export const geoSig = (g) => Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join(',')

// Копия сетки с индексом и атрибутами Float32 без нормирования (сжатые Int16 и Uint8 раскрываются): пачка требует
// одинаковых типов у всех сеток.
export function plainGeometry(THREE, geo) {
  const out = new THREE.BufferGeometry()
  const get = ['getX', 'getY', 'getZ', 'getW']
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], n = a.count, k = a.itemSize, arr = new Float32Array(n * k)
    for (let j = 0; j < k; j++) { const f = a[get[j]]; for (let i = 0; i < n; i++) arr[i * k + j] = f.call(a, i) }
    out.setAttribute(name, new THREE.BufferAttribute(arr, k))
  }
  const n = geo.attributes.position.count, src = geo.index
  const idx = new Uint32Array(src ? src.count : n)
  if (src) for (let i = 0; i < idx.length; i++) idx[i] = src.getX(i)
  else for (let i = 0; i < n; i++) idx[i] = i
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingSphere()
  return out
}

// Упрощение склейкой вершин по клеткам (cell — размер клетки в единицах сетки). Место вершины — среднее всех вершин
// клетки (у соседних граней одно, без щелей); остальное (нормаль, цвет, uv) от первой вершины своей «корзины»: грани
// разного цвета, стороны и куска текстуры не смешиваются. Треугольник, у которого две вершины в одной клетке, уходит.
// -> индексированная Float32-сетка тех же атрибутов или null (ничего не осталось).
export function simplifyGeometry(THREE, geo, cell) {
  const P = geo.attributes.position.array, n = geo.attributes.position.count
  const N = geo.attributes.normal && geo.attributes.normal.array, C = geo.attributes.color && geo.attributes.color.array, U = geo.attributes.uv && geo.attributes.uv.array
  const cs = geo.attributes.color ? geo.attributes.color.itemSize : 3
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; if (x > x1) x1 = x; if (y > y1) y1 = y }
  const inv = 1 / cell, nx = Math.floor((x1 - x0) * inv) + 2, ny = Math.floor((y1 - y0) * inv) + 2
  const cellOf = new Int32Array(n), slot = new Map(), sums = []
  for (let i = 0; i < n; i++) {
    const c = Math.floor((P[i * 3] - x0) * inv) + nx * (Math.floor((P[i * 3 + 1] - y0) * inv) + ny * Math.floor((P[i * 3 + 2] - z0) * inv))
    let s = slot.get(c)
    if (s === undefined) { s = sums.length / 4; slot.set(c, s); sums.push(0, 0, 0, 0) }
    sums[s * 4] += P[i * 3]; sums[s * 4 + 1] += P[i * 3 + 1]; sums[s * 4 + 2] += P[i * 3 + 2]; sums[s * 4 + 3]++
    cellOf[i] = s
  }
  // Корзина: клетка + сторона (нормаль по 0,5) + цвет (8 ступеней) + кусок текстуры (1/16).
  const q = (v, k) => Math.max(0, Math.min(k - 1, Math.floor(v * k)))
  const bucket = (i) => {
    let b = 0
    if (N) b = (Math.round(N[i * 3] * 2) + 2) * 25 + (Math.round(N[i * 3 + 1] * 2) + 2) * 5 + (Math.round(N[i * 3 + 2] * 2) + 2)
    if (C) b = b * 512 + q(C[i * cs], 8) * 64 + q(C[i * cs + 1], 8) * 8 + q(C[i * cs + 2], 8)
    if (U) b = b * 65536 + (Math.floor(U[i * 2] * 16) & 255) * 256 + (Math.floor(U[i * 2 + 1] * 16) & 255)
    return b
  }
  const SPAN = N ? (C ? (U ? 125 * 512 * 65536 : 125 * 512) : U ? 125 * 65536 : 125) : C ? (U ? 512 * 65536 : 512) : U ? 65536 : 1
  const vid = new Map(), first = []
  const remap = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const k = cellOf[i] * SPAN + bucket(i)
    let v = vid.get(k)
    if (v === undefined) { v = first.length; vid.set(k, v); first.push(i) }
    remap[i] = v
  }
  const I = geo.index.array, tri = []
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2]
    if (cellOf[a] === cellOf[b] || cellOf[b] === cellOf[c] || cellOf[a] === cellOf[c]) continue
    tri.push(remap[a], remap[b], remap[c])
  }
  if (!tri.length) return null
  const out = new THREE.BufferGeometry(), m = first.length
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], k = a.itemSize, src = a.array, arr = new Float32Array(m * k)
    for (let v = 0; v < m; v++) { const i = first[v]; for (let j = 0; j < k; j++) arr[v * k + j] = src[i * k + j] }
    if (name === 'position') for (let v = 0; v < m; v++) { const s = cellOf[first[v]] * 4, w = sums[s + 3]; arr[v * 3] = sums[s] / w; arr[v * 3 + 1] = sums[s + 1] / w; arr[v * 3 + 2] = sums[s + 2] / w }
    out.setAttribute(name, new THREE.BufferAttribute(arr, k))
  }
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(tri), 1))
  out.computeBoundingSphere()
  return out
}

// Ступени упрощения: [{ geo, err }] — сама сетка (err 0) и упрощённые, каждая заметно легче прежней.
export function lodChain(THREE, plain, steps = LOD_STEPS) {
  const out = [{ geo: plain, err: 0, tris: plain.index.count / 3 }]
  const r = plain.boundingSphere ? plain.boundingSphere.radius : 1
  if (out[0].tris < MIN_TRIS || !(r > 0)) return out
  for (const s of steps) {
    const g = simplifyGeometry(THREE, plain, r * s)
    if (!g) break
    const tris = g.index.count / 3
    if (tris > out[out.length - 1].tris * KEEP) { g.dispose(); continue }
    out.push({ geo: g, err: r * s, tris })
  }
  return out
}

// Ступень копии: самая грубая, у которой ошибка (клетка × масштаб) не больше tol × расстояние; грубее — с запасом
// 15 % (без дрожания на границе), точнее — сразу.
export function lodLevel(errs, dist, scale, tol, cur = 0) {
  let l = 0
  for (let i = 1; i < errs.length; i++) if (errs[i] * scale <= tol * dist) l = i
  if (l > cur) { while (l > cur && errs[l] * scale > tol * dist * 0.85) l-- }
  return l
}

export function makeMultiBatch(THREE, scene, o = {}) {
  const groups = new Map(), H = new Map(), wait = new Map(), plains = new WeakMap(), queue = []
  const cam = new THREE.Vector3(), sph = new THREE.Sphere(), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere()
  let tierName = o.tier || 'high', frame = 0
  const tierOf = () => MB_TIERS[(o.L && o.L.quality) || tierName] || MB_TIERS.high

  // Сетка источника -> запись: плоская копия и ступени (ступени досчитываются в очереди).
  function recOf(geo) {
    const sig = geoSig(geo)
    let r = plains.get(geo)
    if (r && r.sig === sig) return r
    r = { sig, plain: plainGeometry(THREE, geo), lods: null }
    plains.set(geo, r)
    return r
  }
  function groupFor(key, mat, src) {
    let g = groups.get(key)
    if (g) return g
    const v = Math.max(4096, src.attributes.position.count * 3), x = Math.max(8192, src.index.count * 3)
    const bm = new THREE.BatchedMesh(64, v, x, mat)
    bm.name = 'golem-multibatch'
    bm.frustumCulled = false
    // Отсечение и порядок — наши, раз за кадр (step): у three они на каждый проход (тень, кадр) с заливкой таблицы
    // в видеокарту, а заливка на телефоне дороже сэкономленных вызовов. Таблица заливается, только когда видимость сменилась.
    bm.perObjectFrustumCulled = false
    bm.sortObjects = false
    bm.userData.multibatch = true
    bm.userData.realSkip = true
    bm.raycast = () => {}
    bm.visible = false
    scene.add(bm)
    // Свой счёт места (вершины, индексы, копии): пачка растёт в полтора-два раза, когда не хватает.
    g = { key, bm, geos: new Map(), n: 0, vMax: v, iMax: x, vUsed: 0, iUsed: 0, cap: 64, slots: 0, free: 0 }
    groups.set(key, g)
    return g
  }
  // Сетка в пачке (сама и ступени): id по ступеням, ошибки ступеней.
  function geoIn(g, rec, lod) {
    let e = g.geos.get(rec)
    if (e) return e
    e = { ids: [addGeo(g, rec.plain)], errs: [0], lod }
    g.geos.set(rec, e)
    if (lod) queue.push({ g, rec, e })
    return e
  }
  function addGeo(g, geo) {
    const nv = geo.attributes.position.count, ni = geo.index.count
    if (g.vUsed + nv > g.vMax || g.iUsed + ni > g.iMax) {
      g.vMax = Math.max(g.vMax, Math.ceil((g.vUsed + nv) * 1.5)); g.iMax = Math.max(g.iMax, Math.ceil((g.iUsed + ni) * 1.5))
      g.bm.setGeometrySize(g.vMax, g.iMax)
    }
    g.vUsed += nv; g.iUsed += ni
    return g.bm.addGeometry(geo)
  }
  // Место под копию: освобождённые номера берутся первыми (так делает и BatchedMesh), иначе новый.
  function slot(g) {
    if (g.free > 0) { g.free--; return }
    if (g.slots >= g.cap) { g.cap *= 2; g.bm.setInstanceCount(g.cap) }
    g.slots++
  }
  const keyOf = (mesh, op) => (op.key || (op.material || mesh.material).uuid) + '|' + geoSig(mesh.geometry) + '|' + (mesh.castShadow ? 1 : 0) + (mesh.receiveShadow ? 1 : 0) + '|' + mesh.renderOrder
  function place(h) {
    const mesh = h.mesh, src = h.o.material || mesh.material
    const rec = recOf(mesh.geometry)
    const g = groupFor(keyOf(mesh, h.o), src, rec.plain)
    const e = geoIn(g, rec, h.o.lod !== false)
    slot(g)
    h.g = g; h.e = e; h.lvl = 0
    h.id = g.bm.addInstance(e.ids[0])
    h.mat = mesh.material; h.geo = mesh.geometry; h.sig = rec.sig; h.cast = mesh.castShadow
    h.last.fill(NaN)
    if (h.o.color) { h.col = -1 }
    g.bm.castShadow = mesh.castShadow; g.bm.receiveShadow = mesh.receiveShadow; g.bm.renderOrder = mesh.renderOrder
    g.n++; g.bm.visible = !paused
  }
  function unplace(h) {
    if (!h.g) return
    h.g.bm.deleteInstance(h.id)
    h.g.free++
    if (--h.g.n <= 0) h.g.bm.visible = false
    h.g = null
  }
  // Видимость: родители видимы (пачечные — по своему желанию) и цепочка доходит до сцены.
  function shown(mesh) {
    for (let n = mesh.parent; n; n = n.parent) {
      if (n === scene) return 1
      if (!n.visible && !H.has(n)) return 0
    }
    return -1
  }
  function step(h, tol) {
    const mesh = h.mesh
    // Сменился материал, сетка или тень (одёжка реализма, вспышка со своим материалом): сетка рисуется сама, пока
    // её новый материал не наберёт пачку (rejoin) — свой материал у одного предмета пачку не плодит.
    if (mesh.material !== h.mat || mesh.geometry !== h.geo || mesh.castShadow !== h.cast || ((frame + h.k) % 30 === 0 && geoSig(mesh.geometry) !== h.sig)) {
      unplace(h); h.lone = frame; mesh.visible = true
      return false
    }
    const bm = h.g.bm, a = mesh.matrixWorld.elements, L = h.last
    let ch = false
    for (let j = 0; j < 16; j++) if (L[j] !== a[j]) { L[j] = a[j]; ch = true }
    if (ch) { bm.setMatrixAt(h.id, mesh.matrixWorld); h.s = Math.max(1e-6, Math.cbrt(Math.abs(mesh.matrixWorld.determinant()))); h.cr = -1 }
    if (h.o.color) { const c = h.o.color, k = c.r * 1e6 + c.g * 1e3 + c.b; if (k !== h.col) { h.col = k; bm.setColorAt(h.id, c) } }
    // Середина копии в мире — только когда она сдвинулась (стоящим домам каждый кадр лишь расстояние).
    const e = h.e, s = h.s
    if (h.cr < 0) { bm.getBoundingSphereAt(e.ids[0], sph); h.c = (h.c || new THREE.Vector3()).copy(sph.center).applyMatrix4(mesh.matrixWorld); h.cr = sph.radius }
    // В кадре: шар копии с запасом на её тень (тень не длиннее высоты предмета).
    ball.center.copy(h.c); ball.radius = h.cr * s * 2 + 1
    if (!fr.intersectsSphere(ball)) return false
    // Ступень по расстоянию до ближнего края копии и её масштабу.
    if (e.ids.length > 1) {
      const d = Math.max(0.01, h.c.distanceTo(cam) - h.cr * s)
      const l = lodLevel(e.errs, d, s, tol, h.lvl)
      if (l !== h.lvl) { h.lvl = l; bm.setGeometryIdAt(h.id, e.ids[l]) }
    }
    return true
  }
  // Ступени понемногу: не больше budget вершин за кадр (снимок и телефон не замирают на загрузке).
  function grow(budget) {
    while (queue.length && budget > 0) {
      const { g, rec, e } = queue.shift()
      if (!rec.lods) rec.lods = lodChain(THREE, rec.plain)
      budget -= rec.plain.attributes.position.count
      for (let i = 1; i < rec.lods.length; i++) { e.ids.push(addGeo(g, rec.lods[i].geo)); e.errs.push(rec.lods[i].err) }
    }
  }
  // Одиночки (сменили материал) назад в пачку: пачка этого материала уже есть или их таких двое и больше.
  function rejoin() {
    const by = new Map()
    wait.clear()
    for (const h of H.values()) {
      if (!h.lone) continue
      if (!batchable(h.mesh)) { H.delete(h.mesh); continue }
      const k = keyOf(h.mesh, h.o)
      if (groups.has(k) && groups.get(k).n > 0) { join(h); continue }
      if (!by.has(k)) by.set(k, [])
      by.get(k).push(h)
    }
    for (const [k, list] of by) if (list.length > 1) for (const h of list) join(h); else wait.set(k, list[0])
  }
  function join(h) { h.lone = 0; place(h); h.mesh.visible = paused }
  let paused = false
  function update(camera, rcam = camera) {
    if (paused) return
    frame++
    const t = tierOf()
    if (queue.length) grow(t.budget)
    if (frame % 30 === 0) rejoin()
    if (camera) cam.setFromMatrixPosition(camera.matrixWorld)
    if (rcam) fr.setFromProjectionMatrix(pm.multiplyMatrices(rcam.projectionMatrix, rcam.matrixWorldInverse))
    for (const h of H.values()) {
      if (h.lone) continue
      const v = shown(h.mesh)
      if (v < 0) {
        // Вне сцены (запас машин, снос): копия прячется, через PARK кадров её место отдаётся; вернулась — встаёт снова.
        if (!h.outAt) h.outAt = frame
        if (h.g) { if (frame - h.outAt > PARK) unplace(h); else h.g.bm.setVisibleAt(h.id, false) }
        continue
      }
      h.outAt = 0
      if (!h.g) place(h)
      const on = v > 0 && step(h, t.tol)
      if (h.g) h.g.bm.setVisibleAt(h.id, on)
    }
  }
  // Перед проекцией сцены (матрицы уже посчитаны, буферы ещё можно растить).
  const prev = scene.onBeforeRender
  scene.onBeforeRender = function (r, s, camera, rt) {
    if (prev) prev.call(this, r, s, camera, rt)
    update(o.camera || (o.L && o.L.camera) || camera, camera)
  }

  let kN = 0
  const api = {
    add(mesh, opts = {}) {
      // Спрятанная сетка (обводка на телефоне и т. п.) остаётся как есть.
      if (H.has(mesh) || !batchable(mesh) || !mesh.visible) return false
      const h = { mesh, o: opts, g: null, e: null, id: -1, lvl: 0, last: new Float64Array(16), out: 0, k: kN++ % 30, lone: 0 }
      H.set(mesh, h)
      // Пачка заводится, когда материал общий хотя бы у двух (свой материал у одного предмета — рисуется сам).
      const k = keyOf(mesh, opts), w = wait.get(k)
      if (groups.has(k)) join(h)
      else if (w && w.lone && H.get(w.mesh) === w && keyOf(w.mesh, w.o) === k) { wait.delete(k); join(w); join(h) }
      else { h.lone = 1; wait.set(k, h) }
      return true
    },
    remove(mesh) {
      const h = H.get(mesh)
      if (!h) return false
      unplace(h); H.delete(mesh); mesh.visible = true
      return true
    },
    has: (mesh) => H.has(mesh),
    tier(t) { if (MB_TIERS[t]) tierName = t; return api },
    // Сравнение в той же сцене: true — сетки рисуются сами (как без пачки), false — снова пачкой.
    pause(on) {
      on = !!on
      if (on === paused) return api
      paused = on
      for (const h of H.values()) if (!h.lone) h.mesh.visible = on
      for (const g of groups.values()) g.bm.visible = !on && g.n > 0
      return api
    },
    get paused() { return paused },
    update,
    get calls() { let n = 0; for (const g of groups.values()) if (g.n > 0) n++; return n },
    get size() { return H.size },
    get pending() { return queue.length },
    get groups() { return groups },
    stats() {
      const lod = [0, 0, 0]
      let lone = 0
      for (const h of H.values()) { if (h.g) lod[h.lvl]++; if (h.lone) lone++ }
      return { groups: api.calls, copies: H.size, lone, lod, pending: queue.length }
    },
    dispose() {
      for (const h of H.values()) h.mesh.visible = true
      H.clear()
      for (const g of groups.values()) { scene.remove(g.bm); g.bm.dispose() }
      groups.clear()
      if (scene.onBeforeRender !== prev) scene.onBeforeRender = prev || function () {}
    },
  }
  return api
}

// Одна пачка на сцену L (движки зовут её с разных мест). null: выключено (?gmb=0) или three без BatchedMesh.
export function multiBatchOf(L) {
  if (!L || !L.scene) return null
  if (L.multibatch !== undefined) return L.multibatch
  const T = L.THREE
  L.multibatch = T && T.BatchedMesh && multiBatchOn() ? makeMultiBatch(T, L.scene, { L }) : null
  return L.multibatch
}

// Все сетки ветки (склейка L.parts.mesh: сама и обводка) в пачки. -> сколько ушло.
export function batchTree(MB, root, opts) {
  let n = 0
  if (MB && root) root.traverse((m) => { if (m.isMesh && MB.add(m, opts)) n++ })
  return n
}
