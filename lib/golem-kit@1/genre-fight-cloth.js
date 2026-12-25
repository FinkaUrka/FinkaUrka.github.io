/*
 * genre-fight-cloth.js: портной бойцов файтинга в 3D. Одежда и доспехи шьются по телу: кусок кожи (границы в метрах
 * позы «руки в стороны»), сглаженный и поднятый над телом, с ровным краем и кромкой, на тех же костях, поэтому сидит
 * в любом движении. Плюс юбки и полы, плащи и ленты на пружинных костях, ткани и металл с рельефом.
 *
 *   const C = makeTailor(K)
 *   C.shell('male', { trunk: [0.08, 1.02], thick: 0.02, smooth: 6 })   // штаны
 *   C.shell('male', { arm: [0.62, 1], thick: 0.012 })                    // перчатки
 *   C.skirt('male', { y0: 1.02, y1: 0.5, r: 0.2, flare: 0.12, slit: 0.3 })
 *   C.body('male', [spec...])                                           // тело без закрытых одеждой мест
 */
const H = { male: 1, female: 0.977 }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// Граница куска: метры до края, внутри плюс. trunk: [низ, верх] тела и ног, arm: [от, до] по |x| (плечо 0.2,
// локоть 0.46, кисть 0.72), v: вырез [низ, ширина], face: окно лица [низ, верх, полуширина], keep(x, y, z): свой срез.
export function edge(spec, sex, x, y0, z, arm) {
  const y = y0 / H[sex], ax = Math.abs(x) / (sex === 'female' ? 0.92 : 1), t = spec.trunk, a = spec.arm
  let d
  if (arm) d = a ? Math.min(a[0] > 0.2 ? ax - a[0] : 1, a[1] - ax) : t && t[1] > 1.3 && t[0] < 1.3 ? (spec.hole || 0.19) - ax : -1
  else if (!t) d = a && a[0] < 0.2 ? ax - 0.12 : -1
  else { d = Math.min(y - t[0], t[1] - y); if (!a && t[1] > 1.3 && y > 1.2 && y < 1.53) d = Math.min(d, (spec.hole || 0.19) - ax) }
  if (spec.v && z > -0.02 && y > spec.v[0] - 0.05) d = Math.min(d, (ax - (y - spec.v[0]) * spec.v[1] * clamp((z + 0.02) / 0.06, 0, 1)) * 0.85)
  if (spec.face && z > 0) d = Math.min(d, Math.max(ax - spec.face[2], spec.face[0] - y, y - spec.face[1]))
  if (spec.keep) d = Math.min(d, spec.keep(x, y, z))
  return d
}

export function makeTailor(K) {
  const { THREE, people } = K, bodies = {}, shells = new Map()
  function src(sex) {
    if (bodies[sex]) return bodies[sex]
    const g = people.geo(sex === 'female' ? 'f_body' : 'm_body')[0].geo, names = people.skin(sex === 'female' ? 'f' : 'm').names
    const p = g.attributes.position.array, n = p.length / 3, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, arm = new Uint8Array(n), weld = new Int32Array(n), map = new Map()
    const isArm = names.map((s) => /arm|hand|index|middle|ring|pinky|thumb/.test(s))
    let m = 0
    for (let i = 0; i < n; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (isArm[si[i * 4 + k]]) w += sw[i * 4 + k]
      arm[i] = w > 127 ? 1 : 0
      const key = Math.round(p[i * 3] * 2000) + ',' + Math.round(p[i * 3 + 1] * 2000) + ',' + Math.round(p[i * 3 + 2] * 2000)
      if (!map.has(key)) map.set(key, m++)
      weld[i] = map.get(key)
    }
    // Своя развёртка ткани без швов: по высоте тела и вдоль руки.
    const uv = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; uv[i * 2] = arm[i] ? (y + z * 0.8) * 1.1 : (x + z * 0.8) * 1.1; uv[i * 2 + 1] = (arm[i] ? Math.abs(x) : y) * 1.1 }
    const idx = g.index.array, nb = Array.from({ length: m }, () => new Set())
    for (let i = 0; i < idx.length; i += 3) { const a = weld[idx[i]], b = weld[idx[i + 1]], c = weld[idx[i + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b) }
    return (bodies[sex] = { g, p, n, uv, si, sw, idx, arm, weld, m, nb: nb.map((s) => [...s]), names, smooth: {} })
  }
  // Сглаженное тело: мышцы уходят, ткань и пластина лежат ровно. Возвращает точки и нормали сваренных вершин.
  function smoothed(B, times) {
    if (B.smooth[times]) return B.smooth[times]
    let a = new Float32Array(B.m * 3)
    for (let i = 0; i < B.n; i++) for (let k = 0; k < 3; k++) a[B.weld[i] * 3 + k] = B.p[i * 3 + k]
    for (let t = 0; t < times; t++) {
      const b = new Float32Array(a.length)
      for (let i = 0; i < B.m; i++) { const L = B.nb[i], w = 0.6 / (L.length || 1); for (let k = 0; k < 3; k++) { let s = 0; for (const j of L) s += a[j * 3 + k]; b[i * 3 + k] = a[i * 3 + k] * 0.4 + s * w } }
      a = b
    }
    return (B.smooth[times] = { p: a, n: normals(B, a) })
  }
  function normals(B, a) {
    const n = new Float32Array(a.length), I = B.idx
    for (let i = 0; i < I.length; i += 3) {
      const x = B.weld[I[i]] * 3, y = B.weld[I[i + 1]] * 3, z = B.weld[I[i + 2]] * 3
      const ux = a[y] - a[x], uy = a[y + 1] - a[x + 1], uz = a[y + 2] - a[x + 2], vx = a[z] - a[x], vy = a[z + 1] - a[x + 1], vz = a[z + 2] - a[x + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      for (const o of [x, y, z]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz }
    }
    for (let i = 0; i < n.length; i += 3) { const l = 1 / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l }
    return n
  }
  // Веса костей на срезе: смесь двух вершин, четыре сильнейшие (иначе край у сустава рвётся зубцами).
  function weights(B, i, j, t) {
    const m = new Map()
    for (let k = 0; k < 4; k++) { m.set(B.si[i * 4 + k], (m.get(B.si[i * 4 + k]) || 0) + B.sw[i * 4 + k] * (1 - t)); m.set(B.si[j * 4 + k], (m.get(B.si[j * 4 + k]) || 0) + B.sw[j * 4 + k] * t) }
    const L = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, e) => a + e[1], 0) || 1
    while (L.length < 4) L.push([0, 0])
    const W = L.map((e) => Math.round((e[1] / sum) * 255))
    W[0] += 255 - W[0] - W[1] - W[2] - W[3]
    return [L.map((e) => e[0]), W]
  }
  const thickOf = (spec, x, y, z) => (typeof spec.thick === 'function' ? spec.thick(Math.abs(x), y, z) : spec.thick || 0.01)

  /** Кусок одежды: геометрия на скелете тела ('m' или 'f'). */
  function shell(sex, spec) {
    const key = spec.id && sex + spec.id
    if (key && shells.has(key)) return shells.get(key)
    const B = src(sex), S = smoothed(B, spec.smooth === undefined ? 4 : spec.smooth), d = new Float32Array(B.n), lift = new Float32Array(B.m)
    // Срез по сглаженному телу: край выходит ровным, а не зубцами.
    for (let i = 0; i < B.n; i++) { const w = B.weld[i] * 3; d[i] = edge(spec, sex, S.p[w], S.p[w + 1], S.p[w + 2], B.arm[i]) }
    for (let i = 0; i < B.n; i++) lift[B.weld[i]] = thickOf(spec, B.p[i * 3], B.p[i * 3 + 1] / H[sex], B.p[i * 3 + 2])
    const puff = new Float32Array(B.m * 3)
    for (let i = 0; i < B.m; i++) for (let k = 0; k < 3; k++) puff[i * 3 + k] = S.p[i * 3 + k] + S.n[i * 3 + k] * lift[i]
    // Сглаживание ужимает: слой не ниже своей толщины над телом, иначе нижняя одежда проступает.
    const O = smoothed(B, 0)
    for (let i = 0; i < B.m * 3; i += 3) {
      const a = S.n[i], b = S.n[i + 1], c = S.n[i + 2], up = (puff[i] - O.p[i]) * a + (puff[i + 1] - O.p[i + 1]) * b + (puff[i + 2] - O.p[i + 2]) * c, miss = lift[i / 3] * 0.85 - up
      if (miss > 0) { puff[i] += a * miss; puff[i + 1] += b * miss; puff[i + 2] += c * miss }
    }
    const N = normals(B, puff), pos = [], nor = [], uv = [], si = [], sw = [], index = [], rim = [], made = new Map()
    const add = (P, M, U, I, W) => { pos.push(...P); nor.push(...M); uv.push(...U); si.push(...I); sw.push(...W); return pos.length / 3 - 1 }
    const full = (i) => { if (made.has(i)) return made.get(i); const w = B.weld[i] * 3, v = add([puff[w], puff[w + 1], puff[w + 2]], [N[w], N[w + 1], N[w + 2]], [B.uv[i * 2], B.uv[i * 2 + 1]], B.si.subarray(i * 4, i * 4 + 4), B.sw.subarray(i * 4, i * 4 + 4)); made.set(i, v); return v }
    const mix = (i, j) => {
      const key2 = i < j ? i + '_' + j : j + '_' + i
      if (made.has(key2)) return made.get(key2)
      const t = d[i] / (d[i] - d[j]), a = B.weld[i] * 3, b = B.weld[j] * 3, L = (A, k) => A[a + k] * (1 - t) + A[b + k] * t, [I, W] = weights(B, i, j, t)
      const v = add([L(puff, 0), L(puff, 1), L(puff, 2)], [L(N, 0), L(N, 1), L(N, 2)], [B.uv[i * 2] * (1 - t) + B.uv[j * 2] * t, B.uv[i * 2 + 1] * (1 - t) + B.uv[j * 2 + 1] * t], I, W)
      made.set(key2, v)
      return v
    }
    for (let i = 0; i < B.idx.length; i += 3) {
      const T = [B.idx[i], B.idx[i + 1], B.idx[i + 2]], inn = T.map((v) => d[v] > 0), c = inn[0] + inn[1] + inn[2]
      if (!c) continue
      if (c === 3) { index.push(full(T[0]), full(T[1]), full(T[2])); continue }
      const one = c === 1 ? inn.indexOf(true) : inn.indexOf(false), a = T[one], b = T[(one + 1) % 3], e = T[(one + 2) % 3], x = mix(a, b), y = mix(a, e)
      if (c === 1) { index.push(full(a), x, y); rim.push(y, x) } else { index.push(x, full(b), full(e), x, full(e), y); rim.push(x, y) }
    }
    // Кромка: край загнут к телу, видно толщину.
    const deep = spec.rim === undefined ? 0.02 : spec.rim
    if (deep) for (let i = 0; i < rim.length; i += 2) {
      const q = [rim[i], rim[i + 1]].map((v) => { const o = v * 3; return add([pos[o] - nor[o] * deep, pos[o + 1] - nor[o + 1] * deep, pos[o + 2] - nor[o + 2] * deep], [nor[o], nor[o + 1], nor[o + 2]], [uv[v * 2], uv[v * 2 + 1]], si.slice(v * 4, v * 4 + 4), sw.slice(v * 4, v * 4 + 4)) })
      index.push(rim[i], q[0], q[1], rim[i], q[1], rim[i + 1])
    }
    const g = geometry(pos, nor, uv, si, sw, index)
    if (key) shells.set(key, g)
    return g
  }
  function geometry(pos, nor, uv, si, sw, index) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(sw), 4, true))
    g.setIndex(index)
    return g
  }
  /** Тело без мест под одеждой: covers список спецификаций; под краем остаётся полоса кожи. */
  function body(sex, covers) {
    const B = src(sex), hide = new Uint8Array(B.n), out = []
    for (const s of covers) for (let i = 0; i < B.n; i++) if (!hide[i] && edge(s, sex, B.p[i * 3], B.p[i * 3 + 1], B.p[i * 3 + 2], B.arm[i]) > (s.margin || 0.015)) hide[i] = 1
    for (let i = 0; i < B.idx.length; i += 3) if (!(hide[B.idx[i]] && hide[B.idx[i + 1]] && hide[B.idx[i + 2]])) out.push(B.idx[i], B.idx[i + 1], B.idx[i + 2])
    const g = new THREE.BufferGeometry()
    for (const k of Object.keys(B.g.attributes)) g.setAttribute(k, B.g.attributes[k])
    g.setIndex(out)
    return g
  }
  /** Юбка, полы, набедренник: y0 пояс, y1 подол, r радиус пояса, flare расширение, slit разрез спереди (радианы),
   *  side: разрезы по бокам, arc: [от, до] градусов (0 спереди) для одной полы. */
  function skirt(sex, o) {
    const B = src(sex), h = H[sex], ix = (n) => B.names.indexOf(n), pel = ix('pelvis'), tl = ix('thigh_l'), tr = ix('thigh_r'), cl = ix('calf_l'), cr = ix('calf_r')
    const rows = o.rows || 8, cols = o.cols || 36, arc = o.arc ? o.arc.map((a) => (a * Math.PI) / 180) : [o.slit ? o.slit : 0, Math.PI * 2 - (o.slit || 0)], pos = [], nor = [], uv = [], si = [], sw = [], index = []
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const v = r / rows, ang = arc[0] + ((arc[1] - arc[0]) * c) / cols, y = (o.y0 + (o.y1 - o.y0) * v) * h, wave = 1 + (o.folds === undefined ? 0.05 : o.folds) * v * Math.sin(ang * (o.n || 12)), R = (o.r + o.flare * Math.pow(v, 0.8)) * wave
      const s = Math.sin(ang), k = Math.cos(ang), x = s * R * 1.06, z = k * R * 0.86 - 0.02 + (o.z || 0)
      pos.push(x, y, z); nor.push(s, 0.15, k); uv.push((c / cols) * ((arc[1] - arc[0]) / 6.28) * 2, v * Math.abs(o.y1 - o.y0) * 2)
      // Подол ведут бёдра: чем ниже, тем сильнее; посередине поровну от обеих ног.
      const w = Math.min(0.92, Math.pow(v, 0.7) * 1.1), left = clamp(0.5 + s * 1.1, 0, 1), low = o.y0 + (o.y1 - o.y0) * v < 0.5 ? clamp((0.5 - (o.y0 + (o.y1 - o.y0) * v)) * 3, 0, 0.7) : 0
      const W = [1 - w, w * left * (1 - low), w * (1 - left) * (1 - low), 0], lowB = left > 0.5 ? cl : cr
      W[3] = w * low
      const b = W.map((q) => Math.round(q * 255)); b[0] += 255 - b[0] - b[1] - b[2] - b[3]
      si.push(pel, tl, tr, lowB); sw.push(...b)
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
    const g = geometry(pos, nor, uv, si, sw, index)
    g.computeVertexNormals()
    return g
  }
  return { shell, body, skirt, src, height: (sex) => H[sex] }
}

// ---------- плащи и ленты: цепочка костей с весом ----------
/** Полоса ткани от кости bone: pts точки [x, y, z] сверху вниз в позе «руки в стороны», wide(v) полуширина. */
export function makeRibbon(K, rig, bone, pts, wide, mat, o = {}) {
  const T = K.THREE, n = pts.length, bones = [], root = rig.bone[bone], P = pts.map((p) => new T.Vector3(...p)), cols = o.cols || 6
  rig.group.updateMatrixWorld(true)
  for (let i = 0; i < n; i++) { const b = new T.Bone(); b.position.copy(P[i]); if (i) b.position.sub(P[i - 1]); bones.push(b); if (i) bones[i - 1].add(b) }
  const hold = new T.Group(); hold.add(bones[0]); rig.group.add(hold)
  const pos = [], uv = [], si = [], sw = [], index = [], rows = (n - 1) * 3
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const v = r / rows, f = v * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i, s = (c / cols) * 2 - 1, w = wide(v), a = P[i], b = P[i + 1]
    pos.push(a.x + (b.x - a.x) * u + s * w, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u + (o.bow || 0) * (1 - s * s) * -1 * (1 - v * 0.4) + Math.sin(s * 9) * 0.012 * v * (w > 0.1 ? 1 : 0))
    uv.push(s * w * 2, v * 2)
    const k = Math.round(u * 255); si.push(i, Math.min(n - 1, i + 1), 0, 0); sw.push(255 - k, k, 0, 0)
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(si), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Uint8Array(sw), 4, true)); g.setIndex(index); g.computeVertexNormals()
  const m = new T.SkinnedMesh(g, mat); m.frustumCulled = false
  hold.add(m); hold.updateMatrixWorld(true)
  m.bind(new T.Skeleton(bones), new T.Matrix4())
  // Точка крепления и направление покоя в осях кости тела.
  const inv = root.matrixWorld.clone().invert().multiply(rig.group.matrixWorld), at = P[0].clone().applyMatrix4(inv), X = P.map((p) => p.clone()), V = P.map(() => new T.Vector3()), len = P.map((p, i) => (i ? p.distanceTo(P[i - 1]) : 0))
  const down = P.map((p, i) => (i ? p.clone().sub(P[i - 1]).normalize() : new T.Vector3(0, -1, 0))), a = new T.Vector3(), d = new T.Vector3(), q = new T.Quaternion(), qp = new T.Quaternion(), mi = new T.Matrix4(), back = new T.Vector3()
  return {
    mesh: m,
    /** dt: секунды, push: снос назад (бойца несёт вперёд), в осях группы бойца. */
    step(dt, push = 0) {
      mi.copy(rig.group.matrixWorld).invert().multiply(root.matrixWorld)
      X[0].copy(at).applyMatrix4(mi)
      back.set(0, 0, -1).transformDirection(mi)
      const k = Math.min(1, dt * 60)
      for (let i = 1; i < n; i++) {
        V[i].multiplyScalar(0.9); V[i].y -= 0.0035 * k; V[i].z -= push * 0.0016 * k
        X[i].add(V[i])
        d.copy(X[i]).sub(X[i - 1]); if (d.z > -0.02 * i && !o.free) d.z = -0.02 * i // сквозь спину не проходит
        d.setLength(len[i]); a.copy(X[i - 1]).add(d)
        V[i].add(a.sub(X[i]).multiplyScalar(0.5)); X[i].copy(X[i - 1]).add(d)
        if (X[i].y < 0.02) X[i].y = 0.02
      }
      qp.identity()
      bones[0].position.copy(X[0])
      for (let i = 0; i < n - 1; i++) { q.setFromUnitVectors(down[i + 1], d.copy(X[i + 1]).sub(X[i]).normalize()); bones[i].quaternion.copy(qp.clone().invert().multiply(q)); qp.copy(q) }
    },
  }
}

// ---------- ткани и металл ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y, n) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = (t) => t * t * (3 - 2 * t), h = (a, b) => hash(((a % n) + n) % n, ((b % n) + n) % n); return (h(i, j) * (1 - f(u)) + h(i + 1, j) * f(u)) * (1 - f(v)) + (h(i, j + 1) * (1 - f(u)) + h(i + 1, j + 1) * f(u)) * f(v) }
const RELIEF = {
  cloth: (x, y) => 0.75 * noise(x * 3 + noise(x * 4, y * 4, 4) * 1.4, y * 5, 60) + 0.03 * ((Math.sin(x * 201) * Math.sin(y * 201)) * 0.5 + 0.5),
  leather: (x, y) => 0.5 * noise(x * 8, y * 8, 8) + 0.5 * Math.abs(noise(x * 24, y * 24, 24) - 0.5),
  plate: (x, y) => 0.25 * noise(x * 6, y * 6, 6) + 0.1 * noise(x * 40, y * 4, 40),
  mail: (x, y) => { const u = x * 16, v = y * 16 + (Math.floor(u) % 2) * 0.5, a = u - Math.floor(u) - 0.5, b = v - Math.floor(v) - 0.5, r = Math.hypot(a, b); return r > 0.2 && r < 0.46 ? 1 - Math.abs(r - 0.33) * 6 : 0 },
  scales: (x, y) => { const v = y * 8, row = Math.floor(v), u = x * 8 + (row % 2) * 0.5, a = u - Math.floor(u) - 0.5, b = v - row; return (1 - b) * 0.8 - (Math.abs(a) > 0.46 ? 0.5 : 0) },
}
export function makeFabrics(THREE, o = {}) {
  const maps = new Map(), mats = new Map()
  function relief(name) {
    if (maps.has(name)) return maps.get(name)
    const S = 128, f = RELIEF[name], h = new Float32Array(S * S), px = new Uint8Array(S * S * 4), k = name === 'mail' ? 2.4 : name === 'scales' ? 3 : name === 'cloth' ? 5 : 2
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = f(x / S, y / S)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * k, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k, l = 127 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4
      px[i] = 128 - dx * l; px[i + 1] = 128 - dy * l; px[i + 2] = 128 + l; px[i + 3] = 255
    }
    const t = new THREE.DataTexture(px, S, S)
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
    maps.set(name, t)
    return t
  }
  const KIND = { cloth: [0.92, 0, 5], leather: [0.6, 0, 6], plate: [0.34, 0.92, 3], mail: [0.5, 0.75, 5], scales: [0.45, 0.6, 4], flat: [0.6, 0, 0], glow: [0.5, 0, 0] }
  /** kind: cloth leather plate mail scales flat glow; col: цвет; extra: поля материала. */
  function mat(kind, col, extra) {
    const key = kind + col + (extra ? JSON.stringify(extra) : '')
    if (mats.has(key)) return mats.get(key)
    const [rough, metal, rep] = KIND[kind] || KIND.flat, m = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal, side: THREE.DoubleSide, ...(extra || {}) })
    if (rep && !o.plain) { m.normalMap = relief(RELIEF[kind] ? kind : 'cloth').clone(); m.normalMap.repeat.set(rep, rep); m.normalMap.needsUpdate = true }
    if (kind === 'glow') { m.emissive = new THREE.Color(col); m.emissiveIntensity = 2.2 }
    mats.set(key, m)
    return m
  }
  return { mat, relief }
}
