/*
 * genre-behind-view-plat.js: вид 3D-платформера движка genre-behind.js на look3d. Неподвижные платформы одной
 * склейкой по виду блока темы (трава, камень, дерево, металл, облако, кристалл, лёд, песок), движущиеся и падающие
 * отдельно (падающая дрожит и краснеет), батут с пружиной, флаги контрольных точек, выход (портал) или вершина
 * с сундуком, шипы набора, предметы и монеты набора, враги и герой L.character или свои из деталей темы (model),
 * предметы и враги своего кода (act.spawn: S.extra, S.xfoes), низ уровня (лава светится, вода
 * набора, яд, облака, пропасть), далёкие острова и облака вокруг. Камера за спиной героя по ходу уровня (угол
 * считает игра: S.camYaw), точка обзора догоняет героя плавно, как View в Kenney Starter Kit 3D Platformer
 * (MIT, (c) 2023 Kenney): position.lerp(target, delta * 4). Камера темы iso или top (genre-camera.js): угол
 * постоянный, герой за платформами виден силуэтом (look3d-camera.js).
 */
import { makeWater } from './look3d-water.js'
import { waterOf } from './look3d-bridge.js'
import { P, mix, shade, rng } from './look3d-base.js'
import { platformParts, spring, door } from './genre-behind-models.js'
import { figure } from './genre-topdown-hooks.js'
import { beastFor, beastMode, plainLook } from './genre-bestiary.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { weatherKinds, snowCap } from './genre-behind-sky.js'
import { CAM_VIEWS } from './genre-camera.js'
import { fixedCam, silhouette } from './look3d-camera.js'

const PROP_OF = { gem: 'gem', coin: 'coin', star: 'star', heart: 'heart', crystal: 'gem', shell: 'shell' }
const DECOR = { grass: ['grass', 'flower', 'bush'], stone: ['rock', 'grass'], wood: ['crate', 'barrel'], metal: ['crate', 'lamp'], cloud: [], crystal: ['crystal', 'mushroom'], ice: ['crystal', 'rock'], sand: ['drygrass', 'cactus', 'rock'] }

export function makePlatView(L, T, sim, lv) {
  const THREE = L.THREE, C = L.palette, scene = L.scene, J = L.juice
  const block = T.level.block, tint = T.level.color
  const rnd = rng(T.seed * 31 + 7), dummy = new THREE.Object3D()
  L.sun.shadow.camera.left = L.sun.shadow.camera.bottom = -26
  L.sun.shadow.camera.right = L.sun.shadow.camera.top = 26
  L.sun.shadow.camera.updateProjectionMatrix()

  // ---------- платформы ----------
  const place = (pieces, p, y) => pieces.map((q) => {
    // Деталь в осях платформы -> мир (поворот вокруг вертикали на yaw).
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), [x, yy, z] = q.p
    return { ...q, p: [p.x + x * c + z * s, y + yy, p.z - x * s + z * c], r: q.r ? [q.r[0], (q.r[1] || 0) + p.yaw, q.r[2]] : [0, p.yaw, 0] }
  })
  const still = [], own = new Map()
  lv.plats.forEach((p) => {
    const kind = p.move || p.fall || p.bounce ? 'own' : 'still'
    let parts = p.bounce ? spring(C) : platformParts(block, p, C, tint, p.fall ? ['#ff8a4a', 0.4] : p.kind === 'check' || p.kind === 'goal' ? [C.accent, 0.22] : null)
    if (p.move) parts = parts.concat([P(p.shape === 'round' ? 'cyl' : 'box', C.accent, [(p.shape === 'round' ? p.r : p.w / 2) + 0.08, 0.04, (p.shape === 'round' ? p.r : p.d / 2) + 0.08], [0, -0.32, 0], null, 0.8)])
    if (kind === 'still') still.push(...place(parts, p, p.y))
    else {
      const o = L.parts.mesh(parts.map((q) => ({ ...q })), { key: 'gbp' + p.id + T.title })
      const g = new THREE.Group(); g.add(o); g.rotation.y = p.yaw; g.position.set(p.x, p.y, p.z)
      o.receiveShadow = true
      scene.add(g); own.set(p.id, g)
    }
  })
  // Склейка неподвижных кусками: геометрия не больше 120 деталей.
  for (let i = 0; i < still.length; i += 120) {
    const g = L.parts.merge(still.slice(i, i + 120))
    const m = new THREE.Mesh(g, L.parts.materialFor(g)); m.receiveShadow = true; m.castShadow = true
    scene.add(m)
    if (L.parts.hull) { const h = new THREE.Mesh(g, L.parts.hull); h.userData.hull = true; m.add(h) }
  }
  // Украшения на неподвижных платформах (трава, камни, кристаллы) одним InstancedMesh на вид; в снег без цветов
  // и травы, сверху белое (genre-behind-sky.js).
  const snow = T.weather === 'snow', kinds = weatherKinds(DECOR[block] || [], T), deco = kinds.map(() => [])
  lv.plats.forEach((p) => {
    if (p.move || p.fall || p.bounce || p.kind === 'bridge' || !kinds.length) return
    const n = p.kind === 'start' || p.kind === 'goal' || p.kind === 'check' ? 3 : 1
    for (let k = 0; k < n; k++) {
      if (rnd() < 0.35) continue
      const hw = (p.shape === 'round' ? p.r : p.w / 2) - 0.5, hd = (p.shape === 'round' ? p.r : p.d / 2) - 0.5
      const u = (rnd() - 0.5) * 2 * hw, v = (rnd() - 0.5) * 2 * hd, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
      if (Math.abs(u) < 0.9 && Math.abs(v) < 0.9) continue
      deco[Math.floor(rnd() * kinds.length)].push([p.x + u * c - v * s, p.y, p.z - u * s - v * c, 0.45 + rnd() * 0.3, rnd() * 6])
    }
  })
  function instances(kind, list, seed) {
    if (!list.length) return
    let g
    try { g = L.parts.geometry(kind, seed) } catch (_) { return }
    if (snow && kind !== 'spikes' && kind !== 'cloud') snowCap(g)
    const im = new THREE.InstancedMesh(g, g.userData.leafy ? L.parts.leafMaterial() : L.parts.materialFor(g), list.length)
    list.forEach(([x, y, z, sc, r], j) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(sc); dummy.updateMatrix(); im.setMatrixAt(j, dummy.matrix) })
    im.castShadow = true; im.frustumCulled = false
    scene.add(im)
  }
  kinds.forEach((k, i) => instances(k, deco[i], 40 + i))
  // Шипы набора полосой поперёк платформы.
  const spk = []
  for (const sp of lv.spikes) {
    const p = lv.plats[sp.plat], c = Math.cos(p.yaw), s = Math.sin(p.yaw), n = Math.max(2, Math.round(p.w / 1.0))
    for (let k = 0; k < n; k++) { const u = -p.w / 2 + (k + 0.5) * (p.w / n), v = sp.at; spk.push([p.x + u * c - v * s, p.y, p.z - u * s - v * c, 0.85, p.yaw]) }
  }
  instances('spikes', spk, 3)
  // Флаги контрольных точек и выход.
  const flags = new Map()
  lv.plats.forEach((p) => {
    if (p.check <= 0) return
    const f = L.prop('flag', { color: '#9aa3b5' })
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), u = (p.shape === 'round' ? p.r : p.w / 2) - 0.6
    f.position.set(p.x + u * c, p.y, p.z - u * s); f.rotation.y = p.yaw
    flags.set(p.check, f)
  })
  const ex = lv.exit, endP = lv.plats[ex.plat], spiral = T.level.layout === 'spiral'
  const exitObj = spiral && T.goal.type !== 'collect' ? L.prop('chest', { at: [ex.x, ex.y, ex.z], size: 1.6 }) : L.model(door(C))
  exitObj.position.set(ex.x, ex.y, ex.z); exitObj.rotation.y = endP.yaw + Math.PI
  if (spiral) { const c = Math.cos(endP.yaw), s = Math.sin(endP.yaw), fl = L.prop('flag', { at: [endP.x - c * 2, endP.y, endP.z + s * 2], size: 1.8 }); fl.rotation.y = endP.yaw }
  // Колонна башни в середине спирали.
  if (spiral) {
    const [cx, cz] = lv.center, hgt = lv.maxY - lv.floorY + 6
    L.model([P('cyl', shade(C.rock, -0.1), [3.2, hgt / 2, 3.2], [cx, lv.floorY + hgt / 2 - 3, cz]), P('cyl', C.accent, [3.3, 0.2, 3.3], [cx, lv.maxY - 1, cz], null, 0.6)])
  }

  // ---------- предметы, монеты, враги, герой ----------
  // Предмет: сердце, монета или предмет цели вида темы.
  function itemMesh(kind, x, y, z) {
    if (kind === 'coin') return L.prop('coin', { at: [x, y, z] })
    const o = L.prop(kind === 'heart' ? 'heart' : PROP_OF[T.items.kind] || 'gem', { at: [x, y, z], color: kind === 'heart' ? undefined : T.items.color || undefined, size: kind === 'heart' ? 1 : 1.35 })
    if (kind !== 'heart' && T.items.kind === 'shell') { o.userData.spin = 2; o.userData.own = true }
    return o
  }
  const items = lv.items.map((it) => itemMesh(it.kind === 'heart' ? 'heart' : 'item', it.x, it.y, it.z))
  const coins = lv.coins.map((c) => L.prop('coin', { at: [c.x, c.y, c.z] }))
  // Враг: модель бестиария (look.model темы или замена зверька по имени, genre-bestiary.js), свой вид из деталей
  // (model) или персонаж набора; прыгун мельче.
  const BEAST = bestiaryOf(L), beastOn = beastMode()
  function foeMesh(f) {
    const d = T.foes[f.def] || T.foes[0], k = f.kind === 'hopper' ? 0.85 : 1
    // Слово для таблицы имён — только имя врага: вид движка (walker, hopper) не про облик.
    const pick = beastFor({ name: d.name, look: d.look, model: d.model }, beastOn)
    const plain = (sc) => figure(L, { ...plainLook(d.look), scale: sc }, d.model, 'behind')
    const o = pick ? BEAST.actor(pick.model, { color: pick.color, color2: pick.color2, size: pick.size, fallback: () => plain(1) }) : plain(k)
    if (pick || o.userData.model) o.scale.setScalar(k)
    o.play('walk')
    o.userData.s0 = o.scale.x
    return o
  }
  const foes = lv.foes.map(foeMesh)
  const hero = figure(L, T.hero.look, T.hero.model, 'behind')
  hero.play('idle')
  // Свой код (act.spawn): предметы S.extra и враги S.xfoes, уходят с новым забегом.
  const xitems = new Map(), xfoes = []

  // ---------- низ уровня ----------
  let water = null, lava = null
  const fy = lv.floorY + (T.level.floor === 'abyss' ? -14 : 1.2)
  if (T.level.floor === 'water') water = makeWater(L, { y: fy, color: waterOf(T.setting, C, L.look.night) })
  else if (T.level.floor !== 'abyss') {
    // Лава: тёмная корка и светящиеся прожилки; яд: зелёная жижа с пузырями; облака: белая пелена.
    const F = T.level.floor, base = F === 'lava' ? '#b8260c' : F === 'poison' ? '#3fae2a' : '#ffffff', hot = F === 'lava' ? ['#ff7a1a', '#ffd24a'] : F === 'poison' ? ['#8dff5a', '#d8ff9a'] : ['#f2f6fb', '#e4ebf4']
    const cv = document.createElement('canvas'); cv.width = cv.height = 128
    const x = cv.getContext('2d'), r2 = rng(5)
    x.fillStyle = base; x.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? hot[0] : hot[1]; x.globalAlpha = 0.5 + r2() * 0.5; x.beginPath(); x.arc(r2() * 128, r2() * 128, 2 + r2() * 7, 0, 7); x.fill() }
    x.globalAlpha = 1
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(110, 110); tx.colorSpace = THREE.SRGBColorSpace
    const m = T.level.floor === 'clouds' ? new THREE.MeshLambertMaterial({ color: '#ffffff', map: tx, transparent: true, opacity: 0.92 })
      : new THREE.MeshBasicMaterial({ color: '#ffffff', map: tx, toneMapped: false })
    lava = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), m)
    lava.rotation.x = -Math.PI / 2; lava.position.y = fy
    scene.add(lava)
    if (T.level.floor === 'clouds') {
      const list = []
      for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, d = rnd() * (lv.radius + 30); list.push([lv.center[0] + Math.cos(a) * d, fy + 0.4, lv.center[1] + Math.sin(a) * d, 2 + rnd() * 2, rnd() * 6]) }
      instances('cloud', list, 5)
    }
  }
  // Далёкие острова и скалы вокруг уровня.
  {
    const list = []
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = lv.radius + 18 + rnd() * 50; list.push([lv.center[0] + Math.cos(a) * d, lv.minY - 4 + rnd() * (lv.maxY - lv.minY + 12), lv.center[1] + Math.sin(a) * d, 1.5 + rnd() * 2.5, rnd() * 6]) }
    const far = { medieval: ['castle', 'tower'], fantasy: ['crystal', 'mushroom'], space: ['crystal', 'rock'], cyberpunk: ['building', 'crystal'], retro: ['palm', 'rock'], modern: ['building', 'rock'], desert: ['mesa', 'rock'], underwater: ['coral', 'rock'], nature: ['rock', 'tree'] }[T.setting] || ['rock']
    const fk = T.level.floor === 'clouds' || block === 'cloud' ? ['cloud', far[0]] : far
    fk.forEach((k, i) => instances(k, list.filter((_, j) => j % fk.length === i), 11 + i))
  }

  // ---------- камера за спиной ----------
  const cam = { pivot: new THREE.Vector3(), first: true, yaw: 0 }
  // Камера темы сверху или в изометрии: постоянный угол над героем, по высоте догоняет мягче (прыжок не трясёт кадр).
  const FIX = CAM_VIEWS.platform[T.camera] || null, fcam = FIX ? fixedCam(L, FIX) : null
  if (FIX && FIX.xray) silhouette(hero, C.accent)
  function camera(dt) {
    const H = sim.S.hero, portrait = L.camera.aspect < 1
    if (fcam) {
      cam.pivot.y += (H.y - cam.pivot.y) * (cam.first ? 1 : Math.min(1, dt * 3))
      cam.first = false
      fcam.place(H.x, cam.pivot.y, H.z, portrait ? 1.3 : 1, dt)
      return
    }
    const target = new THREE.Vector3(H.x, H.y, H.z)
    cam.pivot.lerp(target, cam.first ? 1 : Math.min(1, dt * 5))
    let dy = sim.S.camYaw - cam.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    cam.yaw += dy * (cam.first ? 1 : Math.min(1, dt * 6))
    cam.first = false
    const dist = portrait ? 10.5 : 8.2, hgt = portrait ? 5.6 : 4.4
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw)
    L.camera.position.set(cam.pivot.x - fx * dist, cam.pivot.y + hgt, cam.pivot.z - fz * dist)
    L.camera.lookAt(cam.pivot.x + fx * 2.5, cam.pivot.y + 1.1, cam.pivot.z + fz * 2.5)
    const fov = portrait ? 64 : 55
    if (Math.abs(L.camera.fov - fov) > 0.1) { L.camera.fov = fov; L.camera.updateProjectionMatrix() }
  }

  let clock = 0
  function sync(dt) {
    clock += dt
    const S = sim.S, H = S.hero
    lv.plats.forEach((p, i) => {
      const o = own.get(i)
      if (!o) return
      const st = S.plats[i]
      o.position.set(st.cx, st.cy, st.cz)
      o.visible = st.on
      // Падающая дрожит перед падением.
      if (p.fall) { const shake = st.fallT > 0 && !st.falling ? Math.sin(clock * 60) * 0.06 : 0; o.position.x += shake; o.rotation.z = shake }
      if (p.bounce) o.children[0].scale.y += (1 - o.children[0].scale.y) * Math.min(1, dt * 10)
    })
    items.forEach((o, i) => { o.visible = S.items[i]; if (o.userData.own) o.rotation.y += dt * 2 })
    coins.forEach((o, i) => { o.visible = S.coinsOn[i] })
    const foe = (f, st, o) => {
      if (!st.alive) { if (o.visible && st.deadT > 0.6) o.visible = false; return }
      o.visible = true
      o.position.set(st.x, st.y, st.z); o.rotation.y = st.face
      // Свой вид из деталей без скелета: шаг покачиванием.
      if (o.userData.model && f.kind !== 'flyer') o.position.y += Math.abs(Math.sin(clock * 8 + f.phase)) * 0.1
      o.ground = lv.plats[f.plat].y + (S.plats[f.plat].cy - lv.plats[f.plat].y)
    }
    lv.foes.forEach((f, i) => foe(f, S.foes[i], foes[i]))
    S.xfoes.forEach((x, k) => { const o = xfoes[k] || (xfoes[k] = foeMesh(x.f)); foe(x.f, x.st, o) })
    for (const it of S.extra) {
      let o = xitems.get(it)
      if (!o) { o = itemMesh(it.kind, it.x, it.y, it.z); xitems.set(it, o) }
      o.visible = it.on
      if (o.userData.own) o.rotation.y += dt * 2
    }
    // Герой: поза по движению, мигает после удара, прячется на время возврата.
    hero.position.set(H.x, H.y, H.z)
    hero.ground = H.onGround ? H.y : H.y - 3
    let dy = H.face - hero.rotation.y
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    hero.rotation.y += dy * Math.min(1, dt * 12)
    const sp = Math.hypot(H.vx, H.vz)
    if (!S.over) hero.play(H.onGround && sp > 0.8 ? 'run' : 'idle')
    if (hero.userData.model && H.onGround && sp > 0.8) hero.position.y += Math.abs(Math.sin(clock * 10)) * 0.12
    hero.visible = H.respawnT > 0 ? false : H.hurtT > 0 ? Math.floor(clock * 14) % 2 === 0 : true
    if (water) water.update(dt, L.camera.position.x, L.camera.position.z)
    if (lava && lava.material.map) lava.material.map.offset.set(Math.sin(clock * 0.2) * 0.05, clock * 0.01)
    camera(dt)
  }
  function reset() {
    cam.first = true
    if (fcam) fcam.reset()
    foes.forEach((o) => { o.visible = true; o.scale.setScalar(o.userData.s0 || o.scale.x) })
    for (const o of xfoes) L.remove(o)
    for (const o of xitems.values()) L.remove(o)
    xfoes.length = 0; xitems.clear()
    sync(0)
  }
  // Враг по номеру события (уровня или свой).
  const foeOf = (i) => (i < foes.length ? foes[i] : xfoes[i - foes.length]) || null
  return { sync, reset, hero, foes, foeOf, items, coins, flags, own, exit: exitObj, camera: cam }
}
