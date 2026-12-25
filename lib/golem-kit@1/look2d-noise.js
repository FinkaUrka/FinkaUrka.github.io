/*
 * look2d-noise.js: земля, вода, огонь и небо из шума вместо ровных заливок (задание 2d-quality, 30.11.2026). Обычный
 * скрипт, look2d.js ставит его сам рядом с собой. Включается только в Phaser 4 (новые игры); в Phaser 3.90 прежний вид.
 *
 *   Golem.noise2d.fbm(x, y, { period, octaves, seed }) шум 0..1 с повтором (период в клетках), без холста
 *   Golem.noise2d.grain(canvas, { amount, scale, seed, unit, warm, cool }) зерно земли на непрозрачных пикселях холста
 *   Golem.noise2d.sky(W, H, look, base) небо: облака из шума и дымка у горизонта поверх неба look2d (или градиента)
 *   Golem.noise2d.water(canvas, { seed, f }) рябь и блики поверх кадра воды; .fire(w, h, f, { colors }) кадр пламени
 *   L.noise.fire(x, y, { w, h, colors })   живой огонь (8 кадров, сложение света), L.noise.grain(ключ текстуры)
 *
 * Сам по себе (attach): зерно на текстурах земли движков (бок: лист клеток, РПГ: земля карты, стройка: земля, драка:
 * пол), небо из шума вместо ровного градиента look2d (не в пиксельных стилях: там своё небо с дизерингом), рябь на воде
 * L.water. Пиксельные стили: шум ступенями по художественному пикселю (u), без полутонов.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.noise2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-noise ' + where, e) } catch (_) {} }
  const fract = (v) => v - Math.floor(v)
  const h2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453)
  const smooth = (t) => t * t * (3 - 2 * t)
  // Шум значений с повтором через P клеток.
  function vnoise(x, y, P, s) {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi)
    const w = (a) => (P ? ((a % P) + P) % P : a)
    const a = h2(w(xi), w(yi), s), b = h2(w(xi + 1), w(yi), s), c = h2(w(xi), w(yi + 1), s), d = h2(w(xi + 1), w(yi + 1), s)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  function fbm(x, y, o) {
    o = o || {}
    let t = 0, amp = 0.5, f = 1, sum = 0
    const P = o.period || 0, oct = o.octaves || 4, s = o.seed || 0
    for (let i = 0; i < oct; i++) { t += amp * vnoise(x * f, y * f, P * f, s + i * 17); sum += amp; amp *= 0.5; f *= 2 }
    return t / sum
  }
  const rgb = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const cnv = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

  // Зерно: яркость непрозрачных пикселей гуляет по шуму (крупные пятна и мелкая крошка), тени чуть холоднее, свет
  // теплее. unit: художественный пиксель (пиксельные стили: шум по клеткам и ступенями).
  function grainData(d, w, h, o) {
    o = o || {}
    const amt = o.amount === undefined ? 0.13 : o.amount, sc = o.scale || 48, s = o.seed || 3, u = Math.max(1, o.unit || 1)
    const warm = rgb(o.warm || '#ffe2b0'), cool = rgb(o.cool || '#5a6a96'), steps = u > 1 ? 4 : 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (d[i + 3] < 200) continue
      const X = Math.floor(x / u) * u, Y = Math.floor(y / u) * u
      let n = fbm(X / sc, Y / sc, { octaves: 3, seed: s }) * 0.7 + h2(Math.floor(X / u), Math.floor(Y / u), s + 5) * 0.3
      n = n * 2 - 1
      if (steps) n = Math.round(n * steps) / steps
      const k = 1 + n * amt, tc = n > 0 ? warm : cool, tw = Math.abs(n) * amt * 0.35
      for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, d[i + c] * k * (1 - tw) + tc[c] * tw))
    }
    return d
  }
  function grain(c, o) {
    try {
      const x = c.getContext('2d', { willReadFrequently: true }), img = x.getImageData(0, 0, c.width, c.height)
      grainData(img.data, c.width, c.height, o)
      x.putImageData(img, 0, 0)
    } catch (e) { warn('grain', e) }
    return c
  }

  // Небо: вертикальный градиент палитры, облака fbm (светлые сверху, тень снизу), дымка у горизонта, ночью звёзды.
  // base: готовое небо look2d (солнце, луна, звёзды остаются), без него градиент палитры.
  function sky(W, H, lk, base) {
    const p = lk.palette, c = cnv(W, H), x = c.getContext('2d')
    if (base) x.drawImage(base, 0, 0, W, H)
    else { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, G.looks.shade(p.sky, lk.night ? -0.1 : -0.06)); g.addColorStop(0.62, p.sky); g.addColorStop(1, p.horizon); x.fillStyle = g; x.fillRect(0, 0, W, H) }
    // Облака: слой в четверть размера (шум дорогой), на небо со сглаживанием.
    const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S), lay = cnv(w, h), lx = lay.getContext('2d'), img = lx.createImageData(w, h), d = img.data
    const cl = lk.night ? rgb(G.looks.mix(p.sky, '#ffffff', 0.22)) : [255, 255, 255], sh = rgb(G.looks.mix(p.sky, p.horizon, 0.55))
    const cover = lk.clouds === false ? 0.6 : 0.5
    for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) {
      const fy = by / h
      const n = fbm((bx / w) * 6, fy * 3.2, { octaves: 5, seed: 7, period: 6 })
      const n2 = fbm((bx / w) * 6, fy * 3.2 + 0.05, { octaves: 5, seed: 7, period: 6 })
      const dens = Math.max(0, (n - cover) / (1 - cover)) * Math.max(0, 1 - Math.max(0, fy - 0.5) * 2.2)
      const shadow = Math.min(1, Math.max(0, (n2 - n) * 5))
      const i = (by * w + bx) * 4
      for (let k = 0; k < 3; k++) d[i + k] = cl[k] * (1 - shadow * 0.45) + sh[k] * shadow * 0.45
      d[i + 3] = Math.min(0.8, dens * 1.7) * 255
    }
    lx.putImageData(img, 0, 0)
    x.imageSmoothingEnabled = true
    x.drawImage(lay, 0, 0, W, H)
    // Дымка у горизонта.
    const hz = x.createLinearGradient(0, H * 0.55, 0, H)
    hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, lk.night ? 'rgba(160,170,220,0.12)' : 'rgba(255,250,240,0.32)')
    x.fillStyle = hz; x.fillRect(0, H * 0.55, W, H * 0.45)
    if (lk.night && !base) { for (let i = 0; i < (W * H) / 2600; i++) { const sx = h2(i, 1, 9) * W, sy = h2(i, 2, 9) * H * 0.6, r = h2(i, 3, 9); x.fillStyle = 'rgba(255,255,255,' + (0.35 + r * 0.6) + ')'; x.fillRect(sx, sy, r > 0.9 ? 2 : 1, r > 0.9 ? 2 : 1) } }
    return c
  }

  // Вода: блики и тёмная рябь из шума поверх готового кадра (кадр f из 8: шум сдвигается по кругу, без скачка).
  function water(c, o) {
    o = o || {}
    try {
      const W = c.width, H = c.height, x = c.getContext('2d', { willReadFrequently: true }), img = x.getImageData(0, 0, W, H), d = img.data
      const f = (o.f || 0) / (o.frames || 8), u = Math.max(1, o.unit || 1), s = o.seed || 1, ax = Math.cos(f * Math.PI * 2) * 0.6, ay = Math.sin(f * Math.PI * 2) * 0.6
      for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
        const i = (y * W + X) * 4
        if (d[i + 3] < 100) continue
        const qx = Math.floor(X / u) * u, qy = Math.floor(y / u) * u
        const n = fbm(qx / 26 + ax, qy / 13 + ay, { octaves: 3, seed: s })
        const ridge = 1 - Math.abs(n * 2 - 1)
        let k = ridge > 0.86 ? (ridge - 0.86) * 4.2 : n < 0.32 ? -(0.32 - n) * 0.5 : 0
        if (u > 1) k = Math.round(k * 3) / 3
        for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.max(0, Math.min(255, d[i + ch] + (k > 0 ? (255 - d[i + ch]) * k : d[i + ch] * k)))
      }
      x.putImageData(img, 0, 0)
    } catch (e) { warn('water', e) }
    return c
  }

  // Кадр пламени: шум, вытянутый вверх и бегущий снизу вверх, под маской капли, цвета от тёмного к белому.
  function fire(w, h, f, o) {
    o = o || {}
    const c = cnv(w, h), x = c.getContext('2d'), img = x.createImageData(c.width, c.height), d = img.data
    const cols = (o.colors || ['#5a0c08', '#d8401a', '#ffa22a', '#ffe9a0']).map(rgb), n8 = o.frames || 8, u = Math.max(1, o.unit || 1)
    for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) {
      const qx = Math.floor(X / u) * u, qy = Math.floor(y / u) * u
      const fx = qx / c.width - 0.5, fy = qy / c.height
      const n = fbm(fx * 3 + 7, fy * 2.2 + (f / n8) * 2.2, { octaves: 4, seed: o.seed || 4, period: 0 })
      const body = Math.max(0, 1 - Math.abs(fx) * (2.2 + (1 - fy) * 2.5)) * Math.pow(fy, 0.6)
      let v = body * (0.55 + n * 0.9) - 0.25
      if (v <= 0) continue
      v = Math.min(0.999, v * 1.4)
      if (u > 1) v = Math.ceil(v * 4) / 4 - 0.001
      const t = v * (cols.length - 1), k = Math.floor(t), m = t - k, a = cols[k], b = cols[Math.min(cols.length - 1, k + 1)]
      const i = (y * c.width + X) * 4
      d[i] = a[0] + (b[0] - a[0]) * m; d[i + 1] = a[1] + (b[1] - a[1]) * m; d[i + 2] = a[2] + (b[2] - a[2]) * m; d[i + 3] = Math.min(255, v * 420)
    }
    x.putImageData(img, 0, 0)
    return c
  }

  // ---------- в сцене ----------
  const v4 = () => !!(G.light2d && G.light2d.v4 && G.light2d.v4())
  // Текстуры земли движков: лист клеток вида сбоку, земля РПГ, земля стройки, пол драки.
  const GROUND = /^(sidet:.*:set|rpg:ground|gb2:.*:ground:.*|gf:floor:.*)$/
  const hooked = new WeakSet()
  function hookTextures(game, lk, u) {
    const TM = game && game.textures
    if (!TM || hooked.has(TM) || typeof TM.addCanvas !== 'function') return
    hooked.add(TM)
    const add0 = TM.addCanvas
    TM.addCanvas = function (key, c) {
      try { if (GROUND.test(String(key)) && c && c.getContext && !c.__grain) { c.__grain = true; grain(c, { unit: /^rpg:ground$/.test(key) ? 1 : u, scale: u > 1 ? 24 * u : 40, amount: lk.style2d === 'minimal' ? 0.07 : 0.13 }) } } catch (e) { warn('ground ' + key, e) }
      return add0.apply(this, arguments)
    }
  }
  function attach(scene, L, opts) {
    opts = opts || {}
    if (opts.noise === false || !v4() || !scene || !scene.sys) return null
    const lk = L.look, pix = lk.style2d === 'pixel', u = Math.max(1, L.unit || 1)
    hookTextures(scene.sys.game, lk, pix ? u : 1)
    const api = {
      on: true,
      grain: (key, o) => { if (!scene.textures.exists(key)) return key; const src = scene.textures.get(key).getSourceImage(); if (src && src.getContext) { grain(src, Object.assign({ unit: pix ? u : 1 }, o)); scene.textures.get(key).refresh() } return key },
      fire(x, y, o) {
        o = o || {}
        const w = Math.round(o.w || 48), h = Math.round(o.h || w * 1.5), key = 'golem:fire:' + w + 'x' + h + ':' + (o.colors || []).join('') + ':' + u
        if (!scene.textures.exists(key + '#0')) for (let f = 0; f < 8; f++) scene.textures.addCanvas(key + '#' + f, fire(w, h, f, { colors: o.colors, unit: pix ? u : 1, seed: o.seed }))
        const img = scene.add.image(x, y, key + '#0').setOrigin(0.5, 1).setBlendMode(root.Phaser.BlendModes.ADD).setDepth(o.depth === undefined ? 6 : o.depth)
        let t = Math.random() * 8
        const tick = (time, delta) => { if (!img.scene) return scene.events.off('update', tick); t += (delta || 16) / 1000 * 12; img.setTexture(key + '#' + (Math.floor(t) % 8)) }
        scene.events.on('update', tick)
        if (L.light && L.light.lamp) L.light.lamp(x, y - h * 0.4, { color: (o.colors && o.colors[2]) || '#ffa040', r: Math.max(w, h) * 3 }).follow(img)
        return img
      },
    }
    return api
  }
  const OFF = { on: false, grain: (k) => k, fire: () => null }
  G.noise2d = { fbm, vnoise, grain, grainData, sky, water, fire, attach, GROUND, OFF }
  // Сцена создана раньше, чем пришёл этот файл (движок грузит набор сам): догоняем её.
  try { if (G.look2d && G.look2d.__catchUp) G.look2d.__catchUp() } catch (_) {}
})(typeof window !== 'undefined' ? window : this)
