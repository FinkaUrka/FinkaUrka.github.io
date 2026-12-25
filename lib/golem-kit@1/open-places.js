// Places of the open kit (open.js): a scene painted on canvas for any screen size, outside (sky, two ridges, ground) or inside (wall,
// skirting, floor), with things of the picture family standing in it. Data only: one row per place, the painter is common.
// Far layer and ground repeat without a seam, so a long level scrolls over the same scene.

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') }
const rgba = (c, a) => 'rgba(' + hex(c).join(',') + ',' + a + ')'
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } }

// sky [top, horizon], far [back ridge, front ridge] colours, ridge shape, ground [top, body], sun [x, y, colour] in shares of the screen.
// props: [picture, x share, height share, base: 0 stands on the ground, 'c' stands on the counter or desk, a number: its middle hangs at this share of the wall, parallax 0.4..1]
export const SCENES = {
  park: { sky: ['#4aa8f0', '#d4f1ff'], far: ['#9fd3c0', '#6cc08a'], shape: 'hills', ground: ['#7ed068', '#4a9a52'], sun: [0.8, 0.16, '#fff4b8'], clouds: 4, props: [['tree', 0.06, 0.34, 0, 0.8], ['tree', 0.93, 0.4, 0, 0.8], ['flower', 0.22, 0.07, 0, 1], ['flower', 0.7, 0.06, 0, 1], ['fountain', 0.5, 0.2, 0, 0.6]] },
  street: { sky: ['#58b0f2', '#ffe9d2'], far: ['#b9cbe6', '#93a9d0'], shape: 'city', ground: ['#b9b6c6', '#767389'], sun: [0.2, 0.15, '#fff4c8'], clouds: 3, road: true, props: [['house', 0.1, 0.32, 0, 0.8], ['shop', 0.86, 0.3, 0, 0.8], ['tree', 0.3, 0.26, 0, 0.8], ['trafficlight', 0.68, 0.22, 0, 1]] },
  forest: { sky: ['#5fb6c8', '#e2f6dc'], far: ['#7fb9a0', '#3f8a62'], shape: 'firs', ground: ['#6bb058', '#3a6b42'], sun: [0.3, 0.14, '#fdffd0'], clouds: 2, props: [['pine', 0.05, 0.46, 0, 0.7], ['tree', 0.2, 0.34, 0, 0.8], ['pine', 0.9, 0.5, 0, 0.7], ['mushroom', 0.34, 0.07, 0, 1], ['rock', 0.72, 0.08, 0, 1]] },
  mountains: { sky: ['#4a98e8', '#e6f4ff'], far: ['#a9bcdc', '#7f95bd'], shape: 'peaks', ground: ['#86b86a', '#5a7a4c'], sun: [0.78, 0.14, '#fff6cc'], clouds: 4, props: [['pine', 0.08, 0.36, 0, 0.8], ['rock', 0.82, 0.1, 0, 1], ['pine', 0.94, 0.28, 0, 0.8]] },
  snow: { sky: ['#6fa8e6', '#eef6ff'], far: ['#c3d6ee', '#a4bfe0'], shape: 'peaks', ground: ['#f7fbff', '#b9d0ea'], sun: [0.25, 0.14, '#ffffff'], clouds: 3, fall: 'snow', props: [['pine', 0.07, 0.4, 0, 0.8], ['snowman', 0.84, 0.2, 0, 1], ['pine', 0.95, 0.34, 0, 0.8]] },
  beach: { sky: ['#3aa6f2', '#dff7ff'], far: ['#4fb6e8', '#2f95d8'], shape: 'sea', ground: ['#f7dfa0', '#dcb46c'], sun: [0.76, 0.15, '#fff6c0'], clouds: 3, props: [['palm', 0.08, 0.46, 0, 0.9], ['palm', 0.94, 0.38, 0, 0.8], ['shell', 0.3, 0.05, 0, 1], ['sailboat', 0.62, 0.12, 0.74, 0.4]] },
  desert: { sky: ['#5ab4ee', '#ffe9c4'], far: ['#ecb987', '#d99a62'], shape: 'dunes', ground: ['#f2cf8c', '#c8924e'], sun: [0.5, 0.15, '#fff3c0'], clouds: 1, props: [['cactus', 0.1, 0.28, 0, 0.9], ['cactus', 0.88, 0.2, 0, 1], ['bone', 0.34, 0.05, 0, 1]] },
  sea: { sky: ['#0b6fb8', '#1fb4d6'], far: ['#1389b8', '#0f6d9c'], shape: 'hills', ground: ['#f0dca4', '#b99a68'], rays: '#bff4ff', bubbles: true, props: [['coral', 0.08, 0.22, 0, 0.9], ['coral', 0.9, 0.18, 0, 1], ['shell', 0.36, 0.06, 0, 1], ['rock', 0.7, 0.1, 0, 0.9]] },
  night: { sky: ['#111a44', '#4b4f9a'], far: ['#2d3470', '#1f2654'], shape: 'hills', ground: ['#3a5a6a', '#1f3346'], stars: 90, moon: [0.78, 0.16], props: [['tree', 0.07, 0.34, 0, 0.8], ['house', 0.88, 0.28, 0, 0.7], ['tent', 0.3, 0.16, 0, 0.9]] },
  space: { sky: ['#0b0b2a', '#3a1f6a'], far: ['#4a3a86', '#2f2560'], shape: 'crater', ground: ['#8d86b0', '#4a4470'], stars: 170, nebula: ['#ff5fa8', '#4fd0ff'], props: [['planet', 0.8, 0.24, 0.3, 0.2], ['earth', 0.16, 0.14, 0.24, 0.15], ['rock', 0.3, 0.07, 0, 1]] },
  hell: { sky: ['#3a0a12', '#f2662a'], far: ['#8a2a22', '#4a1418'], shape: 'peaks', ground: ['#8a4030', '#3a1418'], embers: true, lava: true, props: [['volcano', 0.8, 0.36, 0, 0.5], ['skull', 0.16, 0.08, 0, 1], ['rock', 0.9, 0.1, 0, 1], ['fire', 0.34, 0.12, 0, 0.9]] },
  arena: { sky: ['#1b2350', '#5a4fb0'], far: ['#3a3f86', '#2a2d66'], shape: 'crowd', ground: ['#d9b184', '#9a6c48'], lights: true, props: [['trophy', 0.5, 0.14, 0.4, 0.3]] },
  stage: { sky: ['#2a0f3a', '#7a2a6a'], far: ['#8a2440', '#6a1830'], shape: 'curtain', ground: ['#c98a52', '#7a4a2c'], lights: true, planks: true, props: [['mic', 0.12, 0.2, 0, 1], ['drum', 0.88, 0.2, 0, 1]] },
  // inside: wall [top, bottom], pattern, floor [near wall, near the player]
  room: { wall: ['#ffd9a8', '#ffc48c'], pattern: 'stripes', floor: ['#c98b5a', '#9a5f3a'], planks: true, props: [['window', 0.24, 0.26, 0.5, 0.5], ['picture', 0.56, 0.16, 0.44, 0.5], ['sofa', 0.82, 0.3, 0, 0.8], ['pot', 0.07, 0.2, 0, 0.9]] },
  bedroom: { wall: ['#b9c8ff', '#9fb0f2'], pattern: 'stars', floor: ['#b98a6a', '#86593f'], planks: true, rug: '#ff9fb8', props: [['window', 0.2, 0.27, 0.5, 0.5], ['bed', 0.84, 0.26, 0, 0.8], ['teddy', 0.1, 0.13, 0, 1], ['picture', 0.6, 0.14, 0.42, 0.5]] },
  kitchen: { wall: ['#d4f2ea', '#b4e2d8'], pattern: 'tiles', floor: ['#f2e2c8', '#c9a880'], tiles: true, counter: '#c98b5a', props: [['window', 0.5, 0.24, 0.46, 0.5], ['pan', 0.14, 0.11, 0.4, 0.5], ['pot', 0.9, 0.16, 'c', 0.5], ['soup', 0.18, 0.11, 'c', 0.5], ['bread', 0.78, 0.09, 'c', 0.5]] },
  lab: { wall: ['#dcebf8', '#b7cfe6'], pattern: 'panels', floor: ['#a9b8cc', '#6f8099'], tiles: true, counter: '#8fa3bd', props: [['flask', 0.14, 0.15, 'c', 0.5], ['microscope', 0.86, 0.17, 'c', 0.5], ['tube', 0.3, 0.1, 'c', 0.5], ['computer', 0.7, 0.15, 'c', 0.5], ['atom', 0.5, 0.13, 0.32, 0.5]] },
  school: { wall: ['#fdf0cc', '#f5dfa8'], pattern: 'plain', floor: ['#d0a070', '#9a6c44'], planks: true, board: '#2f6a52', desks: [[0.02, 0.2], [0.82, 0.99]], counter: '#b9814e', props: [['openbook', 0.1, 0.1, 'c', 0.6], ['earth', 0.92, 0.14, 'c', 0.6]] },
  office: { wall: ['#dfe6f2', '#c2cde2'], pattern: 'panels', floor: ['#8d97b0', '#5f6884'], tiles: true, desks: [[0.7, 0.97]], counter: '#8a93ac', props: [['window', 0.24, 0.3, 0.5, 0.5], ['chart', 0.58, 0.15, 0.42, 0.5], ['computer', 0.84, 0.2, 'c', 0.7], ['pot', 0.08, 0.2, 0, 0.9]] },
  shop: { wall: ['#ffe3c2', '#ffcf9a'], pattern: 'stripes', floor: ['#e8d0b0', '#b08a62'], tiles: true, awning: '#e8505a', shelf: ['apple', 'bread', 'cheese', 'milk', 'candy', 'honey', 'juice', 'cake'], props: [['cart', 0.1, 0.18, 0, 0.9], ['shopbag', 0.92, 0.14, 0, 0.9]] },
  garage: { wall: ['#aab4c6', '#828da6'], pattern: 'bricks', floor: ['#7d8496', '#4d5366'], tiles: true, props: [['toolbox', 0.1, 0.13, 0, 1], ['car', 0.84, 0.24, 0, 0.8], ['wrench', 0.3, 0.12, 0.4, 0.5], ['barrel', 0.58, 0.18, 0, 0.8]] },
  castle: { wall: ['#8f86a8', '#6a6088'], pattern: 'stones', floor: ['#7a7094', '#453e60'], tiles: true, rug: '#c23a4a', torches: true, props: [['shield', 0.5, 0.18, 0.38, 0.5], ['swords', 0.2, 0.15, 0.4, 0.5]] },
  dungeon: { wall: ['#4a4660', '#2c2940'], pattern: 'stones', floor: ['#4f4a66', '#262338'], tiles: true, torches: true, props: [['web', 0.06, 0.16, 0.2, 0.5], ['bone', 0.3, 0.06, 0, 1], ['barrel', 0.9, 0.2, 0, 0.9], ['skull', 0.72, 0.08, 0, 1]] },
}
export const sceneFor = (id) => SCENES[id] || null
export const isInside = (id) => !!(SCENES[id] && SCENES[id].wall)
/** Where the feet stand: a share of the height. */
export const groundShare = (id, W, H) => (H > W * 1.15 ? 0.76 : isInside(id) ? 0.8 : 0.8)

function vgrad(x, y0, y1, a, b) { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g }
function glow(x, cx, cy, r, color, a) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r) }
function cloud(x, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.scale(s, s)
  for (const [dx, dy, r, a] of [[0, 8, 40, 0.5], [-34, 10, 24, 0.8], [34, 10, 26, 0.8], [-12, -6, 30, 0.95], [16, -4, 26, 0.95]]) { const g = x.createRadialGradient(dx, dy - r * 0.4, r * 0.1, dx, dy, r); g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(0.75, 'rgba(255,255,255,' + a * 0.8 + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(dx, dy, r, 0, 7); x.fill() }
  x.restore()
}

/** Everything that never moves: sky or wall, sun, stars, clouds, window light. */
export function paintBack(x, W, H, id, groundY) {
  const S = SCENES[id], R = rng(id.length * 7919 + 17), m = Math.min(W, H)
  if (S.wall) return paintWall(x, W, H, S, groundY, R, m)
  x.fillStyle = vgrad(x, 0, groundY, S.sky[0], S.sky[1]); x.fillRect(0, 0, W, H)
  if (S.nebula) S.nebula.forEach((c, i) => glow(x, W * (0.3 + i * 0.45), groundY * (0.5 - i * 0.2), m * 0.6, c, 0.28))
  for (let i = 0; i < (S.stars || 0); i++) { x.fillStyle = 'rgba(255,255,255,' + (0.3 + R() * 0.7).toFixed(2) + ')'; const r = R() < 0.1 ? 2.2 : 1.1; x.beginPath(); x.arc(R() * W, R() * groundY, r * Math.max(1, m / 700), 0, 7); x.fill() }
  if (S.sun) { glow(x, W * S.sun[0], groundY * S.sun[1] * 1.3, m * 0.42, S.sun[2], 0.75); x.fillStyle = S.sun[2]; x.beginPath(); x.arc(W * S.sun[0], groundY * S.sun[1] * 1.3, m * 0.06, 0, 7); x.fill() }
  if (S.moon) { glow(x, W * S.moon[0], groundY * S.moon[1] * 1.3, m * 0.3, '#fff6cf', 0.5); x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(W * S.moon[0], groundY * S.moon[1] * 1.3, m * 0.065, 0, 7); x.fill() }
  if (S.rays) for (let i = 0; i < 6; i++) { const a = W * (0.05 + i * 0.18), w = m * (0.05 + R() * 0.08); const g = x.createLinearGradient(0, 0, 0, groundY); g.addColorStop(0, rgba(S.rays, 0.34)); g.addColorStop(1, rgba(S.rays, 0)); x.fillStyle = g; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + w, 0); x.lineTo(a + w * 2.6 - m * 0.2, groundY); x.lineTo(a - m * 0.25, groundY); x.fill() }
  if (S.lights) for (const k of [0.18, 0.5, 0.82]) { const g = x.createLinearGradient(0, 0, 0, groundY); g.addColorStop(0, 'rgba(255,240,190,.5)'); g.addColorStop(1, 'rgba(255,240,190,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(W * k - 8, 0); x.lineTo(W * k + 8, 0); x.lineTo(W * k + m * 0.28, groundY); x.lineTo(W * k - m * 0.28, groundY); x.fill() }
  for (let i = 0; i < (S.clouds || 0); i++) cloud(x, W * ((i + 0.3 + R() * 0.4) / S.clouds), groundY * (0.1 + R() * 0.3), (m / 620) * (0.7 + R() * 0.6))
  if (S.embers) glow(x, W * 0.5, groundY, m * 0.8, '#ff8a2a', 0.45)
}

function paintWall(x, W, H, S, gy, R, m) {
  x.fillStyle = vgrad(x, 0, gy, S.wall[0], S.wall[1]); x.fillRect(0, 0, W, gy)
  const dark = mix(S.wall[1], '#2a2036', 0.35), light = mix(S.wall[0], '#ffffff', 0.5), u = m / 12
  x.save(); x.beginPath(); x.rect(0, 0, W, gy); x.clip()
  if (S.pattern === 'stripes') { x.fillStyle = rgba(light, 0.35); for (let a = 0; a < W; a += u * 1.6) x.fillRect(a, 0, u * 0.8, gy) }
  if (S.pattern === 'stars') { x.fillStyle = rgba(light, 0.55); for (let j = 0, y = u * 0.7; y < gy; y += u * 1.3, j++) for (let a = (j % 2) * u; a < W; a += u * 2) { x.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? u * 0.07 : u * 0.17, t = -1.57 + k * 0.628; x.lineTo(a + Math.cos(t) * r, y + Math.sin(t) * r) } x.fill() } }
  if (S.pattern === 'tiles') { x.strokeStyle = rgba(light, 0.8); x.lineWidth = Math.max(1.5, u * 0.05); for (let y = gy; y > gy * 0.2; y -= u) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke() } for (let a = 0; a < W; a += u) { x.beginPath(); x.moveTo(a, gy * 0.2); x.lineTo(a, gy); x.stroke() } }
  if (S.pattern === 'panels') { for (let a = 0; a < W; a += u * 3.4) { x.fillStyle = rgba(light, 0.3); x.fillRect(a + u * 0.14, u * 0.3, u * 3.1, gy - u * 0.7); x.strokeStyle = rgba(dark, 0.25); x.lineWidth = 2; x.strokeRect(a + u * 0.14, u * 0.3, u * 3.1, gy - u * 0.7) } }
  if (S.pattern === 'stones' || S.pattern === 'bricks') { const bh = S.pattern === 'stones' ? u * 0.95 : u * 0.5, bw = bh * 2; for (let j = 0, y = 0; y < gy; y += bh, j++) for (let a = -(j % 2) * bw / 2; a < W; a += bw) { x.fillStyle = rgba(R() < 0.5 ? light : dark, 0.05 + R() * 0.13); x.beginPath(); x.roundRect(a + 2, y + 2, bw - 4, bh - 4, bh * 0.16); x.fill() } }
  if (S.board) { const bw = Math.min(W * 0.6, gy * 0.95), bh = bw * 0.44, a = (W - bw) / 2, y = gy * 0.2; x.fillStyle = '#b87a48'; x.beginPath(); x.roundRect(a - u * 0.2, y - u * 0.2, bw + u * 0.4, bh + u * 0.4, u * 0.15); x.fill(); x.fillStyle = vgrad(x, y, y + bh, S.board, mix(S.board, '#102018', 0.35)); x.fillRect(a, y, bw, bh) }
  if (S.awning) { const aw = u * 1.3; for (let a = 0, i = 0; a < W; a += aw, i++) { x.fillStyle = i % 2 ? '#fff6ee' : S.awning; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + aw, 0); x.lineTo(a + aw, u * 0.9); x.arc(a + aw / 2, u * 0.9, aw / 2, 0, Math.PI); x.fill() } x.fillStyle = 'rgba(60,20,20,.12)'; x.fillRect(0, u * 0.7, W, u * 0.2) }
  if (S.torches) for (const k of [0.1, 0.9]) glow(x, W * k, gy * 0.42, m * 0.42, '#ffb04a', 0.5)
  x.fillStyle = vgrad(x, 0, gy, 'rgba(255,255,255,.16)', 'rgba(30,10,40,.14)'); x.fillRect(0, 0, W, gy)
  x.restore()
}

/** A far ridge that repeats with the period W; h is the height of the layer, its bottom is the ground line. */
export function paintFar(x, W, h, id, which) {
  const S = SCENES[id]
  if (!S.far) return
  const col = S.far[which], R = rng(id.length * 31 + which * 977 + 5), TAU = Math.PI * 2, base = which ? 0.62 : 0.34
  const wave = (a, n, k) => Math.sin((a / W) * TAU * n + k)
  x.fillStyle = vgrad(x, h * (base - 0.25), h, mix(col, '#ffffff', which ? 0.06 : 0.16), mix(col, which ? '#1a2036' : '#ffffff', which ? 0.12 : 0.18))
  const ridge = (f) => { x.beginPath(); x.moveTo(0, h); for (let a = 0; a <= W + 4; a += 4) x.lineTo(a, f(Math.min(a, W))); x.lineTo(W, h); x.closePath(); x.fill() }
  const k = which * 2.1 + 0.7
  if (S.shape === 'hills' || S.shape === 'dunes') ridge((a) => h * (base + 0.1 * wave(a, 1, k) + 0.07 * wave(a, S.shape === 'dunes' ? 2 : 3, k * 2)))
  else if (S.shape === 'peaks' || S.shape === 'crater') {
    const n = which ? 7 : 5, pts = []; for (let i = 0; i < n; i++) { pts.push([(i / n) * W, h * (base + 0.2 + R() * 0.1)], [((i + 0.5) / n) * W, h * (base - 0.22 + R() * 0.2) * (S.shape === 'crater' ? 1.35 : 1)]) } pts.push([W, pts[0][1]])
    x.beginPath(); x.moveTo(0, h); pts.forEach((q) => x.lineTo(q[0], q[1])); x.lineTo(W, h); x.fill()
    if (id === 'mountains' || id === 'snow') { x.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 1; i < pts.length - 1; i += 2) { const [a, b] = pts[i], s = W / n * 0.13; x.beginPath(); x.moveTo(a, b); x.lineTo(a + s, b + s * 1.15); x.lineTo(a + s * 0.3, b + s * 0.8); x.lineTo(a - s * 0.2, b + s * 1.2); x.lineTo(a - s, b + s * 1.1); x.fill() } }
  } else if (S.shape === 'firs') {
    ridge((a) => h * (base + 0.16 + 0.05 * wave(a, 2, k))); const n = Math.round(W / (h * 0.16)); for (let i = 0; i < n; i++) { const a = (i / n) * W, t = h * (0.22 + R() * 0.2), y = h * (base + 0.22); for (const o of i === 0 ? [0, W] : [0]) { x.beginPath(); x.moveTo(a + o - t * 0.24, y); x.lineTo(a + o, y - t); x.lineTo(a + o + t * 0.24, y); x.fill() } }
  } else if (S.shape === 'city') {
    let a = 0; const win = mix(col, '#fff6c8', 0.7); while (a < W - 4) { const w = Math.min(W - a, h * (0.14 + R() * 0.14)), t = h * (base - 0.12 + R() * 0.34); x.fillStyle = vgrad(x, t, h, mix(col, '#ffffff', 0.12), col); x.beginPath(); x.roundRect(a + 1, t, w - 2, h, [4, 4, 0, 0]); x.fill(); x.fillStyle = rgba(win, 0.55); for (let y = t + w * 0.16; y < h - 8; y += w * 0.3) for (let q = a + w * 0.16; q < a + w * 0.8; q += w * 0.26) if (R() < 0.75) x.fillRect(q, y, w * 0.13, w * 0.15); a += w }
  } else if (S.shape === 'sea') {
    const top = which ? 0.78 : 0.66; x.fillStyle = vgrad(x, h * top, h, S.far[which], mix(S.far[which], '#ffffff', 0.25)); x.fillRect(0, h * top, W, h); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = R() * W * 0.94, y = h * (top + 0.03 + R() * (0.94 - top)); x.beginPath(); x.moveTo(a, y); x.lineTo(a + W * 0.04, y); x.stroke() }
  } else if (S.shape === 'crowd') {
    const rows = which ? 2 : 3; for (let j = 0; j < rows; j++) { const y = h * (base + 0.04 + j * 0.12), r = h * 0.045, n = Math.round(W / (r * 2.3)); for (let i = 0; i < n; i++) { x.fillStyle = mix(col, ['#ff8a8a', '#8ad0ff', '#ffe08a', '#b8f0a8'][(R() * 4) | 0], 0.28); const a = (i + 0.5) * (W / n), q = y + R() * r * 0.4; x.beginPath(); x.arc(a, q, r, 0, 7); x.fill(); x.beginPath(); x.roundRect(a - r * 1.1, q + r * 0.9, r * 2.2, h, r * 0.8); x.fill() } }
  } else if (S.shape === 'curtain' && which) {
    const n = 16, w = W / n; for (let i = 0; i < n; i++) { const edge = i < 3 || i > 12; const g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0); g.addColorStop(0, mix(S.far[1], '#000000', 0.25)); g.addColorStop(0.5, mix(S.far[0], '#ffffff', 0.12)); g.addColorStop(1, mix(S.far[1], '#000000', 0.25)); x.fillStyle = g; x.fillRect(i * w, 0, w + 1, edge ? h : h * 0.16) }
  }
}

/** Ground or floor with the period W; h from the ground line down. */
export function paintGround(x, W, h, id) {
  const S = SCENES[id], R = rng(id.length * 131 + 3), g = S.floor || S.ground
  x.fillStyle = vgrad(x, 0, h, g[0], g[1]); x.fillRect(0, 0, W, h)
  if (S.wall) {
    const dark = mix(g[1], '#1a1020', 0.4)
    x.strokeStyle = rgba(dark, 0.35); x.lineWidth = 2
    const rows = S.planks ? [0.12, 0.28, 0.5, 0.78] : [0.16, 0.38, 0.68], n = S.planks ? 5 : 9
    rows.forEach((t) => { x.beginPath(); x.moveTo(0, h * t); x.lineTo(W, h * t); x.stroke() })
    for (let j = 0; j <= rows.length; j++) { const a0 = j ? rows[j - 1] : 0, a1 = j < rows.length ? rows[j] : 1; for (let i = 0; i < n; i++) { const a = ((i + (j % 2) * 0.5) / n) * W; x.beginPath(); x.moveTo(a, h * a0); x.lineTo(a, h * a1); x.stroke(); if (!S.planks && (i + j) % 2) { x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(a, h * a0, W / n, h * (a1 - a0)) } } }
    if (S.rug) { x.fillStyle = S.rug; x.beginPath(); x.ellipse(W / 2, h * 0.42, W * 0.26, h * 0.22, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = Math.max(3, h * 0.03); x.beginPath(); x.ellipse(W / 2, h * 0.42, W * 0.23, h * 0.17, 0, 0, 7); x.stroke() }
    x.fillStyle = mix(S.wall[1], '#ffffff', 0.55); x.fillRect(0, 0, W, Math.max(4, h * 0.05)); x.fillStyle = 'rgba(40,20,40,.25)'; x.fillRect(0, Math.max(4, h * 0.05), W, 3)
    return
  }
  // a lit edge on top, then soft spots
  x.fillStyle = mix(g[0], '#ffffff', 0.3); x.fillRect(0, 0, W, Math.max(3, h * 0.035))
  for (let i = 0; i < 26; i++) { const a = R() * W * 0.9 + W * 0.03, y = h * (0.12 + R() * 0.8); x.fillStyle = rgba(R() < 0.5 ? mix(g[0], '#ffffff', 0.3) : g[1], 0.3); x.beginPath(); x.ellipse(a, y, W * 0.012 + R() * W * 0.02, h * 0.018 + R() * h * 0.02, 0, 0, 7); x.fill() }
  if (S.road) { x.fillStyle = '#55536a'; x.fillRect(0, h * 0.3, W, h * 0.6); x.fillStyle = '#ffffff'; for (let i = 0; i < 8; i++) x.fillRect((i / 8) * W, h * 0.57, W / 16, Math.max(4, h * 0.04)) }
  if (S.lava) { const y = h * 0.5; glow(x, W * 0.5, h * 0.7, W * 0.5, '#ff7a1a', 0.35); x.fillStyle = vgrad(x, y, h, '#ffd24a', '#f0401a'); x.beginPath(); x.moveTo(0, h); for (let a = 0; a <= W; a += 6) x.lineTo(a, y + h * 0.05 * Math.sin((a / W) * Math.PI * 12)); x.lineTo(W, h); x.fill() }
}

function paintCounter(x, a0, W, t, gy, col) {
  const hh = gy - t, edge = Math.max(5, hh * 0.14), dark = mix(col, '#2a1a20', 0.5), n = Math.max(3, Math.round(W / (hh * 2))), w = W / n
  x.fillStyle = vgrad(x, t, gy, mix(col, '#ffffff', 0.28), col); x.fillRect(a0, t, W, hh)
  x.fillStyle = mix(col, '#ffffff', 0.6); x.fillRect(a0, t, W, edge); x.fillStyle = 'rgba(40,20,40,.2)'; x.fillRect(a0, t + edge, W, 3)
  for (let i = 0; i < n; i++) {
    const a = a0 + i * w
    x.strokeStyle = rgba(dark, 0.5); x.lineWidth = 2; x.beginPath(); x.roundRect(a + w * 0.06, t + hh * 0.28, w * 0.88, hh * 0.6, 6); x.stroke()
    x.fillStyle = dark; x.beginPath(); x.arc(a + w * 0.5, t + hh * 0.4, Math.max(2.5, hh * 0.05), 0, 7); x.fill()
  }
}
function paintDesk(x, a0, W, t, gy, col) {
  const hh = gy - t, edge = Math.max(6, hh * 0.16)
  x.fillStyle = mix(col, '#2a1a20', 0.3); x.fillRect(a0 + W * 0.06, t, W * 0.07, hh); x.fillRect(a0 + W * 0.87, t, W * 0.07, hh)
  x.fillStyle = vgrad(x, t, t + hh * 0.5, col, mix(col, '#2a1a20', 0.25)); x.fillRect(a0 + W * 0.1, t, W * 0.8, hh * 0.45)
  x.fillStyle = mix(col, '#ffffff', 0.35); x.beginPath(); x.roundRect(a0, t - edge * 0.4, W, edge, edge * 0.4); x.fill()
}

/** Furniture of inside scenes that hangs on the wall line: a counter, shelves. Returns the list of pictures that stand on it. */
export function paintFurniture(x, W, gy, id) {
  const S = SCENES[id], out = []
  const t = gy * 0.8
  if (S.counter) { for (const [a, b] of S.desks || [[0, 1]]) (S.desks ? paintDesk : paintCounter)(x, W * a, W * (b - a), t, gy, S.counter); out.top = t }
  if (S.shelf) {
    const n = Math.max(3, Math.min(6, Math.round(W / (gy * 0.22))))
    for (let j = 0; j < 2; j++) { const y = gy * (0.46 + j * 0.25), h = Math.max(6, gy * 0.022); x.fillStyle = '#b9743f'; x.fillRect(W * 0.08, y, W * 0.84, h); x.fillStyle = 'rgba(60,20,10,.18)'; x.fillRect(W * 0.08, y + h, W * 0.84, h * 0.7); for (let i = 0; i < n; i++) out.push([S.shelf[(i + j * n) % S.shelf.length], W * (0.08 + (0.84 * (i + 0.5)) / n), y, gy * 0.15]) }
  }
  return out
}
