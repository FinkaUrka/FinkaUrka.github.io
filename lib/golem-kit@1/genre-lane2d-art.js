/*
 * genre-lane2d-art.js: рисунки движка «дорога сверху» (genre-lane2d.js), которых нет в наборе look2d: полотно дороги
 * с разметкой (кусок для tileSprite), тротуар, канистра бензина, баллон нитро, конус, масляное пятно, бетонный блок,
 * следы шин, конус света фар, мигалка, значок машины для окон (кадр листа машин golem-sprites@1, иначе простой кузов).
 * Машины, дома, деревья, ключ ремонта и монеты берёт вид из набора: L.car, L.house, L.tree, L.item, L.tex.
 *
 *   const A = makeArt(scene, L, T, lw)   A.road  A.walk  A.fuel  A.nitro  A.cone  A.oil  A.block  A.skid  A.beam  A.flash
 *   carIcon(T, look, size) -> canvas
 */
const ROAD = { toon: '#4b5060', real: '#3b3d41', minimal: '#5d6270', anime: '#4a4f62', neon: '#1b1730', pixel: '#4a4c58', lowpoly: '#50545f', voxel: '#50545f' }
const SIDEWALK = { real: '#9a958c', neon: '#2b2740' }

function canvasOf(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h))
  draw(c.getContext('2d'), c.width, c.height)
  return c
}
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } }
const shade = (hex, k) => {
  const s = String(hex).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f, 16) || 0
  const ch = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)))
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')
}

export function makeArt(scene, L, T, lw) {
  const P = L.palette, look = L.look, st = look.style2d || look.style, night = T.time === 'night' || look.night
  const ink = P.ink || '#22252b', N = T.road.lanes, ON = T.road.oncoming
  const outline = st === 'toon' || st === 'anime' || st === 'pixel'
  const k = (name) => 'lane2d:' + name + ':' + Math.round(lw) + ':' + look.style + '-' + look.setting + ':' + T.time
  const put = (name, w, h, draw) => { const key = k(name); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvasOf(w, h, draw)); return key }
  const asphalt = T.road.color || (T.setting === 'desert' ? '#6a5f52' : ROAD[st] || ROAD.toon)
  const line = st === 'neon' ? P.accent : '#f4f1e6', yellow = st === 'neon' ? '#ff3d8b' : '#f2c230'

  // Полотно: полосы N, обочина по краям SH, период разметки 2 полосы пути (штрих 1, промежуток 1).
  const SH = 0.34
  const road = put('road:' + N + ':' + ON, (N + SH * 2) * lw, lw * 2, (x, w, h) => {
    const r = rng(11)
    x.fillStyle = asphalt; x.fillRect(0, 0, w, h)
    // Зерно асфальта и пятна.
    for (let i = 0; i < w * h / 60; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2) }
    for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(0,0,0,0.06)'; x.beginPath(); x.ellipse(r() * w, r() * h, lw * 0.4, lw * 0.25, 0, 0, 7); x.fill() }
    // Колеи по середине полос: чуть темнее.
    for (let l = 0; l < N; l++) { x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect((SH + l + 0.22) * lw, 0, lw * 0.12, h); x.fillRect((SH + l + 0.66) * lw, 0, lw * 0.12, h) }
    // Обочина: светлее, край.
    x.fillStyle = shade(asphalt, 0.12); x.fillRect(0, 0, SH * lw, h); x.fillRect(w - SH * lw, 0, SH * lw, h)
    const lwid = Math.max(2, Math.round(lw * 0.06))
    x.fillStyle = line; x.fillRect(SH * lw - lwid, 0, lwid, h); x.fillRect(w - SH * lw, 0, lwid, h)
    // Разметка между полосами: штрих; между встречкой и своими: двойная жёлтая сплошная.
    for (let l = 1; l < N; l++) {
      const cx = (SH + l) * lw
      if (l === ON) { x.fillStyle = yellow; x.fillRect(cx - lwid * 1.7, 0, lwid, h); x.fillRect(cx + lwid * 0.7, 0, lwid, h) }
      else { x.fillStyle = line; x.fillRect(cx - lwid / 2, h * 0.1, lwid, h * 0.45) }
    }
  })
  const walk = put('walk', lw * 1.2, lw, (x, w, h) => {
    const c = SIDEWALK[st] || shade(P.rock || '#a7a29a', 0.25)
    x.fillStyle = c; x.fillRect(0, 0, w, h)
    x.strokeStyle = shade(c, -0.18); x.lineWidth = Math.max(1, lw * 0.025)
    for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(0, (i * h) / 2); x.lineTo(w, (i * h) / 2); x.stroke() }
    x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke()
    x.fillStyle = shade(c, -0.3); x.fillRect(0, 0, Math.max(2, lw * 0.06), h); x.fillRect(w - Math.max(2, lw * 0.06), 0, Math.max(2, lw * 0.06), h)
  })
  const stroke = (x, wdt) => { if (outline) { x.strokeStyle = ink; x.lineWidth = wdt; x.stroke() } }
  const S = Math.round(lw * 0.62)
  // Канистра: красная, ручка, крышка.
  const fuel = put('fuel', S, S, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(w * 0.54, h * 0.6, w * 0.38, h * 0.4, 0, 0, 7); x.fill()
    x.fillStyle = '#d8382f'; x.beginPath(); x.roundRect ? x.roundRect(w * 0.18, h * 0.12, w * 0.64, h * 0.76, w * 0.1) : x.rect(w * 0.18, h * 0.12, w * 0.64, h * 0.76); x.fill(); stroke(x, w * 0.05)
    x.strokeStyle = '#8f1f1a'; x.lineWidth = w * 0.06; x.beginPath(); x.moveTo(w * 0.26, h * 0.22); x.lineTo(w * 0.74, h * 0.78); x.moveTo(w * 0.74, h * 0.22); x.lineTo(w * 0.26, h * 0.78); x.stroke()
    x.fillStyle = '#f2c230'; x.fillRect(w * 0.6, h * 0.04, w * 0.16, h * 0.14)
  })
  // Нитро: синий баллон с вентилем и молнией.
  const nitro = put('nitro', S, S, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(w * 0.54, h * 0.6, w * 0.3, h * 0.42, 0, 0, 7); x.fill()
    const g = x.createLinearGradient(w * 0.3, 0, w * 0.7, 0); g.addColorStop(0, '#2b6fe0'); g.addColorStop(0.45, '#7fc0ff'); g.addColorStop(1, '#1d4fb0')
    x.fillStyle = g; x.beginPath(); x.roundRect ? x.roundRect(w * 0.3, h * 0.16, w * 0.4, h * 0.76, w * 0.2) : x.rect(w * 0.3, h * 0.16, w * 0.4, h * 0.76); x.fill(); stroke(x, w * 0.05)
    x.fillStyle = '#c9ced8'; x.fillRect(w * 0.42, h * 0.04, w * 0.16, h * 0.14)
    x.fillStyle = '#ffe45c'; x.beginPath(); x.moveTo(w * 0.54, h * 0.3); x.lineTo(w * 0.4, h * 0.56); x.lineTo(w * 0.5, h * 0.56); x.lineTo(w * 0.45, h * 0.78); x.lineTo(w * 0.61, h * 0.5); x.lineTo(w * 0.51, h * 0.5); x.closePath(); x.fill()
  })
  const cone = put('cone', lw * 0.3, lw * 0.3, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.arc(w * 0.56, h * 0.58, w * 0.42, 0, 7); x.fill()
    x.fillStyle = '#ff7a1a'; x.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8)
    x.beginPath(); x.arc(w / 2, h / 2, w * 0.3, 0, 7); x.fillStyle = '#ffffff'; x.fill()
    x.beginPath(); x.arc(w / 2, h / 2, w * 0.16, 0, 7); x.fillStyle = '#ff7a1a'; x.fill(); stroke(x, 1)
  })
  const oil = put('oil', lw * 0.7, lw * 0.85, (x, w, h) => {
    const r = rng(5)
    x.fillStyle = 'rgba(12,10,16,0.82)'
    for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(w * (0.3 + r() * 0.4), h * (0.25 + r() * 0.5), w * (0.14 + r() * 0.16), h * (0.1 + r() * 0.14), r() * 3, 0, 7); x.fill() }
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(120,80,255,0.25)'); g.addColorStop(0.5, 'rgba(60,220,200,0.18)'); g.addColorStop(1, 'rgba(255,120,200,0.22)')
    x.fillStyle = g; x.beginPath(); x.ellipse(w * 0.45, h * 0.45, w * 0.22, h * 0.18, 0.5, 0, 7); x.fill()
  })
  const block = put('block', lw * 0.62, lw * 0.5, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(w * 0.1, h * 0.2, w * 0.9, h * 0.8)
    x.fillStyle = '#c9c4b8'; x.fillRect(0, 0, w * 0.92, h * 0.8)
    x.fillStyle = '#e2ded3'; x.fillRect(w * 0.06, h * 0.08, w * 0.8, h * 0.3)
    for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#e8412f'; x.fillRect(w * (0.06 + i * 0.28), h * 0.48, w * 0.24, h * 0.22) }
    if (outline) { x.strokeStyle = ink; x.lineWidth = 2; x.strokeRect(1, 1, w * 0.92 - 2, h * 0.8 - 2) }
  })
  // След шины: короткая тёмная чёрточка (две на машину).
  const skid = put('skid', Math.max(3, lw * 0.08), Math.max(6, lw * 0.3), (x, w, h) => { x.fillStyle = 'rgba(18,18,22,0.5)'; x.fillRect(0, 0, w, h) })
  // Конус фар: вверх от точки (0.5, 1), сложение.
  const beam = put('beam', lw * 1.6, lw * 3.2, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h, 0, w / 2, h, h)
    g.addColorStop(0, 'rgba(255,244,200,0.75)'); g.addColorStop(0.55, 'rgba(255,236,170,0.22)'); g.addColorStop(1, 'rgba(255,236,170,0)')
    x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.38, h); x.lineTo(0, 0); x.lineTo(w, 0); x.lineTo(w * 0.62, h); x.closePath(); x.fill()
  })
  const tail = put('tail', lw * 0.7, lw * 0.6, (x, w, h) => { const g = x.createRadialGradient(w / 2, h * 0.2, 0, w / 2, h * 0.2, h * 0.8); g.addColorStop(0, 'rgba(255,40,40,0.65)'); g.addColorStop(1, 'rgba(255,40,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) })
  const flash = (col) => put('flash:' + col, lw * 0.9, lw * 0.9, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, col); g.addColorStop(0.35, col.replace(/[\d.]+\)$/, '0.45)')); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(0, 0, w, h) })
  // Фонарь у дороги: столб сверху (круг) и пятно света.
  const lamp = put('lamp', lw * 0.24, lw * 0.24, (x, w, h) => { x.fillStyle = '#5b6170'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.4, 0, 7); x.fill(); x.fillStyle = '#fff2b0'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.2, 0, 7); x.fill() })
  const spot = put('spot', lw * 2.4, lw * 2.4, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,232,160,0.5)'); g.addColorStop(1, 'rgba(255,232,160,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) })
  // Круг под подбором: мягкое пятно цвета и светлый обод.
  const ring = (col) => put('ring:' + col, lw * 0.9, lw * 0.9, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, col + '88'); g.addColorStop(0.7, col + '44'); g.addColorStop(1, col + '00')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.strokeStyle = col; x.globalAlpha = 0.9; x.lineWidth = Math.max(2, w * 0.05); x.beginPath(); x.arc(w / 2, h / 2, w * 0.4, 0, 7); x.stroke()
  })
  // Земля обочины, когда её цвет не тот, что у сеттинга (снег у дороги в лесу, песок у моря): пятнистый кусок.
  const GROUND = { snow: '#e8eef6', desert: '#d6b27a', coast: '#e3cf98' }
  const own = { desert: 'desert' }[T.setting]
  const groundCol = GROUND[T.road.side] && own !== T.road.side ? GROUND[T.road.side] : null
  const ground = groundCol ? put('ground:' + groundCol, 128, 128, (x, w, h) => {
    const r = rng(9)
    x.fillStyle = groundCol; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 16; i++) {
      const cx = r() * w, cy = r() * h, rr = 10 + r() * 24, col = r() < 0.5 ? shade(groundCol, 0.12) : shade(groundCol, -0.07)
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, rr); g.addColorStop(0, col); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(cx + dx - rr, cy + dy - rr, rr * 2, rr * 2) }
    }
    if (T.road.side !== 'snow') for (let i = 0; i < 40; i++) { x.fillStyle = shade(groundCol, -0.2); x.fillRect(r() * w, r() * h, 1.5, 1.5) }
  }) : null
  return { ground, ring, road, walk, fuel, nitro, cone, oil, block, skid, beam, tail, flash, lamp, spot, SH, asphalt, night }
}

// Значок машины игрока для окон и экрана: кадр листа машин (носом вверх), иначе простой кузов.
export function carIcon(T, look, size, kind, color) {
  const G = globalThis.Golem, P = look.palette
  kind = kind || T.car.kind; color = color === undefined ? T.car.color : color
  return canvasOf(size, size, (x, w, h) => {
    const f = G && G.flora2d && G.flora2d.car ? G.flora2d.car(kind) || G.flora2d.car('sedan') : null
    const len = h * 0.9, wid = len * 0.536
    x.save(); x.translate(w / 2, h / 2); x.rotate(-Math.PI / 2)
    if (f) {
      const c = canvasOf(len, wid, (cx) => cx.drawImage(f.img, f.sx, f.sy, f.sw, f.sh, 0, 0, len, wid))
      if (color && f.it && f.it.paint) recolor(c, f.it.paint, color)
      x.drawImage(c, -len / 2, -wid / 2)
    } else {
      x.fillStyle = color || P.accent; x.beginPath(); x.roundRect ? x.roundRect(-len / 2, -wid / 2, len, wid, wid * 0.3) : x.rect(-len / 2, -wid / 2, len, wid); x.fill()
      x.fillStyle = 'rgba(20,30,45,0.85)'; x.fillRect(len * 0.08, -wid * 0.36, len * 0.14, wid * 0.72)
    }
    x.restore()
  })
}
function recolor(c, from, to) {
  const rgb = (h) => { const s = String(h).replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const x = c.getContext('2d'), img = x.getImageData(0, 0, c.width, c.height), d = img.data, A = rgb(from), B = rgb(to), la = (A[0] + A[1] + A[2]) / 3 || 1
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue
    const l = (d[i] + d[i + 1] + d[i + 2]) / 3, cr = d[i] - l, cg = d[i + 1] - l, cb = d[i + 2] - l, ar = A[0] - la, ag = A[1] - la, ab = A[2] - la
    const sim = (cr * ar + cg * ag + cb * ab) / ((Math.hypot(cr, cg, cb) * Math.hypot(ar, ag, ab)) || 1)
    if (sim < 0.86 || Math.hypot(cr, cg, cb) < 10) continue
    const kk = l / la
    d[i] = Math.min(255, B[0] * kk); d[i + 1] = Math.min(255, B[1] * kk); d[i + 2] = Math.min(255, B[2] * kk)
  }
  x.putImageData(img, 0, 0)
}
