/*
 * pop.js: big moments of any game, loaded by golem-kit.js itself. Hand-drawn smoke behind a word, splashes on taps, a white flash,
 * a shake of the picture. It works over the page, so one file serves Phaser, three.js and plain screens.
 *   By itself: words of engines and of Golem.hud (level, wave, boss, "Go!") come with a puff of smoke and a bounce, win and game over
 *   get their own moment, buttons splash.
 *   Golem.pop.word('Combo x3!', { kind: 'good' | 'bad', sub, x, y, ms })   x, y in page pixels, the middle of the upper third without them
 *   Golem.pop.splash(x, y, { color, size })   Golem.pop.flash(0.6)   Golem.pop.shake('word' | 'hit' | 'win' | 'start' | { ms, amp, turn })
 *   Golem.pop.taps(true) splash on every tap of the game, Golem.pop.off() leaves the page alone.
 */
;(function (root) {
  'use strict'
  const G = root.Golem, doc = root.document
  if (!G || G.pop || !doc || !doc.createElement) return
  const FPS = 30, warn = (e) => { try { console.warn('[golem-kit] pop', e) } catch (_) {} }
  const still = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) } catch (_) { return false } }
  const hex = (n) => (typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : n)
  let on = true, everyTap = false

  /** Colours of the moment from the look of the game: a toon game puffs white, neon glows, a grim one smokes grey. */
  function look() {
    const lk = (G.looks && G.looks.last) || {}, p = lk.palette || {}, ui = lk.ui || 'round', a = hex(p.accent) || '#ffb020', ink = hex(p.ink) || '#1d2333'
    const S = { round: ['#ffffff', '#dfe6f5', ink], clean: ['#ffffff', '#e6eaf2', null], block: ['#ffffff', '#c9d2e6', ink], glow: [a, '#1a1238', null], grim: ['#4b4f52', '#23262a', null] }[ui] || ['#ffffff', '#dfe6f5', ink]
    if (lk.night && (ui === 'round' || ui === 'block') && G.looks.mix) { S[0] = G.looks.mix(ink, a, 0.3); S[1] = G.looks.mix(ink, a, 0.1); S[2] = a } // at night white puffs are too loud: dark ones with a bright edge
    return { ui, accent: a, danger: hex(p.danger) || '#e5484d', ink, smoke: S[0], shade: S[1], line: S[2], px: ui === 'block' ? 4 : 1, glow: ui === 'glow', font: lk.font || 'system-ui,sans-serif' }
  }
  function css() {
    if (doc.getElementById('gp-css')) return
    const s = doc.createElement('style')
    s.id = 'gp-css'
    s.textContent = '.gp-fx{position:absolute;pointer-events:none;z-index:-1}.gp-top{position:fixed;pointer-events:none;z-index:10400}'
      + '.gp-flash{position:fixed;inset:0;pointer-events:none;z-index:9280}'
      + '.gp-word{position:fixed;left:50%;top:32%;transform:translate(-50%,-50%);z-index:9320;pointer-events:none;text-align:center;font-weight:900;font-size:clamp(34px,7vw,72px);line-height:1.05;width:max-content;max-width:92vw}'
      + '.gp-word small{display:block;font-size:.4em;margin-top:.5em}'
      + '.gp-ban,.gp-ban *{-webkit-text-stroke:.13em var(--gp-ink);paint-order:stroke fill}.gp-ban small,.gp-ban span{-webkit-text-stroke-width:.17em}' // words of engines: an edge, or a light word is lost in light smoke
    doc.head.appendChild(s)
  }

  // ---------- drawn frames ----------
  // A canvas that plays a short drawing at 30 frames a second and leaves. draw(ctx, w, h, k): k goes 0..1.
  function play(cv, w, h, ms, L, draw) {
    const k = Math.min(2, root.devicePixelRatio || 1) / L.px, t0 = performance.now()
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k))
    cv.style.width = w + 'px'; cv.style.height = h + 'px'
    if (L.px > 1) cv.style.imageRendering = 'pixelated'
    const x = cv.getContext('2d')
    let last = -1
    const tick = () => {
      const t = performance.now() - t0, f = Math.floor((t / 1000) * FPS)
      if (t >= ms || !cv.isConnected) { cv.remove(); return }
      if (f !== last) { last = f; x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); try { draw(x, w, h, t / ms) } catch (e) { warn(e); cv.remove(); return } }
      root.requestAnimationFrame(tick)
    }
    tick()
    return cv
  }
  const out = (k) => 1 - Math.pow(1 - k, 3)
  const disc = (x, a, b, r) => { if (r > 0.3) { x.moveTo(a + r, b); x.arc(a, b, r, 0, 7) } }

  // Smoke: puffs swell round the word, then every puff is eaten from its own side, as in a drawn cartoon.
  function smokePlan(w, h) {
    const n = Math.max(9, Math.min(22, Math.round(w / 26))), list = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, far = 0.72 + Math.random() * 0.3
      list.push({ a, x: Math.cos(a) * far, y: Math.sin(a) * far, r: h * (0.2 + Math.random() * 0.13), wait: Math.random() * 0.12, eat: Math.random() * 6.3, out: 0.1 + Math.random() * 0.14 })
    }
    return list
  }
  function drawSmoke(x, w, h, k, list, L) {
    const cx = w / 2, cy = h / 2, at = []
    for (const p of list) {
      const q = Math.max(0, Math.min(1, (k - p.wait) / (1 - p.wait)))
      if (!q) continue
      const go = out(Math.min(1, q * 1.7)), r = p.r * (0.45 + 0.55 * go)
      at.push({ p, q, r, x: cx + p.x * (w / 2 - p.r) * (0.55 + 0.45 * go + p.out * q), y: cy + p.y * (h / 2 - p.r) * (0.5 + 0.5 * go + p.out * q) - q * h * 0.05 })
    }
    const all = (grow, dx, dy) => { x.beginPath(); for (const s of at) disc(x, s.x + (dx || 0), s.y + (dy || 0), s.r + grow); x.fill() }
    const core = () => { const c = Math.max(0, 1 - k * 2.4); if (c > 0) { x.beginPath(); x.ellipse(cx, cy, w * 0.36 * (0.6 + 0.4 * out(Math.min(1, k * 5))), h * 0.27 * c + h * 0.05, 0, 0, 7); x.fill() } }
    if (L.glow) { x.shadowColor = L.accent; x.shadowBlur = 16 }
    if (L.line) { x.fillStyle = L.line; all(3.5) }
    x.shadowBlur = 0
    x.fillStyle = L.shade; all(0); core()
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = L.smoke; all(-1, -2.5, -h * 0.045); core(); x.restore()
    // the bites
    x.globalCompositeOperation = 'destination-out'
    x.beginPath()
    for (const s of at) { const e = Math.max(0, (s.q - 0.3) / 0.7); if (e > 0) disc(x, s.x + Math.cos(s.p.eat) * s.r * (1 - e) * 1.15, s.y + Math.sin(s.p.eat) * s.r * (1 - e) * 1.15, (s.r + 5) * Math.pow(e, 0.8) * 1.06) }
    x.fill()
    x.globalCompositeOperation = 'source-over'
  }
  // The box of the letters themselves: a banner is often a strip as wide as the screen.
  function wordsBox(host) {
    const R = doc.createRange(), walk = doc.createTreeWalker(host, 4), b = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 }
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim()) continue
      R.selectNodeContents(n)
      const q = R.getBoundingClientRect()
      if (q.width) { b.left = Math.min(b.left, q.left); b.top = Math.min(b.top, q.top); b.right = Math.max(b.right, q.right); b.bottom = Math.max(b.bottom, q.bottom) }
    }
    return b.right > b.left ? { width: b.right - b.left, height: b.bottom - b.top } : host.getBoundingClientRect()
  }
  /** Smoke behind an element: the canvas goes inside it, under its text. behind: before it instead, for a card with a fill of its own. */
  function smoke(host, behind) {
    const L = look(), b = behind ? host.getBoundingClientRect() : wordsBox(host), w = Math.round(Math.min(root.innerWidth * 1.1, b.width * 1.16 + 110)), h = Math.round(Math.max(90, b.height * (behind ? 1.1 : 1.25) + 56))
    if (!b.width) return
    const cv = doc.createElement('canvas'), plan = smokePlan(w, h), st = root.getComputedStyle(host), W = Math.round(w * 1.3 + 12), H = Math.round(h * 1.4 + 12) // air round the cloud: puffs fly out and must not be cut
    cv.className = 'gp-fx'
    cv.setAttribute('aria-hidden', 'true')
    if (behind) {
      const o = behind.getBoundingClientRect()
      cv.style.zIndex = 0; cv.style.left = b.left - o.left + b.width / 2 - W / 2 + 'px'; cv.style.top = b.top - o.top + b.height / 2 - H / 2 + 'px'
      if (root.getComputedStyle(host).position === 'static') host.style.position = 'relative'
      host.before(cv)
      play(cv, W, H, 900, L, (x, a, c, k) => { x.translate((W - w) / 2, (H - h) / 2); drawSmoke(x, w, h, k, plan, L) })
      return
    }
    cv.style.left = 'calc(50% - ' + W / 2 + 'px)'; cv.style.top = 'calc(50% - ' + H / 2 + 'px)'
    if (st.position === 'static') host.style.position = 'relative'
    if (st.zIndex === 'auto') host.style.zIndex = 0 // its own layer, so the smoke stays right behind the text; 0 keeps the order it had
    host.appendChild(cv)
    play(cv, W, H, 760, L, (x, a, c, k) => { x.translate((W - w) / 2, (H - h) / 2); drawSmoke(x, w, h, k, plan, L) })
  }

  // Splash: drops fly out of the finger and dry up. The turn and the size differ every time.
  function splash(px, py, o) {
    if (!on || !doc.body) return
    css(); o = o || {}
    const L = look(), size = o.size || 44 + Math.random() * 56, S = Math.round(size * 2), cv = doc.createElement('canvas'), n = 6 + ((Math.random() * 4) | 0), turn = Math.random() * 6.3, col = o.color || L.accent
    const len = Array.from({ length: n }, () => 0.7 + Math.random() * 0.45)
    cv.className = 'gp-top'; cv.style.left = px - S / 2 + 'px'; cv.style.top = py - S / 2 + 'px'
    doc.body.appendChild(cv)
    play(cv, S, S, 340, L, (x, w, h, k) => {
      const e = out(k), R = size * 0.92
      const drops = (grow, c) => {
        x.fillStyle = c; x.beginPath()
        for (let i = 0; i < n; i++) {
          const a = turn + (i / n) * Math.PI * 2, d = R * len[i] * (0.28 + 0.62 * e), r = size * 0.1 * (1 - k * k) * len[i] + grow * (1 - k), tail = d - size * 0.36 * (1 - k)
          if (r <= grow) continue
          const hx = w / 2 + Math.cos(a) * d, hy = h / 2 + Math.sin(a) * d, tx = w / 2 + Math.cos(a) * tail, ty = h / 2 + Math.sin(a) * tail
          disc(x, hx, hy, r); x.moveTo(tx, ty); x.lineTo(hx - Math.cos(a + 1.57) * r, hy - Math.sin(a + 1.57) * r); x.lineTo(hx + Math.cos(a + 1.57) * r, hy + Math.sin(a + 1.57) * r)
        }
        x.fill()
      }
      if (L.glow) { x.shadowColor = col; x.shadowBlur = 10 }
      if (L.line) drops(2.5, L.line)
      drops(0, col)
    })
  }

  // ---------- the whole picture ----------
  function flash(power, color) {
    if (!on || still() || !doc.body) return
    css()
    const d = doc.createElement('div')
    d.className = 'gp-flash'; d.style.background = color || '#fff'
    doc.body.appendChild(d)
    const p = Math.max(0.05, Math.min(0.9, power == null ? 0.6 : power))
    if (!d.animate) return d.remove()
    d.animate([{ opacity: p }, { opacity: p * 0.55, offset: 0.25 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }).onfinish = () => d.remove()
  }
  const SHAKES = { word: { ms: 200, amp: 4, turn: 0.15 }, hit: { ms: 400, amp: 9, turn: 0.4 }, win: { ms: 600, amp: 12, turn: 0.5 }, start: { ms: 800, amp: 9, turn: 0.35 } }
  const stage = () => { let best = null, top = 0; doc.querySelectorAll('canvas').forEach((c) => { if (c.classList.contains('gp-fx') || c.classList.contains('gp-top')) return; const b = c.getBoundingClientRect(), s = b.width * b.height; if (s > top) { top = s; best = c } }); return top > root.innerWidth * root.innerHeight * 0.3 ? best : null }
  let calm = null
  /** The picture jumps and calms down evenly; it grows a little so no edge shows. Meanwhile everyone who measures the canvas
   *  (Phaser centring it, taps of the game) gets its box at rest. */
  function shake(o) {
    if (!on || still()) return
    const s = typeof o === 'object' && o ? Object.assign({}, SHAKES.hit, o) : SHAKES[o] || SHAKES.hit
    if (calm) calm()
    const c = stage(), t0 = performance.now()
    if (!c || !('translate' in c.style)) return
    const rest = c.getBoundingClientRect(), own = { translate: c.style.translate, rotate: c.style.rotate, scale: c.style.scale }, stop = () => { if (calm !== stop) return; calm = null; Object.assign(c.style, own); delete c.getBoundingClientRect; root.removeEventListener('resize', stop, true) }
    calm = stop
    c.getBoundingClientRect = () => rest
    root.addEventListener('resize', stop, true)
    const base = Math.min(root.innerWidth, root.innerHeight) / 720, A = s.amp * Math.max(0.6, base), step = () => {
      const k = (performance.now() - t0) / s.ms
      if (calm !== stop) return
      if (k >= 1 || !c.isConnected) return stop()
      const f = 1 - k, t = k * s.ms / 1000
      c.style.translate = (Math.sin(t * 71) * A * f).toFixed(2) + 'px ' + (Math.cos(t * 93) * A * f).toFixed(2) + 'px'
      c.style.rotate = (Math.sin(t * 57) * s.turn * f).toFixed(3) + 'deg'
      c.style.scale = (1 + (f * (A * 2.4 + 2)) / Math.min(root.innerWidth, root.innerHeight)).toFixed(4)
      root.requestAnimationFrame(step)
    }
    step()
  }
  const bounce = (e) => { if (e && e.animate && !still()) e.animate([{ scale: 0.3, rotate: '-4deg' }, { scale: 1.16, rotate: '2deg', offset: 0.55 }, { scale: 0.96, rotate: '0deg', offset: 0.78 }, { scale: 1, rotate: '0deg' }], { duration: 320, easing: 'ease-out' }) }

  /** A word of the game's own: drops in with smoke, stays for ms, leaves. */
  function word(text, o) {
    if (!doc.body) return
    css(); o = typeof o === 'string' ? { kind: o } : o || {}
    const L = look(), w = doc.createElement('div'), b = doc.createElement('b'), bad = o.kind === 'bad'
    doc.querySelectorAll('.gp-word').forEach((q) => q.remove())
    w.className = 'gp-word'; b.textContent = text; w.appendChild(b)
    b.style.cssText = 'display:block;color:' + (o.color || (bad ? L.danger : L.accent)) + ';-webkit-text-stroke:.14em ' + L.ink + ';paint-order:stroke fill;text-shadow:0 .07em 0 ' + L.ink
    if (o.sub) { const s = doc.createElement('small'); s.textContent = o.sub; s.style.cssText = 'color:#fff;-webkit-text-stroke:.16em ' + L.ink + ';paint-order:stroke fill'; w.appendChild(s) }
    w.style.fontFamily = L.font
    if (o.x != null) w.style.left = o.x + 'px'
    if (o.y != null) w.style.top = o.y + 'px'
    doc.body.appendChild(w)
    if (on) { try { smoke(w); bounce(b); shake('word') } catch (e) { warn(e) } }
    if (o.sound !== false && G.sound) G.sound.play(o.sound || (bad ? 'loss' : 'pop'))
    const ms = o.ms || 1100
    setTimeout(() => { if (!w.animate) return w.remove(); w.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.7 }], { duration: 160 }).onfinish = () => w.remove() }, ms)
    return w
  }

  // ---------- by itself ----------
  // Banners of engines have classes like sdh-ban, gtd-banner, gk-ban: one rule for all, nothing to call.
  const BANNER = /(?:^|\s)[a-z0-9]{2,5}-ban(?:ner)?(?=\s|$)/, known = new WeakMap()
  const seen = (b) => { const s = root.getComputedStyle(b); return s.display !== 'none' && (b.classList.contains('on') || s.opacity !== '0') && (b.classList.contains('on') || !hasOn(b)) }
  const hasOn = (b) => known.get(b) && known.get(b).on
  const textOf = (b) => (b.textContent || '').trim()
  function check(b) {
    const m = known.get(b)
    if (b.classList.contains('on')) m.on = true
    const show = on && seen(b) && textOf(b), was = m.text
    m.text = show ? textOf(b) : ''
    if (!show || was === m.text) return
    const fast = was && performance.now() - m.at < 600 // a running number is not a new word
    m.at = performance.now()
    if (fast || b.querySelector('.gp-fx')) return
    smoke(b); bounce(b.querySelector('b') || (b.children.length === 1 ? b.firstElementChild : null))
  }
  // A strip with a fill of its own (a chapter of a lesson, an answer card) is not a word over the game: left alone.
  const filled = (b) => { const s = root.getComputedStyle(b); return s.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) }
  function watch(b) {
    if (known.has(b)) return
    known.set(b, { text: '', on: false, at: -1e9 })
    if (filled(b)) return
    b.classList.add('gp-ban'); b.style.setProperty('--gp-ink', look().ink)
    let due = 0
    const mine = (n) => n.nodeType === 1 && n.classList.contains('gp-fx')
    const news = (list) => {
      if (list.every((m) => m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].length && [...m.addedNodes, ...m.removedNodes].every(mine))) return
      if (!due) due = root.requestAnimationFrame(() => { due = 0; try { check(b) } catch (e) { warn(e) } })
    }
    // Two watchers: styles of the banner itself, text at any depth. A bar moving inside it wakes nobody.
    new root.MutationObserver(news).observe(b, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    new root.MutationObserver(news).observe(b, { childList: true, subtree: true, characterData: true })
    check(b)
    if (!known.get(b).text) setTimeout(() => { if (b.isConnected) { try { check(b) } catch (e) { warn(e) } } }, 70) // it may come up from nothing by its own animation
  }
  function scan() { doc.querySelectorAll('[class*="-ban"]').forEach((b) => { if (BANNER.test(String(b.className))) watch(b) }) }
  let dim = null
  function screenOpened(box) {
    const win = box.classList.contains('golem-win'), title = box.querySelector('.golem-title'), card = box.querySelector('.golem-card')
    if (card) smoke(card, box)
    bounce(title)
    if (win) { flash(0.55); shake('win'); for (let i = 0; i < 4; i++) setTimeout(() => splash(root.innerWidth * (0.15 + Math.random() * 0.7), root.innerHeight * (0.12 + Math.random() * 0.3), { size: 90 + Math.random() * 60 }), 120 + i * 140) } else {
      shake('hit')
      const c = stage()
      if (c && !c.style.filter) { dim = c; c.style.transition = (c.style.transition ? c.style.transition + ',' : '') + 'filter .5s'; c.style.filter = 'saturate(.35) brightness(.75)' }
    }
  }
  function screenClosed() { if (dim) { dim.style.filter = ''; dim = null } }
  function pointer(e) {
    if (!on || e.button > 0) return
    const t = e.target && e.target.closest ? e.target.closest('button,.golem-btn,[role=button]') : null
    if ((t && !t.disabled) || (everyTap && !doc.querySelector('.golem-screen'))) splash(e.clientX, e.clientY, t ? { size: 40 + Math.random() * 24 } : null)
  }
  function start() {
    try {
      css(); scan()
      let late = 0
      new root.MutationObserver((list) => {
        for (const m of list) {
          for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList && /golem-(win|over)/.test(n.className) && on) setTimeout(() => { if (n.isConnected) { try { screenOpened(n) } catch (e) { warn(e) } } }, 30)
          for (const n of m.addedNodes) if (n.nodeType === 1 && BANNER.test(String(n.className))) watch(n)
          for (const n of m.removedNodes) if (n.nodeType === 1 && n.classList && n.classList.contains('golem-over')) screenClosed()
        }
        if (!late) late = setTimeout(() => { late = 0; scan() }, 250)
      }).observe(doc.body, { childList: true })
      root.addEventListener('pointerdown', pointer, { capture: true, passive: true })
    } catch (e) { warn(e) }
  }
  G.pop = { word, splash, flash, shake, smoke: (e) => { css(); if (e) smoke(e) }, taps: (v) => { everyTap = v !== false; return G.pop }, off: () => { on = false; screenClosed(); return G.pop }, get on() { return on }, _smoke: { plan: smokePlan, draw: drawSmoke } }
  if (!root.MutationObserver || !root.requestAnimationFrame) return
  if (doc.body) start(); else doc.addEventListener('DOMContentLoaded', start)
})(typeof window !== 'undefined' ? window : globalThis)
