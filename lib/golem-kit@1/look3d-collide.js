/*
 * look3d-collide.js: столкновения с настоящей 3D-геометрией уровня (Octree и Capsule из three, приём примера games_fps):
 * лестницы, пандусы, ящики, этажи, мосты, модели. Герой-капсула ходит по любой форме, шары (гранаты, обломки, колесо
 * машины-шара) катятся и отскакивают. Наружу только числа: движки боя без three зовут методы с простыми объектами.
 *
 *   const mods = await loadCollide()             // Octree и Capsule (three/addons/math), один раз на страницу
 *   const S = makeSolid(THREE, mods)
 *   S.box(x, y0, z, hw, h, hd, a)                // коробка от y0 вверх на h, полуразмеры hw × hd, поворот a вокруг y
 *   S.ramp(x, y0, z, hw, h, hd, a)               // пандус: низ у −hd (по своей оси z), верх h у +hd; лестница так же
 *   S.cyl(x, y0, z, r, h)                        // столб (ствол, фонарь, бочка): восьмигранник
 *   S.floor(x0, z0, x1, z1, y)                   // пол прямоугольником (весь ровный пол дешевле S.flat)
 *   S.flat(y, ceil)                              // ровный пол на высоте y и потолок числом, без треугольников
 *   S.mesh(obj)                                  // своя модель (мировые координаты меша)
 *   S.build()                                    // раскладка треугольников по кубам; S.tris — сколько их
 *   S.move(b, dt, { r, h, grav })                // тело-капсула { x, y (ноги), z, vx, vy, vz, ground }: тяжесть, склоны,
 *                                                // упор в стены, на пандус въезжает, со ступеньки не слетает
 *   S.push(b, r, h)                              // только вытолкнуть по горизонтали (враги, жители) -> задело ли
 *   S.ball(p, dt, { r, bounce, fric, grav })     // шар { x, y, z, vx, vy, vz }: катится и отскакивает -> сила удара
 *   S.ray(ox, oy, oz, dx, dy, dz, max)           // расстояние до первой грани по лучу (d длины 1) или -1; S.rayN нормаль
 *   S.groundAt(x, z, top)                        // высота опоры под точкой (луч вниз от top) или -Infinity
 * Без аддонов (importmap без three/addons) loadCollide берёт файлы рядом с набором; не вышло — null, движок остаётся
 * на своей сетке. Стоимость: капсула героя 2–4 проверки за шаг, шар одна; дерево из 5–20 тыс. треугольников строится
 * за десятки мс при загрузке.
 */

// Аддоны three: строки в import() постоянные, чтобы сборщик (Играть.html) их нашёл.
let modsP = null
export function loadCollide() {
  return (modsP ??= Promise.all([
    import('three/addons/math/Octree.js').catch(() => import(new URL('../three@0.170.0/examples/jsm/math/Octree.js', import.meta.url).href)),
    import('three/addons/math/Capsule.js').catch(() => import(new URL('../three@0.170.0/examples/jsm/math/Capsule.js', import.meta.url).href)),
  ]).then(([o, c]) => ({ Octree: o.Octree, Capsule: c.Capsule })).catch(() => null))
}

// Склон, по которому ещё стоят (нормаль y выше — пол, ниже — стена): 0,55 ≈ 57°.
export const SLOPE = 0.55
// Сколько тело «прилипает» к полу вниз за шаг, пока бежит с пандуса и со ступеней (м).
export const SNAP = 0.32

export function makeSolid(THREE, mods, o = {}) {
  const { Octree, Capsule } = mods
  const group = new THREE.Group()
  group.name = 'solid'
  const mat = new THREE.MeshBasicMaterial({ color: o.color || '#ff00ff', wireframe: true })
  let oct = null
  // Ровный пол и потолок числом (o.ground, o.ceil): большой треугольник пола лёг бы во все кубы дерева и замедлил бы
  // и сборку, и каждую проверку; плоскость дешевле. -Infinity / Infinity — нет.
  let G0 = o.ground === undefined ? -Infinity : o.ground, G1 = o.ceil === undefined ? Infinity : o.ceil
  const cap = new Capsule(new THREE.Vector3(), new THREE.Vector3(), 0.3)
  const sph = new THREE.Sphere(new THREE.Vector3(), 0.2)
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const up = new THREE.Vector3(), nrm = new THREE.Vector3()
  const geoBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const geoCyl = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0)
  // Клин: низ у −z, верх у +z (высота 1), основание 1 × 1.
  const geoRamp = (() => {
    const g = new THREE.BufferGeometry()
    const p = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0.5, 0.5, 1, 0.5]
    // Грани наружу (против часовой снаружи): Octree считает расстояние до плоскости грани со знаком.
    const ix = [0, 1, 2, 0, 2, 3, 0, 5, 1, 0, 4, 5, 3, 5, 4, 3, 2, 5, 0, 3, 4, 1, 5, 2]
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3))
    g.setIndex(ix)
    return g
  })()
  const add = (geo, x, y0, z, sx, sy, sz, a) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y0, z); m.scale.set(sx, sy, sz); m.rotation.y = a || 0
    group.add(m)
    oct = null
    return m
  }

  const S = {
    group, tris: 0, buildMs: 0, rayN: [0, 1, 0],
    get ready() { return !!oct },
    flat(y = 0, ceil = Infinity) { G0 = y; G1 = ceil; return S },
    box: (x, y0, z, hw, h, hd, a) => add(geoBox, x, y0, z, hw * 2, h, hd * 2, a),
    ramp: (x, y0, z, hw, h, hd, a) => add(geoRamp, x, y0, z, hw * 2, h, hd * 2, a),
    cyl: (x, y0, z, r, h) => add(geoCyl, x, y0, z, r, h, r, 0),
    floor: (x0, z0, x1, z1, y = 0) => add(geoBox, (x0 + x1) / 2, y - 0.5, (z0 + z1) / 2, Math.abs(x1 - x0), 0.5, Math.abs(z1 - z0), 0),
    mesh(obj) { const c = obj.clone(true); c.traverse((m) => { if (m.isMesh) m.material = mat }); obj.updateWorldMatrix(true, false); c.matrixAutoUpdate = false; c.matrix.copy(obj.matrixWorld); group.add(c); oct = null; return c },
    build() {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0
      oct = new Octree()
      // Треугольники сами (как Octree.fromGraphNode), без низа коробок на ровном полу. Глубина дерева не больше
      // o.depth (6: куб ~1/64 размера уровня): в углах сходится много граней, и дерево до 16 уровней строилось бы долго.
      group.updateWorldMatrix(true, true)
      let n = 0
      group.traverse((m) => {
        if (!m.isMesh) return
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, pos = geo.getAttribute('position')
        for (let i = 0; i < pos.count; i += 3) {
          const t = new THREE.Triangle(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld), new THREE.Vector3().fromBufferAttribute(pos, i + 1).applyMatrix4(m.matrixWorld), new THREE.Vector3().fromBufferAttribute(pos, i + 2).applyMatrix4(m.matrixWorld))
          if (Math.max(t.a.y, t.b.y, t.c.y) <= G0 + 1e-3) continue
          oct.addTriangle(t); n++
        }
        if (geo !== m.geometry) geo.dispose()
      })
      if (n) { oct.calcBox(); oct.split(16 - Math.max(1, Math.min(16, o.depth || 6))) }
      S.tris = n
      S.buildMs = typeof performance !== 'undefined' ? Math.round(performance.now() - t0) : 0
      return S
    },
    tree: () => oct,
    move, push, ball, ray: castRay, groundAt,
  }

  // Капсула тела: ноги на b.y, рост h, радиус r.
  const setCap = (b, r, h) => { cap.radius = r; cap.start.set(b.x, b.y + r, b.z); cap.end.set(b.x, b.y + Math.max(r, h - r), b.z) }
  const getCap = (b, r) => { b.x = cap.start.x; b.y = cap.start.y - r; b.z = cap.start.z }
  // Разрешить пересечения капсулы (до 3 проходов); -> встал ли на пол. Пол (склон положе SLOPE) толкает строго вверх:
  // тело не сползает с пандуса; стена — по нормали, скорость в стену гасится.
  function resolve(b, vel) {
    let ground = false
    for (let k = 0; k < 3; k++) {
      const res = oct.capsuleIntersect(cap)
      if (!res || res.depth < 1e-7) break
      const n = res.normal
      if (n.y > SLOPE) {
        ground = true
        cap.translate(up.set(0, Math.min(0.6, res.depth / n.y), 0))
        if (vel && b.vy < 0) b.vy = 0
      } else {
        cap.translate(n.multiplyScalar(res.depth))
        if (vel) { const d = b.vx * n.x + b.vy * n.y + b.vz * n.z; if (d < 0) { b.vx -= n.x * d; b.vy -= n.y * d; b.vz -= n.z * d } }
      }
    }
    const r = cap.radius
    if (cap.start.y - r < G0) { cap.translate(up.set(0, G0 - cap.start.y + r, 0)); ground = true; if (vel && b.vy < 0) b.vy = 0 }
    if (cap.end.y + r > G1) { cap.translate(up.set(0, G1 - cap.end.y - r, 0)); if (vel && b.vy > 0) b.vy = 0 }
    return ground
  }
  // o: { r 0,32, h 1,8, grav 20 (0 — тяжесть считает сам движок), snap }. Скорость b.v* меняют стены и пол.
  function move(b, dt, opt = {}) {
    if (!oct) return false
    const r = opt.r || 0.32, h = opt.h || 1.8, grav = opt.grav === undefined ? 20 : opt.grav, snap = opt.snap === undefined ? SNAP : opt.snap
    const was = !!b.ground
    if (!was && grav) b.vy -= grav * dt
    const sp = Math.hypot(b.vx, b.vy, b.vz) * dt, n = Math.max(1, Math.min(8, Math.ceil(sp / (r * 0.5))))
    let ground = false
    for (let i = 0; i < n; i++) {
      setCap(b, r, h)
      cap.translate(up.set(b.vx * dt / n, b.vy * dt / n, b.vz * dt / n))
      if (resolve(b, true)) ground = true
      getCap(b, r)
    }
    // Прилипнуть к полу: шёл по полу и не прыгает — опора ниже на snap держит (пандус вниз, ступенька). Опору ищет луч
    // из середины (капсула, опущенная глубоко, на ребре треугольников даёт ложный толчок вверх).
    if (!ground && was && b.vy <= 0.01 && snap > 0) {
      const t = castRay(b.x, b.y + r, b.z, 0, -1, 0, r + snap)
      if (t >= 0) {
        b.y = b.y + r - t; b.vy = 0; ground = true
        setCap(b, r, h); resolve(b, false); getCap(b, r)
      }
    }
    b.ground = ground
    return ground
  }
  function push(b, r, h = 1.8) {
    if (!oct) return false
    setCap(b, r, h)
    const res = oct.capsuleIntersect(cap)
    if (!res || res.depth < 1e-6) return false
    const n = res.normal, l = Math.hypot(n.x, n.z)
    if (l < 0.3) return false // пол и крыша: не толкать вбок
    b.x += n.x / l * res.depth; b.z += n.z / l * res.depth
    return true
  }
  // Шар: r 0,1, bounce 0,45 (доля отскока), fric 0,25 (трение вдоль грани при ударе), grav 20. -> скорость удара (0 — нет).
  function ball(p, dt, opt = {}) {
    if (!oct) return 0
    const r = opt.r || 0.1, bounce = opt.bounce === undefined ? 0.45 : opt.bounce, fric = opt.fric === undefined ? 0.25 : opt.fric, grav = opt.grav === undefined ? 20 : opt.grav
    p.vy -= grav * dt
    const sp = Math.hypot(p.vx, p.vy, p.vz) * dt, n = Math.max(1, Math.min(6, Math.ceil(sp / r)))
    let hit = 0
    p.ground = false
    for (let i = 0; i < n; i++) {
      sph.radius = r
      sph.center.set(p.x + p.vx * dt / n, p.y + p.vy * dt / n, p.z + p.vz * dt / n)
      const res = oct.sphereIntersect(sph)
      if (res) hit = Math.max(hit, touch(p, res.normal, res.depth, bounce, fric))
      if (sph.center.y - r < G0) hit = Math.max(hit, touch(p, up.set(0, 1, 0), G0 - sph.center.y + r, bounce, fric))
      if (sph.center.y + r > G1) hit = Math.max(hit, touch(p, up.set(0, -1, 0), sph.center.y + r - G1, bounce, fric))
      p.x = sph.center.x; p.y = sph.center.y; p.z = sph.center.z
    }
    return hit
  }
  // Удар шара о грань с нормалью nn на глубину depth: вытолкнуть, отскок и трение. -> скорость удара.
  function touch(p, nn, depth, bounce, fric) {
    const vn = p.vx * nn.x + p.vy * nn.y + p.vz * nn.z
    sph.center.addScaledVector(nn, depth)
    if (nn.y > SLOPE) p.ground = true
    if (vn >= 0) return 0
    p.vx -= nn.x * vn; p.vy -= nn.y * vn; p.vz -= nn.z * vn
    const k = 1 - fric * Math.min(1, -vn / 4)
    p.vx *= k; p.vy *= k; p.vz *= k
    // Мелкий удар не отскакивает: шар катится и ложится.
    const bk = -vn > 1.2 ? bounce : 0
    p.vx -= nn.x * vn * bk; p.vy -= nn.y * vn * bk; p.vz -= nn.z * vn * bk
    return -vn
  }
  function castRay(ox, oy, oz, dx, dy, dz, max = Infinity) {
    if (!oct) return -1
    // Плоскости пола и потолка.
    let best = Infinity
    if (dy < -1e-9 && G0 > -Infinity) { const t = (G0 - oy) / dy; if (t >= 0) { best = t; S.rayN[0] = 0; S.rayN[1] = 1; S.rayN[2] = 0 } }
    if (dy > 1e-9 && G1 < Infinity) { const t = (G1 - oy) / dy; if (t >= 0 && t < best) { best = t; S.rayN[0] = 0; S.rayN[1] = -1; S.rayN[2] = 0 } }
    ray.origin.set(ox, oy, oz); ray.direction.set(dx, dy, dz)
    const res = oct.rayIntersect(ray)
    if (res && res.distance < best) { best = res.distance; res.triangle.getNormal(nrm); S.rayN[0] = nrm.x; S.rayN[1] = nrm.y; S.rayN[2] = nrm.z }
    return best <= max ? best : -1
  }
  function groundAt(x, z, top = 50) {
    const t = castRay(x, top, z, 0, -1, 0)
    return t < 0 ? -Infinity : top - t
  }
  return S
}
