/*
 * genre-crowd-stage.js: детали сцены движка «толпа» (genre-crowd-view.js) на look3d.
 *   modelCrowd(L, parts, o): толпа из своей фигуры темы (детали L.model) одним InstancedMesh с обводкой; тот же
 *     порядок, что у L.crowd: count, setAll(points), set(i, x, z), face(a), run(on), hit(i), kill(i), pop(x, z).
 *   rowOf(L, kind, list): предметы набора (rock, wall, pine, barrier...) одним InstancedMesh: стены ущелья, разделитель.
 *   saw, hammer, pit, cannon, shield, fortress, lair: свои предметы из деталей L.model по палитре сеттинга.
 */
const STEEL = '#c3cbd8', IRON = '#454a57', DARK = '#23262f'

// Толпа из своей фигуры: позиции догоняют цель, бег качает фигуру; гибель кусочками, вспышка попадания.
export function modelCrowd(L, parts, o = {}) {
  const THREE = L.THREE
  const base = L.model(parts, { add: false })
  const hullMesh = base.children.find((c) => c.userData && c.userData.hull)
  const size = o.size || 1, face0 = o.face || 0
  let cap = Math.max(8, o.max || 300), count = 0, running = true
  const cur = new Float32Array(cap * 2), tgt = new Float32Array(cap * 2), ph = new Float32Array(cap), fl = new Float32Array(cap)
  for (let i = 0; i < cap; i++) ph[i] = (i * 2.39996) % 6.283
  const group = new THREE.Group()
  const im = new THREE.InstancedMesh(base.geometry, base.material, cap)
  im.frustumCulled = false; im.castShadow = false
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)
  group.add(im)
  let hull = null
  if (hullMesh && L.quality !== 'low') { hull = new THREE.InstancedMesh(hullMesh.geometry, hullMesh.material, cap); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; group.add(hull) }
  im.count = 0; if (hull) hull.count = 0
  const col = new THREE.Color()
  const setCount = (n) => {
    n = Math.max(0, Math.min(cap, Math.floor(n) || 0))
    for (let i = count; i < n; i++) { const j = Math.max(0, count - 1); cur[i * 2] = tgt[i * 2] = cur[j * 2] || 0; cur[i * 2 + 1] = tgt[i * 2 + 1] = cur[j * 2 + 1] || 0; fl[i] = 1 }
    count = n; im.count = n; if (hull) hull.count = n
  }
  const api = group
  Object.defineProperty(api, 'count', { get: () => count, set: setCount })
  api.set = (i, x, z) => { if (i >= count) setCount(i + 1); tgt[i * 2] = x; tgt[i * 2 + 1] = z; return api }
  // Точки [{ x, z }, ...] или плоский список [x0, z0, x1, z1, ...], как у L.crowd.
  api.setAll = (pts, opt = {}) => {
    const obj = pts.length > 0 && typeof pts[0] === 'object', n = Math.min(cap, obj ? pts.length : pts.length >> 1)
    if (n < count && opt.pop !== false) for (let k = Math.min(10, count - n); k > 0; k--) api.kill(count - 1)
    setCount(n)
    for (let i = 0; i < n; i++) obj ? api.set(i, pts[i].x, pts[i].z) : api.set(i, pts[i * 2], pts[i * 2 + 1])
    return api
  }
  api.face = (a) => { group.userData.face = a; return api }
  // Все сразу на своих местах (новый уровень).
  api.snap = () => { cur.set(tgt); return api }
  api.run = (on) => { running = on !== false; return api }
  api.hit = (i) => { if (i < count) fl[i] = 1; return api }
  api.pop = (x, z) => { if (L.fx) L.fx.burst([x + group.position.x, 0.5 * size, z + group.position.z], { count: 5, colors: [o.color || '#ffffff', '#ffffff'], speed: 3, up: 2.4, life: 0.5, size: 0.2 * size, shape: 'confetti', gravity: -9 }); return api }
  api.kill = (i) => {
    if (i < 0 || i >= count) return count
    api.pop(cur[i * 2], cur[i * 2 + 1])
    const l = count - 1
    cur[i * 2] = cur[l * 2]; cur[i * 2 + 1] = cur[l * 2 + 1]; tgt[i * 2] = tgt[l * 2]; tgt[i * 2 + 1] = tgt[l * 2 + 1]
    setCount(l)
    return count
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3()
  let t = 0
  group.userData.kind = 'crowd'
  group.userData.tick = (dt) => {
    t += dt
    const k = o.smooth === 0 ? 1 : 1 - Math.exp(-12 * dt), a0 = group.userData.face === undefined ? face0 : group.userData.face
    let flash = false
    for (let i = 0; i < count; i++) {
      cur[i * 2] += (tgt[i * 2] - cur[i * 2]) * k
      cur[i * 2 + 1] += (tgt[i * 2 + 1] - cur[i * 2 + 1]) * k
      const p = t * 11 + ph[i], hop = running ? Math.abs(Math.sin(p)) * 0.09 * size : 0
      e.set(0, a0, running ? Math.sin(p) * 0.1 : 0)
      im.setMatrixAt(i, m4.compose(v.set(cur[i * 2], hop, cur[i * 2 + 1]), q.setFromEuler(e), s.setScalar(size)))
      if (fl[i] > 0) { fl[i] *= Math.exp(-dt * 10); if (fl[i] < 0.01) fl[i] = 0; im.setColorAt(i, col.setScalar(1 + fl[i] * 1.5)); flash = true }
    }
    im.instanceMatrix.needsUpdate = true
    if (flash && im.instanceColor) im.instanceColor.needsUpdate = true
  }
  L.add(group)
  // look3d анимирует набор сам (tick) только у своих объектов: модельная толпа тикает через view.
  return api
}

// Ряд предметов набора одним InstancedMesh: list [{ x, z, ry, s }]; убрать: L.remove(row).
export function rowOf(L, kind, list, o = {}) {
  const THREE = L.THREE
  const g = L.parts.geometry(kind, o.seed || 7, o.opt || {})
  const grp = new THREE.Group()
  const n = Math.max(1, list.length)
  const im = new THREE.InstancedMesh(g, L.parts.materialFor ? L.parts.materialFor(g) : L.parts.material, n)
  im.castShadow = o.cast !== false; im.receiveShadow = true; im.frustumCulled = false
  grp.add(im)
  if (L.parts.hull && o.outline !== false) { const h = new THREE.InstancedMesh(g, L.parts.hull, n); h.instanceMatrix = im.instanceMatrix; h.frustumCulled = false; h.userData.hull = true; grp.add(h) }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3()
  list.forEach((p, i) => {
    const sc = p.s || 1
    im.setMatrixAt(i, m4.compose(v.set(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.ry || 0), p.sv ? s.set(...p.sv) : s.set(sc, sc, sc)))
  })
  im.count = list.length
  im.instanceMatrix.needsUpdate = true
  return L.add(grp)
}

// Пила: диск с зубьями на штанге поперёк дороги (ездит по x, крутится).
export function sawModel(L, w, setting) {
  const THREE = L.THREE, P = L.palette, grp = new THREE.Group()
  const rail = L.model([['box', IRON, [w / 2, 0.06, 0.08], [0, 1.25, 0]], ['cyl', DARK, [0.1, 0.65, 0.1], [-w / 2, 0.65, 0]], ['cyl', DARK, [0.1, 0.65, 0.1], [w / 2, 0.65, 0]]], { add: false })
  grp.add(rail)
  const blade = new THREE.Group()
  const teeth = []
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; teeth.push(['cone', STEEL, [0.11, 0.18, 0.05], [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0], [0, 0, a - Math.PI / 2]]) }
  const disc = L.model([['cyl', STEEL, [0.66, 0.05, 0.66], [0, 0, 0], [Math.PI / 2, 0, 0]], ['cyl', setting === 'cyberpunk' || setting === 'space' ? P.accent : P.danger, [0.2, 0.08, 0.2], [0, 0, 0], [Math.PI / 2, 0, 0], 0.6], ...teeth], { add: false })
  blade.add(disc)
  blade.position.y = 0.8
  grp.add(blade)
  grp.userData.blade = blade
  return grp
}

// Молот: стойка у края и рычаг с бойком над полосой [a, b]; поворот рычага задаёт вид (ступень удара).
export function hammerModel(L, a, b) {
  const THREE = L.THREE, P = L.palette, grp = new THREE.Group()
  const side = a < 0 && b <= 0.6 ? -1 : 1
  const edge = side < 0 ? a - 0.5 : b + 0.5, span = Math.abs(edge - (a + b) / 2)
  grp.add(L.model([['cyl', DARK, [0.16, 1.6, 0.16], [edge, 1.6, 0]], ['box', IRON, [0.3, 0.2, 0.3], [edge, 3.2, 0]]], { add: false }))
  const pivot = new THREE.Group()
  pivot.position.set(edge, 3.1, 0)
  const dir = side < 0 ? 1 : -1
  const arm = L.model([['box', '#6b4a2f', [span / 2, 0.1, 0.12], [dir * span / 2, 0, 0]], ['box', IRON, [Math.max(0.6, (b - a) / 2 - 0.1), 0.45, 0.6], [dir * span, -0.3, 0]], ['box', P.danger, [0.12, 0.47, 0.62], [dir * (span - 0.4), -0.3, 0], null, 0.3]], { add: false })
  pivot.add(arm)
  grp.add(pivot)
  grp.userData.pivot = pivot
  grp.userData.dir = dir
  return grp
}

// Провал: тёмная яма (на мосту дыра в настиле до воды) с кромкой.
export function pitModel(L, a, b, len, kind) {
  const deep = kind === 'bridge' ? '#0f2a3a' : '#120d0a', rim = kind === 'bridge' ? '#6b4a2f' : '#3a2f26'
  const w = (b - a) / 2, x = (a + b) / 2
  return L.model([
    ['box', deep, [w, 0.02, len / 2], [x, 0.045, 0]],
    ['box', rim, [w + 0.06, 0.06, 0.08], [x, 0.06, -len / 2]], ['box', rim, [w + 0.06, 0.06, 0.08], [x, 0.06, len / 2]],
  ], { add: false })
}

// Пушка: ствол на лафете с колёсами (бонус в раннере, пушки обороны).
export function cannonModel(L, color) {
  return L.model([
    ['cyl', IRON, [0.2, 0.75, 0.2], [0, 0.72, -0.2], [Math.PI / 2 - 0.35, 0, 0]], ['cyl', DARK, [0.25, 0.08, 0.25], [0, 0.98, -0.88], [Math.PI / 2 - 0.35, 0, 0]],
    ['box', color || '#6b4a2f', [0.32, 0.18, 0.55], [0, 0.42, 0.1]],
    ['cyl', '#4a3424', [0.32, 0.06, 0.32], [-0.38, 0.32, 0.05], [0, 0, Math.PI / 2]], ['cyl', '#4a3424', [0.32, 0.06, 0.32], [0.38, 0.32, 0.05], [0, 0, Math.PI / 2]],
  ], { add: false })
}

// Щит: светящийся купол на подставке (бонус).
export function shieldModel(L) {
  const P = L.palette
  return L.model([['cyl', DARK, [0.4, 0.12, 0.4], [0, 0.12, 0]], ['dome', '#7fd8ff', [0.55, 0.62, 0.55], [0, 0.25, 0], null, 0.7], ['star', P.gold, [0.22, 0.22, 0.08], [0, 1.25, 0], null, 1]], { add: false })
}

// Крепость финала: замок набора и стены по сеттингу (у будущего башни, у глубины скалы).
export function fortressModel(L, era, color) {
  const THREE = L.THREE, grp = new THREE.Group()
  const main = era === 'future' ? L.prop('tower', { size: 2.2, add: false }) : era === 'deep' ? L.prop('rock', { size: 3.2, add: false }) : L.prop('castle', { size: 1.6, add: false })
  grp.add(main)
  for (const s of [-1, 1]) {
    const w = L.prop('wall', { w: 3.4, h: 2.4, d: 1, color, add: false })
    w.position.set(s * 3.6, 0, 1.2)
    grp.add(w)
    const t = L.prop('tower', { size: 1.1, add: false })
    t.position.set(s * 5.6, 0, 1.2)
    grp.add(t)
  }
  return grp
}

// Логово врага в обороне: замок, башни или скалы сеттинга за полем.
export function lairModel(L, era) {
  const THREE = L.THREE, grp = new THREE.Group()
  const kinds = era === 'old' ? ['castle', 'tower', 'tower'] : era === 'future' ? ['tower', 'tower', 'crystal'] : era === 'deep' ? ['rock', 'coral', 'rock'] : ['building', 'building', 'building']
  kinds.forEach((k, i) => { const o = L.prop(k, { size: i ? 1.2 : 1.7, add: false }); o.position.set((i - 1) * 5.5 + (i ? 0 : 0), 0, i ? 1.5 : 0); grp.add(o) })
  return grp
}
