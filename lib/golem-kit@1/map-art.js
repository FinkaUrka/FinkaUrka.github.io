/*
 * map-art.js: how the cells of a world become a drawn map (golem-map.js uses it). 12.12.2026, the map tab of sadr.msk:
 * the world was drawn once at 10 px per cell and stretched, with square biomes. Here a piece of the world is painted at the
 * size it is shown, biomes get wavy edges, water has a shore, trees and peaks are drawn one by one.
 * Looks: parchment, grim (an old dark parchment), relief (colour terrain), tactical (shooters), neon.
 * Everything is decided by the cell and the seed, so neighbouring pieces meet without a seam.
 */
(function (root) {
  'use strict'
  const G = (root.Golem = root.Golem || {})
  const LOOKS = {
    parchment: { ink: '#3a2817', paper: ['#dcc799', '#c9ae79'], label: '#2c1d10', halo: 'rgba(233,215,170,.85)', river: '#7f9ca0', road: '#8a6238', accent: '#a5291c', font: 'Georgia, "Times New Roman", serif',
      c: { grass: '#c2bb80', steppe: '#d1bb85', forest: '#9ba66b', pine: '#8d9d72', deadwood: '#a39a78', swamp: '#a0a377', water: '#9fb9b6', mount: '#c3b393', hill: '#c7b789', ruins: '#c4b08b', volcano: '#b08a6c', snow: '#ece7d8', sand: '#e0ca92', field: '#d0bb6b', stone: '#bdb096' } },
    grim: { ink: '#1f160e', paper: ['#a08a62', '#84704c'], label: '#170f08', halo: 'rgba(196,174,128,.8)', river: '#4e656b', road: '#54391f', accent: '#8f2015', font: 'Georgia, "Times New Roman", serif',
      c: { grass: '#8d8658', steppe: '#9a8459', forest: '#69714a', pine: '#5d694c', deadwood: '#6f6852', swamp: '#6b6f4c', water: '#63797d', mount: '#887b64', hill: '#8f8160', ruins: '#897a5e', volcano: '#7b5640', snow: '#bdb8a8', sand: '#a98f60', field: '#968244', stone: '#837a66' } },
    relief: { ink: '#14120f', paper: ['#15161c', '#0e0f14'], dark: true, label: '#f2ead6', halo: 'rgba(10,9,12,.85)', river: '#41728a', road: '#b08f62', accent: '#ffcf5a', font: 'Georgia, "Times New Roman", serif',
      c: { grass: '#5f7a3c', steppe: '#8a7a52', forest: '#3f5f33', pine: '#34553a', deadwood: '#4f4c3c', swamp: '#4c5a3a', water: '#2f5d78', mount: '#77716a', hill: '#78794c', ruins: '#6f6859', volcano: '#4a352e', snow: '#d5dce2', sand: '#c2a56a', field: '#9a8a3e', stone: '#6d6b68' } },
    tactical: { blocks: true, ink: '#0b0f15', paper: ['#10151d', '#0c1016'], dark: true, flat: true, label: '#eef3fa', halo: 'rgba(6,9,14,.9)', river: '#2c5f86', road: '#8b97a8', accent: '#ffd23d', font: 'system-ui, "Segoe UI", Roboto, sans-serif',
      c: { floor: '#5d6b7e', wall: null, crate: '#39445a', door: '#8f7a4a', site: '#a08a4c', grass: '#4d6350', steppe: '#6a6555', forest: '#2f4436', pine: '#2c4238', deadwood: '#3c4038', swamp: '#3d4a42', water: '#24506f', mount: '#262d38', hill: '#4b5549', ruins: '#4c525c', volcano: '#503a36', snow: '#8d9aa8', sand: '#7d7355', field: '#5f6545', stone: '#59616d', road: '#7c8797' } },
    neon: { ink: '#5ef2ff', paper: ['#0a0820', '#070516'], dark: true, flat: true, label: '#e9fbff', halo: 'rgba(8,4,30,.9)', river: '#1fb6ff', road: '#ff4fd8', accent: '#ffe45e', font: 'system-ui, "Segoe UI", Roboto, sans-serif',
      c: { floor: '#1c2a6a', wall: null, crate: '#3a2a80', door: '#c04ad0', site: '#6a5a20', grass: '#15324e', steppe: '#2a2658', forest: '#0f4450', pine: '#0d3c50', deadwood: '#2d1f4e', swamp: '#153a44', water: '#0b4a8a', mount: '#2c2470', hill: '#1f2c5e', ruins: '#33245c', volcano: '#5c1c44', snow: '#4a6ab0', sand: '#4a3a5c', field: '#2c4a3c', stone: '#26305c', road: '#7a2a8a' } },
  }
  const ALIAS = { meadow: 'grass', plain: 'grass', plains: 'grass', waste: 'steppe', dirt: 'steppe', desert: 'sand', beach: 'sand', cursed: 'deadwood', woods: 'forest', tree: 'forest', trees: 'forest', jungle: 'forest', taiga: 'pine', bog: 'swamp', lake: 'water', sea: 'water', ocean: 'water', mountain: 'mount', mountains: 'mount', rock: 'mount', rocks: 'mount', hills: 'hill', lava: 'volcano', ash: 'volcano', ice: 'snow', farm: 'field', asphalt: 'road', cobble: 'road', concrete: 'floor', box: 'crate', cover: 'crate', building: 'wall', house: 'wall' }
  const kindOf = (k) => ALIAS[k] || k

  const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
  const rngOf = (x, y, s) => { let a = hash(x, y, s) * 4294967296 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
  const noise = (x, y, s) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const css = (h, a) => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})` }
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('') }
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

  function lookOf(look) {
    const o = typeof look === 'string' ? { name: look } : look || {}, base = LOOKS[o.name] || LOOKS.parchment
    return Object.assign({}, base, o, { c: Object.assign({}, base.c, o.c || o.colors) })
  }

  // A seamless square of paper (or of dark mist): the parts of the world nobody has seen yet.
  function paper(L, size) {
    const n = size || 512, cv = canvas(n, n), x = cv.getContext('2d'), im = x.createImageData(n, n), d = im.data, a = rgb(L.paper[0]), b = rgb(L.paper[1])
    const tile = (px, py, f, s) => { const u = px * f / n, v = py * f / n, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, w = fu * fu * (3 - 2 * fu), z = fv * fv * (3 - 2 * fv), h = (i, j) => hash((i % f + f) % f, (j % f + f) % f, s), p = h(iu, iv), q = h(iu + 1, iv), r = h(iu, iv + 1), t = h(iu + 1, iv + 1); return p + (q - p) * w + (r - p) * z + (p - q - r + t) * w * z }
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
      const t = tile(k, j, 4, 3) * 0.55 + tile(k, j, 11, 5) * 0.3 + tile(k, j, 47, 7) * 0.15, g = L.flat ? 0 : (hash(k, j, 9) - 0.5) * (L.dark ? 5 : 13) + (tile(k, j * 0.25, 128, 11) - 0.5) * (L.dark ? 3 : 10)
      for (let c = 0; c < 3; c++) d[i + c] = a[c] + (b[c] - a[c]) * Math.min(1, Math.max(0, (t - 0.25) * 2)) + g
      d[i + 3] = 255
    }
    x.putImageData(im, 0, 0)
    return cv
  }

  // The kind under a point: the four nearest cells weighed over wavy coordinates. Gives { a, b, d }: the winner, the next one, how close they are.
  function groundPixels(ctx, W, L, x0, y0, n, px, S) {
    const im = ctx.createImageData(px, px), d = im.data, s = W.seed | 0, warp = L.blocks ? 0 : 0.34
    const pal = {}; for (const k in L.c) pal[k] = L.c[k] ? rgb(L.c[k]) : null
    const ink = rgb(L.ink), fallback = pal.grass || [90, 90, 90], step = 1 / S
    const nk = [], nw = []
    // the waves of the edges and the spots of paint change slowly: they are counted on a coarse net, between its knots is a straight line
    const gs = Math.max(1, Math.min(8, Math.floor(S / 14))), gn = Math.ceil(px / gs) + 2, net = warp ? [0, 1, 2].map(() => new Float32Array(gn * gn)) : null
    if (net) for (let j = 0, i = 0; j < gn; j++) for (let q = 0; q < gn; q++, i++) {
      const wx = x0 + (q * gs + 0.5) * step, wy = y0 + (j * gs + 0.5) * step
      net[0][i] = (noise(wx * 1.7, wy * 1.7, s + 1) - 0.5) * warp * 1.5 + (noise(wx * 5, wy * 5, s + 2) - 0.5) * warp * 0.6
      net[1][i] = (noise(wx * 1.7, wy * 1.7, s + 3) - 0.5) * warp * 1.5 + (noise(wx * 5, wy * 5, s + 4) - 0.5) * warp * 0.6
      net[2][i] = L.flat ? 0 : (noise(wx * 0.8, wy * 0.8, s + 5) - 0.5) * 22 + (noise(wx * 3.1, wy * 3.1, s + 6) - 0.5) * 14
    }
    for (let j = 0, i = 0; j < px; j++) for (let q = 0; q < px; q++, i += 4) {
      const wx = x0 + (q + 0.5) * step, wy = y0 + (j + 0.5) * step
      let a, f = 1, sh = 0, spot = 0
      if (!warp) a = W.kind(Math.floor(wx), Math.floor(wy))
      else {
        const gx = q / gs, gy = j / gs, gi = gx | 0, gj = gy | 0, hx = gx - gi, hy = gy - gj, at = gj * gn + gi
        const w0 = (1 - hx) * (1 - hy), w1 = hx * (1 - hy), w2 = (1 - hx) * hy, w3 = hx * hy
        const val = (m) => m[at] * w0 + m[at + 1] * w1 + m[at + gn] * w2 + m[at + gn + 1] * w3
        const ux = wx - 0.5 + val(net[0]), uy = wy - 0.5 + val(net[1])
        spot = val(net[2])
        const ix = Math.floor(ux), iy = Math.floor(uy), fx = ux - ix, fy = uy - iy
        nk[0] = W.kind(ix, iy); nk[1] = W.kind(ix + 1, iy); nk[2] = W.kind(ix, iy + 1); nk[3] = W.kind(ix + 1, iy + 1)
        nw[0] = (1 - fx) * (1 - fy); nw[1] = fx * (1 - fy); nw[2] = (1 - fx) * fy; nw[3] = fx * fy
        let best = -1, sum = 0, wet = 0
        for (let k = 0; k < 4; k++) { let w = 0; for (let m = 0; m < 4; m++) if (nk[m] === nk[k]) w += nw[m]; if (w > best) { best = w; a = nk[k] } if (nk[k] === 'water') wet += nw[k]; sum += nw[k] }
        f = best / sum
        // water wins at one half: its edge is the line of the shore
        if (wet > 0) { if (wet > 0.5) { a = 'water'; sh = wet - 0.5 } else { if (a === 'water') a = nk.find((k) => k !== 'water') || a; sh = wet - 0.5 } }
      }
      const c = pal[a]
      if (c === null) { d[i + 3] = 0; continue }
      const col = c || fallback
      let t = 0
      if (!L.flat) {
        t = spot + (hash(x0 * 97 + q, y0 * 89 + j, s) - 0.5) * 7
        if (f < 0.62) t -= (0.62 - f) * 70 // the paint is darker at the edge of a spot, as in watercolour
      }
      let r = col[0] + t, g = col[1] + t, b = col[2] + t
      if (sh) {
        const e = Math.abs(sh), line = 0.085 * Math.min(1.6, 26 / S)
        if (e < line) { const m = (1 - e / line) * (L.dark ? 0.55 : 0.8); r += (ink[0] - r) * m; g += (ink[1] - g) * m; b += (ink[2] - b) * m }
        else if (sh > 0 && !L.flat) { const z = (sh * 9) % 1, m = z > 0.42 && z < 0.58 && sh < 0.46 ? 0.28 * (1 - sh * 1.6) : 0; const to = L.dark ? 235 : 30; r += (to - r) * m; g += (to + 8 - g) * m; b += (to + 14 - b) * m }
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255
    }
    ctx.putImageData(im, 0, 0)
  }

  // ── things that stand on the cells; x, y in pixels, u is a unit (1/30 of a cell) ─────────────────────────
  const ART = {
    // A leafy tree: a forked trunk and a ragged crown of several boughs. Three builds (a wide oak, a tall ash, a leaning
    // elm), so a wood is not a field of balls.
    tree(c, L, x, y, h, r) {
      const kind = r() < 0.5 ? 0 : r() < 0.55 ? 1 : 2, flip = r() < 0.5 ? -1 : 1, ink = L.dark ? 0.6 : 0.9
      const col = mix(L.c.forest, r() < 0.3 ? L.c.steppe : L.ink, L.dark ? r() * 0.16 : 0.04 + r() * 0.16)
      // boughs: where they sit over the foot (in heights of the tree), how wide and how high
      const B = [
        [[0, 0.72, 0.3, 0.24], [-0.27, 0.56, 0.22, 0.16], [0.29, 0.6, 0.23, 0.17], [-0.12, 0.86, 0.2, 0.15], [0.14, 0.47, 0.2, 0.11]],
        [[0, 0.62, 0.2, 0.22], [0.04, 0.9, 0.13, 0.17], [-0.13, 0.74, 0.14, 0.15], [0.15, 0.7, 0.13, 0.14], [0.02, 0.43, 0.16, 0.1]],
        [[0.1, 0.78, 0.26, 0.18], [-0.16, 0.64, 0.2, 0.14], [0.31, 0.63, 0.18, 0.13], [0.06, 0.52, 0.19, 0.1]],
      ][kind].map((b) => [x + flip * (b[0] + (r() - 0.5) * 0.06) * h, y - (b[1] + (r() - 0.5) * 0.05) * h, b[2] * h, b[3] * h])
      // a bough is a flat spot with leaf notches: the radius jumps from point to point
      const leaf = (b, path, grow) => { const n = 11, t = r() * 6.28, R = []; for (let k = 0; k < n; k++) R.push((k % 2 ? 1.1 : 0.84) + (r() - 0.5) * 0.18); for (let k = 0; k <= n; k++) { const a = t + k / n * 6.283, q = R[k % n], X = b[0] + Math.cos(a) * (b[2] * q + grow), Y = b[1] + Math.sin(a) * (b[3] * q + grow); if (k) { const m = a - 3.1416 / n, p = 1.16; path.quadraticCurveTo(b[0] + Math.cos(m) * (b[2] * p + grow), b[1] + Math.sin(m) * (b[3] * p + grow), X, Y) } else path.moveTo(X, Y) } path.closePath() }
      c.fillStyle = css(L.ink, 0.2); c.beginPath(); c.ellipse(x + h * 0.14, y, h * 0.34, h * 0.07, 0, 0, 7); c.fill()
      // the trunk and two limbs go into the crown
      c.fillStyle = mix(L.ink, L.c.steppe, L.dark ? 0.35 : 0.18); const w = h * 0.045
      c.beginPath(); c.moveTo(x - w * 1.5, y); c.quadraticCurveTo(x - w * 0.6, y - h * 0.16, x - w * 0.8, y - h * 0.3); c.lineTo(x - flip * h * 0.16 - w * 0.4, y - h * 0.54); c.lineTo(x, y - h * 0.4); c.lineTo(x + flip * h * 0.17, y - h * 0.56); c.lineTo(x + w * 0.8, y - h * 0.28); c.quadraticCurveTo(x + w * 0.5, y - h * 0.14, x + w * 1.7, y); c.closePath(); c.fill()
      // one outline around all the boughs: first every bough a little larger in ink, then the leaves over it
      const line = Math.max(0.55, h * 0.026), edge = new Path2D(), shapes = B.map((b) => { const p = new Path2D(); leaf(b, p, 0); edge.addPath(p); return p })
      c.lineJoin = 'round'; c.strokeStyle = css(L.ink, ink); c.lineWidth = line * 2; c.stroke(edge)
      c.fillStyle = col; shapes.forEach((p) => c.fill(p))
      if (h < 9) return
      // shade under the boughs on the right, light on the left
      c.save(); c.clip(edge, 'nonzero')
      B.forEach((b) => { c.fillStyle = css(L.ink, L.dark ? 0.2 : 0.17); c.beginPath(); c.ellipse(b[0] + b[2] * 0.3, b[1] + b[3] * 0.62, b[2] * 0.85, b[3] * 0.5, 0, 0, 7); c.fill() })
      c.fillStyle = css('#fff6d0', L.dark ? 0.12 : 0.2); B.slice(0, 4).forEach((b) => { c.beginPath(); c.ellipse(b[0] - b[2] * 0.28, b[1] - b[3] * 0.42, b[2] * 0.5, b[3] * 0.34, -0.3, 0, 7); c.fill() })
      c.restore()
      // strokes of the pen: the lower edge of a bough in small arcs
      if (h < 16) return
      c.strokeStyle = css(L.ink, ink * 0.6); c.lineWidth = line * 0.75; c.beginPath()
      for (const b of B) { const n = 3, q = b[2] * 0.3; for (let k = 0; k < n; k++) { const X = b[0] + (k - 1.2) * q * 1.25 + (r() - 0.5) * q * 0.5, Y = b[1] + b[3] * (0.2 + r() * 0.4); c.moveTo(X, Y); c.quadraticCurveTo(X + q * 0.5, Y + q * 0.55, X + q, Y - q * 0.1) } }
      c.stroke()
    },
    pine(c, L, x, y, h, r) {
      const w = h * 0.3
      c.fillStyle = css(L.ink, 0.22); c.beginPath(); c.ellipse(x + w * 0.4, y, w * 1.1, w * 0.32, 0, 0, 7); c.fill()
      c.strokeStyle = L.ink; c.lineWidth = Math.max(0.7, h * 0.05)
      const col = mix(L.c.pine, L.ink, L.dark ? 0.15 : 0.12 + r() * 0.12)
      for (let k = 0; k < 3; k++) { const b = y - h * (0.1 + k * 0.26), q = w * (1 - k * 0.24); c.beginPath(); c.moveTo(x, b - h * 0.42); c.lineTo(x + q, b); c.quadraticCurveTo(x, b + h * 0.07, x - q, b); c.closePath(); c.fillStyle = col; c.fill(); c.globalAlpha = L.dark ? 0.5 : 0.85; c.stroke(); c.globalAlpha = 1 }
    },
    dead(c, L, x, y, h, r) {
      c.fillStyle = css(L.ink, 0.2); c.beginPath(); c.ellipse(x + h * 0.12, y, h * 0.3, h * 0.09, 0, 0, 7); c.fill()
      c.strokeStyle = mix(L.ink, L.c.deadwood, L.dark ? 0.75 : 0.12); c.lineCap = 'round'
      const arm = (X, Y, a, l, w) => { if (l < h * 0.1) return; const nx = X + Math.cos(a) * l, ny = Y + Math.sin(a) * l; c.lineWidth = Math.max(0.6, w); c.beginPath(); c.moveTo(X, Y); c.lineTo(nx, ny); c.stroke(); arm(nx, ny, a - 0.35 - r() * 0.45, l * 0.66, w * 0.68); arm(nx, ny, a + 0.35 + r() * 0.45, l * 0.6, w * 0.68) }
      arm(x, y, -1.57 + (r() - 0.5) * 0.3, h * 0.42, h * 0.085)
    },
    peak(c, L, x, y, h, r, snow) {
      const w = h * (0.62 + r() * 0.16), tip = x + (r() - 0.5) * w * 0.3, base = mix(L.c.mount, '#ffffff', L.dark ? 0.14 : 0.22), mid = tip + w * 0.16
      const L1 = [[x - w, y], [x - w * 0.62, y - h * 0.34], [x - w * 0.42, y - h * 0.46], [tip, y - h]], R1 = [[x + w * 0.4, y - h * 0.55], [x + w * 0.66, y - h * 0.26], [x + w, y]]
      const run = (pts) => pts.forEach((p) => c.lineTo(p[0], p[1]))
      c.beginPath(); c.moveTo(...L1[0]); run(L1.slice(1)); run(R1); c.closePath(); c.fillStyle = base; c.fill()
      c.beginPath(); c.moveTo(tip, y - h); run(R1); c.lineTo(x + w * 0.15, y); c.lineTo(mid + w * 0.1, y - h * 0.4); c.lineTo(mid - w * 0.06, y - h * 0.62); c.closePath(); c.fillStyle = css(mix(L.c.mount, L.ink, 0.62), 0.85); c.fill()
      if (snow) { c.beginPath(); c.moveTo(tip - w * 0.24, y - h * 0.74); c.lineTo(tip, y - h); c.lineTo(tip + w * 0.2, y - h * 0.76); c.lineTo(tip + w * 0.07, y - h * 0.7); c.lineTo(tip - w * 0.03, y - h * 0.8); c.lineTo(tip - w * 0.12, y - h * 0.68); c.closePath(); c.fillStyle = css('#ffffff', L.dark ? 0.85 : 0.75); c.fill() }
      c.strokeStyle = L.ink; c.lineWidth = Math.max(0.8, h * 0.035); c.lineJoin = 'round'; c.beginPath(); c.moveTo(...L1[0]); run(L1.slice(1)); run(R1); c.stroke()
      c.lineWidth = Math.max(0.6, h * 0.02); c.globalAlpha = 0.6; for (let k = 0; k < 3; k++) { const t = 0.3 + k * 0.2; c.beginPath(); c.moveTo(tip + w * t * 0.72, y - h * (1 - t * 0.95)); c.lineTo(tip + w * (t * 0.72 - 0.16), y - h * (0.74 - t * 0.8)); c.stroke() } c.globalAlpha = 1
    },
    hill(c, L, x, y, h) { c.strokeStyle = L.ink; c.globalAlpha = 0.65; c.lineWidth = Math.max(0.7, h * 0.07); c.beginPath(); c.moveTo(x - h, y); c.quadraticCurveTo(x - h * 0.2, y - h * 1.15, x + h, y); c.stroke(); c.lineWidth *= 0.7; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x + h * (0.1 + k * 0.22), y - h * (0.5 - k * 0.13)); c.lineTo(x + h * (0.02 + k * 0.22), y - h * (0.22 - k * 0.06)); c.stroke() } c.globalAlpha = 1 },
    reeds(c, L, x, y, h, r) { c.strokeStyle = L.ink; c.globalAlpha = 0.6; c.lineWidth = Math.max(0.6, h * 0.1); c.beginPath(); c.moveTo(x - h * 0.8, y); c.lineTo(x + h * 0.8, y); for (let k = -2; k <= 2; k++) { c.moveTo(x + k * h * 0.22, y); c.lineTo(x + k * h * 0.34, y - h * (0.6 + r() * 0.5)) } c.stroke(); c.globalAlpha = 1 },
    tuft(c, L, x, y, h) { c.strokeStyle = L.ink; c.globalAlpha = L.dark ? 0.35 : 0.42; c.lineWidth = Math.max(0.5, h * 0.12); c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(x, y); c.lineTo(x + k * h * 0.45, y - h * (k ? 0.7 : 1)) } c.stroke(); c.globalAlpha = 1 },
    dune(c, L, x, y, h) { c.strokeStyle = L.ink; c.globalAlpha = 0.4; c.lineWidth = Math.max(0.6, h * 0.08); c.beginPath(); c.moveTo(x - h, y); c.quadraticCurveTo(x - h * 0.2, y - h * 0.6, x + h * 0.2, y - h * 0.05); c.quadraticCurveTo(x + h * 0.6, y - h * 0.35, x + h, y); c.stroke(); c.globalAlpha = 1 },
    ruin(c, L, x, y, h, r) {
      const st = mix(L.c.ruins, '#ffffff', L.dark ? 0.1 : 0.2); c.strokeStyle = L.ink; c.lineWidth = Math.max(0.7, h * 0.05)
      for (let k = 0; k < 2 + r() * 2; k++) { const X = x + (k - 1) * h * 0.42, w = h * 0.2, t = h * (0.45 + r() * 0.5); c.fillStyle = st; c.beginPath(); c.moveTo(X, y); c.lineTo(X, y - t); c.lineTo(X + w * 0.4, y - t * 0.86); c.lineTo(X + w * 0.7, y - t * 1.05); c.lineTo(X + w, y - t * 0.9); c.lineTo(X + w, y); c.closePath(); c.fill(); c.stroke(); c.fillStyle = css(L.ink, 0.35); c.fillRect(X + w * 0.6, y - t * 0.85, w * 0.4, t * 0.85) }
      c.fillStyle = css(L.ink, 0.55); for (let k = 0; k < 4; k++) c.fillRect(x + (r() - 0.5) * h * 1.3, y + r() * h * 0.15, h * 0.08, h * 0.06)
    },
    crack(c, L, x, y, h, r) { const pts = [[x, y]]; for (let k = 0; k < 4; k++) { x += (r() - 0.4) * h * 0.7; y += (r() - 0.5) * h * 0.6; pts.push([x, y]) } for (const [w, col] of [[h * 0.22, 'rgba(200,70,20,.28)'], [h * 0.07, L.dark ? '#ff8a3c' : '#a8401c']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke() } },
    rows(c, L, x, y, h) { c.strokeStyle = L.ink; c.globalAlpha = 0.32; c.lineWidth = Math.max(0.5, h * 0.05); c.beginPath(); for (let k = 0; k < 4; k++) { c.moveTo(x - h, y - k * h * 0.4); c.lineTo(x + h, y - h * 0.5 - k * h * 0.4) } c.stroke(); c.globalAlpha = 1 },
  }

  // What grows on a cell: [draw, height in cells, how many].
  const GROW = {
    forest: [['tree', 0.72, 3.1], ['tuft', 0.12, 0.5]], pine: [['pine', 0.62, 4.4]], deadwood: [['dead', 0.6, 2.2], ['pine', 0.5, 0.9]], mount: [['peak', 1.05, 1.05], ['hill', 0.22, 0.35]], hill: [['hill', 0.34, 1.1], ['tuft', 0.13, 0.6]],
    swamp: [['reeds', 0.2, 1.8], ['dead', 0.42, 0.22]], grass: [['tuft', 0.12, 0.7], ['tree', 0.62, 0.1]], steppe: [['tuft', 0.12, 0.6], ['hill', 0.2, 0.07]], sand: [['dune', 0.26, 0.6]],
    ruins: [['ruin', 0.46, 0.75]], volcano: [['crack', 0.5, 0.9]], snow: [['dune', 0.22, 0.35], ['pine', 0.45, 0.2]], field: [['rows', 0.3, 0.9]],
  }

  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  /** A river or a road: smooth curves through the cells, the joints between cells stand where the seed puts them. */
  function lines(c, W, x0, y0, n, S, test, joins, strokes, wob) {
    const path = new Path2D(), joint = (x, y, dx, dy) => { const ex = dx < 0 ? x - 1 : x, ey = dy < 0 ? y - 1 : y, v = (hash(ex * 2 + (dx ? 1 : 0), ey * 2 + (dy ? 1 : 0), W.seed + 31) - 0.5) * wob; return [(x + 0.5 + dx / 2 + (dy ? v : 0) - x0) * S, (y + 0.5 + dy / 2 + (dx ? v : 0) - y0) * S] }
    for (let y = y0 - 1; y <= y0 + n; y++) for (let x = x0 - 1; x <= x0 + n; x++) {
      if (!test(x, y)) continue
      const ends = DIRS.filter(([dx, dy]) => joins(x + dx, y + dy)).map(([dx, dy]) => joint(x, y, dx, dy)), m = [(x + 0.5 + (hash(x, y, W.seed + 41) - 0.5) * wob - x0) * S, (y + 0.5 + (hash(x, y, W.seed + 43) - 0.5) * wob - y0) * S]
      if (!ends.length) continue
      if (ends.length === 1) { path.moveTo(...ends[0]); path.lineTo(...m) }
      for (let k = 1; k < ends.length; k++) { path.moveTo(...ends[0]); path.quadraticCurveTo(m[0], m[1], ends[k][0], ends[k][1]) }
    }
    c.lineCap = 'round'; c.lineJoin = 'round'
    for (const [w, col, dash] of strokes) { c.strokeStyle = col; c.lineWidth = w * S; c.setLineDash(dash ? dash.map((v) => v * S) : []); c.stroke(path) }
    c.setLineDash([])
  }

  /** Walls of a shooter map: a light edge where a wall meets the floor. */
  function edges(c, W, L, x0, y0, n, S) {
    const solid = (x, y) => { const k = W.kind(x, y); return k === 'wall' ? 2 : k === 'crate' ? 1 : 0 }
    c.lineCap = 'square'
    for (const [lv, col, w] of [[2, L === null ? '#fff' : css('#ffffff', 0.62), 0.11], [1, css('#ffffff', 0.28), 0.07]]) {
      c.strokeStyle = col; c.lineWidth = Math.max(1, w * S); c.beginPath()
      for (let y = y0 - 1; y <= y0 + n; y++) for (let x = x0 - 1; x <= x0 + n; x++) { const a = solid(x, y); for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = solid(x + dx, y + dy); if (a === b || Math.max(a, b) !== lv) continue; const X = (x + dx - x0) * S, Y = (y + dy - y0) * S; c.moveTo(X, Y); c.lineTo(X + (dx ? 0 : S), Y + (dx ? S : 0)) } }
      c.stroke()
    }
  }

  /** A square piece of the world, n x n cells from (x0, y0), S px per cell, as a canvas. */
  function piece(W, L, x0, y0, n, S) {
    const px = Math.round(n * S), cv = canvas(px, px), c = cv.getContext('2d', { willReadFrequently: false })
    // a large piece gets its ground at half size: spots of paint do not need more
    const gs = !L.flat && S > 40 ? 0.5 : 1, g = gs === 1 ? cv : canvas(px * gs, px * gs), gx = gs === 1 ? c : g.getContext('2d')
    groundPixels(gx, W, L, x0, y0, n, g.width, g.width / n)
    if (g !== cv) { c.imageSmoothingQuality = 'high'; c.drawImage(g, 0, 0, px, px) }
    const K = (x, y) => W.kind(x, y), wet = (x, y) => W.river(x, y) || K(x, y) === 'water'
    if (W.hasRiver) lines(c, W, x0, y0, n, S, W.river, wet, L.flat ? [[0.34, L.river]] : [[0.4, css(L.ink, L.dark ? 0.4 : 0.75)], [0.31, L.river], [0.07, css('#ffffff', 0.22)]], 0.3)
    if (L.flat) edges(c, W, L, x0, y0, n, S)
    const list = []
    if (!L.flat && S >= 7) for (let y = y0 - 2; y <= y0 + n + 1; y++) for (let x = x0 - 1; x <= x0 + n; x++) {
      const grow = GROW[K(x, y)]; if (!grow || W.road(x, y) && K(x, y) === 'mount' || W.river(x, y)) continue
      const r = rngOf(x, y, W.seed + 17), busy = W.road(x, y)
      for (const [name, h, count] of grow) {
        const m = Math.floor(count) + (r() < count % 1 ? 1 : 0)
        for (let k = 0; k < m; k++) {
          let X = x + r(), Y = y + 0.1 + r() * 0.98; const H = h * (0.78 + r() * 0.44)
          if (name === 'peak') { if ((x + y) % 2 && r() < 0.45) continue; X = x + 0.5 + (r() - 0.5) * 0.7; Y = y + 0.55 + r() * 0.5 }
          if (busy && Math.abs(Y - H * 0.3 - y - 0.5) < 0.32 && Math.abs(X - x - 0.5) < 0.3) continue // the road stays open
          if (W.taken(X, Y)) continue
          const q = rngOf(x * 31 + k, y * 17, W.seed + name.length)
          list.push([Y, () => ART[name](c, L, (X - x0) * S, (Y - y0) * S, H * S, q, name === 'peak' ? H > 0.98 : false)])
        }
      }
    }
    if (W.hasRoad) lines(c, W, x0, y0, n, S, W.road, W.road, L.flat ? [[0.22, L.road]] : L.dark ? [[0.2, css(L.ink, 0.55)], [0.13, L.road]] : [[0.13, css(L.paper[0], 0.75)], [0.075, L.road, [0.22, 0.13]]], 0.26)
    for (let y = y0 - 1; y <= y0 + n; y++) for (let x = x0 - 1; x <= x0 + n; x++) if (W.road(x, y) && wet(x, y)) {
      const across = W.road(x + 1, y) || W.road(x - 1, y); c.save(); c.translate((x + 0.5 - x0) * S, (y + 0.5 - y0) * S); if (!across) c.rotate(Math.PI / 2)
      c.fillStyle = L.dark ? '#8a6c48' : mix(L.road, '#ffffff', 0.25); c.strokeStyle = L.ink; c.lineWidth = Math.max(0.8, S * 0.03); c.fillRect(-S * 0.3, -S * 0.13, S * 0.6, S * 0.26); c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo(k * S * 0.12, -S * 0.13); c.lineTo(k * S * 0.12, S * 0.13) } c.moveTo(-S * 0.34, -S * 0.13); c.lineTo(S * 0.34, -S * 0.13); c.moveTo(-S * 0.34, S * 0.13); c.lineTo(S * 0.34, S * 0.13); c.stroke(); c.restore()
    }
    list.sort((a, b) => a[0] - b[0]).forEach((f) => f[1]())
    return cv
  }

  G.mapArt = { LOOKS, lookOf, kindOf, paper, piece, hash, noise, css, mix, canvas }
})(typeof window !== 'undefined' ? window : globalThis)
