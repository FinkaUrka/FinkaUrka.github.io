/*
 * look2d-iso-art.js: рисовка изометрической карты для look2d-iso.js (Golem.iso2d): земля с травинками, камнями и живыми
 * краями, вода шейдером с пеной у берега, тени от зданий и предметов, посадка картинки дома на сетку по подножию стен.
 * Обычный скрипт, ставится перед look2d-iso.js, даёт Golem.iso2dArt. Без него карта рисует простую ровную землю.
 * Дима 12.12.2026: на гладкой заливке без теней и воды нарисованные дома выглядели чужими, а гамма должна идти от игры
 * (выживание в духе Day R серое и пожухлое, мультяшная деревня яркая).
 *
 * Стиль (look): grim серо-бурый, real естественный, toon яркий, neon тёмный с холодной водой, pixel крупной точкой. Без него
 * насыщенность и яркость земли берутся с картинок самих зданий (gradeOf).
 *
 * Приёмы: травинки рисуются в плитке вдоль диагонали (-1, -1): после поворота на 45° и сжатия вдвое они стоят прямо.
 * Край материала: поле соседства клеток плюс шум, порог. Вода: расстояние до берега лежит в маске, по нему цвет и пена.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.iso2dArt) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] iso2d art ' + where, e) } catch (_) {} }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const canvas = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
  const rgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const css = (c, a) => 'rgba(' + c.map(v => Math.round(clamp(v, 0, 255))).join(',') + ',' + (a == null ? 1 : a) + ')'
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

  // ── стиль ───────────────────────────────────────────────────────────────
  /** sat и light: множители к цветам материалов; warm: сдвиг к тёплому; shadow: сила теней; px: крупность точки; blades: длина травы; dry: пожухлость; cam: [насыщенность, контраст] всей карты вместе с домами. */
  const LOOKS = {
    grim: { sat: 0.6, light: 1.08, warm: 0.04, shadow: 0.5, blades: 0.75, litter: 1.8, dry: 1.9, cam: [-0.42, 0.06] },
    real: { sat: 0.85, light: 0.95, warm: 0.02, shadow: 0.42, blades: 1, litter: 1 },
    toon: { sat: 1.35, light: 1.3, warm: 0, shadow: 0.28, blades: 1.25, litter: 0.6 },
    neon: { sat: 0.7, light: 0.5, warm: -0.1, shadow: 0.55, blades: 0.8, litter: 0.8 },
    pixel: { sat: 1.05, light: 1, warm: 0, shadow: 0.4, blades: 1.2, litter: 1, px: 3 },
  }
  /** Стиль проекта Golem → вид карты. */
  const STYLE = { toon: 'toon', lowpoly: 'toon', anime: 'toon', minimal: 'toon', voxel: 'pixel', '8bit': 'pixel', '16bit': 'pixel', '32bit': 'real', real: 'real', neon: 'neon' }
  function lookOf(name) { return (name && typeof name === 'object') ? Object.assign({}, LOOKS.real, name) : LOOKS[name] || LOOKS[STYLE[name]] || null }
  /** Гамма по картинкам зданий: средняя насыщенность и яркость непрозрачных пикселей → вид земли. Ничего не измерили: null. */
  function gradeOf(images) {
    let s = 0, l = 0, n = 0
    for (const img of images.slice(0, 6)) {
      try {
        const c = canvas(48, 48), g = c.getContext('2d', { willReadFrequently: true })
        g.drawImage(img, 0, 0, 48, 48)
        const d = g.getImageData(0, 0, 48, 48).data
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue
          const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2])
          s += a ? (a - b) / a : 0; l += (a + b) / 510; n++
        }
      } catch (e) { warn('grade', e) }
    }
    if (n < 200) return null
    s /= n; l /= n
    return Object.assign({}, LOOKS.real, { sat: clamp(s / 0.45, 0.35, 1.4), light: clamp(0.55 + l * 1.15, 0.7, 1.3), shadow: clamp(0.62 - l * 0.6, 0.28, 0.5) })
  }
  /** Цвет материала в гамме вида. */
  function tint(c, look) {
    const y = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    return c.map((v, i) => clamp((y + (v - y) * look.sat) * look.light * (1 + (i === 0 ? look.warm : i === 2 ? -look.warm : 0)), 0, 255))
  }

  // ── шум ─────────────────────────────────────────────────────────────────
  /** Бесшовный шум значений с периодом per клеток на сторону. */
  function noise(seed, per) {
    const r = rng(seed * 7919 + 13), g = new Float32Array(per * per)
    for (let i = 0; i < g.length; i++) g[i] = r()
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
      const at = (a, b) => g[((b % per + per) % per) * per + ((a % per + per) % per)]
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1)
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
    }
  }

  // ── плитки материалов ───────────────────────────────────────────────────
  const N = 512
  /** Что лежит на материале: трава (штук), камни, трещины, опавшая мелочь, сетка камней мостовой. */
  const KIND = {
    grass: { blades: 9500, pebbles: 16, litter: 420, rough: 1.25, dry: 1 }, dirt: { blades: 120, pebbles: 120, litter: 120, rough: 1 },
    sand: { pebbles: 30, ripple: 1 }, snow: { rough: 0.4 }, ash: { pebbles: 130, litter: 520, rough: 1.5, blades: 160 },
    stone: { pebbles: 60, cracks: 26, rough: 0.8 }, mud: { blades: 90, pebbles: 40, rough: 1.3, litter: 60 },
    asphalt: { pebbles: 10, cracks: 12, rough: 0.7, litter: 40 }, cobble: { stones: 9, rough: 0.6, blades: 90 }, water: { rough: 0.5 },
  }
  /** Нарисовать фигуру и её повторы через край плитки. */
  function wrap(g, x, y, rad, fn) {
    for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
      const X = x + ox, Y = y + oy
      if (X < -rad || Y < -rad || X > N + rad || Y > N + rad) continue
      g.save(); g.translate(X, Y); fn(); g.restore()
    }
  }
  /** Основа: три тона по двум шумам и зерно. */
  function paintBase(g, cols, k, seed) {
    const [base, dark, light] = cols, img = g.createImageData(N, N), d = img.data, r = rng(seed + 5)
    const a = noise(seed, 5), b = noise(seed + 1, 17), c = noise(seed + 2, 64), rough = k.rough || 0.8
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
      const v = a(x * 5 / N, y * 5 / N) * 0.45 + b(x * 17 / N, y * 17 / N) * 0.35 + c(x * 64 / N, y * 64 / N) * 0.2
      const t = (v - 0.5) * 2.1 * rough + (r() - 0.5) * 0.22 + (k.ripple ? Math.sin((x + y) * Math.PI * 2 * 14 / N + b(x * 17 / N, y * 17 / N) * 5) * 0.16 : 0)
      const q = t < 0 ? dark : light, m = Math.min(1, Math.abs(t))
      for (let j = 0; j < 3; j++) d[i + j] = base[j] + (q[j] - base[j]) * m
      d[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
  /** Мостовая: камни со сбитой сеткой, у каждого свой тон, свет сверху слева, тёмные швы. */
  function paintStones(g, cols, count, r) {
    const [base, dark, light] = cols, s = N / count
    g.fillStyle = css(mix(dark, [0, 0, 0], 0.35), 0.8); g.fillRect(0, 0, N, N)
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
      const cx = (x + 0.5 + (y % 2 ? 0.25 : -0.25) + (r() - 0.5) * 0.16) * s, cy = (y + 0.5 + (r() - 0.5) * 0.16) * s
      const t = r(), c = t < 0.5 ? mix(base, dark, 0.5 - t) : mix(base, light, t - 0.3), pts = []
      const rx = s * (0.45 + r() * 0.05), ry = s * (0.42 + r() * 0.06)
      for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2 + (r() - 0.5) * 0.4, q = 0.94 + r() * 0.16, sq = Math.pow(Math.abs(Math.cos(2 * an)), 0.6) * -0.08 + 1.06; pts.push([Math.cos(an) * rx * q * sq, Math.sin(an) * ry * q * sq]) }
      const path = (dx, dy, k) => { g.beginPath(); pts.forEach((p, i) => { const n = pts[(i + 1) % 8], mx = (p[0] + n[0]) / 2 * k + dx, my = (p[1] + n[1]) / 2 * k + dy; if (i) g.quadraticCurveTo(p[0] * k + dx, p[1] * k + dy, mx, my); else g.moveTo(mx, my) }); g.quadraticCurveTo(pts[0][0] * k + dx, pts[0][1] * k + dy, (pts[0][0] + pts[1][0]) / 2 * k + dx, (pts[0][1] + pts[1][1]) / 2 * k + dy); g.closePath(); g.fill() }
      wrap(g, cx, cy, s, () => {
        g.fillStyle = css(mix(c, [0, 0, 0], 0.4)); path(0, s * 0.05, 1)
        g.fillStyle = css(c); path(0, 0, 1)
        g.fillStyle = css(mix(c, light, 0.55), 0.55); path(-s * 0.04, -s * 0.05, 0.72)
        g.fillStyle = css(c, 0.8); path(s * 0.02, s * 0.03, 0.66)
      })
    }
  }
  function paintPebbles(g, cols, count, r) {
    for (let i = 0; i < count; i++) {
      const rad = 1.6 + r() * r() * 6, t = r(), c = mix(mix(cols[0], [120, 116, 108], 0.6), t < 0.5 ? cols[1] : cols[2], 0.35), an = r() * 3
      wrap(g, r() * N, r() * N, 12, () => {
        g.rotate(an)
        g.fillStyle = css(mix(cols[1], [0, 0, 0], 0.45), 0.55); g.beginPath(); g.ellipse(1.2, 1.2, rad * 1.15, rad * 0.85, 0, 0, 7); g.fill()
        g.fillStyle = css(c); g.beginPath(); g.ellipse(0, 0, rad, rad * 0.75, 0, 0, 7); g.fill()
        g.fillStyle = css(mix(c, [255, 255, 255], 0.25), 0.7); g.beginPath(); g.ellipse(-rad * 0.25, -rad * 0.2, rad * 0.5, rad * 0.3, 0, 0, 7); g.fill()
      })
    }
  }
  function paintCracks(g, cols, count, r) {
    g.lineCap = 'round'
    for (let i = 0; i < count; i++) {
      const pts = [[0, 0]]; let an = r() * 7
      for (let k = 0; k < 7; k++) { an += (r() - 0.5) * 1.3; const l = 8 + r() * 16, p = pts[pts.length - 1]; pts.push([p[0] + Math.cos(an) * l, p[1] + Math.sin(an) * l]) }
      const w = 0.8 + r() * 1.4
      wrap(g, r() * N, r() * N, 170, () => { for (const [c, off, a] of [[cols[2], 1.2, 0.35], [mix(cols[1], [0, 0, 0], 0.5), 0, 0.75]]) { g.strokeStyle = css(c, a); g.lineWidth = w; g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0] + off, p[1] + off) : g.moveTo(off, off))); g.stroke() } })
    }
  }
  /** Трава: кисточки вдоль (-1, -1), на карте стоят прямо. От тёмных к светлым, гуще там, где гуще шум. */
  function paintBlades(g, cols, count, look, r, seed) {
    const len = look.blades, dead = look.dry || 1
    const n = noise(seed + 9, 9), dryAt = noise(seed + 17, 6), dry = mix(cols[2], [cols[2][0] * 1.22, cols[2][1] * 1.02, cols[2][2] * 0.95], 1), up = -Math.PI * 3 / 4
    g.lineCap = 'round'
    for (let i = 0; i < count; i++) {
      const x = r() * N, y = r() * N, v = n(x * 9 / N, y * 9 / N), t = i / count
      if (v < 0.22 && r() < 0.8) continue
      const an = up + (r() - 0.5) * 1.1, l = (5 + r() * 9) * len * (0.6 + v * 0.8), bend = (r() - 0.5) * 5
      const top = mix(mix(cols[0], cols[2], clamp(v * 1.8 - 0.3 + (r() - 0.5) * 0.9, 0, 1.35)), dry, clamp((dryAt(x * 6 / N, y * 6 / N) - 0.45 / dead) * 2.6, 0, 0.85))
      const c = mix(mix(cols[1], [0, 0, 0], 0.4), top, clamp(t * 1.35, 0, 1))
      const ex = Math.cos(an) * l, ey = Math.sin(an) * l
      wrap(g, x, y, 24, () => { g.strokeStyle = css(c, 0.85); g.lineWidth = 1 + r() * 1.1; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(ex * 0.5 + bend, ey * 0.5 - bend, ex, ey); g.stroke() })
    }
  }
  function paintLitter(g, cols, count, r) {
    for (let i = 0; i < count; i++) {
      const c = mix(r() < 0.5 ? cols[1] : cols[2], [128, 104, 74], 0.35), l = 1.5 + r() * 5, an = r() * 7
      wrap(g, r() * N, r() * N, 8, () => { g.rotate(an); g.fillStyle = css(c, 0.5 + r() * 0.4); g.fillRect(-l / 2, -0.6, l, 1.1 + r()) })
    }
  }
  const tiles = new Map()
  /** Бесшовная плитка материала 512 px. colors: [основа, тёмный, светлый]. */
  function tile(name, colors, look, seed) {
    const key = [name, colors.join(), JSON.stringify(look), seed].join('|')
    if (tiles.has(key)) return tiles.get(key)
    const k = KIND[name] || KIND.dirt, c = canvas(N, N), g = c.getContext('2d'), r = rng(seed * 31 + name.length * 977), cols = colors.map(h => tint(rgb(h), look))
    paintBase(g, cols, k, seed + name.length)
    if (k.stones) paintStones(g, cols, k.stones, r)
    if (k.cracks) paintCracks(g, cols, k.cracks, r)
    if (k.litter) paintLitter(g, cols, k.litter * look.litter, r)
    if (k.pebbles) paintPebbles(g, cols, k.pebbles * look.litter, r)
    if (k.blades) paintBlades(g, name === 'grass' ? cols : ['#4d6a33', '#3a5226', '#66833f'].map(h => tint(rgb(h), look)), k.blades, look, r, seed)
    tiles.set(key, c)
    return c
  }

  // ── живые края ──────────────────────────────────────────────────────────
  function blur(f, w, h, rad) {
    const t = new Float32Array(f.length), n = rad * 2 + 1
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -rad; x <= rad; x++) s += f[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += f[y * w + Math.min(w - 1, x + rad + 1)] - f[y * w + Math.max(0, x - rad)] } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -rad; y <= rad; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { f[y * w + x] = s / n; s += t[Math.min(h - 1, y + rad + 1) * w + x] - t[Math.max(0, y - rad) * w + x] } }
    return f
  }
  /**
   * Поле материала в клетках карты: fill(ctx, q) рисует белым его клетки на холсте q точек на клетку; поле размыто
   * и сбито шумом, край там, где 0.5. → { f, w, h, q }.
   */
  function field(cols, rows, q, fill, p) {
    const w = cols * q, h = rows * q, c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true })
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; fill(g, q)
    const d = g.getImageData(0, 0, w, h).data, f = new Float32Array(w * h)
    for (let i = 0; i < f.length; i++) f[i] = d[i * 4] / 255
    const rad = Math.max(1, Math.round(q * p.soft)); blur(f, w, h, rad); blur(f, w, h, rad)
    const a = noise(p.seed, 64), b = noise(p.seed + 3, 64)
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (f[i] > 0.02 && f[i] < 0.98) f[i] += ((a(x / q * 1.3, y / q * 1.3) - 0.5) * 0.65 + (b(x / q * 4.1, y / q * 4.1) - 0.5) * 0.35) * p.wild
    return { f, w, h, q }
  }
  /** Маска поля картинкой: прозрачность от 0 до 1 между порогами lo и hi. */
  function maskOf(F, lo, hi) {
    const c = canvas(F.w, F.h), g = c.getContext('2d'), im = g.createImageData(F.w, F.h)
    for (let i = 0; i < F.f.length; i++) im.data[i * 4 + 3] = clamp((F.f[i] - lo) / (hi - lo), 0, 1) * 255
    g.putImageData(im, 0, 0)
    return c
  }
  let pad = null
  /** Общий черновой холст: на большой карте новый на каждый слой стоит дороже самой рисовки. */
  function scratch(w, h) { if (!pad || pad.width !== w || pad.height !== h) pad = canvas(w, h); return pad }
  /** Материал внутри поля: тёмная кромка под краем, потом сама плитка. paint(ctx) заливает холст узором. */
  function layField(ctx, F, paint, rim) {
    const W = ctx.canvas.width, H = ctx.canvas.height
    const l = scratch(W, H), g = l.getContext('2d')
    const stamp = (mask, fill) => { g.globalCompositeOperation = 'copy'; g.drawImage(mask, 0, 0, W, H); g.globalCompositeOperation = 'source-in'; fill(g); ctx.drawImage(l, 0, 0) }
    if (rim) stamp(maskOf(F, 0.3, 0.52), (g) => { g.fillStyle = rim; g.fillRect(0, 0, W, H) })
    stamp(maskOf(F, 0.44, 0.56), paint)
  }
  /** Край карты неровный и сходит на нет: без него земля обрывается ножом. */
  function fray(ctx, cols, rows, q, seed) {
    const F = field(cols, rows, q, (g, n) => g.fillRect(n * 0.75, n * 0.75, (cols - 1.5) * n, (rows - 1.5) * n), { soft: 0.22, wild: 0.6, seed })
    ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(maskOf(F, 0.25, 0.75), 0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore()
  }
  /** Гамма всей карты фильтром камеры (Phaser 4 и 3.60+): дома и деревья бледнеют вместе с землёй. Снять: вернувшаяся функция. */
  function gradeCamera(cam, look) {
    if (!look.cam) return null
    try {
      const list = cam.filters ? cam.filters.internal : cam.postFX
      if (!list || !list.addColorMatrix) return null
      const f = list.addColorMatrix(), m = f.colorMatrix || f
      m.saturate(look.cam[0]); m.contrast(look.cam[1], true)
      return () => { try { list.remove(f) } catch (_) {} }
    } catch (e) { warn('camera', e); return null }
  }
  /** Крупные тёмные и светлые пятна по всей земле: повтор плитки не виден. */
  function mottle(ctx, seed, power) {
    const n = 96, c = canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), a = noise(seed + 21, 7), b = noise(seed + 22, 19)
    for (let i = 0; i < n * n; i++) { const x = i % n, y = (i - x) / n, v = (a(x * 7 / n, y * 7 / n) * 0.65 + b(x * 19 / n, y * 19 / n) * 0.35 - 0.5) * 2, p = i * 4; im.data[p] = im.data[p + 1] = im.data[p + 2] = v > 0 ? 235 : 0; im.data[p + 3] = Math.min(1, Math.abs(v)) * power * (v > 0 ? 110 : 190) }
    g.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, ctx.canvas.width, ctx.canvas.height)
  }
  /** Кустики травы стоймя на холсте земли: list точек [x, y] в точках холста, s — масштаб, look и colors как у плитки. */
  function tufts(ctx, list, s, colors, look, r) {
    const cols = colors.map(h => tint(rgb(h), look)), q = Math.SQRT1_2
    for (const [x, y] of list) {
      ctx.save(); ctx.transform(q * s, -q * s, 2 * q * s, 2 * q * s, x, y) // экран → земля: поворот на -45° и растяжение вдвое
      ctx.fillStyle = css(mix(cols[1], [0, 0, 0], 0.5), 0.3); ctx.beginPath(); ctx.ellipse(1, 0, 7, 2.6, 0, 0, 7); ctx.fill()
      const n = 5 + Math.floor(r() * 6)
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1) - 0.5) * 2, l = (7 + r() * 8) * look.blades * (1 - Math.abs(u) * 0.35), c = mix(cols[1], mix(cols[0], cols[2], r()), 0.35 + r() * 0.65)
        ctx.strokeStyle = css(c); ctx.lineWidth = 1 + r() * 0.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(u * 3, 0); ctx.quadraticCurveTo(u * 4, -l * 0.6, u * (5 + r() * 4), -l); ctx.stroke()
      }
      ctx.restore()
    }
  }

  // ── посадка картинки на сетку ───────────────────────────────────────────
  /**
   * Подножие стен картинки: нижний угол и длина двух нижних краёв, идущих под 2 к 1. { x, y, left, right } в точках
   * картинки или null (камера другая, края не нашлись). Скат крыши, труба и вывеска шире стен в счёт не идут.
   */
  function footOf(d, w, h) {
    const low = new Int32Array(w).fill(-1)
    for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (d[(y * w + x) * 4 + 3] > 120) { low[x] = y; break }
    // голосование: для каждого угла x0 ищем высоту, на которую ложится больше всего нижних точек
    const tol = Math.max(3, w * 0.03), step = Math.max(1, Math.round(w / 160))
    let best = null
    for (let x0 = Math.round(w * 0.2); x0 <= w * 0.8; x0 += step) {
      const e = []
      for (let x = 0; x < w; x += step) if (low[x] >= 0) e.push(low[x] + Math.abs(x - x0) / 2)
      e.sort((a, b) => a - b)
      let n = 0, y = 0
      for (let a = 0, b = 0; a < e.length; a++) { while (b < e.length && e[b] - e[a] <= tol * 2) b++; if (b - a > n) { n = b - a; y = e[(a + b) >> 1] } }
      // при равном числе точек угол тот, у которого они лежат теснее
      const score = e.reduce((q, v) => q + Math.max(0, 1 - Math.abs(v - y) / tol), 0)
      if (!best || score > best.score) best = { score, n, x: x0, y }
    }
    if (!best) return null
    // концы края: дальше всего от угла, пока точки лежат на линии без большого пропуска
    const walk = (dir) => { let last = best.x, miss = 0; for (let x = best.x; x >= 0 && x < w && miss < w * 0.22; x += dir) { if (low[x] >= 0 && Math.abs(low[x] + Math.abs(x - best.x) / 2 - best.y) <= tol) { last = x; miss = 0 } else miss++ } return Math.abs(last - best.x) }
    const left = walk(-1), right = walk(1)
    return left > w * 0.25 && right > w * 0.25 && left + right > w * 0.66 && best.n * step > w * 0.5 ? { x: best.x, y: best.y, left, right } : null
  }

  // ── тени ────────────────────────────────────────────────────────────────
  /** Тень здания на земле: пятно w x h клеток, вытянутое от солнца слева на высоту tall (в полуширинах клетки). Холст и его угол (ox, oy) от верхнего угла пятна. */
  function boxShadow(hw, w, h, tall) {
    const k = 0.25, s = hw * k, sx = tall * 0.5, sy = -tall * 0.24, pad = 8
    const pts = [[0, 0], [w, 0], [w, h], [0, h]].flatMap(([x, y]) => [[x, y], [x + sx, y + sy]]).map(([x, y]) => [(x - y) * s, (x + y) * s / 2])
    const x0 = Math.min(...pts.map(p => p[0])) - pad, y0 = Math.min(...pts.map(p => p[1])) - pad, x1 = Math.max(...pts.map(p => p[0])) + pad, y1 = Math.max(...pts.map(p => p[1])) + pad
    const c = canvas(x1 - x0, y1 - y0), g = c.getContext('2d'), hull = hullOf(pts)
    g.translate(-x0, -y0); g.fillStyle = 'rgba(0,0,0,.2)'
    for (const [dx, dy] of [[0, 0], [2, 1], [-2, 1], [1, -1], [-1, -1], [3, 0]]) { g.beginPath(); hull.forEach((p, i) => (i ? g.lineTo(p[0] + dx, p[1] + dy) : g.moveTo(p[0] + dx, p[1] + dy))); g.closePath(); g.fill() }
    return { canvas: c, ox: x0 / k, oy: y0 / k, scale: 1 / k }
  }
  function hullOf(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const s = []; for (const q of l) { while (s.length > 1 && cr(s[s.length - 2], s[s.length - 1], q) <= 0) s.pop(); s.push(q) } s.pop(); return s }
    return half(p).concat(half(p.reverse()))
  }
  /** Тень предмета: его силуэт, положенный на землю вправо. Холст и точка ног (fx, fy) в его точках. */
  function castShadow(img, sx, sy, sw, sh, foot) {
    const k = Math.min(1, 96 / Math.max(sw, sh)), w = sw * k, h = sh * k, fy = h * foot
    const c = canvas(w * 0.7 + h * 0.75 + 8, w * 0.4 + h * 0.2 + 8), g = c.getContext('2d'), fx = w * 0.35 + 4, ty = w * 0.2 + 4
    const t = canvas(w, h), tg = t.getContext('2d'); tg.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#000'; tg.fillRect(0, 0, w, h)
    for (const [dx, dy] of [[0, 0], [1.5, 0.5], [-1, 0.8], [0.5, -0.8]]) { g.globalAlpha = 0.4; g.setTransform(0.62, -0.3, -0.7, -0.09, fx + dx, ty + dy); g.drawImage(t, -w / 2, -fy) }
    return { canvas: c, fx, fy: ty, scale: 1 / k }
  }

  // ── вода ────────────────────────────────────────────────────────────────
  const FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'uniform sampler2D iChannel0;', 'uniform float uTime;', 'uniform vec4 uRect;', 'uniform vec3 uIso;', 'uniform vec3 uDeep;', 'uniform vec3 uMid;', 'uniform vec3 uFoam;', 'uniform float uPx;', 'uniform float uTop;',
    'varying vec2 outTexCoord;',
    'float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }',
    'float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }',
    'void main() {',
    '  vec2 w = uRect.xy + vec2(outTexCoord.x, mix(outTexCoord.y, 1.0 - outTexCoord.y, uTop)) * uRect.zw;',
    '  if (uPx > 1.0) w = (floor(w / uPx) + 0.5) * uPx;',
    '  vec2 c = vec2(w.x / uIso.x + w.y * 2.0 / uIso.x, w.y * 2.0 / uIso.x - w.x / uIso.x) * 0.5;', // клетки карты
    '  if (c.x < 0.0 || c.y < 0.0 || c.x > uIso.y || c.y > uIso.z) { gl_FragColor = vec4(0.0); return; }',
    '  float d = texture2D(iChannel0, c / uIso.yz).r;', // 0.5 берег, 1 глубина
    '  if (d < 0.47) { gl_FragColor = vec4(0.0); return; }',
    '  float deep = smoothstep(0.5, 0.98, d);',
    '  vec2 g = vec2(w.x, w.y * 2.0) / uIso.x;', // земля без сжатия, в полуширинах клетки
    '  vec2 q = g + (vec2(vn(g * 1.1 + uTime * 0.09), vn(g * 1.1 + 31.0 - uTime * 0.07)) - 0.5) * 1.1;',
    '  float h = sin(dot(q, vec2(0.86, 0.5)) * 3.4 - uTime * 1.1) * 0.4 + sin(dot(q, vec2(-0.6, 0.8)) * 5.3 + uTime * 0.9) * 0.26;',
    '  float chop = vn(vec2(q.x * 5.0, q.y * 11.0) - vec2(uTime * 0.7, uTime * 0.3));',
    '  h += (vn(vec2(q.x * 2.1, q.y * 5.0) + vec2(uTime * 0.45, uTime * 0.2)) - 0.5) * 1.1 + (chop - 0.5) * 0.7;',
    '  float lv = mix(0.78, 0.2, deep) + h * 0.2;',
    '  lv = mix(lv, floor(lv * 7.0 + 0.5) / 7.0, 0.65);', // ступени тона: видны мазки, как у картинок
    '  vec3 col = mix(uDeep, uMid, clamp(lv, 0.0, 1.0)) + max(0.0, lv - 0.8) * 0.5 * uFoam;',
    '  if (chop > 0.8 && h > 0.2) col = mix(col, uFoam, 0.4);',
    '  vec2 cell = floor(g * vec2(9.0, 14.0)); float r = hash(cell + 13.0);',
    '  if (r > 0.94 && deep > 0.15) { vec2 f = fract(g * vec2(9.0, 14.0)) - 0.5; float ph = fract(r * 11.0 + uTime * (0.2 + r * 0.3)); col = mix(col, vec3(1.0), smoothstep(0.1, 0.0, ph) * smoothstep(0.3, 0.0, length(f)) * 0.8); }',
    '  float wave = fract(uTime * 0.16 + vn(c * 1.7) * 1.0), front = mix(0.72, 0.52, wave), n = vn(g * 8.0 + uTime * 0.3);',
    '  col = mix(col, uFoam, (1.0 - smoothstep(0.0, 0.025, abs(d - front))) * step(0.3 + wave * 0.35, n) * 0.8);', // прибой
    '  col = mix(col, uFoam, (1.0 - smoothstep(0.5, 0.56, d)) * (0.35 + 0.35 * n));', // пена у самой кромки
    '  float a = smoothstep(0.47, 0.53, d) * mix(0.82, 0.97, deep) * smoothstep(0.3, 1.3, min(min(c.x, c.y), min(uIso.y - c.x, uIso.z - c.y)));',
    '  gl_FragColor = vec4(col * a, a);',
    '}',
  ].join('\n')
  /**
   * Вода поверх земли: один прямоугольник с шейдером на клетки воды (Phaser 3 и 4). F — поле воды (field),
   * P — проекция, colors — [глубина, мель, пена]. → { obj, destroy } или null (нет WebGL: останется нарисованная).
   */
  function water(scene, F, cols, rows, P, colors, px, depth) {
    const PH = root.Phaser, ren = scene.sys.renderer
    if (!PH || !ren || !ren.gl || !scene.add.shader) return null
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
    const c = canvas(F.w, F.h), g = c.getContext('2d'), im = g.createImageData(F.w, F.h)
    for (let i = 0; i < F.f.length; i++) {
      const v = clamp(F.f[i], 0, 1) * 255, p = i * 4
      im.data[p] = im.data[p + 1] = im.data[p + 2] = v; im.data[p + 3] = 255
      if (v > 110) { const X = i % F.w, Y = (i - X) / F.w, cx = X / F.q, cy = Y / F.q; x0 = Math.min(x0, (cx - cy) * P.hw); x1 = Math.max(x1, (cx - cy) * P.hw); y0 = Math.min(y0, (cx + cy) * P.hw / 2); y1 = Math.max(y1, (cx + cy) * P.hw / 2) }
    }
    if (x1 < x0) return null
    g.putImageData(im, 0, 0)
    const key = 'golem:iso2d:water:' + Math.random().toString(36).slice(2, 9), pad = P.hw
    const pot = canvas(512, 512), pg = pot.getContext('2d') // Phaser 3 повторяет текстуру шейдера, а это можно только со стороной в степень двойки
    pg.imageSmoothingQuality = 'high'; pg.drawImage(c, 0, 0, 512, 512)
    scene.textures.addCanvas(key, pot)
    const rect = [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2], v4 = parseInt(PH.VERSION, 10) >= 4, t0 = scene.time ? scene.time.now : 0
    const now = () => ((scene.time ? scene.time.now : 0) - t0) / 1000 % 3600
    const gl = (v) => v.map(n => n / 255), iso = [P.hw, cols, rows], at = [rect[0] + P.ox, rect[1] + P.oy]
    let obj = null, tick = null
    if (v4) {
      // холст ложится в память видеокарты снизу вверх, строку маски переворачиваем в шейдере
      const frag = FRAG.replace('texture2D(iChannel0, c / uIso.yz)', 'texture2D(iChannel0, vec2(c.x / uIso.y, 1.0 - c.y / uIso.z))')
      obj = scene.add.shader({ name: 'golemIsoWater', fragmentSource: frag, setupUniforms: (set) => {
        set('iChannel0', 0); set('uTime', now()); set('uRect', rect); set('uIso', iso); set('uDeep', gl(colors[0])); set('uMid', gl(colors[1])); set('uFoam', gl(colors[2])); set('uPx', px || 1); set('uTop', 1)
      } }, at[0], at[1], rect[2], rect[3], [key])
    } else {
      const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] })
      const base = new PH.Display.BaseShader('golemIsoWater', FRAG.replace('outTexCoord;', 'fragCoord;').replace('outTexCoord.x, mix(outTexCoord.y, 1.0 - outTexCoord.y, uTop)', 'fragCoord.x / uRect.z, 1.0 - fragCoord.y / uRect.w'), null, {
        uTime: { type: '1f', value: 0 }, uRect: { type: '4f', value: { x: rect[0], y: rect[1], z: rect[2], w: rect[3] } }, uIso: { type: '3f', value: v3(iso) },
        uDeep: { type: '3f', value: v3(gl(colors[0])) }, uMid: { type: '3f', value: v3(gl(colors[1])) }, uFoam: { type: '3f', value: v3(gl(colors[2])) }, uPx: { type: '1f', value: px || 1 }, uTop: { type: '1f', value: 1 },
      })
      obj = scene.add.shader(base, at[0], at[1], rect[2], rect[3], [key])
      tick = () => { try { obj.setUniform('uTime.value', now()) } catch (_) {} }
      scene.events.on('update', tick)
    }
    obj.setOrigin(0, 0).setDepth(depth)
    return { obj, destroy() { if (tick) scene.events.off('update', tick); obj.destroy(); if (scene.textures.exists(key)) scene.textures.remove(key) } }
  }

  G.iso2dArt = { LOOKS, fray, gradeCamera, lookOf, gradeOf, tint, rgb, css, mix, noise, tile, field, maskOf, layField, mottle, tufts, footOf, boxShadow, castShadow, water }
})(typeof window !== 'undefined' ? window : globalThis)
