/*
 * genre-td-view2d.js: 2D-вид движка «защита башнями» на canvas (графика 2D в настройках, правило Димы: выбор
 * графики человека не подменять). Карта сверху: земля, места под башни, дорога одним готовым слоем; украшения, база,
 * башни, враги, снаряды и вспышки стоят вертикально (вид в три четверти). Телефон в портрете: карта повёрнута на
 * 90 градусов (длинная сторона вдоль экрана). Пиксельные стили (pixel, 8bit, 16bit): кадр в малом разрешении и
 * растяжение «кубиками». Механика та же (genre-td-sim.js), вид только рисует.
 *
 *   const V = makeView2d(G, T, sim)  // V.canvas, pick(cx, cy), screenOf(x, y), cam, sync(dt, t), draw(), feel(e), select(s), reset()
 */
import { BESTIARY } from './look3d-bestiary-data.js'
import { COLOR_2D } from './genre-td-data.js'
import { drawTower, drawEnemy, drawBase, drawPortal, drawDecor, decorKinds, shade, mix, roadColor, plotColor } from './genre-td-art2d.js'
import { ROAD, PLOT, BASE } from './genre-td-map.js'

const PIX = { pixel: 3, '8bit': 4, '16bit': 3, '32bit': 2 }
const TAU = Math.PI * 2

export function makeView2d(G, T, sim) {
  const M = sim.M, W = M.W, H = M.H
  const look = G.looks.get(T.style, T.setting), P = look.palette
  if (T.map.ground) P.ground = T.map.ground
  P.path = T.map.road || roadColor(P.path, P.ground)
  const pixK = PIX[T.style] || 1
  const cv = document.createElement('canvas')
  cv.className = 'td-canvas'
  Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', touchAction: 'none', imageRendering: pixK > 1 ? 'pixelated' : 'auto', background: P.ground })
  document.body.appendChild(cv)
  const c = cv.getContext('2d')
  let cw = 0, ch = 0, r = 1, rot = false, fit = 1, zoom = 1, panX = 0, panY = 0, cs = 1, ox = 0, oy = 0
  const dpr = () => Math.min(2, G.quality && G.quality.tier === 'low' ? 1.25 : globalThis.devicePixelRatio || 1)
  function resize() {
    const w = innerWidth, h = innerHeight
    r = pixK > 1 ? 1 / pixK : dpr()
    cw = Math.max(64, Math.round(w * r)); ch = Math.max(64, Math.round(h * r))
    cv.width = cw; cv.height = ch
    rot = h > w * 1.1
    const top = 58 * r, pad = 10 * r
    const mw = rot ? H : W, mh = rot ? W : H
    fit = Math.min((cw - pad * 2) / mw, (ch - top - pad * 2) / mh)
    layout()
  }
  function layout() {
    cs = fit * zoom
    const mw = (rot ? H : W) * cs, mh = (rot ? W : H) * cs, top = 58 * r
    ox = (cw - mw) / 2 + panX; oy = top + (ch - top - mh) / 2 + panY
  }
  // Мир (клетки) -> пиксели холста и обратно.
  const sx = (x, y) => (rot ? ox + (H - y) * cs : ox + x * cs)
  const sy = (x, y) => (rot ? oy + x * cs : oy + y * cs)
  function pick(cx, cy) {
    const b = cv.getBoundingClientRect(), px = (cx - b.left) * (cw / b.width), py = (cy - b.top) * (ch / b.height)
    const u = (px - ox) / cs, v = (py - oy) / cs
    return rot ? { x: v, y: H - u } : { x: u, y: v }
  }
  function screenOf(x, y) { const b = cv.getBoundingClientRect(); return { x: b.left + sx(x, y) * (b.width / cw), y: b.top + sy(x, y) * (b.height / ch) } }
  const cam = {
    get zoom() { return zoom },
    zoomAt(k, cx, cy) {
      const b = cv.getBoundingClientRect(), px = (cx - b.left) * (cw / b.width), py = (cy - b.top) * (ch / b.height)
      const z = Math.max(0.8, Math.min(3, zoom * k)), q = z / zoom
      panX = px - (px - ox) * q - ((cw - (rot ? H : W) * fit * z) / 2); panY = py - (py - oy) * q - (58 * r + (ch - 58 * r - (rot ? W : H) * fit * z) / 2)
      zoom = z; clampPan(); layout()
    },
    panPx(dx, dy) { const b = cv.getBoundingClientRect(); panX += dx * (cw / b.width); panY += dy * (ch / b.height); clampPan(); layout() },
    center() { zoom = 1; panX = panY = 0; layout() },
  }
  function clampPan() { const lim = Math.max(0, (zoom - 0.6) * Math.max(cw, ch) * 0.5); panX = Math.max(-lim, Math.min(lim, panX)); panY = Math.max(-lim, Math.min(lim, panY)) }

  // ---------- слой карты: земля, места под башни, дорога (клетка = B пикселей) ----------
  const B = 64
  const layer = document.createElement('canvas')
  layer.width = W * B; layer.height = H * B
  ;(function paint() {
    const l = layer.getContext('2d'), road = P.path, g = P.ground
    l.fillStyle = g; l.fillRect(0, 0, W * B, H * B)
    let s = 7
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < W * H * 3; i++) { l.fillStyle = rnd() < 0.5 ? shade(g, 0.06) : shade(g, -0.06); l.fillRect(rnd() * W * B, rnd() * H * B, 3, 3) }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = M.cell[x + y * W]
      if (k === PLOT) { l.fillStyle = plotColor(g, road); l.fillRect(x * B + 3, y * B + 3, B - 6, B - 6); l.strokeStyle = shade(g, -0.18); l.lineWidth = 1.5; l.strokeRect(x * B + 3.5, y * B + 3.5, B - 7, B - 7) }
    }
    // Дорога: тёмная кромка, затем полотно, по линии клеток пути.
    for (const [w, col] of [[B * 0.92, shade(road, -0.28)], [B * 0.78, road]]) {
      l.strokeStyle = col; l.lineWidth = w; l.lineCap = 'round'; l.lineJoin = 'round'
      for (const p of M.paths) { l.beginPath(); p.cells.forEach(([x, y], i) => (i ? l.lineTo : l.moveTo).call(l, x * B + B / 2, y * B + B / 2)); l.stroke() }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (M.cell[x + y * W] === ROAD && (x * 7 + y * 3) % 5 === 0) { l.fillStyle = shade(road, -0.1); l.fillRect(x * B + B * 0.3, y * B + B * 0.4, B * 0.12, B * 0.08) }
  })()
  const kinds = decorKinds(T.setting)
  const decor = M.decor.map((d) => ({ x: d.x + 0.5, y: d.y + 0.5, kind: kinds[Math.floor(d.v * 97) % kinds.length], v: d.v }))
  const base = { x: M.base[0] + 0.5, y: M.base[1] + 0.5 }
  const entries = M.paths.map((p) => ({ x: p.cells[0][0] + 0.5, y: p.cells[0][1] + 0.5 }))
  void BASE

  // ---------- вспышки, частицы, надписи ----------
  const fx = [], parts = [], dying = [], flashes = new Map()
  const archOf = (e) => (BESTIARY.models[e.def.model] || {}).arch || 'biped'
  const colOf = (e) => e.def.color || COLOR_2D[e.def.model] || P.danger
  function burst(x, y, col, n = 8, sp = 2, life = 0.5) { for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random() * 0.6); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 0.3, vz: 1 + Math.random() * 2, life, max: life, col }) } }
  function feel(e) {
    switch (e.type) {
      case 'shot': if (e.kind === 'beam') fx.push({ k: 'beam', a: [e.t.cx, e.t.cy], b: [e.e.x, e.e.y], life: 0.18, max: 0.18, col: '#ffffff' }); else if (e.kind !== 'arc') fx.push({ k: 'muzzle', a: [e.t.cx, e.t.cy], ang: e.t.aim, life: 0.08, max: 0.08 }); break
      case 'chain': fx.push({ k: 'arc', pts: e.pts, life: 0.22, max: 0.22 }); break
      case 'land': if (e.s.kind === 'shell') { fx.push({ k: 'ring', a: [e.s.tx, e.s.ty], rr: e.s.t.st.splash, life: 0.35, max: 0.35, col: '#ffb347' }); burst(e.s.tx, e.s.ty, '#ffb347', 10, 2.5) } else if (e.s.kind === 'ice') { fx.push({ k: 'ring', a: [e.s.tx, e.s.ty], rr: e.s.t.st.splash, life: 0.3, max: 0.3, col: '#bff0ff' }) } else if (e.s.kind === 'glob') burst(e.s.tx, e.s.ty, '#8fe04a', 6, 1.2); break
      case 'hit': flashes.set(e.e.uid, 0.08); break
      case 'kill': dying.push({ e: e.e, t: 0 }); burst(e.e.x, e.e.y, colOf(e.e), 10, 2.2); fx.push({ k: 'text', a: [e.e.x, e.e.y], s: '+' + e.gold, life: 0.8, max: 0.8, col: P.gold || '#ffd24a' }); break
      case 'leak': fx.push({ k: 'ring', a: [base.x, base.y], rr: 1.2, life: 0.4, max: 0.4, col: P.danger }); break
      case 'build': case 'upgrade': burst(e.t.cx, e.t.cy, '#ffffff', 12, 2.5, 0.6); fx.push({ k: 'ring', a: [e.t.cx, e.t.cy], rr: 0.7, life: 0.35, max: 0.35, col: P.accent }); break
      case 'sell': burst(e.t.cx, e.t.cy, P.gold || '#ffd24a', 12, 2); break
      case 'heal': fx.push({ k: 'ring', a: [e.e.x, e.e.y], rr: 1.6, life: 0.4, max: 0.4, col: '#8dff9a' }); break
    }
  }
  let sel = null
  const select = (s) => { sel = s }
  let shakeT = 0
  const shake = (t) => { shakeT = Math.max(shakeT, t) }
  let clock = 0
  function sync(dt, t) {
    clock = t
    for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].life -= dt) <= 0) fx.splice(i, 1)
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 9 * dt; p.z = Math.max(0, p.z + p.vz * dt); if (p.life <= 0) parts.splice(i, 1) }
    for (let i = dying.length - 1; i >= 0; i--) if ((dying[i].t += dt) > 0.35) dying.splice(i, 1)
    for (const [k, v] of flashes) { if (v - dt <= 0) flashes.delete(k); else flashes.set(k, v - dt) }
    if (shakeT > 0) shakeT -= dt
  }

  // ---------- кадр ----------
  function draw() {
    const S = sim.S, u = cs
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = shade(P.ground, -0.18); c.fillRect(0, 0, cw, ch)
    const jx = shakeT > 0 ? (Math.random() - 0.5) * u * 0.15 : 0, jy = shakeT > 0 ? (Math.random() - 0.5) * u * 0.15 : 0
    c.translate(jx, jy)
    c.imageSmoothingEnabled = pixK === 1
    c.save()
    if (rot) { c.translate(ox + H * u, oy); c.rotate(Math.PI / 2) } else c.translate(ox, oy)
    c.drawImage(layer, 0, 0, W * u, H * u)
    // Курсор и место под башню.
    if (sel) {
      c.fillStyle = sel.ok === false ? 'rgba(255,80,80,0.35)' : 'rgba(255,255,255,0.28)'
      c.fillRect(sel.x * u, sel.y * u, u, u)
      if (sel.range) { c.beginPath(); c.arc((sel.x + 0.5) * u, (sel.y + 0.5) * u, sel.range * u, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fill(); c.lineWidth = Math.max(1, u * 0.04); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.setLineDash([u * 0.18, u * 0.12]); c.stroke(); c.setLineDash([]) }
    }
    for (const f of fx) if (f.k === 'ring') { const k = 1 - f.life / f.max; c.beginPath(); c.arc(f.a[0] * u, f.a[1] * u, f.rr * u * (0.3 + 0.7 * k), 0, TAU); c.strokeStyle = f.col; c.globalAlpha = 1 - k; c.lineWidth = u * 0.08; c.stroke(); c.globalAlpha = 1 }
    c.restore()
    // Вертикальные предметы по глубине (ниже на экране — ближе).
    const list = []
    for (const d of decor) list.push([sy(d.x, d.y), 0, d, d.x, d.y])
    for (const t of S.towers) list.push([sy(t.cx, t.cy), 1, t, t.cx, t.cy])
    for (const e of S.enemies) list.push([sy(e.x, e.y) + (e.fly ? u * 2 : 0), 2, e, e.x, e.y])
    for (const d of dying) list.push([sy(d.e.x, d.e.y), 3, d, d.e.x, d.e.y])
    list.push([sy(base.x, base.y), 4, base, base.x, base.y])
    list.sort((a, b) => a[0] - b[0])
    for (const p of entries) { c.save(); c.translate(sx(p.x, p.y), sy(p.x, p.y)); drawPortal(c, u, T.era, P.danger, clock); c.restore() }
    for (const [, k, o, wx, wy] of list) {
      c.save()
      c.translate(sx(wx, wy), sy(wx, wy))
      if (k === 0) drawDecor(c, u, o.kind, P, o.v)
      else if (k === 1) { const tc = (T.towers.find((x) => x.id === o.kind) || {}).color; drawTower(c, u, o.kind, o.lv, T.era, rot ? o.aim + Math.PI / 2 : o.aim, clock + o.uid, tc) }
      else if (k === 2) enemy(o, u)
      else if (k === 3) { const q = 1 - o.t / 0.35; c.globalAlpha = q; c.scale(q, q); enemyBody(o.e, u, true) }
      else drawBase(c, u, T.era, P.accent, clock)
      c.restore()
    }
    // Снаряды, лучи, молнии, частицы, надписи.
    for (const s of S.shots) {
      const x = sx(s.x, s.y), y = sy(s.x, s.y) - u * 0.45
      c.fillStyle = s.kind === 'shell' ? '#2a2a2a' : s.kind === 'ice' ? '#bff0ff' : s.kind === 'glob' ? '#8fe04a' : T.era === 'future' ? '#5ff3ff' : '#ffe08a'
      c.beginPath(); c.arc(x, y, u * (s.kind === 'shell' ? 0.11 : s.kind === 'bullet' ? 0.055 : 0.09), 0, TAU); c.fill()
    }
    for (const f of fx) {
      const a = f.life / f.max
      if (f.k === 'beam') { c.strokeStyle = T.era === 'future' ? '#5ff3ff' : '#fff6c8'; c.globalAlpha = a; c.lineWidth = u * 0.07; c.beginPath(); c.moveTo(sx(f.a[0], f.a[1]), sy(f.a[0], f.a[1]) - u * 0.5); c.lineTo(sx(f.b[0], f.b[1]), sy(f.b[0], f.b[1]) - u * 0.3); c.stroke(); c.globalAlpha = 1 }
      else if (f.k === 'arc') { c.strokeStyle = '#d8c8ff'; c.lineWidth = u * 0.06; c.globalAlpha = a; c.beginPath(); f.pts.forEach(([x, y], i) => { const px = sx(x, y) + (i ? (Math.random() - 0.5) * u * 0.2 : 0), py = sy(x, y) - u * (i ? 0.3 : 0.7); if (i) { const qx = sx(f.pts[i - 1][0], f.pts[i - 1][1]), qy = sy(f.pts[i - 1][0], f.pts[i - 1][1]) - u * 0.4; c.lineTo((qx + px) / 2 + (Math.random() - 0.5) * u * 0.3, (qy + py) / 2 + (Math.random() - 0.5) * u * 0.3) } (i ? c.lineTo : c.moveTo).call(c, px, py) }); c.stroke(); c.globalAlpha = 1 }
      else if (f.k === 'muzzle') { c.fillStyle = '#fff3b0'; c.globalAlpha = a; c.beginPath(); c.arc(sx(f.a[0], f.a[1]) + Math.cos(rot ? f.ang + Math.PI / 2 : f.ang) * u * 0.4, sy(f.a[0], f.a[1]) - u * 0.4 + Math.sin(rot ? f.ang + Math.PI / 2 : f.ang) * u * 0.4, u * 0.12, 0, TAU); c.fill(); c.globalAlpha = 1 }
      else if (f.k === 'text') { c.fillStyle = f.col; c.globalAlpha = Math.min(1, a * 2); c.font = `bold ${Math.round(u * 0.36)}px system-ui, sans-serif`; c.textAlign = 'center'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = Math.max(1, u * 0.06); const x = sx(f.a[0], f.a[1]), y = sy(f.a[0], f.a[1]) - u * (0.9 + (1 - a) * 0.6); c.strokeText(f.s, x, y); c.fillText(f.s, x, y); c.globalAlpha = 1 }
    }
    for (const p of parts) { c.fillStyle = p.col; c.globalAlpha = p.life / p.max; c.fillRect(sx(p.x, p.y) - u * 0.04, sy(p.x, p.y) - p.z * u * 0.4 - u * 0.04, u * 0.08, u * 0.08); c.globalAlpha = 1 }
  }
  function enemyBody(e, u, dead) {
    const rr = u * 0.26 * e.size
    const dx = rot ? -e.dy : e.dx
    drawEnemy(c, archOf(e), rr, colOf(e), e.def.color2 || mix(colOf(e), '#000000', 0.3), clock * e.speed * 1.6 + e.uid * 0.37, dx < 0 ? -1 : 1, !dead && flashes.has(e.uid), e.role === 'boss')
  }
  function enemy(e, u) {
    if (e.slowT > 0) { c.fillStyle = 'rgba(150,220,255,0.45)'; c.beginPath(); c.ellipse(0, u * 0.24 * e.size, u * 0.3 * e.size, u * 0.1 * e.size, 0, 0, TAU); c.fill() }
    enemyBody(e, u, false)
    if (e.poisonT > 0) { c.fillStyle = 'rgba(120,230,80,0.8)'; c.beginPath(); c.arc(u * 0.2, -u * 0.5 * e.size - (clock * 0.8 % 1) * u * 0.2, u * 0.05, 0, TAU); c.fill() }
    if (e.hp < e.max || e.role === 'boss') {
      const w = u * 0.6 * Math.max(1, e.size * 0.8), y = -u * (e.fly ? 1.45 : 0.75) * Math.max(1, e.size * 0.9), q = Math.max(0, e.hp / e.max)
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(-w / 2 - 1, y - 1, w + 2, u * 0.09 + 2)
      c.fillStyle = q > 0.5 ? '#5ee05a' : q > 0.25 ? '#ffd23a' : '#ff4a4a'; c.fillRect(-w / 2, y, w * q, u * 0.09)
    }
  }
  function reset() { fx.length = parts.length = dying.length = 0; flashes.clear(); sel = null }
  resize()
  addEventListener('resize', resize)
  return { canvas: cv, pick, screenOf, cam, sync, draw, feel, select, reset, shake, resize, get rot() { return rot }, palette: P, look }
}
