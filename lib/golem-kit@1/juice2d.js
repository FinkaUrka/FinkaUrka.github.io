/*
 * juice2d.js: сочный отклик для игр на Phaser 3. Обычный скрипт после phaser.min.js. look2d.js ставит
 * его сам сразу за собой, отдельный тег не нужен (и не помешает).
 *
 *   create() { const L = Golem.look2d(this); L.juice.gain(x, y, 5) }   // с look2d: L.juice сам
 *   create() { const J = Golem.juice2d(this) }                        // без look2d
 *
 * Вызовы те же, что у L.juice в 3D, только место это (x, y) сцены: gain lose pickup levelUp combo pop
 * shot impact kill hurt hitmark. Каждый даёт сразу картинку, звук (audio.js) и тряску.
 * damage(спрайт или { x, y }, n, { crit, kind }): число урона над целью (логика Golem.looks.damage
 *   в golem-kit.js, здесь пул текстов Phaser); hit, impact и kill с { damage } тоже его показывают.
 * Стрельба и взрывы (шутер сверху, «танчики»), как в 3D, только угол в радианах вместо направления:
 *   hitstop(ms) slowmo(k, sec) muzzle puff sparks trail shell debris shockwave stain(x, y, 'scorch' | 'paint' | 'dent')
 *   kick(угол, сила) zoom(k); составные tankShot(танк, угол), hit(цель, угол, сила), explosion(x, y, размер 1 обычный).
 *   Время сцены (твины, таймеры, анимации, Arcade) идёт за Golem.time; своё движение в update: dt * Golem.time.scale.
 * Вид сбоку (платформер, файтинг): side({ ground: y | (x, y) => y земли }) — куски и гильзы падают вниз и лежат на
 *   земле, дым поднимается, следов на земле нет (гарь поверх плиток грязнит). Без вызова: сбоку, если у Arcade
 *   gravity.y > 0. side(false) — вид сверху (по умолчанию): куски падают «на пол», следы впечатываются в слой пола.
 */
;(function (root) {
  // Phaser 4: setTintFill как в Phaser 3 (look2d.js, G.phaserCompat); без look2d — не трогаем.
  try { if (root.Golem && root.Golem.phaserCompat) root.Golem.phaserCompat() } catch (_) {}
  'use strict'
  const G = root && root.Golem
  if (!G || G.juice2d) return
  const warn = (where, e) => { try { console.warn('[golem-kit] juice2d ' + where, e) } catch (_) {} }
  const doc = root.document
  const WEAPONS = {
    pistol: { flash: 0.7, kick: 6, shake: 0.003, speed: 1400, w: 3, sound: 'pistol' },
    rifle: { flash: 0.55, kick: 4, shake: 0.002, speed: 1700, w: 2, sound: 'rifle' },
    shotgun: { flash: 1.1, kick: 12, shake: 0.008, speed: 1200, w: 2, pellets: 6, spread: 0.18, sound: 'shotgun' },
    laser: { flash: 0.6, kick: 3, shake: 0.0015, speed: 0, w: 5, beam: true, sound: 'laser' },
    // Оружие эпохи (mech.js отдаёт по сеттингу): мушкет и мушкетон тяжёлой пулей, лук стрелой без вспышки.
    musket: { flash: 0.9, kick: 9, shake: 0.006, speed: 800, w: 4, len: 14, smoke: 1, sound: 'musket' },
    blunderbuss: { flash: 1.2, kick: 13, shake: 0.009, speed: 700, w: 3, len: 10, pellets: 6, spread: 0.16, smoke: 1.4, sound: 'musket' },
    bow: { flash: 0, kick: 2, shake: 0.001, speed: 650, w: 2, len: 40, sound: 'bow', color: '#f1dfb8' },
  }
  const FALLBACK = { pistol: 'shoot', rifle: 'shoot', shotgun: 'explode', laser: 'shoot', musket: 'shoot', bow: 'click', hit_flesh: 'hit', hit_metal: 'hit', hit_wood: 'hit', hit_stone: 'hit', kill: 'explode', hurt: 'hit', gain: 'powerup', loss: 'hit', spawn: 'coin', levelup: 'powerup', combo: 'coin', cannon: 'explode', casing: 'click', debris: 'hit' }
  const WORDS = { ru: 'Новый уровень!', en: 'Level up!', pt: 'Subiu de nível!' }
  function canvas(w, h, draw) { const c = doc.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c }
  function textures(scene) {
    const T = scene.textures
    const put = (key, w, h, draw) => { if (!T.exists(key)) T.addCanvas(key, canvas(w, h, draw)) }
    put('gj:dot', 32, 32, (x) => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32) })
    put('gj:spark', 32, 32, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 0); x.lineTo(19, 13); x.lineTo(32, 16); x.lineTo(19, 19); x.lineTo(16, 32); x.lineTo(13, 19); x.lineTo(0, 16); x.lineTo(13, 13); x.closePath(); x.fill() })
    put('gj:chip', 10, 6, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 10, 6) })
    put('gj:ring', 64, 64, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.stroke() })
    put('gj:flash', 64, 64, (x) => {
      x.translate(32, 32); x.fillStyle = '#fff'
      for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(-4, 0); x.lineTo(0, i % 2 ? -30 : -20); x.lineTo(4, 0); x.fill() }
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 14); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-14, -14, 28, 28)
    })
    put('gj:streak', 64, 8, (x) => { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 2, 64, 4) })
    put('gj:beam', 32, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; const h = x.createLinearGradient(0, 0, 32, 0); x.fillRect(0, 0, 32, 128); x.globalCompositeOperation = 'destination-in'; h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = h; x.fillRect(0, 0, 32, 128) })
    put('gj:vig', 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 42, 64, 64, 90); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128) })
    put('gj:mark', 24, 24, (x) => { const g = x.createRadialGradient(12, 12, 0, 12, 12, 12); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 24, 24) })
    // Клуб дыма и огня: бугристый (несколько кругов), плотная середина и мягкий край.
    put('gj:puff', 64, 64, (x) => {
      for (const [cx, cy, r] of [[32, 34, 20], [21, 27, 13], [43, 26, 14], [24, 42, 12], [42, 42, 13], [32, 20, 12]]) {
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r + 4); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(r / (r + 4) * 0.8, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
      }
    })
    // Тонкое кольцо ударной волны с мягкими краями.
    put('gj:ring2', 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0.8, 'rgba(255,255,255,0)'); g.addColorStop(0.9, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128) })
  }
  // ---------- стрельба и взрывы (как look3d-boom.js в 3D): время, следы, обломки, гильзы, дым, волна, камера ----------
  const SMOKE = ['#e4dfd6', '#c4beb5', '#a39d96'], HOT = ['#fff6c0', '#ffd34d', '#ff9a3d']
  // Огонь от белого к красному и в тёмный дым; дым взрыва; пыль от земли.
  const FIRE = ['#ffd24a', '#ff8f2a', '#e8472a', '#7a4038'], CORE = ['#ffffff', '#fff3a6', '#ffc23a', '#ff7a2a'], SOOT = ['#b3aaae', '#8d8489', '#6e676e', '#625b63'], DUST = ['#efe6d4', '#d8ccb6', '#c2b49c']
  const LIMIT = { pieces: 70, sparks: 90, clouds: 90, marks: 14 }
  function boomTextures(scene) {
    const T = scene.textures
    const put = (key, w, h, draw) => { if (!T.exists(key)) T.addCanvas(key, canvas(w, h, draw)) }
    const W = (a) => 'rgba(255,255,255,' + a + ')'
    const rad = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach((s) => g.addColorStop(s[0], s[1])); return g }
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    put('gj:px', 4, 4, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4) })
    put('gj:shell', 10, 4, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 10, 4); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 3, 10, 1); x.fillRect(8, 0, 2, 4) })
    put('gj:flame', 128, 64, (x) => {
      x.translate(0, 32)
      const tongue = (len, wid) => { const g = x.createLinearGradient(0, 0, len, 0); g.addColorStop(0, W(1)); g.addColorStop(0.35, W(0.85)); g.addColorStop(1, W(0)); x.fillStyle = g; x.beginPath(); x.moveTo(2, -wid); x.quadraticCurveTo(len * 0.45, -wid * 0.9, len, 0); x.quadraticCurveTo(len * 0.45, wid * 0.9, 2, wid); x.closePath(); x.fill() }
      tongue(124, 11)
      for (const a of [-0.85, 0.85]) { x.save(); x.translate(10, 0); x.rotate(a); tongue(52, 6); x.restore() }
      x.fillStyle = rad(x, 14, 0, 22, [[0, W(1)], [0.5, W(0.6)], [1, W(0)]]); x.fillRect(0, -32, 40, 64)
    })
    put('gj:wave', 128, 128, (x) => { x.fillStyle = rad(x, 64, 64, 64, [[0, W(0)], [0.62, W(0)], [0.86, W(1)], [0.94, W(0.6)], [1, W(0)]]); x.fillRect(0, 0, 128, 128) })
    put('gj:scorch', 128, 128, (x) => {
      x.fillStyle = rad(x, 64, 64, 52, [[0, W(0.95)], [0.55, W(0.75)], [1, W(0)]]); x.fillRect(0, 0, 128, 128)
      for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = 18 + rnd() * 30; x.fillStyle = rad(x, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 8 + rnd() * 16, [[0, W(0.7)], [1, W(0)]]); x.fillRect(0, 0, 128, 128) }
      x.strokeStyle = W(0.35); x.lineCap = 'round'
      for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, r0 = 26 + rnd() * 10, r1 = 46 + rnd() * 16; x.lineWidth = 2 + rnd() * 4; x.beginPath(); x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); x.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); x.stroke() }
    })
    put('gj:paint', 128, 128, (x) => {
      x.fillStyle = '#fff'; const blob = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 6.29); x.fill() }
      blob(64, 64, 24)
      for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 16 + rnd() * 12; blob(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 8 + rnd() * 9) }
      for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, r = 40 + rnd() * 20; blob(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.5 + rnd() * 4) }
    })
    put('gj:dent', 128, 128, (x) => {
      x.fillStyle = rad(x, 64, 64, 56, [[0, 'rgba(90,84,78,.55)'], [0.6, 'rgba(40,36,34,.75)'], [0.78, 'rgba(25,22,20,.8)'], [0.86, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, 128, 128)
      x.fillStyle = rad(x, 50, 50, 30, [[0, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, 128, 128)
    })
  }
  // H: помощники make (sfx, burst, flash, squash, knock, shake, hex, ADD, p, emitters). Место (x, y), угол в радианах.
  function makeBoom(scene, H) {
    boomTextures(scene)
    const p = H.p, hex = H.hex, ADD = H.ADD
    const T = G.time
    const cam = () => scene.cameras.main
    const now = () => (root.performance ? root.performance.now() : Date.now())
    const rad = (a, d) => (typeof a === 'number' && isFinite(a) ? a : d)
    function hitstop(ms) { if (T && T.hitstop) T.hitstop(ms === undefined ? 60 : ms) }
    function slowmo(k, sec, back) { if (T && T.slowmo) T.slowmo(k === undefined ? 0.3 : k, sec === undefined ? 0.3 : sec, back) }
    // Время сцены за Golem.time: твины, таймеры, анимации, частицы и Arcade идут медленнее или стоят.
    let lastS = 1, froze = false
    function syncTime() {
      const s = T ? T.scale : 1; if (s === lastS) return
      lastS = s; if (scene.tweens) scene.tweens.timeScale = s
      if (scene.time) scene.time.timeScale = s; if (scene.anims) scene.anims.globalTimeScale = s
      for (const k in H.emitters) if (H.emitters[k]) H.emitters[k].timeScale = s
      const w = scene.physics && scene.physics.world; if (!w) return
      if (s < 0.01) { if (!w.isPaused) { w.isPaused = true; froze = true } } else { if (froze) { w.isPaused = false; froze = false } w.timeScale = 1 / s }
    }
    // ---------- вид: сверху (пол, следы) или сбоку (земля, без следов) ----------
    let sideCfg = null // null: сбоку, если у Arcade gravity.y > 0; false: сверху; { ground }: сбоку
    function sideOn() {
      if (sideCfg !== null) return !!sideCfg
      const g = scene.physics && scene.physics.world && scene.physics.world.gravity; return !!(g && g.y > 0)
    }
    function groundAt(x, y) {
      const g = sideCfg && sideCfg.ground, v = typeof g === 'function' ? g(x, y) : g
      return typeof v === 'number' && isFinite(v) ? v : null
    }
    // Нет земли под точкой: кусок падает за нижний край кадра.
    function below(x, y) { const g = groundAt(x, y); if (g !== null) return g; const c = cam(), v = c && c.worldView; return v && v.height ? v.bottom + 80 : y + 600 }
    function side(o) { sideCfg = o === undefined || o === true ? {} : !o ? false : Object.assign({}, o); return sideOn() }
    // ---------- пол: один RenderTexture, следы и упавшие куски впечатываются, весь слой медленно бледнеет ----------
    // Phaser 4: штампы RenderTexture копятся до render() (в 3.90 рисуются сразу). Сам render() дорог (телефон, ЦП x4:
    // 3-4 мс почти при любом числе штампов), поэтому флаг dirty и render() в postupdate не чаще раза в FLUSH мс: первый
    // след после затишья виден в тот же кадр, в бою штампы идут пачкой. Улёгшийся кусок виден картинкой до render().
    // Бледнеет, пока след не сошёл (ink шагов), потом слой прячется. У stamp в 4 нет ключа erase: blendMode ERASE.
    // Phaser 4, большой слой (мир больше 2,2 млн точек): вдвое реже по точкам и растянут, следы мягкие, видеокарте вчетверо легче.
    let floor = null, cfg = {}, fadeT = 0, dirty = false, ink = 0, flushed = -1e9
    const ERASE = (root.Phaser && root.Phaser.BlendModes && root.Phaser.BlendModes.ERASE) || 17, FLUSH = 333
    function inked(rt) { if (rt.gjLazy) { dirty = true; ink = Math.ceil(Math.log(0.5 / 255) / Math.log(1 - Math.min(0.9, cfg.fade || 0.012))); if (rt.visible === false) rt.setVisible(true) } }
    function flushFloor() {
      if (!dirty || now() - flushed < FLUSH) return; dirty = false; flushed = now()
      if (floor && floor.scene) try { floor.render(); if (ink <= 0) floor.setVisible(false) } catch (e) { warn('floor', e) }
      for (const s of pieces) if (s.gjPend) { s.gjPend = false; s.gjOn = false; s.setVisible(false) }
    }
    function floorLayer() {
      if (floor && floor.scene) return floor; if (!scene.add.renderTexture) return null
      const wb = scene.physics && scene.physics.world && scene.physics.world.bounds
      const b = cfg.w ? { x: cfg.x || 0, y: cfg.y || 0, width: cfg.w, height: cfg.h || cfg.w } : wb && wb.width ? wb : { x: 0, y: 0, width: scene.scale.width, height: scene.scale.height }
      const w = Math.min(4096, b.width), h = Math.min(4096, b.height), k = root.Phaser && root.Phaser.TintModes && w * h > 2.2e6 ? 0.5 : 1
      floor = scene.add.renderTexture(b.x, b.y, Math.ceil(w * k), Math.ceil(h * k)).setOrigin(0, 0).setDepth(cfg.depth === undefined ? -5 : cfg.depth) // над фоном look2d (-1000), под спрайтами (0)
      if (k !== 1) floor.setScale(1 / k)
      floor.gjX = b.x; floor.gjY = b.y; floor.gjK = k; floor.gjLazy = typeof floor.render === 'function'
      return floor
    }
    // floor({ x, y, w, h, depth, fade }): где лежит слой следов (по умолчанию границы мира или экран). В Phaser 4 слой
    // заводится при первом следе (пустой слой во весь мир дорог видеокарте телефона), в 3.90 сразу, как было.
    function floorSetup(o) { cfg = Object.assign({}, o); if (floor && floor.scene) { floor.destroy(); floor = null } return root.Phaser && root.Phaser.TintModes ? null : floorLayer() }
    const STAIN = { scorch: { key: 'gj:scorch', color: '#241b14', a: 0.62, s: 0.5 }, paint: { key: 'gj:paint', color: null, a: 0.85, s: 0.5 }, dent: { key: 'gj:dent', color: '#ffffff', a: 0.55, s: 0.36 } }
    // stain(x, y, вид, { size, color, alpha, angle }): scorch гарь, paint краска или кровь, dent вмятина. Сбоку следов нет.
    function stain(x, y, kind, o) {
      o = o || {}; if (sideOn()) return; const k = STAIN[kind] || STAIN.scorch, rt = floorLayer()
      if (!rt) return; const q = rt.gjK || 1
      rt.stamp(k.key, null, (x - rt.gjX) * q, (y - rt.gjY) * q, { scale: k.s * (o.size || 1) * (0.85 + Math.random() * 0.3) * q, angle: o.angle === undefined ? Math.random() * 360 : o.angle * 180 / Math.PI, tint: hex(o.color || k.color || p.danger), alpha: o.alpha === undefined ? k.a : o.alpha })
      inked(rt)
    }
    // В Phaser 4 шаг бледнения 1 с вместо 0,5 с с той же скоростью (два шага в одном): вдвое меньше render().
    function fadeFloor(dt) {
      if (!floor || !floor.scene || cfg.fade === 0) return; const lazy = floor.gjLazy, a = cfg.fade || 0.012
      if (lazy && ink <= 0) return; fadeT += dt
      if (fadeT < (lazy ? 1 : 0.5)) return; fadeT = 0
      const c = { originX: 0, originY: 0, scaleX: floor.width / 4, scaleY: floor.height / 4, alpha: a, erase: true }
      if (lazy) { c.blendMode = ERASE; c.alpha = 1 - (1 - a) * (1 - a); ink -= 2; dirty = true }
      floor.stamp('gj:px', null, 0, 0, c)
    }
    // ---------- куски (обломки, гильзы), искры и клубы: свои картинки из пула, двигаем сами ----------
    const pieces = [], sparksList = [], clouds = []
    // Рендер Canvas (слабая машина, например танки сверху) не красит картинки (tint): белый кусок так и летит и ложится
    // в пол белым (03.12). Там кусок берёт копию своей текстуры, залитую цветом (до 32 цветов, дальше прежняя белая).
    const rr = scene.sys && scene.sys.game && scene.sys.game.renderer, canvasMode = !!(rr && root.Phaser && rr.type === root.Phaser.CANVAS)
    let painted = 0
    function colored(key, color) {
      if (!canvasMode || !doc) return key
      const c = hex(color), k = key + '#' + ('00000' + c.toString(16)).slice(-6)
      if (scene.textures.exists(k)) return k
      if (painted >= 32 || !scene.textures.exists(key)) return key
      try {
        const src = scene.textures.get(key).getSourceImage()
        scene.textures.addCanvas(k, canvas(src.width, src.height, (x, w, h) => {
          x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#' + k.split('#')[1]; x.fillRect(0, 0, w, h)
          x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0)
        }))
        painted++
        return k
      } catch (e) { warn('colored', e); return key }
    }
    function pooled(list, max, key) {
      let s = list.find((q) => !q.gjOn && q.scene)
      if (!s) { if (list.length >= max) s = list.reduce((a, b) => (a.gjT > b.gjT ? a : b)); else { s = scene.add.image(0, 0, key); list.push(s) } }
      s.gjOn = true; s.gjT = 0; s.gjPend = false; if (s.setVisible) s.setVisible(true)
      return s.setTexture(key)
    }
    // Вид сверху: у куска высота z над полом, падает и отскакивает, ложится в слой пола. Сбоку (o.floor числом или
    // side()): падает на землю, лежит и тает.
    function piece(key, x, y, vx, vy, vz, size, color, o) {
      const own = typeof o.floor === 'number', ground = own ? o.floor : sideOn() ? below(x, y) : null
      const s = pooled(pieces, LIMIT.pieces, colored(key, color)).setDepth(o.depth || (ground !== null && !own ? 900 : 6)).setTint(hex(color)).setScale(size).setRotation(Math.random() * 6).setAlpha(1).setBlendMode(0)
      Object.assign(s, { gjColor: hex(color), gjX: x, gjY: y, gjZ: 0, gjVX: vx, gjVY: vy, gjVZ: vz, gjSpin: (Math.random() - 0.5) * (key === 'gj:shell' ? 30 : 16), gjLife: o.stay || (ground !== null && !own ? 0.6 : 2.5), gjRest: false, gjHits: 0, gjSide: ground, gjFind: ground !== null && !own, gjSound: key === 'gj:shell' && o.sound !== false ? 'casing' : null, gjStamp: o.stamp !== false })
      if (ground !== null) s.gjVY = own ? -vz : vy * 0.5 - vz; s.x = x; s.y = y
    }
    function landed(s) {
      s.gjRest = true
      // Улёгся (вид сверху): впечатать в слой пола и вернуть картинку в пул.
      const rt = s.gjSide === null && s.gjStamp ? floorLayer() : null; if (!rt) return false
      // Белые и светлые куски (искра среди обломков) в пол не ложатся, гаснут при падении: иначе белые прямоугольники
      // минутами лежат по всему полю (03.12, танки сверху). Остальные ложатся темнее и прозрачнее, в цвет материала.
      const c = s.gjColor === undefined ? 0x808080 : s.gjColor, r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255
      if (r * 0.3 + g * 0.59 + b * 0.11 > 190) { s.gjOn = false; s.setVisible(false); return true }
      const q = rt.gjK || 1
      rt.stamp(s.texture.key, null, (s.gjX - rt.gjX) * q, (s.gjY - rt.gjY) * q, { scale: s.scaleX * q, rotation: s.rotation, tint: ((r * 0.82) << 16) | ((g * 0.82) << 8) | (b * 0.82), alpha: 0.8 })
      inked(rt)
      if (rt.gjLazy) s.gjPend = true // Phaser 4: картинку спрячет flushFloor после render()
      else { s.gjOn = false; s.setVisible(false) }
      return true
    }
    function updatePieces(dt) {
      for (const s of pieces) {
        if (!s.gjOn || !s.scene) continue; s.gjT += dt
        if (!s.gjRest) {
          const side = s.gjSide !== null; s.gjX += s.gjVX * dt
          if (side) { s.gjVY += 900 * dt; s.gjY += s.gjVY * dt } else { s.gjY += s.gjVY * dt; s.gjVZ -= 900 * dt; s.gjZ += s.gjVZ * dt }
          s.rotation += s.gjSpin * dt
          // Сбоку над обрывом: земля под куском ниже той, что была под местом взрыва.
          if (side && s.gjFind && s.gjY > s.gjSide) { const g = below(s.gjX, s.gjSide - 1); if (g > s.gjSide + 1) s.gjSide = g }
          if (side ? s.gjY > s.gjSide : s.gjZ < 0) {
            const v = side ? s.gjVY : -s.gjVZ; if (side) s.gjY = s.gjSide; else s.gjZ = 0
            if (v > 90) {
              if (side) s.gjVY = -v * 0.38; else { s.gjVZ = v * 0.38; s.gjVY *= 0.6 }
              s.gjVX *= 0.6; s.gjSpin *= 0.5
              if (!s.gjHits++ && s.gjSound) H.sfx(s.gjSound, { snd: { vol: 0.5 } }, s.gjX)
            } else if (landed(s)) continue
          }
          s.x = s.gjX; s.y = s.gjY - (side ? 0 : s.gjZ)
        }
        if (s.gjT > s.gjLife) { s.setAlpha(Math.max(0, 1 - (s.gjT - s.gjLife) / 0.5)); if (s.gjT > s.gjLife + 0.5) { s.gjOn = false; s.setVisible(false) } }
      }
    }
    // debris(x, y, { angle, cone, count, colors, size, speed, floor, stay }): куски разлетаются (с angle конусом), отскакивают.
    function debris(x, y, o) {
      o = o || {}; const colors = [].concat(o.colors || o.color || [p.rock, p.wood, '#ffffff']), n = o.count || 8, sp = o.speed || 260
      for (let i = 0; i < n; i++) {
        const a = o.angle === undefined ? Math.random() * Math.PI * 2 : o.angle + (Math.random() - 0.5) * 2 * (o.cone === undefined ? 1.2 : o.cone), v = sp * (0.35 + Math.random() * 0.65)
        piece('gj:chip', x, y, Math.cos(a) * v, Math.sin(a) * v * 0.8, 200 + Math.random() * 220, (o.size || 1) * (0.6 + Math.random() * 0.9), colors[i % colors.length], o)
      }
    }
    // shell(x, y, угол выброса, { size, color }): гильза вбок, звенит о пол (землю), остаётся лежать.
    function shell(x, y, angle, o) {
      o = o || {}; const a = rad(angle, 0) + (Math.random() - 0.5) * 0.6, v = (o.speed || 140) * (0.8 + Math.random() * 0.4)
      piece('gj:shell', x, y, Math.cos(a) * v, Math.sin(a) * v, 170 + Math.random() * 90, o.size || 1, o.color || '#e3b04b', Object.assign({ stay: 3 }, o))
    }
    // sparks(x, y, угол, { count, speed, cone, colors, life, size, fall }): чёрточки по скорости; угол null: во все
    // стороны; fall: тяжесть (сбоку искры дугой вниз).
    function sparks(x, y, angle, o) {
      o = o || {}; const colors = [].concat(o.colors || o.color || HOT), n = o.count || 12, sp = o.speed || 520
      for (let i = 0; i < n; i++) {
        const s = pooled(sparksList, LIMIT.sparks, 'gj:streak').setDepth(975).setBlendMode(ADD).setOrigin(1, 0.5).setTint(hex(colors[i % colors.length])).setAlpha(1)
        const a = typeof angle === 'number' ? angle + (Math.random() - 0.5) * 2 * (o.cone === undefined ? 0.6 : o.cone) : Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.65)
        Object.assign(s, { gjX: x, gjY: y, gjVX: Math.cos(a) * v, gjVY: Math.sin(a) * v, gjLife: (o.life || 0.3) * (0.6 + Math.random() * 0.7), gjW: o.size || 1, gjG: o.fall === undefined ? (sideOn() ? 700 : 0) : o.fall })
        s.x = x; s.y = y
      }
    }
    function updateSparks(dt) {
      for (const s of sparksList) {
        if (!s.gjOn || !s.scene) continue; s.gjT += dt
        if (s.gjT >= s.gjLife) { s.gjOn = false; s.setVisible(false); continue }; const k = Math.exp(-3 * dt)
        s.gjVX *= k; s.gjVY = s.gjVY * k + s.gjG * dt; s.gjX += s.gjVX * dt; s.gjY += s.gjVY * dt
        const f = 1 - s.gjT / s.gjLife, v = Math.hypot(s.gjVX, s.gjVY); s.x = s.gjX; s.y = s.gjY
        s.setRotation(Math.atan2(s.gjVY, s.gjVX)).setDisplaySize(Math.max(4, Math.min(48, v * 0.05)) * s.gjW, 3 * s.gjW * (0.5 + 0.5 * f)).setAlpha(f)
      }
    }
    // cloud(x, y, { vx, vy, s0, s1, life, ramp, a, add, rise, drag, delay, depth, tex, flash }): клуб огня, дыма или пыли (flash: вспышка из пула, сразу яркая и гаснет). Цвет
    // идёт по ramp за жизнь, размер s0 → s1 (быстро, потом медленно), тает к концу; rise: подъём (минус вверх).
    function cloud(x, y, o) {
      const s = pooled(clouds, LIMIT.clouds, o.tex || 'gj:puff').setDepth(o.depth || 961).setBlendMode(o.add ? ADD : 0).setOrigin(0.5).setAlpha(o.flash ? (o.a === undefined ? 1 : o.a) : 0).setRotation(Math.random() * 6.28).setScale(o.s0 || 0.3)
      Object.assign(s, { gjX: x, gjY: y, gjVX: o.vx || 0, gjVY: o.vy || 0, gjS0: o.s0 || 0.3, gjS1: o.s1 || 1, gjLife: o.life || 0.6, gjRamp: [].concat(o.ramp || SMOKE).map(hex), gjA: o.a === undefined ? 1 : o.a, gjRise: o.rise || 0, gjDrag: o.drag === undefined ? 3 : o.drag, gjT: -(o.delay || 0), gjSpin: (Math.random() - 0.5) * 1.6, gjFlash: !!o.flash })
      s.gjC = s.gjRamp[0]; s.setTint(s.gjC)
      s.x = x; s.y = y; return s
    }
    const mix = (a, b, t) => (((a >> 16) + ((b >> 16) - (a >> 16)) * t) << 16) | ((((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t) << 8) | ((a & 255) + ((b & 255) - (a & 255)) * t)
    function updateClouds(dt) {
      for (const s of clouds) {
        if (!s.gjOn || !s.scene) continue; s.gjT += dt; if (s.gjT < 0) continue
        const f = s.gjT / s.gjLife; if (f >= 1) { s.gjOn = false; s.setVisible(false); continue }
        const k = Math.exp(-s.gjDrag * dt), r = s.gjRamp, u = f * (r.length - 1), i = Math.min(r.length - 2, Math.floor(u))
        s.gjVX *= k; s.gjVY = s.gjVY * k + s.gjRise * dt
        s.x = s.gjX += s.gjVX * dt; s.y = s.gjY += s.gjVY * dt; s.rotation += s.gjSpin * dt
        s.setScale(s.gjS0 + (s.gjS1 - s.gjS0) * (1 - (1 - f) * (1 - f) * (1 - f))).setAlpha(s.gjA * (s.gjFlash ? 1 - f : f < 0.06 ? f / 0.06 : f < 0.45 ? 1 : (1 - f) / 0.55))
        const c = r.length > 1 ? mix(r[i], r[i + 1], Math.min(1, u - i)) : r[0]; if (c !== s.gjC) { s.gjC = c; s.setTint(c) }
      }
    }
    // ---------- вспышка ствола, дым, волна, шлейф ----------
    // muzzle(x, y, угол, { size, color, core }): язык пламени по стволу, два боковых, белое ядро (core: false — без ядра).
    function muzzle(x, y, angle, o) {
      o = o || {}; const a = rad(angle, 0), s = o.size || 1
      for (const [c, k] of o.core === false ? [[o.color || '#ffc34d', 1]] : [[o.color || '#ffc34d', 1], ['#ffffff', 0.55]]) {
        const f = scene.add.image(x, y, 'gj:flame').setOrigin(0, 0.5).setRotation(a).setDepth(972).setBlendMode(ADD).setTint(hex(c)).setScale(0.5 * s * k, 0.5 * s * k * (Math.random() < 0.5 ? -1 : 1))
        scene.tweens.add({ targets: f, scaleX: f.scaleX * 1.3, alpha: 0, duration: o.life || 80, onComplete: () => f.destroy() })
      }
      glow(x, y, o.color || '#ffb347', 1.6 * s, 2.8 * s, 120, 0.7)
    }
    // glow(x, y, цвет, размер от, до, мс, яркость): круглое свечение сложением, раздувается и гаснет.
    function glow(x, y, c, s0, s1, ms, a) {
      cloud(x, y, { tex: 'gj:dot', s0, s1, life: ms / 1000, ramp: [c], a, add: true, drag: 0, depth: 980, flash: true })
    }
    // puff(x, y, угол, { count, size, colors, cone }): клубы дыма по стволу, расплываются (сбоку поднимаются).
    function puff(x, y, angle, o) {
      o = o || {}; const colors = [].concat(o.colors || o.color || SMOKE), n = o.count || 6, s = o.size || 1, up = sideOn() ? 40 : 8
      for (let i = 0; i < n; i++) {
        const a = typeof angle === 'number' ? angle + (Math.random() - 0.5) * 2 * (o.cone === undefined ? 0.5 : o.cone) : Math.random() * Math.PI * 2, v = (50 + Math.random() * 80) * s
        cloud(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, s0: 0.15 * s, s1: (0.45 + Math.random() * 0.35) * s, life: 0.55 + Math.random() * 0.4, ramp: [colors[i % colors.length], colors[(i + 1) % colors.length]], a: 0.75, drag: 4, rise: -up * s, depth: 960 })
      }
    }
    // shockwave(x, y, { size, color, dust }): яркое тонкое кольцо; сверху за ним пыльное, сбоку пыль бежит по земле.
    function shockwave(x, y, o) {
      o = o || {}; const s = o.size || 160, life = o.life || 300
      // Искажение кадра кольцом (look2d-post.js, фильтр GolemWave; на телефоне нет), { warp: false } без него.
      if (o.warp !== false && H.warp) H.warp(x, y, s)
      const r = scene.add.image(x, y, 'gj:ring2').setDepth(958).setScale(0.08).setTint(hex(o.color || '#fff4d6')).setBlendMode(ADD)
      scene.tweens.add({ targets: r, scale: s / 128, alpha: 0, duration: life, ease: 'Cubic.out', onComplete: () => r.destroy() })
      if (o.dust === false) return
      if (sideOn()) {
        const g = groundAt(x, y), k = s / 170
        if (g !== null && g - y < s * 0.6 && g >= y - 8) for (const dir of [-1, 1]) for (let i = 0; i < 2; i++) cloud(x + dir * 10 * i, g - 8 * k, { vx: dir * (110 + Math.random() * 150) * k, vy: -15 * Math.random(), s0: 0.25 * k, s1: (0.6 + Math.random() * 0.4) * k, life: 0.6 + Math.random() * 0.3, ramp: DUST, a: 0.85, drag: 3.5, rise: -25, depth: 959 })
        return
      }
      const d = scene.add.image(x, y, 'gj:wave').setDepth(4).setScale(0.05).setTint(hex('#d8cfc0')).setAlpha(0.35)
      scene.tweens.add({ targets: d, scale: (s * 1.2) / 128, alpha: 0, duration: life * 2.2, ease: 'Cubic.out', onComplete: () => d.destroy() })
    }
    const trails = []
    // trail(снаряд, { colors, every }): дымный след, пока снаряд жив; вернёт функцию «остановить».
    function trail(obj, o) {
      if (!obj) return () => {}; const t = { obj, o: o || {}, lx: obj.x, ly: obj.y, acc: 0 }
      trails.push(t); return () => { const i = trails.indexOf(t); if (i >= 0) trails.splice(i, 1) }
    }
    function updateTrails() {
      for (let i = trails.length - 1; i >= 0; i--) {
        const t = trails[i], s = t.obj; if (!s.scene || s.active === false) { trails.splice(i, 1); continue }
        const d = Math.hypot(s.x - t.lx, s.y - t.ly), step = t.o.every || 10; t.acc += d
        while (t.acc >= step) { t.acc -= step; const k = 1 - t.acc / Math.max(d, 1e-6); H.burst(t.lx + (s.x - t.lx) * k, t.ly + (s.y - t.ly) * k, { kind: 'smoke', colors: t.o.colors || SMOKE, count: 1 }) }
        t.lx = s.x; t.ly = s.y
      }
    }
    // ---------- камера: толчок по направлению и наезд поверх её матрицы (как встроенная тряска) ----------
    function kickState() {
      const c = cam(); if (!c) return null
      if (!c.gjKick) {
        const k = c.gjKick = { x: 0, y: 0, vx: 0, vy: 0, z: 0, t: now() }; const pre = c.preRender
        if (typeof pre === 'function') c.preRender = function () {
          const r = pre.apply(this, arguments)
          const t = now(), dt = Math.min(0.05, Math.max(0, (t - k.t) / 1000)), h = dt / 2; k.t = t
          for (let i = 0; i < 2; i++) { k.vx = (k.vx - 260 * k.x * h) * Math.max(0, 1 - 17 * h); k.vy = (k.vy - 260 * k.y * h) * Math.max(0, 1 - 17 * h); k.x += k.vx * h; k.y += k.vy * h }
          k.z *= Math.exp(-9 * dt); const m = this.matrix
          if (m && Math.abs(k.x) + Math.abs(k.y) > 0.05) m.translate(k.x, k.y)
          if (m && k.z > 1e-4) { const ox = this.width * this.originX, oy = this.height * this.originY; m.translate(ox, oy); m.scale(1 + k.z, 1 + k.z); m.translate(-ox, -oy) }
          return r
        }
      }
      return c.gjKick
    }
    // kick(угол, сила): камера уходит по углу (сила 1 около 15 пикселей) и пружиной возвращается.
    function kick(angle, power) { const k = kickState(); if (!k || typeof angle !== 'number') return; const v = (power === undefined ? 0.4 : power) * 480; k.vx += Math.cos(angle) * v; k.vy += Math.sin(angle) * v }
    function zoom(z) { const k = kickState(); if (k) k.z = Math.min(0.12, k.z + (z === undefined ? 0.03 : z)) }
    // ---------- составные ----------
    // tankShot(танк, угол, { muzzle: {x, y}, barrel, length, bullet, size }): вспышка, дым, искры, отдача ствола
    // и корпуса, толчок камеры назад, гильза вбок, гарь у ствола, шлейф снаряда bullet.
    function tankShot(tank, angle, o) {
      o = o || {}; const a = rad(angle, (tank && tank.rotation) || 0), s = o.size || 1, len = o.length || (tank && tank.displayWidth ? tank.displayWidth * 0.6 : 30)
      const mx = o.muzzle ? o.muzzle.x : tank.x + Math.cos(a) * len, my = o.muzzle ? o.muzzle.y : tank.y + Math.sin(a) * len
      muzzle(mx, my, a, { size: s }); sparks(mx, my, a, { count: 7, cone: 0.35, speed: 600 })
      puff(mx, my, a, { size: s, count: 6 })
      puff(mx, my, a + Math.PI / 2, { size: 0.6 * s, count: 2, cone: 0.3 }); puff(mx, my, a - Math.PI / 2, { size: 0.6 * s, count: 2, cone: 0.3 })
      const barrel = o.barrel
      if (barrel && barrel.scene) { const bx = barrel.getData('gjBx') || barrel.scaleX; barrel.setData('gjBx', bx); barrel.scaleX = bx * 0.78; scene.tweens.add({ targets: barrel, scaleX: bx, duration: 220, ease: 'Back.out' }) }
      if (tank && tank.scene && o.knock !== false) { H.knock(tank, a + Math.PI, 8 * s); H.squash(tank, 0.06) }
      kick(a + Math.PI, 0.35 * s); H.shake(0.003 * s, 90)
      if (o.shell !== false) shell(tank.x, tank.y, a + Math.PI / 2, { size: 1.6 * s })
      if (o.mark !== false) stain(mx + Math.cos(a) * 14 * s, my + Math.sin(a) * 14 * s, 'scorch', { size: 0.4 * s, alpha: 0.35 })
      if (o.bullet) trail(o.bullet)
      H.sfx(o.sound || 'cannon', o, mx); return { x: mx, y: my, angle: a }
    }
    // hit(цель, угол снаряда, сила, { x, y, color, stain, stop, material }): стоп-кадр, белая вспышка, отброс,
    // искры назад, обломки вперёд, клякса на полу за целью, толчок камеры.
    function hit(target, angle, power, o) {
      o = o || {}; const a = rad(angle, 0), k = Math.min(2, power === undefined ? 1 : power)
      const x = o.x === undefined ? target.x : o.x, y = o.y === undefined ? target.y : o.y
      if (o.stop !== false) hitstop(o.stop || 40 + 25 * Math.min(1, k))
      const tc = target && target.tintTopLeft
      const c = o.color || (typeof tc === 'number' && tc !== 0xffffff ? '#' + tc.toString(16).padStart(6, '0') : p.danger)
      if (target && target.scene) { H.flash(target, 80 + 50 * k); H.squash(target, 0.12 + 0.06 * k); H.knock(target, a, 10 * k) }
      sparks(x, y, a + Math.PI, { count: Math.round(8 + 6 * k), cone: 1.1, speed: 420 })
      sparks(x, y, a, { count: 4, cone: 0.4, speed: 560, colors: ['#ffffff', c] })
      debris(x, y, { angle: a, count: Math.round(3 + 3 * k), colors: [c, '#ffffff'], size: 0.8, speed: 200 })
      if (o.stain !== false) stain(x + Math.cos(a) * 22, y + Math.sin(a) * 22, o.stain || 'paint', { color: c, size: 0.6 + 0.3 * k })
      kick(a, 0.15 * k); zoom(0.015 * k); H.shake(0.002 + 0.002 * k, 120)
      H.sfx(o.sound || (o.material ? 'hit_' + o.material : 'hit_metal'), o, x)
    }
    // explosion(x, y, размер, { colors, stop, sound }): стоп-кадр, белая вспышка, огненный шар (клубы от белого к
    // красному), тёмный дым, искры, обломки, кольцо волны, сверху гарь и вмятина на полу (сбоку пыль по земле),
    // толчок камеры от взрыва, тряска. Размер 1: шар около 80 точек в поперечнике, 2: босс, 3: предел.
    function explosion(x, y, size, o) {
      o = o || {}; const s = Math.max(0.3, Math.min(3, size === undefined ? 1 : size)), sd = sideOn(), up = sd ? 1 : 0.25, R = Math.random
      if (o.stop !== false) hitstop(o.stop || 45 + 35 * Math.min(1, s))
      glow(x, y, '#ffffff', 1.1 * s, 4.2 * s, 150, 1); glow(x, y, '#ffb347', 2.4 * s, 6.5 * s, 340, 0.55)
      // Огненный шар: внешние клубы (оранжевый в красный и тёмный) и над ними горячая середина (белый в жёлтый).
      for (let i = 0, n = Math.round(4 + 2 * s); i < n; i++) {
        const core = i % 3 === 0, a = R() * 6.283, v = (core ? 30 + R() * 60 : 70 + R() * 130) * s, d = R() * 10 * s
        cloud(x + Math.cos(a) * d, y + Math.sin(a) * d, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * s * up, s0: (core ? 0.25 : 0.35) * s, s1: (core ? 0.5 + R() * 0.3 : 0.8 + R() * 0.45) * s, life: core ? 0.24 + R() * 0.14 : 0.38 + R() * 0.22, ramp: core ? CORE : FIRE, drag: 6, rise: -90 * s * up, depth: core ? 963 : 962 })
      }
      for (let i = 0, n = Math.round(1 + s); i < n; i++) {
        const a = R() * 6.283, v = (40 + R() * 70) * s
        cloud(x + Math.cos(a) * 12 * s, y + Math.sin(a) * 12 * s, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 30 * s * up, s0: 0.4 * s, s1: (0.9 + R() * 0.5) * s, life: 0.75 + R() * 0.45, ramp: SOOT, a: 0.55, delay: 0.05 + R() * 0.08, drag: 2.5, rise: -60 * s * up, depth: 961 })
      }
      sparks(x, y, null, { count: Math.round(14 * s), speed: 560 * s, life: 0.45, fall: sd ? 900 : 0 })
      debris(x, y, { count: Math.round(7 * s), colors: o.colors, size: 1.1 * s, speed: 300 * s })
      shockwave(x, y, { size: 170 * s })
      stain(x, y, 'scorch', { size: 1.4 * s }); stain(x, y, 'dent', { size: 1.1 * s })
      const c = cam(), mx = c && c.midPoint ? c.midPoint.x : x, my = c && c.midPoint ? c.midPoint.y : y
      kick(mx === x && my === y ? Math.random() * 6.28 : Math.atan2(my - y, mx - x), 0.7 * s); zoom(0.035 * s)
      H.shake(0.007 * s, 280); H.sfx(o.sound || 'explode', o, x)
      if (o.sound !== false) H.sfx('debris', { snd: { delay: 0.12, vol: 0.7 } }, x)
    }
    // Кадр: время сцены, куски, искры, клубы, шлейфы, пол. Подписки сцены снимаются при её выключении.
    let last = 0
    function frame() {
      const t = now(), raw = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t
      const dt = raw * (T ? T.scale : 1)
      updatePieces(dt); updateSparks(dt); updateClouds(dt); updateTrails(); fadeFloor(raw)
    }
    const ev = scene.events
    if (ev && ev.on) {
      ev.on('preupdate', syncTime); ev.on('update', frame)
      ev.on('postupdate', flushFloor)
      ev.once('shutdown', () => { ev.off('preupdate', syncTime); ev.off('update', frame); ev.off('postupdate', flushFloor); if (froze && scene.physics && scene.physics.world) scene.physics.world.isPaused = false })
    }
    return { hitstop, slowmo, muzzle, puff, sparks, trail, shell, debris, shockwave, stain, floor: floorSetup, kick, zoom, tankShot, hit, explosion, frame, syncTime, side, sideOn, glow, cloud }
  }
  // ---------- числа урона: логика Golem.looks.damage (golem-kit.js), здесь пул текстов сцены ----------
  // Текст рисуется крупным шрифтом FS и уменьшается масштабом (толчок не мылит), белым с тёмной
  // обводкой, цвет вида оттенком (tint): смена цвета без перерисовки. Слово крита отдельным текстом над числом.
  const FS = 64
  function makeNumbers(scene, lk, hex) {
    const D = G.looks && G.looks.damage
    const limit = () => { try { return G.quality && G.quality.tier === 'low' ? 25 : 50 } catch (_) { return 50 } }
    const pool = D ? D.pool({ max: limit() }) : null
    const slots = [], ink = (lk.palette && lk.palette.ink) || '#1b1030'
    const Ph = root.Phaser, LINEAR = Ph && Ph.Textures && Ph.Textures.FilterMode ? Ph.Textures.FilterMode.LINEAR : null
    // Canvas-рендерер (нет WebGL): оттенка у текста там нет, цвет пишется в сам текст (с перерисовкой).
    const flat = !!(Ph && scene.sys && scene.sys.game && scene.sys.game.renderer && scene.sys.game.renderer.type === Ph.CANVAS)
    const paint = (t, c) => (flat ? t.setColor(c) : t.setTint(hex(c)))
    const style = (size) => ({ fontFamily: lk.font || 'sans-serif', fontSize: size + 'px', fontStyle: '900', color: '#ffffff', stroke: ink, strokeThickness: Math.round(size * 0.17), shadow: { offsetX: 0, offsetY: Math.round(size * 0.12), color: ink, blur: 0, fill: true, stroke: true } })
    function make1(size, name) {
      const t = scene.add.text(0, 0, '', style(size)).setOrigin(0.5).setDepth(991).setName(name).setVisible(false)
      // Уменьшенный текст гладкий и в пиксель-арте (там по умолчанию NEAREST).
      if (LINEAR !== null && t.texture && t.texture.setFilter) t.texture.setFilter(LINEAR)
      return t
    }
    function slot(i) {
      const s = slots[i]; if (s && s.num.scene) return s
      return (slots[i] = { num: make1(FS, 'gj:dmg'), word: make1(Math.round(FS * 0.62), 'gj:dmg-word'), shown: false })
    }
    // damage(спрайт или { x, y }, n, { crit, kind, color, key }): у спрайта число над верхом и слияние по нему.
    function damage(target, amount, o) {
      o = o || {}; if (!pool || !target) return null; pool.max = limit()
      const obj = typeof target.type === 'string' ? target : null; let at = target
      if (obj) { const h = obj.displayHeight || obj.height || 0; at = { x: obj.x, y: obj.y - h * (obj.originY === undefined ? 0.5 : obj.originY) - 4 } }
      if (typeof at.x !== 'number' || typeof at.y !== 'number') return null
      return pool.add(o.key !== undefined ? o.key : obj, at, amount, o)
    }
    function hide(s) { s.shown = false; s.num.setVisible(false); s.word.setVisible(false) }
    // Кадр сцены в реальном времени (числа живут и в стоп-кадре): пул двигается, тексты встают на места.
    let last = 0
    function frame() {
      const t = root.performance ? root.performance.now() : Date.now(), dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60
      last = t; pool.tick(dt)
      const c = scene.cameras && scene.cameras.main, H = (scene.scale && scene.scale.height) || 450
      const em = Math.max(16, Math.min(44, H * 0.055)) / ((c && c.zoom) || 1)
      for (const r of pool.list) {
        if (!r.on) { if (slots[r.i] && slots[r.i].shown) hide(slots[r.i]); continue }; const s = slot(r.i)
        // Крит поверх обычных чисел.
        if (r.fresh) { r.fresh = false; paint(s.num, r.color).setDepth(r.crit ? 992 : 991); paint(s.word.setText(r.word), D.colors.crit).setDepth(r.crit ? 992 : 991) }
        if (r.dirty) { r.dirty = false; s.num.setText(r.text) }
        if (!s.shown) { s.shown = true; s.num.setVisible(true) }
        const sc = (r.s * em) / FS, x = r.ax + r.x * em, y = r.ay - r.y * em
        s.num.setPosition(x, y).setScale(sc).setRotation(r.r).setAlpha(r.a); s.word.setVisible(!!r.word)
        if (r.word) { const d = FS * 0.86 * sc; s.word.setPosition(x + Math.sin(r.r) * d, y - Math.cos(r.r) * d).setScale(sc).setRotation(r.r).setAlpha(r.a) }
      }
    }
    const ev = scene.events
    if (pool && ev && ev.on) { ev.on('update', frame); ev.once('shutdown', () => ev.off('update', frame)) }
    return { damage }
  }
  function make(scene, L, opts) {
    const Ph = root.Phaser
    const lk = (L && L.look) || G.looks.get(opts.style, opts.setting)
    const p = lk.palette
    const hex = (c) => Ph.Display.Color.HexStringToColor(c).color
    const ADD = Ph.BlendModes.ADD
    textures(scene)
    const cam = () => scene.cameras.main
    const W = () => scene.scale.width, H = () => scene.scale.height
    // Мелкий холст (ретро 8/16/32 бит, 240–360 px в высоту): надписи и кольца меньше в долю высоты, не на полэкрана.
    const fit = () => Math.min(1, Math.max(0.3, H() / 600))
    // Звук с панорамой по месту на экране.
    function sfx(name, o, x) {
      const S = G.sound; if (!S || (o && o.sound === false)) return
      const opt = Object.assign({}, o && o.snd)
      if (x !== undefined) { const c = cam(); opt.pan = Math.max(-1, Math.min(1, (x - c.scrollX - c.width / 2) / (c.width / 2))) * 0.7 }
      if (S.has && S.has(name)) S.play(name, opt)
      else S.play(FALLBACK[name] || 'hit')
    }
    // Частицы: emitter на вид, цвет каждой из списка.
    const cur = { colors: [0xffffff] }
    const em = {}
    const FX = {
      spark: ['gj:spark', { speed: { min: 140, max: 360 }, lifespan: { min: 220, max: 420 }, scale: { start: 0.65, end: 0 }, rotate: { min: 0, max: 90 }, blendMode: ADD }],
      star: ['gj:spark', { speed: { min: 70, max: 220 }, gravityY: -140, lifespan: { min: 400, max: 750 }, scale: { start: 0.6, end: 0 }, blendMode: ADD }],
      dot: ['gj:dot', { speed: { min: 60, max: 220 }, gravityY: 500, lifespan: { min: 300, max: 550 }, scale: { start: 0.5, end: 0.1 } }],
      chip: ['gj:chip', { speed: { min: 120, max: 300 }, gravityY: 900, lifespan: { min: 400, max: 700 }, rotate: { start: 0, end: 360 }, scale: { start: 1, end: 0.6 } }],
      smoke: ['gj:dot', { speed: { min: 20, max: 70 }, lifespan: { min: 350, max: 600 }, scale: { start: 0.6, end: 1.6 }, alpha: { start: 0.6, end: 0 } }],
      confetti: ['gj:chip', { speed: { min: 160, max: 440 }, angle: { min: 220, max: 320 }, gravityY: 650, lifespan: { min: 900, max: 1600 }, rotate: { start: 0, end: 540 }, scale: { start: 1.3, end: 0.8 } }],
      bits: ['gj:chip', { speed: { min: 120, max: 300 }, angle: { min: 220, max: 320 }, gravityY: 650, lifespan: { min: 600, max: 1000 }, rotate: { start: 0, end: 540 }, scale: { start: 0.6, end: 0.35 } }], // мелкие бумажки (levelUp с confetti: n)
    }
    const get = (k) => {
      if (em[k] && em[k].scene) return em[k]; const [key, cfg] = FX[k]
      em[k] = scene.add.particles(0, 0, key, Object.assign({ emitting: false, tint: { onEmit: () => cur.colors[Math.floor(Math.random() * cur.colors.length)] } }, cfg))
      em[k].setDepth(960); return em[k]
    }
    function burst(x, y, o) { o = o || {}; cur.colors = [].concat(o.colors || o.color || '#ffffff').map(hex); get(o.kind || 'spark').explode(o.count || 14, x, y) }
    function ring(x, y, o) {
      o = o || {}; const r = scene.add.image(x, y, 'gj:ring').setDepth(955).setScale(0.1).setTint(hex(o.color || '#ffffff')).setBlendMode(ADD)
      scene.tweens.add({ targets: r, scale: (o.size || 90) * fit() / 64, alpha: 0, duration: o.life || 340, delay: o.delay || 0, ease: 'Quad.out', onComplete: () => r.destroy() })
    }
    const style = (o) => (L && L.textStyle ? L.textStyle(o) : { fontFamily: lk.font, fontSize: o.size + 'px', fontStyle: String(lk.weight || 900), color: o.color, stroke: p.ink, strokeThickness: Math.max(3, o.size * 0.18), shadow: { offsetX: 0, offsetY: Math.max(2, o.size * 0.08), color: p.ink, blur: 0, fill: true, stroke: true } })
    // Всплывающее число: выскакивает с перелётом и уплывает вверх.
    function text(x, y, s, o) {
      o = o || {}; const k = fit()
      const t = scene.add.text(x, y, String(s), style({ size: Math.max(8, Math.round((o.size || 28) * k)), color: o.color || p.gold })).setOrigin(0.5).setDepth(990).setScale(0.3)
      // Надпись целиком в кадре: у края экрана сдвигается внутрь.
      const c = cam(), half = (t.width || 0) / 2 + 8
      if (half * 2 < c.width) t.x = Math.max(c.scrollX + half, Math.min(c.scrollX + c.width - half, x))
      const live = (text.live = (text.live || []).filter((u) => u.scene)); for (let n = 0; n < 6 && live.some((u) => Math.abs(u.x - t.x) * 2 < u.width + t.width && Math.abs(u.y - t.y) * 2 < (u.height + t.height) * 0.9); n++) t.y -= t.height * 0.9; live.push(t) // не поверх живой надписи: выше
      scene.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.out' })
      scene.tweens.add({ targets: t, y: t.y - (o.rise || 60) * k, alpha: 0, delay: o.hold || 380, duration: o.life || 700, ease: 'Quad.in', onComplete: () => t.destroy() })
      return t
    }
    function shake(amount, ms) { cam().shake(ms || 160, amount === undefined ? 0.006 : amount) }
    // Цветные края экрана (урон, потеря) или вся заливка (edge: false).
    let vig = null
    // Слой шире экрана на запас тряски и под наезд камеры (zoom уменьшает слой с scrollFactor 0 к середине).
    function tint(color, amount, ms, edge) {
      if (!vig || !vig.scene) vig = scene.add.image(0, 0, 'gj:vig').setOrigin(0.5).setScrollFactor(0).setDepth(985)
      const c = cam(), z = Math.max(0.05, (c && c.zoom) || 1), pad = 48; vig.x = W() / 2; vig.y = H() / 2
      vig.setTexture(edge === false ? '__WHITE' : 'gj:vig').setDisplaySize(W() / z + pad * 2, H() / z + pad * 2).setTint(hex(color))
      scene.tweens.killTweensOf(vig); vig.setAlpha(Math.min(1, amount))
      scene.tweens.add({ targets: vig, alpha: 0, duration: ms || 420, ease: 'Quad.in' })
    }
    function flash(sprite, ms, color) {
      if (!sprite || !sprite.setTintFill || !sprite.scene) return; sprite.setTintFill(hex(color || '#ffffff'))
      scene.time.delayedCall(ms || 90, () => sprite.scene && sprite.clearTint())
    }
    function squash(sprite, a) {
      if (!sprite || !sprite.scene) return
      const bx = sprite.getData('gjSx') || sprite.scaleX, by = sprite.getData('gjSy') || sprite.scaleY
      sprite.setData('gjSx', bx); sprite.setData('gjSy', by)
      sprite.setScale(bx * (1 + (a || 0.2) * 0.6), by * (1 - (a || 0.2)))
      scene.tweens.add({ targets: sprite, scaleX: bx, scaleY: by, duration: 240, ease: 'Back.out' })
    }
    function hitmark(x, y, kill) {
      const g = scene.add.graphics({ x, y }).setDepth(995); const c = kill ? 0xff3b3b : 0xffffff
      g.lineStyle(kill ? 5 : 4, 0x000000, 0.55)
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.lineBetween(a * 15, b * 15, a * 7, b * 7)
      g.lineStyle(kill ? 3 : 2.5, c, 1)
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.lineBetween(a * 15, b * 15, a * 7, b * 7)
      g.setScale(0.6); scene.tweens.add({ targets: g, scale: 1.2, duration: 70, ease: 'Quad.out' })
      scene.tweens.add({ targets: g, alpha: 0, delay: 90, duration: kill ? 260 : 160, onComplete: () => g.destroy() })
    }
    // Появление: из точки с перелётом и белой вспышкой.
    function pop(sprite, o) {
      o = o || {}; if (!sprite || !sprite.scene) return; const bx = sprite.scaleX, by = sprite.scaleY
      sprite.setScale(0.01)
      scene.tweens.add({ targets: sprite, scaleX: bx, scaleY: by, duration: 320, delay: o.delay || 0, ease: 'Back.out', onStart: () => { flash(sprite, 120); if (o.dust !== false) burst(sprite.x, sprite.y + sprite.displayHeight * 0.4, { kind: 'smoke', color: '#ffffff', count: 4 }) } })
      if (o.sound !== false && !o.quiet) sfx('spawn', o, sprite.x)
      // Проявление из горящей каймы (look2d-post.js): только у одиночных появлений, не у толпы.
      const post = L && L.post
      if (post && post.dissolve && post.on && !o.quiet && o.dissolve !== false && typeof sprite.enableFilters === 'function') post.dissolve(sprite, { back: true, ms: 360, color: o.color || p.gold })
    }
    // Разлёт: прыжок прочь с вращением и исчезанием, потом destroy (тело Arcade выключается).
    function fling(sprite, fx, fy, o) {
      o = o || {}; if (!sprite || !sprite.scene) return
      if (sprite.body) { try { sprite.body.enable = false } catch (_) {} }
      const dx = sprite.x - fx || (Math.random() - 0.5), dir = dx < 0 ? -1 : 1, d = (o.dist || 90) * (0.7 + Math.random() * 0.6)
      scene.tweens.add({ targets: sprite, x: sprite.x + dir * d, duration: o.life || 650, ease: 'Quad.out' })
      scene.tweens.add({ targets: sprite, y: sprite.y - (o.up || 70), duration: (o.life || 650) * 0.4, ease: 'Quad.out', yoyo: true })
      scene.tweens.add({ targets: sprite, angle: dir * (360 + Math.random() * 360), alpha: 0, scaleX: sprite.scaleX * 0.4, scaleY: sprite.scaleY * 0.4, duration: o.life || 650, ease: 'Quad.in', onComplete: () => { if (o.remove !== false) sprite.destroy() } })
    }
    // Отброс без тела Arcade: сдвиг туда и обратно приращениями, поэтому частые толчки (автомат) складываются и
    // возвращают спрайт точно на место, а не уводят его (твин x: x + dx от сдвинутого места копил увод).
    function knock(sprite, ang, power) {
      if (!sprite || !sprite.scene || !power) return
      const dx = Math.cos(ang) * power, dy = Math.sin(ang) * power
      if (sprite.body && sprite.body.velocity && sprite.body.moves !== false) { sprite.body.velocity.x += dx * 8; sprite.body.velocity.y += dy * 8; return }
      const st = { k: 0 }; let was = 0
      const move = () => { const d = st.k - was; was = st.k; if (sprite.scene) { sprite.x += dx * d; sprite.y += dy * d } }
      scene.tweens.add({ targets: st, k: 1, duration: 70, yoyo: true, ease: 'Quad.out', onUpdate: move, onComplete: () => { st.k = 0; move() } })
    }
    // Выстрел из (x, y) под углом angle (радианы): язык пламени, трассер, отдача стрелка, звук; гильза назад-вверх
    // сбоку (side) или с { shell: true }, { shell: false } без неё.
    function shot(kind, x, y, angle, o) {
      o = o || {}; const Wp = WEAPONS[kind] || WEAPONS.pistol, laser = kind === 'laser'; const a = angle || 0
      if (Wp.flash) B.muzzle(x, y, a, { size: Wp.flash * 0.85, color: laser ? p.accent : '#ffc34d', life: 70, core: false })
      const n = Wp.pellets || 1, range = o.range || 700
      for (let i = 0; i < n; i++) {
        const aa = a + (n > 1 ? (Math.random() - 0.5) * 2 * Wp.spread : 0)
        let tx = x + Math.cos(aa) * range, ty = y + Math.sin(aa) * range
        if (o.to && n === 1) { tx = o.to.x; ty = o.to.y }
        const d = Math.hypot(tx - x, ty - y), ang = Math.atan2(ty - y, tx - x)
        if (Wp.beam) {
          const g = scene.add.graphics().setDepth(968).setBlendMode(ADD)
          g.lineStyle(Wp.w * 3, hex(p.accent), 0.4).lineBetween(x, y, tx, ty)
          g.lineStyle(Wp.w, 0xffffff, 1).lineBetween(x, y, tx, ty)
          scene.tweens.add({ targets: g, alpha: 0, duration: 150, onComplete: () => g.destroy() })
        } else {
          const s = scene.add.image(x, y, 'gj:streak').setDepth(968).setBlendMode(ADD).setTint(hex(Wp.color || '#fff0b8')).setRotation(ang).setOrigin(1, 0.5).setDisplaySize(Math.min(Wp.len || 90, d * 0.4), Wp.w * 2.2)
          scene.tweens.add({ targets: s, x: tx, y: ty, duration: (d / Wp.speed) * 1000, onComplete: () => s.destroy() })
        }
      }
      // Пороховой дым мушкета: белые клубы по стволу.
      if (Wp.smoke) B.puff(x, y, a, { count: 3, size: 0.5 * Wp.smoke, colors: ['#ffffff', '#f2efe8'] })
      const side = B.sideOn()
      if (!laser && Wp.flash && o.shell !== false && (o.shell || (side && (kind !== 'rifle' || Math.random() < 0.5)))) B.shell(x - Math.cos(a) * 12, y, side ? a + Math.PI : a + Math.PI / 2, { size: kind === 'shotgun' ? 1.3 : 0.9, color: kind === 'shotgun' ? '#d8473a' : '#e3b04b', speed: side ? 70 : 140, sound: kind !== 'rifle', stay: side ? 0.5 : 3 })
      if (o.by && o.by.scene) { knock(o.by, a + Math.PI, Wp.kick); squash(o.by, 0.08) }; shake(Wp.shake, 70)
      sfx(Wp.sound, o, x)
    }
    const MAT = {
      flesh: { kind: 'dot', colors: [p.danger, '#ffffff'], count: 12, mark: null, sound: 'hit_flesh' },
      metal: { kind: 'spark', colors: ['#fff6c0', '#ffd34d', '#ffffff'], count: 12, mark: '#2a2a30', sound: 'hit_metal', sparks: 6 },
      wood: { kind: 'chip', colors: [p.wood, '#e8c48a'], count: 10, mark: '#3b2414', sound: 'hit_wood' },
      stone: { kind: 'smoke', colors: ['#e2dccf', p.rock], count: 7, mark: '#1f1d22', sound: 'hit_stone', sparks: 3 },
      energy: { kind: 'spark', colors: [p.accent, '#ffffff'], count: 14, mark: null, sound: 'hit_metal' },
    }
    // Отметины на стене, ящике, камне: пул (не больше LIMIT.marks), бледные, сходят за 2,5 с — не копятся в чёрное пятно.
    const marks = []
    function mark(x, y, color, depth) {
      let d = marks.find((q) => !q.gjOn && q.scene)
      if (!d) { if (marks.length >= LIMIT.marks) d = marks.reduce((a, b) => (a.gjT0 < b.gjT0 ? a : b)); else { d = scene.add.image(x, y, 'gj:mark'); marks.push(d) } }
      scene.tweens.killTweensOf(d); d.gjOn = true; d.gjT0 = Date.now(); d.x = x; d.y = y
      d.setVisible(true).setDepth(depth || 5).setTint(hex(color)).setScale(0.45 + Math.random() * 0.25).setAlpha(0.6)
      scene.tweens.add({ targets: d, alpha: 0, delay: 1500, duration: 900, onComplete: () => { d.gjOn = false; d.setVisible(false) } })
    }
    // Попадание: частицы по материалу, белая искра-вспышка, у металла и камня искры назад (o.angle — угол пули),
    // отметина на предмете; у цели вспышка, сжатие, отбрасывание, отметка прицела.
    function impact(x, y, material, o) {
      o = o || {}; const m = MAT[material] || MAT.stone
      burst(x, y, { kind: m.kind, colors: o.color && material === 'flesh' ? [o.color, '#ffffff'] : m.colors, count: m.count })
      if (material === 'stone' || material === 'wood') burst(x, y, { kind: 'chip', colors: m.colors, count: 4 })
      B.cloud(x, y, { tex: 'gj:flash', s0: 0.3, s1: 0.6, life: 0.09, ramp: ['#ffffff'], add: true, drag: 0, depth: 976, flash: true })
      if (m.sparks) B.sparks(x, y, typeof o.angle === 'number' ? o.angle + Math.PI : null, { count: m.sparks, cone: 0.9, speed: 380, life: 0.22 })
      if (m.mark && !o.target && o.mark !== false) mark(x, y, m.mark, o.depth)
      if (o.target) {
        flash(o.target, 70); squash(o.target, 0.15)
        knock(o.target, o.angle !== undefined ? o.angle : Math.atan2(o.target.y - y, o.target.x - x), o.knock === undefined ? 10 : o.knock)
        if (o.mark !== false) hitmark(x, y)
      }
      sfx(m.sound, o, x); shown(o.target || { x, y }, o)
    }
    // Смерть врага: белая вспышка цели и свечение, белые клубы «пуф» в цвет врага, искры, куски, кольцо, отметка,
    // «+N», тряска, цель улетает с вращением. { stop: мс } стоп-кадр, { stain: 'paint' } клякса на полу (вид сверху).
    function kill(target, o) {
      o = o || {}; if (!target || !target.scene) return
      const x = target.x, y = target.y, c = o.color || p.danger, sd = B.sideOn()
      if (o.stop) B.hitstop(o.stop)
      flash(target, 160); B.glow(x, y, '#ffffff', 0.8, 3.4, 170, 0.9)
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, v = 70 + Math.random() * 90; B.cloud(x + Math.cos(a) * 6, y + Math.sin(a) * 6, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, s0: 0.25, s1: 0.65 + Math.random() * 0.3, life: 0.38 + Math.random() * 0.2, ramp: ['#ffffff', '#ffffff', c], a: 0.95, drag: 7, rise: sd ? -40 : 0, depth: 963 }) }
      B.sparks(x, y, null, { count: 4, speed: 420, life: 0.28, colors: [c, '#ffffff', p.gold] })
      burst(x, y, { kind: 'spark', colors: [c, '#ffffff', p.gold], count: 12 })
      B.debris(x, y, { count: 3, colors: [c, '#ffffff'], size: 1, speed: 240, stamp: false, stay: 0.7 })
      ring(x, y, { color: c, size: 130 }); if (o.mark !== false) hitmark(x, y, true)
      if (o.text) text(x, y - 20, o.text, { color: p.gold })
      if (o.stain) B.stain(x, y + (target.displayHeight || 0) * 0.25, o.stain === true ? 'paint' : o.stain, { color: c, size: 0.55 })
      shown(target, o); shake(o.shake === undefined ? 0.006 : o.shake, 140)
      // Растворение с горящим краем на лету (look2d-post.js, 03.12.2026); { dissolve: false } без него.
      const post = L && L.post
      if (post && post.dissolve && post.on && o.remove !== false && o.dissolve !== false && typeof target.enableFilters === 'function') post.dissolve(target, { ms: 420, keep: true, color: c })
      fling(target, o.fromX === undefined ? x - 1 : o.fromX, y, { remove: o.remove, dist: 60, up: 40, life: 450 })
      sfx('kill', o, x)
    }
    // Урон герою: красные края экрана (не вся заливка), тряска, цель белеет и мигает красным, красные искры.
    // { stop: мс } стоп-кадр, { from: угол удара } отброс.
    function hurt(amount, o) {
      o = o || {}; const n = amount || 1, t = o.target
      tint(o.color || '#ff1a1a', Math.min(0.62, 0.34 + n * 0.1), 420)
      shake(0.006 + Math.min(0.01, n * 0.002), 200); if (o.stop) B.hitstop(o.stop)
      if (t && t.scene) {
        flash(t, 60, '#ffffff')
        if (t.setTintFill) for (let i = 0; i < 2; i++) scene.time.delayedCall(80 + i * 140, () => { if (t.scene) { t.setTintFill(hex('#ff3636')); scene.time.delayedCall(65, () => t.scene && t.clearTint()) } })
        B.sparks(t.x, t.y, null, { count: 5, speed: 300, life: 0.25, colors: ['#ff4040', '#ffffff'] })
        if (typeof o.from === 'number') knock(t, o.from, 14)
      }
      sfx('hurt', o)
    }
    function gain(x, y, n, o) {
      o = o || {}; n = n || 1; const big = Math.log2(n + 1), color = o.color || '#69ff7e'
      text(x, y, o.text || '+' + n, { color, size: Math.round(30 + Math.min(26, big * 6)) })
      burst(x, y, { kind: 'star', colors: [color, '#ffffff', p.gold], count: 10 + Math.min(24, n * 2) })
      ring(x, y, { color, size: 90 + Math.min(110, big * 22) })
      ;[].concat(o.members || []).filter(Boolean).forEach((m, i) => (i < 40 ? pop(m, { delay: i * 30, quiet: true, dust: i < 8 }) : null))
      if (n >= 10) tint(color, 0.3, 380)
      shake(0.002 + Math.min(0.006, n * 0.0004), 120); sfx('gain', Object.assign({}, o, { snd: { n } }), x)
    }
    function lose(x, y, n, o) {
      o = o || {}; n = n || 1; const big = Math.log2(n + 1)
      text(x, y, o.text || '−' + n, { color: o.color || p.danger, size: Math.round(30 + Math.min(26, big * 6)) })
      burst(x, y, { kind: 'spark', colors: [p.danger, '#ffffff', '#3a2a3a'], count: 12 + Math.min(20, n * 2) })
      ring(x, y, { color: p.danger, size: 110 + Math.min(110, big * 22) })
      ;[].concat(o.members || []).filter(Boolean).forEach((m) => fling(m, x, y))
      tint(p.danger, Math.min(0.85, 0.4 + big * 0.08), 450); shake(0.008 + Math.min(0.01, big * 0.002), 260)
      sfx('loss', Object.assign({}, o, { snd: { n } }), x)
    }
    function beam(x, y, o) {
      o = o || {}; const h = o.h || H() * 0.8, b = scene.add.image(x, y, 'gj:beam').setOrigin(0.5, 1).setDepth(950).setBlendMode(ADD).setTint(hex(o.color || p.gold)).setDisplaySize(4, h)
      scene.tweens.add({ targets: b, displayWidth: o.w || 60, duration: 140, ease: 'Quad.out' })
      scene.tweens.add({ targets: b, alpha: 0, displayWidth: 6, delay: (o.life || 900) * 0.5, duration: (o.life || 900) * 0.5, onComplete: () => b.destroy() })
    }
    // Подбор: белая вспышка, звёзды, два кольца, луч вверх, надпись.
    function pickup(x, y, o) {
      o = o || {}; B.glow(x, y, '#ffffff', 0.6, 2.4, 160, 0.9)
      burst(x, y, { kind: 'star', colors: [o.color || p.gold, '#ffffff'], count: 12 })
      ring(x, y, { color: o.color || p.gold, size: 70 }); ring(x, y, { color: '#ffffff', size: 40, life: 220 })
      beam(x, y + 14, { color: o.color || p.gold, h: 90, w: 26, life: 380 })
      if (o.text) text(x, y - 10, o.text, { color: o.color || p.gold, size: 24 })
      sfx(o.name || 'coin', o, x)
    }
    function levelUp(x, y, o) {
      o = o || {}; const gold = o.color || p.gold; beam(x, y, { color: gold, w: 90, life: 1200 })
      ring(x, y, { color: gold, size: 220, life: 520 })
      ring(x, y, { color: '#ffffff', size: 150, life: 480, delay: 160 })
      if (o.confetti !== 0) burst(x, y, { kind: o.confetti ? 'bits' : 'confetti', colors: [p.accent, p.danger, gold, p.leaf, '#ffffff'], count: o.confetti || 44 }) // confetti: n мелких, 0 — без них
      burst(x, y, { kind: 'star', colors: [gold, '#ffffff'], count: 20 })
      if (o.target) { flash(o.target, 260, gold); squash(o.target, 0.3) }
      const lang = ((doc && doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2)
      text(x, y - 40, o.text || WORDS[lang] || WORDS.en, { color: gold, size: 42, hold: 900, life: 800 })
      tint(gold, 0.35, 500); shake(0.004, 200)
      const S = G.sound
      if (o.sound !== false && S && S.music && S.music.playing && S.music.cue) S.music.cue('level')
      else sfx('levelup', o)
    }
    function combo(n, x, y, o) {
      o = o || {}; text(x, y, o.text || 'x' + n, { color: o.color || ['#ffe45c', '#ffb02e', '#ff6b3d', '#ff3d8b', '#b25cff'][Math.min(4, Math.floor(n / 3))], size: Math.min(64, 28 + n * 3) })
      ring(x, y, { color: p.accent, size: 70 })
      sfx('combo', Object.assign({}, o, { snd: { step: Math.max(0, n - 1) } }), x)
    }
    // Стрельба и взрывы: стоп-кадр, замедление, следы на полу, обломки, гильзы, дым, волна, толчок камеры.
    const B = makeBoom(scene, { p, hex, ADD, sfx, burst, flash, squash, knock, shake, emitters: em, warp: (x, y, s) => { const post = L && L.post; if (post && post.shockwave) post.shockwave(x, y, { size: s * 1.4 }) } })
    const N = makeNumbers(scene, lk, hex)
    function shown(target, o) { if (o && o.damage != null) N.damage(target, o.damage, { crit: o.crit, kind: o.kind }) }
    return {
      gain, lose, pickup, levelUp, combo, pop, shot, impact, kill, hurt, hitmark, tint, burst, ring, text, shake, flash, squash, fling, beam, weapons: Object.keys(WEAPONS), materials: Object.keys(MAT),
      damage: N.damage,
      hitstop: B.hitstop, slowmo: B.slowmo, muzzle: B.muzzle, puff: B.puff, sparks: B.sparks, trail: B.trail, shell: B.shell, debris: B.debris,
      shockwave: B.shockwave, stain: B.stain, floor: B.floor, side: B.side, kick: B.kick, zoom: B.zoom, tankShot: B.tankShot, explosion: B.explosion, frame: B.frame,
      hit: (target, angle, power, o) => { B.hit(target, angle, power, o); shown(target, o) },
    }
  }
  // juice2d(scene или L из look2d, { style, setting }) → отклик сцены.
  function juice2d(a, opts) {
    const L = a && a.scene && a.palette ? a : null
    const scene = L ? L.scene : a
    if (!scene || !scene.add || !root.Phaser) throw new Error('juice2d: a Phaser scene is needed (this in create)')
    return make(scene, L, opts || {})
  }
  G.juice2d = function () { try { return juice2d.apply(null, arguments) } catch (e) { warn('', e); throw e } }
  // С look2d.js: L.juice появляется сам. look2d.js подключён после этого файла: оборачиваем, когда появится.
  function wrapLook2d() {
    const orig = G.look2d
    if (!orig || orig.gjWrapped) return !!orig
    const w = function (scene, o) { const L = orig.apply(this, arguments); if (!L.juice) { try { L.juice = make(L.scene || scene, L, {}) } catch (e) { warn('look2d', e) } } return L }
    Object.keys(orig).forEach((k) => { w[k] = orig[k] })
    w.gjWrapped = true
    G.look2d = w
    return true
  }
  if (!wrapLook2d() && doc) doc.addEventListener('DOMContentLoaded', wrapLook2d)
})(typeof window !== 'undefined' ? window : this)
