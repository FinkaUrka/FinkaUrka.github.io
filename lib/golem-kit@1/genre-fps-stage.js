/*
 * genre-fps-stage.js: неподвижная сцена уровня движка genre-fps.js на look3d.
 *
 *   const stage = buildStage(L, T, sim)   // { doors, key, keyBeam, exit, obj, ring, barrels, update(dt, time) }
 *
 * Стены, ящики, потолок и светильники одной склейкой деталей (L.parts.mesh: один-два вызова отрисовки на весь
 * уровень, обводка и текстуры библиотеки по меткам wall, wood, metal). Стены прямоугольниками из клеток (жадное
 * слияние), высота по форме: под крышей до потолка, во дворе и пещере выше прыжка, дома кварталов с окнами.
 * Пол: плитка под крышей, мостовая на улицах (текстура библиотеки, если нарисована), иначе земля сеттинга.
 * Двери отдельными мешами (уходят вверх), запертая цвета опасности со значком ключа; ключ, выход со столбом света,
 * объект защиты (свой из темы или по эпохе), взрывные бочки; снаружи окружение сеттинга кольцом.
 */
import { P } from './look3d-base.js'
import { CS, WALL_H, CRATE_H, WALL, CRATE } from './genre-fps-level.js'
import { realKit, realLamps, realFloor, realTag } from './genre-fps-real.js'
import { carsOn, parkCars } from './look3d-cars.js'
import { dressTac } from './genre-fps-tac-dress.js'

const OUT_H = 4.4
// Вид по эпохе: стена, пол, потолок, ящик, свет (у будущего металл и холодный свет).
function kitOf(T, Pl, mix) {
  const era = T.era, roof = T.level.roof
  const k = era === 'future' ? { wall: '#5d6680', trim: '#2f3444', floor: '#4a5164', ceil: '#2a2e3a', crate: '#6b7385', band: Pl.accent, light: '#bfe8ff', surf: 'metal', crateSurf: 'metal' }
    : era === 'old' ? { wall: mix(Pl.rock, '#ffffff', 0.15), trim: mix(Pl.rock, '#000000', 0.35), floor: mix(Pl.rock, '#3a3028', 0.4), ceil: Pl.wood, crate: Pl.wood, band: mix(Pl.wood, '#000000', 0.4), light: '#ffcf7a', surf: 'wall', crateSurf: 'wood' }
      : era === 'deep' ? { wall: '#4a6b78', trim: '#2a3f4a', floor: '#3c5560', ceil: '#24343c', crate: '#5d7a6a', band: '#f4c34a', light: '#9fffe8', surf: 'wall', crateSurf: 'metal' }
        : { wall: roof ? '#d8d0c0' : mix(Pl.scenery, '#d8d2c4', 0.6), trim: '#6b6258', floor: roof ? '#9a8f80' : mix(Pl.path || Pl.ground, '#888888', 0.3), ceil: '#e8e2d6', crate: '#b07a46', band: '#5a3a22', light: '#fff4d6', surf: 'wall', crateSurf: 'wood' }
  if (T.level.color) k.wall = T.level.color
  if (T.level.floor) k.floor = T.level.floor
  return k
}
// Прямоугольники из клеток стены (жадно по строкам, потом вниз).
function wallRects(lv) {
  const { W, H, g } = lv, used = new Uint8Array(W * H), out = []
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (g[z * W + x] !== WALL || used[z * W + x]) continue
    let x1 = x
    while (x1 + 1 < W && g[z * W + x1 + 1] === WALL && !used[z * W + x1 + 1]) x1++
    let z1 = z
    for (;;) {
      if (z1 + 1 >= H) break
      let ok = true
      for (let xx = x; xx <= x1; xx++) if (g[(z1 + 1) * W + xx] !== WALL || used[(z1 + 1) * W + xx]) { ok = false; break }
      if (!ok) break
      z1++
    }
    for (let zz = z; zz <= z1; zz++) for (let xx = x; xx <= x1; xx++) used[zz * W + xx] = 1
    out.push([x, z, x1, z1])
  }
  return out
}
// Объект защиты по эпохе: знамя, генератор, реактор, жемчужина.
function defendParts(T, Pl) {
  if (T.era === 'old') return [['cyl', '#8a8378', [1.1, 0.3, 1.1], [0, 0.3, 0]], ['cyl', Pl.wood, [0.09, 1.8, 0.09], [0, 2.3, 0]], ['box', Pl.danger, [0.75, 0.5, 0.04], [0.8, 3.4, 0]], ['ball', Pl.gold, [0.16, 0.16, 0.16], [0, 4.15, 0], null, 1]]
  if (T.era === 'deep') return [['half', '#e8d6c0', [1.1, 0.5, 1.1], [0, 0.25, 0], [Math.PI / 2, 0, 0]], ['ball', '#f8f4ff', [0.5, 0.5, 0.5], [0, 0.75, 0], null, 1]]
  if (T.era === 'future') return [['cyl', '#4a5168', [1.1, 0.35, 1.1], [0, 0.35, 0]], ['cyl', '#2f3340', [0.35, 0.6, 0.35], [0, 1.1, 0]], ['ball', Pl.accent, [0.6, 0.6, 0.6], [0, 1.9, 0], null, 1], ['torus', '#c3cbd8', [0.95, 0.95, 0.5], [0, 1.9, 0], [Math.PI / 2, 0, 0]]]
  return [['box', '#4a4f5c', [1, 0.6, 0.7], [0, 0.6, 0]], ['cyl', '#2f3340', [0.28, 0.45, 0.28], [0.5, 1.6, 0]], ['box', Pl.accent, [0.7, 0.08, 0.72], [0, 0.95, 0], null, 1], ['box', '#f4c34a', [1.02, 0.06, 0.72], [0, 0.3, 0]]]
}
const keyParts = (T, Pl) => (T.era === 'old' || T.era === 'deep'
  ? [['torus', Pl.gold, [0.16, 0.16, 0.22], [0, 0.2, 0], null, 0.6], ['box', Pl.gold, [0.035, 0.3, 0.035], [0, -0.15, 0]], ['box', Pl.gold, [0.1, 0.035, 0.035], [0.08, -0.38, 0]], ['box', Pl.gold, [0.07, 0.035, 0.035], [0.06, -0.26, 0]]]
  : [['box', Pl.accent, [0.22, 0.32, 0.025], [0, 0, 0], null, 0.9], ['box', '#ffffff', [0.18, 0.05, 0.03], [0, 0.14, 0], null, 0.6], ['box', '#2f3340', [0.08, 0.08, 0.03], [0, -0.12, 0]]])
const KEG = {
  old: [['cyl', '#8a5a34', [0.38, 0.48, 0.38], [0, 0.48, 0]], ['cyl', '#3a2a20', [0.4, 0.04, 0.4], [0, 0.2, 0]], ['cyl', '#3a2a20', [0.4, 0.04, 0.4], [0, 0.76, 0]], ['ball', '#ffb347', [0.07, 0.07, 0.07], [0.12, 1.02, 0], null, 1]],
  future: [['cyl', '#4a5168', [0.36, 0.5, 0.36], [0, 0.5, 0]], ['cyl', '#ff5a3a', [0.38, 0.07, 0.38], [0, 0.55, 0], null, 0.9], ['cyl', '#2f3340', [0.3, 0.05, 0.3], [0, 1.02, 0]]],
  now: [['cyl', '#c8352a', [0.37, 0.5, 0.37], [0, 0.5, 0]], ['cyl', '#f4c34a', [0.385, 0.06, 0.385], [0, 0.62, 0]], ['cyl', '#7a1f18', [0.39, 0.04, 0.39], [0, 0.2, 0]], ['cyl', '#7a1f18', [0.39, 0.04, 0.39], [0, 0.98, 0]]],
}

export function buildStage(L, T, sim) {
  const THREE = L.THREE, Pl = L.palette, lv = sim.level, Wd = sim.world, scene = L.scene
  const mix = (a, b, k) => (globalThis.Golem.looks.mix ? globalThis.Golem.looks.mix(a, b, k) : a)
  const K = kitOf(T, Pl, mix), roof = !!lv.roof, streets = lv.layout === 'streets'
  // Реализм (look3d-real.js): у каждой детали своя поверхность (бетон, кирпич, металл, доски...), лампы светят.
  const RL = L.real, RK = RL ? realKit(T, roof) : null
  const wx = Wd.wx, wz = Wd.wz, half = CS / 2
  const pieces = []
  // Слабое устройство и программный WebGL бота (качество low): стены без текстур библиотеки. Стена от первого
  // лица закрывает весь экран, три проекции текстуры на каждый пиксель там стоят половины кадра (8 к/с против 15).
  const tex = L.quality !== 'low' || !!RL
  const box = (color, sx, sy, sz, x, y, z, glow, surf) => { const p = P('flat', color, [sx, sy, sz], [x, y, z], null, glow || 0); if (surf && tex) p.surf = surf; pieces.push(p); return p }
  const R = (() => { let s = 977; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
  // Тактическая карта (lv.tac): дома, укрытия и земля рисует genre-fps-tac-dress.js, стен и ящиков сетки здесь нет.
  const tac = lv.tac ? dressTac(L, T, sim, K, RK) : null
  // Стены: прямоугольники клеток, по краю карты и во дворе выше прыжка; дома улиц с окнами.
  for (const [x0, z0, x1, z1] of tac ? [] : wallRects(lv)) {
    const cx = (wx(x0) + wx(x1)) / 2, cz = (wz(z0) + wz(z1)) / 2, sx = (x1 - x0 + 1) * half, sz = (z1 - z0 + 1) * half
    const edge = x0 === 0 || z0 === 0 || x1 === lv.W - 1 || z1 === lv.H - 1
    const house = streets && !edge && (x1 - x0 + 1) * (z1 - z0 + 1) >= 6
    const h = roof ? WALL_H + 0.1 : house ? 5.5 + Math.floor(R() * 4) * 1.4 : edge ? OUT_H + 0.6 : OUT_H
    const col = house ? [mix(Pl.scenery, '#ffffff', 0.25), mix(K.wall, '#c8b8a0', 0.4), mix(Pl.rock, '#ffffff', 0.3), K.wall][Math.floor(R() * 4)] : K.wall
    box(col, sx, h / 2, sz, cx, h / 2, cz, 0, RK ? (house ? RK.house : RK.wall) : K.surf)
    // Пояс внизу и карниз сверху (снаружи), окна домов.
    box(K.trim, sx + 0.03, 0.12, sz + 0.03, cx, 0.12, cz, 0, RK && RK.trim)
    if (!roof) box(K.trim, sx + 0.12, 0.14, sz + 0.12, cx, h + 0.1, cz, 0, RK && RK.trim)
    if (house) {
      const win = L.look.night || T.time === 'night' || T.time === 'dusk' ? '#ffd98a' : '#7fa8d8', glow = L.look.night || T.time === 'night' || T.time === 'dusk' ? 0.9 : 0.15
      for (let y = 2.4; y < h - 0.8; y += 1.9) {
        for (let t = -sx + 1; t <= sx - 0.6; t += 2) for (const s of [-1, 1]) if (R() < 0.8) box(win, 0.32, 0.45, 0.03, cx + t, y, cz + s * (sz + 0.02), R() < 0.7 ? glow : 0)
        for (let t = -sz + 1; t <= sz - 0.6; t += 2) for (const s of [-1, 1]) if (R() < 0.8) box(win, 0.03, 0.45, 0.32, cx + s * (sx + 0.02), y, cz + t, R() < 0.7 ? glow : 0)
      }
    }
  }
  // Машины площадей (lv.cars, две клетки ящика): модели Mr.doob потоком на тип; ?gcars=0, neon, voxel — ящики как раньше.
  const carCells = new Set(), parked = []
  if (lv.cars && lv.cars.length && carsOn(L.look)) {
    const KINDS = ['sedan', 'suv', 'pickup', 'minivan', 'taxi', 'van', 'sedan', 'police'], COLS = ['#c8352a', '#e8e4da', '#2f5fb0', '#2b2f38', '#9aa2b0', '#3a8a55', '#d8a030']
    // Телефон (ступень ниже high): до трёх машин, прочие места — ящики (укрытие то же).
    lv.cars.slice(0, L.quality === 'high' ? 5 : 3).forEach((c, i) => {
      const x2 = c.hz ? c.x + 1 : c.x, z2 = c.hz ? c.z : c.z + 1
      carCells.add(c.z * lv.W + c.x); carCells.add(z2 * lv.W + x2)
      parked.push({ kind: KINDS[i % KINDS.length], x: (wx(c.x) + wx(x2)) / 2, z: (wz(c.z) + wz(z2)) / 2, a: (c.hz ? Math.PI / 2 : 0) + (c.flip ? Math.PI : 0), color: COLS[(i * 3) % COLS.length], s: (2 * CS - 0.15) / 4.5, cells: [[c.x, c.z], [x2, z2]] })
    })
  }
  // Ящики-укрытия: ящик клетки и обвязка.
  const crateAt = (x, z, out) => {
    const cx = wx(x), cz = wz(z), s = half * 0.86, h = CRATE_H / 2
    const bx = (color, sx, sy, sz, px, py, pz, glow, surf) => { const p = P('flat', color, [sx, sy, sz], [px, py, pz], null, glow || 0); if (surf && tex) p.surf = surf; out.push(p) }
    bx(K.crate, s, h, s, cx, h, cz, 0, RK ? RK[K.crateSurf] : K.crateSurf)
    bx(K.band, s + 0.02, 0.06, s + 0.02, cx, CRATE_H - 0.12, cz, T.era === 'future' ? 0.8 : 0, RK && RK.trim)
    bx(K.band, s + 0.02, 0.06, s + 0.02, cx, 0.14, cz, 0, RK && RK.trim)
  }
  if (parked.length) parkCars(L, parked, { cheap: L.quality !== 'high', maxKinds: L.quality === 'high' ? 0 : 3, night: !!(L.look.night || T.time === 'night'), shadows: L.quality === 'high', fallback: (items) => {
    const out = []
    for (const it of items) for (const [x, z] of it.cells) crateAt(x, z, out)
    const m = L.parts.mesh(out); m.receiveShadow = true; scene.add(m)
  } })
  for (let z = 0; z < lv.H; z++) for (let x = 0; x < lv.W; x++) {
    if (tac || lv.g[z * lv.W + x] !== CRATE || carCells.has(z * lv.W + x)) continue
    const cx = wx(x), cz = wz(z), s = half * 0.86, h = CRATE_H / 2
    box(K.crate, s, h, s, cx, h, cz, 0, RK ? RK[K.crateSurf] : K.crateSurf)
    box(K.band, s + 0.02, 0.06, s + 0.02, cx, CRATE_H - 0.12, cz, T.era === 'future' ? 0.8 : 0, RK && RK.trim)
    box(K.band, s + 0.02, 0.06, s + 0.02, cx, 0.14, cz, 0, RK && RK.trim)
  }
  // Потолок и светильники в серединах больших клеток и над дверями.
  if (roof) {
    const sx = lv.W * half, sz = lv.H * half
    box(K.ceil, sx, 0.1, sz, 0, WALL_H + 0.2, 0, 0, RK && RK.ceil)
    // Балки потолка через 4 м: потолок читается потолком и ночью.
    for (let x = -sx + 2; x < sx; x += 4) box(K.trim, 0.14, 0.12, sz, x, WALL_H - 0.02, 0)
    const lamps = lv.macros.length ? lv.macros.map((m) => [m.x0 + 3, m.z0 + 3]) : []
    if (!lamps.length) for (let z = 3; z < lv.H; z += 5) for (let x = 3; x < lv.W; x += 5) if (lv.g[z * lv.W + x] !== WALL) lamps.push([x, z])
    for (const [x, z] of lamps) { box(K.light, 0.9, 0.05, 0.9, wx(x), WALL_H - 0.1, wz(z), 1); box(K.trim, 1.02, 0.04, 1.02, wx(x), WALL_H - 0.04, wz(z)) }
    if (RL) for (const [x, z] of lamps) RL.lamp([wx(x), WALL_H - 0.45, wz(z)], { color: K.light, intensity: 10, distance: 13, flicker: R() < 0.2 ? 0.6 : 0 })
  }
  // Реализм без крыши: лампы на стенах (кронштейн и плафон), свет каждой в пуле ламп.
  if (RL && !roof && !tac) realLamps(L, lv, Wd, box, K, R)
  const statics = tac ? tac.group : L.parts.mesh(pieces)
  statics.receiveShadow = true
  if (!tac) scene.add(statics)
  // Пол: плитка под крышей, мостовая улиц; иначе земля сеттинга.
  let floor = null
  if (tac) floor = tac.floor
  else if (RL) floor = realFloor(L, T, lv, K, roof, streets)
  else if (roof || streets) {
    floor = new THREE.Mesh(new THREE.PlaneGeometry(lv.W * CS, lv.H * CS), L.mat(K.floor))
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; floor.receiveShadow = true
    scene.add(floor)
    try { if (tex && L.texlib && L.texlib.road) L.texlib.road(floor, { kind: roof ? 'tiles' : 'stone', lanes: 1, width: lv.W * CS, len: lv.H * CS, tile: 4, texLook: L.look }) } catch (_) {}
  }
  // Под крышей солнце мягче, небо (заполняющий свет) сильнее: тени стен есть, пересвета нет.
  if (roof) { if (L.sun) L.sun.intensity *= 0.6; if (L.hemi) L.hemi.intensity *= L.look.night ? 1.6 : 1.3 }
  // Снаружи: окружение сеттинга кольцом за стенами.
  const reach = Math.hypot(lv.W, lv.H) * half
  if (!roof && !tac) L.scenery({ area: reach + 34, clear: reach + 3 })

  // Двери: плита во всю клетку, уходит вверх; запертая цвета опасности со значком ключа.
  const doors = new Map()
  for (const d of Wd.doors.values()) {
    const along = d.axis === 'x', h = (roof ? WALL_H : OUT_H) / 2, col = d.locked ? Pl.danger : mix(K.wall, '#000000', 0.25)
    const sx = along ? 0.12 : half, sz = along ? half : 0.12
    const parts = [['flat', col, [sx, h, sz], [0, h, 0]], ['flat', d.locked ? '#ffffff' : K.trim, [along ? sx + 0.02 : half * 0.9, 0.06, along ? half * 0.9 : sz + 0.02], [0, h, 0], null, d.locked ? 0.9 : 0]]
    if (d.locked) for (const s of [-1, 1]) parts.push(['torus', Pl.gold, [0.16, 0.16, 0.16], along ? [s * 0.14, 1.5, 0] : [0, 1.5, s * 0.14], along ? [0, Math.PI / 2, 0] : null, 1])
    const m = L.model(RK ? realTag(parts, RK.door) : parts, { at: [d.x, 0, d.z] })
    if (d.locked) L.glow(m, Pl.danger, 1.6)
    doors.set(d.cz * lv.W + d.cx, { mesh: m, d, h: h * 2 })
  }
  // Ключ и выход, объект защиты, бочки.
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; scene.add(m); return m }
  const beamOf = (color, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.position.y = 3.5; scene.add(m); return m }
  let key = null, keyBeam = null, exit = null, exitBeam = null, obj = null, ring = null
  if (lv.key && T.objective.type === 'exit') {
    key = L.model(keyParts(T, Pl)); key.scale.setScalar(1.6); L.glow(key, Pl.gold, 2.2)
    key.position.set(wx(lv.key[0]), 1.1, wz(lv.key[1]))
    keyBeam = beamOf(Pl.gold, 0.45); keyBeam.position.x = key.position.x; keyBeam.position.z = key.position.z
    L.model([['cyl', K.trim, [0.4, 0.4, 0.4], [0, 0.4, 0]], ['cyl', Pl.gold, [0.42, 0.04, 0.42], [0, 0.82, 0], null, 0.8]], { at: [key.position.x, 0, key.position.z] })
  }
  if (lv.exit && T.objective.type === 'exit') {
    exit = flat(new THREE.RingGeometry(0.9, 1.25, 40), Pl.accent, 0.85); exit.position.set(wx(lv.exit[0]), 0.04, wz(lv.exit[1]))
    exitBeam = beamOf(Pl.accent, 0.9); exitBeam.position.x = exit.position.x; exitBeam.position.z = exit.position.z
  }
  if (lv.obj && T.objective.type === 'defend') {
    const own = T.objective.model
    obj = L.model(own || defendParts(T, Pl), { at: [wx(lv.obj[0]), 0, wz(lv.obj[1])] })
    obj.scale.setScalar(own ? 1.2 : 1)
    ring = flat(new THREE.RingGeometry(1.45, 1.7, 48), '#2fd06a', 0.85); ring.position.set(obj.position.x, 0.05, obj.position.z)
  }
  const keg = KEG[T.era === 'deep' ? 'future' : T.era] || KEG.now
  const barrels = sim.S.barrels.map((b) => L.model(RK ? realTag(keg, T.era === 'old' ? RK.wood : RK.metal) : keg, { at: [b.x, 0, b.z] }))
  // Реализм на телефоне: тень бросает только неподвижное (look3d-real.js, ступень mid).
  if (RL) RL.staticCasters([statics, floor, key, obj, ...barrels, ...[...doors.values()].map((d) => d.mesh)])
  let objHit = 0
  return {
    statics, floor, doors, key, keyBeam, exit, exitBeam, obj, ring, barrels, kit: K,
    hitObj() { if (obj && objHit <= 0) { objHit = 0.15; L.fx.flash(obj, Pl.danger, 0.12) } },
    update(dt, time) {
      const S = sim.S
      objHit -= dt
      for (const { mesh, d, h } of doors.values()) { mesh.position.y = d.open * (h - 0.25); mesh.visible = d.open < 0.98 }
      if (key) { key.visible = !S.key; keyBeam.visible = !S.key; key.rotation.y = time * 2; key.position.y = 1.15 + Math.sin(time * 3) * 0.12 }
      if (exitBeam) { exitBeam.material.color.set(S.key ? Pl.accent : Pl.danger); exitBeam.material.opacity = (S.key ? 0.22 : 0.1) + 0.06 * Math.sin(time * 3) }
      if (obj && S.obj) {
        obj.visible = S.obj.hp > 0
        const k = S.obj.hp / S.obj.max
        ring.material.color.set(k > 0.5 ? '#2fd06a' : k > 0.25 ? '#ffb02e' : Pl.danger)
        ring.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(time * (k < 0.3 ? 8 : 2)))
      }
      S.barrels.forEach((b, i) => { barrels[i].visible = b.alive })
    },
  }
}
