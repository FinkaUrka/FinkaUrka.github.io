/*
 * genre-builder-view2d.js: 2D-вид движка «стройка» (genre-builder-2d.js) на Phaser и look2d. Та же игра (sim), что у
 * 3D-вида genre-builder-view.js, тот же порядок вида для ядра genre-builder-core.js: pick, cam, tool, setGhost, sync,
 * reset, feel. Вид сверху, постройки в три четверти (фасад и крыша сверху), глубина по нижнему краю: дальнее за
 * ближним. Участок и полоса окружения одной картинкой (genre-builder-land2d.js), вода плиткой с течением и пеной,
 * дороги по соседям, лес и скалы предметами look2d (деревья качаются) и своими (кактус, коралл, кристаллы),
 * постройки genre-builder-art2d.js: леса стройки и рост снизу вверх, мельницы крутятся, трубы дымят, у
 * повреждённых огонь; значки нужд, призрак постройки под курсором с радиусом защиты или радости, налётчики,
 * метки и удары бедствий, выстрелы башен. Камера: панорама и масштаб пальцами, мышью и колесом (в пиксельных
 * стилях масштаб ступенями: пиксель рисунка целым числом точек).
 *
 *   const V = makeView2d(T, sim)  V.init(look)  V.attach(scene, L) на каждое создание сцены (поворот телефона)
 *   свои предметы game.add: V.model(parts) V.pix(px) V.put(rec, { x, z, y }) V.drop(rec) работают и до сцены
 */
import { F } from './genre-builder-sim.js'
import { makeArt } from './genre-builder-art2d.js'
import { makeLand } from './genre-builder-land2d.js'
import { makeLife } from './genre-builder-life.js'
import { makeLife2d } from './genre-builder-life2d.js'
import { makeDecals } from './genre-builder-decal2d.js'

const M = 8 // клеток окружения за краем участка (широкий экран при общем виде видит его целиком)
const TREES = { medieval: ['pine', 'tree'], fantasy: ['mushroom', 'tree'], nature: ['tree', 'pine'], modern: ['tree', 'bush'], desert: ['cactus', 'bush'], underwater: ['coral', 'seaweed'], space: ['crystal', 'crystal'], cyberpunk: ['tree', 'bush'], retro: ['palm', 'palm'] }
const KIT = new Set(['tree', 'pine', 'bush', 'birch', 'rock'])
const SHOT = { old: '#f1dfb8', now: '#ffe2a0', future: null }
// Запас экрана под панели (точки CSS): сверху ресурсы и цели, снизу меню построек.
const RESERVE = { wide: [64, 124], narrow: [150, 132] }

export function makeView2d(T, sim) {
  const G = globalThis.Golem
  const W = () => sim.map.W, H = () => sim.map.H
  let scene = null, L = null, art = null, land = null, look = null, J = null, Ph = null
  let ts = 64, k = 1, pix = false, unit = 1
  const vis = new Map(), foes = new Map(), marks = new Map(), roads = new Set(), added = []
  let decals = null // дворы, дороги и тени одной картинкой (genre-builder-decal2d.js)
  let roadKey = '', ghost = null, foot = null, reach = null, grid = null, water = null, foam = null
  const hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  const icons = {}
  // Жизнь на улицах (genre-builder-life.js): жители, машины, службы, толпа, кровь; на телефоне меньше.
  const life = makeLife(T, sim, { phone: !!(G && (G.isTouch || (G.quality && G.quality.tier === 'low'))), seed: T.seed })
  const LV = makeLife2d(T, sim, life)

  // ---------- рисунки в текстуры ----------
  const keyOf = (k2) => 'gb2:' + T.style + ':' + T.setting + ':' + k2
  function texOf(key, cv, sprite, nearest) {
    if (!scene.textures.exists(key)) {
      scene.textures.addCanvas(key, cv)
      if (nearest || pix) { try { scene.textures.get(key).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
      if (sprite && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
    }
    return key
  }
  const artOf = (def) => art.building(def)
  const bKey = (def) => texOf(keyOf('b:' + def.id + ':' + T.title), artOf(def).canvas, true, !!def.px)
  const roadTex = (mask, lot) => texOf(keyOf('r:' + mask + ':' + T.era + (lot ? ':lot' : '')), land.road(mask, lot), false)

  // ---------- место в мире ----------
  const dep = (y) => 100 + Math.max(0, Math.min(1, (y + M * ts) / ((H() + M * 2) * ts))) * 600
  const foot0 = (b) => ({ x: (b.x + b.def.size / 2) * ts, y: (b.z + b.def.size) * ts })
  function top(b) {
    const v = vis.get(b.uid), p = foot0(b)
    const h = v ? v.top * k : ts * 1.2
    return { x: p.x, y: p.y - h }
  }
  const mid = (b) => ({ x: (b.x + b.def.size / 2) * ts, y: (b.z + b.def.size / 2) * ts })
  const at = (x, z) => ({ x: x * ts, y: z * ts })

  // ---------- камера: цель и масштаб догоняются плавно ----------
  const cam = { cx: 0, cy: 0, z: 1, sx: 0, sy: 0, sz: 1, min: 0.3, max: 3 }
  const step = () => (pix ? 1 / unit : 0)
  const snapZ = (z) => { const s = step(); const v = Math.max(cam.min, Math.min(cam.max, z)); return s ? Math.max(cam.min, Math.min(cam.max, Math.round(v / s) * s)) : v }
  function reserve() {
    const r = scene.game.canvas.getBoundingClientRect(), g = scene.scale.width / Math.max(1, r.width)
    const [t, b] = (typeof innerWidth !== 'undefined' && innerWidth <= 700) ? RESERVE.narrow : RESERVE.wide
    return { top: t * g, bottom: b * g }
  }
  function clampC() {
    cam.cx = Math.max(0, Math.min(W() * ts, cam.cx)); cam.cy = Math.max(-ts, Math.min((H() + 1) * ts, cam.cy))
  }
  function fit() {
    const Wg = scene.scale.width, Hg = scene.scale.height, R = reserve()
    const zf = Math.min((Wg * 0.96) / ((W() + 1) * ts), (Hg - R.top - R.bottom) / ((H() + 0.6) * ts))
    const s = step()
    cam.min = s ? Math.max(s, Math.floor(zf * 0.7 / s) * s) : zf * 0.6
    cam.max = s ? Math.max(cam.min + 2 * s, Math.ceil(zf * 3 / s) * s) : Math.max(2.5, zf * 3)
    if (L.look.retro) cam.min = Math.max(1, cam.min)
    return s ? Math.max(cam.min, Math.floor(zf / s) * s) : zf
  }
  const C = {
    get zoom() { return 1 / cam.z },
    zoomBy(q) {
      const s = step(), want = cam.z / q
      let z = snapZ(want)
      if (s && z === cam.z && q !== 1) z = snapZ(cam.z + (q < 1 ? s : -s))
      cam.z = z
    },
    pinch(dist) { cam.z = snapZ(1 / Math.max(0.05, dist)) },
    drag(dx, dy) { cam.cx = cam.sx + dx; cam.cy = cam.sy + dy; clampC(); cam.sx = cam.cx; cam.sy = cam.cy; apply() },
    center() {
      if (!scene) return
      const R = reserve()
      cam.cx = (W() * ts) / 2; cam.cy = (H() * ts) / 2 - (R.top - R.bottom) / 2 / cam.z
      clampC()
    },
    // Курсор с клавиш ушёл к краю видимого (снизу меню построек): камера к нему.
    follow(x, z) {
      if (!scene) return
      const R = reserve(), hw = scene.scale.width / 2 / cam.z, p = at(x, z)
      const y0 = cam.cy - scene.scale.height / 2 / cam.z + R.top / cam.z + ts * 0.5, y1 = cam.cy + scene.scale.height / 2 / cam.z - R.bottom / cam.z - ts * 0.5
      if (p.x < cam.cx - hw * 0.8) cam.cx = p.x + hw * 0.8; else if (p.x > cam.cx + hw * 0.8) cam.cx = p.x - hw * 0.8
      if (p.y < y0) cam.cy += p.y - y0; else if (p.y > y1) cam.cy += p.y - y1
      clampC()
    },
  }
  function apply() {
    if (!scene) return
    const c = scene.cameras.main
    c.setZoom(cam.sz)
    c.centerOn(cam.sx, cam.sy)
  }
  function camStep(dt) {
    const a = Math.min(1, dt * 8)
    cam.sx += (cam.cx - cam.sx) * a; cam.sy += (cam.cy - cam.sy) * a
    cam.sz += (cam.z - cam.sz) * a
    if (Math.abs(cam.z - cam.sz) < 0.002) cam.sz = cam.z
    apply()
  }
  // Точка земли под экранной точкой: клетки (дробно) и мир.
  function pick(clientX, clientY) {
    if (!scene) return null
    const r = scene.game.canvas.getBoundingClientRect()
    const gx = ((clientX - r.left) * scene.scale.width) / r.width, gy = ((clientY - r.top) * scene.scale.height) / r.height
    const wx = cam.sx + (gx - scene.scale.width / 2) / cam.sz, wy = cam.sy + (gy - scene.scale.height / 2) / cam.sz
    return { x: wx / ts, z: wy / ts, wx, wz: wy }
  }

  // ---------- сборка сцены ----------
  function init(lk) {
    look = lk
    art = makeArt(T, lk)
    land = makeLand(T, lk, art)
    pix = art.pix
  }
  function attach(sc, l) {
    scene = sc; L = l; J = l.juice; Ph = globalThis.Phaser
    unit = pix ? Math.max(1, L.unit || 1) : 1
    k = pix ? unit : 1
    ts = art.CELL * k
    vis.clear(); foes.clear(); marks.clear(); roads.clear(); roadKey = '_'
    if (decals) { try { decals.destroy() } catch (_) {} }
    for (const r of added) r.go = null
    const map = sim.map, wc = (W() + M * 2) * ts, hc = (H() + M * 2) * ts
    scene.cameras.main.setBackgroundColor(G.looks.shade(T.map.ground || look.palette.ground, -0.35))
    // Вода под землёй: плитка течёт.
    if (T.map.water) {
      const wkey = texOf(keyOf('water'), land.water(), false)
      water = scene.add.tileSprite(-M * ts, -M * ts, wc, hc, wkey).setOrigin(0, 0).setDepth(-20)
      water.setTileScale(ts / land.GA)
    } else water = null
    const g = land.ground(map, M)
    scene.add.image(-M * ts, -M * ts, texOf(keyOf('ground:' + T.title + ':' + map.W), g.canvas, false)).setOrigin(0, 0).setScale(ts / g.GA).setDepth(-10)
    foam = g.foam ? scene.add.image(-M * ts, -M * ts, texOf(keyOf('foam:' + T.title + ':' + map.W), g.foam, false)).setOrigin(0, 0).setScale(ts / g.GA).setDepth(-9) : null
    // Сетка участка по суше: ярче, пока выбран инструмент.
    grid = scene.add.image(0, 0, texOf(keyOf('grid:' + T.title + ':' + map.W), land.grid(map), false)).setOrigin(0, 0).setDepth(-8).setAlpha(0.1).setScale(k)
    // Слой следов juice (гарь метеора) во весь мир. В Phaser 4 juice2d заводит его при первом следе (пустой слой
    // во весь мир дорог видеокарте телефона), в 3.90 сразу.
    try { J.floor({ x: -M * ts, y: -M * ts, w: wc, h: hc, depth: -7, fade: 0.008 }) } catch (_) {}
    // Дворы, дороги и тени: участок и клетка запаса (тени зданий у края выходят за участок). Со светом Phaser 4 (ПК)
    // отдельными картинками, как раньше: свет с рельефом у каждой своей; телефон и слабое — одной картинкой.
    decals = makeDecals(scene, { x: -ts, y: -ts, w: (W() + 2) * ts, h: (H() + 2) * ts, depth: -6, nearest: pix, rt: !(L.light && L.light.on) })
    props(map, g)
    LV.attach(scene, L, { ts, art, dep, foeLook }) // жизнь улиц; кровь у неё пятнами из пула (genre-builder-life2d.js)
    foot = scene.add.graphics().setDepth(-4)
    reach = scene.add.graphics().setDepth(-3.5)
    ghost = scene.add.image(0, 0, '__WHITE').setVisible(false).setDepth(760).setAlpha(0.6)
    const z0 = fit()
    cam.z = cam.sz = z0
    C.center(); cam.sx = cam.cx; cam.sy = cam.cy
    apply()
    sync(0, 0)
    for (const r of added) place(r)
  }
  // Лес и скалы на участке, полоса окружения за краем (кроме воды).
  function props(map, g) {
    const kinds = T.era === 'future' && !['cyberpunk', 'retro', 'space'].includes(T.setting) ? ['crystal', 'rock'] : TREES[T.setting] || TREES.nature
    const still = !!L.look.retro || (G.quality && G.quality.tier === 'low')
    const rnd = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v) }
    // Размер шагом: деревья и камни одного шага делят текстуру.
    const sz = (v) => Math.max(8, Math.round(v / (pix ? 4 * k : 8)) * (pix ? 4 * k : 8))
    const rockCol = T.map.ground ? G.looks.mix(T.map.ground, '#4a3a3a', 0.35) : undefined
    // Спрайты с 3D (look2d-flora.js, лист вида сверху): дерево ставит L.tree со своей точкой основания (тень вбок).
    const flora = L.flora === 'top' && G.flora2d && G.flora2d.has('top')
    const put = (kind, x, y, s, i, calm) => {
      let o
      if (flora && (KIT.has(kind) || kind === 'palm')) o = L.tree(x, y, { kind, size: sz(ts * (kind === 'rock' ? 0.8 : kind === 'bush' ? 1.1 : 1.3) * s), v: i, still: still || calm, color: kind === 'rock' ? rockCol : undefined })
      else if (kind === 'rock') o = scene.add.image(x, y, L.tex('rock', { size: sz(ts * 0.7 * s), color: rockCol })).setOrigin(0.5, 1)
      else if (KIT.has(kind)) o = still || calm ? scene.add.image(x, y, L.tex(kind, { size: sz(ts * 1.05 * s) })).setOrigin(0.5, 1) : L.tree(x, y, { kind, size: sz(ts * 1.05 * s) })
      else o = scene.add.image(x, y, texOf(keyOf('p:' + kind + ':' + (i % 3)), land.prop(kind, i % 3), true)).setOrigin(0.5, 1).setScale(k * s)
      o.setDepth(dep(y))
    }
    let i = 0
    for (let z = 0; z < map.H; z++) for (let x = 0; x < map.W; x++) {
      const t = map.t[z * map.W + x]
      if (t !== 2 && t !== 3) continue
      i++
      const px = (x + 0.5 + (rnd(i, 1) - 0.5) * 0.3) * ts, py = (z + 0.9 + (rnd(i, 2) - 0.5) * 0.15) * ts
      put(t === 3 ? 'rock' : kinds[rnd(i, 3) < 0.5 ? 0 : 1], px, py, 0.85 + rnd(i, 4) * 0.3, i)
    }
    const side = T.map.water
    for (let z = -M; z < map.H + M; z++) for (let x = -M; x < map.W + M; x++) {
      if (x >= 0 && z >= 0 && x < map.W && z < map.H) continue
      if (side && ((side === 'south' && z >= map.H - 1) || (side === 'north' && z <= 0) || (side === 'east' && x >= map.W - 1) || (side === 'west' && x <= 0))) continue
      const cz = Math.max(0, Math.min(map.H - 1, z)), cx = Math.max(0, Math.min(map.W - 1, x))
      if (map.t[cz * map.W + cx] === 1 || (g && g.busy && g.busy(x, z))) continue // город за краем (land2d): без леса
      i++
      // У края гуще, дальше реже: лес вокруг участка, а не стена.
      const far = Math.max(-x - 1, x - map.W, -z - 1, z - map.H)
      if (rnd(i, 5) > (far < 3 ? 0.42 : 0.22)) continue
      const kind = rnd(i, 6) < 0.2 ? 'rock' : kinds[rnd(i, 7) < 0.5 ? 0 : 1]
      put(kind, (x + 0.5 + (rnd(i, 8) - 0.5) * 0.4) * ts, (z + 0.9) * ts, 0.8 + rnd(i, 9) * 0.45, i, far >= 3)
    }
  }

  // ---------- дороги ----------
  // Ключ дорог числом без строк и массивов (кадр за кадром): место, готовность, стоянки.
  function roadSum() {
    let h = 0, n = 0
    for (const b of sim.S.b) { if (b.def.role !== 'road') continue; n++; h = (Math.imul(h, 31) + (b.z * 4099 + b.x) * (b.prog < 1 ? 2 : 1)) | 0 }
    return n + ':' + h + ':' + (sim.S.lots ? sim.S.lots.length : 0)
  }
  let roadGate = '', roadS = null
  function syncRoads() {
    // Дороги меняются только постройкой, готовностью и сносом: счётчики игры, обход — лишь когда они сменились.
    const S = sim.S, gate = S.b.length + ':' + S.built + ':' + (S.lots ? S.lots.length : 0)
    if (gate === roadGate && S === roadS && roadKey !== '_') return
    roadGate = gate; roadS = S
    const key = roadSum()
    if (key === roadKey) return
    roadKey = key
    for (const id of roads) decals.drop(id)
    roads.clear()
    const is = (x, z) => { const c = sim.cell(x, z); return c === '#' || c === 'H' }
    const lots = new Set(sim.S.lots || [])
    for (const b of sim.S.b) {
      if (b.def.role !== 'road') continue
      const mask = (is(b.x, b.z - 1) ? 1 : 0) | (is(b.x + 1, b.z) ? 2 : 0) | (is(b.x, b.z + 1) ? 4 : 0) | (is(b.x - 1, b.z) ? 8 : 0)
      const id = 'r' + b.uid
      decals.put(id, { key: roadTex(mask, lots.has(b.z * W() + b.x)), x: b.x * ts, y: b.z * ts, s: k, alpha: b.prog < 1 ? 0.55 : 1, layer: 1, depth: -6 })
      roads.add(id)
    }
  }

  // ---------- постройки ----------
  function addBuilding(b) {
    const a = artOf(b.def), p = foot0(b)
    const flip = b.def.place === 'coast' && sim.cell(b.x - 1, b.z) === '~'
    const img = scene.add.image(p.x, p.y + a.pad * k, bKey(b.def)).setOrigin(0.5, 1).setScale(k).setDepth(dep(p.y)).setFlipX(flip)
    // Город (эпохи now и future): двор плиткой под постройкой и тень вправо-вниз по высоте; старина: пятно тени.
    const s = b.def.size, urban = T.era !== 'old'
    // Двор в общей картинке земли (genre-builder-decal2d.js), тень отдельной картинкой (полупрозрачная); id по постройке.
    const sh = null, pad = null
    if (urban && b.def.role !== 'decor') decals.put('p' + b.uid, { key: texOf(keyOf('pad'), land.pad(), false), x: b.x * ts, y: b.z * ts, w: ts * s, h: ts * s, layer: 0, depth: -6.3 })
    if (a.sprite) { /* постройка листом: тень запечена в картинку */ } else if (urban) {
      const dx = 0.2 + Math.min(1, a.top / (art.CELL * s * 1.6)) * 0.4
      decals.put('s' + b.uid, { key: texOf(keyOf('cast'), land.cast(), false), x: b.x * ts, y: b.z * ts, w: ts * s * (1 + dx), h: ts * s * 1.15, alpha: pix ? 0.24 : 0.3, soft: true, depth: -5 })
    } else decals.put('s' + b.uid, { key: texOf(keyOf('shadow'), land.shadow(), false), x: p.x + ts * 0.06, y: p.y - ts * s * 0.12, w: ts * s * 1.05, h: ts * s * 0.55, ox: 0.5, oy: 0.5, alpha: pix ? 0.22 : 0.4, soft: true, depth: -5 })
    const v = { b, img, sh, pad, a, top: a.top, h: a.h, sc: null, spin: null, icon: null, iconKey: '', smokeT: Math.random() * 2, fireT: 0, glow: null, prog: b.prog }
    if (a.spin) {
      const sk = texOf(keyOf('s:' + b.def.id + ':' + T.title), a.spin.canvas, true)
      v.spin = scene.add.image(p.x - (a.w * k) / 2 + a.spin.x * k, p.y + a.pad * k - a.spin.y * k, sk).setScale(k).setDepth(dep(p.y) + 0.05)
    }
    if (b.prog < 1) {
      const s = art.scaffold(b.def.size)
      v.sc = scene.add.image(p.x, p.y + s.pad * k, texOf(keyOf('sc:' + b.def.size), s.canvas, true)).setOrigin(0.5, 1).setScale(k).setDepth(dep(p.y) + 0.1)
    }
    vis.set(b.uid, v)
    return v
  }
  function dropBuilding(v) { for (const o of [v.img, v.sh, v.pad, v.sc, v.spin, v.icon, v.glow]) if (o) o.destroy(); decals.drop('p' + v.b.uid); decals.drop('s' + v.b.uid); vis.delete(v.b.uid) }
  const resIcon = (id) => (T.res.find((r) => r.id === id) || {}).icon || '!'
  function iconOf(b) {
    const f = b.flags
    if (f & F.dmg) return '🔥'
    if (f & F.build) return ''
    if (f & F.road) return '🚧'
    if (f & F.flow) { const r = sim.flows.find((q) => b.def.needs[q] && sim.S.ratio[q] < 1); return resIcon(r) }
    if (f & F.short) { const r = Object.keys(b.def.uses).find((q) => sim.S.res[q] < b.def.uses[q]); return r ? resIcon(r) : '' }
    if (f & F.staff && !b.staff) return '👷'
    return ''
  }
  function iconImg(ch) {
    const s = Math.round(ts * (pix ? 0.9 : 0.62)), key = texOf(keyOf('i:' + ch + ':' + (pix ? s : 64)), icons[ch + s] || (icons[ch + s] = land.icon(ch, pix ? s : 64)), false)
    return scene.add.image(0, 0, key).setDepth(780).setDisplaySize(s, s)
  }
  function syncBuilding(v, dt, time) {
    const b = v.b, p = foot0(b), a = v.a
    // Стройка: постройка растёт снизу вверх под лесами; готово: леса долой, отклик.
    if (b.prog < 1) { const show = Math.max(2, Math.round(a.h * (0.15 + 0.85 * b.prog))); v.img.setCrop(0, a.h - show, a.w, show); if (v.spin) v.spin.setVisible(false) }
    else if (v.sc || v.prog < 1) {
      if (v.sc) { v.sc.destroy(); v.sc = null }
      v.img.setCrop()
      if (v.spin) v.spin.setVisible(true)
      v.img.setScale(k * 1.12, k * 0.8)
      scene.tweens.add({ targets: v.img, scaleX: k, scaleY: k, duration: 320, ease: 'Back.out' })
      L.fx.burst(p.x, p.y - ts * 0.2, { kind: 'dust', color: '#e8e2d4', count: 6 })
    }
    v.prog = b.prog
    if (v.spin && b.active) v.spin.rotation += dt * (b.def.model === 'mine' ? 2.2 : 1.4) * Math.max(0.3, b.eff)
    // Повреждена: наклон, красноватый тон, огонь и дым.
    if (!!b.dmg !== !!v.dmg) { v.dmg = !!b.dmg; v.img.angle = v.dmg ? 3 : 0; if (v.dmg) v.img.setTint(0xffb4a0); else v.img.clearTint() }
    if (b.dmg && (v.fireT -= dt) <= 0) { v.fireT = 0.25; const q = top(b); L.fx.burst(q.x + (Math.random() - 0.5) * ts * 0.4, q.y + ts * 0.3, { kind: 'fire', colors: ['#ffb347', '#ff6b2a', '#fff3b0'], count: 3 }) }
    if (a.smoke && a.smoke.length && b.active && !b.dmg && (v.smokeT -= dt) <= 0) {
      v.smokeT = 1.3
      const left = p.x - (a.w * k) / 2, bot = p.y + a.pad * k
      for (const [sx, sy] of a.smoke) L.fx.burst(left + sx * k, bot - sy * k, { kind: 'dust', color: '#d8d4cc', count: 1 })
    }
    if (a.glow && b.active && !v.glow && L.glow && !L.look.retro) {
      const left = p.x - (a.w * k) / 2, bot = p.y + a.pad * k
      v.glow = L.glow(left + a.glow[0] * k, bot - a.glow[1] * k, { color: look.palette.accent, r: Math.round(ts * 0.45) }).setDepth(dep(p.y) + 0.2)
    } else if (v.glow && !b.active) { v.glow.destroy(); v.glow = null }
    if (v.glow) v.glow.setAlpha(0.6 + Math.sin(time * 3 + b.uid) * 0.25)
    const ic = iconOf(b)
    if (ic !== v.iconKey) { if (v.icon) v.icon.destroy(); v.icon = ic ? iconImg(ic) : null; v.iconKey = ic }
    if (v.icon) { const q = top(b); v.icon.setPosition(q.x, q.y - ts * 0.3 + Math.sin(time * 3 + b.uid) * ts * 0.06) }
  }

  // ---------- налётчики ----------
  // Вид налётчика (и толпы за ним, genre-builder-life2d.js): свои пиксели темы или фигурка look2d по эпохе.
  let foeL = null
  function foeLook() {
    if (foeL && foeL.sc === scene) return foeL
    const fo = T.foe, s = ts * 0.85
    let key
    if (fo.px) key = texOf(keyOf('foe:' + T.title), art.pxArt(fo.px, art.CELL * 0.9).canvas, true, true)
    else if (T.era === 'future' || fo.look.kind === 'robot') key = L.tex('ship', { size: Math.round(s), color: fo.look.color })
    else if (T.era === 'old') key = L.tex('hero', { size: Math.round(s), color: fo.look.color, helmet: '#5a4a3a', weapon: 'sword', ears: 'pointy', angry: true })
    else key = L.tex('enemy', { size: Math.round(s), color: fo.look.color, horns: false, angry: true })
    return (foeL = { key, scale: fo.px ? k : 1, sc: scene })
  }
  function foeObj(f) {
    let o = foes.get(f.id)
    if (o) return o
    const fl = foeLook()
    const body = scene.add.image(0, 0, fl.key).setOrigin(0.5, 1).setScale(fl.scale)
    const ring = scene.add.graphics()
    ring.lineStyle(Math.max(k, ts * 0.05), hex(look.palette.danger), 0.9).strokeEllipse(0, 0, ts * 0.7, ts * 0.32)
    o = scene.add.container(0, 0, [ring, body])
    o.body2 = body
    foes.set(f.id, o)
    return o
  }
  function kill2d(o, fromX) {
    if (!o || !o.scene) return
    L.fx.burst(o.x, o.y - ts * 0.4, { kind: 'spark', colors: [look.palette.danger, '#ffffff', look.palette.gold], count: 16 })
    L.fx.ring(o.x, o.y - ts * 0.4, { color: look.palette.danger, size: ts * 1.6 })
    const dir = o.x < fromX ? -1 : 1
    scene.tweens.add({ targets: o, x: o.x + dir * ts * 0.8, y: o.y - ts * 0.5, angle: dir * 300, alpha: 0, scale: 0.4, duration: 420, ease: 'Quad.out', onComplete: () => o.destroy() })
  }
  // Выстрел башни: стрела, пуля или луч от верха постройки к налётчику.
  function shoot(b, o, sound, from) {
    const q = from || top(b), tx = o.x, ty = o.y - ts * 0.4, col = SHOT[T.era]
    const g = scene.add.graphics().setDepth(890)
    if (!col) {
      g.lineStyle(Math.max(k * 2, ts * 0.08), hex(look.palette.accent), 0.5).lineBetween(q.x, q.y, tx, ty)
      g.lineStyle(Math.max(k, ts * 0.03), 0xffffff, 1).lineBetween(q.x, q.y, tx, ty)
      scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() })
    } else {
      const len = ts * (T.era === 'old' ? 0.4 : 0.22), a = Math.atan2(ty - q.y, tx - q.x)
      g.lineStyle(Math.max(k, ts * (T.era === 'old' ? 0.04 : 0.06)), hex(col), 1).lineBetween(0, 0, -Math.cos(a) * len, -Math.sin(a) * len)
      g.setPosition(q.x, q.y)
      scene.tweens.add({ targets: g, x: tx, y: ty, duration: Math.max(80, Math.hypot(tx - q.x, ty - q.y) / (ts * 14) * 1000), onComplete: () => { g.destroy(); L.fx.burst(tx, ty, { kind: 'spark', colors: ['#ffffff', col], count: 4 }) } })
    }
    if (sound !== false) G.sound.play(T.era === 'old' ? 'bow' : T.era === 'future' ? 'laser' : 'shoot', { vol: 0.35 })
  }

  // ---------- бедствия ----------
  function mark(s) { const m = scene.add.graphics().setDepth(-3); marks.set(s, { m, t: 0 }) }
  function unmark(s) { const k2 = marks.get(s); if (k2) { k2.m.destroy(); marks.delete(s) } }
  function strike(s, b, guarded) {
    unmark(s)
    const p = at(s.x, s.z), P = look.palette
    if (guarded) { L.fx.ring(p.x, p.y, { color: P.accent, size: ts * 3 }); J.beam(p.x, p.y, { color: P.accent, h: ts * 3, w: ts * 1.2, life: 500 }); return }
    if (s.kind === 'meteor') { L.fx.burst(p.x, p.y, { kind: 'fire', colors: ['#fff3b0', '#ffb347', P.danger], count: 26 }); L.fx.ring(p.x, p.y, { color: '#ffb347', size: ts * 3 }); J.stain(p.x, p.y, 'scorch', { size: ts / 64 }); J.shake(0.012, 260) }
    else if (s.kind === 'storm') { J.beam(p.x, p.y, { color: '#cfe8ff', h: ts * 7, w: ts * 0.5, life: 350 }); L.fx.burst(p.x, p.y, { kind: 'spark', colors: ['#ffffff', '#9fd4ff'], count: 18 }); J.shake(0.008, 200) }
    else if (s.kind === 'flood') { L.fx.burst(p.x, p.y, { kind: 'dust', colors: ['#9fd4ff', '#ffffff', '#3a7fd8'], count: 18 }); L.fx.ring(p.x, p.y, { color: '#9fd4ff', size: ts * 3 }) }
    else if (s.kind === 'quake') { J.shake(0.02, 600); L.fx.burst(p.x, p.y, { kind: 'dust', color: '#c8b8a0', count: 14 }); L.fx.ring(p.x, p.y, { color: '#c8b8a0', size: ts * 4 }) }
    else { L.fx.burst(p.x, p.y, { kind: 'fire', colors: ['#ffb347', '#ff6b2a', '#fff3b0'], count: 22 }); J.shake(0.006, 200) }
  }

  // ---------- кадр ----------
  function sync(dt, time) {
    if (!scene) return
    camStep(dt)
    if (water) { water.tilePositionX += dt * land.GA * 0.1; water.tilePositionY = Math.sin(time * 0.5) * land.GA * 0.12 }
    if (foam) foam.setAlpha(0.6 + Math.sin(time * 2.2) * 0.3)
    syncRoads()
    const S = sim.S, seen = new Set()
    for (const b of S.b) {
      if (b.def.role === 'road') continue
      seen.add(b.uid)
      syncBuilding(vis.get(b.uid) || addBuilding(b), dt, time)
    }
    for (const [id, v] of vis) if (!seen.has(id)) dropBuilding(v)
    const fseen = new Set()
    for (const f of S.foes) {
      if (f.delay > 0) continue
      const o = foeObj(f)
      fseen.add(f.id)
      const p = at(f.x, f.z)
      // Глубина ступенью в 1/8 клетки и только при смене: каждый setDepth в Phaser пересортировывает весь список сцены.
      const d = dep((Math.floor(p.y / (ts * 0.125)) + 0.5) * ts * 0.125)
      o.setPosition(p.x, p.y)
      if (o.depth !== d) o.setDepth(d)
      o.body2.y = -Math.abs(Math.sin(time * 9 + f.id)) * ts * 0.08
      if (f.face !== undefined) o.body2.setFlipX(Math.cos(f.face) < 0)
    }
    for (const [id, o] of foes) if (!fseen.has(id)) { foes.delete(id); if (o.scene && !o.dying) o.destroy() }
    for (const [s, q] of marks) {
      q.t += dt
      const u = Math.min(1, q.t / 2.2), p = at(s.x, s.z), r = ts * (0.9 * u + 0.1)
      q.m.clear().fillStyle(hex(look.palette.danger), 0.15 + 0.2 * u).fillCircle(p.x, p.y, r).lineStyle(Math.max(k, ts * 0.04), hex(look.palette.danger), 0.9).strokeCircle(p.x, p.y, ts)
    }
    for (const r of added) if (r.go && r.go.scene) { const d = dep(r.go.y); if (r.go.depth !== d) r.go.setDepth(d) }
    LV.sync(dt, time)
    decals.flush()
  }
  function reset() {
    LV.reset()
    for (const v of [...vis.values()]) dropBuilding(v)
    for (const o of foes.values()) o.destroy()
    foes.clear()
    for (const s of [...marks.keys()]) unmark(s)
    roadKey = '_'
    if (scene) { cam.z = fit(); C.center() }
  }

  // ---------- призрак выбранной постройки ----------
  function setGhost(g, demolish, time) {
    if (!scene) return
    foot.clear(); reach.clear(); ghost.setVisible(false)
    const box = g || demolish
    if (!box) return
    const s = g ? g.def.size : 1, x0 = box.x * ts, y0 = box.z * ts, P = look.palette, lw = Math.max(k, ts * 0.04)
    const col = demolish ? P.danger : g.ok ? '#4cd964' : P.danger
    foot.fillStyle(hex(col), 0.3 + Math.sin(time * 6) * 0.08).fillRect(x0, y0, s * ts, s * ts)
    foot.lineStyle(lw, 0xffffff, 0.85).strokeRect(x0, y0, s * ts, s * ts)
    if (!g) return
    const p = { x: x0 + (s * ts) / 2, y: y0 + s * ts }
    if (g.def.role === 'road') ghost.setTexture(roadTex(0)).setOrigin(0, 0).setPosition(x0, y0).setScale(k)
    else { const a = artOf(g.def); ghost.setTexture(bKey(g.def)).setOrigin(0.5, 1).setPosition(p.x, p.y + a.pad * k - Math.abs(Math.sin(time * 4)) * ts * 0.04).setScale(k) }
    ghost.setVisible(true).setAlpha(0.62)
    if (g.ok) ghost.clearTint(); else ghost.setTint(0xff8a8a)
    const c = { x: x0 + (s * ts) / 2, y: y0 + (s * ts) / 2 }
    if (g.def.guard) reach.lineStyle(lw, hex(P.accent), 0.8).strokeCircle(c.x, c.y, (g.def.guard + 0.5) * ts).fillStyle(hex(P.accent), 0.06).fillCircle(c.x, c.y, (g.def.guard + 0.5) * ts)
    if (g.def.joy) { const r = (g.def.joy + 1) * ts; reach.lineStyle(lw, hex(P.gold), 0.8).strokeRect(c.x - r, c.y - r, r * 2, r * 2).fillStyle(hex(P.gold), 0.06).fillRect(c.x - r, c.y - r, r * 2, r * 2) }
  }
  function tool(t) { if (grid) grid.setAlpha(t === -1 ? (pix ? 0.08 : 0.1) : pix ? 0.22 : 0.3) }

  // ---------- отклик картинкой (звук и надписи экрана у ядра) ----------
  const hallOf = () => sim.S.b.find((b) => b.def.role === 'hall')
  const fs = () => Math.max(pix ? 9 : 14, Math.round(ts * 0.34))
  const text = (p, s, color, big) => J.text(p.x, p.y, s, { color, size: Math.round(fs() * (big ? 1.3 : 1)), rise: ts * 0.9, hold: 260, life: 650 })
  function feel(e, x) {
    if (!scene) return
    const P = look.palette
    life.on(e)
    switch (e.type) {
      case 'placed': { const p = mid(e.b); L.fx.burst(p.x, p.y + ts * 0.3, { kind: 'dust', color: '#e8e2d4', count: 5 }); break }
      case 'built': if (e.b.def.role !== 'road') { const q = top(e.b); L.fx.burst(q.x, q.y, { kind: 'star', colors: [P.gold, '#ffffff', P.accent], count: 12 }) } break
      case 'income': text(top(e.b), x.text, x.money ? P.gold : '#a8ffb0'); break
      case 'grow': text(top(x.b), x.text, '#ffffff'); break
      case 'demolished': { const p = mid(e.b); L.fx.burst(p.x, p.y, { kind: 'dust', color: '#d8d2c4', count: 10 }); L.fx.burst(p.x, p.y, { kind: 'spark', colors: [P.wood || '#8a6a4a', '#d8d2c4'], count: 10 }); J.shake(0.004, 120); break }
      case 'repaired': { const q = top(e.b); L.fx.ring(q.x, q.y, { color: '#8dff9a', size: ts * 1.6 }); if (x.text) text(q, x.text, '#8dff9a'); break }
      case 'orderDone': case 'influx': { const q = top(hallOf()); text(q, x.text, '#69ff7e', true); L.fx.burst(q.x, q.y, { kind: 'star', colors: ['#69ff7e', '#ffffff', P.gold], count: 18 }); L.fx.ring(q.x, q.y, { color: '#69ff7e', size: ts * 3 }); break }
      case 'warn': mark(e.s); break
      case 'strike': strike(e.s, e.b, false); break
      case 'shield': strike(e.s, e.b, true); if (e.b) text(top(e.b), x.text, P.accent); break
      case 'damaged': { const v = vis.get(e.b.uid); text(top(e.b), x.text, P.danger); if (v) L.fx.flash(v.img, 140); J.shake(0.008, 200); break }
      case 'shot': { const o = foes.get(e.f.id), u = life.shooter(e.b, e.f); if (o) shoot(e.b, o, x.sound, u && { x: u.x * ts, y: u.z * ts - ts * 0.25 }); break }
      case 'foeDown': { const o = foes.get(e.f.id); if (o) { foes.delete(e.f.id); o.dying = true; kill2d(o, mid(e.b).x) } break }
      case 'foeHit': { const p = at(e.f.x, e.f.z); L.fx.burst(p.x, p.y, { kind: 'dust', color: '#d8d2c4', count: 6 }); const o = foes.get(e.f.id); if (o) { foes.delete(e.f.id); o.destroy() } break }
      case 'goal': { const q = top(hallOf()); J.beam(q.x, q.y + ts * 0.6, { color: P.gold, h: ts * 5, w: ts * 1.2, life: 1100 }); L.fx.burst(q.x, q.y, { kind: 'confetti', colors: [P.accent, P.danger, P.gold, P.leaf, '#ffffff'], count: 36 }); break }
      case 'won': { const q = top(hallOf()); L.fx.burst(q.x, q.y, { kind: 'confetti', colors: [P.accent, P.danger, P.gold, P.leaf, '#ffffff'], count: 60 }); C.center(); C.zoomBy(1.15); break }
    }
  }

  // ---------- свои предметы игры (game.add) ----------
  function place(r) {
    if (!scene) return
    if (!r.go || !r.go.scene) {
      if (r.kind === 'obj') { if (!r.obj.scene) return; r.go = r.obj } else {
        const a = r.kind === 'px' ? art.pxArt(r.px, art.CELL * 0.9) : art.partsArt(r.parts)
        r.go = scene.add.image(0, 0, texOf(keyOf('x' + r.id), a.canvas, true, r.kind === 'px')).setOrigin(0.5, 1).setScale(k)
      }
    }
    const p = { x: (r.at.x + 0.5) * ts, y: (r.at.z + 0.9) * ts - (r.at.y || 0) * ts }
    if (r.go.setPosition) r.go.setPosition(p.x, p.y)
    if (r.go.setDepth) r.go.setDepth(dep(p.y))
  }
  let nid = 0
  const byObj = new Map()
  const V = {
    init, attach, pick, cam: C, tool, setGhost, sync, reset, feel, draw() {}, top, mark, strike,
    get ts() { return ts }, get scene() { return scene }, get L() { return L }, get art() { return art }, life,
    model: (parts) => ({ kind: 'parts', parts, id: ++nid }),
    pix: (px) => ({ kind: 'px', px, id: ++nid }),
    put(o, p) {
      let r = o && o.kind && (o.parts || o.px) && o.id ? o : byObj.get(o)
      if (!r) { r = { kind: 'obj', obj: o, id: ++nid }; byObj.set(o, r) }
      r.at = p
      if (!added.includes(r)) added.push(r)
      place(r)
      return o
    },
    drop(o) {
      const r = o && o.kind && o.id ? o : byObj.get(o)
      if (!r) return
      if (r.go && r.go.scene && r.kind !== 'obj') r.go.destroy()
      if (r.kind === 'obj' && r.obj && r.obj.destroy && r.obj.scene) r.obj.destroy()
      r.go = null
      byObj.delete(r.obj)
      const i = added.indexOf(r)
      if (i >= 0) added.splice(i, 1)
    },
    // Миниатюры построек для меню (без сцены).
    thumbs(size = 96) {
      const out = {}
      for (const def of T.defs) {
        if (def.role === 'hall') continue
        try { out[def.id] = def.role === 'road' ? art.thumb(def, size, { canvas: land.road(10), w: art.CELL, h: art.CELL }) : art.thumb(def, size) } catch (e) { console.warn('[builder] thumb ' + def.id, e) }
      }
      return out
    },
    foeOf: (f) => foes.get(f.id) || null,
    get added() { return added.slice() },
  }
  return V
}
