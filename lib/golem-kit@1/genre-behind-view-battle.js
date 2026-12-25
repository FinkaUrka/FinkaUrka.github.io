/*
 * genre-behind-view-battle.js: вид режима «бой на технике» (mode: 'battle') движка genre-behind.js. Земля с холмами
 * по A.heightAt, препятствия по их же размерам (A.obstacles), базы и ящики, танки из кузницы (F.tank: вид и зерно,
 * рисованный камуфляж цветом команды, холсты общие на команду и класс), машины look3d с башней из деталей, снаряды одним InstancedMesh, огонь и дым подбитых,
 * сорванная башня, камера за спиной с облётом мышью, луч прицела.
 *
 *   const view = makeBattleView(L, T, sim, A)
 *   view.reset();  view.sync(dt);  view.cam(dt, { yaw, pitch, zoom });  view.aim() -> { at, unit, dir, from }
 *   view.shot(e) / view.impact(e) / view.kill(e) / view.hitKick(u, k): отклик на события боя
 *
 * Посадка корпуса на склон (наклон и крен по точкам под гусеницами), раскачка на пружине (разгон, тормоз, поворот,
 * отдача, попадание) и откат ствола только для глаз: в игре (genre-behind-battle.js) их нет.
 */
import { forge } from './look3d-forge.js'
import { ride } from './genre-behind-models.js'
import { mix } from './look3d-base.js'
import { BODY, fwd, drawRange } from './genre-behind-battle.js'
import { makeBattleLand } from './genre-behind-battle-land.js'
import { dressArena } from './genre-behind-battle-world.js'
import { mergeTank } from './genre-behind-battle-merge.js'
import { seasonOf } from './genre-behind-battle-theme.js'
import { makeZoneMarks } from './genre-behind-battle-marks.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// Длина корпуса машин на экране (м): модели look3d разного размера, приводим к своему.
const CAR_LEN = { car: 4.6, truck: 6.4, buggy: 3.8 }
const PAD_COLOR = { repair: '#46d46a', ammo: '#ffc533', speed: '#36b4ff' }
// След снаряда: цвет следа, длина (м), толщина вблизи, головка вблизи, толщина на метр расстояния, цвет головки.
const TRACER = { cannon: ['#ffb43c', 9, 0.22, 0.55, 0.0026, '#fff2c0'], mg: ['#ffe066', 3.2, 0.09, 0.2, 0.0016, '#fff8d8'], rockets: ['#ff7a28', 1.8, 0.3, 0.7, 0.003, '#ffe0a0'] }

export function makeBattleView(L, T, sim, A) {
  const THREE = L.THREE, scene = L.scene, P = L.palette
  const low = L.quality === 'low'
  let F = null
  try { F = forge(L) } catch (err) { console.warn('[behind] forge: ' + (err && err.message)) }
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3(1, 1, 1), zAxis = new THREE.Vector3(0, 0, 1)

  // ---------- земля ----------
  // Гладкий рельеф с рисунком по виду арены (genre-behind-battle-land.js); земля набора скрыта.
  // Время года (summer, autumn, winter): T.seasonNow ставит игра (random уже выбран), без неё по теме.
  let season = T.seasonNow || seasonOf(T)
  T.seasonNow = season
  const landApi = makeBattleLand(L, A, T), land = landApi.mesh
  // Против мерцания: ближняя плоскость камеры дальше (точность глубины), тени шире и без «прыщей».
  if (L.camera.near < 0.5) { L.camera.near = 0.5; L.camera.updateProjectionMatrix() }
  // Дальность: туман и дальняя плоскость за дальностью стрельбы ботов (drawRange); держим её каждый кадр в camera(),
  // если что-то в наборе подвинет туман обратно.
  const DR = drawRange(T, L.quality)
  function keepRange() {
    const f = L.scene.fog
    if (f && f.isFog && (f.near !== DR.fogNear || f.far !== DR.fogFar)) { f.near = DR.fogNear; f.far = DR.fogFar }
    if (L.camera.far !== DR.camFar) { L.camera.far = DR.camFar; L.camera.updateProjectionMatrix() }
  }
  keepRange()
  if (L.sun && L.sun.shadow) {
    const sc = L.sun.shadow.camera
    sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 1; sc.far = 140
    sc.updateProjectionMatrix()
    // Смещение тени под размер текселя (96 м на 1024..2048): меньше давало рябь на склонах и стенах при езде.
    L.sun.shadow.bias = -0.0005; L.sun.shadow.normalBias = 0.1
  }

  // ---------- препятствия ----------
  const burnt = new THREE.MeshStandardMaterial({ color: '#2a2624', roughness: 0.95, metalness: 0.2 })
  const steel = new THREE.MeshStandardMaterial({ color: '#3a3e44', roughness: 0.55, metalness: 0.6 })
  const PROP = { building: 'building', hangar: 'building', ruin: 'wall', mesa: 'mesa', rock: 'rock', tree: 'tree', pine: 'pine', log: 'log', crate: 'crate', barrel: 'barrel', rubble: 'rock', wall: 'wall' }
  const CONT = ['#a8462f', '#2f6f8f', '#c48a2a', '#4f7a3a']
  function fit(obj, o) {
    // Подогнать предмет под размеры препятствия: коробка по ширине, глубине и высоте, круг по диаметру и высоте.
    obj.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(obj), s = b.getSize(tmpV)
    if (s.x < 1e-3 || s.y < 1e-3 || s.z < 1e-3) return
    const free = o.prop === 'tree' || o.prop === 'pine'
    if (o.type === 'box') obj.scale.set(obj.scale.x * (o.hw * 2) / s.x, obj.scale.y * o.h / s.y, obj.scale.z * (o.hd * 2) / s.z)
    else if (free) obj.scale.multiplyScalar(o.h / s.y)
    else { const k = (o.r * 2) / Math.max(s.x, s.z); obj.scale.set(obj.scale.x * k, obj.scale.y * o.h / s.y, obj.scale.z * k) }
  }
  function box(w, h, d, mat, y = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = y + h / 2; m.castShadow = m.receiveShadow = true; return m }
  function obstacle(o) {
    const y = A.heightAt(o.x, o.z) - 0.25
    let obj = null
    if (o.prop === 'container') {
      obj = new THREE.Group()
      const mat = new THREE.MeshStandardMaterial({ color: CONT[o.id % CONT.length], roughness: 0.7, metalness: 0.3 })
      const n = o.h > 3 ? 2 : 1
      for (let i = 0; i < n; i++) obj.add(box(o.hw * 2, o.h / n - 0.05, o.hd * 2, mat, i * o.h / n))
      scene.add(obj)
    } else if (o.prop === 'wreck') {
      obj = new THREE.Group()
      obj.add(box(o.hw * 2, o.h * 0.55, o.hd * 2, burnt, 0.35), box(o.hw * 1.7, o.h * 0.4, o.hd * 1.1, burnt, o.h * 0.6))
      scene.add(obj)
    } else {
      try { obj = L.prop(PROP[o.prop] || 'rock', { seed: 11 + o.id * 7, ...(o.prop === 'wall' || o.prop === 'ruin' ? { w: o.hw * 2, h: o.h, d: o.hd * 2 } : null) }) } catch (_) { obj = null }
      if (!obj) { obj = new THREE.Group(); obj.add(o.type === 'box' ? box(o.hw * 2, o.h, o.hd * 2, steel) : box(o.r * 1.6, o.h, o.r * 1.6, steel)); scene.add(obj) }
      if (!obj.parent) scene.add(obj)
      obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0)
      fit(obj, o)
    }
    obj.position.set(o.x, y, o.z)
    obj.rotation.y = o.type === 'box' ? o.rot : (o.id * 1.7) % 6.28
    return obj
  }
  const props = A.obstacles.map(obstacle)
  // Разрушаемые укрытия (o.hp0): номера, их прячем, когда сломаны.
  const breakIdx = A.obstacles.map((o, i) => (o.hp0 ? i : -1)).filter((i) => i >= 0)
  const CHIPS = { tree: ['#4f7a34', '#6b4a2b', '#7fa04a'], pine: ['#2f5a34', '#6b4a2b', '#4a7a44'], crate: ['#a8773f', '#7a5328', '#c9a06a'], barrel: ['#6a6f75', '#a8462f', '#3a3e44'], log: ['#6b4a2b', '#8a6a42', '#4a3220'], wall: ['#9a958c', '#76716a', '#b8b2a6'], wreck: ['#2a2624', '#4a4440', '#1a1716'] }
  // Готовые модели (деревья, дома, камни, изгороди) вместо фигур, кайма и холмы на горизонте: genre-behind-battle-world.js.
  let world = dressArena(L, T, A, props, { low, season })

  // ---------- базы и ящики ----------
  // Круги захвата (базы и точки domination): кольцо цветом хозяина, дуга хода захвата, флаг или буква.
  const marks = makeZoneMarks(L, T, A, sim)
  const bases = marks.marks
  const pads = A.pads.map((p, i) => {
    const kind = sim.S.pads[i] ? sim.S.pads[i].kind : 'repair'
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: PAD_COLOR[kind] || '#ffffff', emissive: PAD_COLOR[kind] || '#ffffff', emissiveIntensity: 0.35, roughness: 0.5 })
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), mat)
    b.castShadow = true
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
    const cross2 = cross.clone(); cross2.rotation.y = Math.PI / 2
    g.add(b, cross, cross2)
    g.position.set(p.x, A.heightAt(p.x, p.z) + 1.2, p.z)
    scene.add(g)
    return { g, mat, i }
  })

  // ---------- техника ----------
  const units = new Map()
  const pool = new Map()
  // Камуфляж по времени года: летом цвет команды с тенями; осенью он же с охрой и бурым; зимой белый с пятнами
  // цвета команды, зелёно-серыми и серыми (свои и чужие различаются пятнами).
  const camoOf = (c) => season === 'winter' ? ['#e6eaed', mix(c, '#000000', 0.15), '#66704f', '#8b9197']
    : season === 'autumn' ? [c, mix(c, '#7a4a1c', 0.5), '#55391d', mix(c, '#d9a441', 0.4)]
      : [c, mix(c, '#000000', 0.28), mix(c, '#000000', 0.5), mix(c, '#ffffff', 0.18)]
  // Рисованные материалы брони и гусениц по команде и классу: { armor, track }.
  const painted = new Map()
  const tracksOf = (t) => ((t.parts && t.parts.tracks) || []).map((x) => x.im).filter(Boolean)
  function armorOf(t) {
    let armor = null
    t.root.traverse((m) => { if (!armor && m.isMesh && !m.isInstancedMesh && m.material && m.material.normalMap) armor = m.material })
    const tr = tracksOf(t)
    return { armor, track: tr.length && tr[0].material.map ? tr[0].material : null }
  }
  // Машина без своих холстов: её гладкая броня (шероховатость 1, металл 0,32) и траки меняются на общие рисованные.
  function shareArmor(t, sh) {
    let plain = null
    t.root.traverse((m) => { if (!plain && m.isMesh && !m.isInstancedMesh && m.material && m.material.roughness === 1 && m.material.metalness === 0.32) plain = m.material })
    if (plain) t.root.traverse((m) => { if (m.isMesh && m.material === plain) m.material = sh.armor })
    if (sh.track) for (const im of tracksOf(t)) im.material = sh.track
  }
  function carTurret(gun) {
    const g = new THREE.Group(), barrel = new THREE.Group()
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.26, 12), steel)
    base.position.y = 0.13
    g.add(base)
    barrel.position.y = 0.42
    g.add(barrel)
    const add = (geo, x, y, z, rx = Math.PI / 2) => { const m = new THREE.Mesh(geo, steel); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; barrel.add(m); return m }
    if (gun === 'rockets') {
      add(new THREE.BoxGeometry(1.1, 1.3, 0.6), 0, 0.05, -0.1)
      const hole = new THREE.MeshBasicMaterial({ color: '#111111' })
      for (let i = 0; i < 4; i++) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), hole); h.position.set(i % 2 ? 0.25 : -0.25, i < 2 ? 0.27 : -0.17, -0.76); h.rotation.y = Math.PI; barrel.add(h) }
    } else if (gun === 'mg') {
      add(new THREE.BoxGeometry(0.6, 0.36, 0.7), 0, 0, 0, 0)
      add(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), 0.14, 0, -1.0)
      add(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), -0.14, 0, -1.0)
    } else {
      add(new THREE.BoxGeometry(0.9, 0.5, 1.0), 0, 0, 0, 0)
      add(new THREE.CylinderGeometry(0.11, 0.13, 2.4, 10), 0, 0, -1.6)
    }
    return { g, barrel }
  }
  function buildUnit(u) {
    const me = u.role === 'player'
    const key = [u.kind, u.cls, u.gun, u.seed, u.color, me ? 'p' : '', season].join('|')
    const free = pool.get(key)
    if (free && free.length) { const v = free.pop(); v.root.visible = true; return v }
    const v = { key, root: null, tank: null, turret: null, barrel: null, hull: null, h: BODY[u.kind === 'tank' ? u.cls : u.kind].h, spring: { p: 0, vp: 0, r: 0, vr: 0 }, pitch: 0, roll: 0, prevSpeed: 0, mats: null }
    if (u.kind === 'tank' && F) {
      // Броня рисованная, как у кузницы по умолчанию (камуфляж цветами команды, плиты, швы, заклёпки, карта рельефа).
      // Холсты дорогие (3 по 512): рисуем их у первой машины команды этого класса, остальные берут её материалы.
      const pk = u.color + '|' + u.cls + '|' + season, shared = painted.get(pk)
      const t = F.tank({ kind: u.cls, seed: u.seed, camo: camoOf(u.color), textures: !shared })
      if (shared) shareArmor(t, shared)
      else { const own = armorOf(t); if (own.armor) painted.set(pk, own) }
      // Детали, которые двигаются вместе, одним мешем на материал (было ~200 мешей на танк). Катки крутятся только
      // у своего танка игрока, у остальных они вклеены в корпус: издали не видно, а вызовов втрое меньше.
      mergeTank(THREE, t, { wheels: me })
      t.root.rotation.order = 'YXZ'
      scene.add(t.root)
      // Свои эффекты модели (вспышка, дым, пыль спрайтами и точечный свет у дула) из сцены убираем: свет каждой машины
      // добавлял точечный источник во все материалы сцены. Вспышку, дым и пыль даёт вид (shot ниже).
      if (t.fx && t.fx.parent) t.fx.parent.remove(t.fx)
      v.root = t.root; v.tank = t; v.turret = t.turret; v.barrel = t.gun; v.hull = t.body
      v.top = t.size ? t.size.height : v.h
    } else {
      const kind = u.kind === 'tank' ? 'truck' : u.kind
      const car = ride(L, { kind: kind === 'buggy' ? 'kart' : kind, color: u.color, body: kind === 'car' ? 'muscle' : undefined })
      if (!car.parent) scene.add(car)
      car.position.set(0, 0, 0); car.rotation.set(0, 0, 0)
      car.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(car), s = b.getSize(new THREE.Vector3())
      const k = (CAR_LEN[kind] || 4.6) / Math.max(0.5, s.z)
      car.scale.setScalar(k)
      const tur = carTurret(u.gun)
      // Башня на крыше: высота кузова в масштабе модели.
      tur.g.position.set(0, (s.y * k * 0.82) / k, 0.15 / k)
      tur.g.scale.setScalar(1 / k * (kind === 'truck' ? 1.25 : 1))
      car.add(tur.g)
      v.root = car; v.turret = tur.g; v.barrel = tur.barrel
      v.top = s.y * k + 0.9
    }
    v.root.traverse((m) => { if (m.isMesh) m.castShadow = true })
    return v
  }
  function release(v) {
    if (!v) return
    // Сорванная башня сначала на место (со своим масштабом), потом цвета: иначе башня оставалась обгоревшей.
    if (v.popped) { v.turret.position.copy(v.popped.pos); v.turret.rotation.set(0, 0, 0); v.turret.scale.copy(v.popped.scale); v.popped.parent.add(v.turret); v.popped = null }
    if (v.mats) { v.root.traverse((m) => { if (m.isMesh && v.mats.has(m)) m.material = v.mats.get(m) }); v.mats = null }
    v.root.visible = false
    v.smokeT = 0
    if (v.shield) v.shield.visible = false
    if (!pool.has(v.key)) pool.set(v.key, [])
    pool.get(v.key).push(v)
  }

  // Посадка на склон: высоты под левой и правой гусеницей по 5 точкам, наклон по среднему уклону (наименьшие
  // квадраты), крен по разности сторон; сглаживание ~14/с.
  function pose(v, u, dt) {
    const b = u.body, len = b.r * 1.3, w = b.r * 0.62, f = fwd(u.yaw), sx = -f[1], sz = f[0]
    let slope = 0, left = 0, right = 0
    for (const side of [-1, 1]) {
      let sum = 0, sw = 0, sy = 0
      for (let i = 0; i < 5; i++) {
        const a = -len + (len * 2 * i) / 4
        const y = A.heightAt(u.x + f[0] * a + sx * w * side, u.z + f[1] * a + sz * w * side)
        sum += a * y; sw += a * a; sy += y
      }
      slope += sum / sw / 2
      if (side < 0) left = sy / 5; else right = sy / 5
    }
    const k = Math.min(1, dt * 14)
    v.pitch += (Math.atan(slope) - v.pitch) * k
    v.roll += (Math.atan2(right - left, w * 2) - v.roll) * k
  }
  // Раскачка корпуса на пружине: разгон приседает кормой, тормоз клюёт носом, поворот кренит, выстрел и попадание бьют.
  function rock(v, u, dt) {
    const sp = v.spring, acc = (u.speed - v.prevSpeed) / Math.max(dt, 1e-3)
    v.prevSpeed = u.speed
    const mass = u.maxHp / 500
    sp.vp += (-sp.p * 60 - sp.vp * 9 + clamp(acc, -25, 25) * 0.0022 / mass) * dt
    sp.vr += (-sp.r * 60 - sp.vr * 9 + clamp(u.speed * u.turnRate, -30, 30) * 0.0016 / mass) * dt
    sp.p += sp.vp * dt; sp.r += sp.vr * dt
  }
  function kick(v, k, side = 0) { if (!v) return; v.spring.vp += k; v.spring.vr += side }

  const FAR_TRACKS = 60
  function placeUnit(v, u, dt) {
    pose(v, u, dt)
    rock(v, u, dt)
    v.root.position.set(u.x, u.y, u.z)
    v.root.rotation.set(v.pitch + v.spring.p, u.yaw, v.roll + v.spring.r, 'YXZ')
    // Дальше FAR_TRACKS м от камеры бег траков и пыль не видны: не считаем (в прицеле дальше, ×зум).
    if (v.tank) { const cp = L.camera.position, d = Math.hypot(u.x - cp.x, u.z - cp.z) * (cam.fov / baseFov); v.tank.update(dt, { speed: u.speed, turn: u.turnRate, turretYaw: wrap(u.tYaw - u.yaw), gunPitch: u.tPitch, far: d > FAR_TRACKS }) }
    // Башня и ствол ровно как в игре (у кузницы своя скорость поворота и пределы рубки).
    if (!v.popped) {
      v.turret.rotation.set(0, wrap(u.tYaw - u.yaw), 0)
      if (v.barrel) v.barrel.rotation.x = u.tPitch
    }
  }

  // ---------- снаряды ----------
  const MAXS = 180
  // Снаряд в полёте: светящийся след (цилиндр) и яркая головка (шар), оба складываются со светом (additive), толщина
  // растёт с расстоянием до камеры, чтобы снаряд читался и за 150 м. Одним InstancedMesh на всё.
  const glowMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })
  const shellGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true).rotateX(Math.PI / 2)
  const shellsMesh = new THREE.InstancedMesh(shellGeo, glowMat(), MAXS)
  const headsMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), glowMat(), MAXS)
  const col = new THREE.Color()
  for (const m of [shellsMesh, headsMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    m.count = 0
    m.renderOrder = 5
    for (let i = 0; i < MAXS; i++) m.setColorAt(i, col.set('#ffffff'))
    scene.add(m)
  }
  const camPos = new THREE.Vector3(), headP = new THREE.Vector3()
  let smokeT = 0
  function drawShells(dt) {
    const list = sim.S.shells
    const n = Math.min(MAXS, list.length)
    smokeT -= dt
    L.camera.getWorldPosition(camPos)
    for (let i = 0; i < n; i++) {
      const s = list[i], tr = TRACER[s.gun] || TRACER.cannon
      const sp = Math.hypot(s.vx, s.vy, s.vz) || 1
      tmpV.set(s.vx / sp, s.vy / sp, s.vz / sp)
      tmpQ.setFromUnitVectors(zAxis, tmpV)
      const dist = camPos.distanceTo(headP.set(s.x, s.y, s.z))
      const len = tr[1], thick = Math.max(tr[2], dist * tr[4])
      tmpS.set(thick, thick, len)
      tmpM.compose(new THREE.Vector3(s.x - tmpV.x * len / 2, s.y - tmpV.y * len / 2, s.z - tmpV.z * len / 2), tmpQ, tmpS)
      shellsMesh.setMatrixAt(i, tmpM)
      shellsMesh.setColorAt(i, col.set(tr[0]))
      const hs = Math.max(tr[3], dist * tr[4] * 2.6)
      tmpS.set(hs, hs, hs)
      tmpM.compose(headP, tmpQ, tmpS)
      headsMesh.setMatrixAt(i, tmpM)
      headsMesh.setColorAt(i, col.set(tr[5]))
      // Ракета дымит хвостом, снаряд пушки оставляет тонкую дымку первые метры.
      if (smokeT <= 0 && !low) {
        if (s.gun === 'rockets') L.fx.burst([s.x, s.y, s.z], { colors: ['#d8d8d8', '#9a9a9a'], count: 2, speed: 0.6, up: 0.4, life: 0.8, gravity: 0, size: 0.55, grow: 2.2 })
        else if (s.gun === 'cannon' && s.life > (s.life0 || s.life) - 0.25) L.fx.burst([s.x, s.y, s.z], { colors: ['#e8e4dc', '#bdb8b0'], count: 1, speed: 0.3, up: 0.2, life: 0.6, gravity: 0, size: 0.35, grow: 2.5 })
      }
      if (s.life0 === undefined) s.life0 = s.life
    }
    if (smokeT <= 0) smokeT = 0.05
    for (const m of [shellsMesh, headsMesh]) {
      m.count = n
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }

  // ---------- отклик ----------
  const vOf = (u) => units.get(u.id)
  function shot(e) {
    const v = vOf(e.u)
    if (!v) return
    if (v.tank && e.gun === 'cannon') v.tank.fire()
    if (e.gun !== 'mg' || Math.random() < 0.5) L.juice.muzzle(e.at, e.dir, { size: e.gun === 'cannon' ? 2.2 : e.gun === 'rockets' ? 1.2 : 0.55 })
    // Дым у дула: пушка выдыхает облако, ракета шлейф.
    if (!low && e.gun !== 'mg' && e.dir) {
      const big = e.gun === 'cannon'
      // Облако впереди дула (не на башне), небольшое и короткое.
      L.fx.burst([e.at[0] + e.dir[0] * 2.2, e.at[1] + 0.1, e.at[2] + e.dir[2] * 2.2], { colors: ['#e6e2da', '#b9b4ab', '#8f8a82'], count: big ? 5 : 3, speed: big ? 2 : 1.2, up: 0.5, life: big ? 1.1 : 0.8, gravity: 0, size: big ? 0.8 : 0.55, grow: 2 })
    }
    // Отдача по калибру и массе.
    const cal = e.gun === 'cannon' ? 1 : e.gun === 'rockets' ? 0.35 : 0.06
    kick(v, -cal * 0.9 / Math.max(0.5, e.u.maxHp / 500))
    if (e.gun === 'cannon' && !low) L.fx.dust([e.u.x, e.u.y + 0.2, e.u.z])
  }
  function impact(e) {
    const g = e.gun
    if (g === 'cannon' || g === 'rockets') {
      L.juice.explosion(e.at, g === 'cannon' ? 1.1 : 0.8, { floor: A.heightAt(e.at[0], e.at[2]), sound: false })
      if (e.kind === 'ground') L.fx.dust(e.at)
    } else {
      L.fx.burst(e.at, { colors: e.kind === 'unit' ? ['#fff2b0', '#ffb347'] : ['#d8c9a0', '#9a8a68'], count: e.kind === 'unit' ? 5 : 3, speed: 4, up: 2, life: 0.25, gravity: -12, shape: 'spark' })
    }
  }
  // Укрытие сломано: облако пыли и обломки цветом материала.
  function breakFx(e) {
    const o = e.o, at = [o.x, A.heightAt(o.x, o.z) + Math.min(o.h, 2) * 0.5, o.z]
    const big = o.prop === 'wall' || o.prop === 'wreck'
    L.fx.burst(at, { colors: CHIPS[o.prop] || CHIPS.crate, count: low ? 8 : big ? 18 : 12, speed: big ? 7 : 5, up: 5, life: 1.1, gravity: -18, size: big ? 0.6 : 0.45 })
    L.fx.dust(at)
    if (big && !low) L.fx.dust([at[0] + 1.2, at[1], at[2] - 0.8])
  }
  function hitKick(u, k, from) {
    const v = vOf(u)
    if (!v) return
    const side = from ? Math.sign(wrap(Math.atan2(-(from[0] - u.x), -(from[1] - u.z)) - u.yaw)) : 0
    kick(v, k * 0.6, side * k * 0.4)
  }
  // Подбит: корпус обгорает, башня срывается и летит, огонь и дым.
  function kill(e) {
    const u = e.u, v = vOf(u)
    if (!v) return
    const at = [u.x, u.y + v.h * 0.6, u.z]
    L.juice.explosion(at, u.kind === 'tank' ? 1.8 : 1.4, { floor: u.y, sound: false })
    if (!v.mats) {
      v.mats = new Map()
      v.root.traverse((m) => { if (m.isMesh && !m.userData.hull && m.material && !m.material.transparent) { v.mats.set(m, m.material); m.material = burnt } })
    }
    // Башню срывает не всегда (как подрыв боеукладки): чаще остов стоит с башней.
    if (v.turret && !v.popped && (u.kind !== 'tank' || Math.random() < 0.35)) {
      const wp = v.turret.getWorldPosition(new THREE.Vector3()), wq = v.turret.getWorldQuaternion(new THREE.Quaternion())
      v.popped = { parent: v.turret.parent, pos: v.turret.position.clone(), scale: v.turret.scale.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 4, 9 + Math.random() * 4, (Math.random() - 0.5) * 4), spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), rest: false }
      scene.add(v.turret)
      v.turret.position.copy(wp); v.turret.quaternion.copy(wq)
      v.turret.scale.copy(v.popped.parent.getWorldScale(new THREE.Vector3()).multiply(v.popped.scale))
    }
    v.smokeT = 14
  }
  function popTurret(v, dt) {
    const p = v.popped
    if (!p || p.rest) return
    p.vel.y -= 22 * dt
    v.turret.position.addScaledVector(p.vel, dt)
    v.turret.rotation.x += p.spin.x * dt; v.turret.rotation.y += p.spin.y * dt; v.turret.rotation.z += p.spin.z * dt
    const gy = A.heightAt(v.turret.position.x, v.turret.position.z) + 0.3
    if (v.turret.position.y < gy) {
      v.turret.position.y = gy
      if (Math.abs(p.vel.y) < 3) { p.rest = true; L.fx.dust(v.turret.position.toArray()) } else { p.vel.multiplyScalar(0.35); p.vel.y = Math.abs(p.vel.y); p.spin.multiplyScalar(0.4) }
    }
  }
  let fumeT = 0
  function wreckFx(dt) {
    if ((fumeT -= dt) > 0) return
    fumeT = low ? 0.3 : 0.16
    for (const [, v] of units) {
      if (!(v.smokeT > 0)) continue
      v.smokeT -= fumeT
      const at = [v.root.position.x, v.root.position.y + v.h, v.root.position.z]
      if (v.smokeT > 8) L.fx.burst(at, { colors: ['#ffb347', '#ff6a1a', '#ffe08a'], count: 2, speed: 1, up: 2.5, life: 0.5, gravity: 0, size: 0.6, shape: 'spark' })
      L.fx.burst(at, { colors: ['#3a3633', '#55504b', '#1f1d1c'], count: 1, speed: 0.6, up: 2.2, life: 2.2, gravity: 0, size: 1.1, grow: 3 })
    }
  }

  // ---------- камера ----------
  // За спиной с облётом мышью: точка опоры над машиной, расстояние по классу; перед стеной камера подтягивается
  // (не ближе 0,12 расстояния), над землёй не ниже 1,2 м, догоняет ~12/с; тряска по «травме» (размах ∝ травма²).
  const cam = L.camera
  const trees = A.obstacles.filter((o) => o.prop === 'tree' || o.prop === 'pine')
  const pivot = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3()
  let trauma = 0, kickUp = 0, baseFov = cam.fov, camT = 0, farNow = 1
  function shake(k) { trauma = Math.min(1, trauma + k) }
  function recoil(k) { kickUp = Math.min(0.08, kickUp + k) }
  // Снайперский прицел (rig.zoom > 1, живой свой танк): камера у орудия, свой танк скрыт (view.sync), без облёта и
  // без упора в стены: глаз внутри своей башни. Вход и выход из прицела без плавного переезда (иначе камера
  // проезжает сквозь свой корпус).
  let scoped = false
  function camera(dt, rig) {
    keepRange()
    // Выбит и ждёт возвращения: камера смотрит на того, кто подбил (пока он жив), иначе на свой остов.
    const me = sim.player, by = me.lastBy
    const scope = rig.zoom > 1 && me.alive
    if (scope !== scoped) { scoped = scope; camT = 0 }
    if (scope) return scopeCam(dt, rig, me)
    const u = !me.alive && sim.match.waiting(me) && by && by.alive ? by : me, b = u.body
    // Колесо мыши: rig.far 1..2,5 раза дальше, камера доезжает плавно (~6/с); в прицеле своё близкое место.
    farNow += ((rig.far || 1) - farNow) * Math.min(1, dt * 6)
    const dist = (u.kind === 'tank' ? 9 + b.r : 7.5 + b.r) * (rig.zoom > 1 ? 0.25 : farNow)
    pivot.set(u.x, u.y + b.h + 1.1, u.z)
    const cp = Math.cos(rig.pitch), dir = [-Math.sin(rig.yaw) * cp, Math.sin(rig.pitch), -Math.cos(rig.yaw) * cp]
    // Рамка теней впереди по взгляду: тени там, куда смотрит игрок, а не за спиной.
    L.shadeAt = { x: u.x - Math.sin(rig.yaw) * 22, z: u.z - Math.cos(rig.yaw) * 22 }
    want.set(pivot.x - dir[0] * dist, pivot.y - dir[1] * dist, pivot.z - dir[2] * dist)
    const t = A.blocked([pivot.x, pivot.y, pivot.z], [want.x, want.y, want.z])
    if (t >= 0) { const d = Math.max(dist * 0.12, dist * t - 0.6); want.set(pivot.x - dir[0] * d, pivot.y - dir[1] * d, pivot.z - dir[2] * d) }
    // Крона дерева шире ствола (по стволу считает столкновения A.blocked): камера не въезжает в листву, иначе листья
    // мелькают перед объективом. Крона шаром на 0,62 высоты, радиус 0,3 высоты.
    {
      const dl = Math.hypot(want.x - pivot.x, want.y - pivot.y, want.z - pivot.z) || 1
      const ux = (want.x - pivot.x) / dl, uy = (want.y - pivot.y) / dl, uz = (want.z - pivot.z) / dl
      let cut = dl
      for (const o of trees) {
        if (Math.abs(o.x - u.x) > 40 || Math.abs(o.z - u.z) > 40) continue
        const cx = o.x - pivot.x, cy = o.y + o.h * 0.62 - pivot.y, cz = o.z - pivot.z, R = o.h * 0.3 + 0.4
        const tc = cx * ux + cy * uy + cz * uz, d2 = cx * cx + cy * cy + cz * cz - tc * tc
        if (d2 >= R * R || tc < 0) continue
        const t0 = tc - Math.sqrt(R * R - d2)
        if (t0 < cut) cut = Math.max(dist * 0.12, t0 - 0.4)
      }
      if (cut < dl) want.set(pivot.x + ux * cut, pivot.y + uy * cut, pivot.z + uz * cut)
    }
    const gy = A.heightAt(want.x, want.z) + 1.2
    if (want.y < gy) want.y = gy
    camT += dt
    const k = camT < 0.1 ? 1 : Math.min(1, dt * 12)
    cam.position.lerp(want, k)
    look.set(pivot.x + dir[0] * 40, pivot.y + dir[1] * 40, pivot.z + dir[2] * 40)
    cam.lookAt(look)
    // Отдача своего выстрела подбрасывает взгляд; тряска после луча прицела (прицел не дрожит вместе с ней).
    kickUp *= Math.pow(0.02, dt)
    trauma = Math.max(0, trauma - dt * 1.4)
    const fov = rig.zoom > 1 ? baseFov / rig.zoom : baseFov
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix() }
    return { dir, kick: kickUp }
  }
  function scopeCam(dt, rig, u) {
    const b = u.body
    const cp = Math.cos(rig.pitch), dir = [-Math.sin(rig.yaw) * cp, Math.sin(rig.pitch), -Math.cos(rig.yaw) * cp]
    L.shadeAt = { x: u.x - Math.sin(rig.yaw) * 40, z: u.z - Math.cos(rig.yaw) * 40 }
    // Глаз наводчика: над центром башни на высоте дула, чуть вперёд по взгляду.
    want.set(u.x + dir[0] * 0.8, u.y + b.my + 0.45, u.z + dir[2] * 0.8)
    cam.position.copy(want)
    camT += dt
    look.set(want.x + dir[0] * 60, want.y + dir[1] * 60, want.z + dir[2] * 60)
    cam.lookAt(look)
    kickUp *= Math.pow(0.02, dt)
    trauma = Math.max(0, trauma - dt * 1.4)
    const fov = baseFov / rig.zoom
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 18); cam.updateProjectionMatrix() }
    return { dir, kick: kickUp }
  }
  // Тряска поверх кадра: вызывается после луча прицела.
  function applyShake() {
    const a = trauma * trauma, tt = performance.now() / 1000
    if (a < 1e-4 && kickUp < 1e-4) return
    cam.rotateX(kickUp + Math.sin(tt * 41) * 0.03 * a)
    cam.rotateY(Math.sin(tt * 37 + 1.3) * 0.03 * a)
    cam.position.y += Math.sin(tt * 53) * 0.12 * a
  }
  // Луч прицела из камеры через центр экрана: техника, стены, земля. Себя пропускает.
  function aim() {
    const d = cam.getWorldDirection(new THREE.Vector3())
    const from = [cam.position.x, cam.position.y, cam.position.z], dir = [d.x, d.y, d.z]
    const r = sim.ray(from, dir, 420, sim.player)
    return { ...r, from, dir }
  }
  // Точка экрана (0..1) и видно ли.
  const sv = new THREE.Vector3()
  function screen(p) {
    sv.set(p[0], p[1], p[2]).project(cam)
    return { x: (sv.x + 1) / 2, y: (1 - sv.y) / 2, on: sv.z < 1 && sv.z > -1 && Math.abs(sv.x) < 1.2 && Math.abs(sv.y) < 1.2 }
  }

  // Щит вернувшегося: прозрачный шар цветом команды, мерцает.
  const shieldGeo = new THREE.SphereGeometry(1, 20, 12)
  const shieldMat = [0, 1].map((t) => new THREE.MeshBasicMaterial({ color: t ? T.teams.them.color : T.teams.us.color, transparent: true, opacity: 0.22, depthWrite: false }))
  function shieldOf(v, u) {
    const on = u.alive && sim.match.shielded(u)
    if (!on) { if (v.shield) v.shield.visible = false; return }
    if (!v.shield) { v.shield = new THREE.Mesh(shieldGeo, shieldMat[u.team ? 1 : 0]); v.shield.renderOrder = 3; scene.add(v.shield) }
    const r = u.body.r * 1.25
    v.shield.visible = true
    v.shield.material = shieldMat[u.team ? 1 : 0]
    v.shield.material.color.set(u.team ? T.teams.them.color : T.teams.us.color)
    v.shield.scale.set(r, r * 0.75, r)
    v.shield.position.set(u.x, u.y + u.body.h * 0.45, u.z)
    v.shield.material.opacity = 0.16 + 0.1 * Math.abs(Math.sin(performance.now() / 160))
  }

  // ---------- кадр ----------
  let padT = 0
  function sync(dt) {
    const S = sim.S
    const seen = new Set()
    for (const u of S.units) {
      seen.add(u.id)
      let v = units.get(u.id)
      // Вернулся в бой (матч с respawn) или на месте бота сел человек сети (та же техника по номеру, другая
      // машина): остов убрать, машина заново.
      if (v && (v.life !== (u.life || 0) || v.src !== u)) { release(v); units.delete(u.id); v = null }
      if (!v) { v = buildUnit(u); v.life = u.life || 0; v.src = u; units.set(u.id, v); v.root.visible = true }
      shieldOf(v, u)
      // Не засвеченного врага не видно (как в танковых играх); подбитые видны всем.
      const shown = !u.alive || u.team === sim.player.team || !sim.spotted || sim.spotted(sim.player.team, u)
      // В прицеле свой танк не рисуется: камера внутри башни.
      v.root.visible = shown && !(scoped && u === sim.player)
      if (v.popped) v.turret.visible = true
      if (u.alive || !v.popped) placeUnit(v, u, dt)
      else if (v.tank) v.tank.update(dt, { speed: 0, turn: 0 })
      popTurret(v, dt)
    }
    for (const [id, v] of units) if (!seen.has(id)) { release(v); units.delete(id) }
    drawShells(dt)
    wreckFx(dt)
    marks.update(dt)
    padT += dt
    for (const p of pads) {
      const sp = S.pads[p.i], on = sp && sp.t <= S.t
      p.g.visible = !!on
      if (on) { p.g.rotation.y = padT * 1.2 + p.i; p.g.position.y = A.heightAt(sp.x, sp.z) + 1.2 + Math.sin(padT * 2.4 + p.i) * 0.18 }
    }
    // Сломанное укрытие не видно: и фигура, и модель мира (новый бой и сеть ставят обратно).
    const pc = world && world.pieces
    for (const i of breakIdx) { const on = !A.obstacles[i].dead; if (props[i]) props[i].visible = on; if (pc && pc[i]) pc[i].visible = on }
    fellStep(dt)
  }
  // ---------- падающие деревья ----------
  // Сваленное дерево вынимается из общего меша мира (world.pluck) и падает за FALL_T с от того, кто свалил (o.fall),
  // дальше лежит. Видно с любого края карты: это мир, а не техника, засвет его не прячет. Новый бой ставит обратно.
  const FALL_T = 1.1, FALL_A = 1.3
  const fellIdx = A.obstacles.map((o, i) => (o.fell ? i : -1)).filter((i) => i >= 0)
  const falling = new Map(), lying = new Set()
  function fellStep(dt) {
    if (!world || !world.pluck) return
    for (const i of fellIdx) {
      const o = A.obstacles[i]
      let st = falling.get(i)
      if (o.dead && !st) {
        const m = world.pluck(i)
        if (!m) continue
        const by = A.heightAt(o.x, o.z) - 0.15, g = new THREE.Group()
        g.position.set(o.x, by, o.z); m.position.set(-o.x, -by, -o.z); g.add(m); scene.add(g)
        let d = o.fall || [Math.sin(o.id * 2.4), Math.cos(o.id * 2.4)], dl = Math.hypot(d[0], d[1]) || 1
        st = { g, m, t: lying.delete(i) ? FALL_T - 1e-4 : 0, ax: new THREE.Vector3(d[1] / dl, 0, -d[0] / dl) }
        falling.set(i, st)
      } else if (!o.dead && st) { dropFell(i, st); world.plant(i); continue }
      if (st && st.t < FALL_T) { st.t = Math.min(FALL_T, st.t + dt); const k = st.t / FALL_T; st.g.quaternion.setFromAxisAngle(st.ax, FALL_A * k * k) }
    }
  }
  function dropFell(i, st) { scene.remove(st.g); st.m.geometry.dispose(); falling.delete(i) }
  function reset() {
    for (const [, v] of units) release(v)
    units.clear()
    shellsMesh.count = 0; headsMesh.count = 0
    trauma = 0; kickUp = 0; camT = 0
    sync(0)
  }
  // Верх модели над землёй (м): полоски брони над башней, а не на ней.
  const topOf = (u) => { const v = vOf(u); return v && v.top ? v.top : u.body.h }
  // Сменить время года (random на каждый бой, выбор в меню): тона земли, мир заново (модели из кэша набора), машины
  // пересоберутся при reset() с камуфляжем нового сезона. Частицы погоды остаются с загрузки.
  function setSeason(s) {
    if (s !== 'summer' && s !== 'autumn' && s !== 'winter') return false
    if (s === season) return false
    season = s; T.seasonNow = s
    landApi.setSeason(s)
    if (world && world.cancel) world.cancel()
    // Лежащие деревья старого мира убрать: новый мир положит их сам (сразу упавшими).
    for (const [i, st] of [...falling]) { dropFell(i, st); lying.add(i) }
    for (const c of scene.children.slice()) {
      if (c.name !== 'battle-world' && c.name !== 'battle-rim' && c.name !== 'battle-hills') continue
      scene.remove(c); c.geometry.dispose(); c.material.dispose()
    }
    world = dressArena(L, T, A, props, { low, season })
    for (const [, v] of units) release(v)
    units.clear()
    return true
  }
  return { setSeason, get season() { return season }, get world() { return world }, get scoped() { return scoped }, reset, sync, camera, applyShake, aim, screen, shot, impact, kill, breakFx, hitKick, shake, recoil, units, land, props, bases, vOf, topOf, get fov() { return cam.fov } }
}
