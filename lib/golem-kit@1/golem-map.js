/*
 * golem-map.js: the map of a game, large and small, for any engine (2D Phaser, plain canvas, three). 12.12.2026.
 * Order: map-art.js, golem-map.js, golem-map-view.js. The world is a grid of kinds (forest, water, mount ... or floor, wall,
 * crate), the map draws it by itself at the size of the screen, keeps the fog, the places, the units and the way.
 *
 *   const map = Golem.map({ cols: 50, rows: 50, kind: (x, y) => world[y][x].biome, road: (x, y) => world[y][x].road, river,
 *                           look: 'grim', seed: 7, fog: { sight: 3 },
 *                           places: [{ id: 'v1', icon: 'village', x: 6.5, y: 43.5, name: 'Тихая Лощина' }] })
 *   map.hero(x, y, angle)                      // cells; angle 0 looks right, PI / 2 looks down; opens the fog around
 *   map.open({ title, onTap })                 // the large map over the game: drag, wheel, two fingers; map.close(), map.toggle()
 *   map.pane(scene, { x, y, w, h, res })       // the same map inside a window of a Phaser game
 *   map.mini({ at: 'tr', size: 150, range: 12, turn: true, units: () => [...] })   // the small one in a corner
 */
(function (root) {
  'use strict'
  const G = (root.Golem = root.Golem || {})
  const A = G.mapArt
  if (!A) { console.error('[golem-kit] golem-map.js: include map-art.js before it'); return }
  const { noise, css, canvas } = A
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2
  // px per cell of the kept pieces, cells in a piece, px kept at once
  const LEVELS = [8, 16, 32, 64, 112], PIECE = 8, KEEP = 26e6

  // ── icons of places: paths in a box of 24, the ground is at y = 21 ───────────────────────────────────────
  const house = (x, y, w, h) => `M${x} ${y}V${y - h}L${x + w / 2} ${y - h - w * 0.55}L${x + w} ${y - h}V${y}Z`
  const HOUSE = 'M4 21V11H2.6L12 3.4L21.4 11H20V21Z'
  const ICONS = {
    village: [house(1.5, 19, 7, 5), house(15.5, 19, 7, 5), house(7.5, 21, 9, 7)],
    town: [house(1, 20, 6, 6), 'M9 21V6L12 2L15 6V21Z', house(17, 20, 6, 6), house(5, 21, 5, 4)],
    castle: ['M3 21V7H5.2V9H7V7H9V12H10.4V10H13.6V12H15V7H17V9H18.8V7H21V21H14V17A2 2 0 0 0 10 17V21Z'],
    tavern: [HOUSE, 'M10 21V15.4H14V21Z'],
    house: [HOUSE],
    mine: ['M3 21C4 12 8 7 12 7S20 12 21 21Z', 'M8.6 21V15.5C8.6 13.4 15.4 13.4 15.4 15.5V21Z'],
    camp: ['M12 4L22 21H2Z', 'M12 11L15.2 21H8.8Z'],
    cave: ['M2 21C3 11 7 5 12 5S21 11 22 21Z', 'M7 21C7 14.5 17 14.5 17 21Z'],
    tower: ['M7.5 21L8.6 9H7V4H9V6H11V4H13V6H15V4H17V9H15.4L16.5 21Z'],
    ruins: ['M3 21V9L5 10.5L7 8V21Z', 'M17 21V6L19 8L21 5V21Z', 'M10 21V14L14 13V21Z'],
    temple: ['M2 9L12 3L22 9Z', 'M4 9H6.4V19H4ZM10.8 9H13.2V19H10.8ZM17.6 9H20V19H17.6Z', 'M2 19H22V21H2Z'],
    port: ['M12 7V21M7 10H17M4 14C4.4 18.6 8 21 12 21S19.6 18.6 20 14', 'M12 3A2 2 0 1 1 11.9 3Z'],
    quest: ['M10.2 3H13.8L13.2 15H10.8Z', 'M12 17.2A2 2 0 1 1 11.9 17.2Z'],
    done: ['M4 12.6L9.6 18.4L20.4 5.8'],
    boss: ['M12 3C6.6 3 3.4 6.6 3.4 11C3.4 14 5 16 7 17V21H17V17C19 16 20.6 14 20.6 11C20.6 6.6 17.4 3 12 3Z', 'M8.4 9.4A2.1 2.1 0 1 1 8.3 9.4ZM15.6 9.4A2.1 2.1 0 1 1 15.5 9.4Z'],
    chest: ['M3 11C3 7 5 5.6 8 5.6H16C19 5.6 21 7 21 11V20H3Z', 'M3 11.4H21V12.8H3ZM10.4 10.4H13.6V15H10.4Z'],
    flag: ['M6 22V3M6 3.6H19L15.6 8L19 12.4H6'],
    portal: ['M12 2.6A7 9.4 0 1 1 11.9 2.6Z', 'M12 7.4A3.6 5 0 1 1 11.9 7.4Z'],
    star: ['M12 2.6L14.9 9L21.8 9.7L16.6 14.3L18.1 21L12 17.4L5.9 21L7.4 14.3L2.2 9.7L9.1 9Z'],
    shop: ['M3 10L5 4H19L21 10V21H3Z', 'M9.6 21V13.4H14.4V21Z'],
    heal: ['M9.4 3H14.6V9.4H21V14.6H14.6V21H9.4V14.6H3V9.4H9.4Z'],
    ammo: ['M5 21V10C5 7 6.4 4.6 7.6 3C8.8 4.6 10.2 7 10.2 10V21ZM13.8 21V10C13.8 7 15.2 4.6 16.4 3C17.6 4.6 19 7 19 10V21Z'],
    pin: ['M12 21.6C7 15 5 12.2 5 9A7 7 0 0 1 19 9C19 12.2 17 15 12 21.6Z', 'M12 6.4A2.6 2.6 0 1 1 11.9 6.4Z'],
  }
  const BARE = new Set(['done', 'flag', 'port'])
  // things of a moment stand on a round badge, places of the land are drawn on the land itself
  const BADGE = new Set(['quest', 'done', 'boss', 'chest', 'flag', 'star', 'shop', 'heal', 'ammo', 'portal'])
  const HOLE = /boss|chest|portal|shop|tavern|mine|cave|camp|pin/
  const made = {}
  const pathsOf = (name) => made[name] || (made[name] = (ICONS[name] || ICONS.pin).map((d) => new Path2D(d)))

  /** An icon at (x, y), s px high. Returns its half height. */
  function drawIcon(c, L, p, x, y, s) {
    const S = s * (p.size || 1)
    if (p.img && p.img.width) { const w = S * p.img.width / p.img.height; c.drawImage(p.img, x - w / 2, y - S / 2, w, S); return S / 2 }
    const name = ICONS[p.icon] ? p.icon : 'pin', badge = L.flat || BADGE.has(name)
    const col = p.color || (badge ? L.accent : L.dark ? '#e9dcbc' : A.mix(L.paper[0], '#ffffff', 0.35)), k = S * (badge ? 0.62 : 1) / 24
    const line = badge ? (L.flat ? col : '#fff3d6') : L.dark ? '#15110c' : L.ink, back = L.flat ? '#0b0f15' : col
    if (badge) {
      c.beginPath(); c.arc(x, y, S * 0.5, 0, TAU); c.fillStyle = L.flat ? 'rgba(8,12,18,.85)' : col; c.fill()
      c.lineWidth = Math.max(1, s * 0.07); c.strokeStyle = L.flat ? col : L.ink; c.stroke()
    }
    c.save(); c.translate(x - 12 * k, y - 12 * k); c.scale(k, k); c.lineJoin = 'round'; c.lineCap = 'round'
    const list = pathsOf(name)
    if (BARE.has(name)) { c.strokeStyle = line; c.lineWidth = 2.6; list.forEach((q) => c.stroke(q)) }
    else if (badge) list.forEach((q, i) => { c.fillStyle = i && HOLE.test(name) ? back : line; c.fill(q) })
    else {
      c.strokeStyle = css(L.dark ? '#000000' : L.paper[0], L.dark ? 0.45 : 0.7); c.lineWidth = 4.4; list.forEach((q) => c.stroke(q))
      c.strokeStyle = line; c.lineWidth = 1.6
      list.forEach((q, i) => { c.fillStyle = i && /tavern|mine|cave|camp/.test(name) ? line : col; c.fill(q); c.stroke(q) })
    }
    c.restore()
    return S * 0.5
  }

  const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]

  /** The world of the game read once into arrays: a map must not call the game 100 000 times a frame. */
  function worldOf(o, cols, rows, L) {
    const kindFn = o.kind || (() => 'grass'), out = L.blocks ? 'wall' : o.edge || null
    let grid = [], flags = null
    const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x)
    const W = {
      seed: (o.seed | 0) || 1, hasRoad: false, hasRiver: false, spots: new Set(), at,
      kind(x, y) { const i = at(x, y); return i >= 0 ? grid[i] : out || grid[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)] },
      road: (x, y) => { const i = at(x, y); return i >= 0 && !!(flags[i] & 1) },
      river: (x, y) => { const i = at(x, y); return i >= 0 && !!(flags[i] & 2) },
      taken: (x, y) => W.spots.has(Math.floor(x * 2) + ':' + Math.floor(y * 2)),
      read() {
        grid = new Array(cols * rows); flags = new Uint8Array(cols * rows); W.hasRoad = W.hasRiver = false
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const i = y * cols + x, k = A.kindOf(String(kindFn(x, y) || 'grass'))
          if (o.road && o.road(x, y)) { flags[i] |= 1; W.hasRoad = true }
          if (k === 'river' || (o.river && o.river(x, y))) { flags[i] |= 2; W.hasRiver = true }
          grid[i] = k
        }
        // a river two cells wide is a lake, not a net of streams
        const wet = (x, y) => { const i = at(x, y); return i >= 0 && (!!(flags[i] & 2) || grid[i] === 'water') }, wide = []
        for (let i = 0; i < grid.length; i++) if (flags[i] & 2) { const x = i % cols, y = (i / cols) | 0; if ([[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => wet(x + dx, y) && wet(x, y + dy) && wet(x + dx, y + dy))) wide.push(i) }
        for (const i of wide) { grid[i] = 'water'; flags[i] &= ~2 }
        // under a river lies the land of its neighbour
        const land = grid.slice()
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] !== 'river') continue
          const x = i % cols, y = (i / cols) | 0
          const q = NEAR.map(([dx, dy]) => at(x + dx, y + dy)).find((j) => j >= 0 && grid[j] !== 'river' && grid[j] !== 'water')
          land[i] = q == null ? 'grass' : grid[q]
        }
        grid = land
      },
    }
    W.read()
    return W
  }

  function makeMap(o) {
    o = o || {}
    const cols = Math.max(1, o.cols | 0), rows = Math.max(1, o.rows | 0), L = A.lookOf(o.look)
    const W = worldOf(o, cols, rows, L)

    // ── pieces of the drawn world, the oldest go away first ──
    const cache = new Map()
    let cached = 0, tick = 0, until = 0
    const forget = () => { cache.clear(); cached = 0 }
    function piece(lv, px, py) {
      const key = lv + ':' + px + ':' + py, hit = cache.get(key)
      if (hit) { hit.t = ++tick; return hit.cv }
      if (performance.now() > until) return null
      const cv = A.piece(W, L, px * PIECE, py * PIECE, PIECE, LEVELS[lv])
      cache.set(key, { cv, t: ++tick }); cached += cv.width * cv.height
      while (cached > KEEP && cache.size > 4) {
        let old = null, ot = Infinity
        cache.forEach((v, k) => { if (v.t < ot) { ot = v.t; old = k } })
        const v = cache.get(old); cached -= v.cv.width * v.cv.height; cache.delete(old)
      }
      return cv
    }

    // ── fog: a soft wavy mask, a few px per cell ──
    const fogOn = !!o.fog, masked = fogOn || !L.blocks, sight = (o.fog && o.fog.sight) || 3, seenFn = o.fog && o.fog.seen, own = new Uint8Array(cols * rows)
    const FS = Math.max(2, Math.min(8, Math.floor(900 / Math.max(cols, rows))))
    let fogCv = null, fogDirty = true, fogWas = null, fogWarp = null
    const seen = (x, y) => { const i = W.at(x, y); return i >= 0 && (!fogOn || !!(seenFn ? seenFn(x, y) : own[i])) }
    // The waves of the edge never change: each pixel's cell and its share are counted once. After a step only the pixels
    // near the cells that changed are counted again (17.12.2026: the whole mask with its noise took 0.15 s a step on a phone).
    function fogMask() {
      if (fogCv && !fogDirty) return fogCv
      fogDirty = false
      const n = cols + 2, m = rows + 2, S = new Uint8Array(n * m)
      fogCv = fogCv || canvas(n * FS, m * FS)
      const w = fogCv.width, h = fogCv.height
      // a drawn world ends with a torn wavy edge, a plan of rooms with a straight one
      for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) S[y * n + x] = (L.blocks ? seen(clamp(x - 1, 0, cols - 1), clamp(y - 1, 0, rows - 1)) : seen(x - 1, y - 1)) ? 1 : 0
      let x0 = 0, y0 = 0, x1 = n - 1, y1 = m - 1
      if (fogWas) {
        x0 = n; y0 = m; x1 = -1; y1 = -1
        for (let i = 0; i < S.length; i++) if (S[i] !== fogWas[i]) { const x = i % n, y = (i - x) / n; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        if (x1 < 0) return fogCv
      }
      fogWas = S
      fogWarp = fogWarp || { IX: new Int16Array(w * h), IY: new Int16Array(w * h), FX: new Float32Array(w * h), FY: new Float32Array(w * h), done: new Uint8Array(w * h) }
      // a wave moves a point by less than a cell and the blend reaches one more: 3 cells around a change are enough
      const px0 = Math.max(0, (x0 - 3) * FS), py0 = Math.max(0, (y0 - 3) * FS), px1 = Math.min(w, (x1 + 4) * FS), py1 = Math.min(h, (y1 + 4) * FS)
      const c = fogCv.getContext('2d'), im = c.createImageData(px1 - px0, py1 - py0), d = im.data, { IX, IY, FX, FY, done } = fogWarp
      const g = (x, y) => S[clamp(y, 0, m - 1) * n + clamp(x, 0, n - 1)], wave = L.blocks ? 0 : 1.5
      for (let j = py0, i = 3; j < py1; j++) for (let q = px0, k = j * w + px0; q < px1; q++, k++, i += 4) {
        if (!done[k]) {
          const wx = (q + 0.5) / FS, wy = (j + 0.5) / FS
          const u = wx - 0.5 + (noise(wx * 1.1, wy * 1.1, W.seed + 60) - 0.5) * wave, v = wy - 0.5 + (noise(wx * 1.1, wy * 1.1, W.seed + 61) - 0.5) * wave
          IX[k] = Math.floor(u); IY[k] = Math.floor(v); FX[k] = u - IX[k]; FY[k] = v - IY[k]; done[k] = 1
        }
        const ix = IX[k], iy = IY[k], fx = FX[k], fy = FY[k]
        const f = (g(ix, iy) * (1 - fx) + g(ix + 1, iy) * fx) * (1 - fy) + (g(ix, iy + 1) * (1 - fx) + g(ix + 1, iy + 1) * fx) * fy
        const t = clamp((f - 0.3) / 0.4, 0, 1); d[i] = 255 * t * t * (3 - 2 * t)
      }
      c.putImageData(im, px0, py0)
      return fogCv
    }

    // ── what stands on the map ──
    const M = { cols, rows, look: L, places: [], world: W, subs: new Set() }
    let hero = null, way = null, units = null, paperCv = null, tmp = null
    const changed = () => { M.subs.forEach((f) => f()); return M }
    function setPlaces(list) {
      M.places = (list || []).map((p) => Object.assign({}, p)); W.spots = new Set()
      for (const p of M.places) {
        if (BADGE.has(p.icon)) continue
        const r = p.clear != null ? p.clear : 0.9 // no trees under a village
        for (let y = -r; y <= r; y += 0.5) for (let x = -r; x <= r; x += 0.5) W.spots.add(Math.floor((p.x + x) * 2) + ':' + Math.floor((p.y + y) * 2))
      }
    }
    M.shown = (p) => !fogOn || !!p.always || seen(Math.floor(p.x), Math.floor(p.y))

    function land(w, h, v, hw, hh) {
      const z = v.z
      tmp = tmp || canvas(2, 2)
      if (tmp.width !== Math.ceil(w) || tmp.height !== Math.ceil(h)) { tmp.width = Math.ceil(w); tmp.height = Math.ceil(h) }
      const t = tmp.getContext('2d')
      t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height); t.imageSmoothingQuality = 'high'
      t.translate(w / 2, h / 2); t.rotate(v.rot || 0); t.scale(z, z); t.translate(-v.cx, -v.cy)
      let lv = LEVELS.findIndex((s) => s >= z * 0.92), full = true
      if (lv < 0) lv = LEVELS.length - 1
      until = performance.now() + (v.budget || 10)
      const side = (c, half, n) => [Math.max(0, Math.floor((c - half / z) / PIECE)), Math.min(Math.ceil(n / PIECE) - 1, Math.floor((c + half / z) / PIECE))]
      const [X0, X1] = side(v.cx, hw, cols), [Y0, Y1] = side(v.cy, hh, rows), todo = []
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) todo.push([x, y, Math.hypot((x + 0.5) * PIECE - v.cx, (y + 0.5) * PIECE - v.cy)])
      todo.sort((a, b) => a[2] - b[2])
      t.save(); t.beginPath(); t.rect(0, 0, cols, rows); t.clip()
      for (const [x, y] of todo) {
        if (fogOn && !openPiece(x, y)) continue
        let cv = piece(lv, x, y)
        if (!cv) { full = false; for (let q = 0; q < LEVELS.length && !cv; q++) { const p = cache.get(q + ':' + x + ':' + y); if (p) cv = p.cv } }
        if (cv) { const e = 0.6 / z; t.drawImage(cv, x * PIECE, y * PIECE, PIECE + e, PIECE + e) }
      }
      t.restore()
      if (masked) { t.globalCompositeOperation = 'destination-in'; t.drawImage(fogMask(), -1, -1, cols + 2, rows + 2); t.globalCompositeOperation = 'source-over' }
      if (v.tint) { t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-atop'; t.fillStyle = v.tint; t.fillRect(0, 0, tmp.width, tmp.height); t.globalCompositeOperation = 'source-over' }
      return full
    }
    function openPiece(x, y) { for (let j = -1; j <= PIECE; j++) for (let i = -1; i <= PIECE; i++) if (seen(x * PIECE + i, y * PIECE + j)) return true; return false }

    /**
     * Draws the map into any 2D context: the window (0, 0, w, h), the cell (cx, cy) in its middle, z px per cell, turned by
     * rot. New pieces of the world are drawn for v.budget ms (10) a frame; false: not all are ready, call it again next frame.
     */
    M.draw = function (c, w, h, v) {
      const z = v.z, rot = v.rot || 0, reach = rot ? Math.hypot(w, h) : 0, hw = (reach || w) / 2, hh = (reach || h) / 2
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'
      // what nobody has seen: paper or dark mist, it lies on the world and moves with it
      paperCv = paperCv || A.paper(L, 512)
      const pk = v.small ? 0.5 : clamp(z / 34, 0.6, 1.5) * 0.9
      c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
      c.translate(w / 2, h / 2); c.rotate(rot); c.translate(-v.cx * z, -v.cy * z); c.scale(pk, pk); c.fillStyle = c.createPattern(paperCv, 'repeat')
      c.fillRect((v.cx * z - hw) / pk - 2, (v.cy * z - hh) / pk - 2, 2 * hw / pk + 4, 2 * hh / pk + 4); c.restore()
      const full = land(w, h, v, hw, hh)
      c.drawImage(tmp, 0, 0)
      const cr = Math.cos(rot), sr = Math.sin(rot)
      const P = (x, y) => { const dx = (x - v.cx) * z, dy = (y - v.cy) * z; return [w / 2 + dx * cr - dy * sr, h / 2 + dx * sr + dy * cr] }
      const E = { c, w, h, v, P, u: v.unit || 1, small: !!v.small, rot }
      zoneAndWay(E); placesOn(E); unitsOn(E); heroOn(E)
      if (!v.small && v.frame !== false) sheet(E)
      c.restore()
      return full
    }

    /** A point outside the small map goes to its rim: [x, y, is inside]. */
    function rim(E, x, y, m) {
      if (!E.small) return [x, y, true]
      const { w, h, v } = E, dx = x - w / 2, dy = y - h / 2, r = w / 2 - m
      if (v.round) { const d = Math.hypot(dx, dy); return d <= r ? [x, y, true] : [w / 2 + dx / d * r, h / 2 + dy / d * r, false] }
      const k = Math.max(Math.abs(dx) / r, Math.abs(dy) / (h / 2 - m))
      return k <= 1 ? [x, y, true] : [w / 2 + dx / k, h / 2 + dy / k, false]
    }
    function zoneAndWay({ c, w, h, v, P, u }) {
      const zone = v.zone, z = v.z
      if (zone) {
        const [x, y] = P(zone.x, zone.y), r = Math.max(1, zone.r * z)
        c.beginPath(); c.rect(0, 0, w, h); c.arc(x, y, r, 0, TAU, true); c.fillStyle = zone.fill || 'rgba(60,110,255,.22)'; c.fill()
        c.lineWidth = 2 * u; c.strokeStyle = zone.color || '#ffffff'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke()
      }
      if (!way || way.length < 2) return
      c.save(); c.setLineDash([7 * u, 6 * u]); c.lineCap = 'round'; c.lineJoin = 'round'
      for (const [lw, col] of [[5 * u, L.halo], [2.6 * u, L.accent]]) {
        c.lineWidth = lw; c.strokeStyle = col; c.beginPath()
        way.forEach((p, i) => { const q = P(p[0], p[1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]) }); c.stroke()
      }
      c.restore()
    }
    function placesOn(E) {
      const { c, w, h, v, P, u, small } = E, s = small ? 17 * u : clamp(v.z * 1.05, 20 * u, 44 * u), names = []
      for (const p of M.places.slice().sort((a, b) => a.y - b.y)) {
        if (!M.shown(p)) continue
        let [x, y] = P(p.x, p.y), ins = true
        if (small) { [x, y, ins] = rim(E, x, y, 10 * u); if (!ins && !p.pin && !BADGE.has(p.icon)) continue }
        else if (x < -s * 2 || y < -s * 2 || x > w + s * 2 || y > h + s * 2) continue
        const hot = p.id != null && v.hot === p.id, r = drawIcon(c, L, p, x, y, s * (hot ? 1.18 : 1) * (ins ? 1 : 0.8))
        if (!small && p.name && v.z / u > (p.far || 15)) names.push([p.name, x, y + r + 2 * u, hot])
      }
      const px = Math.round(clamp(v.z * 0.4, 12.5 * u, 19 * u))
      c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round'; c.font = `${L.flat ? 700 : 600} ${px}px ${L.font}`; c.lineWidth = px * 0.28
      for (const [name, x, y, hot] of names) { c.strokeStyle = L.halo; c.strokeText(name, x, y); c.fillStyle = hot ? L.accent : L.label; c.fillText(name, x, y) }
    }
    function unitsOn(E) {
      const { c, v, P, u, small, rot } = E, src = v.units || units, list = (typeof src === 'function' ? src() : src) || []
      for (const e of list) {
        if (!e || e.hp <= 0 || e.hidden) continue
        const foe = e.side === 'foe', q = P(e.x, e.y), [x, y, ins] = rim(E, q[0], q[1], 5 * u)
        if (!ins && foe && !e.pin) continue
        const r = (e.boss ? 6 : small ? 3.6 : 5) * u * (ins ? 1 : 0.75)
        c.globalAlpha = e.fade != null ? clamp(e.fade, 0, 1) : 1
        c.fillStyle = e.color || (foe ? '#ff4d4d' : e.side === 'neutral' ? '#ffd23d' : '#4da3ff')
        if (ins && typeof e.a === 'number') {
          const a = e.a + rot
          c.beginPath(); c.moveTo(x + Math.cos(a) * r * 2.1, y + Math.sin(a) * r * 2.1); c.lineTo(x + Math.cos(a + 1.1) * r, y + Math.sin(a + 1.1) * r); c.lineTo(x + Math.cos(a - 1.1) * r, y + Math.sin(a - 1.1) * r); c.fill()
        }
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.lineWidth = 1.2 * u; c.strokeStyle = 'rgba(8,10,16,.85)'; c.stroke()
      }
      c.globalAlpha = 1
    }
    function heroOn({ c, v, P, u, small, rot }) {
      if (!hero || v.hero === false) return
      const [x, y] = P(hero.x, hero.y), z = v.z
      if (hero.img && hero.img.width && !small) {
        const k = clamp(z * 1.25, 30 * u, 64 * u), w = k * hero.img.width / hero.img.height, g = c.createRadialGradient(x, y, 0, x, y, k)
        g.addColorStop(0, css('#ffd36b', 0.5)); g.addColorStop(1, css('#ffd36b', 0)); c.fillStyle = g; c.fillRect(x - k, y - k, k * 2, k * 2)
        c.lineWidth = 2 * u; c.strokeStyle = L.accent; c.beginPath(); c.ellipse(x, y + k * 0.3, k * 0.3, k * 0.13, 0, 0, TAU); c.stroke()
        c.drawImage(hero.img, x - w / 2, y - k * 0.68, w, k)
        return
      }
      const a = (hero.a == null ? -Math.PI / 2 : hero.a) + rot, r = (small ? 7.5 : 10) * u
      if (v.view && hero.a != null) {
        const R = (v.reach || 5) * z, g = c.createRadialGradient(x, y, 0, x, y, R)
        g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g
        c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, a - 0.6, a + 0.6); c.fill()
      }
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(r * 1.15, 0); c.lineTo(-r * 0.85, r * 0.78); c.lineTo(-r * 0.4, 0); c.lineTo(-r * 0.85, -r * 0.78); c.closePath()
      c.lineJoin = 'round'; c.lineWidth = 2.4 * u; c.strokeStyle = L.dark ? 'rgba(8,10,16,.9)' : '#fff4d8'; c.stroke(); c.fillStyle = hero.color || (L.dark ? '#ffffff' : L.accent); c.fill(); c.restore()
    }
    /** The edge of the sheet: a darker border and a compass in the corner. */
    function sheet({ c, w, h, u }) {
      const m = Math.min(w, h) * 0.16, dark = L.dark ? '#000000' : L.ink
      for (const [x0, y0, x1, y1] of [[0, 0, m, 0], [w, 0, w - m, 0], [0, 0, 0, m], [0, h, 0, h - m]]) {
        const g = c.createLinearGradient(x0, y0, x1, y1)
        g.addColorStop(0, css(dark, 0.55)); g.addColorStop(0.35, css(dark, 0.14)); g.addColorStop(1, css(dark, 0)); c.fillStyle = g; c.fillRect(0, 0, w, h)
      }
      const r = 24 * u, ink = L.dark ? L.label : L.ink
      c.save(); c.translate(w - r - 18 * u, h - r - 18 * u); c.globalAlpha = 0.85; c.strokeStyle = ink; c.lineWidth = 1.3 * u; c.beginPath(); c.arc(0, 0, r * 0.74, 0, TAU); c.stroke()
      for (let k = 0; k < 8; k++) {
        const a = k * TAU / 8 - Math.PI / 2, q = k % 2 ? r * 0.55 : r
        for (const s of [1, -1]) { c.beginPath(); c.moveTo(Math.cos(a) * q, Math.sin(a) * q); c.lineTo(Math.cos(a + s * 0.5) * r * 0.26, Math.sin(a + s * 0.5) * r * 0.26); c.lineTo(0, 0); c.closePath(); c.fillStyle = s > 0 ? ink : L.paper[0]; c.fill(); c.stroke() }
      }
      c.restore()
    }

    // ── what the game tells the map ──
    M.seen = seen
    M.heroAt = () => hero
    M.reveal = (x, y, r) => {
      if (!fogOn || seenFn) return M
      r = r || sight
      let news = false
      for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
        const k = W.at(i, j)
        if (k >= 0 && !own[k] && Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r + 0.2) { own[k] = 1; news = true }
      }
      if (news) { fogDirty = true; changed() }
      return M
    }
    M.fogChanged = () => { fogDirty = true; return changed() }
    M.hero = (x, y, a, look) => {
      const was = hero
      hero = Object.assign({}, hero, { x, y }, a != null ? { a } : null, look)
      if (!was || Math.floor(was.x) !== Math.floor(x) || Math.floor(was.y) !== Math.floor(y)) M.reveal(x, y)
      return was && was.x === x && was.y === y && was.a === hero.a && !look ? M : changed()
    }
    /** The hero of a three.js game by its camera; a cell is cell metres, the cell (0, 0) starts at (x0, z0). */
    M.heroFrom3d = (camera, cell, x0, z0) => { const e = camera.matrixWorld.elements; return M.hero((e[12] - x0) / cell, (e[14] - z0) / cell, Math.atan2(-e[10], -e[8])) }
    M.setPlaces = (list) => { setPlaces(list); forget(); return changed() }
    M.mark = (p) => { M.places = M.places.some((q) => q.id === p.id) ? M.places.map((q) => (q.id === p.id ? Object.assign({}, q, p) : q)) : M.places.concat([Object.assign({}, p)]); return changed() }
    M.unmark = (id) => { M.places = M.places.filter((q) => q.id !== id); return changed() }
    M.way = (pts) => { way = pts && pts.length ? pts : null; return changed() }
    M.units = (u) => { units = u; return changed() }
    M.rebuild = () => { W.read(); forget(); fogDirty = true; return changed() }
    /** The opened cells as a short line for the save of the game. */
    M.save = () => { let s = ''; for (let i = 0; i < own.length; i += 6) { let b = 0; for (let k = 0; k < 6; k++) if (own[i + k]) b |= 1 << k; s += String.fromCharCode(48 + b) } return s }
    M.load = (s) => {
      if (typeof s !== 'string') return M
      for (let i = 0; i < own.length; i++) { const b = s.charCodeAt((i / 6) | 0) - 48; own[i] = b > 0 && b & (1 << (i % 6)) ? 1 : 0 }
      fogDirty = true
      return changed()
    }
    setPlaces(o.places)
    if (G.mapView) G.mapView(M)
    return M
  }

  G.map = makeMap
  G.map.icons = Object.keys(ICONS)
  G.map.looks = Object.keys(A.LOOKS)
})(typeof window !== 'undefined' ? window : globalThis)
