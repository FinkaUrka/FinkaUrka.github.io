/*
 * look2d-props.js: готовые 2D-картинки для своих игр агента (Дима 03.12.2026). Листы golem-sprites@1 (машины сверху,
 * постройки, предметы, люди и монстры с анимациями) раньше брали только движки жанров, а агент, который пишет игру
 * сам, рисовал машины и дома прямоугольниками («Угонщик», «Мастерская роботов»). Обычный скрипт, look2d.js ставит его
 * сам рядом с собой (Phaser 4, как look2d-flora.js и look2d-sprites.js); в Phaser 3.90 те же вызовы дают L.tex.
 *
 *   L.car('taxi', { color, len: 90, dir: 'up' })     ключ картинки машины сверху (нос по dir: right up down left)
 *   L.house('house_a', { h: 160 })                     ключ постройки (вид сверху в три четверти)
 *   L.item('chest' | 'lantern' | ..., { size, view })   ключ предмета (view 'side' или 'top')
 *   L.person(x, y, 'Human', { h: 64, view: 'side', anim: 'idle' })   спрайт с анимациями: p.act('walk'), p.face('w')
 *
 * Картинка сразу есть: пока лист грузится — заглушка в цветах мира, потом тот же ключ перерисовывается настоящей.
 * Стиль (обводка мульта и аниме, приглушённый реализм) — как у деревьев (Golem.flora2d.stylize).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.props2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-props ' + where, e) } catch (_) {} }
  const DIR = 'golem-sprites@1'
  const own = (() => { try { const s = doc && doc.currentScript && doc.currentScript.src; return s && /look2d-props\.js/.test(s) ? s : '' } catch (_) { return '' } })()
  let base = own ? own.replace(/golem-kit@1\/look2d-props\.js.*$/, DIR + '/') : 'lib/' + DIR + '/'
  const st = { manP: null, man: null, items: null, itemsP: null }
  const loadImg = (src) => new Promise((ok) => { const im = new root.Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src })
  const canvas = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

  function manifest() {
    if (st.manP) return st.manP
    st.manP = (async () => {
      try {
        let r = await root.fetch(base + 'manifest.json')
        if (!r.ok && base !== 'lib/' + DIR + '/') { base = 'lib/' + DIR + '/'; r = await root.fetch(base + 'manifest.json') }
        st.man = r.ok ? await r.json() : null
      } catch (_) { st.man = null }
      return st.man
    })()
    return st.manP
  }
  function loadItems() {
    if (st.itemsP) return st.itemsP
    st.itemsP = manifest().then(async (m) => {
      if (!m || !m.items) return null
      const col = await loadImg(base + m.items.file)
      st.items = col ? { col, info: m.items } : null
      return st.items
    })
    return st.itemsP
  }

  // Холст-текстура Phaser: сразу заглушка, потом paint по готовому листу (тот же ключ, все спрайты меняются сами).
  function canvasTex(scene, key, w, h, stub, later) {
    if (scene.textures.exists(key)) return key
    const t = scene.textures.createCanvas(key, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
    try { stub(t.context, t.width, t.height); t.refresh() } catch (e) { warn('stub ' + key, e) }
    Promise.resolve(later()).then((paint) => {
      if (!paint || !scene.sys || !scene.textures.exists(key)) return
      const c = canvas(t.width, t.height)
      paint(c.getContext('2d', { willReadFrequently: true }), c.width, c.height)
      t.context.clearRect(0, 0, t.width, t.height)
      t.context.drawImage(c, 0, 0)
      t.refresh()
    }).catch((e) => warn('paint ' + key, e))
    return key
  }
  // Обводка и цвет по стилю мира (как у деревьев).
  const styled = (L, c, o) => { try { if (G.flora2d && G.flora2d.stylize) G.flora2d.stylize(c, L.look, o || {}) } catch (e) { warn('stylize', e) } return c }
  const rgbOf = (hex) => { const s = String(hex || '#000').replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  // Перекраска кузова: точки, близкие к краске листа, в новый цвет с той же светлотой.
  function repaint(c, from, to) {
    const x = c.getContext('2d', { willReadFrequently: true }), img = x.getImageData(0, 0, c.width, c.height), d = img.data
    const A = rgbOf(from), B = rgbOf(to), la = (A[0] + A[1] + A[2]) / 3 || 1
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue
      const r = d[i], g = d[i + 1], b = d[i + 2], l = (r + g + b) / 3
      const cr = r - l, cg = g - l, cb = b - l, ar = A[0] - la, ag = A[1] - la, ab = A[2] - la
      const sim = (cr * ar + cg * ag + cb * ab) / ((Math.hypot(cr, cg, cb) * Math.hypot(ar, ag, ab)) || 1)
      if (sim < 0.86 || Math.hypot(cr, cg, cb) < 10) continue
      const k = l / la
      d[i] = Math.min(255, B[0] * k); d[i + 1] = Math.min(255, B[1] * k); d[i + 2] = Math.min(255, B[2] * k)
    }
    x.putImageData(img, 0, 0)
  }
  const ROT = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }

  // ---------- машины сверху ----------
  function car(L, kind, o) {
    o = o || {}
    const scene = L.scene, len = o.len || o.size || 90, dir = ROT[o.dir] === undefined ? 'right' : o.dir
    const side = dir === 'up' || dir === 'down'
    const fw = len * 1.12, fh = len * 0.6, w = side ? fh : fw, h = side ? fw : fh
    const key = 'golem-car:' + kind + ':' + (o.color || '') + ':' + Math.round(len) + ':' + dir + ':' + L.look.style + '-' + L.look.setting
    const turn = (x, paint) => { x.save(); x.translate(w / 2, h / 2); x.rotate(ROT[dir]); x.translate(-fw / 2, -fh / 2); paint(x); x.restore() }
    return canvasTex(scene, key, w, h, (x) => turn(x, (x2) => {
      const col = o.color || L.palette.accent, r = fh * 0.22
      x2.fillStyle = 'rgba(0,0,0,0.25)'; x2.beginPath(); x2.ellipse(fw / 2, fh * 0.58, fw * 0.46, fh * 0.42, 0, 0, 7); x2.fill()
      x2.fillStyle = col; x2.beginPath(); if (x2.roundRect) x2.roundRect(fw * 0.06, fh * 0.12, fw * 0.88, fh * 0.76, r); else x2.rect(fw * 0.06, fh * 0.12, fw * 0.88, fh * 0.76); x2.fill()
      x2.fillStyle = 'rgba(20,30,45,0.85)'; x2.fillRect(fw * 0.56, fh * 0.2, fw * 0.14, fh * 0.6); x2.fillRect(fw * 0.22, fh * 0.22, fw * 0.1, fh * 0.56)
    }), async () => {
      if (!G.flora2d) return null
      if (!(await G.flora2d.load('cars'))) return null
      const f = G.flora2d.car(kind) || G.flora2d.car('sedan')
      if (!f) return null
      return (x) => {
        const c = canvas(fw, fh), cx = c.getContext('2d', { willReadFrequently: true })
        cx.drawImage(f.img, f.sx, f.sy, f.sw, f.sh, 0, 0, fw, fh)
        if (o.color && f.it && f.it.paint) repaint(c, f.it.paint, o.color)
        styled(L, c, { thin: true })
        turn(x, (x2) => x2.drawImage(c, 0, 0))
      }
    })
  }

  // ---------- постройки ----------
  function house(L, name, o) {
    o = o || {}
    const scene = L.scene, hh = o.h || o.size || 160, man = st.man
    const box = man && man.town && man.town.items[name] ? man.town.items[name].box : [8, 2, 168, 221]
    const bw = box[2] - box[0], bh = box[3] - box[1], k = hh / bh, w = bw * k
    const key = 'golem-house:' + name + ':' + Math.round(hh) + ':' + L.look.style + '-' + L.look.setting
    return canvasTex(scene, key, w, hh, (x, W, H) => {
      const p = L.palette
      x.fillStyle = p.scenery || '#8a7a6a'; x.fillRect(W * 0.12, H * 0.35, W * 0.76, H * 0.6)
      x.fillStyle = p.danger || '#b5523b'; x.beginPath(); x.moveTo(W * 0.06, H * 0.38); x.lineTo(W * 0.5, H * 0.08); x.lineTo(W * 0.94, H * 0.38); x.fill()
      x.fillStyle = 'rgba(255,240,190,0.85)'; for (let i = 0; i < 3; i++) x.fillRect(W * (0.2 + i * 0.22), H * 0.5, W * 0.12, H * 0.12)
    }, async () => {
      if (!G.flora2d) return null
      if (!(await G.flora2d.load('town'))) return null
      const f = G.flora2d.town(name) || G.flora2d.town('house_a')
      if (!f) return null
      return (x, W, H) => { const c = canvas(W, H); c.getContext('2d').drawImage(f.img, f.sx, f.sy, f.sw, f.sh, 0, 0, W, H); styled(L, c); x.drawImage(c, 0, 0) }
    })
  }

  // ---------- предметы ----------
  function item(L, name, o) {
    o = o || {}
    const scene = L.scene, size = o.size || 48, view = o.view === 'top' ? 'top' : 'side'
    const key = 'golem-item:' + name + ':' + Math.round(size) + ':' + view + ':' + L.look.style + '-' + L.look.setting
    return canvasTex(scene, key, size, size, (x, W, H) => {
      x.fillStyle = L.palette.gold || L.palette.accent; x.beginPath(); x.arc(W / 2, H * 0.6, W * 0.3, 0, 7); x.fill()
    }, async () => {
      const it = await loadItems()
      const one = it && it.info.items[name]
      if (!one) return null
      const F = it.info.frame, row = Math.max(0, it.info.views.indexOf(view))
      return (x, W, H) => { const c = canvas(W, H); c.getContext('2d').drawImage(it.col, one.col * F[0], row * F[1], F[0], F[1], 0, 0, W, H); styled(L, c, { thin: true }); x.drawImage(c, 0, 0) }
    })
  }

  // ---------- люди и монстры с анимациями ----------
  // Лист на все стороны и анимации: строки — стороны листа, кадры — все анимации подряд. Ключи анимаций <ключ>:<сторона>:<анимация>.
  // Серый силуэт, пока грузится лист: вместо мишки с мечом (L.tex('hero')) человек не подменяется чужим героем.
  function stubTex(scene, enemy) {
    const key = 'golem:stub:' + (enemy ? 'e' : 'h')
    if (scene.textures.exists(key)) return key
    const c = scene.textures.createCanvas(key, 48, 64), x = c.getContext()
    x.fillStyle = enemy ? '#5b5f66' : '#6b7078'
    x.beginPath(); x.arc(24, 12, 9, 0, Math.PI * 2); x.fill()
    x.fillRect(12, 24, 24, 24); x.fillRect(14, 48, 8, 16); x.fillRect(26, 48, 8, 16)
    c.refresh()
    return key
  }
  function person(L, x, y, name, o) {
    o = o || {}
    const scene = L.scene, h = o.h || 64, S2 = G.sprites2d, M = (S2 && S2.MIRROR) || { sw: 'se', w: 'e', nw: 'ne' }
    const enemy = name !== 'Human' && name !== 'Ninja_2' && !(S2 && S2.PEOPLE && S2.PEOPLE.includes(name))
    const stub = stubTex(scene, enemy)
    const spr = scene.add.sprite(x, y, stub).setOrigin(0.5, 1)
    spr.setDisplaySize(h * 0.75, h)
    spr.golemPerson = true
    const want = { anim: o.anim || 'idle', view: o.view || 'side', key: null }
    const play = () => {
      if (!want.key) return
      const v = M[want.view] || want.view
      const k = want.key + ':' + v + ':' + want.anim
      spr.setFlipX(!!M[want.view] !== !!want.flip)
      if (scene.anims.exists(k)) spr.play(k, true)
    }
    // Живой и с тенью (задание 2D-1, 03.12.2026): дышит, поворачивается к цели, говорит облачком; тень силуэтом в общем
    // слое. { face: false } { shadow: false } без них, { eyes: 'head' } глаза на голове; p.say('Привет'), p.hop(), p.lookAt(obj).
    const later = (fn) => { if (scene.time && typeof scene.time.delayedCall === 'function') scene.time.delayedCall(0, fn); else fn() }
    later(() => {
      if (!spr.scene) return
      try {
        // Глаза поверх листа не рисуем (04.12: на снятых с 3D монстрах глаза находились не там и висели чёрточками
        // над головой); дыхание, поворот к цели и реплики остаются. { eyes: 'head' } или 'auto' — по просьбе.
        if (o.face !== false && L.face) spr.live = L.face(spr, { role: enemy ? 'enemy' : 'hero', sway: false, eyes: o.eyes || false, turn: (left) => { if (want.view === 'side' || want.view === 'e') spr.face(want.view, left) } })
        if (o.shadow !== false && L.post && L.post.shadow) L.post.shadow(spr, { cast: o.view !== 'top' })
      } catch (e) { warn('person life', e) }
    })
    spr.say = (text, ms) => { if (spr.live) spr.live.say(text, ms); return spr }
    spr.hop = (h) => { if (spr.live) spr.live.hop(h); return spr }
    spr.lookAt = (t) => { if (spr.live) spr.live.look(t); return spr }
    spr.act = (anim) => { want.anim = anim; play(); return spr }
    spr.face = (view, flip) => { want.view = view; want.flip = !!flip; play(); return spr }
    spr.ready = (async () => {
      if (!S2 || !(await S2.preload([name]))) return false
      if (!spr.scene) return false
      // Лист 128 точек (люди кодом) и только нужные стороны ({ views: ['s', 'e'] }): холст до 224 точек на кадр, мультяшный
      // вид считается уже в этом размере (ступени и обводка чёткие, не размытое увеличение); иначе до 128, как было.
      const info = S2._.img[name].info, fill = S2.fill(name), few = Array.isArray(o.views) && o.views.length <= 3
      const S = Math.min(few && info.frame[0] >= 128 ? 224 : 128, Math.max(24, Math.round(h / fill)))
      const views = few ? info.views.filter((v) => o.views.includes(v)) : info.views
      const key = 'golem-person:' + name + ':' + S + ':' + views.join('') + ':' + L.look.style + '-' + L.look.setting
      const anims = Object.entries(info.anims), cols = anims.reduce((n, [, a]) => n + a.frames, 0)
      if (!views.length) return false
      if (!scene.textures.exists(key)) {
        const W = cols * S, Hh = views.length * S
        const c = canvas(W, Hh), cx = c.getContext('2d', { willReadFrequently: true })
        // Рельеф нужен мультяшному виду и свету (на телефоне света нет — и рельефа не считаем).
        const kind = S2.celKind ? S2.celKind(L.look.style) : null, lit = !!(L.light && L.light.on)
        const nc = kind || lit ? canvas(W, Hh) : null, ncx = nc && nc.getContext('2d', { willReadFrequently: true })
        const f = canvas(S, S), fx = f.getContext('2d', { willReadFrequently: true })
        const cell = (i) => { let k = i; for (const [an, a] of anims) { if (k < a.frames) return [an, k]; k -= a.frames } return ['idle', 0] }
        views.forEach((v, r) => {
          for (let i = 0; i < cols; i++) {
            const [an, k] = cell(i)
            // Кромка кадра пустая: увеличение листа со сглаживанием захватывает точку соседнего кадра (ноги верхнего ряда
            // висели чёрточкой над головой, 04.12), а соседние кадры в текстуре Phaser не просвечивают.
            const e2 = Math.max(2, Math.round(S * 0.03)), edge = () => { fx.clearRect(0, 0, S, e2); fx.clearRect(0, S - e2, S, e2); fx.clearRect(0, 0, e2, S); fx.clearRect(S - e2, 0, e2, S) }
            fx.clearRect(0, 0, S, S); S2.draw(fx, name, v, an, k, { fw: S, fh: S, size: 1 }); edge(); cx.drawImage(f, i * S, r * S)
            if (ncx) { fx.clearRect(0, 0, S, S); S2.draw(fx, name, v, an, k, { fw: S, fh: S, size: 1, normal: true }); edge(); ncx.drawImage(f, i * S, r * S) }
          }
        })
        // Мультяшные стили (toon, anime): ступени света по рельефу, ярче цвет, обводка (look2d-sprites.js, 04.12.2026).
        let nd = ncx ? ncx.getImageData(0, 0, W, Hh) : null
        if (kind) { const img = cx.getImageData(0, 0, W, Hh); img.data.set(S2.celCore(img.data, nd.data, W, Hh, Math.min(S, 150), kind, L.palette && L.palette.ink)); cx.putImageData(img, 0, 0) }
        styled(L, c, kind ? { thin: true, outline: false } : { thin: true })
        // Обводка и ступени света идут по всему листу и заходят на кромку соседнего кадра: кромку чистим ещё раз.
        { const e2 = Math.max(2, Math.round(S * 0.03)); for (let r = 0; r < views.length; r++) for (let i = 0; i < cols; i++) { const x0 = i * S, y0 = r * S; cx.clearRect(x0, y0, S, e2); cx.clearRect(x0, y0 + S - e2, S, e2); cx.clearRect(x0, y0, e2, S); cx.clearRect(x0 + S - e2, y0, e2, S) } }
        const t = scene.textures.addCanvas(key, c)
        // Рельеф листа к свету look2d (лампа, факел, солнце дают объём): прозрачность как у цвета, обводка ровная.
        if (lit) try {
          const a = cx.getImageData(0, 0, W, Hh).data, d = nd.data
          for (let q = 0; q < d.length; q += 4) { if (d[q + 3] < 128) { d[q] = 128; d[q + 1] = 128; d[q + 2] = 255 } d[q + 3] = a[q + 3] }
          ncx.putImageData(nd, 0, 0); nd = null
          t.setDataSource(nc)
        } catch (e) { warn('person normal', e) }
        views.forEach((v, r) => { for (let i = 0; i < cols; i++) t.add(r * cols + i, 0, i * S, r * S, S, S) })
        views.forEach((v, r) => {
          let i = 0
          for (const [an, a] of anims) {
            const frames = []
            for (let k = 0; k < a.frames; k++, i++) frames.push({ key, frame: r * cols + i })
            const ak = key + ':' + v + ':' + an
            if (!scene.anims.exists(ak)) scene.anims.create({ key: ak, frames, frameRate: a.fps || 8, repeat: a.loop ? -1 : 0 })
          }
        })
      }
      const ay = info.anchor ? info.anchor[1] : 0.88
      spr.setTexture(key, 0).setOrigin(0.5, ay)
      // Кадр больше 128 точек не рисуем: рост h добираем увеличением (раньше фигура выходила ниже заказанной).
      spr.setScale(Math.max(1, h / fill / S))
      if (spr.body && spr.body.setSize) { const bw = S * 0.34, bh = S * fill * 0.9; spr.body.setSize(bw, bh); spr.body.setOffset((S - bw) / 2, S * ay - bh) }
      want.key = key
      play()
      return true
    })().catch((e) => { warn('person ' + name, e); return false })
    return spr
  }

  // Вызовы сцены: look2d зовёт attach из extrasOn (и снова, когда модуль пришёл позже сцены).
  function attach(scene, L) {
    manifest()
    L.car = (kind, o) => car(L, kind || 'sedan', o)
    L.house = (name, o) => house(L, name || 'house_a', o)
    L.item = (name, o) => item(L, name, o)
    L.person = (x, y, name, o) => person(L, x, y, name || 'Human', o)
    return true
  }
  G.props2d = { attach, _: st, get base() { return base } }
})(typeof window !== 'undefined' ? window : this)
