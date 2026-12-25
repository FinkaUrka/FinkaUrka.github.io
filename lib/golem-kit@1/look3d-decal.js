/*
 * look3d-decal.js: наклейки по форме поверхности (приём DecalGeometry из примера three webgl_decals): коробка-проектор
 * в точке удара обрезает треугольники мира, и след пули, кровь, гарь или трещина ложатся на угол ящика, ступени,
 * стену и пол сразу, на капот и бок машины, а не плоским кругом, который висит в воздухе у ребра.
 *
 *   const D = makeDecals(L)                       // L.juice.mark зовёт его сам (look3d-juice.js)
 *   D.box(x, y0, z, hw, h, hd, a)                 // неподвижная геометрия, на которую ложатся следы: коробка
 *   D.ramp(x, y0, z, hw, h, hd, a)                // клин (низ у −hd по своей оси z, верх h у +hd), как look3d-collide.js
 *   D.plane(y, down)                              // пол (down: потолок) на высоте y
 *   D.mark(at, normal, kind, o) -> bool           // kind: 'hole' | 'blood' | 'scorch' | 'crack'
 *     o: { size (м), color, alpha, angle, depth, life (с, 0 — пока не вытеснят), on (Object3D: след на этой модели
 *     и едет вместе с ней), alive (() -> bool: жива ли модель, иначе следы с неё уходят), hidden (брать и скрытые
 *     сетки модели: машины города рисуются пачками, их сетки скрыты), flat (true: плоский квадрат, false: без
 *     плоского запаса), lift (м над поверхностью), wrap }
 *   D.update(dt), D.clear(on?), D.count, D.slots
 * Без геометрии (ничего не задано и нет o.on) — плоская наклейка по нормали, как раньше.
 * Все неподвижные следы — одна сетка и один вызов отрисовки (кольцо мест: самые старые плавно уходят); у модели с
 * o.on — своя маленькая сетка-ребёнок (машина с дырами — плюс один вызов). Пределы: ПК 72 следа, телефон 28.
 * Выключатель: ?gdecal=0 в адресе (L.juice.mark тогда молчит, движки рисуют прежние плоские следы).
 */
import * as THREE from 'three'
import { styleMaterial } from './look3d-parts.js'

// Места в кольце (следов) и вершин на след; у модели меньше.
export const DECAL = { high: 72, mid: 56, low: 28, verts: 120, own: 6, ownLow: 3 }
const KINDS = ['hole', 'blood', 'scorch', 'crack']
// Вид следа: ячейка атласа, цвет, прозрачность, глубина коробки (доля размера), жизнь, обтекает ли углы.
const LOOK = {
  hole: { cell: 0, color: '#ffffff', alpha: 1, depth: 0.9, life: 40, wrap: false },
  blood: { cell: 1, color: '#7a0f16', alpha: 0.92, depth: 0.9, life: 50, wrap: true },
  scorch: { cell: 2, color: '#1c1714', alpha: 0.88, depth: 0.55, life: 0, wrap: true },
  crack: { cell: 3, color: '#ffffff', alpha: 0.85, depth: 0.6, life: 30, wrap: false },
}
const CELL = 2 // сторона клетки поиска треугольников (м)
export const decalOn = () => !(typeof location !== 'undefined' && /[?&]gdecal=0\b/.test(location.search || ''))

export function makeDecals(L, opt = {}) {
  const T = L.THREE || THREE, doc = typeof document !== 'undefined' ? document : null
  const q = opt.quality || L.quality || 'high'
  const MAX = opt.max || DECAL[q] || DECAL.high, MV = DECAL.verts

  // ---------- неподвижная геометрия: треугольники в клетках ----------
  let tris = new Float32Array(12 * 64), nt = 0
  const grid = new Map(), planes = []
  let stamp = 1, seen = new Uint32Array(64)
  const key = (ix, iz) => ix * 73856093 ^ iz * 19349663
  const va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3(), vn = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3()
  function tri(a, b, c) {
    e1.subVectors(b, a); e2.subVectors(c, a); vn.crossVectors(e1, e2)
    const l = vn.length()
    if (l < 1e-9) return
    vn.divideScalar(l)
    if ((nt + 1) * 12 > tris.length) { const t2 = new Float32Array(tris.length * 2); t2.set(tris); tris = t2; const s2 = new Uint32Array(tris.length / 12); s2.set(seen); seen = s2 }
    tris.set([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, vn.x, vn.y, vn.z], nt * 12)
    const x0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL)
    const z0 = Math.floor(Math.min(a.z, b.z, c.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z, c.z) / CELL)
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const k = key(ix, iz); let l2 = grid.get(k); if (!l2) grid.set(k, (l2 = [])); l2.push(nt) }
    nt++
  }
  // Коробка и клин из 8 и 6 углов (повёрнуты на a вокруг y); грани разворачиваются наружу от середины тела.
  // Низ не нужен: на него ничего не попадает.
  const BOX = [[4, 5, 6, 7], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
  const corner = (x, y0, z, hw, h, hd, a, sx, sy, sz) => { const c = Math.cos(a || 0), s = Math.sin(a || 0), lx = sx * hw, lz = sz * hd; return new T.Vector3(x + lx * c + lz * s, y0 + sy * h, z - lx * s + lz * c) }
  const mid = new T.Vector3(), cen = new T.Vector3()
  function out3(a, b, c) {
    e1.subVectors(b, a); e2.subVectors(c, a); vn.crossVectors(e1, e2)
    cen.copy(a).add(b).add(c).divideScalar(3).sub(mid)
    if (vn.dot(cen) < 0) tri(a, c, b); else tri(a, b, c)
  }
  function quad(p, i) { out3(p[i[0]], p[i[1]], p[i[2]]); out3(p[i[0]], p[i[2]], p[i[3]]) }
  function box(x, y0, z, hw, h, hd, a) {
    const p = [[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]].map(([sx, sy, sz]) => corner(x, y0, z, hw, h, hd, a, sx, sy, sz))
    mid.set(x, y0 + h / 2, z)
    for (const f of BOX) quad(p, f)
    return D
  }
  function ramp(x, y0, z, hw, h, hd, a) {
    const p = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, 1], [1, 1, 1]].map(([sx, sy, sz]) => corner(x, y0, z, hw, h, hd, a, sx, sy, sz))
    mid.copy(corner(x, y0, z, hw, h, hd, a, 0, 1 / 3, 1 / 3))
    // Скат, торец у +z, боковины.
    quad(p, [0, 4, 5, 1]); quad(p, [3, 2, 5, 4]); out3(p[0], p[3], p[4]); out3(p[1], p[5], p[2])
    return D
  }
  function plane(y, down) { planes.push({ y, n: down ? -1 : 1 }); return D }

  // ---------- атлас: четыре следа кодом (белые, цвет даёт вершина) ----------
  let atlas = null
  if (doc) {
    const c = doc.createElement('canvas'); c.width = 256; c.height = 256
    const x = c.getContext('2d')
    if (x) drawAtlas(x)
    atlas = new T.CanvasTexture(c)
    atlas.colorSpace = T.SRGBColorSpace
    atlas.anisotropy = 4
  }
  const mat = styleMaterial(L.look || {}, null)
  mat.map = atlas; mat.transparent = true; mat.depthWrite = false; mat.alphaTest = 0.02
  mat.polygonOffset = true; mat.polygonOffsetFactor = -4; mat.polygonOffsetUnits = -4
  if (mat.emissive) mat.emissive.set('#000000')
  mat.userData.decal = true

  // ---------- кольцо мест: одна сетка на все неподвижные следы ----------
  function ring(n, parent) {
    const V = n * MV
    const g = new T.BufferGeometry()
    const pos = new T.BufferAttribute(new Float32Array(V * 3), 3), nor = new T.BufferAttribute(new Float32Array(V * 3), 3)
    const uv = new T.BufferAttribute(new Float32Array(V * 2), 2), col = new T.BufferAttribute(new Float32Array(V * 4), 4)
    for (const a of [pos, nor, uv, col]) a.setUsage(T.DynamicDrawUsage)
    hidePos(pos.array)
    g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', uv); g.setAttribute('color', col)
    const m = new T.Mesh(g, mat)
    m.frustumCulled = false; m.renderOrder = 2; m.receiveShadow = true; m.castShadow = false; m.name = 'decals'
    m.userData.noOutline = true
    parent.add(m)
    const items = []
    for (let i = 0; i < n; i++) items.push({ on: false, age: 0, life: 0, fade: -1, k: 1, n: 0, base: new Float32Array(MV) })
    return { m, g, pos, nor, uv, col, items, next: 0, busy: false, n }
  }
  // Пустые вершины далеко внизу (вырожденные треугольники вне кадра).
  function hidePos(a) { for (let i = 1; i < a.length; i += 3) a[i] = -1e4 }
  const R0 = ring(MAX, L.scene)
  const owned = [] // { obj, R, alive }

  // ---------- проектор ----------
  const P = new T.Vector3(), N = new T.Vector3(), U = new T.Vector3(), V = new T.Vector3(), tmp = new T.Vector3()
  const U2 = new T.Vector3(), V2 = new T.Vector3(), FN = new T.Vector3(), inv = new T.Matrix4(), nm = new T.Matrix3()
  const out = [], poly = [], poly2 = []
  const vec = (a) => (a && a.isVector3 ? a : Array.isArray(a) ? tmp.set(+a[0] || 0, +a[1] || 0, +a[2] || 0) : a && a.isObject3D ? a.getWorldPosition(tmp) : tmp.set(0, 0, 0))
  // Обрезать многоугольник (тройки чисел) плоскостью dot(p − P, A) ≤ h.
  function clip(src, A, h) {
    const dst = src === poly ? poly2 : poly
    dst.length = 0
    const n = src.length / 3
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ax = src[i * 3], ay = src[i * 3 + 1], az = src[i * 3 + 2], bx = src[j * 3], by = src[j * 3 + 1], bz = src[j * 3 + 2]
      const da = (ax - P.x) * A.x + (ay - P.y) * A.y + (az - P.z) * A.z - h, db = (bx - P.x) * A.x + (by - P.y) * A.y + (bz - P.z) * A.z - h
      if (da <= 0) dst.push(ax, ay, az)
      if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); dst.push(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t) }
    }
    return dst
  }
  // Треугольник (9 чисел) с нормалью грани -> куски в out [x, y, z, nx, ny, nz, u, v, a].
  function project(t, o, hu, hn, wrap, fx, fy, fz) {
    const d = fx * N.x + fy * N.y + fz * N.z
    if (d < (wrap ? -0.05 : 0.2)) return
    poly.length = 0
    for (let i = 0; i < 9; i++) poly.push(t[o + i])
    let p = poly
    for (const [A, h] of AXES(hu, hn)) { p = clip(p, A, h); if (p.length < 9) return }
    // Свой разворот у грани поперёк проектора (обтекание угла): ось U, прижатая к грани.
    let Uu = U, Vv = V
    if (wrap && d < 0.5) {
      FN.set(fx, fy, fz)
      U2.copy(U).addScaledVector(FN, -U.dot(FN))
      if (U2.lengthSq() < 0.05) U2.copy(V).addScaledVector(FN, -V.dot(FN))
      U2.normalize(); V2.crossVectors(FN, U2)
      Uu = U2; Vv = V2
    }
    // Грань поперёк проектора (обтекание) гаснет к шару, вписанному в коробку: нет резкого края обрезки. Её кусок
    // режется веером из середины, чтобы у большой грани (стена, пол) была вершина внутри, а не одни углы обрезки.
    const k = p.length / 3, R = Math.min(hu, hn), across = wrap && d < 0.5
    const put = (px, py, pz) => {
      const x = px - P.x, y = py - P.y, z = pz - P.z
      const u = (x * Uu.x + y * Uu.y + z * Uu.z) / (2 * hu) + 0.5, v = (x * Vv.x + y * Vv.y + z * Vv.z) / (2 * hu) + 0.5
      // Мягкий край по глубине и (поперёк) по расстоянию от центра.
      const dn = Math.abs(x * N.x + y * N.y + z * N.z) / hn
      let a = dn < 0.55 ? 1 : Math.max(0, 1 - (dn - 0.55) / 0.45)
      if (across) { const r = Math.hypot(x, y, z) / R; if (r > 0.6) a *= Math.max(0, 1 - (r - 0.6) / 0.4) }
      out.push(px, py, pz, fx, fy, fz, u, v, a)
    }
    if (!across) { for (let i = 1; i < k - 1; i++) for (const j of [0, i, i + 1]) put(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); return }
    // Середина: ближайшая к центру точка грани в куске (проекция P на грань, прижатая к куску) или среднее углов.
    let cx = 0, cy = 0, cz = 0
    for (let i = 0; i < k; i++) { cx += p[i * 3] / k; cy += p[i * 3 + 1] / k; cz += p[i * 3 + 2] / k }
    const s = (P.x - cx) * fx + (P.y - cy) * fy + (P.z - cz) * fz
    const qx = P.x - fx * s, qy = P.y - fy * s, qz = P.z - fz * s
    if (inside(p, k, qx, qy, qz, fx, fy, fz)) { cx = qx; cy = qy; cz = qz }
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; put(cx, cy, cz); put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); put(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]) }
  }
  // Точка в выпуклом куске грани (по знаку векторных произведений рёбер с нормалью грани).
  function inside(p, k, x, y, z, fx, fy, fz) {
    let sg = 0
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k, ex = p[j * 3] - p[i * 3], ey = p[j * 3 + 1] - p[i * 3 + 1], ez = p[j * 3 + 2] - p[i * 3 + 2]
      const wx = x - p[i * 3], wy = y - p[i * 3 + 1], wz = z - p[i * 3 + 2]
      const c = (ey * wz - ez * wy) * fx + (ez * wx - ex * wz) * fy + (ex * wy - ey * wx) * fz
      if (Math.abs(c) < 1e-9) continue
      if (!sg) sg = Math.sign(c); else if (Math.sign(c) !== sg) return false
    }
    return true
  }
  const AX = [[U, 0], [U, 0], [V, 0], [V, 0], [N, 0], [N, 0]], NEG = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  function AXES(hu, hn) {
    NEG[0].copy(U).negate(); NEG[1].copy(V).negate(); NEG[2].copy(N).negate()
    AX[0][0] = U; AX[0][1] = hu; AX[1][0] = NEG[0]; AX[1][1] = hu; AX[2][0] = V; AX[2][1] = hu; AX[3][0] = NEG[1]; AX[3][1] = hu; AX[4][0] = N; AX[4][1] = hn; AX[5][0] = NEG[2]; AX[5][1] = hn
    return AX
  }
  const T9 = new Float32Array(9)
  // Треугольники модели (мировые координаты) в радиусе R от P.
  function fromObject(obj, hu, hn, wrap, R, hidden) {
    obj.updateWorldMatrix(true, true)
    const sph = new T.Sphere()
    obj.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.userData.hull || (m.material && m.material.userData && m.material.userData.decal) || (!m.visible && !hidden)) return
      const g = m.geometry, pa = g && g.attributes.position
      if (!pa) return
      if (!g.boundingSphere) g.computeBoundingSphere()
      sph.copy(g.boundingSphere).applyMatrix4(m.matrixWorld)
      if (sph.center.distanceTo(P) > sph.radius + R) return
      const ix = g.index, n = ix ? ix.count : pa.count, W = m.matrixWorld
      for (let i = 0; i + 2 < n; i += 3) {
        const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2
        va.fromBufferAttribute(pa, a).applyMatrix4(W); vb.fromBufferAttribute(pa, b).applyMatrix4(W); vc.fromBufferAttribute(pa, c).applyMatrix4(W)
        // Быстрый отсев: коробка треугольника вне шара проектора.
        if (Math.min(va.x, vb.x, vc.x) > P.x + R || Math.max(va.x, vb.x, vc.x) < P.x - R || Math.min(va.y, vb.y, vc.y) > P.y + R || Math.max(va.y, vb.y, vc.y) < P.y - R || Math.min(va.z, vb.z, vc.z) > P.z + R || Math.max(va.z, vb.z, vc.z) < P.z - R) continue
        e1.subVectors(vb, va); e2.subVectors(vc, va); vn.crossVectors(e1, e2)
        const l = vn.length()
        if (l < 1e-9) continue
        vn.divideScalar(l)
        T9[0] = va.x; T9[1] = va.y; T9[2] = va.z; T9[3] = vb.x; T9[4] = vb.y; T9[5] = vb.z; T9[6] = vc.x; T9[7] = vc.y; T9[8] = vc.z
        project(T9, 0, hu, hn, wrap, vn.x, vn.y, vn.z)
      }
    })
  }
  function fromStatic(hu, hn, wrap, R) {
    stamp++
    const x0 = Math.floor((P.x - R) / CELL), x1 = Math.floor((P.x + R) / CELL), z0 = Math.floor((P.z - R) / CELL), z1 = Math.floor((P.z + R) / CELL)
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = grid.get(key(ix, iz))
      if (!l) continue
      for (const i of l) {
        if (seen[i] === stamp) continue
        seen[i] = stamp
        const o = i * 12
        project(tris, o, hu, hn, wrap, tris[o + 9], tris[o + 10], tris[o + 11])
      }
    }
    // Пол и потолок: квадрат под проектором.
    for (const pl of planes) {
      if (Math.abs(P.y - pl.y) > R) continue
      const s = R * 1.2, y = pl.y
      const q = pl.n > 0 ? [P.x - s, y, P.z - s, P.x - s, y, P.z + s, P.x + s, y, P.z + s, P.x + s, y, P.z - s] : [P.x - s, y, P.z - s, P.x + s, y, P.z - s, P.x + s, y, P.z + s, P.x - s, y, P.z + s]
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        T9.set([q[a * 3], q[a * 3 + 1], q[a * 3 + 2], q[b * 3], q[b * 3 + 1], q[b * 3 + 2], q[c * 3], q[c * 3 + 1], q[c * 3 + 2]])
        project(T9, 0, hu, hn, wrap, 0, pl.n, 0)
      }
    }
  }
  function flat(hu) {
    // Квадрат по нормали (нет геометрии): как прежние плоские следы.
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const x = P.x + (U.x * a + V.x * b) * hu, y = P.y + (U.y * a + V.y * b) * hu, z = P.z + (U.z * a + V.z * b) * hu
      out.push(x, y, z, N.x, N.y, N.z, (a + 1) / 2, (b + 1) / 2, 1)
    }
  }

  let seq = 0
  const col = new T.Color()
  function mark(at, normal, kind = 'hole', o = {}) {
    if (!decalOn()) return false
    const K = LOOK[kind] ? kind : 'hole', lk = LOOK[K]
    P.copy(vec(at))
    N.copy(vec(normal || [0, 1, 0]))
    if (N.lengthSq() < 1e-6) N.set(0, 1, 0)
    N.normalize()
    const s = Math.max(0.04, o.size || (K === 'scorch' ? 1.6 : K === 'blood' ? 0.7 : K === 'crack' ? 0.5 : 0.28)), hu = s / 2
    const hn = Math.max(0.12, s * (o.depth || lk.depth)), wrap = o.wrap === undefined ? lk.wrap : !!o.wrap
    // Рамка проектора: U поперёк нормали, повёрнута на angle (иначе случайно).
    tmp.set(Math.abs(N.y) < 0.9 ? 0 : 1, Math.abs(N.y) < 0.9 ? 1 : 0, 0)
    U.crossVectors(tmp, N).normalize()
    const ang = o.angle === undefined ? Math.random() * Math.PI * 2 : o.angle
    U.applyAxisAngle(N, ang); V.crossVectors(N, U)
    const R = Math.hypot(hu, hu, hn)
    out.length = 0
    // flat: true — плоский квадрат по нормали без поиска треугольников (точка уже на поверхности: машина с тысячами
    // мелких треугольников и уровнями детализации, где обрезка дала бы россыпь крошек).
    if (o.flat !== true) { if (o.on) fromObject(o.on, hu, hn, wrap, R, !!o.hidden); else if (nt || planes.length) fromStatic(hu, hn, wrap, R) }
    if (!out.length) { if ((o.on && o.flat !== true) || o.flat === false) return false; flat(hu) }
    // Куда писать: своё кольцо у модели, общее у мира.
    let Rg = R0, local = false
    if (o.on) {
      let ow = owned.find((w) => w.obj === o.on)
      if (!ow) { ow = { obj: o.on, R: ring(q === 'low' ? DECAL.ownLow : DECAL.own, o.on), alive: o.alive || null }; owned.push(ow) }
      if (o.alive) ow.alive = o.alive
      Rg = ow.R; local = true
      o.on.updateWorldMatrix(true, false); inv.copy(o.on.matrixWorld).invert(); nm.getNormalMatrix(inv)
    }
    const i = Rg.next, it = Rg.items[i]
    Rg.next = (i + 1) % Rg.n
    // Кольцо полно: тот, что следующим пойдёт под замену, заранее плавно уходит.
    const ahead = Rg.items[(i + Math.max(2, Math.round(Rg.n / 6))) % Rg.n]
    if (ahead.on && ahead.fade < 0) ahead.fade = 0
    const cell = lk.cell, cu = (cell % 2) * 0.5, cv = cell >= 2 ? 0 : 0.5, flipU = Math.random() < 0.5
    col.set(o.color || lk.color)
    const A = o.alpha === undefined ? lk.alpha : o.alpha, lift = (o.lift || 0.004) + (seq++ % 12) * 0.0007
    const n = Math.min(MV, Math.floor(out.length / 9 / 3) * 3), base = i * MV
    for (let v = 0; v < MV; v++) {
      const w = base + v
      if (v < n) {
        const r = v * 9
        tmp.set(out[r] + out[r + 3] * lift, out[r + 1] + out[r + 4] * lift, out[r + 2] + out[r + 5] * lift)
        FN.set(out[r + 3], out[r + 4], out[r + 5])
        if (local) { tmp.applyMatrix4(inv); FN.applyMatrix3(nm).normalize() }
        Rg.pos.setXYZ(w, tmp.x, tmp.y, tmp.z); Rg.nor.setXYZ(w, FN.x, FN.y, FN.z)
        let u = Math.min(1, Math.max(0, out[r + 6])), vv = Math.min(1, Math.max(0, out[r + 7]))
        if (flipU) u = 1 - u
        Rg.uv.setXY(w, cu + 0.004 + u * 0.492, cv + 0.004 + vv * 0.492)
        it.base[v] = A * out[r + 8]
        Rg.col.setXYZW(w, col.r, col.g, col.b, 0)
      } else { Rg.pos.setXYZ(w, 0, -1e4, 0); it.base[v] = 0; Rg.col.setW(w, 0) }
    }
    it.on = true; it.age = 0; it.fade = -1; it.n = n; it.k = 0
    it.life = o.life === undefined ? lk.life : o.life
    for (const a of [Rg.pos, Rg.nor, Rg.uv]) { a.addUpdateRange(base * a.itemSize, MV * a.itemSize); a.needsUpdate = true }
    Rg.busy = true
    writeAlpha(Rg, i, 0)
    return true
  }
  function writeAlpha(Rg, i, k) {
    const it = Rg.items[i], base = i * MV
    for (let v = 0; v < MV; v++) Rg.col.array[(base + v) * 4 + 3] = it.base[v] * k
    Rg.col.addUpdateRange(base * 4, MV * 4)
    Rg.col.needsUpdate = true
  }
  const FADE = 1.2, GROW = 0.12
  function step(Rg, dt) {
    if (!Rg.busy) return false
    let any = false
    for (let i = 0; i < Rg.n; i++) {
      const it = Rg.items[i]
      if (!it.on) continue
      it.age += dt
      if (it.life && it.fade < 0 && it.age > it.life) it.fade = 0
      let k = Math.min(1, it.age / GROW)
      if (it.fade >= 0) { it.fade += dt; k *= Math.max(0, 1 - it.fade / FADE); if (it.fade >= FADE) { it.on = false; k = 0 } }
      if (k !== it.k) { it.k = k; writeAlpha(Rg, i, k) }
      if (it.on && (k < 1 || it.life)) any = true
    }
    Rg.busy = any
    return Rg.items.some((x) => x.on)
  }
  function update(dt) {
    step(R0, dt)
    for (let j = owned.length - 1; j >= 0; j--) {
      const w = owned[j]
      const gone = (w.alive && !w.alive()) || !w.obj.parent
      if (gone) { drop(w); owned.splice(j, 1); continue }
      step(w.R, dt)
    }
  }
  function drop(w) { if (w.R.m.parent) w.R.m.parent.remove(w.R.m); w.R.g.dispose() }
  function clear(on) {
    if (on) { const j = owned.findIndex((w) => w.obj === on); if (j >= 0) { drop(owned[j]); owned.splice(j, 1) } return }
    for (const it of R0.items) it.on = false
    R0.pos.array.fill(0); hidePos(R0.pos.array); R0.col.array.fill(0)
    R0.pos.needsUpdate = true; R0.col.needsUpdate = true
    for (const w of owned) drop(w)
    owned.length = 0
  }
  const D = {
    box, ramp, plane, mark, update, clear, kinds: KINDS,
    get tris() { return nt },
    get count() { return R0.items.filter((x) => x.on).length + owned.reduce((s, w) => s + w.R.items.filter((x) => x.on).length, 0) },
    get slots() { return MAX },
    get mesh() { return R0.m },
    get owned() { return owned.length },
  }
  return D
}

// Атлас 2 × 2: дыра, брызги, гарь, трещина. Белые с прозрачностью и тоном (цвет даёт вершина).
function drawAtlas(x) {
  let s = 4242
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const W = (a, l = 255) => 'rgba(' + l + ',' + l + ',' + l + ',' + a + ')'
  const at = (cx, cy, f) => { x.save(); x.translate(cx, cy); f(); x.restore() }
  // Дыра: тёмная середина, серый скол кольцом с зубцами, короткие трещинки.
  at(64, 64, () => {
    x.fillStyle = W(0.7, 120)
    x.beginPath()
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI * 2, rr = 30 + r() * 16; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) }
    x.fill()
    x.strokeStyle = W(0.75, 70); x.lineWidth = 2.5
    for (let i = 0; i < 5; i++) { const a = r() * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); x.lineTo(Math.cos(a + 0.2) * (36 + r() * 20), Math.sin(a + 0.2) * (36 + r() * 20)); x.stroke() }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 22)
    g.addColorStop(0, W(1, 10)); g.addColorStop(0.55, W(1, 28)); g.addColorStop(1, W(0, 60))
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 22, 0, Math.PI * 2); x.fill()
  })
  // Брызги: пятно с отростками и капли вокруг.
  at(192, 64, () => {
    x.fillStyle = W(1)
    x.beginPath(); x.arc(0, 0, 24, 0, Math.PI * 2); x.fill()
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, l = 30 + r() * 26, w = 5 + r() * 6
      x.beginPath(); x.moveTo(Math.cos(a - 0.35) * 18, Math.sin(a - 0.35) * 18); x.quadraticCurveTo(Math.cos(a) * l * 0.8, Math.sin(a) * l * 0.8, Math.cos(a) * l, Math.sin(a) * l)
      x.quadraticCurveTo(Math.cos(a) * l * 0.8, Math.sin(a) * l * 0.8, Math.cos(a + 0.35) * 18, Math.sin(a + 0.35) * 18); x.fill()
      x.beginPath(); x.arc(Math.cos(a) * l, Math.sin(a) * l, w * 0.6, 0, Math.PI * 2); x.fill()
    }
    for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, l = 34 + r() * 26; x.beginPath(); x.arc(Math.cos(a) * l, Math.sin(a) * l, 1.5 + r() * 3.5, 0, Math.PI * 2); x.fill() }
    x.globalCompositeOperation = 'source-atop'
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, W(1, 150)); g.addColorStop(1, W(1, 255))
    x.fillStyle = g; x.fillRect(-64, -64, 128, 128)
    x.globalCompositeOperation = 'source-over'
  })
  // Гарь: мягкое тёмное пятно с рваным краем и пятнами копоти.
  at(64, 192, () => {
    for (let k = 0; k < 26; k++) {
      const a = r() * Math.PI * 2, l = r() * 34, rr = 14 + r() * 22
      const g = x.createRadialGradient(Math.cos(a) * l, Math.sin(a) * l, 0, Math.cos(a) * l, Math.sin(a) * l, rr)
      g.addColorStop(0, W(0.45 + r() * 0.25)); g.addColorStop(1, W(0))
      x.fillStyle = g; x.beginPath(); x.arc(Math.cos(a) * l, Math.sin(a) * l, rr, 0, Math.PI * 2); x.fill()
    }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 44); g.addColorStop(0, W(1)); g.addColorStop(0.5, W(0.8)); g.addColorStop(1, W(0))
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 40, 0, Math.PI * 2); x.fill()
  })
  // Трещина: звезда ломаных лучей и кольцо.
  at(192, 192, () => {
    x.strokeStyle = W(0.95); x.lineCap = 'round'
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * Math.PI * 2 + r() * 0.4, px = 0, py = 0
      x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, 0)
      for (let k = 0; k < 4; k++) { const l = 12 + r() * 14; a += (r() - 0.5) * 0.6; px += Math.cos(a) * l; py += Math.sin(a) * l; x.lineTo(px, py); x.lineWidth = 1.6 }
      x.stroke()
    }
    x.lineWidth = 1.4; x.beginPath()
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, rr = 20 + r() * 6; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) }
    x.stroke()
    x.fillStyle = W(0.7); x.beginPath(); x.arc(0, 0, 5, 0, Math.PI * 2); x.fill()
  })
}
