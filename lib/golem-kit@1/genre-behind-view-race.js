/*
 * genre-behind-view-race.js: вид гонки движка genre-behind.js на look3d. Полотно трассы одной лентой по кривой
 * (текстура покрытия набора: асфальт с разметкой, грунт, песок, брусчатка, неон, металл, снег, лёд), обочина,
 * насыпь под подъёмами, бордюры красно-белые на поворотах, стенки и ограждения по сеттингу (отбойник, каменная
 * стенка, забор, неоновый барьер) или вехи без них, старт с клетчатой полосой и воротами набора, ускорители со
 * стрелками, трамплины с полосатой кромкой, ворота отметок, бонусы и препятствия, окружение сеттинга вокруг.
 * У лодки вода набора (look3d-water.js) и берега с окружением, буйки по краям. Машины: genre-behind-models.js.
 * Камера за спиной по образцу Kenney Starter Kit Racing (MIT, (c) 2023 Kenney): точка обзора догоняет машину
 * плавно (lerp за delta * 4), камера дальше и шире на скорости. Камера темы iso или top (genre-camera.js): угол
 * постоянный, выше на скорости, точка взгляда уходит вперёд по ходу; машина за деревом видна силуэтом.
 */
import { roadTexture } from './look3d-tex.js'
import { styleMaterial } from './look3d-parts.js'
import { makeWater } from './look3d-water.js'
import { waterOf } from './look3d-bridge.js'
import { P, mix, shade, rng } from './look3d-base.js'
import { ride, cone, canister } from './genre-behind-models.js'
import { weatherKinds, snowCap } from './genre-behind-sky.js'
import { CAM_VIEWS } from './genre-camera.js'
import { fixedCam, silhouette } from './look3d-camera.js'
import { carsOn, carRide, loadCarTypes } from './look3d-cars.js'

const SCENE = { medieval: ['pine', 'tree', 'rock', 'bush', 'tower'], fantasy: ['tree', 'mushroom', 'crystal', 'flower'], nature: ['tree', 'pine', 'bush', 'rock', 'flower'], modern: ['tree', 'building', 'bush', 'palm'], desert: ['mesa', 'cactus', 'acacia', 'rock', 'drygrass'], underwater: ['coral', 'seaweed', 'rock', 'shell'], space: ['rock', 'crystal', 'crater'], cyberpunk: ['building', 'lamp', 'crate'], retro: ['palm', 'rock', 'building'] }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const KIND = { asphalt: 'asphalt', neon: 'neon', metal: 'metal', stone: 'stone', dirt: 'dirt', sand: 'sand', snow: 'sand', ice: 'asphalt', water: 'asphalt' }
const PATH = { snow: '#e9eef5', ice: '#bfe3f2' }

export function makeRaceView(L, T, sim, track) {
  const THREE = L.THREE, C = L.palette, scene = L.scene, X = T.texts
  const pts = track.pts, n = track.n, half = track.half, wall = track.wall
  // Трава травинками look3d (look3d-toon-grass.js): за обочиной трассы, не на полотне и не на соседнем витке.
  if (L.grass) L.grass.mask((x, z) => Math.abs(track.near(x, z, null).off) > wall + 1.6)
  const boat = T.track.surface === 'water', era = T.era, setting = T.setting
  // Камера темы сверху или в изометрии (null: за спиной, как раньше).
  const FIX = CAM_VIEWS.race[T.camera] || null
  const look = L.look
  // Неоновая и ретро гонка (Дима 28.11.2026: «в изометрии очень стрёмно»): вместо пустой светящейся сетки и висящих
  // кубов вдоль трассы тротуар с неоновой кромкой, пальмы и фонари у дороги, ряды домов с огнями за ними.
  const NEON = !boat && (setting === 'cyberpunk' || setting === 'retro' || look.mat === 'neon')
  // Сверху и в изометрии машины крупнее (только вид, ход и столкновения прежние): иначе их не разглядеть.
  const CAR_K = FIX ? 1.25 : 1
  // Внутренняя сторона трассы: куда смотрит «вправо» относительно середины.
  let cx = 0, cz = 0
  for (const p of pts) { cx += p.x; cz += p.z }
  cx /= n; cz /= n
  const inSide = pts.reduce((s, p) => s + Math.sign((cx - p.x) * p.rx + (cz - p.z) * p.rz), 0) > 0 ? 1 : -1
  if (L.look.hills && L.hills && !boat) L.hills({ area: track.radius + 4 })
  L.sun.shadow.camera.left = L.sun.shadow.camera.bottom = -40
  L.sun.shadow.camera.right = L.sun.shadow.camera.top = 40
  L.sun.shadow.camera.updateProjectionMatrix()

  // ---------- ленты вдоль трассы ----------
  // ribbon(a, b, ya, yb, o): полоса от смещения a до b (вправо от хода), высоты от высоты трассы; uv или цвет.
  function ribbon(a, b, ya, yb, o = {}) {
    const pos = [], uv = [], col = [], idx = []
    const ca = new THREE.Color(), cb = new THREE.Color()
    const every = o.step || 1
    const list = []
    for (let i = 0; i <= n; i += every) list.push(i % n)
    if (list[list.length - 1] !== 0) list.push(0)
    list.forEach((i, k) => {
      const p = pts[i], s = k === list.length - 1 ? track.L : p.s
      const A = typeof a === 'function' ? a(p) : a, B = typeof b === 'function' ? b(p) : b
      const yA = typeof ya === 'function' ? ya(p) : p.y + ya, yB = typeof yb === 'function' ? yb(p) : p.y + yb
      pos.push(p.x + p.rx * A, yA, p.z + p.rz * A, p.x + p.rx * B, yB, p.z + p.rz * B)
      uv.push(0, s / (o.tile || track.half * 2), 1, s / (o.tile || track.half * 2))
      if (o.color) { o.color(p, k, ca, cb); col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b) }
      if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    if (o.color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  const mat = (color, o = {}) => { const m = styleMaterial({ ...look, rim: 0 }, color); if (o.vertex) m.vertexColors = true; m.side = o.side || THREE.FrontSide; return m }
  const add = (g, m, o = {}) => { const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = !!o.cast; scene.add(me); return me }

  let water = null
  if (boat) {
    water = makeWater(L, { y: 0, color: waterOf(setting, C, look.night) })
    // Берега: внутри поле, снаружи кольцо суши; низкий откос к воде.
    const bank = mix(C.ground, C.path, 0.25)
    add(ribbon(inSide * (wall + 0.4), inSide * (wall + 0.4), () => 0.35, () => 0.35), mat(bank))
    const fanPos = [], fanIdx = []
    fanPos.push(cx, 0.35, cz)
    for (let i = 0; i <= n; i++) { const p = pts[i % n]; fanPos.push(p.x + p.rx * inSide * (wall + 0.4), 0.35, p.z + p.rz * inSide * (wall + 0.4)); if (i) fanIdx.push(0, i, i + 1) }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fanPos, 3)); fg.setIndex(fanIdx); fg.computeVertexNormals()
    add(fg, mat(bank, { side: THREE.DoubleSide }))
    add(ribbon(-inSide * (wall + 0.4), -inSide * (wall + 90), () => 0.35, () => 0.35), mat(bank, { side: THREE.DoubleSide }))
    for (const sg of [1, -1]) add(ribbon(sg * (wall + 0.4), sg * (wall - 0.6), () => 0.35, () => -0.6), mat(shade(bank, -0.15), { side: THREE.DoubleSide }))
  } else {
    // Обочина и насыпь: обочина чуть ниже полотна, откос до земли там, где трасса поднялась.
    const shoulder = setting === 'desert' ? shade(C.path, -0.05) : setting === 'space' ? shade(C.ground, -0.1) : mix(C.ground, C.path, 0.35)
    add(ribbon(-wall, wall, 0.015, 0.015, { step: 1 }), mat(shoulder))
    const bank = mix(C.ground, C.rock, 0.25)
    for (const sg of [-1, 1]) add(ribbon(sg * wall, (p) => sg * (wall + 0.4 + p.y * 0.9), 0.015, (p) => (p.y > 0.08 ? -0.4 : 0.005)), mat(bank, { side: THREE.DoubleSide }))
    // Полотно: текстура покрытия набора (look3d-tex.js); снег и лёд тем же рисунком своего цвета.
    const surf = T.track.surface, kind = KIND[surf]
    const texLook = PATH[surf] || T.track.color ? { ...look, palette: { ...C, path: T.track.color || PATH[surf] } } : look
    const tex = roadTexture(texLook, kind, 3)
    const rm = mat('#ffffff')
    rm.map = tex.map
    if (tex.alpha) rm.alphaTest = 0.5
    if (tex.emissive) { rm.emissive = new THREE.Color('#ffffff'); rm.emissiveMap = tex.emissive; rm.emissiveIntensity = look.night ? 1.2 : 0.6 }
    rm.polygonOffset = true; rm.polygonOffsetFactor = -2; rm.polygonOffsetUnits = -2
    add(ribbon(-half, half, 0.05, 0.05), rm)
    // Бордюры на поворотах: красно-белые полосы по краям полотна (только там, где трасса гнётся).
    if (surf === 'asphalt' || surf === 'stone' || surf === 'metal' || surf === 'neon' || surf === 'ice') {
      const pos = [], col = [], c = new THREE.Color()
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n]
        if (Math.max(p.k, pts[(i + 4) % n].k, pts[(i - 4 + n) % n].k) < 0.035) continue
        c.set(Math.floor(p.s / 2) % 2 ? '#ffffff' : C.danger)
        for (const sg of [-1, 1]) {
          const a = sg * (half - 0.7), b = sg * (half + 0.15)
          const v = [[p, a], [q, a], [p, b], [q, a], [q, b], [p, b]]
          for (const [r, o] of sg > 0 ? v : v.reverse()) { pos.push(r.x + r.rx * o, r.y + 0.075, r.z + r.rz * o); col.push(c.r, c.g, c.b) }
        }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
        const m = styleMaterial({ ...look, rim: 0 }); m.side = THREE.DoubleSide
        add(g, m)
      }
    }
    // Стенки по сеттингу или вехи без них.
    if (T.track.rails) {
      const rail = { modern: ['#e9ecf2', C.danger], medieval: [C.rock, shade(C.rock, 0.15)], fantasy: [mix(C.rock, C.scenery, 0.3), C.accent], nature: [C.wood, shade(C.wood, 0.2)], desert: [mix(C.path, C.rock, 0.5), C.accent], underwater: [C.rock, C.scenery], space: ['#5d6577', C.accent], cyberpunk: ['#1d2033', C.accent], retro: ['#26113f', C.danger] }[setting] || ['#d8dce4', C.danger]
      const hgt = setting === 'medieval' ? 1.1 : 0.75
      for (const sg of [-1, 1]) {
        add(ribbon(sg * wall, sg * wall, 0, hgt), mat(rail[0], { side: THREE.DoubleSide }), { cast: true })
        add(ribbon(sg * (wall - 0.25), sg * (wall + 0.25), hgt, hgt), mat(rail[0]))
        const top = ribbon(sg * (wall - 0.27), sg * (wall + 0.27), hgt * 0.55, hgt * 0.55 + 0.12)
        const tm = mat(rail[1], { side: THREE.DoubleSide })
        if (look.night || setting === 'cyberpunk' || setting === 'retro' || setting === 'space') { tm.emissive = new THREE.Color(rail[1]); tm.emissiveIntensity = 0.9 }
        add(top, tm)
      }
    }
  }
  // Вехи и буйки вдоль краёв (без стенок или у лодки).
  const markers = []
  if (boat || !T.track.rails) {
    const kinds = boat ? null : era === 'old' ? 'barrel' : setting === 'desert' ? 'rock' : 'cone'
    for (let s = 0; s < track.L; s += boat ? 7 : 9) {
      const p = track.at(s)
      for (const sg of [-1, 1]) {
        const off = sg * (boat ? half + 0.6 : wall - 0.3), x = p.x + p.rx * off, z = p.z + p.rz * off
        let o
        if (boat) { o = L.model([P('ball', Math.floor(s / 7) % 2 ? '#ffffff' : C.danger, [0.35, 0.35, 0.35], [0, 0.2, 0]), P('cyl', '#3a3f4f', [0.04, 0.35, 0.04], [0, 0.6, 0])]); o.userData.bob = Math.random() * 6 }
        else if (kinds === 'cone') o = L.model(cone(C))
        else o = L.prop(kinds, { size: kinds === 'rock' ? 0.5 : 0.6 })
        o.position.set(x, p.y, z)
        markers.push(o)
      }
    }
  }

  // ---------- старт, отметки, ускорители, трамплины ----------
  const yawAt = (q) => Math.atan2(-q.tx, -q.tz)
  {
    const q = track.at(0)
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32
    const x = cv.getContext('2d')
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#1d1f26'; x.fillRect(i * 8, j * 8, 8, 8) }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace
    const m = mat('#ffffff'); m.map = tx; m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4
    const line = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 1.6), m)
    line.rotation.set(-Math.PI / 2, 0, 0); line.rotation.order = 'YXZ'; line.rotation.y = yawAt(q)
    line.position.set(q.x, q.y + 0.09, q.z)
    if (!boat) scene.add(line)
    const gate = L.prop('gate', { text: X.finish.toUpperCase(), w: half * 2 + 1.5 })
    gate.position.set(q.x, boat ? 0.3 : q.y, q.z); gate.rotation.y = yawAt(q)
  }
  const gates = []
  if (T.goal.type === 'time') track.gates.forEach((g) => {
    if (g.s === 0) return
    const q = track.at(g.s), o = L.prop('gate', { text: '+' + sim.bonus, tone: 'good', w: half * 2 + 1 })
    o.position.set(q.x, boat ? 0.3 : q.y, q.z); o.rotation.y = yawAt(q)
    gates.push(o)
  })
  {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128
    const x = cv.getContext('2d')
    x.fillStyle = '#000000'; x.fillRect(0, 0, 64, 128)
    x.fillStyle = '#ffffff'
    for (let k = 0; k < 3; k++) { const y = 20 + k * 36; x.beginPath(); x.moveTo(8, y + 22); x.lineTo(32, y); x.lineTo(56, y + 22); x.lineTo(56, y + 34); x.lineTo(32, y + 12); x.lineTo(8, y + 34); x.fill() }
    const tx = new THREE.CanvasTexture(cv)
    for (const pad of track.pads) {
      const q = track.at(pad.s), m = new THREE.MeshBasicMaterial({ color: C.accent, alphaMap: tx, transparent: true, depthWrite: false, toneMapped: false })
      const o = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.6), m)
      o.rotation.order = 'YXZ'; o.rotation.set(-Math.PI / 2, yawAt(q), 0)
      o.position.set(q.x + q.rx * pad.off, (boat ? 0.15 : q.y) + 0.1, q.z + q.rz * pad.off)
      o.renderOrder = 3
      scene.add(o)
      o.userData.pad = true
      markers.push(o)
    }
  }
  for (const rp of track.ramps) {
    // Полосатая кромка трамплина и опора под ней.
    const q = track.at(rp.s1 - 0.6), lip = track.heightAt(rp.s1 - 0.6)
    const stripes = []
    for (let k = -3; k <= 3; k++) stripes.push(P('box', k % 2 ? '#1d1f26' : '#ffd23c', [half / 7, 0.03, 0.55], [(k * half * 2) / 7, 0, 0]))
    const o = L.model(stripes)
    o.position.set(q.x, lip + 0.08, q.z); o.rotation.order = 'YXZ'; o.rotation.y = yawAt(q)
    o.rotation.x = Math.atan2(rp.top * 1.6 / (rp.s1 - rp.s0), 1)
    const sup = L.model([P('box', mix(C.rock, C.wood, 0.4), [half, lip / 2, 0.4], [0, lip / 2, 0])])
    sup.position.set(q.x, q.y - track.heightAt(rp.s1 - 0.6) + track.heightAt(rp.s1 + 3) - 0.02, q.z); sup.rotation.y = yawAt(q)
  }

  // ---------- бонусы и препятствия ----------
  function itemMesh(kind, x, y, z) {
    const o = kind === 'coin' ? L.prop('coin', { at: [x, y, z] }) : kind === 'repair' ? L.prop('heart', { at: [x, y, z] }) : L.model(canister(C))
    if (kind === 'boost') { o.position.set(x, y, z); o.userData.own = true; o.scale.setScalar(1.3) }
    return o
  }
  const items = track.items.map((it) => {
    const q = track.at(it.s)
    return itemMesh(it.kind, q.x + q.rx * it.off, (boat ? 0.2 : q.y) + 1, q.z + q.rz * it.off)
  })
  // Бонусы своего кода (act.spawn, S.extra): предмет на каждый, прячется после подбора, уходит с новым забегом.
  const extra = new Map()
  const obst = track.obstacles.map((ob) => {
    const q = track.at(ob.s), x = q.x + q.rx * ob.off, z = q.z + q.rz * ob.off
    const o = boat ? L.model([P('rock', C.rock, [0.8, 0.5, 0.8], [0, 0.2, 0])]) : era === 'old' ? L.prop('barrel', { size: 0.8 }) : era === 'future' ? L.prop('crate', { size: 0.8 }) : L.model(cone(C))
    o.position.set(x, boat ? 0 : q.y, z)
    return o
  })

  // ---------- окружение ----------
  const dummy = new THREE.Object3D(), rnd = rng(T.seed * 17 + 3)
  // В снег без цветов и травы, у деревьев, кустов и камней белые шапки (genre-behind-sky.js).
  const kinds = NEON ? ['building', 'building', 'building'] : weatherKinds(SCENE[setting] || SCENE.nature, T), bands = kinds.map(() => []), snow = T.weather === 'snow'
  const R = track.radius + 55
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    const nr = track.near(x, z, null)
    const k = Math.floor(rnd() * kinds.length), kind = kinds[k]
    const big = /mesa|building|castle|tower/.test(kind) ? 7 : 0
    // Камера сверху и в изометрии: деревья и дома дальше от полотна, не закрывают его.
    if (Math.abs(nr.off) < wall + 2.5 + big + (FIX ? 3 : 0) + (NEON ? 16 : 0)) continue
    // Лодка: на берегах, не на воде.
    if (boat && Math.abs(nr.off) < wall + 1 + big) continue
    bands[k].push([x, boat ? 0.35 : 0, z, (0.8 + rnd() * 0.7) * (big ? 1.2 : 1), rnd() * 6])
  }
  kinds.forEach((kind, i) => {
    const list = bands[i]
    if (!list.length) return
    let g
    try { g = L.parts.geometry(kind, 30 + i) } catch (_) { return }
    if (snow) snowCap(g)
    const im = new THREE.InstancedMesh(g, g.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(g), list.length)
    list.forEach(([x, y, z, s, r], j) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); im.setMatrixAt(j, dummy.matrix) })
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false
    scene.add(im)
    const hg = g.userData.hullGeo || (g.userData.leafy ? null : g)
    if (L.parts.hull && hg) { const h = new THREE.InstancedMesh(hg, L.parts.hull, list.length); h.instanceMatrix = im.instanceMatrix; h.frustumCulled = false; scene.add(h) }
  })
  if (NEON) neonSide()
  // Фонари вдоль трассы ночью и в городе.
  if (!boat && !NEON && (look.night || setting === 'modern' || setting === 'cyberpunk')) {
    const list = []
    for (let s = 6; s < track.L; s += 26) { const q = track.at(s), sg = (Math.floor(s / 26) % 2) * 2 - 1; list.push([q.x + q.rx * sg * (wall + 1.2), q.y, q.z + q.rz * sg * (wall + 1.2)]) }
    const g = L.parts.geometry('lamp', 9)
    const im = new THREE.InstancedMesh(g, L.parts.materialFor(g), list.length)
    list.forEach(([x, y, z], j) => { dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1.2); dummy.updateMatrix(); im.setMatrixAt(j, dummy.matrix) })
    im.frustumCulled = false
    scene.add(im)
  }

  // Неоновая обочина: тротуар с кромкой, фонари и пальмы у дороги, дома рядами. Каждый вид одним набором экземпляров.
  function neonSide() {
    const side = 9, glow = look.night ? C.accent : mix(C.accent, '#ffffff', 0.2)
    const walk = mat(mix('#2c1a55', C.ground, 0.2), { side: THREE.DoubleSide }), lot = mat(mix('#0c0718', C.ground, 0.15), { side: THREE.DoubleSide })
    for (const [m, f] of [[walk, -1], [lot, -0.5]]) { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f }
    const edge = basicGlow(glow), curb = basicGlow(C.danger)
    // Полосы лежат на земле за откосом насыпи (на подъёме трассы не висят над нижним её участком) и не шире радиуса
    // поворота: на крутом изгибе внутренняя полоса иначе перехлестнулась бы сама с собой. Предел сглажен вдоль
    // трассы, чтобы кромка не прыгала.
    const win = (arr, r, f) => arr.map((_, i) => { let v = f === 'min' ? Infinity : 0; for (let d = -r; d <= r; d++) { const x = arr[(i + d + n) % n]; v = f === 'min' ? Math.min(v, x) : v + x } return f === 'min' ? v : v / (2 * r + 1) })
    // Радиус поворота по точкам (угол между касательными через 4 точки на длину дуги) и сторона, куда трасса
    // поворачивает: только там полоса упирается в центр поворота.
    const bendR = pts.map((p, i) => {
      const a = pts[(i - 4 + n) % n], b = pts[(i + 4) % n], ang = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz))
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      return [ang > 1e-4 ? len / ang : 1e4, Math.sign((b.tx - a.tx) * p.rx + (b.tz - a.tz) * p.rz)]
    })
    const lim = {}
    for (const sg of [-1, 1]) lim[sg] = win(win(bendR.map(([r, t]) => (t === sg ? Math.min(60, r * 0.85) : 60)), 10, 'min'), 10, 'avg')
    const idx = new Map(pts.map((p, i) => [p, i]))
    const foot = (p) => wall + 0.5 + p.y * 0.9
    const cap = (p, off, sg) => Math.max(foot(p), Math.min(off + p.y * 0.9, lim[sg][idx.get(p)]))
    const flat = (y) => () => y
    for (const sg of [-1, 1]) {
      add(ribbon((p) => sg * foot(p), (p) => sg * cap(p, wall + side, sg), flat(0.03), flat(0.03)), walk)
      add(ribbon((p) => sg * cap(p, wall + side - 0.25, sg), (p) => sg * cap(p, wall + side, sg), flat(0.035), flat(0.035)), sg === inSide ? curb : edge)
      // Квартал за тротуаром: тёмная земля под домами вместо светящейся сетки.
      add(ribbon((p) => sg * cap(p, wall + side, sg), (p) => sg * cap(p, wall + side + 22, sg), flat(0.02), flat(0.02), { step: 2 }), lot)
    }
    // Место у дороги свободно: ни своя, ни соседняя часть трассы не ближе, чем нужно.
    const free = (x, z, s, min) => Math.abs(track.near(x, z, s).off) > min && Math.abs(track.near(x, z, null).off) > min
    const lamps = [], palms = [], homes = [[], [], [], []]
    for (let s = 4; s < track.L - 4; s += 6.5) {
      const q = track.at(s), k = Math.round(s / 6.5)
      if (s < 12 || s > track.L - 10 || track.ramps.some((r) => s > r.s0 - 4 && s < r.s1 + 6)) continue
      for (const sg of [-1, 1]) {
        // На земле за откосом насыпи: на подъёме трассы пальмы и дома не висят в воздухе.
        const at = (off) => { off += q.y * 0.9; return [q.x + q.rx * sg * off, 0, q.z + q.rz * sg * off] }
        if ((k + (sg > 0 ? 0 : 2)) % 4 === 0) { const p = at(wall + 1.4); if (free(p[0], p[2], s, wall + 1)) lamps.push([...p, 1.3, Math.atan2(-q.rx * sg, -q.rz * sg)]) }
        else if ((k + (sg > 0 ? 1 : 3)) % 2 === 0) { const p = at(wall + 4 + rnd() * 3.5); if (free(p[0], p[2], s, wall + 3)) palms.push([...p, 1.05 + rnd() * 0.45, rnd() * 6]) }
        // Дома за тротуаром двумя рядами: высота разная, огни в окнах.
        if (k % 2 === 0) for (const off of [wall + side + 4.5 + rnd() * 2, wall + side + 13 + rnd() * 5]) { const p = at(off); if (free(p[0], p[2], s, wall + side + 2.5)) homes[Math.floor(rnd() * 4)].push([...p, 1.1 + rnd() * 0.8, Math.atan2(q.tx, q.tz)]) }
      }
    }
    const put = (g, list, o = {}) => {
      if (!list.length) return
      const im = new THREE.InstancedMesh(g, g.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(g), list.length)
      list.forEach(([x, y, z, sc, r], j) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(sc); dummy.updateMatrix(); im.setMatrixAt(j, dummy.matrix) })
      im.castShadow = !!o.cast; im.receiveShadow = true; im.frustumCulled = false
      scene.add(im)
      const hg = g.userData.hullGeo || (g.userData.leafy ? null : g)
      if (o.hull && L.parts.hull && hg) { const h = new THREE.InstancedMesh(hg, L.parts.hull, list.length); h.instanceMatrix = im.instanceMatrix; h.frustumCulled = false; scene.add(h) }
    }
    put(L.parts.geometry('lamp', 9), lamps)
    put(L.parts.geometry('palm', 5), palms, { cast: true, hull: true })
    homes.forEach((list, i) => put(L.parts.geometry('building', 40 + i * 7, { h: 3 + i * 1.6 }), list, { cast: true, hull: true }))
  }
  function basicGlow(color) { const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide }); m.polygonOffset = true; m.polygonOffsetFactor = -1.5; m.polygonOffsetUnits = -1.5; return m }

  // ---------- машины ----------
  // Свой вид из деталей темы: машина игрока и водитель, соперник (rivals[i].model), погоня (chaser.model).
  // Силуэт легковой (look3d-ride.js): игрок спорткар, соперники и поток по кругу маслкар, купе, пикап, спорткар.
  const BODY = ['muscle', 'coupe', 'pickup', 'sport']
  const bodyOf = (c) => (c.role === 'player' ? T.vehicle.body || 'sport' : (T.rivals[c.id - 1] || {}).body || BODY[(c.id + 3) % 4])
  const modelOf = (c) => (c.role === 'player' ? T.vehicle.model : c.role === 'chaser' ? T.chaser.model : (T.rivals[c.id - 1] || {}).model) || null
  const cars = sim.S.cars.map((c) => {
    const o = ride(L, { kind: c.kind, color: c.color, body: bodyOf(c), stripes: c.role === 'player' ? true : undefined, driver: c.role === 'player' ? T.vehicle.driver : undefined, model: modelOf(c), driverModel: c.role === 'player' ? T.vehicle.driverModel : null })
    if (CAR_K !== 1) o.scale.setScalar(CAR_K)
    if (c.role === 'chaser' && T.chaser.siren) {
      const bar = new THREE.Group()
      const red = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.25), new THREE.MeshBasicMaterial({ color: '#ff2a3a', toneMapped: false }))
      const blue = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.25), new THREE.MeshBasicMaterial({ color: '#2a6bff', toneMapped: false }))
      red.position.x = -0.25; blue.position.x = 0.25
      bar.add(red, blue); bar.position.set(0, c.kind === 'truck' ? 2.75 : c.kind === 'hover' ? 1.25 : 1.52, 0.3)
      o.add(bar); o.userData.siren = [red, blue]
    }
    return o
  })
  const smokeT = cars.map(() => 0)
  // Крен кузова и клевок (только вид): прошлая скорость каждой машины для замедления.
  const lastV = cars.map(() => 0)
  // След шин: тёмные полоски от задних колёс, пока машина скользит. Запас по кругу (старые места занимают новые),
  // один набор экземпляров на все машины. На воде следа нет (там пена).
  const SKID = 320, skidStep = 0.8
  const skids = boat ? null : new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: NEON ? '#000000' : mix(C.path, '#000000', 0.65), transparent: true, opacity: NEON ? 0.55 : 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), SKID)
  if (skids) { skids.count = 0; skids.frustumCulled = false; skids.renderOrder = 2; scene.add(skids) }
  let skidN = 0
  const skidAt = cars.map(() => null)
  function skid(i, c, o) {
    const was = skidAt[i], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), back = 1.15 * CAR_K, side = 0.72 * CAR_K
    const at = [o.position.x - fx * back, o.position.z - fz * back]
    if (was && Math.hypot(at[0] - was[0], at[1] - was[1]) < skidStep) return
    skidAt[i] = at
    if (!was) return
    const len = Math.min(2.5, Math.hypot(at[0] - was[0], at[1] - was[1])), yaw = Math.atan2(at[0] - was[0], at[1] - was[1])
    for (const sg of [-1, 1]) {
      dummy.position.set((at[0] + was[0]) / 2 + rx * side * sg, o.position.y + 0.075, (at[1] + was[1]) / 2 + rz * side * sg)
      dummy.rotation.set(0, yaw, 0); dummy.scale.set(CAR_K, 1, len); dummy.updateMatrix()
      skids.setMatrixAt(skidN, dummy.matrix); skidN = (skidN + 1) % SKID
    }
    skids.count = Math.max(skids.count, skidN === 0 ? SKID : Math.min(SKID, skids.count + 2)); skids.instanceMatrix.needsUpdate = true
  }
  cars[0].userData.paint = T.vehicle.color
  if (FIX && FIX.xray) silhouette(cars[0], C.accent)
  // Цвет машины игрока: в сетевой гонке цвет места в комнате (genre-behind-net.js), иначе цвет темы. Свой вид
  // из деталей (vehicle.model) не перекрашивается, его различают имя над машиной и точка на карте.
  function paint(color) {
    const was = cars[0]
    if (T.vehicle.model || !color || was.userData.paint === color) return
    if (was.userData.baked) { was.userData.car.setColor(color); was.userData.paint = color; return }
    const o = ride(L, { kind: T.vehicle.kind, color, body: T.vehicle.body || 'sport', stripes: true, driver: T.vehicle.driver, driverModel: T.vehicle.driverModel })
    o.userData.paint = color
    if (CAR_K !== 1) o.scale.setScalar(CAR_K)
    if (FIX && FIX.xray) silhouette(o, C.accent)
    o.position.copy(was.position); o.rotation.copy(was.rotation)
    L.remove(was)
    cars[0] = o
  }

  // Машины Mr.doob (look3d-cars.js): пришли модели — легковые и грузовики игры меняются на них под длину машины игры
  // (физика и размеры прежние); своя модель темы (model) остаётся. Прежние кузова — ?gcars=0, стили neon и voxel.
  const BAKED = { sport: 'sedan', coupe: 'sedan', muscle: 'suv', pickup: 'pickup' }
  const bakedOf = (c) => (c.kind === 'truck' ? 'van' : c.role === 'chaser' && T.chaser.siren ? 'police' : BAKED[bodyOf(c)] || 'sedan')
  const swapOk = (c) => !modelOf(c) && (c.kind === 'car' || c.kind === 'truck')
  function bakedRide(c, i) {
    const was = cars[i], v = carRide(bakedOf(c), { length: c.kind === 'truck' ? 5.2 : 4.4, color: i === 0 ? was.userData.paint || c.color : c.color, night: L.real ? L.real.time === 'night' : !!look.night, truck: c.kind === 'truck', touch: i !== 0 && L.quality !== 'high' })
    if (!v) return
    v.rotation.order = 'YXZ'; scene.add(v); L.animate(v)
    if (CAR_K !== 1) v.scale.setScalar(CAR_K)
    v.position.copy(was.position); v.rotation.copy(was.rotation)
    if (was.userData.siren) {
      // Полиция: мигалка своей модели (свечение), у прочих — прежняя планка на крыше.
      const lamp = (nm, k) => { const m = v.getObjectByName(nm); return m && { set visible(on) { m.material.emissiveIntensity = on ? k : 0.15 } } }
      const own = [lamp('lamp_bar_red', 6), lamp('lamp_bar_blue', 7)]
      if (own[0] && own[1]) v.userData.siren = own
      else { const bar = was.userData.siren[0].parent; bar.position.y = v.userData.roof + 0.04; v.add(bar); v.userData.siren = was.userData.siren }
    }
    if (i === 0) { v.userData.paint = was.userData.paint; if (FIX && FIX.xray) silhouette(v, C.accent) }
    v.visible = was.visible; v.userData.gone = was.userData.gone
    L.remove(was)
    cars[i] = v
  }
  if (carsOn(look) && !boat) {
    const need = [...new Set(sim.S.cars.filter(swapOk).map(bakedOf))]
    if (need.length) loadCarTypes(L, need).then(() => sim.S.cars.forEach((c, i) => { if (swapOk(c) && cars[i]) bakedRide(c, i) }))
  }

  // ---------- камера за спиной ----------
  const cam = { pos: new THREE.Vector3(), at: new THREE.Vector3(), yaw: 0, dist: 8, first: true, fov: 58, shake: 0 }
  const fcam = FIX ? fixedCam(L, FIX) : null, lead = [0, 0]
  function camera(dt) {
    const c = sim.S.cars[0], o = cars[0]
    const portrait = L.camera.aspect < 1
    const sp = Math.abs(c.speed) / 30, boost = c.boostT > 0 ? 1 : 0
    if (fcam) {
      // Точка взгляда впереди машины по её скорости: дорога впереди в кадре; на скорости камера выше.
      const k = cam.first ? 1 : Math.min(1, dt * 2.5)
      lead[0] += (c.vx * FIX.lead - lead[0]) * k; lead[1] += (c.vz * FIX.lead - lead[1]) * k
      cam.first = false
      fcam.place(o.position.x, boat ? 0 : o.position.y, o.position.z, (portrait ? 1.3 : 1) + (Math.min(1.5, sp) * FIX.speed) / FIX.dist, dt, lead[0], lead[1])
      return
    }
    // Нос машины и камера: поворот камеры за носом плавно, в заносе вид чуть сбоку.
    let dy = c.yaw - cam.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    cam.yaw += dy * Math.min(1, dt * (cam.first ? 99 : 4.2))
    cam.dist += ((portrait ? 10.5 : 7.6) + sp * 2.4 - cam.dist) * Math.min(1, dt * 0.8 + (cam.first ? 1 : 0))
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), h = (portrait ? 4.2 : 3.1) + sp * 0.4
    const want = new THREE.Vector3(o.position.x - fx * cam.dist, o.position.y + h, o.position.z - fz * cam.dist)
    // Камера не ниже полотна под ней.
    const nr = track.near(want.x, want.z, c.s)
    want.y = Math.max(want.y, (boat ? 0 : track.heightAt(nr.s)) + 1.2)
    const look = new THREE.Vector3(o.position.x + fx * 5, o.position.y + 1.1, o.position.z + fz * 5)
    const k = cam.first ? 1 : Math.min(1, dt * 6)
    cam.pos.lerp(want, k); cam.at.lerp(look, cam.first ? 1 : Math.min(1, dt * 9))
    cam.first = false
    L.camera.position.copy(cam.pos)
    L.camera.lookAt(cam.at)
    const fov = (portrait ? 66 : 58) + sp * 6 + boost * 7
    if (Math.abs(L.camera.fov - fov) > 0.05) { L.camera.fov += (fov - L.camera.fov) * Math.min(1, dt * 4); L.camera.updateProjectionMatrix() }
  }

  let clock = 0
  function sync(dt) {
    clock += dt
    const S = sim.S
    // Сетевая гонка без компьютерных соперников: их машины спрятаны (в одиночной игре список полный).
    cars.forEach((o, i) => { const off = i >= S.cars.length; if (off !== !!o.userData.gone) { o.userData.gone = off; o.visible = !off } })
    S.cars.forEach((c, i) => {
      const o = cars[i]
      o.position.set(c.x, boat ? 0.05 : c.y, c.z)
      o.rotation.y = c.yaw
      const q = track.at(c.s), slope = (track.heightAt(c.s + 1) - track.heightAt(c.s - 1)) / 2
      const along = -Math.sin(c.yaw) * q.tx - Math.cos(c.yaw) * q.tz
      const pitch = c.air ? Math.atan2(c.vy, Math.max(6, Math.abs(c.speed))) * 0.6 : Math.atan(slope * along)
      // Клевок при торможении и присед при разгоне, крен наружу в повороте (только вид, в воздухе нет).
      const dv = dt > 0 ? (c.speed - lastV[i]) / dt : 0
      lastV[i] = c.speed
      // Кузов сам приседает и кренится по движению (look3d-ride.js); здесь добавка от тормоза, руля и скольжения.
      const dive = c.air ? 0 : clamp(-dv * 0.0025, -0.03, 0.045)
      o.rotation.x += (pitch - dive - o.rotation.x) * Math.min(1, dt * 10)
      const lean = c.air || c.kind === 'bike' ? 0 : clamp(c.ang * Math.abs(c.speed) * 0.0016 + (c.slip || 0) * 0.04 * Math.sign(c.ang), -0.065, 0.065)
      o.rotation.z += (lean - o.rotation.z) * Math.min(1, dt * 8)
      // След шин, пока машина скользит по полотну (рядом с игроком).
      const sliding = !c.air && ((c.slip || 0) > 0.18 || c.drift || c.hand) && Math.abs(c.speed) > 6 && Math.abs(c.off) < half + 1
      if (skids && sliding && (i === 0 || Math.hypot(c.x - S.cars[0].x, c.z - S.cars[0].z) < 70)) skid(i, c, o)
      else skidAt[i] = null
      if (o.userData.tick2) o.userData.tick2(dt, c.speed, c.steerOut)
      if (o.userData.siren) { const on = Math.floor(clock * 5) % 2; o.userData.siren[0].visible = !!on; o.userData.siren[1].visible = !on }
      // Дым в заносе и пыль на обочине, пена за лодкой.
      if ((smokeT[i] -= dt) <= 0 && Math.abs(c.speed) > 6) {
        // Дым мелкий и низкий: камера сразу за машиной, крупные клубы закрыли бы дорогу.
        if (c.drift || c.hand || (c.slip || 0) > 0.3) { smokeT[i] = c.drift || c.hand ? 0.1 : 0.16; L.fx.smoke(o, { count: 1, color: boat ? '#ffffff' : ['sand', 'dirt', 'snow'].includes(T.track.surface) ? mix(C.path, '#ffffff', 0.35) : undefined, size: 0.12, up: 0.4, life: 0.45, speed: 0.8 }) }
        else if (i === 0 && Math.abs(c.off) > half && !boat && !c.air) { smokeT[i] = 0.12; L.fx.burst([o.position.x + Math.sin(c.yaw) * 1.6, o.position.y + 0.2, o.position.z + Math.cos(c.yaw) * 1.6], { color: mix(C.path, '#ffffff', 0.3), count: 2, speed: 1, up: 0.6, life: 0.5, gravity: 0.5, size: 0.3, grow: 0.8, drag: 3 }) }
        else if (boat && i === 0) { smokeT[i] = 0.07; L.fx.burst([o.position.x + Math.sin(c.yaw) * 2, 0.2, o.position.z + Math.cos(c.yaw) * 2], { colors: ['#ffffff', '#cfefff'], count: 2, speed: 1.2, up: 1, life: 0.6, gravity: -3, size: 0.3 }) }
      }
    })
    items.forEach((o, i) => { o.visible = S.items[i] <= S.t; if (o.userData.own) o.rotation.y += dt * 2 })
    for (const it of S.extra) {
      let o = extra.get(it)
      if (!o) { o = itemMesh(it.kind, it.x, (boat ? 0.2 : it.y) + 1, it.z); extra.set(it, o) }
      o.visible = it.on
      if (o.userData.own) o.rotation.y += dt * 2
    }
    track.obstacles.forEach((_, i) => { obst[i].visible = S.obst[i] <= S.t })
    for (const m of markers) if (m.userData.bob !== undefined) m.position.y = Math.sin(clock * 2 + m.userData.bob) * 0.1
    if (water) water.update(dt, L.camera.position.x, L.camera.position.z)
    camera(dt)
  }
  function reset() { cam.first = true; if (skids) { skids.count = 0; skidN = 0; skidAt.fill(null) } lastV.fill(0); if (fcam) fcam.reset(); for (const o of extra.values()) L.remove(o); extra.clear(); sync(0) }
  return { sync, reset, paint, cars, items, obst, gates, camera: cam, player: () => cars[0], inSide, center: [cx, cz] }
}
