/*
 * golem-kit@1/rec.js: съёмочный режим набора, только для записи превью плиток Golem
 * (scripts/golem-record.mjs, docs/golem-plan.md «Съёмочный режим и превью: сделано»).
 * Не для игр и не в шпаргалке агента.
 *
 * golem-kit.js ставит этот файл сразу за собой, когда у адреса хвост #grec=<к/с>: часы страницы
 * уже виртуальные (кадр по команде __golemRec.step(), раздел «съёмочный режим» в golem-kit.js).
 * Здесь то, что нужно кадру ролика:
 *   - экраны набора (старт, меню, победа, проигрыш) закрываются сами, кнопка паузы спрятана,
 *     счёт (HUD) спрятан, если в хвосте нет hud=1;
 *   - бот игры (Golem.test.autoplay) запускается сам и снова после конца прохода (bot=0 нет);
 *   - CSS-анимации и переходы идут по тем же часам, что игра;
 *   - наложение ввода в такт боту: ov=keys | touch | mouse | buttons.
 *
 * Хвост: #grec=30&gseed=7&ov=keys&keys=wasd,space&hud=1&bot=0&skill=1&btn=jump,fire&hold=60
 *   keys: какие клавиши нарисовать (wasd, arrows, space, j, e); btn: кнопки справа у ov=buttons;
 *   hold: сколько кадров держать открытым (невидимым) экран победы или проигрыша, пока сцена
 *   празднует (конфетти, сундук), прежде чем закрыть его и начать заново; старт и меню сразу.
 * Стенд сам двигает «мышь» или «палец»: обычные pointer-события на окне, наложение их видит.
 */
;(function (root) {
  'use strict'
  const doc = root.document
  const R = root.__golemRec
  const G = root.Golem
  if (!doc || !R || !G || R.overlay) return

  const q = new URLSearchParams(String(root.location.hash || '').replace(/^#/, ''))
  const opt = {
    ov: q.get('ov') || '',
    hud: q.get('hud') === '1',
    bot: q.get('bot') !== '0',
    skill: Math.min(1, Math.max(0, q.get('skill') == null ? 1 : +q.get('skill') || 0)),
    keys: (q.get('keys') || 'wasd,space').split(',').filter(Boolean),
    btn: (q.get('btn') || 'jump').split(',').filter(Boolean),
    hold: Math.max(0, Math.min(600, Math.floor(+q.get('hold') || 0))),
  }
  R.params = opt

  const ACCENT = '#6dbb3c', INK = '#14181f'
  const ACTS = ['left', 'right', 'up', 'down', 'jump', 'fire', 'action']
  const HOLD = 5 // кадров подсветки после отпускания: нажатие бота в 2 кадра иначе не разглядеть

  // ---------- стиль ----------

  const css = [
    '.golem-pausebtn{display:none!important}',
    '.golem-screen{display:none!important}',
    opt.hud ? '' : '.golem-hud{display:none!important}',
    '.golem-touch{display:none!important}',
    'html,body,canvas{cursor:none!important}',
    '.grec{position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483000;pointer-events:none;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}',
    '.grec *{box-sizing:border-box}',
    '.grec-cap{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:22%;background:rgba(14,17,26,.58);border:2px solid rgba(255,255,255,.75);color:#fff;font-weight:800;box-shadow:0 .35em 0 rgba(0,0,0,.35);text-shadow:0 1px 2px rgba(0,0,0,.5)}',
    '.grec-cap.on{background:' + ACCENT + ';border-color:#eaffd9;color:' + INK + ';text-shadow:none;transform:translateY(.22em);box-shadow:0 .12em 0 rgba(0,0,0,.35),0 0 1.2em rgba(109,187,60,.75)}',
    '.grec-ring{position:absolute;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.25),inset 0 0 0 2px rgba(0,0,0,.15)}',
    '.grec-dot{position:absolute;border-radius:50%;background:rgba(255,255,255,.55);box-shadow:0 0 0 3px rgba(255,255,255,.85),0 2px 10px rgba(0,0,0,.35)}',
    '.grec-trail{position:absolute;border-radius:50%;background:#fff}',
    '.grec-base{position:absolute;border-radius:50%;background:rgba(14,17,26,.38);border:3px solid rgba(255,255,255,.7);box-shadow:0 4px 18px rgba(0,0,0,.3)}',
    '.grec-base.on{border-color:' + ACCENT + ';box-shadow:0 0 1.2em rgba(109,187,60,.6)}',
    '.grec-knob{position:absolute;border-radius:50%;background:rgba(255,255,255,.88);box-shadow:0 3px 10px rgba(0,0,0,.35)}',
    '.grec-btn{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(14,17,26,.42);border:3px solid rgba(255,255,255,.75);color:#fff;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.3)}',
    '.grec-btn.on{background:' + ACCENT + ';border-color:#eaffd9;color:' + INK + ';transform:scale(.9);box-shadow:0 0 1.2em rgba(109,187,60,.75)}',
    '.grec svg{position:absolute;overflow:visible}',
  ].join('')

  let layer = null
  function el(tag, cls, parent) {
    const e = doc.createElement(tag)
    if (cls) e.className = cls
    ;(parent || layer).appendChild(e)
    return e
  }
  function svg(markup, parent) {
    const box = el('div', '', parent)
    box.style.position = 'absolute'
    box.innerHTML = markup
    return box
  }
  const W = () => root.innerWidth || 800
  const H = () => root.innerHeight || 450
  const U = () => Math.min(W(), H()) / 100 // единица наложений: сотая короткой стороны
  const px = (v) => Math.round(v * 10) / 10 + 'px'
  function place(node, x, y, w, h) {
    const s = node.style
    s.left = px(x - w / 2); s.top = px(y - h / 2); s.width = px(w); s.height = px(h)
  }

  // ---------- ввод: что сейчас нажато и с каких кадров ----------

  const was = {}, glow = {}, pointer = { x: -1, y: -1, down: false, moved: 0, events: 0, seen: false }
  function inputFrame() {
    const now = {}, edge = {}
    for (const a of ACTS) {
      let d = false
      try { d = !!G.input.down(a) } catch (_) {}
      now[a] = d
      edge[a] = d && !was[a]
      was[a] = d
      glow[a] = d ? HOLD : Math.max(0, (glow[a] || 0) - 1)
    }
    let axis = { x: 0, y: 0 }
    try { axis = G.input.axis() || axis } catch (_) {}
    return { down: now, edge, lit: (a) => now[a] || glow[a] > 0, axis }
  }
  const onPointer = (e) => {
    if (!e || typeof e.clientX !== 'number') return
    if (pointer.seen && (Math.abs(e.clientX - pointer.x) > 0.5 || Math.abs(e.clientY - pointer.y) > 0.5)) pointer.moved++
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.seen = true
    if (e.type === 'pointerdown' || e.type === 'mousedown') { if (!pointer.down) pointer.events++; pointer.down = true }
    if (e.type === 'pointerup' || e.type === 'mouseup') pointer.down = false
  }
  ;['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup'].forEach((t) => root.addEventListener(t, onPointer, true))

  // ---------- наложения ----------

  // Клавиши: колпачки в левом нижнем углу; горят, пока действие нажато (и HOLD кадров после).
  function keysOverlay() {
    const wasd = opt.keys.indexOf('arrows') < 0
    const caps = []
    const add = (label, act, col, row, span) => caps.push({ label, act, col, row, span: span || 1 })
    if (wasd) { add('W', 'up', 1, 0); add('A', 'left', 0, 1); add('S', 'down', 1, 1); add('D', 'right', 2, 1) } else { add('↑', 'up', 1, 0); add('←', 'left', 0, 1); add('↓', 'down', 1, 1); add('→', 'right', 2, 1) }
    let row2 = 0
    if (opt.keys.indexOf('space') >= 0) { add('Space', 'jump', 0, 2, 3); row2 = 1 }
    if (opt.keys.indexOf('j') >= 0) add('J', 'fire', 3.3, row2 ? 2 : 1)
    if (opt.keys.indexOf('e') >= 0) add('E', 'action', 3.3, row2 ? 1 : 0)
    const nodes = caps.map((c) => { const n = el('div', 'grec-cap'); n.textContent = c.label; return n })
    return (inp) => {
      const u = U(), size = 10.5 * u, gap = 1.6 * u, x0 = 4 * u, rows = row2 ? 3 : 2
      const y0 = H() - 5 * u - rows * size - (rows - 1) * gap
      caps.forEach((c, i) => {
        const n = nodes[i], w = c.span * size + (c.span - 1) * gap
        const s = n.style
        s.left = px(x0 + c.col * (size + gap)); s.top = px(y0 + c.row * (size + gap)); s.width = px(w); s.height = px(size)
        s.fontSize = px(c.label.length > 1 && c.label !== '↑' ? size * 0.3 : size * 0.44)
        n.classList.toggle('on', inp.lit(c.act))
      })
    }
  }

  // Рука с вытянутым пальцем: кончик пальца в (0, 0) рисунка, рисунок 64 × 64 по 1 ед.
  const HAND = (() => {
    const shapes = '<rect x="-6" y="0" width="12" height="34" rx="6"/><rect x="-8" y="22" width="34" height="32" rx="11"/>' +
      '<circle cx="12" cy="26" r="6.5"/><circle cx="19.5" cy="28" r="6"/><ellipse cx="-8" cy="38" rx="5.5" ry="10" transform="rotate(-28 -8 38)"/>'
    return '<svg viewBox="-14 -2 44 60" width="100%" height="100%"><g fill="' + INK + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round">' + shapes + '</g>' +
      '<g fill="#fff">' + shapes + '</g><path d="M-2 6v10" stroke="#c9ced8" stroke-width="2" stroke-linecap="round"/></svg>'
  })()

  // Палец: касание (кольцо расходится), свайп (палец едет, за ним след) и перетаскивание (палец
  // идёт за pointer-событиями стенда, пока нажат). Касание бот делает кнопкой прыжка, удара или
  // настоящим pointerdown стенда; свайп: влево, вправо, вверх, вниз.
  function touchOverlay() {
    const hand = svg(HAND)
    const dot = el('div', 'grec-dot')
    const rings = [0, 1].map(() => el('div', 'grec-ring'))
    const trail = Array.from({ length: 7 }, () => el('div', 'grec-trail'))
    const g = { t: 99, kind: '', x: 0, y: 0, dx: 0, dy: 0, ring: 99, rx: 0, ry: 0, hist: [], events: 0, held: false }
    const DUR = { tap: 9, swipe: 11 }
    function start(kind, x, y, dx, dy) { Object.assign(g, { t: 0, kind, x, y, dx, dy, hist: [] }); if (kind === 'tap') { g.ring = 0; g.rx = x; g.ry = y } }
    return (inp) => {
      const u = U(), w = W(), h = H()
      const swipe = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
      if (pointer.events > g.events) { g.events = pointer.events; start('tap', pointer.x, pointer.y, 0, 0); g.held = true; g.drag = false } else if (g.held && pointer.down) {
        // Перетаскивание: палец прижат и идёт за указателем, след за ним.
        if (Math.hypot(pointer.x - g.x, pointer.y - g.y) > 0.5) g.drag = true
        g.t = Math.min(g.t, 2); g.x = pointer.x; g.y = pointer.y; g.dx = g.dy = 0
      } else {
        g.held = false
        for (const a in swipe) if (inp.edge[a]) start('swipe', w * 0.5 - swipe[a][0] * 9 * u, h * 0.66 - swipe[a][1] * 9 * u, swipe[a][0] * 18 * u, swipe[a][1] * 18 * u)
        if (inp.edge.jump || inp.edge.fire || inp.edge.action) start('tap', w * 0.62, h * 0.66, 0, 0)
      }
      g.t++; g.ring++
      const dur = DUR[g.kind] || 9
      const k = Math.min(1, g.t / dur)
      const ease = k * k * (3 - 2 * k)
      const fx = g.x + g.dx * ease, fy = g.y + g.dy * ease
      // Палец виден с запасом: подлетает, жмёт и уходит, а не моргает.
      const vis = g.kind ? Math.max(0, Math.min(1, (dur + 10 - g.t) / 6)) : 0
      const press = g.t <= dur
      const hs = 15 * u
      hand.style.left = px(fx - hs * 0.32); hand.style.top = px(fy - hs * 0.03 + (press ? 0 : 1.2 * u)); hand.style.width = px(hs); hand.style.height = px(hs * 60 / 44)
      hand.style.opacity = vis
      hand.style.transform = press ? 'scale(.94)' : 'scale(1)'
      hand.style.transformOrigin = '32% 3%'
      place(dot, fx, fy, 5.2 * u, 5.2 * u)
      dot.style.opacity = press ? vis : 0
      if ((g.kind === 'swipe' || (g.held && g.drag)) && press) g.hist.unshift([fx, fy]); else g.hist.shift()
      g.hist.length = Math.min(g.hist.length, trail.length)
      trail.forEach((n, i) => {
        const p = g.hist[i]
        if (!p) { n.style.opacity = 0; return }
        const r = (3.2 - i * 0.35) * u
        place(n, p[0], p[1], r, r)
        n.style.opacity = (0.55 - i * 0.07) * vis
      })
      rings.forEach((n, i) => {
        const t = g.ring - i * 4, kk = Math.min(1, Math.max(0, t / 14))
        const r = (5 + 9 * kk) * u
        place(n, g.rx, g.ry, r, r)
        n.style.opacity = t >= 0 && kk < 1 ? (1 - kk) * 0.9 : 0
      })
    }
  }

  // Курсор мыши: идёт за pointer-событиями стенда, при нажатии сжимается и даёт кольцо,
  // при перетаскивании тянет за собой след.
  function mouseOverlay() {
    const ARROW = '<svg viewBox="-2 -2 18 25" width="100%" height="100%"><path d="M0 0v18.5l4.6-4.3 3.1 7.1 3.1-1.3-3-7h6.4z" fill="#fff" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    const rings = [0, 1].map(() => el('div', 'grec-ring'))
    const trail = Array.from({ length: 8 }, () => el('div', 'grec-trail'))
    const cur = svg(ARROW)
    const m = { x: W() * 0.55, y: H() * 0.55, events: 0, ring: 99, rx: 0, ry: 0, hist: [] }
    return () => {
      const u = U()
      if (pointer.seen) { m.x += (pointer.x - m.x) * 0.55; m.y += (pointer.y - m.y) * 0.55 }
      if (pointer.events > m.events) { m.events = pointer.events; m.ring = 0; m.rx = pointer.x; m.ry = pointer.y }
      m.ring++
      const size = 8.5 * u
      cur.style.left = px(m.x - size * 0.11); cur.style.top = px(m.y - size * 0.08); cur.style.width = px(size); cur.style.height = px(size * 25 / 18)
      cur.style.transform = pointer.down ? 'scale(.86)' : ''
      cur.style.transformOrigin = '11% 8%'
      cur.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,.4))'
      if (pointer.down) m.hist.unshift([m.x, m.y]); else m.hist.shift()
      m.hist.length = Math.min(m.hist.length, trail.length)
      trail.forEach((n, i) => {
        const p = m.hist[i]
        if (!p || i === 0) { n.style.opacity = 0; return }
        const r = (2.6 - i * 0.22) * u
        place(n, p[0], p[1], r, r)
        n.style.opacity = 0.5 - i * 0.055
        n.style.background = ACCENT
      })
      rings.forEach((n, i) => {
        const t = m.ring - i * 4, kk = Math.min(1, Math.max(0, t / 12))
        const r = (2.5 + 7 * kk) * u
        place(n, m.rx, m.ry, r, r)
        n.style.opacity = t >= 0 && kk < 1 ? (1 - kk) * 0.95 : 0
        n.style.borderColor = ACCENT
      })
    }
  }

  // Кнопки на экране: джойстик слева (ручка идёт за осью ввода) и кнопки действий справа.
  function buttonsOverlay() {
    const LABEL = { jump: '▲', fire: '●', action: '★', left: '◀', right: '▶', up: '▲', down: '▼' }
    const base = el('div', 'grec-base'), knob = el('div', 'grec-knob', base)
    const btns = opt.btn.map((a) => { const n = el('div', 'grec-btn'); n.textContent = LABEL[a] || a; return { a, n } })
    const k = { x: 0, y: 0 }
    return (inp) => {
      const u = U(), w = W(), h = H()
      const R0 = 13 * u, cx = 6 * u + R0, cy = h - 6 * u - R0
      k.x += (inp.axis.x - k.x) * 0.5; k.y += (inp.axis.y - k.y) * 0.5
      place(base, cx, cy, R0 * 2, R0 * 2)
      const kr = R0 * 0.48
      knob.style.left = px(R0 - kr + k.x * R0 * 0.55); knob.style.top = px(R0 - kr + k.y * R0 * 0.55)
      knob.style.width = knob.style.height = px(kr * 2)
      base.classList.toggle('on', Math.hypot(inp.axis.x, inp.axis.y) > 0.2)
      btns.forEach((b, i) => {
        const r = 8.5 * u, col = i % 2, row = (i / 2) | 0
        place(b.n, w - 7 * u - r - col * (2 * r + 3 * u), h - 7 * u - r - row * (2 * r + 3 * u) - (col ? 4 * u : 0), r * 2, r * 2)
        b.n.style.fontSize = px(r * 0.8)
        b.n.classList.toggle('on', inp.lit(b.a))
      })
    }
  }

  const OVERLAYS = { keys: keysOverlay, touch: touchOverlay, mouse: mouseOverlay, buttons: buttonsOverlay }
  let draw = null

  // ---------- экраны, бот, CSS-анимации ----------

  let botRun = null, botRuns = 0, shown = null, shownAt = 0
  function screens(n) {
    const open = doc.querySelector && doc.querySelector('.golem-screen')
    if (open !== shown) { shown = open; shownAt = n }
    const end = open && open.classList && (open.classList.contains('golem-win') || open.classList.contains('golem-over'))
    if (open && (!end || n - shownAt >= opt.hold)) { try { G.screens.close() } catch (_) {} }
    return !!(doc.querySelector && doc.querySelector('.golem-screen'))
  }
  function bot() {
    const P = root.__golemProbe
    if (!opt.bot || botRun || !P || !P.hasAutoplay || typeof P.runAutoplay !== 'function') return
    botRuns++
    botRun = Promise.resolve(P.runAutoplay({ timeoutMs: 1e9, skill: opt.skill })).then((r) => { R.lastRun = r; botRun = null }, () => { botRun = null })
  }
  const born = new WeakMap()
  function animations(ms) {
    if (!doc.getAnimations) return
    for (const a of doc.getAnimations()) {
      try {
        if (!born.has(a)) born.set(a, ms)
        a.pause()
        a.currentTime = ms - born.get(a)
      } catch (_) {}
    }
  }

  function frame(n, ms) {
    if (!doc.body) return
    if (!layer) {
      const s = doc.createElement('style')
      s.textContent = css
      ;(doc.head || doc.documentElement).appendChild(s)
      layer = el('div', 'grec', doc.body)
      draw = OVERLAYS[opt.ov] ? OVERLAYS[opt.ov]() : null
    }
    const blocked = screens(n)
    if (!blocked) bot()
    const inp = inputFrame()
    if (draw) draw(inp)
    animations(ms)
  }
  R.overlay = opt.ov
  R.after(frame)
  Object.defineProperty(R, 'botRuns', { get: () => botRuns })
})(typeof window !== 'undefined' ? window : this)
