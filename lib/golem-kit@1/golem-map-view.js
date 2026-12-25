/*
 * golem-map-view.js: the windows of golem-map.js. The large map over the game (open, close, toggle), the map inside a window of
 * a Phaser game (pane) and the small one in a corner (mini). Drag, wheel, two fingers and taps work the same in all of them.
 */
(function (root) {
  'use strict'
  const G = (root.Golem = root.Golem || {})
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2
  const dprOf = () => Math.min(2, root.devicePixelRatio || 1)

  /** Where the window looks and what the fingers do. p: { w(), h(), min, max, view, onTap, redraw, cursor }. */
  function windowOf(M, p) {
    const { cols, rows } = M, v = Object.assign({ cx: cols / 2, cy: rows / 2, z: 30, hot: null }, p.view)
    const pts = new Map()
    let start = null, pinch = 0
    const middle = (c, half, n) => (half * 2 >= n ? n / 2 : clamp(c, half - 0.5, n - half + 0.5))
    function lim() {
      const hi = p.max || 80, lo = Math.min(hi, p.min || Math.max(3, Math.min(p.w() / cols, p.h() / rows)))
      v.z = clamp(v.z, lo, hi); v.cx = middle(v.cx, p.w() / 2 / v.z, cols); v.cy = middle(v.cy, p.h() / 2 / v.z, rows)
    }
    const cellAt = (x, y) => [v.cx + (x - p.w() / 2) / v.z, v.cy + (y - p.h() / 2) / v.z]
    const spot = (x, y) => [p.w() / 2 + (x - v.cx) * v.z, p.h() / 2 + (y - v.cy) * v.z]
    function placeAt(x, y) {
      let best = null, bd = Math.max(20, v.z * 0.7)
      for (const q of M.places) { if (!M.shown(q)) continue; const s = spot(q.x, q.y), d = Math.hypot(s[0] - x, s[1] - y); if (d < bd) { bd = d; best = q } }
      return best
    }
    function zoomAt(k, x, y) {
      const [a, b] = cellAt(x, y)
      v.z *= k; lim(); v.cx = a - (x - p.w() / 2) / v.z; v.cy = b - (y - p.h() / 2) / v.z; lim(); p.redraw()
    }
    const begin = (x, y, moved) => { start = { x, y, cx: v.cx, cy: v.cy, moved } }
    return {
      v, cellAt, placeAt, spot, zoomAt, lim,
      down(id, x, y) {
        pts.set(id, [x, y])
        if (pts.size === 1) { begin(x, y, false); return }
        const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (start) start.moved = true
      },
      move(id, x, y) {
        if (!pts.has(id)) {
          const q = placeAt(x, y), hot = q ? q.id : null
          if (hot !== v.hot) { v.hot = hot; p.redraw(); if (p.cursor) p.cursor(!!q) }
          return
        }
        pts.set(id, [x, y])
        if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && d > 0) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return }
        if (!start) return
        if (Math.hypot(x - start.x, y - start.y) > 8) start.moved = true
        if (start.moved) { v.cx = start.cx - (x - start.x) / v.z; v.cy = start.cy - (y - start.y) / v.z; lim(); p.redraw() }
      },
      up(id, x, y) {
        if (!pts.delete(id)) return
        if (pts.size) { begin(...[...pts.values()][0], true); return }
        const s = start
        start = null
        if (!s || s.moved || !p.onTap) return
        const [a, b] = cellAt(x, y)
        if (a >= 0 && b >= 0 && a < cols && b < rows) p.onTap({ x: Math.floor(a), y: Math.floor(b), place: placeAt(x, y) })
      },
      drop() { pts.clear(); start = null },
      center(x, y, z) { if (z) v.z = z; if (x != null) v.cx = x; if (y != null) v.cy = y; lim(); p.redraw() },
    }
  }

  /**
   * The map inside a Phaser scene, for a game with its own windows. { x, y, w, h: the place in the scene, res: texture px per
   * scene px (HD.k of look2d-sharp.js), z, min, max: px per cell, onTap({ x, y, place }), tint, key, active: () => false
   * while a window of the game covers the map }. The pane outlives a
   * redraw of the game's screen: show() puts its image again, hide() takes it away.
   */
  function pane(M, scene, p) {
    const res = p.res || 1, key = p.key || 'golem-map-pane', T = scene.textures, h0 = M.heroAt()
    if (T.exists(key)) T.remove(key)
    const tex = T.createCanvas(key, Math.round(p.w * res), Math.round(p.h * res)), c = tex.getContext()
    let img = null, dirty = true, first = true
    const touch = () => { dirty = true }, cursor = (on) => scene.input.setDefaultCursor(on ? 'pointer' : 'default')
    const win = windowOf(M, { w: () => p.w, h: () => p.h, min: p.min, max: p.max, onTap: p.onTap, redraw: touch, cursor,
      view: { z: p.z || 30, cx: p.cx != null ? p.cx : h0 ? h0.x : M.cols / 2, cy: p.cy != null ? p.cy : h0 ? h0.y : M.rows / 2 } })
    win.lim(); M.subs.add(touch)
    // from the pointer to the window: the camera may be zoomed (look2d-sharp.js) and is not asked for its old matrix
    const local = (q) => {
      const k = scene.cameras.main, ox = k.width * k.originX, oy = k.height * k.originY
      return [k.scrollX + (q.x - k.x - ox) / k.zoom + ox - p.x, k.scrollY + (q.y - k.y - oy) / k.zoom + oy - p.y]
    }
    const on = () => !!img && img.active && img.visible, free = () => on() && (!p.active || p.active())
    function step() {
      if (!on() || !dirty) return
      const full = M.draw(c, tex.width, tex.height, Object.assign({}, win.v, { z: win.v.z * res, unit: res, frame: p.frame, budget: first ? 180 : 10, tint: typeof p.tint === 'function' ? p.tint() : p.tint }))
      dirty = !full; first = false; tex.refresh()
    }
    const wheel = (q, over, dx, dy) => { if (!free()) return; const [x, y] = local(q); if (x >= 0 && y >= 0 && x < p.w && y < p.h) win.zoomAt(Math.exp(-dy * 0.0014), x, y) }
    const up = (q) => { if (img) win.up(q.id, ...local(q)) }
    const E = scene.events, I = scene.input
    E.on('update', step); I.on('wheel', wheel); I.on('pointerup', up); I.on('pointerupoutside', up)
    if (!I.pointer2) I.addPointer(1)
    const self = {
      window: win, key,
      show() {
        if (img && img.active) return img
        img = scene.add.image(p.x, p.y, key).setOrigin(0, 0).setScale(1 / res).setInteractive()
        img.setData('noLight', true) // the light of look2d keeps the relief of the first picture: an old name would stay on the map as a stamp
        img.on('pointerdown', (q) => win.down(q.id, ...local(q))); img.on('pointermove', (q) => win.move(q.id, ...local(q)))
        dirty = true; step()
        return img
      },
      hide() { win.drop(); win.v.hot = null; if (img && img.active) { img.destroy(); cursor(false) } img = null },
      center: win.center,
      redraw: touch,
      spot: (x, y) => { const s = win.spot(x, y); return [p.x + s[0], p.y + s[1]] },
      destroy() { self.hide(); M.subs.delete(touch); E.off('update', step); I.off('wheel', wheel); I.off('pointerup', up); I.off('pointerupoutside', up) },
    }
    E.once('shutdown', self.destroy)
    return self
  }

  function style() {
    if (document.getElementById('golem-map-css')) return
    const st = document.createElement('style'); st.id = 'golem-map-css'
    const safe = (s) => `max(10px,env(safe-area-inset-${s},0px))`
    st.textContent = `.gmap{position:fixed;inset:0;z-index:9600;display:flex;align-items:center;justify-content:center;background:rgba(6,5,9,.72);padding:${safe('top')} ${safe('right')} ${safe('bottom')} ${safe('left')};box-sizing:border-box;touch-action:none;user-select:none;-webkit-user-select:none}
.gmap-in{position:relative;width:min(1180px,100%);height:min(760px,100%);border-radius:6px;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.6)}
.gmap-in canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.gmap-t{position:absolute;left:50%;top:12px;transform:translateX(-50%);font-size:clamp(17px,2.4vw,24px);letter-spacing:.06em;white-space:nowrap;pointer-events:none;text-shadow:0 0 6px var(--h),0 0 6px var(--h),0 0 12px var(--h)}
.gmap button{position:absolute;right:14px;width:44px;height:44px;border-radius:8px;border:1px solid var(--i);background:var(--p);color:var(--i);font:600 22px/1 system-ui,sans-serif;cursor:pointer;padding:0}
.gmini{position:fixed;z-index:9290;pointer-events:none;filter:drop-shadow(0 2px 8px rgba(0,0,0,.45))}.gmini canvas{display:block;width:100%;height:100%}`
    document.head.appendChild(st)
  }

  /** The large map over the page. { title, onTap({ x, y, place }), onClose, z, min, max, live: redraw every frame (moving units) }. */
  function openBig(M, p, closed) {
    const L = M.look, hero = M.heroAt(), box = document.createElement('div'), inn = document.createElement('div'), cv = document.createElement('canvas'), c = cv.getContext('2d')
    box.className = 'gmap'; inn.className = 'gmap-in'; inn.appendChild(cv); box.appendChild(inn)
    box.style.setProperty('--i', L.dark ? L.label : L.ink); box.style.setProperty('--p', L.paper[0]); box.style.setProperty('--h', L.dark ? '#000' : L.paper[0])
    if (p.title) { const t = document.createElement('div'); t.className = 'gmap-t'; t.textContent = p.title; t.style.fontFamily = L.font; t.style.color = L.label; inn.appendChild(t) }
    document.body.appendChild(box)
    let dirty = true, first = true, raf = 0, w = 1, h = 1
    const touch = () => { dirty = true }
    const win = windowOf(M, { w: () => w, h: () => h, min: p.min, max: p.max, onTap: p.onTap, redraw: touch, cursor: (on) => { cv.style.cursor = on ? 'pointer' : 'grab' },
      view: Object.assign({ z: p.z || 34 }, hero ? { cx: hero.x, cy: hero.y } : null) })
    const size = () => { const r = inn.getBoundingClientRect(), d = dprOf(); w = Math.max(1, r.width); h = Math.max(1, r.height); cv.width = Math.round(w * d); cv.height = Math.round(h * d); win.lim(); touch() }
    const xy = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const button = (txt, top, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', label); b.style.top = top + 'px'; b.onclick = (e) => { e.stopPropagation(); fn() }; inn.appendChild(b) }
    button('×', 14, 'close', closed); button('+', 72, 'zoom in', () => win.zoomAt(1.35, w / 2, h / 2)); button('−', 122, 'zoom out', () => win.zoomAt(1 / 1.35, w / 2, h / 2))
    cv.addEventListener('pointerdown', (e) => { if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId) } catch (_) { /* the finger is already up */ } win.down(e.pointerId, ...xy(e)) })
    cv.addEventListener('pointermove', (e) => win.move(e.pointerId, ...xy(e)))
    cv.addEventListener('pointerup', (e) => win.up(e.pointerId, ...xy(e))); cv.addEventListener('pointercancel', () => win.drop())
    cv.addEventListener('wheel', (e) => { e.preventDefault(); win.zoomAt(Math.exp(-e.deltaY * 0.0014), ...xy(e)) }, { passive: false })
    box.addEventListener('pointerdown', (e) => { if (e.target === box) closed() })
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closed() } }
    M.subs.add(touch); root.addEventListener('resize', size); root.addEventListener('keydown', onKey, true)
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!dirty && !p.live) return
      const d = dprOf(); dirty = !M.draw(c, cv.width, cv.height, Object.assign({}, win.v, { z: win.v.z * d, unit: d, budget: first ? 180 : 10 })); first = false
    }
    size(); loop()
    return { window: win, close() { cancelAnimationFrame(raf); M.subs.delete(touch); root.removeEventListener('resize', size); root.removeEventListener('keydown', onKey, true); box.remove(); if (p.onClose) p.onClose() } }
  }

  function cornerPath(c, n, u, round) {
    const a = 3 * u, b = n - a, q = 10 * u
    c.beginPath()
    if (round) { c.arc(n / 2, n / 2, n / 2 - a, 0, TAU); return }
    c.moveTo(a + q, a); c.arcTo(b, a, b, b, q); c.arcTo(b, b, a, b, q); c.arcTo(a, b, a, a, q); c.arcTo(a, a, b, a, q); c.closePath()
  }

  /**
   * The small map. { at: 'tr' | 'tl' | 'br' | 'bl', size: px on the page (150), range: cells from the middle to the edge (12),
   * turn: the way ahead is up, shape: 'round' | 'square', view: the cone of sight (on with turn), under: px from the edge, margin,
   * units: () => [{ x, y, side: 'foe' | 'ally' | 'neutral', a, fade, boss }], zone: () => ({ x, y, r }), el: a parent, fps: 30 }.
   */
  function mini(M, o) {
    const p = Object.assign({ at: 'tr', size: 150, range: 12, shape: 'round', margin: 14, fps: 30, northText: 'N' }, o), L = M.look
    const box = document.createElement('div'), cv = document.createElement('canvas'), c = cv.getContext('2d'), round = p.shape !== 'square'
    const side = p.at.includes('l') ? 'left' : 'right', edge = p.at.includes('b') ? 'bottom' : 'top', rimCol = p.color || (L.dark ? 'rgba(226,236,250,.75)' : L.ink)
    let raf = 0, last = 0, range = p.range
    style(); box.className = 'gmini'; box.appendChild(cv)
    if (p.el) { box.style.position = 'absolute'; p.el.appendChild(box) } else document.body.appendChild(box)
    function fit() {
      const s = Math.round(Math.min(p.size, Math.min(root.innerWidth, root.innerHeight) * 0.3)), n = Math.round(s * dprOf())
      box.style.width = box.style.height = s + 'px'
      box.style[side] = `calc(${p.margin}px + env(safe-area-inset-${side},0px))`; box.style[edge] = `calc(${p.under != null ? p.under : p.margin}px + env(safe-area-inset-${edge},0px))`
      if (cv.width !== n) cv.width = cv.height = n
    }
    function north(n, u, rot) {
      const a = rot - Math.PI / 2, q = (n / 2 - 3 * u) / (round ? 1 : Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) - 8 * u, x = n / 2 + Math.cos(a) * q, y = n / 2 + Math.sin(a) * q
      c.font = `800 ${Math.round(12 * u)}px system-ui,"Segoe UI",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
      c.lineWidth = 3 * u; c.strokeStyle = 'rgba(6,9,14,.85)'; c.strokeText(p.northText, x, y); c.fillStyle = '#ffffff'; c.fillText(p.northText, x, y)
    }
    function frame(now) {
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / p.fps - 2 || box.style.display === 'none') return
      last = now
      const n = cv.width, u = n / 150, hero = M.heroAt(), turn = p.turn && hero && hero.a != null, rot = turn ? -Math.PI / 2 - hero.a : 0
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n); c.save(); cornerPath(c, n, u, round); c.clip()
      M.draw(c, n, n, { cx: hero ? hero.x : M.cols / 2, cy: hero ? hero.y : M.rows / 2, z: (n / 2 - 3 * u) / range, rot, small: true, round, unit: u, units: p.units, zone: typeof p.zone === 'function' ? p.zone() : p.zone,
        view: p.view != null ? p.view : !!p.turn, reach: range * 0.75, budget: 4, tint: p.tint })
      c.restore(); cornerPath(c, n, u, round)
      c.lineWidth = 3.4 * u; c.strokeStyle = 'rgba(6,9,14,.75)'; c.stroke(); c.lineWidth = 1.5 * u; c.strokeStyle = rimCol; c.stroke()
      // with a turning map the north on the rim is the only fixed thing
      if (turn && p.north !== false) north(n, u, rot)
    }
    fit(); root.addEventListener('resize', fit); raf = requestAnimationFrame(frame)
    return { el: box, canvas: cv, range(r) { range = r }, show() { box.style.display = '' }, hide() { box.style.display = 'none' }, remove() { cancelAnimationFrame(raf); root.removeEventListener('resize', fit); box.remove() } }
  }

  // golem-map.js calls it for every new map
  G.mapView = function (M) {
    let big = null
    M.pane = (scene, p) => pane(M, scene, p)
    M.mini = (p) => mini(M, p)
    M.close = () => { if (big) { const b = big; big = null; b.close() } return M }
    M.open = (p) => { if (!big) { style(); big = openBig(M, p || {}, M.close) } return M }
    M.toggle = (p) => (big ? M.close() : M.open(p))
    M.opened = () => !!big
  }
})(typeof window !== 'undefined' ? window : globalThis)
