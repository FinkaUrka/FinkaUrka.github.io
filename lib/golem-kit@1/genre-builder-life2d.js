/*
 * genre-builder-life2d.js: жизнь на улицах 2D-вида стройки (genre-builder-view2d.js) на Phaser: жители, машины (сверху,
 * повёрнуты по ходу), стоянки, машины служб с мигалками, бойцы, толпа безумцев, тела и кровь на земле. Игра улиц —
 * genre-builder-life.js (одна на 2D и 3D), здесь только картинка: рисунки на холсте один раз, картинки пулом (их число
 * не растёт), выстрелы и вода пожарных одной графикой на кадр, кровь пятнами из пула (тает, предел числа).
 *
 *   const LV = makeLife2d(T, sim, life)   LV.attach(scene, L, { ts, art, dep, floor, foeLook })   LV.sync(dt, time)
 */
import { canvas } from './genre-builder-art2d.js'

const SHIRTS = ['#d64541', '#3a7bd5', '#f0a030', '#e8e4da', '#2c3e50', '#16a085', '#8e5bb0', '#d35400']
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524']
// Машины горожан листом (golem-cars@1), по одной на цвет рисунка.
const CAR_MODELS = ['sedan', 'hatchback', 'suv', 'coupe', 'minivan', 'pickup', 'taxi']
const CARS = ['#c0392b', '#2e86de', '#f1c40f', '#ecf0f1', '#2d3436', '#27ae60', '#7f8c8d']
const UNIT = { police: { shirt: '#1f3f8f', pants: '#14254f', hat: '#0f1d3d' }, army: { shirt: '#56693a', pants: '#3f4d2a', hat: '#4b5d2a' } }
const BLOOD = { toon: '#c4102c', anime: '#cc1230', minimal: '#c0303c', neon: '#ff2a55', pixel: '#b00c20' }
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) }

export function makeLife2d(T, sim, life) {
  const G = globalThis.Golem
  let scene = null, L = null, ts = 64, s0 = 1, pix = false, art = null, dep = (y) => y, floor = null, foeLook = null, gfx = null
  let pools = {}, tracers = [], shotAt = -9, clock = 0, stains = []
  const st = () => (art ? art.st : 'toon')

  // ---------- рисунки: в точках клетки 64, у пиксельных стилей вчетверо мельче ближайшим соседом ----------
  function tex(key, w, h, draw) {
    const k = 'gbl:' + T.style + ':' + key
    if (scene.textures.exists(k)) return k
    let c = canvas(w, h)
    draw(c.getContext('2d'))
    if (pix) { const d = canvas(Math.max(2, Math.round(w / 4)), Math.max(2, Math.round(h / 4))), x = d.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, d.width, d.height); c = d }
    scene.textures.addCanvas(k, c)
    if (pix) { try { scene.textures.get(k).setFilter(globalThis.Phaser.Textures.FilterMode.NEAREST) } catch (_) {} }
    return k
  }
  const line = (x) => { if (st() === 'minimal') return; x.lineWidth = st() === 'anime' ? 0.8 : 1.2; x.strokeStyle = art.ink; x.stroke() }
  const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r) }
  // Человечек в три четверти, 16x24: ноги (2 кадра), туловище, руки, голова, волосы или каска.
  function person(key, o, frame) {
    return tex(key + frame, 16, 24, (x) => {
      x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(8, 22, 6, 2, 0, 0, 7); x.fill()
      x.fillStyle = o.pants || '#2f3542'
      x.fillRect(5, 15, 2.6, frame ? 5.5 : 7); x.fillRect(8.4, 15, 2.6, frame ? 7 : 5.5)
      x.fillStyle = o.shirt
      if (o.up) { x.fillRect(1.5, frame ? 2 : 4, 2.4, 7); x.fillRect(12.1, frame ? 4 : 2, 2.4, 7) } else { x.fillRect(2, 9, 2.2, 6); x.fillRect(11.8, 9, 2.2, 6) }
      rr(x, 3.6, 8, 8.8, 8.5, 2.5); x.fill(); line(x)
      if (o.stain) { x.fillStyle = o.stain; x.fillRect(5, 10, 3, 2); x.fillRect(9, 13, 2, 2) }
      x.fillStyle = o.skin; x.beginPath(); x.arc(8, 5.2, 3.6, 0, 7); x.fill(); line(x)
      x.fillStyle = o.hat || o.hair || '#3b2a20'
      x.beginPath(); x.arc(8, o.hat ? 4.6 : 4.2, o.hat ? 3.9 : 3.5, Math.PI, 0); x.fill()
      if (o.mouth) { x.fillStyle = o.mouth; x.fillRect(6.5, 6.4, 3, 1.1) }
    })
  }
  // Машина сверху носом вправо: тень, кузов, крыша, стёкла, фары; bar — мигалка (кадр меняет цвета местами).
  // Машина листом с 3D (look2d-flora.js, cars.webp: golem-cars@1) той же длины; мигалка поверх. Нет листа — рисунок.
  function carSprite(key, o, frame) {
    const F = G && G.flora2d, fr = o.model && T.trees2d !== false && F && F.has('cars') ? F.car(o.model) : null
    if (!fr) return null
    const Ln = o.len || 40, k = Ln / fr.it.len, w = Math.round(fr.sw * k), h = Math.round(fr.sh * k)
    return tex(key + ':m' + frame, w, h, (x) => {
      x.drawImage(F.stylize(F.cut(fr.img, fr.sx, fr.sy, fr.sw, fr.sh, w, h), { style2d: st(), palette: { ink: art.ink } }, { thin: true, outline: st() === 'toon' }), 0, 0)
      if (o.bar) {
        const [a, b] = frame ? [o.bar[1], o.bar[0]] : o.bar, bx = w / 2 - Ln / 2 + Ln * (o.barAt || 0.45), hw = fr.it.wid * k
        x.fillStyle = a; x.fillRect(bx, h / 2 - hw * 0.3, 4, hw * 0.3); x.fillStyle = b; x.fillRect(bx, h / 2, 4, hw * 0.3)
      }
    })
  }
  function car(key, o, frame) {
    const Ln = o.len || 40, Wd = o.wid || 20
    const sp = carSprite(key, o, frame)
    if (sp) return sp
    return tex(key + frame, Ln + 6, Wd + 6, (x) => {
      x.fillStyle = 'rgba(0,0,0,.3)'; rr(x, 4, 5, Ln, Wd, 5); x.fill()
      x.fillStyle = o.body; rr(x, 2, 2, Ln, Wd, Wd * 0.28); x.fill(); line(x)
      if (o.hood) { x.fillStyle = o.hood; x.fillRect(2 + Ln * 0.72, 4, Ln * 0.24, Wd - 4); x.fillRect(4, 4, Ln * 0.14, Wd - 4) }
      if (o.back) { x.fillStyle = o.back; rr(x, 3, 3, Ln * 0.62, Wd - 2, 3); x.fill(); x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 1; i < 5; i++) x.fillRect(3 + i * Ln * 0.12, 3, 1, Wd - 2) }
      if (!o.back) { x.fillStyle = o.roof || o.body; rr(x, 2 + Ln * 0.3, 4.5, Ln * 0.36, Wd - 5, 3); x.fill() }
      x.fillStyle = o.glass || '#9fb8c8'
      x.fillRect(2 + Ln * (o.back ? 0.8 : 0.66), 5, Ln * 0.08, Wd - 6)
      if (!o.back) x.fillRect(2 + Ln * 0.22, 5.5, Ln * 0.07, Wd - 7)
      if (o.ladder) { x.fillStyle = '#c8ccd0'; x.fillRect(5, Wd / 2 - 1, Ln * 0.62, 1.4); x.fillRect(5, Wd / 2 + 2.5, Ln * 0.62, 1.4); for (let i = 0; i < 7; i++) x.fillRect(6 + i * Ln * 0.09, Wd / 2 - 1, 1, 5) }
      if (o.stripe) { x.fillStyle = o.stripe; x.fillRect(2, 2 + Wd * 0.42, Ln, Wd * 0.16) }
      if (o.cross) { x.fillStyle = '#d62828'; x.fillRect(2 + Ln * 0.38, 2 + Wd / 2 - 1.5, 8, 3); x.fillRect(2 + Ln * 0.38 + 2.5, 2 + Wd / 2 - 4, 3, 8) }
      x.fillStyle = '#fff6c8'; x.fillRect(Ln - 1, 4, 2.5, 3); x.fillRect(Ln - 1, Wd - 3, 2.5, 3)
      x.fillStyle = '#c0141e'; x.fillRect(2, 4, 1.8, 3); x.fillRect(2, Wd - 3, 1.8, 3)
      if (o.bar) {
        const [a, b] = frame ? [o.bar[1], o.bar[0]] : o.bar, bx = 2 + Ln * (o.barAt || 0.45)
        x.fillStyle = a; x.fillRect(bx, 3.5, 4, Wd / 2 - 1.5); x.fillStyle = b; x.fillRect(bx, 2 + Wd / 2, 4, Wd / 2 - 1.5)
        x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(bx + 1, frame ? Wd / 2 + 4 : 6, 2, 2)
      }
    })
  }
  const SVC = {
    police: { model: 'police', body: '#f4f4f2', hood: '#1d1f24', roof: '#f4f4f2', bar: ['#ff2b2b', '#2b6bff'] },
    medic: { model: 'ambulance', body: '#f6f6f2', stripe: '#d62828', cross: true, bar: ['#ff2b2b', '#ffffff'], len: 44, wid: 21 },
    fire: { model: 'firetruck', body: '#c8161e', ladder: true, bar: ['#ffffff', '#ff4040'], barAt: 0.82, len: 52, wid: 21 },
    army: { model: 'jeep', body: '#5b6b3c', back: '#46532d', bar: ['#ffb020', '#5b6b3c'], barAt: 0.86, len: 50, wid: 21, glass: '#8a9a7a' },
  }
  // Кровь: белые пятна (цвет даёт штамп): лужа с каплями или брызги.
  function bloodTex(kind, i) {
    return tex('blood' + kind + i, 64, 64, (x) => {
      x.fillStyle = '#ffffff'
      const r = (n) => hash(i * 13 + n, kind === 'pool' ? 7 : 3)
      if (kind === 'pool') {
        x.beginPath(); x.ellipse(32, 32, 13 + r(1) * 4, 10 + r(2) * 4, r(3) * 3, 0, 7); x.fill()
        for (let k = 0; k < 6; k++) { const a = r(10 + k) * 6.28, d = 9 + r(20 + k) * 9; x.beginPath(); x.arc(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 3 + r(30 + k) * 5, 0, 7); x.fill() }
      }
      for (let k = 0; k < (kind === 'pool' ? 6 : 11); k++) { const a = r(40 + k) * 6.28, d = 6 + r(50 + k) * 22; x.beginPath(); x.arc(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 1 + r(60 + k) * (kind === 'pool' ? 2 : 3.5), 0, 7); x.fill() }
    })
  }

  // ---------- пулы картинок ----------
  // Картинка пула: новая получает постоянное своего пула (начало, масштаб) один раз через init.
  function img(name, key, init) {
    const P = pools[name] || (pools[name] = { list: [], n: 0, keep: false })
    let o = P.list[P.n]
    if (!o) { o = scene.add.image(0, 0, key); if (init) init(o); P.list.push(o) } else if (o.texture.key !== key) o.setTexture(key)
    P.n++
    // Свойства ставятся, только если меняются (каждый вызов сеттера Phaser — работа на кадр).
    if (!o.visible) o.setVisible(true)
    return o
  }
  const alpha = (o, a) => (o.alpha !== a ? o.setAlpha(a) : o)
  const look1 = (o) => alpha(o, 1)
  const CAR0 = (o) => o.setScale(s0), BODY0 = (o) => o.setOrigin(0.5, 0.75).setScale(s0), WALK0 = (o) => o.setOrigin(0.5, 1).setScale(s0)
  const CROWD0 = (o) => { const fl = foeLook && foeLook(); o.setOrigin(0.5, 1).setScale((fl ? fl.scale : 1) * 0.72) }, CRAZY0 = (o) => o.setOrigin(0.5, 1).setScale(s0 * 1.05)
  // Глубина ступенью в полклетки и только при смене: setDepth в Phaser ставит сортировку всего списка сцены.
  const deep = (o, y) => { const d = dep((Math.floor(y / (ts * 0.5)) + 0.5) * ts * 0.5); if (o.depth !== d) o.setDepth(d); return o }
  const flat = (o) => (o.depth !== -5.4 ? o.setDepth(-5.4) : o) // тела на земле, под постройками
  function done() {
    for (const name in pools) {
      const P = pools[name]
      if (P.keep) { P.keep = false; continue } // стоянка не менялась: картинки стоят как стояли
      for (let i = P.n; i < P.list.length; i++) if (P.list[i].visible) P.list[i].setVisible(false)
      P.n = 0
    }
  }

  function attach(sc, l, o) {
    scene = sc; L = l; ts = o.ts; art = o.art; pix = !!art.pix; s0 = ts / art.CELL; dep = o.dep; floor = o.floor; foeLook = o.foeLook
    pools = {}; tracers = []; stains = []; acc = 1; parkSig = ''; keys = {}
    gfx = scene.add.graphics().setDepth(885)
  }
  // Ключи текстур по виду и кадру запоминаются: без склейки строк и поиска в менеджере текстур на каждого жителя.
  let keys = {}
  const memo = (name, i, make) => { const m = keys[name] || (keys[name] = []); return m[i] || (m[i] = make()) }
  const civ0 = (look, f) => person('p' + (look % 8), { shirt: SHIRTS[look % 8], skin: SKINS[look % 4], hair: look % 3 ? '#3b2a20' : '#d8b060', pants: look % 2 ? '#2f3542' : '#4a5568' }, f)
  const civ = (look, f) => memo('civ', (look % 24) * 2 + f, () => civ0(look, f))
  const crazy0 = (look, f) => person('z' + (look % 3), { shirt: ['#5a1a1a', '#3d3d3d', '#6b4a2a'][look % 3], skin: '#cdb8a0', hair: '#2a1a14', pants: '#2a2a2a', up: true, stain: '#b0102a', mouth: '#a00010' }, f)
  const crazy = (look, f) => memo('crazy', (look % 3) * 2 + f, () => crazy0(look, f))
  const unitTex = (kind, f) => memo('u' + kind, f, () => person('u' + kind, { ...(UNIT[kind] || UNIT.police), skin: SKINS[1] }, f))
  const carTex = (look) => memo('car', look % 7, () => car('c' + (look % 7), { model: CAR_MODELS[look % 7], body: CARS[look % 7], roof: look % 7 === 3 ? '#d8dce0' : undefined }, 0))
  const svcTex = (kind, f) => memo('s' + kind, f, () => car('s' + kind, SVC[kind] || SVC.police, f))

  // ---------- кадр ----------
  // Кровь картинками пулом (не слоем пола: в Phaser 4 штампы juice2d без render() не видны, а угасание стиранием там
  // белит весь слой): не больше STAINS пятен, старое уступает место, каждое тает за STAIN_LIFE секунд.
  const STAINS = G && G.isTouch ? 16 : 40, STAIN_LIFE = 45
  function stamp(b) {
    const kind = b.s > 0.5 ? 'pool' : 'drops' // мульт мягче: брызги и небольшие кляксы
    const key = bloodTex(kind, Math.floor(hash(b.x, b.z) * 3))
    let s = stains.length < STAINS ? null : stains.reduce((p, q) => (q.age > p.age ? q : p))
    if (!s) { s = { img: scene.add.image(0, 0, key).setDepth(-5.85) }; stains.push(s) } else s.img.setTexture(key)
    s.age = 0
    s.img.setPosition(b.x * ts, b.z * ts).setScale(b.s * 1.6 * s0).setRotation(b.a).setTint(hex(b.oil ? '#24201c' : BLOOD[st()] || BLOOD.toon)).setAlpha(0.85).setVisible(true)
  }
  const hex = (c) => globalThis.Phaser.Display.Color.HexStringToColor(c).color
  // Улицы считаются и перекладываются 30 раз в секунду (на телефоне 20), выстрелы рисуются каждый кадр.
  let acc = 0, hid = false, parkSig = ''
  function sync(dt, time) {
    if (!scene || !life.enabled) return
    if (life.hidden) { if (!hid) { done(); parkSig = ''; for (const q of stains) q.img.setVisible(false); hid = true } return }
    if (hid) { for (const q of stains) if (q.age <= STAIN_LIFE) q.img.setVisible(true); hid = false }
    clock += dt
    if ((acc += dt) >= (G && G.isTouch ? 1 / 21 : 1 / 31)) { const h = Math.min(0.25, acc); acc = 0; update(h, time) }
    shots(dt, time)
  }
  function update(dt, time) {
    life.step(dt * Math.max(1, Math.min(4, sim.S.speed || 1)))
    const out = life.drain()
    for (const b of out.blood) stamp(b)
    for (const s of stains) { if (s.age > STAIN_LIFE) continue; s.age += dt; s.img.setAlpha(0.85 * Math.min(1, (STAIN_LIFE - s.age) / 12)); if (s.age > STAIN_LIFE) s.img.setVisible(false) }
    for (const f of out.fx) {
      tracers.push({ ...f, t: 0, ttl: f.type === 'spray' ? 0.3 : 0.12 })
      if (f.type === 'shot' && clock - shotAt > 0.22) { shotAt = clock; G.sound.play('shoot', { vol: 0.12 }) }
      if (f.type === 'spray' && L.fx && Math.random() < 0.4) L.fx.burst(f.tx * ts, f.tz * ts - ts * 0.3, { kind: 'dust', colors: ['#cfe8ff', '#ffffff'], count: 2 })
    }
    const fr = Math.floor(time * 8) % 2, bar = Math.floor(time * 6) % 2
    // Стоянка стоит: картинки перекладываются, только когда список стоянок сменился (новые дороги, новая игра).
    const pk = life.parked, sig = pk.length ? pk.length + ':' + pk[0].id + ':' + pk[pk.length - 1].id : '0'
    if (sig !== parkSig || !pools.park) { parkSig = sig; for (const c of pk) { const x = c.x * ts, y = c.z * ts; deep(look1(img('park', carTex(c.look), CAR0).setPosition(x, y).setRotation(c.a)), y) } } else pools.park.keep = true
    for (const c of life.cars) { const x = c.x * ts, y = c.z * ts; deep(look1(img('car', carTex(c.look), CAR0).setPosition(x, y).setRotation(c.a)), y) }
    for (const v of life.vehicles) { if (v.foot) continue; const x = v.x * ts, y = v.z * ts; deep(look1(img('svc', svcTex(v.kind, bar), CAR0).setPosition(x, y).setRotation(v.a)), y) }
    for (const q of life.bodies) {
      const x = q.x * ts, y = q.z * ts, key = q.kind === 'walk' ? civ(q.look, 0) : crazy(q.look, 0), life0 = q.hurt ? 30 : 14
      alpha(flat(img('body', key, BODY0).setPosition(x, y).setRotation(q.a)), Math.min(1, (life0 - q.age) / 2))
    }
    const walker = (name, key, q, init) => {
      const x = q.x * ts, y = q.z * ts, bob = q.v ? Math.abs(Math.sin(q.t * 10)) * ts * 0.03 : 0, o = img(name, key, init).setPosition(x, y + ts * 0.08 - bob), fx = Math.cos(q.a) < 0
      if (o.flipX !== fx) o.setFlipX(fx)
      alpha(deep(o, y), Math.min(1, (q.age || 1) * 2))
    }
    for (const q of life.people) walker('walk', civ(q.look, q.v ? Math.floor(q.t * (q.run ? 12 : 6)) % 2 : 0), q, WALK0)
    for (const u of life.units) walker('unit', unitTex(u.kind, u.v ? fr : 0), u, WALK0)
    const fl = foeLook && foeLook()
    for (const c of life.crowd) {
      if (fl) {
        const x = c.x * ts, y = c.z * ts, o = img('crowd', fl.key, CROWD0).setPosition(x, y + ts * 0.08 - Math.abs(Math.sin(c.t * 9)) * ts * 0.05), fx = Math.cos(c.a) < 0
        if (o.flipX !== fx) o.setFlipX(fx)
        alpha(deep(o, y), 1)
      } else walker('crowd', crazy(c.look, fr), c, CRAZY0)
    }
    done()
  }
  // Выстрелы бойцов и вода пожарных: одна графика, гаснут за доли секунды.
  let drawn = false
  function shots(dt, time) {
    if (!tracers.length) { if (drawn) { gfx.clear(); drawn = false } return }
    gfx.clear(); drawn = true
    for (let i = tracers.length - 1; i >= 0; i--) {
      const q = tracers[i]
      q.t += dt
      if (q.t >= q.ttl) { tracers.splice(i, 1); continue }
      const k = 1 - q.t / q.ttl, x0 = q.x * ts, y0 = q.z * ts - ts * 0.2, x1 = q.tx * ts, y1 = q.tz * ts - ts * 0.25
      if (q.type === 'shot') {
        gfx.lineStyle(Math.max(1, ts * 0.025), 0xfff0a0, 0.9 * k).lineBetween(x0, y0, x1, y1)
        gfx.fillStyle(0xffd040, k).fillCircle(x0, y0, ts * 0.06)
      } else {
        const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - ts * 0.5
        gfx.lineStyle(Math.max(1.5, ts * 0.05), 0xbfe4ff, 0.75 * k)
        gfx.beginPath(); gfx.moveTo(x0, y0)
        for (let s = 1; s <= 6; s++) { const u = s / 6; gfx.lineTo((1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * mx + u * u * x1 + Math.sin(time * 30 + s) * ts * 0.02, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * my + u * u * y1) }
        gfx.strokePath()
      }
    }
  }
  return { attach, sync, reset() { life.reset(); tracers = []; for (const s of stains) s.img.setVisible(false) } }
}
