/*
 * genre-behind-battle-merge.js: склейка деталей танка кузницы (F.tank) для боя на технике. У танка около двухсот
 * мешей (болты, катки, ящики, люки), каждый это вызов отрисовки, а в тени ещё один. Склеиваем детали, которые
 * двигаются вместе: всё, что висит на одном подвижном узле (корпус, башня, ствол, откат, каток), с одним материалом,
 * становится одним мешем в осях этого узла. Вид не меняется: те же вершины, материалы и тени.
 *
 *   mergeTank(THREE, t, { wheels: true })   // t: то, что вернул F.tank; wheels: false - катки стоят (вклеены в корпус)
 *
 * Экземплярные гусеницы (InstancedMesh) не трогаем. Узлы, которые двигает tank.update: root, body, turret, gun,
 * barrel (откат) и каждый каток; дуло (muzzle) пустое, его тоже не трогаем.
 */
export function mergeTank(THREE, t, o = {}) {
  const anchors = new Set([t.root, t.body, t.turret, t.gun])
  for (const n of [t.gun]) n.traverse((x) => { if (x !== t.gun && x.isGroup && x.children.some((c) => c.isMesh)) anchors.add(x) })
  const wheels = (t.parts && t.parts.wheels) || []
  if (o.wheels !== false) for (const w of wheels) anchors.add(w.g)
  t.root.updateMatrixWorld(true)
  // Ближний подвижный узел меша.
  const anchorOf = (m) => { for (let n = m.parent; n; n = n.parent) if (anchors.has(n)) return n; return t.root }
  const groups = new Map()
  t.root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !m.visible || Array.isArray(m.material)) return
    const a = anchorOf(m)
    const key = a.uuid + '|' + m.material.uuid + '|' + (m.castShadow ? 1 : 0)
    if (!groups.has(key)) groups.set(key, { a, mat: m.material, cast: m.castShadow, list: [] })
    groups.get(key).list.push(m)
  })
  const inv = new THREE.Matrix4(), rel = new THREE.Matrix4()
  let before = 0, after = 0
  for (const g of groups.values()) {
    before += g.list.length
    if (g.list.length < 2) { after++; continue }
    inv.copy(g.a.matrixWorld).invert()
    const parts = g.list.map((m) => ({ geo: m.geometry, m: rel.multiplyMatrices(inv, m.matrixWorld).clone() }))
    const geo = joinGeometry(THREE, parts)
    for (const m of g.list) m.parent.remove(m)
    const mesh = new THREE.Mesh(geo, g.mat)
    mesh.castShadow = g.cast; mesh.receiveShadow = true
    g.a.add(mesh)
    after++
  }
  // Крутящиеся катки: одинаковые катки одним InstancedMesh на деталь (08.12.2026: 14 катков по 4 детали давали
  // 56 вызовов и ещё 56 в тени у своего танка). Поворот каждого катка после tank.update в его экземпляр.
  if (o.wheels !== false && wheels.length > 1) after -= instanceWheels(THREE, t, wheels)
  return { before, after }
}

// Одинаковые склеенные детали катков (тот же родитель, материал, тень и та же геометрия по числу вершин и рамке) в
// InstancedMesh у родителя катков; матрица экземпляра = матрица узла катка. Меньше двух одинаковых: как было.
function instanceWheels(THREE, t, wheels) {
  const sig = (g) => { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, r = (v) => Math.round(v * 1000); return [g.attributes.position.count, r(b.min.x), r(b.min.y), r(b.min.z), r(b.max.x), r(b.max.y), r(b.max.z)].join(',') }
  const groups = new Map()
  for (const w of wheels) {
    const par = w.g.parent
    if (!par) continue
    for (const m of w.g.children) {
      if (!m.isMesh || m.isInstancedMesh || !m.visible || Array.isArray(m.material) || !m.position.equals(ZERO) || m.rotation.x || m.rotation.y || m.rotation.z || !m.scale.equals(ONE)) continue
      const key = par.uuid + '|' + m.material.uuid + '|' + (m.castShadow ? 1 : 0) + '|' + sig(m.geometry)
      if (!groups.has(key)) groups.set(key, { par, list: [] })
      groups.get(key).list.push({ w, m })
    }
  }
  const sets = []
  let saved = 0
  for (const g of groups.values()) {
    if (g.list.length < 2) continue
    const first = g.list[0].m
    const im = new THREE.InstancedMesh(first.geometry, first.material, g.list.length)
    im.castShadow = first.castShadow; im.receiveShadow = true
    // Рамка экземпляров считается по всем каткам (иначе отсечение по камере по одному катку).
    im.frustumCulled = false
    for (const { m } of g.list) m.parent.remove(m)
    g.par.add(im)
    sets.push({ im, ws: g.list.map((x) => x.w) })
    saved += g.list.length - 1
  }
  if (!sets.length) return 0
  const sync = () => {
    for (const { im, ws } of sets) {
      for (let i = 0; i < ws.length; i++) { ws[i].g.updateMatrix(); im.setMatrixAt(i, ws[i].g.matrix) }
      im.instanceMatrix.needsUpdate = true
    }
  }
  sync()
  const up = t.update
  t.update = function (dt, c) { const r = up.call(this, dt, c); if (!c || !c.far) sync(); return r }
  return saved
}
const ZERO = { x: 0, y: 0, z: 0 }
const ONE = { x: 1, y: 1, z: 1 }

// Вершины нескольких геометрий в одну (позиция, нормаль, uv), каждая через свою матрицу.
function joinGeometry(THREE, parts) {
  let nv = 0, ni = 0
  for (const p of parts) { const n = p.geo.attributes.position.count; nv += n; ni += p.geo.index ? p.geo.index.count : n }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  const v = new THREE.Vector3(), nm = new THREE.Matrix3()
  let vo = 0, io = 0
  for (const p of parts) {
    const g = p.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count
    nm.getNormalMatrix(p.m)
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(p.m)
      const o3 = (vo + i) * 3
      pos[o3] = v.x; pos[o3 + 1] = v.y; pos[o3 + 2] = v.z
      if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nrm[o3] = v.x; nrm[o3 + 1] = v.y; nrm[o3 + 2] = v.z } else nrm[o3 + 1] = 1
      if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i) }
    }
    // Зеркальная матрица (отрицательный масштаб) выворачивает треугольники: порядок вершин наоборот.
    const flip = p.m.determinant() < 0, cnt = g.index ? g.index.count : n
    for (let k = 0; k < cnt; k++) {
      const kk = flip ? k - (k % 3) + (2 - (k % 3)) : k
      idx[io + k] = vo + (g.index ? g.index.getX(kk) : kk)
    }
    io += cnt
    vo += n
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingSphere()
  return out
}
