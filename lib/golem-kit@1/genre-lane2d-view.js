/*
 * genre-lane2d-view.js: вид движка «дорога сверху» (genre-lane2d.js) на Phaser и look2d. Дорога строго сверху: полотно
 * с разметкой (genre-lane2d-art.js) едет под камерой, по обочинам куски окружения по теме (лес и поле: деревья L.tree
 * вида сверху, город: тротуар, дома L.house и фонари, пустыня, снег, берег). Машины трафика, полиция и своя машина из
 * листа L.car (носом вверх, встречные носом вниз, своя краска), мигалки и фары свечением, у разбитых дым. Подборы:
 * нитро, канистра, ключ ремонта L.item('hammer'), монета L.tex('coin'). Конусы, масло, блоки. Ночь: тёмный слой, фары и
 * фонари поверх сложением; дождь и снег: частицы look2d (air). Камера держит машину внизу экрана, на скорости машина
 * ниже и камера отъезжает (видно больше дороги впереди), за краем экрана стрелки о машинах, в которые скоро влетишь.
 * Отклик на события игры: L.juice (juice2d) без вспышек экрана и стоп-кадров (04.12: «моргает экран»), звук, лёгкая
 * тряска.
 *
 *   const V = makeView(scene, L, T, eng)   V.build(sim)  V.update(dt)  V.feel(events)  V.add(obj, at)
 */
import { makeArt } from './genre-lane2d-art.js'
import { CAR_W, BASE } from './genre-lane2d-sim.js'
import { carLen } from './genre-lane2d-theme.js'

const SEG = 4 // окружение кусками по 4 полосы пути
const PICK_COL = { nitro: '#59a8ff', fuel: '#ff6b3d', repair: '#5fdc6a', cash: '#ffd23d' }
const SIDE_KIT = {
  forest: { trees: ['tree', 'pine', 'tree', 'birch', 'bush'], n: 3 },
  field: { trees: ['bush', 'bush', 'tree', 'rock'], n: 2 },
  city: { trees: ['tree', 'bush'], n: 1, houses: ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_skyscraper_a', 'house_skyscraper_b', 'house_h'] },
  desert: { trees: ['rock', 'dead', 'palm', 'rock', 'bush'], n: 2 },
  snow: { trees: ['pine', 'pine', 'rock', 'dead'], n: 3 },
  coast: { trees: ['palm', 'palm', 'bush', 'rock'], n: 2, houses: ['cottage_a', 'cottage_c', 'cottage_e', 'cottage_g'] },
}
const look2dNight = (L) => !!(L.look && L.look.night)
function rng(seed) { let a = (seed >>> 0) % 2147483647 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } }

export function layoutOf(W, H, T) {
  const N = T.road.lanes, portrait = H > W * 1.05
  // Телефон вертикально: на узкой дороге (3 полосы и меньше) полоса не шире H / 12, иначе впереди видно меньше 8 полос
  // пути (баланс 04.12: на трёх полосах было около 6,8).
  const lw = Math.max(22, Math.round(portrait ? Math.min((W * 0.8) / (N + 0.7), H / 12) : Math.min(H / 10.5, (W * 0.7) / (N + 0.7))))
  return { lw, portrait }
}

export function makeView(scene, L, T, eng) {
  const Ph = globalThis.Phaser
  const W = scene.scale.width, H = scene.scale.height
  const { lw, portrait } = layoutOf(W, H, T)
  const N = T.road.lanes, J = L.juice, Pal = L.palette
  const A = makeArt(scene, L, T, lw)
  const roadW = (N + A.SH * 2) * lw, x0 = Math.round((W - N * lw) / 2)
  // Отъезд камеры на скорости: слои под камерой (полотно, земля, ночь) с запасом по краям, чтобы при отъезде не было
  // пустых полос.
  const ZMIN = portrait ? 0.88 : 0.84
  const px = Math.ceil((W * (1 / ZMIN - 1)) / 2) + 8, py = Math.ceil((H * (1 / ZMIN - 1)) / 2) + 8
  const wx = (x) => x0 + x * lw, wy = (y) => -y * lw
  const cam = scene.cameras.main
  const kit = SIDE_KIT[T.road.side] || SIDE_KIT.forest
  const night = T.time === 'night', dusk = T.time === 'dusk'
  const hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  let sim = null, segs = new Map(), cars = new Map(), cops = new Map(), picks = new Map(), obst = new Map(), me = null, meKey = '', beams = null
  let addList = [], camY = 0, clock = 0, skidT = 0, smokeT = 0, sirenOn = false
  // Краска листа машин серая или белая у части видов: перекраска листа их не берёт, свой цвет даём оттенком.
  const ACHRO = { suv: 1, minivan: 1, van: 1, police: 1, ambulance: 1, bus: 1, truck: 1 }
  const keyOf = (kind, color, dir) => L.car(kind, { len: carLen(kind) * lw, color: color && !ACHRO[kind] ? color : undefined, dir })
  const paint = (sp, kind, color) => { if (color && ACHRO[kind]) sp.setTint(hex(G2.looks ? G2.looks.mix(color, '#ffffff', kind === 'suv' || kind === 'minivan' ? 0.55 : 0.2) : color)); else sp.clearTint(); return sp }
  const G2 = globalThis.Golem || {}

  // Полотно и тротуары: под камерой, рисунок едет за путём.
  const road = scene.add.tileSprite(x0 - A.SH * lw, -py, roadW, H + lw * 2 + py * 2, A.road).setOrigin(0, 0).setScrollFactor(0).setDepth(-500)
  const groundTs = A.ground ? scene.add.tileSprite(-px, -py, W + px * 2, H + py * 2, A.ground).setOrigin(0, 0).setScrollFactor(0).setDepth(-998) : null
  const walks = T.road.side === 'city' ? [-1, 1].map((s) => scene.add.tileSprite(s < 0 ? x0 - A.SH * lw - lw * 1.2 : x0 + N * lw + A.SH * lw, -py, lw * 1.2, H + lw * 2 + py * 2, A.walk).setOrigin(0, 0).setScrollFactor(0).setDepth(-490)) : []
  // Небо и пол look2d (во весь кадр, под камерой) тоже с запасом.
  for (const o of scene.children.list.slice()) {
    if (o.scrollFactorX !== 0 || !(o.depth <= -990) || o === groundTs) continue
    if (o.type === 'TileSprite' && o.setSize) { o.setPosition(-px, -py); o.setSize(W + px * 2, H + py * 2) }
    else if (o.setDisplaySize) o.setPosition(-px, -py).setDisplaySize(W + px * 2, H + py * 2)
  }
  // Ночь и сумерки: тёмный слой поверх мира, фары и фонари над ним сложением.
  // Со светом look2d (WebGL на компьютере) ночь уже темнее светом: свой слой слабее и свет мягче, иначе на ночной
  // дороге машин почти не видно (04.12, снимок в WebGL: своя машина терялась).
  // Виньетка look2d по краям кадра: в гонке края кадра и есть дорога впереди и обочины. Ночью (неон) она гасила кадр
  // почти в чёрный (замер в WebGL 04.12: средняя яркость 7 из 255, без неё 30): здесь только лёгкая.
  const vg = L.post && L.post.fx && L.post.fx.vignette
  if (vg && typeof vg.strength === 'number') { vg.strength = Math.min(vg.strength, 0.2); if (typeof vg.radius === 'number') vg.radius = Math.max(vg.radius, 1) }
  const lit = !!(L.light && L.light.on)
  if (lit && (night || dusk || (look2dNight(L)))) L.light.ambient(night || look2dNight(L) ? '#8d93b4' : '#c9bfc6')
  const dark = night || dusk ? scene.add.rectangle(-px, -py, W + px * 2, H + py * 2, night ? 0x0a0c22 : 0x2a1830, night ? (lit ? 0.34 : 0.6) : lit ? 0.14 : 0.28).setOrigin(0, 0).setScrollFactor(0).setDepth(880) : null
  // Читаемость на скорости: светлый мягкий ободок под каждой машиной (тёмная машина на тёмном асфальте видна),
  // у встречных красноватый; стрелки у верхнего края о машинах впереди за кадром, в которые скоро влетишь.
  // Цвет запечён в картинку (оттенок setTint на холсте Canvas не работает, а слабые машины играют на Canvas).
  const canvasTex = (key, w, h, draw) => { if (!scene.textures.exists(key)) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); scene.textures.addCanvas(key, c) } return key }
  const rim = (col) => canvasTex('lane2d:rim:' + col, 64, 128, (x) => { x.shadowColor = col; x.shadowBlur = 14; x.fillStyle = col; x.beginPath(); if (x.roundRect) x.roundRect(14, 14, 36, 100, 12); else x.rect(14, 14, 36, 100); x.fill() })
  const warn = (col) => canvasTex('lane2d:warn:' + col, 64, 64, (x) => {
    x.lineJoin = 'round'; x.lineCap = 'round'
    for (const [y0, a] of [[10, 0.6], [28, 1]]) {
      x.globalAlpha = a; x.beginPath(); x.moveTo(10, y0); x.lineTo(32, y0 + 18); x.lineTo(54, y0)
      x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 16; x.stroke()
      x.strokeStyle = col; x.lineWidth = 10; x.stroke()
    }
  })
  const RIM = { same: rim('#ffffff'), on: rim('#ff8a70') }, WARN = { own: warn('#ff3b30'), near: warn('#ffb020') }
  const RIM_A = night ? 0.2 : dusk ? 0.24 : 0.2
  const warns = Array.from({ length: Math.max(2, N) }, () => scene.add.image(0, 0, WARN.own).setDepth(980).setVisible(false))
  const skids = []

  // ---------- окружение ----------
  function makeSeg(s) {
    const r = rng((T.seed || 7) * 7919 + s * 104729), objs = [], y0 = s * SEG
    const edgeL = x0 - A.SH * lw - (walks.length ? lw * 1.2 : 0), edgeR = x0 + N * lw + A.SH * lw + (walks.length ? lw * 1.2 : 0)
    for (const side of [-1, 1]) {
      const room = side < 0 ? edgeL : W - edgeR
      if (room < lw * 0.8) continue
      const at = (d) => (side < 0 ? edgeL - d : edgeR + d)
      // Дома: в городе и на берегу вдоль дороги.
      if (kit.houses && r() < (T.road.side === 'city' ? 0.85 : 0.35)) {
        const name = kit.houses[Math.floor(r() * kit.houses.length)], h = lw * (name.includes('sky') ? 4.2 : 2.8)
        const im = scene.add.image(at(lw * 0.5), wy(y0 + r() * 1.5), L.house(name, { h })).setOrigin(side < 0 ? 1 : 0, 1).setDepth(-300 + y0 * 0.001)
        if (im.displayWidth > room * 0.95) im.setScale((room * 0.95) / im.displayWidth)
        objs.push(im)
      }
      for (let i = 0; i < kit.n; i++) {
        if (r() < 0.25) continue
        const kind = kit.trees[Math.floor(r() * kit.trees.length)], d = lw * (0.5 + r() * Math.max(0.6, room / lw - 1.2))
        if (kit.houses && T.road.side === 'city' && d < lw * 3.2) continue
        if (eng.low && i > 0) continue
        const size = Math.round(lw * (kind === 'bush' || kind === 'rock' ? 0.9 + r() * 0.5 : 1.7 + r() * 0.9))
        const tr = L.tree(at(d), wy(y0 + r() * SEG), { kind, size })
        tr.setDepth(-200 - wy(y0) * 0.0001)
        objs.push(tr)
      }
      // Фонари вдоль дороги (город и ночью везде), свет пятном.
      if ((T.road.side === 'city' || night) && s % 2 === 0) {
        const lx = side < 0 ? x0 - A.SH * lw - lw * 0.25 : x0 + N * lw + A.SH * lw + lw * 0.25, ly = wy(y0 + (side < 0 ? 0.5 : 2.5))
        objs.push(scene.add.image(lx, ly, A.lamp).setDepth(-150))
        if (night || dusk) objs.push(scene.add.image(lx + side * -lw * 0.6, ly, A.spot).setBlendMode(Ph.BlendModes.ADD).setDepth(890).setAlpha(night ? 1 : 0.6))
      }
    }
    return objs
  }
  function segsFor(Py) {
    const a = Math.floor((Py - 8) / SEG), b = Math.floor((Py + H / lw + 4) / SEG)
    for (let s = a; s <= b; s++) if (!segs.has(s)) segs.set(s, makeSeg(s))
    for (const [s, objs] of segs) if (s < a - 1 || s > b + 1) { for (const o of objs) o.destroy(); segs.delete(s) }
  }

  // ---------- сборка этапа ----------
  function clearMap(m) { for (const v of m.values()) { if (v.extra) for (const e of v.extra) e.destroy(); v.destroy() } m.clear() }
  function build(s) {
    sim = s
    for (const objs of segs.values()) for (const o of objs) o.destroy()
    segs = new Map()
    clearMap(cars); clearMap(cops); clearMap(picks); clearMap(obst)
    for (const k of skids) k.destroy()
    skids.length = 0
    if (me) { me.destroy(); me = null }
    if (beams) { for (const b of beams) b.destroy(); beams = null }
    const P = sim.S.P
    me = paint(scene.add.image(0, 0, keyOf(P.kind, P.color, 'up')).setDepth(25), P.kind, P.color); meKey = P.kind + P.color
    if (night || dusk) beams = [scene.add.image(0, 0, A.beam).setOrigin(0.5, 1).setBlendMode(Ph.BlendModes.ADD).setDepth(895).setAlpha(night ? 0.95 : 0.5)]
    camK = camWant(); zoom = zoomWant(); cam.setZoom(zoom); camY = camTarget(); cam.setScroll(0, camY)
    segsFor(P.y)
    for (const a of addList) place(a)
  }
  // Камера: машина внизу экрана (на телефоне выше, над кнопками), на скорости ниже и камера отъезжает: больше дороги
  // впереди. Было наоборот (04.12): на скорости и с нитро машина поднималась к середине и впереди было видно меньше
  // всего, около 0,4 с до удара; теперь около 0,7 с и стрелки за кадром. Смягчается только место машины на экране и
  // отъезд, сама камера идёт за машиной без отставания.
  // Дождь, снег, туман без полиции: камера смотрит дальше вперёд, своя машина ниже (баланс 04.12: видимость в дождь).
  const far = T.weather !== 'clear' && !T.police.on ? 0.04 : 0
  let camK = (portrait ? 0.66 : 0.76) + far, zoom = 1
  const fast = () => Math.max(0, Math.min(1, (sim.S.P.v - BASE.cruise) / (BASE.nitro - BASE.cruise - 1)))
  const camWant = () => Math.min(portrait ? 0.76 : 0.88, (portrait ? 0.68 : 0.77) + far + fast() * (portrait ? 0.07 : 0.1))
  const zoomWant = () => 1 - (1 - ZMIN) * fast()
  // Место машины на экране camK при отъезде zoom (камера масштабирует вокруг середины кадра).
  function camTarget() { return wy(sim.S.P.y) - H / 2 - (H * camK - H / 2) / zoom }
  const viewTop = () => camY + H / 2 - H / 2 / zoom

  // ---------- машины ----------
  function carSprite(map, c, cop) {
    let sp = map.get(c.id)
    if (!sp) {
      sp = paint(scene.add.image(0, 0, keyOf(c.kind, c.color, c.dir < 0 ? 'down' : 'up')).setDepth(cop ? 22 : 20), c.kind, c.color)
      sp.extra = []
      sp.rim = scene.add.image(0, 0, c.dir < 0 ? RIM.on : RIM.same).setDepth(cop ? 21.5 : 19.5).setAlpha(c.dir < 0 ? RIM_A * 1.5 : RIM_A)
      sp.extra.push(sp.rim)
      if (cop) sp.extra.push(scene.add.image(0, 0, A.flash('rgba(255,50,50,1)')).setBlendMode(Ph.BlendModes.ADD).setDepth(896), scene.add.image(0, 0, A.flash('rgba(60,120,255,1)')).setBlendMode(Ph.BlendModes.ADD).setDepth(896))
      else if (night || dusk) sp.extra.push(scene.add.image(0, 0, A.beam).setOrigin(0.5, 1).setBlendMode(Ph.BlendModes.ADD).setDepth(894).setScale(0.75).setAlpha(night ? 0.7 : 0.35))
      if (J.pop && !eng.fast && c.parked) J.pop(sp)
      map.set(c.id, sp)
    }
    return sp
  }
  function drawCars(list, map, cop) {
    const seen = new Set()
    for (const c of list) {
      if (Math.abs(c.y - sim.S.P.y) > H / lw + 6) continue
      seen.add(c.id)
      const sp = carSprite(map, c, cop), down = c.state === 'wreck' || c.state === 'hit'
      sp.setPosition(wx(c.x), wy(c.y)).setRotation(c.rot || 0)
      // Разбитая серая каждый кадр: вспышка удара снимала оттенок, и машина мигала обратно цветной (04.12).
      if (down) { sp.broken = true; sp.setTint(0x6a6a72) }
      sp.rim.setPosition(sp.x, sp.y).setRotation(sp.rotation).setDisplaySize(CAR_W * lw * 1.6, c.len * lw * 1.3).setVisible(!down)
      if (cop) {
        const on = c.state === 'chase' || c.state === 'block', ph = Math.floor((clock + (c.siren || 0)) * 6) % 2
        const [, red, blue] = sp.extra, dx = lw * 0.14, cos = Math.cos(sp.rotation), sin = Math.sin(sp.rotation)
        red.setPosition(sp.x - dx * cos, sp.y - dx * sin).setVisible(on && ph === 0)
        blue.setPosition(sp.x + dx * cos, sp.y + dx * sin).setVisible(on && ph === 1)
      } else if (sp.extra[1]) {
        const b = sp.extra[1], d = (c.dir < 0 ? 1 : -1) * c.len * lw * 0.45
        b.setPosition(sp.x, sp.y + d).setRotation(c.dir < 0 ? Math.PI : 0).setVisible(!down)
      }
    }
    for (const [id, sp] of map) if (!seen.has(id)) { for (const e of sp.extra) e.destroy(); sp.destroy(); map.delete(id) }
  }
  function drawThings() {
    const S = sim.S, seenP = new Set(), seenO = new Set()
    for (const p of S.picks) {
      if (p.taken) continue
      seenP.add(p.id)
      let im = picks.get(p.id)
      if (!im) {
        const key = p.kind === 'nitro' ? A.nitro : p.kind === 'fuel' ? A.fuel : p.kind === 'repair' ? L.item('hammer', { size: Math.round(lw * 0.7), view: 'top' }) : L.tex('coin', { size: Math.round(lw * 0.55) })
        im = scene.add.image(0, 0, key).setDepth(12); im.extra = []
        // Цветной круг под подбором: видно на асфальте днём и ночью.
        im.extra.push(scene.add.image(0, 0, A.ring(PICK_COL[p.kind] || Pal.gold)).setDepth(11))
        picks.set(p.id, im)
      }
      const bob = Math.sin(clock * 4 + p.id) * lw * 0.05
      im.setPosition(wx(p.x), wy(p.y) + bob).setScale(1 + Math.sin(clock * 6 + p.id) * 0.06)
      im.extra[0].setPosition(im.x, im.y).setScale(0.9 + Math.sin(clock * 5 + p.id) * 0.12).setAlpha(0.75 + Math.sin(clock * 5 + p.id) * 0.2)
    }
    for (const [id, im] of picks) if (!seenP.has(id)) { for (const e of im.extra) e.destroy(); im.destroy(); picks.delete(id) }
    for (const b of S.obst) {
      seenO.add(b.id)
      let im = obst.get(b.id)
      if (!im) { im = scene.add.image(0, 0, b.kind === 'oil' ? A.oil : b.kind === 'cone' ? A.cone : A.block).setDepth(b.kind === 'oil' ? -400 : 15); im.extra = []; obst.set(b.id, im) }
      im.setPosition(wx(b.x), wy(b.y))
      if (b.hit && b.kind === 'cone' && !im.down) { im.down = true; scene.tweens.add({ targets: im, x: im.x + (Math.random() - 0.5) * lw, y: im.y - lw * 0.8, angle: 200, alpha: 0.6, duration: 380 }) }
    }
    for (const [id, im] of obst) if (!seenO.has(id)) { im.destroy(); obst.delete(id) }
  }

  // ---------- кадр ----------
  function update(dt) {
    if (!sim) return
    clock += dt
    const S = sim.S, P = S.P
    camK += (camWant() - camK) * Math.min(1, dt * 2)
    zoom += (zoomWant() - zoom) * Math.min(1, dt * 1.5)
    cam.setZoom(Math.round(zoom * 1000) / 1000)
    camY = camTarget()
    cam.setScroll(0, Math.round(camY))
    road.tilePositionY = Math.round(camY) % (lw * 2)
    for (const w of walks) w.tilePositionY = Math.round(camY) % lw
    if (groundTs) groundTs.tilePositionY = Math.round(camY) % 128
    segsFor(P.y)
    // Своя машина: угон меняет вид; руль чуть поворачивает кузов, в заносе крутит.
    if (P.kind + P.color !== meKey) { meKey = P.kind + P.color; paint(me.setTexture(keyOf(P.kind, P.color, 'up')), P.kind, P.color) }
    const lean = Math.max(-0.35, Math.min(0.35, Math.atan2(P.vx, Math.max(4, P.v)))) + (P.spin > 0 ? Math.sin(clock * 18) * 0.5 : 0)
    me.setPosition(wx(P.x), wy(P.y)).setRotation(lean)
    // Неуязвимость после удара: мягкое мерцание, не стробоскоп (04.12).
    me.setAlpha(P.inv > 0 ? 0.72 + 0.28 * Math.cos(clock * 14) : 1)
    if (beams) beams[0].setPosition(me.x + Math.sin(lean) * P.len * lw * 0.45, me.y - Math.cos(lean) * P.len * lw * 0.45).setRotation(lean)
    drawCars(S.cars, cars, false)
    drawCars(S.cops, cops, true)
    drawThings()
    warnAhead()
    // Следы шин: тормоз, занос, резкий руль.
    skidT -= dt
    if (skidT <= 0 && (P.spin > 0 || Math.abs(P.vx) > 3 || (P.v > 6 && P.brake))) {
      skidT = 0.05
      for (const s of [-1, 1]) {
        const k = skids.length > 90 ? skids.shift() : scene.add.image(0, 0, A.skid).setDepth(-450)
        k.setPosition(wx(P.x) + s * lw * 0.22, wy(P.y) + P.len * lw * 0.3).setRotation(lean).setAlpha(0.9)
        skids.push(k)
      }
    }
    for (const k of skids) if (k.y > camY + H + lw) k.setAlpha(0)
    // Дым у побитой машины и у разбитых рядом.
    smokeT -= dt
    if (smokeT <= 0 && J.puff && !eng.low) {
      smokeT = 0.18
      if (P.hp < P.max * 0.35) J.puff(me.x, me.y - P.len * lw * 0.3, Math.PI / 2, { count: 1, size: 0.5, colors: ['#555555', '#888888'] })
      for (const c of S.cars) if (c.state === 'wreck' && Math.abs(c.y - P.y) < 9 && Math.random() < 0.3) J.puff(wx(c.x), wy(c.y), -Math.PI / 2, { count: 1, size: 0.6, colors: ['#3a3a3a', '#6a6a6a'] })
    }
    // Сирена рядом: звук раз в такт.
    const chasing = S.cops.some((k) => k.state === 'chase' && Math.abs(k.y - P.y) < 14)
    if (chasing && !sirenOn) { sirenOn = true; sirenT = 0 }
    if (!chasing) sirenOn = false
    if (sirenOn && (sirenT -= dt) <= 0) { sirenT = 1.15; eng.sound('siren', 'siren', { vol: 0.35 }) }
    for (const a of addList) if (a.cur && a.cur.setPosition && a.follow) a.cur.setPosition(wx(a.at.x), wy(a.at.y))
  }
  let sirenT = 0
  // Стрелки у верхнего края: машина или заслон впереди за кадром, до удара меньше 2 с, рядом с твоей полосой.
  // Красная: в твоей полосе, жёлтая: в соседней. Чем ближе удар, тем ярче и крупнее.
  function warnAhead() {
    const S = sim.S, P = S.P, top = viewTop(), best = new Map()
    const look = (c, w) => {
      const dx = Math.abs(c.x - P.x)
      if (dx > 1.25 || wy(c.y) + c.len * lw * 0.5 > top + 4) return
      const close = P.v - c.v
      if (close < 1.5) return
      const eta = (c.y - P.y - (c.len + P.len) / 2) / close
      const own = dx < 0.7 || w > 1
      if (eta <= 0 || eta > (own ? 2.2 : 1.2)) return
      const lane = Math.max(0, Math.min(N - 1, Math.floor(c.x)))
      const o = best.get(lane)
      if (!o || eta < o.eta) best.set(lane, { eta, x: c.x, own })
    }
    for (const c of S.cars) look(c, 1)
    for (const k of S.cops) look(k, k.state === 'block' ? 2 : 1)
    for (const b of S.obst) if (b.kind === 'block') look({ x: b.x, y: b.y, v: 0, len: b.h }, 1)
    let i = 0
    // Ниже строк HUD (на телефоне их две); HUD в точках страницы, игра в своих: пересчёт по размеру холста.
    const ds = scene.scale.displaySize, css = ds && ds.width > 0 ? W / ds.width : 1
    const y = top + Math.round(((portrait ? 84 : 66) * css) / zoom)
    for (const o of best.values()) {
      if (i >= warns.length) break
      const k = 1 - o.eta / 2.2, im = warns[i++]
      im.setTexture(o.own ? WARN.own : WARN.near).setVisible(true).setPosition(wx(o.x), y + Math.sin(clock * 10) * lw * 0.06 * k)
        .setDisplaySize(lw * (0.55 + 0.3 * k), lw * (0.55 + 0.3 * k)).setAlpha(0.55 + 0.45 * k)
    }
    for (; i < warns.length; i++) warns[i].setVisible(false)
  }

  // ---------- отклик ----------
  const sound = (k, n, o) => eng.sound(k, n, o)
  const X = T.texts
  function feel(events) {
    if (!sim) return
    for (const e of events) {
      const x = e.x != null ? wx(e.x) : me.x, y = e.y != null ? wy(e.y) : me.y
      switch (e.type) {
        // Удар: искры, обломки, дым на месте, короткая тряска. Без стоп-кадра, наезда камеры, белой вспышки взрыва
        // и красной заливки краёв экрана: на скорости это читалось как моргание экрана (04.12).
        case 'crash': {
          const big = e.power > 9 || e.head
          if (J.sparks) J.sparks(x, y, null, { count: big ? 22 : 14, speed: big ? 480 : 380 })
          if (J.debris) J.debris(x, y, { count: big ? 9 : 5, colors: ['#c9ced8', '#3a3d42', '#e8e2d0'], speed: big ? 300 : 200 })
          if (big && J.puff && !eng.low) J.puff(x, y, -Math.PI / 2, { count: 3, size: 0.8, colors: ['#4a4a4a', '#8a8a8a'] })
          if (big && J.tint && !eng.fast) J.tint(Pal.danger || '#ff3b30', 0.18, 280)
          L.fx.shake(big ? 0.006 : 0.003, big ? 180 : 110)
          eng.toast(e.dmg ? '-' + e.dmg : '', 0.7)
          sound('crash', 'crash', { vol: big ? 0.95 : 0.6 })
          break
        }
        case 'scrape': case 'copHit':
          if (J.sparks) J.sparks(x, y, e.side > 0 ? Math.PI : 0, { count: 10, speed: 420, cone: 0.7 })
          L.fx.shake(0.002, 90); sound('crash', 'hit_metal', { vol: 0.45 })
          break
        case 'cone': if (J.debris) J.debris(x, y, { count: 4, colors: ['#ff7a1a', '#ffffff'], speed: 160 }); sound('crash', 'pop', { vol: 0.4 }); break
        case 'block': if (J.debris) J.debris(x, y, { count: 9, colors: ['#c9c4b8', '#e8412f'], speed: 260 }); L.fx.shake(0.005, 160); sound('crash', 'crash', { vol: 0.8 }); break
        case 'oil': if (J.ring) J.ring(x, y, { color: '#6a4cff', size: lw * 2 }); eng.toast(':(', 0.6); sound('crash', 'splash', { vol: 0.5 }); break
        case 'pickup': {
          const col = PICK_COL[e.kind] || Pal.gold
          const txt = e.kind === 'nitro' ? X.nitroOn : e.kind === 'fuel' ? X.fuelUp : e.kind === 'repair' ? X.repairUp : '+100'
          if (J.pickup) J.pickup(x, y, { text: txt, color: col, sound: false })
          sound('pickup', e.kind === 'repair' ? 'heal' : e.kind === 'cash' ? 'coin' : 'gem', { vol: 0.7 })
          break
        }
        case 'nitro':
          if (J.ring) J.ring(me.x, me.y, { color: '#59a8ff', size: lw * 3 })
          if (J.puff) J.puff(me.x, me.y + P0().len * lw * 0.5, Math.PI / 2, { count: 5, colors: ['#9fd4ff', '#ffffff'] })
          // Без надписи посреди дороги: баннер «Нитро!» закрывал дорогу впереди как раз на скорости (04.12).
          sound('nitro', 'boost', { vol: 0.9 })
          break
        case 'nearMiss': if (J.combo) J.combo(e.n, x, y - lw, { text: X.nearMiss + (e.n > 1 ? ' x' + e.n : '') }); sound('nearMiss', 'score', { vol: 0.5 }); break
        // Отметка и угон: надпись и кольцо у машины, без золотой заливки экрана и тряски (это и было периодическое
        // моргание экрана на гонке на время: отметка каждую четверть пути, 04.12).
        case 'checkpoint':
          eng.toast(X.checkpoint.replace('{n}', e.add), 1.2)
          if (J.ring) J.ring(me.x, me.y, { color: Pal.gold, size: lw * 3 })
          sound('checkpoint', 'levelup', { vol: 0.7 })
          break
        case 'steal': {
          eng.toast(X.steal.replace('{name}', e.name || ''), 1.4)
          if (J.ring) J.ring(me.x, me.y, { color: Pal.accent, size: lw * 3 })
          if (J.squash) J.squash(me, 0.3)
          sound('steal', 'magic', { vol: 0.8 })
          break
        }
        case 'lost': eng.banner(X.lostThem, '', false, 1.4); sound('heat', 'gate_good', { vol: 0.6 }); break
        case 'cop': if (!eng.fast && sim.S.t > 1) eng.toast(X.police, 1.2); break
        case 'copDown': {
          if (J.sparks) J.sparks(x, y, null, { count: 20, speed: 460 })
          if (J.debris) J.debris(x, y, { count: 8, colors: ['#ffffff', '#1d2b5a'], speed: 280 })
          if (J.puff && !eng.low) J.puff(x, y, -Math.PI / 2, { count: 3, size: 0.8, colors: ['#3a3a3a', '#7a7a7a'] })
          L.fx.shake(0.004, 140)
          J.text && J.text(x, y - lw, '+300', { size: Math.round(lw * 0.5), color: Pal.gold })
          sound('wreck', 'explode', { vol: 0.7 })
          break
        }
        case 'roadblock': eng.banner(X.roadblock, '', true, 1.4); sound('siren', 'siren', { vol: 0.5 }); break
        case 'heat': eng.banner(X.heat.replace('{n}', e.n), '★'.repeat(e.n), true, 1.2); sound('siren', 'siren', { vol: 0.6 }); break
        case 'honk': if (Math.abs(e.y - sim.S.P.y) < 8) sound('horn', 'horn', { vol: 0.45 }); break
        case 'fuelLow': eng.toast(X.fuel + '!', 1.2); sound('crash', 'deny', { vol: 0.5 }); break
      }
    }
  }
  const P0 = () => sim.S.P

  // ---------- свои объекты (game.add) ----------
  function place(a) {
    const o = typeof a.obj === 'function' ? a.make() : a.obj
    if (!o) return
    if (o.getContext && !o.setPosition) { const key = 'lane2d:add:' + (a.id || (a.id = Math.random().toString(36).slice(2))); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, o); a.cur = scene.add.image(0, 0, key) } else a.cur = o
    if (a.cur.setPosition) a.cur.setPosition(wx(a.at.x != null ? a.at.x : N / 2), wy(a.at.y != null ? a.at.y : sim ? sim.S.P.y + 10 : 10))
    if (a.cur.setDepth && a.cur.depth === 0) a.cur.setDepth(18)
  }
  function add(obj, at) {
    const a = { obj, at: at || {}, make: () => obj(scene, { lw, L, wx, wy }) }
    addList.push(a)
    place(a)
    return { obj: a.cur, destroy() { try { if (a.cur && a.cur.destroy) a.cur.destroy() } catch (_) {} addList = addList.filter((q) => q !== a) } }
  }

  return {
    build, update, feel, add, lw, portrait, CAR_W, L, pad: { x: px, y: py },
    get me() { return me }, get zoom() { return zoom },
    toScreen: (x, y) => ({ x: (wx(x) - cam.scrollX - W / 2) * zoom + W / 2, y: (wy(y) - cam.scrollY - H / 2) * zoom + H / 2 }),
    // Точка экрана (пиксели игры) в мир дороги: x в полосах.
    toRoadX: (sx) => ((sx - W / 2) / zoom + W / 2 + cam.scrollX - x0) / lw,
  }
}
