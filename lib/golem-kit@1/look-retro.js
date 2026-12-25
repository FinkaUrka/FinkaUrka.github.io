/*
 * look-retro.js: ретро-стили 8 бит, 16 бит, 32 бита (24.11.2026, решение Димы). Обычный скрипт после golem-kit.js;
 * look2d.js ставит его сам рядом с собой (как juice2d.js), для чистого canvas подключите тегом. Даёт Golem.retro (R):
 * правила стиля держит код, а не только описание для модели.
 *
 *   R.spec(style, { variant: 'gb' }) числа стиля: экран, цвета спрайта и экрана, бит на канал, герой, плитка, блок;
 *     те же, что shared/golemRetro.ts (tests/golemRetro.test.mjs сверяет), и та же своя палитра 8 бит R.NES;
 *   R.size(style, aspect) экран игры: короткая сторона стиля, длинная по пропорции (16 / 9 широкий, 9 / 16 высокий);
 *   R.phaser(style, config) конфиг Phaser: экран стиля во весь экран без сглаживания (ближайший сосед), roundPixels;
 *     целое увеличение, только если оно теряет не больше 10 % площади (ПК), иначе вписывание (телефон, Дима 24.11);
 *     дальше Golem.look2d(this) как обычно;
 *   look2d в ретро-стиле сам зовёт R.attach(scene, L): проход камеры (сетка стиля без субпикселей, палитра 8 бит или
 *     15-битный цвет с дизерингом Байера), цвета каждого спрайта L.tex и L.img (3 или 15 и прозрачный, 32 бита: 15 бит),
 *     у 8 бит поворот спрайтов только ступенями по 90°;
 *   R.screen(canvas, { style, setting }) то же для чистого canvas: рисуйте в s.ctx (экран стиля), в конце кадра s.present();
 *   R.quantize, R.limit, R.blocks, R.depth: картинка к палитре и сетке; R.ramp(style, hex, n) рампа для эффектов;
 *   R.sound({ style, seed }) звуки чипа: 8 бит два квадрата (скважность 12.5/25/50 %), треугольник, шум; 16 бит простое
 *     FM; 32 бита звуки набора. Свой звук у каждой игры (зерно по адресу страницы), без звона: короткие спады, низ и
 *     середина, удары из шума. Подмена Golem.sound.play звуком чипа только по look2d.use({ chip: true }): звук ждёт
 *     решения владельца (24.11, страница прослушивания demo-chip.html), по умолчанию играют звуки набора.
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  if (G.retro) return
  const warn = (where, e) => { try { console.warn('[golem-kit] look-retro ' + where, e) } catch (_) {} }
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

  // ---------- числа стиля (shared/golemRetro.ts те же) ----------

  const SPECS = {
    '8bit': { key: '8bit', screen: { w: 256, h: 240 }, spriteColors: 3, screenColors: 25, bits: 0, hero: { w: 16, h: 32 }, spriteMax: 32, tile: 8, block: 16, blockColors: 4, layerColors: 13, layers: 1, dither: 0 },
    '16bit': { key: '16bit', screen: { w: 320, h: 224 }, spriteColors: 15, screenColors: 256, bits: 5, hero: { w: 32, h: 48 }, spriteMax: 64, tile: 8, block: 0, blockColors: 0, layerColors: 64, layers: 4, dither: 0.35 },
    '32bit': { key: '32bit', screen: { w: 320, h: 240 }, spriteColors: 255, screenColors: 0, bits: 5, hero: { w: 64, h: 100 }, spriteMax: 128, tile: 0, block: 0, blockColors: 0, layerColors: 0, layers: 4, dither: 0.6 },
  }
  // Своя палитра в духе NES: чёрный, 4 ряда по 12 оттенков (формула YIQ, как сигнал видеочипа), 4 серых, белый.
  const NES = [
    '#000000',
    '#007800', '#286c00', '#545800', '#7c3c00', '#942014', '#981064', '#840cac', '#5c18d8', '#3030dc', '#0848b4', '#006474', '#007424',
    '#30c004', '#60b400', '#949800', '#c47800', '#e45844', '#e444a8', '#cc40fc', '#a04cfc', '#6868fc', '#3888fc', '#1ca8b8', '#18bc58',
    '#7cfc50', '#a4f020', '#d4d81c', '#fcb844', '#fc9c8c', '#fc8ce4', '#fc88fc', '#e094fc', '#acacfc', '#80c8fc', '#68e8f8', '#64f8a0',
    '#c4fcb0', '#d8fc9c', '#f0f098', '#fce0ac', '#fcd4cc', '#fcccf4', '#fcccfc', '#f4d0fc', '#dcdcfc', '#c8e8fc', '#bcf4fc', '#bcfcd4',
    '#202020', '#4c4c4c', '#787878', '#b4b4b4',
    '#fcfcfc',
  ]
  // Карманная приставка: 160x144, 4 оттенка.
  const GB = { screen: { w: 160, h: 144 }, palette: ['#0f2a1c', '#36643a', '#8aac56', '#d4e49c'] }
  const retroOf = (s) => (s === '8bit' || s === '16bit' || s === '32bit' ? s : null)

  function spec(style, o) {
    const k = retroOf(style) || (style && style.retro) || '16bit'
    const s = Object.assign({}, SPECS[k], { screen: Object.assign({}, SPECS[k].screen), hero: Object.assign({}, SPECS[k].hero) })
    s.master = k === '8bit' ? NES : null
    if (k === '8bit' && o && (o.variant === 'gb' || o.variant === 'handheld')) {
      s.screen = Object.assign({}, GB.screen); s.screenColors = 4; s.layerColors = 4; s.master = GB.palette; s.variant = 'gb'
    }
    return s
  }
  // Экран игры: короткая сторона стиля, длинная по пропорции, кратно 8 (плитка).
  function size(style, aspect, o) {
    const s = spec(style, o), short = s.screen.h
    const a = aspect === 'wide' ? 16 / 9 : aspect === 'tall' ? 9 / 16 : num(aspect, s.screen.w / s.screen.h)
    const r8 = (v) => Math.max(8, Math.round(v / 8) * 8)
    return a >= 1 ? { w: r8(short * a), h: short } : { w: short, h: r8(short / a) }
  }
  // Увеличение: целое число пикселей устройства на пиксель стиля, если так теряется не больше 10 % площади вписывания
  // (ПК); иначе 0, и игра вписывается в экран целиком (телефон: игра на весь экран, Дима 24.11), ближайшим соседом.
  const ZOOM_KEEP = 0.9
  function zoomOf(sz, W, H, dpr) {
    const d = num(dpr, 1) || 1, fit = Math.min(W / sz.w, H / sz.h), k = Math.floor(fit * d + 1e-6)
    return k >= 1 && ((k / d) / fit) ** 2 >= ZOOM_KEEP ? k / d : 0
  }
  const snap = (v, u) => { u = num(u, 1) || 1; return Math.round(v / u) * u }

  // ---------- цвет ----------

  const rgbOf = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const hexOf = (c) => '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')
  // Расстояние с весами под глаз (зелёный важнее), как в look2d и look3d-pixel.
  const dist = (r, g, b, q) => 2 * (r - q[0]) ** 2 + 4 * (g - q[1]) ** 2 + 3 * (b - q[2]) ** 2
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
  function nearest(pal, r, g, b) {
    let bi = 0, bd = Infinity
    for (let i = 0; i < pal.length; i++) { const d = dist(r, g, b, pal[i]); if (d < bd) { bd = d; bi = i } }
    return bi
  }
  // Таблица 15-битный цвет -> номер в палитре (32768 ячеек): палитра на кадр без перебора.
  const luts = new Map()
  function lutOf(pal) {
    const key = pal.map(hexOf).join('')
    let t = luts.get(key)
    if (t) return t
    t = new Uint8Array(32768)
    for (let r = 0; r < 32; r++) for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) t[(r << 10) | (g << 5) | b] = nearest(pal, r * 8.226, g * 8.226, b * 8.226)
    if (luts.size > 16) luts.clear()
    luts.set(key, t)
    return t
  }
  // Порог Байера 4x4 в 0..1.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  const bayer = (x, y) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16
  // Канал в bits бит (5: 32 ступени) с порогом дизеринга.
  const level = (v, L, t) => Math.round(clamp(Math.round((v / 255) * L + t), 0, L) * (255 / L))

  // Медианное сечение: n цветов, каждый в 15 битах (5 бит на канал).
  function medianCut(data, n) {
    const hist = new Map()
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue
      const k = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
      hist.set(k, (hist.get(k) || 0) + 1)
    }
    const all = [...hist].map(([k, c]) => [(k >> 10) & 31, (k >> 5) & 31, k & 31, c])
    if (!all.length) return []
    let boxes = [all]
    const range = (b, ch) => { let lo = 99, hi = -1; for (const e of b) { if (e[ch] < lo) lo = e[ch]; if (e[ch] > hi) hi = e[ch] } return hi - lo }
    while (boxes.length < n) {
      let bi = -1, bs = 0, bch = 0
      boxes.forEach((b, i) => { if (b.length < 2) return; for (let ch = 0; ch < 3; ch++) { const s = range(b, ch) * b.reduce((a, e) => a + e[3], 0); if (s > bs) { bs = s; bi = i; bch = ch } } })
      if (bi < 0) break
      const b = boxes[bi].slice().sort((p, q) => p[bch] - q[bch])
      const total = b.reduce((a, e) => a + e[3], 0)
      let acc = 0, cut = 1
      for (let i = 0; i < b.length - 1; i++) { acc += b[i][3]; if (acc >= total / 2) { cut = i + 1; break } }
      boxes = boxes.slice(0, bi).concat([b.slice(0, cut), b.slice(cut)], boxes.slice(bi + 1))
    }
    return boxes.map((b) => {
      const w = b.reduce((a, e) => a + e[3], 0)
      return [0, 1, 2].map((ch) => Math.round(Math.round(b.reduce((a, e) => a + e[ch] * e[3], 0) / w) * (255 / 31)))
    })
  }
  // n цветов из палитры под эту картинку: до 3 перебором всех троек, больше жадно (каждый следующий снижает ошибку сильнее).
  function pickFrom(pal, data, n) {
    const count = new Float64Array(pal.length)
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 128) count[nearest(pal, data[i], data[i + 1], data[i + 2])]++
    const used = []
    count.forEach((c, i) => { if (c > 0) used.push(i) })
    if (used.length <= n) return used.map((i) => pal[i])
    const D = used.map((i) => used.map((j) => dist(pal[i][0], pal[i][1], pal[i][2], pal[j])))
    const err = (set) => { let e = 0; for (let a = 0; a < used.length; a++) { let m = Infinity; for (const s of set) m = Math.min(m, D[a][s]); e += m * count[used[a]] } return e }
    let best = null, be = Infinity
    if (n <= 3) {
      const m = used.length
      const rec = (start, set) => {
        if (set.length === n) { const e = err(set); if (e < be) { be = e; best = set.slice() } return }
        for (let i = start; i < m; i++) { set.push(i); rec(i + 1, set); set.pop() }
      }
      rec(0, [])
    } else {
      best = []
      while (best.length < n) {
        let bi = -1
        for (let i = 0; i < used.length; i++) { if (best.includes(i)) continue; const e = err(best.concat(i)); if (e < be || bi < 0) { be = e; bi = i } }
        best.push(bi); be = Infinity
      }
    }
    return best.map((i) => pal[used[i]])
  }

  // quantize(img, { palette, colors, bits, dither, alpha }) -> { data, width, height, colors }: новая картинка.
  // palette (hex): цвета только из неё, colors сколько из неё взять под эту картинку; без палитры colors — медианным
  // сечением в 15 битах; bits — глубина канала (5 = 15-битный цвет) с дизерингом. Прозрачность только 0 или 255.
  function quantize(img, o) {
    o = o || {}
    const W = img.width, H = img.height, src = img.data, data = new Uint8ClampedArray(src.length)
    const th = num(o.alpha, 128), dither = clamp(num(o.dither, 0), 0, 1)
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3] >= th
      data[i] = a ? src[i] : 0; data[i + 1] = a ? src[i + 1] : 0; data[i + 2] = a ? src[i + 2] : 0; data[i + 3] = a ? 255 : 0
    }
    let pal = o.palette ? o.palette.map(rgbOf) : null
    if (pal && o.colors && o.colors < pal.length) pal = pickFrom(pal, data, o.colors)
    else if (!pal && o.colors && o.colors < 4096) pal = medianCut(data, o.colors)
    if (pal && pal.length) {
      const lut = !dither && pal.length < 256 ? lutOf(pal) : null
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        if (!data[i + 3]) continue
        let c
        if (lut) c = pal[lut[((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)]]
        else if (!dither) c = pal[nearest(pal, data[i], data[i + 1], data[i + 2])]
        else {
          // Дизеринг между двумя ближайшими цветами палитры по порогу Байера.
          let a = 0, b = 0, da = Infinity, db = Infinity
          for (let k = 0; k < pal.length; k++) { const d = dist(data[i], data[i + 1], data[i + 2], pal[k]); if (d < da) { db = da; b = a; da = d; a = k } else if (d < db) { db = d; b = k } }
          const A = pal[a], B = pal[b], s = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], ss = s[0] * s[0] + s[1] * s[1] + s[2] * s[2]
          const t = ss ? clamp(((data[i] - A[0]) * s[0] + (data[i + 1] - A[1]) * s[1] + (data[i + 2] - A[2]) * s[2]) / ss, 0, 1) : 0
          c = t * dither * 2 > bayer(p % W, (p / W) | 0) ? B : A
        }
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]
      }
    }
    if (num(o.bits, 0) > 0 && !(pal && pal.length)) depth({ data, width: W, height: H }, o.bits, dither)
    const used = new Set()
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) used.add(hexOf([data[i], data[i + 1], data[i + 2]]))
    return { data, width: W, height: H, colors: [...used] }
  }
  // Глубина канала bits бит с порогом Байера (dither 0..1): на месте.
  function depth(img, bits, dither) {
    const L = (1 << clamp(num(bits, 5), 1, 8)) - 1, W = img.width, d = img.data, k = clamp(num(dither, 0), 0, 1)
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      if (!d[i + 3]) continue
      const t = (bayer(p % W, (p / W) | 0) - 0.5) * k
      d[i] = level(d[i], L, t); d[i + 1] = level(d[i + 1], L, t); d[i + 2] = level(d[i + 2], L, t)
    }
    return img
  }
  // Блоки фона 8 бит: в каждом блоке block x block не больше max цветов (самые частые), остальные к ближайшему из них. На месте.
  function blocks(img, block, max) {
    const W = img.width, H = img.height, d = img.data, B = num(block, 16), M = num(max, 4)
    for (let by = 0; by < H; by += B) for (let bx = 0; bx < W; bx += B) {
      const cnt = new Map()
      for (let y = by; y < Math.min(H, by + B); y++) for (let x = bx; x < Math.min(W, bx + B); x++) {
        const i = (y * W + x) * 4
        if (!d[i + 3]) continue
        const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]
        cnt.set(k, (cnt.get(k) || 0) + 1)
      }
      if (cnt.size <= M) continue
      const keep = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, M).map(([k]) => [(k >> 16) & 255, (k >> 8) & 255, k & 255])
      for (let y = by; y < Math.min(H, by + B); y++) for (let x = bx; x < Math.min(W, bx + B); x++) {
        const i = (y * W + x) * 4
        if (!d[i + 3]) continue
        const c = keep[nearest(keep, d[i], d[i + 1], d[i + 2])]
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]
      }
    }
    return img
  }

  // Фоновая палитра 8 бит из цветов сеттинга (до 13: общий цвет и 4 палитры по 3), остальное место экрана (до 25) спрайтам.
  function bgPalette(look, s) {
    if (s.variant === 'gb') return GB.palette.slice()
    const p = (look && look.palette) || {}
    const order = [p.sky, p.ground, p.scenery, p.path, p.horizon, p.rock, p.wood, p.leaf, p.accent, p.danger, p.gold, p.ink]
    const master = NES.map(rgbOf), out = []
    for (const h of order) { if (!h) continue; const c = NES[nearest(master, ...rgbOf(h))]; if (!out.includes(c)) out.push(c) }
    for (const c of ['#000000', '#fcfcfc']) if (!out.includes(c)) out.push(c)
    return out.slice(0, s.layerColors)
  }
  // Одна палитра стиля на всю игру (эффекты Golem.vfx, рисование кодом Golem.px, сгенерированные картинки на сервере:
  // shared/golemRetro.ts golemRetroSnap и golemRetroSnapRamp те же): 8 бит — ближайший цвет мастер-палитры, 16 и 32 бита —
  // 15-битный цвет. Рампа 8 бит не больше 3 разных цветов (как у спрайта): тёмный, средний и светлый в порядке рампы.
  function snapHex(style, hex) {
    const s = retroOf(style)
    if (!s) return hex
    const c = rgbOf(hex)
    return s === '8bit' ? NES[nearest(NES.map(rgbOf), c[0], c[1], c[2])] : hexOf(c.map((v) => level(v, 31, 0)))
  }
  // 8 бит: из цветов мастер-палитры, ближайших к ступеням, три с наименьшей ошибкой к исходной рампе (перебор троек);
  // каждая ступень берёт ближайший к своему исходному цвету из трёх. Порядок ступеней сохраняется.
  function snapRamp(style, list) {
    const src = list || [], steps = src.map((h) => snapHex(style, h))
    if (retroOf(style) !== '8bit') return steps
    const uniq = steps.filter((h, i) => steps.indexOf(h) === i)
    if (uniq.length <= 3) return steps
    const orig = src.map(rgbOf), cand = uniq.map(rgbOf)
    let best = null, be = Infinity
    for (let a = 0; a < cand.length; a++) for (let b = a + 1; b < cand.length; b++) for (let c = b + 1; c < cand.length; c++) {
      const set = [cand[a], cand[b], cand[c]]
      let e = 0
      for (const o of orig) e += dist(o[0], o[1], o[2], set[nearest(set, o[0], o[1], o[2])])
      if (e < be) { be = e; best = [a, b, c] }
    }
    const keep = best.map((i) => uniq[i]), kr = best.map((i) => cand[i])
    return orig.map((o) => keep[nearest(kr, o[0], o[1], o[2])])
  }
  // ramp(style, hex, n, look): ступени от тёмного к светлому вокруг цвета, в правилах стиля (эффекты, Golem.vfx).
  // 8 бит: цвета мастер-палитры, не больше 3 разных (как у спрайта); 16 и 32 бита: 15-битный цвет.
  function ramp(style, hex, n, look) {
    const s = spec(style, look && look.variant ? { variant: look.variant } : null), N = Math.max(2, num(n, 6))
    const mix = (G.looks && G.looks.mix) || ((a, b, t) => hexOf(rgbOf(a).map((v, i) => v + (rgbOf(b)[i] - v) * t)))
    const raw = Array.from({ length: N }, (_, i) => { const t = -0.75 + (1.35 * i) / (N - 1); return t < 0 ? mix(hex, '#100818', -t) : mix(hex, '#fff6dc', t) })
    if (s.master) {
      const m = s.master.map(rgbOf), steps = raw.map((h) => s.master[nearest(m, ...rgbOf(h))])
      const uniq = [...new Set(steps)]
      if (uniq.length <= 3) return steps
      const keep = [uniq[0], uniq[Math.floor(uniq.length / 2)], uniq[uniq.length - 1]].map(rgbOf)
      return steps.map((h) => hexOf(keep[nearest(keep, ...rgbOf(h))]))
    }
    return raw.map((h) => hexOf(rgbOf(h).map((v) => level(v, 31, 0))))
  }

  // ---------- холст (браузер) ----------

  function canvasOf(w, h) {
    const d = root.document
    if (!d || !d.createElement) return null
    const c = d.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
    return c
  }
  // limit(canvas, opts): та же картинка в правилах (quantize), на месте; отдаёт { canvas, colors }.
  function limit(c, o) {
    const x = c.getContext('2d', { willReadFrequently: true })
    const img = x.getImageData(0, 0, c.width, c.height)
    const q = quantize(img, o)
    img.data.set(q.data)
    x.putImageData(img, 0, 0)
    return { canvas: c, colors: q.colors }
  }

  // ---------- Phaser ----------

  const FRAG = [
    'precision mediump float;',
    'uniform sampler2D uMainSampler;',
    'uniform vec2 uRes;',
    'uniform float uCell;',
    'uniform float uMode;',
    'uniform float uDither;',
    'uniform float uLevels;',
    'uniform vec3 uPal[25];',
    'uniform float uPalN;',
    'varying vec2 outTexCoord;',
    'float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }',
    'float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
    'void main() {',
    '  vec2 cell = floor(outTexCoord * uRes / uCell);',
    '  vec4 src = texture2D(uMainSampler, (cell + 0.5) * uCell / uRes);',
    '  vec3 c = src.rgb;',
    '  float th = bayer4(cell);',
    '  if (uMode < 0.5) {',
    '    vec3 c1 = uPal[0]; vec3 c2 = uPal[0]; float d1 = 1e9; float d2 = 1e9;',
    '    for (int i = 0; i < 25; i++) {',
    '      if (float(i) >= uPalN) break;',
    '      vec3 e = c - uPal[i]; float d = dot(e * e, vec3(2.0, 4.0, 3.0));',
    '      if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = uPal[i]; } else if (d < d2) { d2 = d; c2 = uPal[i]; }',
    '    }',
    '    vec3 s = c2 - c1;',
    '    float k = clamp(dot(c - c1, s) / max(1e-5, dot(s, s)), 0.0, 1.0);',
    '    c = k * uDither * 2.0 > th ? c2 : c1;',
    '  } else {',
    '    c = floor(c * uLevels + 0.5 + (th - 0.5) * uDither) / uLevels;',
    '  }',
    '  gl_FragColor = vec4(c, src.a);',
    '}',
  ].join('\n')
  const PIPE = 'GolemRetroFX'
  let PipeClass = null
  function pipeClass() {
    if (PipeClass) return PipeClass
    const P = root.Phaser, PF = P && P.Renderer && P.Renderer.WebGL && P.Renderer.WebGL.Pipelines && P.Renderer.WebGL.Pipelines.PostFXPipeline
    if (!PF) return null
    PipeClass = class extends PF {
      constructor(game) {
        super({ game, name: PIPE, fragShader: FRAG })
        this.retro = { cell: 1, mode: 1, dither: 0, levels: 31, pal: new Float32Array(75), n: 1 }
      }
      onDraw(target) {
        const c = this.retro
        this.set2f('uRes', target.width, target.height)
        this.set1f('uCell', c.cell); this.set1f('uMode', c.mode); this.set1f('uDither', c.dither); this.set1f('uLevels', c.levels)
        this.set3fv('uPal', c.pal); this.set1f('uPalN', c.n)
        this.bindAndDraw(target)
      }
    }
    return PipeClass
  }
  // Настройки прохода камеры: клетка в пикселях игры, палитра (8 бит, до 25 цветов: униформ на слабых телефонах мало)
  // или глубина канала (16 и 32 бита).
  function passOf(s, gameH, pal, dither) {
    const cell = Math.max(1, Math.ceil(gameH / s.screen.h - 0.01))
    const out = { cell, mode: pal ? 0 : 1, dither: clamp(num(dither, s.dither), 0, 1), levels: (1 << (s.bits || 5)) - 1, pal: new Float32Array(75), n: 1 }
    if (pal) { pal.slice(0, 25).forEach((h, i) => { const c = rgbOf(h); out.pal[i * 3] = c[0] / 255; out.pal[i * 3 + 1] = c[1] / 255; out.pal[i * 3 + 2] = c[2] / 255 }); out.n = Math.min(25, pal.length) }
    return out
  }

  // phaser(style, config, { aspect, variant }): конфиг игры на экране стиля. Пропорция из config.width / height или aspect.
  function phaser(style, cfg, o) {
    cfg = cfg || {}; o = o || {}
    const P = root.Phaser || {}, S = P.Scale || {}
    const s = spec(style, o)
    const aspect = o.aspect || (cfg.width && cfg.height ? cfg.width / cfg.height : (cfg.scale && cfg.scale.width && cfg.scale.height ? cfg.scale.width / cfg.scale.height : s.screen.w / s.screen.h))
    const sz = size(style, aspect, o)
    const win = () => ({ W: root.innerWidth || sz.w, H: root.innerHeight || sz.h, dpr: root.devicePixelRatio || 1 })
    const z0 = (() => { const w = win(); return zoomOf(sz, w.W, w.H, w.dpr) })()
    const prevBoot = cfg.callbacks && cfg.callbacks.postBoot
    return Object.assign({}, cfg, {
      width: sz.w, height: sz.h, pixelArt: true, roundPixels: true, antialias: false,
      render: Object.assign({}, cfg.render, { pixelArt: true, roundPixels: true, antialias: false }),
      scale: Object.assign({}, cfg.scale, { width: sz.w, height: sz.h, mode: z0 ? S.NONE : S.FIT, zoom: z0 || 1, autoCenter: S.CENTER_BOTH }),
      callbacks: Object.assign({}, cfg.callbacks, {
        postBoot(game) {
          state.style = s.key; state.variant = s.variant || null
          try {
            // Поворот телефона и окно ПК: целое увеличение или вписывание заново.
            const refit = () => {
              const w = win(), z = zoomOf(sz, w.W, w.H, w.dpr), sc = game.scale
              if (!sc || !sc.setZoom) return
              if (z) { sc.scaleMode = S.NONE; sc.setZoom(z) } else { sc.scaleMode = S.FIT; sc.setZoom(1); if (sc.refresh) sc.refresh() }
            }
            if (root.addEventListener) root.addEventListener('resize', refit)
          } catch (e) { warn('zoom', e) }
          if (prevBoot) prevBoot(game)
        },
      }),
      retro: { style: s.key, size: sz },
    })
  }

  // attach(scene, L, opts): правила стиля на сцену look2d. Зовёт look2d сам.
  const state = { style: null, variant: null, sprites: [], chip: null }
  function attach(scene, L, opts) {
    opts = opts || {}
    const lk = L.look, s = spec(lk.retro, opts), bg = s.master ? bgPalette(lk, s) : null
    const done = new Set()
    const screenPal = () => (bg ? bg.concat(state.sprites).slice(0, s.screenColors) : null)
    L.retro = { spec: s, palette: screenPal(), snap: (v) => snap(v, L.unit || 1) }
    // Цвета спрайта: 8 бит 3 из мастер-палитры (пока на экране есть место, иначе из экранной), 16 бит 15 цветов, 32 бита 15 бит.
    const limitKey = (key) => {
      if (!key || done.has(key) || !scene.textures || !scene.textures.exists(key)) return key
      try {
        const t = scene.textures.get(key), c = t.getSourceImage()
        if (!c || !c.getContext) return key
        const free = s.master && state.sprites.length + s.spriteColors <= s.screenColors - bg.length
        const r = limit(c, s.master ? { palette: free ? s.master : screenPal(), colors: s.spriteColors } : s.spriteColors < 255 ? { colors: s.spriteColors } : { bits: s.bits, dither: s.dither * 0.5 })
        if (s.master) for (const h of r.colors) if (!bg.includes(h) && !state.sprites.includes(h)) state.sprites.push(h)
        if (t.refresh) t.refresh()
        done.add(key)
        refreshPass()
      } catch (e) { warn('sprite ' + key, e) }
      return key
    }
    for (const name of ['tex', 'img', 'pixelize']) {
      const f = L[name]
      if (typeof f === 'function') L[name] = function () { return limitKey(f.apply(this, arguments)) }
    }
    L.retro.limit = limitKey
    // Проход камеры: сетка стиля и палитра. Без WebGL (Phaser.CANVAS) спрайты всё равно в правилах.
    let inst = null
    function refreshPass() {
      if (!inst) return
      L.retro.palette = screenPal()
      inst.retro = passOf(s, scene.scale.height, L.retro.palette, opts.dither)
    }
    try {
      const cls = pipeClass(), r = scene.game && scene.game.renderer, cam = scene.cameras && scene.cameras.main
      if (cls && r && r.pipelines && cam && cam.setPostPipeline && opts.pass !== false) {
        r.pipelines.addPostPipeline(PIPE, cls)
        cam.setPostPipeline(PIPE)
        const got = cam.getPostPipeline ? cam.getPostPipeline(PIPE) : null
        inst = Array.isArray(got) ? got[0] : got
        refreshPass()
      }
    } catch (e) { warn('pass', e) }
    L.retro.pass = inst
    // 8 бит: железо не умело поворачивать спрайты; на кадр поворот ступенью 90°, после кадра как было (логика игры не меняется).
    if (s.key === '8bit' && opts.rotate !== true && scene.events && scene.events.on) {
      const saved = []
      scene.events.on('prerender', () => {
        const list = (scene.children && scene.children.list) || []
        for (const o of list) if (o && o.rotation) { saved.push(o, o.rotation); o.rotation = Math.round(o.rotation / (Math.PI / 2)) * (Math.PI / 2) }
      })
      scene.events.on('render', () => { for (let i = 0; i < saved.length; i += 2) saved[i].rotation = saved[i + 1]; saved.length = 0 })
    }
    return L.retro
  }

  // screen(canvas, { style, setting, aspect, variant, dither }): чистый canvas на экране стиля. ctx в пикселях стиля;
  // present() в конце кадра приводит кадр к палитре (8 бит) или 15-битному цвету.
  function screen(canvas, o) {
    o = o || {}
    const s = spec(o.style, o), sz = size(o.style, o.aspect, o)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const view = G.fit ? G.fit(canvas, { ctx, width: sz.w, height: sz.h, pixelArt: true }) : null
    const look = G.looks && G.looks.get ? G.looks.get(o.style, o.setting) : null
    const pal = s.master ? (o.palette || bgPalette(look, s).concat(s.variant === 'gb' ? [] : NES.filter((h, i) => i % 4 === 1)).filter((h, i, a) => a.indexOf(h) === i).slice(0, s.screenColors)) : null
    return {
      ctx, w: sz.w, h: sz.h, view, palette: pal, spec: s,
      snap: (v) => Math.round(v),
      present() {
        const img = ctx.getImageData(0, 0, sz.w, sz.h)
        for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
        const q = quantize(img, pal ? { palette: pal, dither: num(o.dither, 0) } : { bits: s.bits, dither: num(o.dither, s.dither) })
        img.data.set(q.data)
        ctx.putImageData(img, 0, 0)
      },
    }
  }

  // ---------- звук чипа ----------

  const SR = 32000
  function rngOf(seed) {
    let a = (seed >>> 0) || 1
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }
  const hash = (v) => { let h = 2166136261; const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
  const semi = (n) => Math.pow(2, n / 12)
  // Голос: ch pulse | tri | noise | fm, t начало, d длина (с), f [от, до] Гц (шум: частота сдвигового регистра), v громкость,
  // duty скважность, steps ступеней высоты в секунду (кадры приставки, 0 плавно), q4 громкость 16 ступенями (4 бита),
  // ratio и index (FM: частота модулятора к несущей и глубина, спадает вместе со звуком), a атака (с), k крутизна спада.
  function voice(out, n) {
    const i0 = Math.max(0, Math.round(n.t * SR)), len = Math.min(out.length - i0, Math.round(n.d * SR))
    if (len <= 0) return
    const f0 = n.f[0], f1 = n.f.length > 1 ? n.f[1] : n.f[0], k = num(n.k, 4), a = num(n.a, 0.002), v = num(n.v, 0.5)
    let ph = 0, ph2 = 0, reg = 1 | (hash(n.seed || 1) & 0x7fff), fb = 0
    for (let i = 0; i < len; i++) {
      const t = i / SR, u = len > 1 ? i / (len - 1) : 0
      const us = n.steps ? Math.floor(t * n.steps) / Math.max(1, n.d * n.steps) : u
      const f = f0 * Math.pow(f1 / f0, Math.min(1, us))
      let env = t < a ? t / a : Math.exp(-k * (t - a) / Math.max(1e-3, n.d))
      env *= Math.min(1, (len - i) / (SR * 0.004))
      if (n.q4) env = Math.round(env * 15) / 15
      let s = 0
      if (n.ch === 'pulse') { ph = (ph + f / SR) % 1; s = ph < num(n.duty, 0.5) ? 1 : -1 }
      else if (n.ch === 'tri') { ph = (ph + f / SR) % 1; const x = 1 - 4 * Math.abs(ph - 0.5); s = Math.round((x + 1) * 7.5) / 7.5 - 1 }
      else if (n.ch === 'noise') {
        // Сдвиговый регистр 15 бит, длинный режим (короткий звенит, его нет).
        ph += f / SR
        while (ph >= 1) { ph -= 1; const bit = (reg ^ (reg >> 1)) & 1; reg = (reg >> 1) | (bit << 14) }
        s = reg & 1 ? 1 : -1
      } else if (n.ch === 'fm') {
        ph = (ph + f / SR) % 1; ph2 = (ph2 + (f * num(n.ratio, 1)) / SR) % 1
        const m = Math.sin(ph2 * 2 * Math.PI + fb * num(n.fb, 0)) * num(n.index, 2) * (0.25 + 0.75 * env)
        fb = m
        s = Math.sin(ph * 2 * Math.PI + m)
      }
      out[i0 + i] += s * env * v
    }
  }
  // Все голоса звука в числа: срез низа (без постоянной), мягкий верх, предел.
  function renderNotes(notes, opts) {
    const end = notes.reduce((m, n) => Math.max(m, n.t + n.d), 0.02) + num(opts && opts.echo, 0) * 2
    const out = new Float32Array(Math.ceil(end * SR) + 8)
    for (const n of notes) voice(out, n)
    if (opts && opts.echo) {
      const dl = Math.round(opts.echo * SR), g = 0.22
      for (let i = dl; i < out.length; i++) out[i] += out[i - dl] * g
    }
    let lp = 0, hpIn = 0, hpOut = 0, peak = 0
    const aLp = 1 - Math.exp((-2 * Math.PI * num(opts && opts.top, 9000)) / SR), aHp = Math.exp((-2 * Math.PI * 40) / SR)
    for (let i = 0; i < out.length; i++) {
      lp += (out[i] - lp) * aLp
      hpOut = aHp * (hpOut + lp - hpIn); hpIn = lp
      out[i] = hpOut
      peak = Math.max(peak, Math.abs(hpOut))
    }
    const g = peak > 0.9 ? 0.9 / peak : 1
    if (g !== 1) for (let i = 0; i < out.length; i++) out[i] *= g
    return out
  }

  // Числа звуков игры по зерну: высота, скважность, темп, у FM отношение и глубина. Одно зерно — тот же набор.
  function chipParams(style, seed) {
    const r = rngOf(hash('chip|' + style + '|' + seed))
    const pick = (list) => list[Math.floor(r() * list.length) % list.length]
    return {
      style, pitch: Math.round((r() * 2 - 1) * 3), duty: pick([0.125, 0.25, 0.5]), duty2: pick([0.25, 0.5]),
      speed: 0.85 + r() * 0.35, noise: 0.8 + r() * 0.45, ratio: pick([1, 2, 0.5, 1.5]), index: 1.4 + r() * 1.8, fb: r() * 0.6,
      echo: style === '16bit' && r() < 0.5 ? 0.09 + r() * 0.05 : 0, top: style === '16bit' ? 7000 + r() * 3000 : 9000 + r() * 3000,
      scale: pick([[0, 4, 7, 12], [0, 3, 7, 10], [0, 5, 7, 12], [0, 2, 7, 9]]),
    }
  }
  const CHIP_NAMES = ['jump', 'land', 'coin', 'pickup', 'powerup', 'shoot', 'laser', 'hit', 'hurt', 'explode', 'die', 'step', 'select', 'win', 'lose', 'dash', 'boss']
  // Имена набора (Golem.sound.play) -> звук чипа; чего нет, играет набор.
  const CHIP_ALIAS = { gem: 'coin', buy: 'coin', score: 'coin', gain: 'pickup', combo: 'pickup', gate_good: 'pickup', heal: 'powerup', magic: 'powerup', levelup: 'powerup', fanfare: 'win', click: 'select', tap: 'select', back: 'select', open: 'select', pistol: 'shoot', rifle: 'shoot', musket: 'shoot', cannon: 'explode', hit_flesh: 'hit', hit_metal: 'hit', hit_wood: 'hit', hit_stone: 'hit', kill: 'hit', pop: 'hit', loss: 'hurt', gate_bad: 'hurt', deny: 'hurt', swing: 'dash', boost: 'dash', bounce: 'jump', spawn: 'select', debris: 'land', step_grass: 'step', step_stone: 'step', step_wood: 'step', step_metal: 'step', step_sand: 'step', step_water: 'step' }
  const chipOf = (name) => (CHIP_NAMES.includes(name) ? name : CHIP_ALIAS[name] || null)

  // Рецепт звука: голоса 8 бит (квадрат, треугольник, шум, громкость 4 бита, высота ступенями по кадрам) или 16 бит (FM, шум).
  function recipe(name, P, variant) {
    const r = rngOf(hash([P.style, name, variant, P.pitch, P.duty].join('|')))
    const p = semi(P.pitch + (r() * 2 - 1) * 0.6), sp = P.speed * (0.94 + r() * 0.12), fm = P.style === '16bit'
    const T = (base) => base * sp
    // Тон: 8 бит квадрат со ступенями, 16 бит FM плавно.
    const tone = (t, d, f, v, o) => Object.assign(fm ? { ch: 'fm', ratio: P.ratio, index: P.index, fb: P.fb } : { ch: 'pulse', duty: P.duty, steps: 60, q4: 1 }, { t, d, f, v }, o || {})
    const bass = (t, d, f, v, o) => Object.assign(fm ? { ch: 'fm', ratio: 1, index: 0.8 } : { ch: 'tri', steps: 60 }, { t, d, f, v }, o || {})
    const hiss = (t, d, f, v, o) => Object.assign({ ch: 'noise', q4: fm ? 0 : 1, seed: name + variant }, { t, d, f: f.map((x) => x * P.noise), v }, o || {})
    const arp = (t0, base, notes, each, v) => notes.map((s, i) => tone(t0 + i * each, each * (i === notes.length - 1 ? 3 : 1.05), [base * semi(s)], v, { k: i === notes.length - 1 ? 6 : 4 }))
    switch (name) {
      case 'jump': return [tone(0, T(0.15), [150 * p, 420 * p], 0.5, { k: 2.2 })]
      case 'land': return [hiss(0, 0.07, [2200, 700], 0.55, { k: 5 }), bass(0, 0.06, [110 * p, 60 * p], 0.5)]
      case 'coin': return [tone(0, 0.04, [494 * p], 0.42, { k: 1 }), tone(0.04, T(0.1), [659 * p], 0.42, { k: 5, duty: 0.5 })]
      case 'pickup': return arp(0, 392 * p, P.scale.slice(0, 3), T(0.035), 0.4)
      case 'powerup': return arp(0, 262 * p, P.scale.concat(P.scale.map((x) => x + 12)).slice(0, 6), T(0.038), 0.38).concat([bass(0, T(0.23), [131 * p, 196 * p], 0.35)])
      case 'shoot': return [hiss(0, 0.08, [7000, 1800], 0.45, { k: 4 }), tone(0, T(0.08), [620 * p, 170 * p], 0.35, { duty: 0.125, k: 3 })]
      case 'laser': return [tone(0, T(0.13), [980 * p, 240 * p], 0.42, { duty: 0.125, k: 2.5, steps: 120 })]
      case 'hit': return [hiss(0, 0.06, [4200, 1400], 0.55, { k: 4 }), bass(0, 0.08, [150 * p, 70 * p], 0.6, { k: 3 })]
      case 'hurt': return [tone(0, T(0.18), [330 * p, 110 * p], 0.45, { duty: P.duty2, k: 2 }), hiss(0, 0.05, [3000, 1500], 0.35)]
      case 'explode': return [hiss(0, T(0.55), [1800, 180], 0.85, { k: 3.5 }), bass(0, T(0.3), [90, 38], 0.6, { k: 3 })]
      case 'die': return [0, -3, -5, -8, -12].map((s, i) => tone(i * T(0.07), T(0.08), [440 * p * semi(s)], 0.42, { duty: P.duty2, k: 2 })).concat([bass(0, T(0.4), [220 * p, 82 * p], 0.35)])
      case 'step': return [hiss(0, 0.028, [1500, 900], 0.3, { k: 6 })]
      case 'select': return [tone(0, 0.028, [380 * p], 0.32, { k: 4 })]
      case 'win': return arp(0, 262 * p, P.scale.concat([12]), T(0.085), 0.38).concat([tone(T(0.085) * 5, T(0.24), [262 * p * semi(12)], 0.36, { k: 3.5 }), bass(0, T(0.66), [131 * p], 0.32, { k: 2.5 })])
      case 'lose': return [0, -2, -5, -9].map((s, i) => tone(i * T(0.12), T(0.13), [330 * p * semi(s)], 0.38, { duty: P.duty2, k: 2.5 })).concat([bass(0, T(0.5), [165 * p, 82 * p], 0.32)])
      case 'dash': return [hiss(0, T(0.12), [1500, 5200], 0.4, { k: 3, a: 0.03 })]
      case 'boss': return [hiss(0, T(0.6), [600, 180], 0.6, { k: 2.5, a: 0.05 }), bass(0, T(0.6), [62, 44], 0.7, { k: 2, a: 0.04 })]
      default: return [tone(0, 0.03, [380 * p], 0.3)]
    }
  }
  const VARIANTS = 4
  // sound({ style, seed }) -> { play(name, o), render(name, variant), params, names }. 32 бита: звуки набора как есть.
  function sound(o) {
    o = o || {}
    const style = retroOf(o.style) || state.style || '8bit'
    const seed = o.seed !== undefined ? o.seed : pageSeed()
    const P = chipParams(style, seed)
    const cache = {}, last = {}
    const render = (name, v) => {
      const k = chipOf(name) || name, key = k + '|' + (v || 0)
      return cache[key] || (cache[key] = renderNotes(recipe(k, P, v || 0), { echo: k === 'shoot' || k === 'explode' || k === 'powerup' ? P.echo : 0, top: P.top }))
    }
    return {
      style, params: P, names: CHIP_NAMES.slice(), render,
      play(name, po) {
        po = po || {}
        if (style === '32bit') return G.sound && G.sound.play ? basePlay(name, po) : false
        const k = chipOf(name)
        if (!k) return false
        const prev = last[k], v = (prev === undefined ? 0 : prev + 1 + Math.floor(Math.random() * (VARIANTS - 1))) % VARIANTS
        last[k] = v
        return !!playData(render(k, v), po)
      },
    }
  }
  const pageSeed = () => { try { return hash((root.location && root.location.pathname) || 'golem') } catch (_) { return 7 } }
  // Проигрывание через громкость «Звук» набора (Golem.sound._core), как foley.js.
  const bufs = new WeakMap()
  let ends = []
  function playData(data, o) {
    const core = G.sound && G.sound._core, A = core && core.A
    if (!A || !A.ctx || !A.sfx || A.muted || (A.ctx.state && A.ctx.state !== 'running')) return null
    const c = A.ctx, now = c.currentTime
    ends = ends.filter((e) => e > now)
    if (ends.length >= 12) return null
    let b = bufs.get(data)
    if (!b || b.ctx !== c) { const buf = c.createBuffer(1, data.length, SR); buf.getChannelData(0).set(data); b = { ctx: c, buf }; bufs.set(data, b) }
    const s = c.createBufferSource(), g = c.createGain()
    s.buffer = b.buf
    g.gain.value = clamp(num(o.vol, 1), 0, 2) * 0.8
    s.connect(g)
    let node = g
    const pan = clamp(num(o.pan, 0), -1, 1)
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p }
    node.connect(A.sfx)
    s.start(now + Math.max(0, num(o.delay, 0)))
    ends.push(now + data.length / SR)
    return s
  }
  let basePlay = (name, o) => (G.sound && G.sound.play ? G.sound.play(name, o) : false)
  // use(look, { chip }): стиль игры (look2d.use зовёт сам). chip: true (только по решению владельца): в 8 и 16 битах
  // Golem.sound.play играет звук чипа, если он есть; по умолчанию звуки набора.
  function use(look, o) {
    o = o || {}
    const style = retroOf(look && (look.retro || look.style))
    if (!style) return null
    state.style = style
    if (o.variant) state.variant = o.variant
    if ((style === '8bit' || style === '16bit') && o.chip === true && G.sound && G.sound.play && !G.sound.play.__retro) {
      const base = G.sound.play
      basePlay = (name, po) => base.call(G.sound, name, po)
      state.chip = sound({ style, seed: o.seed })
      const wrapped = function (name, po) {
        const ch = state.chip
        if (ch && chipOf(name)) return ch.play(name, po)
        return base.apply(this, arguments)
      }
      wrapped.__retro = true
      G.sound.play = wrapped
    }
    return state
  }

  G.retro = {
    SPECS, NES, GB, STYLES: Object.keys(SPECS),
    spec, size, zoom: zoomOf, snap, phaser, attach, screen, use, sound,
    // Мера рисунков look2d без своего размера: герой набора (48x52) влезает в героя стиля.
    heroScale: (look) => { const h = spec(look && look.retro, look).hero; return Math.min(h.w / 48, h.h / 52) },
    quantize, depth, blocks, limit, ramp, snapHex, snapRamp, palette: (look) => { const s = spec(look && look.retro, look && look.variant ? { variant: look.variant } : null); return s.master ? bgPalette(look, s) : [] },
    // Чистая часть для тестов и своих инструментов.
    _: { rgbOf, hexOf, nearest, medianCut, pickFrom, bgPalette, passOf, chipParams, recipe, renderNotes, CHIP_NAMES, CHIP_ALIAS, FRAG, SR, canvasOf, state },
    get style() { return state.style },
  }
})(typeof window !== 'undefined' ? window : this)
