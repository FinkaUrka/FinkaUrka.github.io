/*
 * look2d-iso-room.js: a room (or a yard, a cave, a deck) seen by ANY camera. One plan is the only source: a small 3D scene of a
 * floor, walls and boxes of the things, and a camera. The room is drawn by code from it at once, a picture ordered by the same plan
 * (generate_image view 'room') lies exactly on it, and the places to tap are counted, so nobody looks for coordinates on a picture.
 * A plain script after golem-kit.js, phaser.min.js and look2d-iso.js, adds Golem.iso2d.room.
 *
 *   const SMITHY = { cells: [7, 6], wall: 2.6, view: 'iso', items: [
 *     { id: 'forge', name: 'stone forge with a hood', x: 3.5, y: 0, w: 2.4, h: 1.4, tall: 2.4, glow: 0xff7a2a },
 *     { id: 'anvil', name: 'anvil on a stump', label: 'Anvil', x: 3, y: 2.8, w: 1.2, h: 1, tall: 1, onTap: () => openSmith() },
 *     { id: 'rack', name: 'rack with swords', x: 0, y: 0.9, w: 0.35, h: 2.2, tall: 1.6, lift: 0.4, tap: false } ] }
 *   preload() { Golem.iso2d.load(this, { images: ['assets/backgrounds/smithy.jpg', 'assets/backgrounds/smithy_mask.png'] }) }
 *   const R = Golem.iso2d.room(this, SMITHY, { picture: 'assets/backgrounds/smithy.jpg', onTap: (item) => ... })
 *   R.zone('anvil')  -> { x, y, w, h, cx, cy } on the screen;  R.x(x, y, z), R.y(x, y, z): a point of the room;  R.destroy()
 *
 * The room: x to the right along the far wall, y from the far wall to the viewer, z up (tall, lift); a cell is about a metre.
 * view: 'iso' (like the houses of the 2.5D map), 'door' (through the eyes of a person at the door), 'corner', 'high' (from above at
 * an angle), 'side' (a doll house cut), 'top' (a plan), and camera: { yaw, pitch, fov, eye: [x, y, z] } changes any of them or makes
 * a new one. yaw 0 looks at the far wall, 45 at the far left corner; pitch is down; fov 0 = no perspective.
 * smithy_mask.png beside the picture holds the true shapes of the painted things: the highlight and the taps follow them.
 * The picture is 16:9 and covers x, y, width, height (the whole game screen by default).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || !G.iso2d || G.iso2d.room) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] iso2d.room ' + where, e) } catch (_) {} }
  const FIT = 0.84
  const BEHIND = 0.12
  const NEAR = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]

  // ── the camera: the same mathematics as in shared/golemRoom.ts (golemRoomCameraOf) and server/utils/golemIsoRoom.ts (golemRoomLens), change them together ──
  function cameraOf(view, own, cells, wall) {
    const w = cells[0], h = cells[1], up = Math.min(1.6, wall * 0.62)
    const base = view === 'door' ? { yaw: 0, pitch: 4, fov: 72, eye: [w / 2, h + w * 0.48, up], zk: 1 }
      : view === 'corner' ? { yaw: 45, pitch: 10, fov: 80, eye: [w - 0.4, h - 0.4, up], zk: 1 }
        : view === 'high' ? { yaw: 0, pitch: 42, fov: 26, eye: null, zk: 1 }
          : view === 'side' ? { yaw: 0, pitch: 0, fov: 0, eye: null, zk: 1 }
            : view === 'top' ? { yaw: 0, pitch: 90, fov: 0, eye: null, zk: 1 }
              : { yaw: 45, pitch: 30, fov: 0, eye: null, zk: Math.SQRT1_2 / Math.cos(Math.PI / 6) }
    const o = own || {}, n = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
    const eye = Array.isArray(o.eye) && o.eye.length === 3 ? o.eye : base.eye, fov = n(o.fov, base.fov)
    return { yaw: n(o.yaw, base.yaw), pitch: n(o.pitch, base.pitch), fov: eye ? (fov < 10 ? 72 : fov) : Math.min(fov, 90), eye, zk: base.zk }
  }
  function lensOf(cells, wall, cam, W, H) {
    const w = cells[0], h = cells[1], a = cam.yaw * Math.PI / 180, t = cam.pitch * Math.PI / 180, dx = -Math.sin(a), dy = -Math.cos(a)
    const R = [Math.cos(a), -Math.sin(a), 0], F = [dx * Math.cos(t), dy * Math.cos(t), -Math.sin(t)], U = [dx * Math.sin(t), dy * Math.sin(t), Math.cos(t)]
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
    const tall = wall * cam.zk, mid = [w / 2, h / 2, tall / 2], lens = cam.fov > 0 ? 1 / Math.tan(cam.fov * Math.PI / 360) : 0
    const back = Math.hypot(w, h, tall) * 0.62 * (lens || 1)
    const eye = cam.eye ? [cam.eye[0], cam.eye[1], cam.eye[2] * cam.zk] : [mid[0] - F[0] * back, mid[1] - F[1] * back, mid[2] - F[2] * back]
    const rel = (p) => { const q = [p[0] - eye[0], p[1] - eye[1], p[2] * cam.zk - eye[2]]; return [dot(q, R), dot(q, U), dot(q, F)] }
    // what is behind the eye is cut off
    const cut = (p) => {
      const q = p.map(rel), out = []
      if (!lens) return q
      q.forEach((c, i) => {
        const b = q[(i + q.length - 1) % q.length], k = (BEHIND - b[2]) / (c[2] - b[2]), edge = [b[0] + (c[0] - b[0]) * k, b[1] + (c[1] - b[1]) * k, BEHIND]
        if (c[2] >= BEHIND) { if (b[2] < BEHIND) out.push(edge); out.push(c) } else if (b[2] >= BEHIND) out.push(edge)
      })
      return out
    }
    const raw = (c) => (lens ? [c[0] / c[2], -c[1] / c[2]] : [c[0], -c[1]])
    let k = W / 2 * lens, ox = W / 2, oy = H / 2
    if (!cam.eye) {
      const all = []
      for (const x of [0, w]) for (const y of [0, h]) for (const z of [0, wall]) all.push(raw(rel([x, y, z])))
      const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      k = Math.min(W * FIT / (x1 - x0), H * FIT / (y1 - y0)); ox = W / 2 - (x0 + x1) / 2 * k; oy = H / 2 - (y0 + y1) / 2 * k
    }
    return {
      flat: (p) => cut(p).map(raw).map((q) => [ox + q[0] * k, oy + q[1] * k]),
      faces: (f) => (lens ? dot([eye[0] - f.p[0][0], eye[1] - f.p[0][1], eye[2] - f.p[0][2] * cam.zk], f.n) > 1e-6 : dot(F, f.n) < -1e-6),
      far: (p) => (lens ? Math.hypot(...rel(p)) : rel(p)[2]),
      outside: !cam.eye,
    }
  }
  /** Six sides of a box: n is the way it faces. */
  function facesOf(t) {
    const x0 = t.x, x1 = t.x + t.w, y0 = t.y, y1 = t.y + t.h, a = t.lift || 0, b = a + t.tall
    return [
      { n: [0, 0, 1], p: [[x0, y0, b], [x1, y0, b], [x1, y1, b], [x0, y1, b]] }, { n: [0, 0, -1], p: [[x0, y0, a], [x1, y0, a], [x1, y1, a], [x0, y1, a]] },
      { n: [0, 1, 0], p: [[x0, y1, a], [x1, y1, a], [x1, y1, b], [x0, y1, b]] }, { n: [0, -1, 0], p: [[x0, y0, a], [x1, y0, a], [x1, y0, b], [x0, y0, b]] },
      { n: [1, 0, 0], p: [[x1, y0, a], [x1, y1, a], [x1, y1, b], [x1, y0, b]] }, { n: [-1, 0, 0], p: [[x0, y0, a], [x0, y1, a], [x0, y1, b], [x0, y0, b]] },
    ]
  }
  /** The outline of a box on the screen: the convex hull of its visible sides. */
  function outline(t, lens) {
    const pts = []
    for (const f of facesOf(t)) if (lens.faces(f)) pts.push(...lens.flat(f.p))
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const half = (list) => {
      const out = []
      for (const q of list) {
        while (out.length > 1) { const a = out[out.length - 2], b = out[out.length - 1]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; out.pop() }
        out.push(q)
      }
      out.pop()
      return out
    }
    return pts.length < 3 ? [] : half(pts).concat(half(pts.slice().reverse()))
  }
  const depthOf = (t, lens) => lens.far([t.x + t.w / 2, t.y + t.h / 2, (t.lift || 0) + t.tall / 2])
  const rgb = (c) => { const n = typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const css = (c, k) => 'rgb(' + rgb(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',') + ')'

  const MASK_STEP = 28 // the same number as GOLEM_ROOM_MASK_STEP in server/utils/golemIsoRoomMask.ts
  /** The map of the shapes: the number of the thing at each point, read once per texture. */
  function readMask(tex) {
    if (tex.__roomMask) return tex.__roomMask
    const src = tex.getSourceImage(), c = doc.createElement('canvas'); c.width = src.width; c.height = src.height
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height).data, at = new Uint8Array(c.width * c.height), box = new Map()
    for (let i = 0; i < at.length; i++) {
      const n = (at[i] = Math.round(d[i * 4] / MASK_STEP))
      if (!n) continue
      const x = i % c.width, y = (i - x) / c.width, b = box.get(n)
      if (!b) box.set(n, { x0: x, y0: y, x1: x, y1: y }); else { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y > b.y1) b.y1 = y }
    }
    return (tex.__roomMask = { w: c.width, h: c.height, at, box })
  }
  /** The light of one thing by its shape: a thin bright edge and a soft fill. */
  function shapeLight(m, n, color, scale) {
    const b = m.box.get(n), pad = 5, w = b.x1 - b.x0 + 1 + pad * 2, h = b.y1 - b.y0 + 1 + pad * 2, [R, Gr, B] = rgb(color)
    const one = doc.createElement('canvas'); one.width = w; one.height = h
    const g1 = one.getContext('2d'), im = g1.createImageData(w, h)
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (m.at[y * m.w + x] === n) { const i = ((y - b.y0 + pad) * w + x - b.x0 + pad) * 4; im.data[i] = R; im.data[i + 1] = Gr; im.data[i + 2] = B; im.data[i + 3] = 255 }
    g1.putImageData(im, 0, 0)
    const c = doc.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale)
    const g = c.getContext('2d'), put = (dx, dy) => g.drawImage(one, dx, dy, c.width, c.height), e = 2.2 * scale / 1.6
    g.imageSmoothingEnabled = true
    for (let k = 0; k < 16; k++) put(Math.cos(k * Math.PI / 8) * e, Math.sin(k * Math.PI / 8) * e)
    g.globalCompositeOperation = 'destination-out'; put(0, 0)
    g.globalCompositeOperation = 'destination-over'; g.globalAlpha = 0.17; put(0, 0)
    return { canvas: c, x: b.x0 - pad, y: b.y0 - pad, w, h }
  }

  /** The room drawn by code: planks, stone walls with beams, things as plain solid shapes. A stand-in until the picture is ready. */
  function drawRoom(plan, W, H, res, p) {
    const c = doc.createElement('canvas'); c.width = Math.round(W * res); c.height = Math.round(H * res)
    const g = c.getContext('2d'), [w, h] = plan.cells, Z = plan.wall, lens = plan.lens
    g.scale(res, res)
    const path = (p3) => { const pts = lens.flat(p3); g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); return pts.length > 2 }
    const poly = (fill, p3, edge) => { if (!path(p3)) return; g.fillStyle = fill; g.fill(); g.strokeStyle = edge || 'rgba(0,0,0,.45)'; g.lineWidth = 1; g.stroke() }
    const floor = p.floor != null ? p.floor : 0x5a4632, wall = p.wallColor != null ? p.wallColor : 0x5d564c, beam = p.beam != null ? p.beam : 0x3a2a1c
    const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
    const lit = (n) => (n[2] > 0 ? 1.28 : n[2] < 0 ? 0.5 : n[1] ? 1 : 0.68)
    g.fillStyle = p.back != null ? css(p.back, 1) : '#0b0b0d'; g.fillRect(0, 0, W, H)
    for (let i = 0; i < w * 2; i++) { const a = i / 2, b = Math.min(w, (i + 1) / 2); poly(css(floor, 0.86 + rnd(i) * 0.26), [[a, 0, 0], [b, 0, 0], [b, h, 0], [a, h, 0]], 'rgba(0,0,0,.28)') }
    const roof = { n: [0, 0, -1], p: [[0, 0, Z], [w, 0, Z], [w, h, Z], [0, h, Z]] }
    if (Z && lens.faces(roof)) {
      poly(css(beam, 0.8), roof.p)
      for (let y = 0.6; y < h; y += 1.2) poly(css(beam, 1.35), [[0, y, Z - 0.02], [w, y, Z - 0.02], [w, y + 0.22, Z - 0.02], [0, y + 0.22, Z - 0.02]])
    }
    const side = (at, n, face, k) => {
      if (!Z || !lens.faces({ n: face, p: [at(0, 0)] })) return
      const rows = Math.max(3, Math.round(Z * 2.4)), q = (s0, s1, z0, z1) => [at(s0, z0), at(s1, z0), at(s1, z1), at(s0, z1)]
      for (let r = 0; r < rows; r++) for (let s = r % 2 ? -0.5 : 0; s < n; s++) poly(css(wall, k * (0.86 + rnd(r * 31 + s * 7 + n) * 0.24)), q(Math.max(0, s), Math.min(n, s + 1), Z * r / rows, Z * (r + 1) / rows), 'rgba(0,0,0,.3)')
      for (const s of [0, n / 2, n]) poly(css(beam, k * 1.1), q(Math.max(0, s - 0.09), Math.min(n, s + 0.09), 0, Z))
      poly(css(beam, k * 1.25), q(0, n, Z - 0.18, Z))
    }
    side((s, z) => [s, 0, z], w, [0, 1, 0], 0.95); side((s, z) => [s, h, z], w, [0, -1, 0], 0.9)
    side((s, z) => [0, s, z], h, [1, 0, 0], 0.72); side((s, z) => [w, s, z], h, [-1, 0, 0], 0.78)
    for (const t of plan.items.slice().sort((a, b) => depthOf(b, lens) - depthOf(a, lens))) {
      const col = t.color != null ? t.color : 0x6b5136, a = t.lift || 0, x1 = t.x + t.w, y1 = t.y + t.h
      if (!a && path([[t.x - 0.08, t.y - 0.08, 0], [x1 + 0.12, t.y, 0], [x1 + 0.12, y1 + 0.12, 0], [t.x, y1 + 0.12, 0]])) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fill() }
      for (const f of facesOf(t)) if (lens.faces(f)) poly(css(col, lit(f.n)), f.p)
      if (t.glow != null && lens.faces({ n: [0, 1, 0], p: [[t.x, y1, a]] })) { // a burning mouth in the front side
        const m = (k, z) => [t.x + t.w * k, y1, a + t.tall * z], hole = [m(0.22, 0.12), m(0.78, 0.12), m(0.78, 0.52), m(0.22, 0.52)]
        poly('#140c08', hole)
        const o = lens.flat(hole)
        if (o.length > 2) {
          const x = o.reduce((s, q) => s + q[0], 0) / o.length, y = o.reduce((s, q) => s + q[1], 0) / o.length, rr = Math.max(4, ...o.map((q) => Math.hypot(q[0] - x, q[1] - y)))
          const l = g.createRadialGradient(x, y, 1, x, y, rr); l.addColorStop(0, css(t.glow, 1.5)); l.addColorStop(1, 'rgba(0,0,0,0)')
          path(hole); g.fillStyle = l; g.fill()
        }
      }
    }
    return c
  }

  /**
   * Golem.iso2d.room(scene, plan, p) → R. p: { picture (texture key), x, y, width, height, depth, onTap(item), labels: 'hover' | 'always' | false,
   * hover (colour of the highlight), tint, floor, wallColor, beam, text(x, y, words) → text object }.
   */
  function room(scene, plan, p) {
    p = p || {}
    const items = (plan.items || []).map((t, i) => Object.assign({ lift: 0, tall: 1, id: 'item' + i }, t)), cells = plan.cells || [6, 6], wall = plan.wall != null ? Math.max(0, plan.wall) : 2.6
    // the size of the game, not of the sharp canvas (Golem.sharp2d makes the canvas larger and zooms the camera)
    const cam = scene.cameras.main, z = cam.zoom || 1, bw = p.width || cam.width / z, bh = p.height || cam.height / z
    const W = Math.min(bw, bh * 16 / 9), H = W * 9 / 16, X = (p.x || 0) + (bw - W) / 2, Y = (p.y || 0) + (bh - H) / 2
    const lens = lensOf(cells, wall, cameraOf(plan.view || 'iso', plan.camera, cells, wall || 2.6), W, H), objs = [], zones = new Map(), depth = p.depth || 0
    const spot = (x, y, up) => { const q = lens.flat([[x, y, up || 0]])[0] || [-1e4, -1e4]; return [X + q[0], Y + q[1]] }
    const keep = (o, d) => { o.setDepth(depth + (d || 0)); objs.push(o); return o }
    const T = scene.textures, has = p.picture && T.exists(p.picture)
    if (p.picture && !has) warn('picture', 'no texture ' + p.picture + ': load it in preload; the room is drawn by code')
    let key = p.picture
    if (!has) {
      const res = Math.min(2, Math.max(1, z))
      key = 'isoroom_' + JSON.stringify([cells, wall, plan.view, plan.camera, W | 0, res, p.floor, p.wallColor, p.beam, p.back, items.map((t) => [t.x, t.y, t.w, t.h, t.tall, t.lift, t.color, t.glow])])
      if (!T.exists(key)) T.addImage(key, drawRoom({ cells, wall, items, lens }, W, H, res, p))
    } else {
      const s = T.get(key).getSourceImage(), k = s.width / s.height
      if (Math.abs(k - 16 / 9) > 0.03) warn('picture', key + ' is ' + s.width + 'x' + s.height + ', not 16:9: the places to tap will miss. Order it with view "room" and this plan')
    }
    const img = keep(scene.add.image(X + W / 2, Y + H / 2, key).setDisplaySize(W, H).setData('noLight', true))
    if (p.tint != null) img.setTint(p.tint)

    const tint = p.hover != null ? p.hover : 0xffc878, P = root.Phaser
    // 'a/smithy.jpg' → 'a/smithy_mask.png', a key without an extension: 'smithy' → 'smithy_mask'
    const maskKey = p.mask || (!has ? null : /\.\w+$/.test(p.picture) ? p.picture.replace(/\.\w+$/, '_mask.png') : p.picture + '_mask')
    let M = null
    if (has && T.exists(maskKey)) try { M = readMask(T.get(maskKey)) } catch (e) { warn('mask ' + maskKey, e) }
    items.slice().sort((a, b) => depthOf(b, lens) - depthOf(a, lens)).forEach((t, turn) => {
      const pts = outline(t, lens).map((q) => [X + Math.max(0, Math.min(W, q[0])), Y + Math.max(0, Math.min(H, q[1]))])
      if (!pts.length) { zones.set(t.id, null); return } // the camera does not see it
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
      const b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
      const no = items.indexOf(t) + 1, own = M && M.box.get(no)
      if (own) { b.x = X + own.x0 / M.w * W; b.y = Y + own.y0 / M.h * H; b.w = (own.x1 - own.x0) / M.w * W; b.h = (own.y1 - own.y0) / M.h * H }
      b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2
      zones.set(t.id, b)
      const tap = t.onTap || (t.tap !== false && p.onTap ? () => p.onTap(t) : null)
      if (!tap) return
      const n = turn / 100
      let mark
      if (own) {
        const k2 = maskKey + '#' + no + '_' + tint
        if (!T.exists(k2)) { const l = shapeLight(M, no, tint, Math.max(1, W * z / M.w)); T.addImage(k2, l.canvas).__at = l }
        const l = T.get(k2).__at
        mark = scene.add.image(X + (l.x + l.w / 2) / M.w * W, Y + (l.y + l.h / 2) / M.h * H, k2).setDisplaySize(l.w / M.w * W, l.h / M.h * H).setData('noLight', true)
      } else {
        mark = scene.add.graphics()
        for (let q = 4; q > 0; q--) mark.fillStyle(tint, 0.05).fillEllipse(b.cx, b.y + b.h * 0.6, b.w * (0.5 + q * 0.14), b.h * (0.5 + q * 0.14))
      }
      keep(mark, 0.2 + n).setVisible(false)
      const words = t.label || t.id, label = p.labels === false ? null : keep(p.text ? p.text(b.cx, b.y - 12, words)
        : scene.add.text(b.cx, b.y - 12, words, { fontFamily: 'sans-serif', fontSize: '14px', color: '#ffe9b0', stroke: '#1a120b', strokeThickness: 3 }).setOrigin(0.5), 0.5)
      const always = p.labels === 'always' || !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches)
      if (label) label.setAlpha(always ? 1 : 0.75)
      const area = keep(scene.add.zone(b.cx, b.cy, b.w, b.h), 0.3 + n)
      const shape = new P.Geom.Polygon(pts.map((q) => ({ x: q[0] - b.x, y: q[1] - b.y })))
      // by the painted shape, a finger may miss it by a few points
      const hit = !own ? P.Geom.Polygon.Contains : (_, x, y) => {
        const mx = Math.round(own.x0 + x / W * M.w), my = Math.round(own.y0 + y / H * M.h)
        for (const [dx, dy] of NEAR) { const ax = mx + dx, ay = my + dy; if (ax >= 0 && ay >= 0 && ax < M.w && ay < M.h && M.at[ay * M.w + ax] === no) return true }
        return false
      }
      area.setInteractive({ hitArea: shape, hitAreaCallback: hit, useHandCursor: true })
      area.on('pointerover', () => { mark.setVisible(true); if (label) label.setAlpha(1) })
      area.on('pointerout', () => { mark.setVisible(false); if (label && !always) label.setAlpha(0.75) })
      area.on('pointerdown', () => { try { tap(t) } catch (e) { warn('tap ' + t.id, e) } })
    })
    return {
      img, items, objects: objs, frame: { x: X, y: Y, w: W, h: H },
      zone: (id) => zones.get(id) || null,
      x: (cx, cy, up) => spot(cx, cy, up)[0], y: (cx, cy, up) => spot(cx, cy, up)[1],
      destroy() { objs.splice(0).forEach((o) => o.active !== false && o.destroy()) },
    }
  }
  room.math = { cameraOf, lensOf, outline, facesOf }
  room.draw = drawRoom
  G.iso2d.room = room
})(typeof window !== 'undefined' ? window : globalThis)
