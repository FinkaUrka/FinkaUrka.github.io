/*
 * genre-topdown-view.js: вид движка genre-topdown.js на look3d. Арена по сеттингу (стены и башни или край из
 * предметов, ворота врагов, укрытия, взрывные бочки, окружение кольцом за краем), вид арены и цель уровня
 * (genre-topdown-stage.js), герой и враги из темы (L.character или свой L.model; элита с золотым ореолом,
 * громила крупнее), снаряды, подборы, подсказки угроз (линия тарана, круг удара, фитиля и метки дождя),
 * прицел. Каждый кадр sync(sim) ставит всё по состоянию боя; гибель доигрывается здесь же.
 * Сеть (S.heroes больше одного): другие герои той же фигурой цвета своего места (seatLook) с кольцом под ногами,
 * выбывший лежит; seat(n) красит и своего героя; screenOf(x, y, z): точка на экране для подписей имён.
 * Камера темы (T.camera, genre-camera.js): three4 как раньше, top сверху, iso изометрия с силуэтом героя за стенами;
 * рамка тени под вид (look3d-camera.js). Город с камерой behind: камеру ставит genre-topdown-city-eyecam.js (view.eye),
 * герой виден силуэтом сквозь дома и машины, кольца под ногами нет (герой и так посередине кадра).
 */
import { buildBlocks, makeGoalView } from './genre-topdown-stage.js'
import { figure } from './genre-topdown-hooks.js'
import { beastFor, beastMode, plainLook } from './genre-bestiary.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { seatLook, seatModel, seatColor } from './genre-topdown-net.js'
import { makeCityView } from './genre-topdown-city-view.js'
import { CAM_VIEWS, viewOffset, viewLook } from './genre-camera.js'
import { shadeFrame, shadeAt, silhouette } from './look3d-camera.js'
import { makeEyeCam } from './genre-topdown-city-eyecam.js'
import { cityHero } from './genre-topdown-city-hero.js'
import { carsOn, parkCars } from './look3d-cars.js'
import { humanCast, humanKind, castMode, foeCode } from './genre-humans.js'
import { holdOf } from './look3d-human-arms.js'

// Арена по сеттингу: стена или край из предметов, укрытия, полоса за краем (band: предметы, шаг, отступ) и дальнее кольцо.
const DECOR = {
  medieval: { wall: 1, towers: 1, cover: ['crate', 'barrel'], band: [['pine', 'tower', 'pine', 'castle', 'pine', 'rock'], 4.2, 4], outer: ['pine', 'rock', 'bush', 'tower'] },
  fantasy: { wall: 1, towers: 1, cover: ['crystal'], band: [['tree', 'mushroom', 'crystal', 'tower', 'tree'], 3.6, 3.5], outer: ['tree', 'mushroom', 'crystal', 'rock'] },
  space: { wall: 1, towers: 1, wallColor: '#59607a', cover: ['crate', 'crate'], band: [['crystal', 'rock', 'tower', 'crater', 'crystal'], 4, 4], outer: ['rock', 'crystal', 'crater'] },
  retro: { wall: 1, towers: 1, cover: ['crate', 'crate'], band: [['palm', 'rock', 'palm', 'tower'], 4, 3.5], outer: ['palm', 'rock'] },
  cyberpunk: { edge: ['barrier', 'lamp'], cars: 1, cover: ['crate', 'crate'], band: [['building', 'building', 'lamp'], 5.2, 5.5], outer: ['building', 'lamp'] },
  modern: { edge: ['barrier', 'lamp'], cars: 1, cover: ['crate', 'crate'], band: [['building', 'tree', 'building', 'lamp'], 5, 5.5], outer: ['building', 'tree', 'lamp'] },
  nature: { edge: ['rock', 'bush', 'pine'], cover: ['rock'], band: [['tree', 'pine', 'bush', 'tree', 'rock'], 3.2, 3], outer: ['tree', 'pine', 'bush', 'rock'] },
  desert: { edge: ['rock', 'cactus'], cover: ['rock'], band: [['mesa', 'cactus', 'acacia', 'rock'], 4.5, 4.5], outer: ['mesa', 'cactus', 'acacia', 'rock'] },
  underwater: { edge: ['coral', 'rock'], cover: ['rock', 'coral'], band: [['coral', 'seaweed', 'rock', 'coral', 'shell'], 3, 3], outer: ['coral', 'seaweed', 'rock', 'shell'] },
}
const HELD_PROP = { rifle: 'gun', pistol: 'gun', musket: 'musket', bow: 'bow', crossbow: 'bow', blaster: 'blaster', staff: 'blaster', spear: 'harpoon' }

export function makeView(L, T, sim) {
  const THREE = L.THREE, P = L.palette, LAY = sim.layout, W = LAY.w, D = LAY.d
  const dec = DECOR[T.setting] || DECOR.nature
  const scene = L.scene
  const yawOf = (a) => -a - Math.PI / 2 // угол мира (atan2 по z, x) в поворот персонажа, смотрящего в -z

  // ---------- арена ----------
  // Город (LAY.city) строит себя сам ниже (genre-topdown-city-view.js): кольцо окружения, край и укрытия арены не нужны.
  if (!LAY.city) L.scenery({ area: Math.max(52, Math.hypot(W, D) + 24), clear: Math.hypot(W, D) + 9, kinds: dec.outer })
  // Полоса за краем арены: дома улицы, деревья, башни; против ворот проход (оттуда идут враги). Неподвижное окружение,
  // кромка и укрытия идут пачками (batch: true, look3d-batch.js): один вызов отрисовки на вид.
  if (!LAY.city) {
    const [kinds, step, off] = dec.band
    let k = 0
    const side = (x0, z0, x1, z1, nx, nz) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / step)
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t
        if (LAY.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 4)) continue
        const kind = kinds[k++ % kinds.length], o = (k * 37) % 10 / 10, d = off + o * 2.5 + (kind === 'building' || kind === 'castle' || kind === 'mesa' ? 2 : 0)
        const p = L.prop(kind, { at: [x + nx * d, 0, z + nz * d], size: kind === 'castle' ? 0.8 : 0.9 + o * 0.35, batch: true })
        p.rotation.y = kind === 'building' ? Math.atan2(nx, nz) : k * 2.3
      }
    }
    side(-W - 4, -D, W + 4, -D, 0, -1); side(-W - 4, D, W + 4, D, 0, 1); side(-W, -D, -W, D, -1, 0); side(W, -D, W, D, 1, 0)
  }
  const gap = 2.6
  const nearGate = (x, z) => LAY.gates.some((g) => Math.hypot(g.x - x, g.z - z) < gap + 0.6)
  if (LAY.city) { /* край города рисует его вид */ } else if (dec.wall) {
    const wc = dec.wallColor
    const run = (x0, z0, x1, z1, rot) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 4), seg = len / n
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t
        if (nearGate(x, z)) continue
        const o = L.prop('wall', { w: seg + 0.05, h: 1.8, d: 0.9, at: [x, 0, z], color: wc })
        o.rotation.y = rot
      }
    }
    run(-W - 0.5, -D - 0.5, W + 0.5, -D - 0.5, 0); run(-W - 0.5, D + 0.5, W + 0.5, D + 0.5, 0)
    run(-W - 0.5, -D - 0.5, -W - 0.5, D + 0.5, Math.PI / 2); run(W + 0.5, -D - 0.5, W + 0.5, D + 0.5, Math.PI / 2)
    if (dec.towers) for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.prop('tower', { at: [sx * (W + 0.8), 0, sz * (D + 0.8)], size: 0.85 })
    for (const g of LAY.gates) { const o = L.prop('gate', { w: gap * 2 - 0.3, at: [g.x + Math.sign(g.x) * 0.5, 0, g.z + Math.sign(g.z) * 0.5] }); if (Math.abs(g.x) === W) o.rotation.y = Math.PI / 2 }
  } else {
    const kinds = dec.edge || ['rock']
    let k = 0
    const line = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 2.6)
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t
        if (nearGate(x, z)) continue
        const kind = kinds[k++ % kinds.length], o = L.prop(kind, { at: [x, 0, z], size: kind === 'lamp' ? 1 : 0.9 + ((k * 7) % 5) * 0.08, batch: true })
        if (kind === 'barrier') o.rotation.y = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0 : Math.PI / 2
        else o.rotation.y = k * 1.7
      }
    }
    line(-W - 0.6, -D - 0.6, W + 0.6, -D - 0.6); line(-W - 0.6, D + 0.6, W + 0.6, D + 0.6)
    line(-W - 0.6, -D, -W - 0.6, D); line(W + 0.6, -D, W + 0.6, D)
    if (dec.cars) {
      const cols = L.look.night ? ['#7a2f3a', '#4a4f5c', '#2f4a7a', '#3a3340'] : [P.danger, '#d8d2c4', '#3a6fd8', '#2f3340']
      const spots = [[-W - 3.2, -D * 0.45, 0.4], [W + 3.4, D * 0.35, -0.3], [-W * 0.4, -D - 3.4, 1.4], [W * 0.5, D + 3.2, 1.9]]
      const old = (list) => list.forEach(({ x, z, a, i }) => { const c = L.vehicle({ kind: i % 2 ? 'truck' : 'car', color: cols[i % cols.length], at: [x, 0, z] }); c.rotation.y = a })
      // Машины Mr.doob (look3d-cars.js), один поток на тип; ?gcars=0, neon, voxel или не пришли — прежние L.vehicle.
      const list = spots.map(([x, z, a], i) => ({ kind: ['sedan', 'van', 'suv', 'pickup'][i], x, z, a, i, color: cols[i % cols.length] }))
      if (carsOn(L.look)) parkCars(L, list, { cheap: L.quality !== 'high', maxKinds: L.quality === 'high' ? 0 : 3, night: !!L.look.night, shadows: L.quality === 'high', fallback: old }); else old(list)
    }
  }
  // Укрытия: несколько предметов в круге укрытия; бочки: своя модель по эпохе.
  for (const c of LAY.city ? [] : LAY.covers) {
    const kinds = dec.cover
    if (kinds[0] === 'crate') {
      L.prop('crate', { at: [c.x - 0.42, 0, c.z - 0.25], size: 1.2, batch: true }).rotation.y = 0.25
      L.prop('crate', { at: [c.x + 0.62, 0, c.z + 0.3], size: 0.9, batch: true }).rotation.y = -0.35
      L.prop(kinds[1] || 'crate', { at: [c.x - 0.1, 0, c.z + 0.78], size: 0.75, batch: true }).rotation.y = 0.8
    } else for (let i = 0; i < 3; i++) L.prop(kinds[i % kinds.length], { at: [c.x + Math.cos(i * 2.1) * c.r * 0.45, 0, c.z + Math.sin(i * 2.1) * c.r * 0.45], size: c.r * (1.6 - i * 0.3), batch: true }).rotation.y = i * 1.3
  }
  const keg = T.era === 'old'
    ? [['cyl', '#8a5a34', [0.38, 0.48, 0.38], [0, 0.48, 0]], ['cyl', '#3a2a20', [0.4, 0.04, 0.4], [0, 0.2, 0]], ['cyl', '#3a2a20', [0.4, 0.04, 0.4], [0, 0.76, 0]], ['cyl', '#2b2b2b', [0.03, 0.12, 0.03], [0.12, 1.02, 0]], ['ball', '#ffb347', [0.06, 0.06, 0.06], [0.12, 1.15, 0], null, 1]]
    : T.era === 'future' || T.era === 'deep'
      ? [['cyl', '#4a5168', [0.36, 0.5, 0.36], [0, 0.5, 0]], ['cyl', P.danger, [0.38, 0.07, 0.38], [0, 0.55, 0], null, 0.9], ['cyl', '#2f3340', [0.3, 0.05, 0.3], [0, 1.02, 0]]]
      : [['cyl', '#c8352a', [0.37, 0.5, 0.37], [0, 0.5, 0]], ['cyl', '#f4c34a', [0.385, 0.06, 0.385], [0, 0.62, 0]], ['cyl', '#7a1f18', [0.39, 0.04, 0.39], [0, 0.2, 0]], ['cyl', '#7a1f18', [0.39, 0.04, 0.39], [0, 0.98, 0]]]
  const barrels = LAY.barrels.map((b) => L.model(keg, { at: [b.x, 0, b.z] }))
  const stage = buildBlocks(L, T, LAY, dec)
  const goal = makeGoalView(L, T, sim, yawOf)

  // ---------- персонажи ----------
  // Свой вид из деталей темы (model) или персонаж набора; сломалась сборка деталей: персонаж (figure).
  function actor(look, model, scale) {
    const o = figure(L, look, model, 'topdown')
    o.userData.base = scale || 1
    o.scale.setScalar(scale || 1)
    return o
  }
  const HERO_K = 1.2, FOE_K = 1.15
  // Камера темы: смещение и точка взгляда; в изометрии стены и дома закрывают героя, он виден силуэтом.
  const CAM = CAM_VIEWS.topdown[T.camera] || CAM_VIEWS.topdown.three4, camOff = viewOffset(CAM), camLook = viewLook(CAM)
  const EYE = !!(LAY.city && T.camera === 'behind'), TOUCH = !!(globalThis.Golem && globalThis.Golem.isTouch)
  // Из-за спины: силуэт сквозь машины и мелочи (дома камеру к герою подтягивают); на телефоне без него (вызовы).
  const ghost = (o, color) => (CAM.xray || (EYE && !TOUCH) ? silhouette(o, color || P.accent) : o)
  // Город из-за спины: герой без своей модели — человек библиотеки в цвет одежды темы (фигура набора в центре кадра
  // выглядела «слепленной»); модель не пришла — прежняя фигура. Выключатели в адресе: gbeast=0, gcity=0.
  const heroBeast = EYE && !T.hero.model && beastMode() !== 'off' && !(typeof location !== 'undefined' && /[?&]gcity=0/.test(location.search || ''))
  const heroActor = (look) => {
    const o = bestiaryOf(L).actor('Human', { color: look.color || P.accent, color2: look.pants || '#2a2f3a', own: { skin: look.skin || '#d9a37a' }, fallback: () => figure(L, look, null, 'topdown') })
    o.userData.base = 1.1; o.scale.setScalar(1.1)
    return o
  }
  // Люди кодом (genre-humans.js) в городе только стендом ?ghuman=1: тема humans: true город не меняет (Дима 30.11: прежние
  // модели города смотрятся реалистичнее, новые люди только в шутере). Герой, полиция, банда и
  // прохожие — люди look3d-human.js (ствол и дубинка в руке); без выключателя всё как было. Рост: с уровня глаз как у
  // прежних фигур, в виде сверху на 20 % крупнее (тонкое тело сверху читается хуже толстой фигуры набора).
  // Люди, монстры и звери кодом (Дима 01.12): на аренах по умолчанию (humans: false и ?ghuman=0 выключают), город —
  // у реализма (style: 'real') по умолчанию, в мультяшных стилях только адресом ?ghuman=1. castMode: genre-beasts.js.
  const mode = castMode(T, LAY.city ? 'city' : 'arena'), cast = mode ? humanCast(L, { unit: EYE ? 1.59 : 1.9, max: 128, nearScale: EYE ? 1 : 1.9, gore: T.gore === true }) : null
  const heroHuman = !!(cast && !T.hero.model && humanKind(T.hero.look))
  let hero = heroHuman ? cast.actor({ look: T.hero.look, hold: T.hero.look.weapon, scale: HERO_K, seed: 1, opts: { gender: T.hero.look.gender || 'm', age: 'adult', bottom: 'pants' } }) : heroBeast ? heroActor(T.hero.look) : ghost(actor(T.hero.look, T.hero.model, HERO_K))
  // Герой-модель: прямая стойка, ствол темы у кисти, силуэт сквозь машины и мелочи (genre-topdown-city-hero.js).
  const heroRig = heroBeast && !heroHuman ? cityHero(L, T, { xray: CAM.xray || (EYE && !TOUCH) ? P.accent : null }) : null
  hero.play('idle')
  let heroHeld = T.hero.look.weapon
  // Смена ствола: свой герой на каждое оружие в руке, собирается один раз, дальше только видимость.
  // seat: место в сетевой игре (-1 одному: вид темы), у места свой цвет одежды.
  let seat = -1
  const heroes = { [heroHeld || '']: hero }
  const heroFig = (n, held) => {
    const key = (n < 0 ? '' : n + ':') + (held || '')
    return heroes[key] || (heroes[key] = n < 0 ? ghost(actor({ ...T.hero.look, weapon: held }, null, HERO_K)) : ghost(actor({ ...seatLook(T.hero.look, n), ...(held ? { weapon: held } : {}) }, seatModel(T.hero.model, n), HERO_K), seatColor(n)))
  }
  function swapHero(next) {
    if (next === hero) return
    const pos = hero.position, rot = hero.rotation.y
    hero.visible = false
    hero = next
    hero.visible = true
    hero.position.copy(pos); hero.rotation.y = rot
  }
  function arm(held) {
    if (heroHuman) { if (held) { heroHeld = held; hero.person.hold = holdOf(held) } return }
    if (T.hero.model || heroBeast || !held || held === heroHeld) return
    heroHeld = held
    swapHero(heroFig(seat, held))
  }
  // Другие герои сетевой игры: фигура места n по оружию в руке, кольцо цвета места.
  const mates = new Map()
  const heldOf = (h) => (h.guns ? (T.weapons.find((g) => g.id === h.guns.cur) || {}).held : h.held) || T.hero.look.weapon
  function mateOf(h) {
    let m = mates.get(h.n)
    if (!m) {
      m = { figs: {}, o: null, held: undefined, ring: new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: seatColor(h.n), transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false })) }
      m.ring.rotation.x = -Math.PI / 2; m.ring.renderOrder = 3; scene.add(m.ring)
      mates.set(h.n, m)
    }
    const held = T.hero.model ? '' : heldOf(h) || ''
    if (!m.o || m.held !== held) {
      const was = m.o, o = m.figs[held] || (m.figs[held] = ghost(actor({ ...seatLook(T.hero.look, h.n), ...(held ? { weapon: held } : {}) }, seatModel(T.hero.model, h.n), HERO_K), seatColor(h.n)))
      if (was && was !== o) { was.visible = false; o.position.copy(was.position); o.rotation.y = was.rotation.y } else o.position.set(h.x, 0, h.z)
      m.o = o; m.held = held
    }
    return m
  }
  function syncMates(S, dt) {
    const on = new Set()
    for (const h of S.heroes) {
      if (h === S.hero) continue
      on.add(h.n)
      const m = mateOf(h), o = m.o, out = h.down > 0
      o.visible = true
      o.position.set(h.x, 0, h.z)
      let dy = yawOf(h.aim) - o.rotation.y
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      o.rotation.y += dy * Math.min(1, dt * 16)
      o.play(out ? 'die' : h.moving || h.dashT > 0 ? 'run' : 'idle')
      m.ring.visible = !out
      m.ring.position.set(h.x, 0.04, h.z); m.ring.material.opacity = h.inv > 0 ? 0.3 : 0.75
    }
    for (const [n, m] of mates) if (!on.has(n)) { if (m.o) m.o.visible = false; m.ring.visible = false }
  }
  const proj = new THREE.Vector3()
  const anchor = new THREE.Object3D()
  scene.add(anchor)
  const eye = EYE ? makeEyeCam(L, T, sim, { touch: TOUCH }) : null
  if (!eye) L.follow(anchor, { offset: camOff, look: camLook, smooth: 7, xFollow: 1 })
  // Рамка тени под вид: у прежнего вида её ставит look3d, как раньше.
  const shade = CAM.shade || null, fwdX = -Math.sin(CAM.yaw), fwdZ = -Math.cos(CAM.yaw)
  if (shade) shadeFrame(L, shade.half)
  const cityView = LAY.city ? makeCityView(L, T, sim, { cast, yawOf, anchor, offset: camOff, look: camLook, reach: CAM.reach, top: T.camera === 'top', eye, touch: TOUCH, actorOf: (e) => actors.get(e.id) }) : null
  // Кольцо под героем цвета акцента: герой читается в любой толпе и на тёмной земле.
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: P.accent, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }))
  halo.rotation.x = -Math.PI / 2; halo.renderOrder = 3
  scene.add(halo)

  const pools = {}, actors = new Map(), dying = []
  // Бестиарий: модели темы и замена зверька по имени врага (genre-bestiary.js); выключатель в адресе (gbeast=0).
  const BEAST = bestiaryOf(L), beastOn = beastMode()
  // Пул по виду; у боссов свой ключ (не смешаться с врагом «boss»), у элиты и громилы свой.
  const poolKey = (e) => (e.boss ? '#boss' + e.bi : e.kind + (e.elite ? '*' : e.mini ? '!' : ''))
  function enemyActor(e) {
    const pool = pools[poolKey(e)] || (pools[poolKey(e)] = [])
    let o = pool.pop()
    if (o) { o.visible = true; o.position.y = 0; o.rotation.set(0, 0, 0); o.scale.setScalar(o.userData.base); o.play('run') } else {
      const k = sim.defOf(e), fc = foeCode(k, mode), mk = fc && fc.monster, bk = fc && fc.beast, sc0 = mk || bk ? null : beastFor(k, beastOn)
      // Город с уровня глаз: полиция и банда без своей модели — люди библиотеки в цвет формы (не фигуры набора).
      const pick = cast ? null : sc0 || (eye && LAY.city && beastOn !== 'off' && !k.model ? { model: 'Human', color: (k.look && k.look.color) || '#2f5fd8', color2: (k.look && k.look.pants) || '#23262e', size: 1 } : null), sc = (e.boss ? k.size : k.size || 1) * FOE_K * (e.elite ? 1.15 : e.mini ? 1.5 : 1)
      // Модель бестиария в обёртке (пока не загрузилась или не пришла — прежняя фигура), иначе фигура как раньше.
      if (bk) {
        // зверь на четырёх ногах кодом (look3d-beast-*.js) своего роста
        o = cast.actor({ look: k.look, beast: bk, scale: sc, seed: 1000 + (e.id % 997) })
      } else if (mk) {
        // монстр кодом (зомби, чудище, робот, пришелец, слизень) своего роста; робот-стрелок с пистолетом
        o = cast.actor({ look: k.look, kind: mk, hold: (k.look && k.look.weapon) || (mk === 'robot' && k.role === 'shooter' ? 'pistol' : ''), scale: sc, seed: 1000 + (e.id % 997) })
      } else if (cast && !sc0 && !k.model && humanKind(k.look)) {
        // человек кодом: вид темы (цвета, шлем, кепка), предмет из оружия вида; роль стрелка — ствол наизготовку
        o = cast.actor({ look: k.look, hold: (k.look && k.look.weapon) || (k.role === 'shooter' ? 'pistol' : ''), scale: sc, seed: 1000 + (e.id % 997), opts: { age: 'adult', bottom: 'pants' } })
      } else if (pick) {
        o = BEAST.actor(pick.model, { color: pick.color, color2: pick.color2, size: pick.size, fallback: () => figure(L, { angry: true, ...plainLook(k.look) }, k.model, 'topdown') })
        o.userData.base = sc; o.scale.setScalar(sc)
      } else o = actor({ angry: true, ...plainLook(k.look) }, k.model, sc)
      if (e.elite) L.glow(o, P.gold, 1.6)
      if (e.mini) L.glow(o, P.danger, 2)
      o.play('run')
    }
    o.userData.kind = poolKey(e)
    o.position.set(e.x, 0, e.z)
    return o
  }
  function release(o) { o.visible = false; (pools[o.userData.kind] || (pools[o.userData.kind] = [])).push(o) }

  // ---------- снаряды, подборы, подсказки ----------
  const SHOT_MODEL = {
    bullet: [['ball', '#ffe08a', [0.09, 0.09, 0.22], [0, 0, 0], null, 1]],
    arrow: [['cyl', '#8a5a34', [0.025, 0.4, 0.025], [0, 0, 0], [Math.PI / 2, 0, 0]], ['cone', '#c3cbd8', [0.05, 0.1, 0.05], [0, 0, -0.45], [-Math.PI / 2, 0, 0]], ['box', '#f1e6cc', [0.06, 0.005, 0.08], [0, 0, 0.36]]],
    orb: [['ball', P.danger, [0.2, 0.2, 0.2], [0, 0, 0], null, 1], ['ball', '#ffffff', [0.1, 0.1, 0.1], [0, 0, 0], null, 1]],
    spit: [['ball', '#9be04a', [0.2, 0.17, 0.24], [0, 0, 0], null, 0.8], ['ball', '#e8ff9a', [0.08, 0.08, 0.08], [0, 0.05, -0.05], null, 1]],
    fire: [['ball', '#ff8a2a', [0.22, 0.22, 0.22], [0, 0, 0], null, 1], ['ball', '#fff2a0', [0.11, 0.11, 0.11], [0, 0, 0], null, 1]],
  }
  const shotPool = {}, shots = new Map()
  function shotMesh(s) {
    const look = s.boss ? 'orb' : s.look, pool = shotPool[look] || (shotPool[look] = [])
    const m = pool.pop() || L.model(SHOT_MODEL[look] || SHOT_MODEL.orb)
    m.visible = true; m.userData.look = look
    m.scale.setScalar(s.boss ? 1.4 : 1)
    return m
  }
  const drops = new Map()
  function dropMesh(p) {
    let o
    if (p.kind === 'heal') o = L.prop('heart', { size: 1.1 })
    else if (p.kind === 'ammo') o = L.prop('crate', { size: 0.5 })
    else if (p.kind === 'cash') o = L.prop('coin', { size: 1.3 })
    else o = L.prop(HELD_PROP[T.weapons.find((g) => g.id === p.gun)?.held] || 'gun', { size: 1.3 })
    o.position.set(p.x, p.kind === 'ammo' ? 0 : 0.6, p.z)
    L.glow(o, p.kind === 'heal' ? P.danger : P.gold, 2.2)
    return o
  }
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; scene.add(m); return m }
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48), discGeo = new THREE.CircleGeometry(1, 40), laneGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const marks = new Map()
  function mark(e, kind, r, time) {
    const lane = kind === 'charge', m = lane ? flat(laneGeo, P.danger, 0.3) : flat(discGeo, P.danger, 0.18)
    const edge = lane ? null : flat(ringGeo, P.danger, 0.85)
    marks.set(e.id, { m, edge, kind, r: r || 1.4, t: 0, time: time || 0.6, e })
  }
  // Геометрии подсказок общие, материалы свои: убираем меш и его материал.
  function unmark(id) { const k = marks.get(id); if (!k) return; for (const m of [k.m, k.edge]) if (m) { scene.remove(m); m.material.dispose() } marks.delete(id) }
  const reticle = flat(ringGeo, P.accent, 0.9)
  reticle.scale.setScalar(0.45)
  const lock = flat(ringGeo, P.accent, 0.7)

  function sync(dt, time, aim) {
    const S = sim.S, H = S.hero
    hero.position.set(H.x, 0, H.z)
    halo.position.set(H.x, 0.04, H.z); halo.material.opacity = H.inv > 0 ? 0.3 : 0.75
    hero.rotation.y = yawOf(H.aim)
    hero.play(S.lost || H.down > 0 ? 'die' : H.moving || H.dashT > 0 ? 'run' : 'idle')
    hero.speed = H.dashT > 0 ? 2 : 1
    if (heroRig) heroRig.sync(hero, (H.guns && T.weapons.find((g) => g.id === H.guns.cur)) || T.weapons[0], !!(S.lost || H.down > 0))
    // человек-герой со стволом целится туда же, куда смотрит прицел боя (ходит при этом вбок и назад)
    if (heroHuman) { const pp = hero.person, gun = pp.hold === 'pistol' || pp.hold === 'rifle'; pp.aim(gun && !(S.lost || H.down > 0) && !(S.city && S.city.car) ? { x: H.x + Math.cos(H.aim) * 6, y: 1.25, z: H.z + Math.sin(H.aim) * 6 } : null) }
    anchor.position.lerp({ x: H.x, y: 0, z: H.z }, Math.min(1, dt * 10))
    if (shade) shadeAt(L, anchor.position.x + fwdX * shade.ahead, anchor.position.z + fwdZ * shade.ahead)
    if (S.heroes && (S.heroes.length > 1 || mates.size)) { halo.visible = !(H.down > 0); syncMates(S, dt) }
    const seen = new Set()
    for (const e of S.enemies) {
      let o = actors.get(e.id)
      if (!o) { o = enemyActor(e); actors.set(e.id, o) }
      seen.add(e.id)
      o.position.set(e.x, 0, e.z)
      const want = yawOf(e.face)
      let dy = want - o.rotation.y
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      o.rotation.y += dy * Math.min(1, dt * 12)
      const mode = !e.idle && (e.st === 'move' || e.st === 'charge' || (e.st === 'rest' && !e.boss)) ? 'run' : 'idle'
      if (o.userData.beast) {
        // Модель: шаг и бег по скорости врага; замах начат так, чтобы кадр удара пришёлся на удар боя.
        if (e.st === 'wind' && o.userData.st !== 'wind') o.strike(e.t)
        o.userData.st = e.st
        o.move(mode === 'run' ? (e.st === 'charge' ? e.speed * 2.2 : e.speed) : 0)
        o.userData.mode = mode
      } else if (o.userData.mode !== mode) { o.play(mode); o.userData.mode = mode }
      o.speed = e.st === 'charge' ? 2.2 : e.speed / 3.3
      if (o.person) { const k = sim.defOf(e); o.userData.from = H; cast.state(o, e.st, { at: { x: H.x, y: 1.2, z: H.z }, ranged: k.role === 'shooter' || (k.role === 'tank' && !!(k.look && k.look.weapon)), alert: Math.hypot(H.x - e.x, H.z - e.z) < 9 }) }
      if (e.st === 'fuse' && Math.floor(time * 8) % 2 === 0) L.fx.flash(o, '#ffffff', 0.06)
      if (o.userData.model && e.st === 'move') o.position.y = Math.abs(Math.sin(time * 9 + e.id)) * 0.12
    }
    for (const [id, o] of actors) if (!seen.has(id)) { actors.delete(id); dying.push({ o, t: 0 }); o.play('die'); unmark(id) }
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i]; d.t += dt
      if (d.o.userData.model) d.o.rotation.z = Math.min(1.5, d.t * 6)
      if (d.t > 1.1) d.o.position.y = -(d.t - 1.1) * 1.6
      if (d.t > 1.7) { release(d.o); dying.splice(i, 1) }
    }
    // Подсказки угроз: круг удара и фитиля растёт к сроку, линия тарана по курсу.
    for (const [id, k] of marks) {
      k.t += dt
      const e = k.e, u = Math.min(1, k.t / k.time)
      if (e.hp <= 0 || (k.kind === 'charge' ? e.st !== 'aim' && e.st !== 'charge' : k.t > k.time + 0.15)) { unmark(id); continue }
      k.m.visible = true
      if (k.kind === 'charge') {
        k.m.position.set(e.x, 0.04, e.z); k.m.rotation.set(-Math.PI / 2, 0, -Math.atan2(e.lz, e.lx) - Math.PI / 2)
        k.m.scale.set(e.r * 2, (e.boss ? 11 : 9) + 1, 1); k.m.material.opacity = 0.18 + 0.25 * u
      } else {
        k.m.position.set(e.x, 0.04, e.z); k.m.scale.setScalar(k.r * u); k.m.material.opacity = 0.12 + 0.18 * u
        k.edge.visible = true; k.edge.position.set(e.x, 0.05, e.z); k.edge.scale.setScalar(k.r)
      }
    }
    // Снаряды и подборы по спискам боя.
    const sseen = new Set()
    for (const s of S.shots) {
      let m = shots.get(s.id)
      if (!m) { m = shotMesh(s); shots.set(s.id, m) }
      sseen.add(s.id)
      m.position.set(s.x, 0.9, s.z); m.rotation.y = -Math.atan2(s.vz, s.vx) - Math.PI / 2
    }
    for (const [id, m] of shots) if (!sseen.has(id)) { m.visible = false; shotPool[m.userData.look].push(m); shots.delete(id) }
    const dseen = new Set()
    for (const p of S.drops) {
      let o = drops.get(p.id)
      if (!o) { o = dropMesh(p); drops.set(p.id, o) }
      dseen.add(p.id)
      o.visible = p.life > 4 || Math.floor(time * 6) % 2 === 0
      if (p.kind !== 'heal') o.rotation.y += dt * 1.5
    }
    for (const [id, o] of drops) if (!dseen.has(id)) { L.remove(o); drops.delete(id) }
    S.barrels.forEach((b, i) => { barrels[i].visible = b.alive })
    if (stage.door) stage.door.visible = !S.open
    goal.sync(dt, time)
    if (eye) eye.place(dt, S)
    if (cityView) cityView.sync(dt, time, hero, halo)
    if (eye) halo.visible = false
    if (cast) cast.update(dt)
    // Прицел: кольцо под курсором; у цели автоприцела кольцо под ногами.
    reticle.visible = !!aim && !S.lost
    if (aim) reticle.position.set(aim.x, 0.06, aim.z)
    const tg = !aim && S.target ? S.enemies.find((e) => e.id === S.target) : null
    lock.visible = !!tg
    if (tg) { lock.position.set(tg.x, 0.05, tg.z); lock.scale.setScalar(tg.r + 0.45 + Math.sin(time * 10) * 0.05) }
  }
  function reset() {
    if (heroHuman && hero.person.dead) hero.person.revive()
    for (const [id, o] of actors) { release(o); actors.delete(id) }
    for (const d of dying) release(d.o)
    dying.length = 0
    for (const id of [...marks.keys()]) unmark(id)
    for (const [id, m] of shots) { m.visible = false; shotPool[m.userData.look].push(m); shots.delete(id) }
    for (const [id, o] of drops) { L.remove(o); drops.delete(id) }
    hero.play('idle')
    anchor.position.set(sim.S.hero.x, 0, sim.S.hero.z)
    for (const m of mates.values()) { if (m.o) m.o.visible = false; m.ring.visible = false }
    halo.visible = !eye
    if (cityView) cityView.reset()
    if (eye) eye.reset(sim.S)
  }
  return {
    sync, reset, mark, arm, barrels, goal, city: cityView, eye, cast,
    // Выстрел своего героя (genre-topdown.js): у человека кодом отдача.
    recoil() { if (heroHuman && hero.person) hero.person.shoot() },
    get hero() { return hero },
    actorOf: (e) => actors.get(e.id) || null,
    anchor,
    // Сеть: своё место (цвет героя и кольца), фигура героя h (свой или другой), точка на экране.
    seat(n) {
      n = n >= 0 ? n | 0 : -1
      if (n === seat) return
      seat = n
      if (!heroHuman) swapHero(heroFig(seat, heroHeld))
      halo.material.color.set(seat < 0 ? P.accent : seatColor(seat))
    },
    figOf: (h) => (!h || h === sim.S.hero ? hero : mates.has(h.n) ? mates.get(h.n).o : null),
    screenOf(x, y, z) {
      proj.set(x, y, z).project(L.camera)
      if (proj.z > 1 || proj.z < -1) return null
      const r = L.renderer.domElement.getBoundingClientRect()
      return [r.left + (proj.x + 1) / 2 * r.width, r.top + (1 - proj.y) / 2 * r.height]
    },
  }
}
