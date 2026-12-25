/*
 * look2d-air.js: воздух 2D-сцены (задание 2D-1, 03.12.2026): погода, частицы фона, трава. Обычный скрипт, look2d.js ставит
 * его сам рядом с собой (Phaser 4); в Phaser 3.90 L.air ничего не делает (там прежние точки look2d { air }).
 *
 *   L.air.weather('rain' | 'snow' | 'leaves' | 'storm' | false, { power })   на весь кадр, идёт за камерой
 *   L.air.ambient('fireflies' | 'pollen' | 'dust' | 'sparkle' | 'bubbles' | 'embers', { count })   частицы фона
 *   L.air.ambient('steam' | 'smoke' | 'bubbles' | 'embers', { x, y })   из точки: пар над кастрюлей, пузыри в колбе
 *   L.air.grass(x, y, w, h, { density, color, tall })   полянка качающейся травы одним слоем видеокарты (SpriteGPULayer)
 *   L.air.stop('rain') или stop() всё
 *
 * Сами: тихие частицы фона по сеттингу (пыльца, искры, пыль, пузыри; ночью светлячки) у стилей не пиксельных
 * (у пиксельных свои точки по сетке в look2d.js); Golem.look2d(this, { weather: 'rain' }) погода с начала, { air: false }
 * или ?gair=0 без частиц. Наборы записаны числами: частота, скорость, жизнь, размер, прозрачность, цвет.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.air2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-air ' + where, e) } catch (_) {} }
  const qoff = (k) => { try { return new URLSearchParams(root.location.search).get(k) === '0' } catch (_) { return false } }
  const hexOf = (c) => (typeof c === 'number' ? c : parseInt(String(c || '#ffffff').replace('#', '').slice(0, 6), 16) || 0xffffff)

  // Частицы фона по сеттингу; ночью у природы светлячки.
  const AMBIENT = { nature: 'pollen', medieval: 'pollen', fantasy: 'sparkle', cyberpunk: 'dust', retro: 'dust', space: 'dust', underwater: 'bubbles', desert: 'dust', hell: 'embers' }
  // Наборы: tex картинка, every мс между выпусками, n штук за раз, life мс, speed [от, до], angle [от, до] градусы,
  // size [начало, конец], alpha [начало, конец] или values, color (имя палитры или #цвет), add свечение, spin вращение,
  // drift покачивание вбок, grav сила тяжести. Число на экран 960x600; меньше экран — реже.
  const SETS = {
    // Погода двумя слоями (04.12, Дима: «погоды нет совсем»): ближний поверх всего, дальний (far) за предметами, глубже.
    rain: { tex: 'streak', every: 6, n: 2, life: 760, speed: [980, 1180], angle: [101, 105], size: [0.9, 1.15], alpha: [0.7, 0.7], color: '#e4eeff', align: true },
    rainFar: { tex: 'streak', every: 7, n: 2, life: 900, speed: [640, 760], angle: [101, 104], size: [0.45, 0.6], alpha: [0.32, 0.32], color: '#cfdcf2', align: true, far: 1 },
    snow: { tex: 'flake', every: 42, n: 1, life: 11000, speed: [45, 85], angle: [78, 102], size: [0.3, 0.56], alpha: [1, 1], color: '#ffffff', drift: 18, spin: 0.3 },
    snowFar: { tex: 'soft', every: 40, n: 1, life: 14000, speed: [22, 40], angle: [82, 98], size: [0.12, 0.2], alpha: [0.75, 0.75], color: '#eef4ff', drift: 8, far: 1 },
    leaves: { tex: 'leaf', every: 190, n: 1, life: 9000, speed: [50, 95], angle: [50, 80], size: [0.85, 1.25], alpha: [1, 1], color: ['leaf', 'gold', 'danger', '#c8761e'], spin: 1, drift: 30 },
    pollen: { tex: 'soft', every: 260, n: 1, life: 9000, speed: [6, 16], angle: [0, 360], size: [0.1, 0.16], alpha: { values: [0, 0.75, 0.75, 0] }, color: 'gold', drift: 8, count: 26 },
    dust: { tex: 'soft', every: 240, n: 1, life: 10000, speed: [3, 10], angle: [0, 360], size: [0.07, 0.12], alpha: { values: [0, 0.4, 0.4, 0] }, color: '#ffffff', drift: 5, count: 34 },
    fireflies: { tex: 'glow', every: 380, n: 1, life: 7000, speed: [8, 22], angle: [0, 360], size: [0.28, 0.28], alpha: { values: [0, 1, 0.25, 1, 0.3, 1, 0] }, color: '#f4ff8a', add: 1, drift: 18, count: 18 },
    sparkle: { tex: 'star', every: 300, n: 1, life: 2600, speed: [4, 14], angle: [250, 290], size: [0.05, 0.3], alpha: { values: [0, 1, 0] }, color: 'accent', add: 1, spin: 0.5, count: 9 },
    bubbles: { tex: 'ring', every: 260, n: 1, life: 8000, speed: [26, 52], angle: [262, 278], size: [0.12, 0.3], alpha: [0.75, 0.75], color: '#e8ffff', drift: 12 },
    embers: { tex: 'glow', every: 160, n: 1, life: 2600, speed: [30, 70], angle: [250, 290], size: [0.2, 0.04], alpha: [1, 0], color: '#ffae42', add: 1, drift: 20 },
    steam: { tex: 'puff', every: 140, n: 1, life: 1600, speed: [26, 48], angle: [260, 280], size: [0.25, 1.1], alpha: [0.38, 0], color: '#ffffff', drift: 10 },
    smoke: { tex: 'puff', every: 180, n: 1, life: 2600, speed: [20, 40], angle: [255, 285], size: [0.3, 1.6], alpha: [0.45, 0], color: '#5a5560', drift: 14 },
  }
  const ROOM = { pollen: 1, dust: 1, fireflies: 1, sparkle: 1, bubbles: 1, embers: 1 }
  const WEATHERS = { rain: 1, snow: 1, leaves: 1, storm: 1 }

  function textures(scene, pix) {
    const T = scene.textures, put = (k, w, h, draw) => { const key = 'golem:air:' + k + (pix ? ':px' : ''); if (!T.exists(key)) { const c = doc.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); T.addCanvas(key, c) } return key }
    const soft = (x, w) => { if (pix) { x.fillStyle = '#fff'; x.fillRect(w / 4, w / 4, w / 2, w / 2); return } const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w) }
    return {
      soft: put('soft', 32, 32, (x, w) => soft(x, w)),
      glow: put('glow', 32, 32, (x, w) => { soft(x, w); if (!pix) { x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 3, 0, 7); x.fill() } }),
      // Капля: длинный штрих, к низу ярче (пиксельные стили: ровный столбик по сетке).
      streak: put('streak', 4, 44, (x) => { if (pix) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(1, 8, 2, 20); x.fillStyle = '#fff'; x.fillRect(1, 28, 2, 16); return } const g = x.createLinearGradient(0, 0, 0, 44); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(1, 0, 2, 44); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 30, 4, 14) }),
      // Снежинка: мягкий ком с ярким ядром (крупные хлопья ближнего слоя).
      flake: put('flake', 32, 32, (x, w) => { if (pix) { x.fillStyle = '#fff'; x.fillRect(10, 10, 12, 12); x.fillRect(6, 13, 20, 6); x.fillRect(13, 6, 6, 20); return } const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.95)'); g.addColorStop(0.7, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w) }),
      // Лист: заострённый с черешком и жилками, светлее с одного бока (перекрашивается цветом частицы).
      leaf: put('leaf', 28, 16, (x) => {
        if (pix) { x.fillStyle = '#fff'; x.fillRect(6, 4, 16, 8); x.fillRect(10, 2, 8, 12); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(4, 7, 20, 2); return }
        x.fillStyle = '#fff'; x.beginPath(); x.moveTo(4, 8); x.bezierCurveTo(9, 0, 19, 0, 26, 8); x.bezierCurveTo(19, 16, 9, 16, 4, 8); x.fill()
        x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.moveTo(4, 8); x.bezierCurveTo(9, 16, 19, 16, 26, 8); x.lineTo(4, 8); x.fill()
        x.strokeStyle = 'rgba(0,0,0,.32)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 9); x.lineTo(24, 8); for (const t of [9, 14, 19]) { x.moveTo(t, 8); x.lineTo(t + 3, 4); x.moveTo(t, 8); x.lineTo(t + 3, 12) } x.stroke()
      }),
      star: put('star', 32, 32, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 0); x.lineTo(19, 13); x.lineTo(32, 16); x.lineTo(19, 19); x.lineTo(16, 32); x.lineTo(13, 19); x.lineTo(0, 16); x.lineTo(13, 13); x.closePath(); x.fill() }),
      ring: put('ring', 32, 32, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(16, 16, 13, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(11, 11, 3.5, 0, 7); x.fill() }),
      puff: put('puff', 64, 64, (x) => { for (const [cx, cy, r] of [[32, 36, 20], [21, 28, 13], [43, 27, 14], [32, 20, 12]]) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r + 6); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) } }),
      ripple: put('ripple', 32, 16, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.ellipse(16, 8, 14, 6, 0, 0, 7); x.stroke() }),
    }
  }

  function attach(scene, L, opts) {
    opts = opts || {}
    const P = root.Phaser, lk = L.look || {}, pal = L.palette || {}, pix = lk.style2d === 'pixel' || !!lk.retro
    if (!P || !scene.add || !scene.add.particles) return null
    const phone = (G.quality && (G.quality.tier === 'mid' || G.quality.tier === 'low')) || !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches)
    const TX = textures(scene, pix), cam = () => scene.cameras.main
    const colorOf = (c) => [].concat(c).map((k) => hexOf(pal[k] || k))
    const live = {}
    // Зона выпуска: прямоугольник кадра (с запасом сверху и сбоку), каждый кадр идёт за камерой.
    const view = new P.Geom.Rectangle(0, 0, 10, 10)
    // Кадр камеры в мире. worldView до первого кадра пустой (0 x 0): тогда по размеру и прокрутке камеры, иначе погода
    // при старте сцены вся в углу и втрое реже (так её и не было видно на стенде, 04.12).
    const frame = () => {
      const c = cam(), v = c.worldView
      if (v.width > 1 && v.height > 1) return v
      const z = c.zoom || 1
      return { x: c.scrollX, y: c.scrollY, width: (c.width || scene.scale.width) / z, height: (c.height || scene.scale.height) / z }
    }
    // Погода и частицы фона живут в осях экрана (scrollFactor 0) и сдвигаются вслед за камерой на долю k, а вышедшие
    // за край переносятся на другой край (04.12): в игре с бегущей камерой (дорога сверху) снег в осях мира за секунду
    // уезжал вниз, и его почти не было видно. Брызги дождя на земле — в осях мира (view).
    const screen = new P.Geom.Rectangle(0, 0, 10, 10), flow = []
    let last = null
    function follow() {
      const v = frame(), c = cam(), z = c.zoom || 1, cw = c.width || scene.scale.width, ch = c.height || scene.scale.height
      view.setTo(v.x - v.width * 0.15, v.y - v.height * 0.2, v.width * 1.3, v.height * 1.3)
      // Видимая часть для scrollFactor 0 (масштаб камеры вокруг её середины).
      const sw = cw / z, sh = ch / z, sx = cw / 2 - sw / 2, sy = ch / 2 - sh / 2
      screen.setTo(sx - sw * 0.15, sy - sh * 0.2, sw * 1.3, sh * 1.3)
      const dx = last ? c.scrollX - last[0] : 0, dy = last ? c.scrollY - last[1] : 0
      last = [c.scrollX, c.scrollY]
      if (Math.abs(dx) > sw || Math.abs(dy) > sh) return // переход камеры скачком: не тащим частицы
      const x0 = screen.x, y0 = screen.y, W = screen.width, H = screen.height
      for (let i = flow.length - 1; i >= 0; i--) {
        const f = flow[i]
        if (!f.e.scene) { flow.splice(i, 1); continue }
        const mx = dx * f.k, my = dy * f.k
        f.e.forEachAlive((p) => {
          p.x -= mx; p.y -= my
          if (p.x < x0) p.x += W; else if (p.x > x0 + W) p.x -= W
          if (p.y < y0) p.y += H; else if (p.y > y0 + H) p.y -= H
        })
      }
    }
    follow()
    function emitter(kind, o, at) {
      const S = SETS[kind]
      if (!S) return null
      const v = frame(), area = Math.max(0.35, (v.width * v.height) / (960 * 600)), power = (o.power || 1) * (phone ? 0.55 : 1) * (at ? 1 : area)
      const every = Math.max(4, S.every / power), n = Math.max(1, Math.round(S.n))
      const cfg = {
        emitting: true, frequency: every, quantity: n, lifespan: S.life * (o.life || 1),
        speed: { min: S.speed[0], max: S.speed[1] }, angle: { min: S.angle[0], max: S.angle[1] },
        scale: S.size[0] === S.size[1] ? S.size[0] : { start: S.size[0], end: S.size[1] },
        alpha: Array.isArray(S.alpha) ? (S.alpha[0] === S.alpha[1] ? S.alpha[0] : { start: S.alpha[0], end: S.alpha[1] }) : S.alpha,
        tint: colorOf(o.color || S.color), blendMode: S.add ? P.BlendModes.ADD : P.BlendModes.NORMAL,
      }
      if (S.align) cfg.rotate = S.angle[0] - 90
      if (S.spin) cfg.rotate = { min: 0, max: 360 }
      if (S.drift) cfg.accelerationX = { min: -S.drift, max: S.drift }
      if (at) cfg.emitZone = { type: 'random', source: new P.Geom.Circle(0, 0, o.r || 8), quantity: 1 }
      else cfg.emitZone = { type: 'random', source: screen }
      // Частицы фона: число держим (count), иначе их сотни на долгой жизни.
      if (ROOM[kind] && !at) cfg.maxAliveParticles = Math.round((o.count || S.count || 24) * (phone ? 0.6 : 1))
      const e = scene.add.particles(at ? o.x : 0, at ? o.y : 0, TX[S.tex], cfg)
      e.setDepth(o.depth !== undefined ? o.depth : at ? 500 : S.far ? 3 : S.add || kind === 'pollen' || kind === 'dust' ? 840 : 850)
      if (S.spin && kind === 'sparkle') e.setDepth(845)
      // Вслед за камерой: частицы фона целиком (они в мире), погода наполовину (дальний слой меньше, глубже).
      if (!at) { e.setScrollFactor(0); flow.push({ e, k: ROOM[kind] ? 1 : S.far ? 0.35 : 0.55 }) }
      // Сразу полный кадр (не ждать, пока капли долетят сверху).
      if (!at && e.fastForward) { try { e.fastForward(Math.min(S.life, 6000), 50) } catch (_) {} }
      return e
    }
    // Брызги дождя по земле: колечки в случайных местах кадра.
    function splashes(o) {
      const e = scene.add.particles(0, 0, TX.ripple, { frequency: phone ? 45 : 18, quantity: 1, lifespan: 320, scale: { start: 0.25, end: 0.9 }, alpha: { start: 0.6, end: 0 }, tint: 0xe4eeff, emitZone: { type: 'random', source: view } })
      return e.setDepth(5)
    }
    // Пасмурно: кадр темнее и холоднее умножением (дождь), снег чуть голубее. Свой слой, не трогает время суток игры.
    const DIM = { rain: 0xb4bfd0, snow: 0xe6ecf6 }
    let shade = null
    function dim(kind) {
      const col = DIM[kind]
      if (!col) { if (shade) { const s = shade; shade = null; scene.tweens.add({ targets: s, alpha: 0, duration: 600, onComplete: () => s.destroy() }) } return }
      if (!shade) {
        const W = scene.scale.width, H = scene.scale.height
        shade = scene.add.rectangle(0, 0, W * 3, H * 3, col, 1).setOrigin(0.33, 0.33).setScrollFactor(0).setDepth(835).setBlendMode(P.BlendModes.MULTIPLY).setAlpha(0)
        shade.setData('noLight', true)
        scene.tweens.add({ targets: shade, alpha: 1, duration: 700 })
      } else shade.setFillStyle(col, 1)
    }
    let flashT = null
    function weather(kind, o) {
      o = o || {}
      for (const k of ['rain', 'snow', 'leaves', 'storm']) stop(k, true)
      if (kind !== 'rain' && kind !== 'snow') dim(null)
      if (!kind) { if (L.post && L.post.daytime && live._dim) { L.post.daytime('day'); live._dim = false } return null }
      if (!SETS[kind] && kind !== 'storm') { warn('weather', 'unknown ' + kind); return null }
      // Дальний слой (за предметами): у дождя и снега, кроме слабых устройств.
      const far = (k) => (!phone && SETS[k + 'Far'] ? emitter(k + 'Far', o) : null)
      try {
        if (kind === 'storm') {
          const e = emitter('rain', Object.assign({}, o, { power: (o.power || 1) * 1.8 }))
          live.storm = [e, splashes(o), far('rain')].filter(Boolean)
          if (L.post && L.post.daytime) { L.post.daytime('storm'); live._dim = true }
          // Молния: вспышка кадра раз в 5–11 с.
          const bolt = () => { flashT = scene.time.delayedCall(5000 + Math.random() * 6000, () => { if (!live.storm) return; try { cam().flash(140, 230, 235, 255) } catch (_) {} if (G.sound && G.sound.has && G.sound.has('thunder')) G.sound.play('thunder'); bolt() }) }
          bolt()
          return e
        }
        const e = emitter(kind, o)
        live[kind] = (kind === 'rain' ? [e, splashes(o), far('rain')] : kind === 'snow' ? [e, far('snow')] : [e]).filter(Boolean)
        if (o.dim !== false) dim(kind)
        return e
      } catch (err) { warn('weather ' + kind, err); return null }
    }
    function ambient(kind, o) {
      o = o || {}
      if (!SETS[kind]) { warn('ambient', 'unknown ' + kind); return null }
      try {
        const at = o.x !== undefined && o.y !== undefined
        const e = emitter(kind, o, at)
        if (!at) { stop(kind); live[kind] = [e] } else (live['@' + kind] = live['@' + kind] || []).push(e)
        return e
      } catch (err) { warn('ambient ' + kind, err); return null }
    }
    function stop(kind, keepDim) {
      if (!keepDim && (!kind || DIM[kind])) dim(null)
      const keys = kind ? [kind, '@' + kind] : Object.keys(live)
      for (const k of keys) { const l = live[k]; if (Array.isArray(l)) { for (const e of l) { try { e.stop(); scene.time.delayedCall(3000, () => e.destroy()) } catch (_) {} } delete live[k] } }
      if ((!kind || kind === 'storm') && flashT) { flashT.remove(false); flashT = null }
    }

    // Трава: пучки одним слоем видеокарты, каждый качается сам (поворот туда-обратно от корня), волна по x.
    function grass(x, y, w, h, o) {
      o = o || {}
      if (!P.GameObjects.SpriteGPULayer || !scene.add.spriteGPULayer) return null
      const key = 'golem:air:grass:' + (lk.style || '') + '-' + (lk.setting || '') + (o.color || '')
      const base = hexOf(o.color || pal.leaf || pal.ground || '#5aa040'), tall = o.tall || 1
      if (!scene.textures.exists(key)) {
        const c = doc.createElement('canvas'); c.width = 128; c.height = 32
        const x2 = c.getContext('2d'), col = (k) => { const r = (base >> 16) & 255, g = (base >> 8) & 255, b = base & 255; return 'rgb(' + Math.round(r * k) + ',' + Math.round(g * k) + ',' + Math.round(b * k) + ')' }
        for (let f = 0; f < 4; f++) {
          const ox = f * 32
          for (let i = 0; i < 5 + f; i++) {
            const bx = ox + 8 + Math.random() * 16, lean = (Math.random() - 0.5) * 10, hh = 14 + Math.random() * 16
            x2.fillStyle = col(0.7 + Math.random() * 0.5)
            x2.beginPath(); x2.moveTo(bx - 2, 32); x2.quadraticCurveTo(bx + lean * 0.3, 32 - hh * 0.6, bx + lean, 32 - hh); x2.quadraticCurveTo(bx + lean * 0.2 + 1, 32 - hh * 0.5, bx + 2, 32); x2.closePath(); x2.fill()
          }
          if (f === 3 && pal.gold) { x2.fillStyle = pal.gold; x2.beginPath(); x2.arc(ox + 16, 10, 3, 0, 7); x2.fill() }
        }
        const t = scene.textures.addCanvas(key, c)
        for (let f = 0; f < 4; f++) t.add('g' + f, 0, f * 32, 0, 32, 32)
      }
      const dens = (o.density || 0.0035) * (phone ? 0.5 : 1), count = Math.max(1, Math.min(phone ? 1500 : 6000, Math.round(w * h * dens)))
      try {
        const layer = scene.add.spriteGPULayer(key, count)
        for (let i = 0; i < count; i++) {
          const px = x + Math.random() * w, py = y + Math.random() * h, s = (0.6 + Math.random() * 0.6) * tall
          layer.addMember({
            x: px, y: py, frame: 'g' + Math.floor(Math.random() * 4), originX: 0.5, originY: 1, scaleX: s * (Math.random() < 0.5 ? -1 : 1), scaleY: s,
            rotation: { base: -0.08, amplitude: 0.16, duration: 1300 + Math.random() * 500, delay: -((px * 2.2) % 1600), ease: 'Sine.easeInOut', yoyo: true },
          })
        }
        layer.setDepth(o.depth !== undefined ? o.depth : -5)
        return layer
      } catch (e) { warn('grass', e); return null }
    }

    const tick = () => follow()
    scene.events.on('preupdate', tick)
    scene.events.once('shutdown', () => { scene.events.off('preupdate', tick); stop(); if (flashT) flashT.remove(false); shade = null })

    // Сами: погода из opts.weather, частицы фона по сеттингу (не пиксельные стили, у них свои точки).
    const off = opts.air === false || qoff('gair')
    if (!off) {
      // air: 'rain' | 'snow' | 'leaves' | 'storm' — это погода (так её передают движки, например дорога сверху).
      const wx = opts.weather || (WEATHERS[opts.air] ? opts.air : null)
      if (wx) weather(wx)
      const want = wx && !opts.weather ? null : typeof opts.air === 'string' ? opts.air : !pix ? (lk.night && (lk.setting === 'nature' || lk.setting === 'fantasy' || lk.setting === 'medieval') ? 'fireflies' : AMBIENT[lk.setting]) : null
      // Рендер Canvas не красит частицы (пыльца и листья вышли бы белыми): частицы фона сами только в WebGL.
      const rr = scene.sys && scene.sys.game && scene.sys.game.renderer, canvasR = !!(rr && rr.type === P.CANVAS)
      if (want && SETS[want] && (!canvasR || typeof opts.air === 'string')) ambient(want)
    }
    return { on: true, weather, ambient, grass, stop, sets: Object.keys(SETS) }
  }
  const OFF = { on: false, weather: () => null, ambient: () => null, grass: () => null, stop() {}, sets: [] }
  G.air2d = { attach, SETS, AMBIENT, OFF }
  try { if (G.look2d && G.look2d.__catchUp) G.look2d.__catchUp() } catch (_) {}
})(typeof window !== 'undefined' ? window : this)
