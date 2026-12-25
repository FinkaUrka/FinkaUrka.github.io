/*
 * genre-fps-tac-stage-paint.js: the textures of the lobby set of a tactical match (genre-fps-tac-stage.js), painted
 * on canvases: brick, plaster, ribbed metal, concrete slabs, paving, crate planks, sandbag cloth, the sky, a soft
 * glow, a haze band and the letter of a site. Browser only (without document every painter answers null).
 *
 *   const P = stagePaint(THREE)       P.tex(name, repeatX, repeatY) -> THREE.CanvasTexture (cached per name)
 *   P.letter(ch, color)               the stencil of a site letter on a dark plate
 * Names: brick, plaster, rib, ribRed, ribBlue, concrete, paving, slab, crate, planks, sack, drum, skyTown, skyDepot, glow,
 * haze, shade, plate, plateLight, window.
 */
const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)

function canvas(w, h, fn) {
  const doc = globalThis.document
  if (!doc || !doc.createElement) return null
  try {
    const c = doc.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext && c.getContext('2d')
    if (!g) return null
    fn(g, w, h)
    return c
  } catch (e) { console.warn('[fps] lobby paint', e); return null }
}
// Specks and soft dark blots over a base: the dirt that makes a plain colour a surface.
function grime(g, w, h, rnd, n, blots, a) {
  for (let i = 0; i < n; i++) { const v = Math.round(30 + rnd() * 160); g.fillStyle = `rgba(${v},${v},${v},${0.05 + rnd() * 0.07})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2) }
  for (let i = 0; i < blots; i++) {
    const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * w * 0.12, gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2)
  }
}
// Darker towards the foot of a wall (rain and street dirt).
function foot(g, w, h, k) { const gr = g.createLinearGradient(0, h * 0.55, 0, h); gr.addColorStop(0, 'rgba(20,14,8,0)'); gr.addColorStop(1, `rgba(20,14,8,${k})`); g.fillStyle = gr; g.fillRect(0, 0, w, h) }

const PAINTERS = {
  // Brick courses with mortar, each brick its own tone, soot at the foot.
  brick: [512, 512, (g, w, h) => {
    const rnd = lcg(11), bw = 64, bh = 24
    g.fillStyle = '#6f675e'; g.fillRect(0, 0, w, h)
    for (let row = 0; row * bh < h; row++) for (let x = (row % 2) * -bw / 2; x < w; x += bw) {
      const r = 118 + rnd() * 50, gg = 58 + rnd() * 26, b = 44 + rnd() * 18, k = 0.85 + rnd() * 0.25
      g.fillStyle = `rgb(${Math.round(r * k)},${Math.round(gg * k)},${Math.round(b * k)})`
      g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4)
      g.fillStyle = 'rgba(255,230,200,.07)'; g.fillRect(x + 2, row * bh + 2, bw - 4, 3)
    }
    grime(g, w, h, rnd, 3000, 6, 0.18); foot(g, w, h, 0.45)
  }],
  // Plaster: warm off-white with patches, cracks and a darker band of dirt.
  plaster: [512, 512, (g, w, h) => {
    const rnd = lcg(5)
    g.fillStyle = '#b9ab95'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,245,225' : '90,70,50'},${0.04 + rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 40 + rnd() * 160, 30 + rnd() * 120) }
    g.strokeStyle = 'rgba(60,45,30,.35)'; g.lineWidth = 1
    for (let i = 0; i < 7; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 30; y += 8 + rnd() * 16; g.lineTo(x, y) } g.stroke() }
    grime(g, w, h, rnd, 2500, 8, 0.12); foot(g, w, h, 0.5)
  }],
  // Ribbed metal sheet: vertical ribs, a seam, rust runs.
  rib: [256, 256, (g, w, h) => ribs(g, w, h, '#5e6f7a', 3)],
  ribRed: [256, 256, (g, w, h) => ribs(g, w, h, '#8e3a2c', 9)],
  ribBlue: [256, 256, (g, w, h) => ribs(g, w, h, '#2f5878', 13)],
  // Concrete: slabs 2 m with seams, oil stains, a yellow line along one edge.
  concrete: [512, 512, (g, w, h) => {
    const rnd = lcg(7)
    g.fillStyle = '#7d7a73'; g.fillRect(0, 0, w, h)
    grime(g, w, h, rnd, 5000, 9, 0.2)
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2
    for (let k = 0; k <= w; k += w / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke() }
    g.fillStyle = 'rgba(214,170,40,.8)'; g.fillRect(w * 0.47, 0, 14, h)
    grime(g, w, h, rnd, 800, 3, 0.12)
  }],
  // Paving stones: rows of cut stones with dark gaps.
  paving: [512, 512, (g, w, h) => {
    const rnd = lcg(3), sw = 64, sh = 42
    g.fillStyle = '#3c3a37'; g.fillRect(0, 0, w, h)
    for (let row = 0; row * sh < h; row++) for (let x = (row % 2) * -sw / 2; x < w; x += sw) {
      const v = 92 + rnd() * 34
      g.fillStyle = `rgb(${Math.round(v * 1.04)},${Math.round(v)},${Math.round(v * 0.92)})`
      g.fillRect(x + 3, row * sh + 3, sw - 6, sh - 6)
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 3, row * sh + 3, sw - 6, 4)
    }
    grime(g, w, h, rnd, 3500, 10, 0.25)
  }],
  // Big concrete wall slabs (the lower band of a depot wall).
  slab: [256, 256, (g, w, h) => {
    const rnd = lcg(19)
    g.fillStyle = '#8a877f'; g.fillRect(0, 0, w, h)
    grime(g, w, h, rnd, 2500, 5, 0.22)
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, w, 3); g.fillRect(w / 2 - 1, 0, 3, h)
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(18 + i * 30, 22, 3, 0, 7); g.fill() }
    foot(g, w, h, 0.5)
  }],
  // Bare planks (the crates of the depot map on a weak device): boards across with gaps and grain, no frame.
  planks: [128, 128, (g, w, h) => {
    const rnd = lcg(29)
    g.fillStyle = '#8c6a3f'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += h / 4) {
      const k = 0.85 + rnd() * 0.25
      g.fillStyle = `rgb(${Math.round(140 * k)},${Math.round(104 * k)},${Math.round(62 * k)})`
      g.fillRect(0, y + 1, w, h / 4 - 2)
      g.fillStyle = 'rgba(40,25,10,.55)'; g.fillRect(0, y, w, 2)
      g.strokeStyle = 'rgba(70,45,20,.35)'; g.lineWidth = 1
      for (let i = 0; i < 4; i++) { const yy = y + 3 + rnd() * (h / 4 - 6); g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + (rnd() - 0.5) * 4, w * 0.7, yy + (rnd() - 0.5) * 4, w, yy); g.stroke() }
      g.fillStyle = 'rgba(40,25,10,.45)'; g.fillRect(Math.round(rnd() * w), y + 1, 2, h / 4 - 2)
    }
  }],
  // Crate: planks with grain, a dark frame, a diagonal brace and a stencil.
  crate: [256, 256, (g, w, h) => {
    const rnd = lcg(23)
    g.fillStyle = '#8c6a3f'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += h / 5) {
      // one hue, only the lightness differs (a hue step per plank reads as colour bands under warm light)
      const k = 0.88 + rnd() * 0.2
      g.fillStyle = `rgb(${Math.round(140 * k)},${Math.round(104 * k)},${Math.round(62 * k)})`
      g.fillRect(0, y + 1, w, h / 5 - 2)
      g.strokeStyle = 'rgba(70,45,20,.35)'; g.lineWidth = 1
      for (let k = 0; k < 6; k++) { const yy = y + 4 + rnd() * (h / 5 - 8); g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + (rnd() - 0.5) * 6, w * 0.7, yy + (rnd() - 0.5) * 6, w, yy); g.stroke() }
    }
    g.strokeStyle = '#4e3519'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22)
    g.lineWidth = 18; g.beginPath(); g.moveTo(20, h - 20); g.lineTo(w - 20, 20); g.stroke()
    g.fillStyle = 'rgba(25,20,15,.55)'; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('7.62', w * 0.32, h * 0.38)
    grime(g, w, h, rnd, 900, 4, 0.2)
  }],
  // Sandbag cloth: woven, a seam across.
  sack: [128, 128, (g, w, h) => {
    const rnd = lcg(31)
    g.fillStyle = '#a5946e'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(60,48,30,${0.08 + rnd() * 0.08})`; g.fillRect(0, y, w, 1) }
    for (let x = 0; x < w; x += 3) { g.fillStyle = 'rgba(255,240,210,.05)'; g.fillRect(x, 0, 1, h) }
    g.fillStyle = 'rgba(50,38,22,.4)'; g.fillRect(0, h / 2 - 2, w, 3)
    grime(g, w, h, rnd, 300, 3, 0.2)
  }],
  // Oil drum side: ribs and chipped paint.
  drum: [128, 128, (g, w, h) => {
    const rnd = lcg(41)
    g.fillStyle = '#2f5a7a'; g.fillRect(0, 0, w, h)
    for (const y of [0.18, 0.5, 0.82]) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h * y - 3, w, 3); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, h * y, w, 2) }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,70,40,${0.3 + rnd() * 0.4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 4, 1 + rnd() * 3) }
  }],
  skyTown: [8, 256, (g, w, h) => sky(g, w, h, [[0, '#33405a'], [0.45, '#7c7f8c'], [0.72, '#d4a273'], [1, '#e9c79c']])],
  skyDepot: [8, 256, (g, w, h) => sky(g, w, h, [[0, '#1c2733'], [0.5, '#4a5d6b'], [0.78, '#9aa9ae'], [1, '#c9b48c']])],
  // A soft round glow (lamps, the contact shadow uses shade).
  glow: [128, 128, (g, w, h) => radial(g, w, h, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']])],
  shade: [128, 128, (g, w, h) => radial(g, w, h, [[0, 'rgba(0,0,0,.8)'], [0.45, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']])],
  // Haze: a band brighter in the middle and fading up and to the sides.
  haze: [128, 128, (g, w, h) => {
    const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, 'rgba(255,255,255,0)'); a.addColorStop(0.65, 'rgba(255,255,255,.8)'); a.addColorStop(1, 'rgba(255,255,255,.35)')
    g.fillStyle = a; g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'destination-in'
    const b = g.createLinearGradient(0, 0, w, 0); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(0.5, 'rgba(0,0,0,1)'); b.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = b; g.fillRect(0, 0, w, h)
  }],
  // The plate of a gun card: a lit middle, darker corners, a soft floor line.
  plate: [256, 144, (g, w, h) => {
    radial(g, w, h, [[0, '#6c7888'], [0.55, '#3f4753'], [1, '#22272e']])
    const f = g.createLinearGradient(0, h * 0.72, 0, h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = f; g.fillRect(0, 0, w, h)
  }],
  // Windows of the far houses: dark panes in a grid, a few lit.
  window: [128, 128, (g, w, h) => {
    const rnd = lcg(53)
    g.fillStyle = '#9a8f80'; g.fillRect(0, 0, w, h)
    for (let y = 10; y < h; y += 32) for (let x = 10; x < w; x += 30) { g.fillStyle = rnd() < 0.18 ? '#e8c27a' : '#2a3038'; g.fillRect(x, y, 16, 20) }
  }],
}
function ribs(g, w, h, base, seed) {
  const rnd = lcg(seed)
  g.fillStyle = base; g.fillRect(0, 0, w, h)
  for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.45, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(255,255,255,.08)'); g.fillStyle = gr; g.fillRect(x, 0, 16, h) }
  for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h * 0.6, l = 20 + rnd() * 60, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(120,60,25,.45)'); gr.addColorStop(1, 'rgba(120,60,25,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + rnd() * 3, l) }
  grime(g, w, h, rnd, 900, 3, 0.18)
}
function sky(g, w, h, stops) { const a = g.createLinearGradient(0, 0, 0, h); for (const [k, c] of stops) a.addColorStop(k, c); g.fillStyle = a; g.fillRect(0, 0, w, h) }
function radial(g, w, h, stops) { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [k, c] of stops) r.addColorStop(k, c); g.fillStyle = r; g.fillRect(0, 0, w, h) }

export function stagePaint(THREE) {
  const cache = new Map()
  const wrap = (cv, rx, ry) => {
    if (!cv) return null
    const t = new THREE.CanvasTexture(cv)
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    if (rx || ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1) }
    return t
  }
  return {
    tex(name, rx, ry) {
      const key = name + '|' + (rx || 0) + '|' + (ry || 0)
      if (cache.has(key)) return cache.get(key)
      const p = PAINTERS[name], t = p ? wrap(canvas(p[0], p[1], p[2]), rx, ry) : null
      cache.set(key, t)
      return t
    },
    // A site letter as on the walls of the map: yellow, a dark outline, on a dark plate with a worn edge.
    letter(ch, color) {
      const key = 'letter|' + ch + '|' + color
      if (cache.has(key)) return cache.get(key)
      const t = wrap(canvas(256, 256, (g, w, h) => {
        g.fillStyle = '#1d2026'; g.fillRect(0, 0, w, h)
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16)
        g.font = '900 200px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
        g.lineWidth = 14; g.strokeStyle = 'rgba(10,10,12,.95)'; g.strokeText(ch, w / 2, h / 2 + 10)
        g.fillStyle = color; g.fillText(ch, w / 2, h / 2 + 10)
        grime(g, w, h, lcg(61), 900, 4, 0.25)
      }))
      cache.set(key, t)
      return t
    },
  }
}
