/*
 * look2d-light.js: свет с картами рельефа для 2D-игр look2d (задание 2d-quality, 30.11.2026). Обычный скрипт, look2d.js
 * ставит его сам рядом с собой (как juice2d.js). Работает только в Phaser 4 с WebGL и не на телефоне (там light: true) (есть setLighting); в Phaser 3.90
 * (старые опубликованные игры) и без WebGL ничего не делает: прежний вид.
 *
 *   Golem.look2d(this, { light: false })   выключить; тема движка: light: false (на слабом телефоне выключено само)
 *   L.light.lamp(x, y, { color, r, power })   своя лампа (L.glow ставит её сам), .follow(obj) идёт за предметом
 *   L.light.flash(x, y, { color, r, power, life })   вспышка (выстрел, взрыв); L.fx и L.juice зовут её сами
 *   L.light.lit(obj) / L.light.unlit(obj)   свет на свой предмет вручную; obj.setData('noLight', true) без света
 *   Golem.light2d.normalMap(canvas, { radius, detail, strength }) карта рельефа картинки (холст)
 *
 * Карта рельефа рисованной текстуры: высота = купол из силуэта (размытая прозрачность: края скруглены, середина
 * выпуклая) плюс яркость (тёмная обводка и складки ниже), нормаль разностями соседей; оси экрана (x вправо, y вверх,
 * z на зрителя), как ждёт свет Phaser 4. Листы спрайтов с 3D-моделей (golem-sprites@1) приходят со своей картой.
 * Свет: «солнце» сверху слева за камерой (рельеф видно и днём), рассеянный свет по времени суток, лампы (L.glow, свои)
 * и вспышки выстрелов и взрывов. Освещаются картинки, спрайты, полосы и слои клеток игры (герои, враги, земля), но не
 * небо и дальние слои фона, не интерфейс (scrollFactor 0), не свечения (сложение) и не частицы.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.light2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-light ' + where, e) } catch (_) {} }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

  // Phaser 4: у картинок есть setLighting, у Phaser есть TintModes.
  function v4() {
    const P = root.Phaser
    return !!(P && P.TintModes && P.GameObjects && P.GameObjects.Image && typeof P.GameObjects.Image.prototype.setLighting === 'function')
  }

  // ---------- карта рельефа ----------
  // Размытие окном (2r + 1) по строкам и столбцам, на месте в новом массиве.
  function blur(src, w, h, r) {
    if (r < 1) return src.slice()
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1)
    for (let y = 0; y < h; y++) {
      const o = y * w
      let s = 0
      for (let i = -r; i <= r; i++) s += src[o + clamp(i, 0, w - 1)]
      for (let x = 0; x < w; x++) { tmp[o + x] = s * k; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)] }
    }
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += tmp[clamp(i, 0, h - 1) * w + x]
      for (let y = 0; y < h; y++) { out[y * w + x] = s * k; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x] }
    }
    return out
  }
  // Чистая часть (без холста, для тестов): RGBA w x h -> RGBA карты рельефа той же прозрачности.
  // radius: скругление края в пикселях; detail: доля яркости в высоте; strength: крутизна.
  function normalCore(d, w, h, o) {
    o = o || {}
    const n = w * h, A = new Float32Array(n), Lm = new Float32Array(n)
    for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; A[i] = a; Lm[i] = ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255) * a }
    const r = Math.max(1, Math.round(o.radius || clamp(Math.min(w, h) / 10, 1, 6)))
    let H = blur(blur(A, w, h, r), w, h, r)
    const det = o.detail === undefined ? 0.6 : o.detail, Ls = o.soft ? blur(Lm, w, h, o.soft) : Lm
    for (let i = 0; i < n; i++) H[i] = H[i] + Ls[i] * det
    const s = o.strength === undefined ? 3 : o.strength, out = new Uint8ClampedArray(n * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      const dx = H[y * w + Math.min(w - 1, x + 1)] - H[y * w + Math.max(0, x - 1)]
      const dy = H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x]
      // Экран: y вниз, нормаль: y вверх.
      let nx = -dx * s, ny = dy * s, nz = 1
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l
      out[i * 4] = (nx * 0.5 + 0.5) * 255; out[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; out[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; out[i * 4 + 3] = d[i * 4 + 3]
    }
    return out
  }
  const MAX_PX = 4200000 // больше 2048x2048 не считаем: ровный свет без рельефа
  // Большая картинка: рельеф считается по уменьшенной копии (карта ложится по тем же долям, что и картинка).
  // На полном размере одна картинка 1024 px держала игру 100-300 мс.
  const FAST_PX = 160000
  function normalMap(src, o) {
    const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height
    if (!doc || !w0 || !h0 || w0 * h0 > MAX_PX) return null
    const k = o && o.small ? Math.min(1, Math.sqrt(FAST_PX / (w0 * h0))) : 1
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k))
    if (k < 1) o = Object.assign({}, o, { radius: Math.max(1, Math.round(o.radius * k)) })
    const c = doc.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(src, 0, 0, w, h)
    const img = x.getImageData(0, 0, w, h)
    img.data.set(normalCore(img.data, w, h, o))
    x.putImageData(img, 0, 0)
    return c
  }

  // ---------- свет сцены ----------
  const KINDS = { Image: 1, Sprite: 1, TileSprite: 1, TilemapLayer: 1 }
  const SKIP_KEY = /^(__|gj:|golem:fx|golem:glow|golem:sky|golem:layer|golem:bg)/
  const hexOf = (c) => (typeof c === 'number' ? c : parseInt(String(c || '#ffffff').replace('#', '').slice(0, 6), 16) || 0xffffff)

  function attach(scene, L, opts) {
    opts = opts || {}
    if (opts.light === false || !v4() || !scene || !scene.lights || !scene.sys) return null
    const rd = scene.sys.game && scene.sys.game.renderer
    if (!rd || rd.type !== root.Phaser.WEBGL) return null
    const tier = G.quality && G.quality.tier
    if (tier === 'low' && opts.light !== true) return null
    const lk = L.look || {}
    if (lk.retro === '8bit' && opts.light !== true) return null // 25 цветов на экран: свет дал бы только шум дизеринга
    const night = !!lk.night, pix = lk.style2d === 'pixel', u = Math.max(1, L.unit || 1)
    const phone = tier === 'mid' || (root.matchMedia && root.matchMedia('(pointer: coarse)').matches)
    // Телефон: свет по умолчанию выключен (замер 30.11: кадры на телефоне падали больше чем на 15 %), light: true включает.
    if (phone && opts.light !== true) return null
    const LAMPS = phone ? 2 : 5, FLASHES = phone ? 2 : 3
    const LM = scene.lights
    LM.enable()
    const amb = opts.ambient !== undefined ? hexOf(opts.ambient) : lk.setting === 'hell' ? 0xf0d0c0 : night ? 0x646a86 : 0xd2cec6
    LM.setAmbientColor(amb)
    const W = () => scene.scale.width, H = () => scene.scale.height
    const sun = LM.addLight(0, 0, 4 * Math.hypot(W(), H()), night ? 0x9fb4ff : 0xfff0d8, night ? 0.32 : 0.5, Math.max(W(), H()) * 0.9)
    const done = new Set(), lit = new Set()
    // Карта рельефа текстуры (один раз на ключ). Лист кадров: скругление по кадру, не по всему листу.
    // Карты считаются по одной за кадр: десять новых картинок разом не останавливают игру.
    const queue = []
    function ensureNormal(tex) {
      const key = tex && tex.key
      if (!key || done.has(key) || SKIP_KEY.test(key)) return
      done.add(key)
      queue.push(tex)
    }
    function makeNormal(tex) {
      const key = tex.key
      if (!key || !scene.textures.exists(key)) return
      try {
        if (tex.dataSource && tex.dataSource.length && tex.dataSource[0]) return // своя карта (листы golem-sprites@1)
        const src = tex.getSourceImage && tex.getSourceImage()
        if (!src || !(src.width || src.naturalWidth)) return
        let fw = Infinity
        const names = tex.getFrameNames ? tex.getFrameNames() : []
        for (const n of names.slice(0, 4)) { const f = tex.get(n); if (f && f.width) fw = Math.min(fw, f.width, f.height) }
        if (!isFinite(fw)) fw = Math.min(src.width || src.naturalWidth, src.height || src.naturalHeight)
        const nm = normalMap(src, { radius: clamp(Math.round(fw / 9), pix ? u : 1, pix ? u * 3 : 6), detail: pix ? 0.35 : 0.6, soft: pix ? Math.max(1, Math.floor(u / 2)) : 0, strength: pix ? 2 : 3, small: !pix && names.length === 0 })
        if (nm) tex.setDataSource(nm)
      } catch (e) { warn('normal ' + key, e) }
    }
    const want = (go) => {
      if (!go || !KINDS[go.type] || typeof go.setLighting !== 'function') return false
      if (go.blendMode && go.blendMode !== 0 && go.blendMode !== 'NORMAL') return false
      if (go.scrollFactorX === 0 || (go.depth !== undefined && go.depth <= -500)) return false
      if (go.getData && go.getData('noLight')) return false
      const key = go.type === 'TilemapLayer' ? null : go.texture && go.texture.key
      return !(key && SKIP_KEY.test(key))
    }
    function light(go, force) {
      if (!force && !want(go)) return
      try {
        if (go.type === 'TilemapLayer') { for (const ts of go.tileset || []) if (ts && ts.image) ensureNormal(ts.image) } else ensureNormal(go.texture)
        go.setLighting(true)
        lit.add(go)
      } catch (e) { warn('lit', e) }
    }
    // Обход: всё, что на сцене (и в контейнерах), раз в полсекунды; новые ключи текстур (кадры деревьев) догоняются.
    function sweep(list) {
      for (const go of list || []) {
        if (!go) continue
        if (go.type === 'Container' || go.type === 'Layer') { sweep(go.list); continue }
        // Глубину, слой фона и интерфейс игры ставят после создания: проверяем снова, лишнее гасим.
        if (lit.has(go)) { if (!want(go)) { go.setLighting(false); lit.delete(go) } else if (go.texture && go.type !== 'TilemapLayer') ensureNormal(go.texture); continue }
        light(go)
      }
    }
    const onAdd = (go) => { if (scene.time && typeof scene.time.delayedCall === 'function') scene.time.delayedCall(0, () => { if (go.scene) light(go) }); else light(go) }
    scene.sys.events.on('addedtoscene', onAdd)

    // Лампы: свои и от L.glow; горят ближние к середине экрана (не больше LAMPS), остальные ждут.
    const lamps = []
    const flashes = []
    function lamp(x, y, o) {
      o = o || {}
      const r = clamp(o.r || 160, 40, 480), col = hexOf(o.color || '#ffcf80')
      const l = { x, y, r, col, power: o.power === undefined ? 0.75 : o.power, light: null, obj: null }
      l.follow = (obj) => { l.obj = obj; return l }
      l.remove = () => { const i = lamps.indexOf(l); if (i >= 0) lamps.splice(i, 1); if (l.light) LM.removeLight(l.light); l.light = null }
      lamps.push(l)
      return l
    }
    function flash(x, y, o) {
      o = o || {}
      if (flashes.length >= FLASHES) { const f = flashes.shift(); LM.removeLight(f.light) }
      const p0 = o.power === undefined ? 1.2 : o.power
      const f = { light: LM.addLight(x, y, o.r || 200, hexOf(o.color || '#ffd890'), p0, (o.r || 200) * 0.25), t: 0, life: (o.life || 220) / 1000, p0 }
      flashes.push(f)
      return f
    }
    let acc = 0
    function onUpdate(time, delta) {
      const dt = Math.min(0.1, (delta || 16) / 1000), cam = scene.cameras.main
      if (queue.length) makeNormal(queue.shift())
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i]
        f.t += dt
        const k = 1 - f.t / f.life
        if (k <= 0) { LM.removeLight(f.light); flashes.splice(i, 1) } else f.light.intensity = f.p0 * k * k
      }
      acc += dt
      if (acc < 0.25) return
      acc = 0
      sweep(scene.children && scene.children.list)
      for (const go of lit) if (!go.scene) lit.delete(go)
      // Лампы: следуют за предметом, гаснут вместе с ним; горят ближние.
      const cx = cam.scrollX + W() / 2, cy = cam.scrollY + H() / 2
      for (let i = lamps.length - 1; i >= 0; i--) {
        const l = lamps[i]
        if (l.obj) { if (!l.obj.scene) { l.remove(); continue } l.x = l.obj.x; l.y = l.obj.y; l.on = l.obj.visible !== false }
      }
      const order = lamps.filter((l) => l.on !== false).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))
      order.forEach((l, i) => {
        if (i < LAMPS) {
          if (!l.light) l.light = LM.addLight(l.x, l.y, l.r, l.col, l.power, l.r * 0.3)
          l.light.x = l.x; l.light.y = l.y
        } else if (l.light) { LM.removeLight(l.light); l.light = null }
      })
      for (const l of lamps) if (l.on === false && l.light) { LM.removeLight(l.light); l.light = null }
    }
    // Солнце над видимой частью мира (в единицах мира: свет Phaser 4 не зависит от зума камеры) каждый кадр, и на паузе.
    function placeSun() {
      const v = scene.cameras.main.worldView, vw = v.width || W(), vh = v.height || H()
      sun.x = v.x - vw * 0.25; sun.y = v.y - vh * 0.55; sun.z = Math.max(vw, vh) * 0.9; sun.radius = 4 * Math.hypot(vw, vh)
    }
    placeSun()
    scene.events.on('update', onUpdate)
    scene.events.on('prerender', placeSun)
    scene.events.once('shutdown', () => { scene.events.off('update', onUpdate); scene.events.off('prerender', placeSun); scene.sys.events.off('addedtoscene', onAdd) })

    // Вспышки от отклика набора: выстрел, взрыв, удар, гибель.
    const posOf = (t) => (t && typeof t.x === 'number' ? [t.x, t.y] : null)
    const wrap = (obj, name, fn) => {
      const f = obj && obj[name]
      if (typeof f !== 'function' || f.__lit) return
      const w = function () { const r = f.apply(this, arguments); try { fn.apply(null, arguments) } catch (_) {} return r }
      w.__lit = true
      obj[name] = w
    }
    const P = L.palette || {}
    if (L.fx) {
      wrap(L.fx, 'hit', (x, y, o) => flash(x, y, { color: (o && o.color) || P.accent || '#ffe0a0', r: 120, power: 0.9, life: 160 }))
      wrap(L.fx, 'boom', (x, y) => flash(x, y, { color: '#ffb060', r: 280, power: 1.6, life: 420 }))
    }
    if (L.juice) {
      wrap(L.juice, 'muzzle', (x, y) => flash(x, y, { color: '#ffd890', r: 150, power: 1.1, life: 90 }))
      wrap(L.juice, 'shot', (kind, x, y) => { if (kind !== 'bow') flash(x, y, { color: kind === 'laser' ? P.accent || '#80e0ff' : '#ffd890', r: 150, power: 1.1, life: 90 }) })
      wrap(L.juice, 'explosion', (x, y, size) => flash(x, y, { color: '#ffa850', r: Math.min(480, Math.max(180, (size || 60) * 3.5)), power: 1.6, life: 480 }))
      wrap(L.juice, 'impact', (x, y) => flash(x, y, { color: '#fff0c0', r: 100, power: 0.7, life: 120 }))
      wrap(L.juice, 'kill', (t) => { const p = posOf(t); if (p) flash(p[0], p[1], { color: P.accent || '#ffe0a0', r: 140, power: 0.9, life: 200 }) })
    }
    // Свечения look2d (факел, лампа, кристалл, лава) светят и на окружение.
    const glow0 = L.glow
    if (typeof glow0 === 'function') {
      L.glow = function (x, y, o) {
        const img = glow0.apply(this, arguments)
        // Только маленькие свечения (факел, лампа, кристалл; до 12 % экрана): большие пятна у пола и неба — украшение, не лампа.
        const r = (o && o.r) || 24
        const S = Math.min(W(), H())
        try { if (img && r <= S * 0.12) lamp(x, y, { color: (o && o.color) || P.accent, r: Math.min(r * 3.2, S * 0.6) }).follow(img) } catch (_) {}
        return img
      }
    }
    const api = {
      on: true, lamp, flash, sun,
      lit: (go) => { light(go, true); return go },
      unlit: (go) => { if (go && go.setLighting) go.setLighting(false); lit.delete(go); return go },
      ambient: (c) => LM.setAmbientColor(hexOf(c)),
      normal: (key) => { if (scene.textures.exists(key)) { done.delete(key); ensureNormal(scene.textures.get(key)) } },
    }
    sweep(scene.children && scene.children.list)
    return api
  }

  // Выключенный свет: те же вызовы, ничего не делают (код игры одинаков в Phaser 3.90 и 4).
  const OFF = { on: false, lamp: () => ({ follow() { return this }, remove() {} }), flash() {}, lit: (g) => g, unlit: (g) => g, ambient() {}, normal() {} }
  G.light2d = { attach, normalMap, normalCore, v4, OFF }
  // Сцена создана раньше, чем пришёл этот файл (движок грузит набор сам): догоняем её.
  try { if (G.look2d && G.look2d.__catchUp) G.look2d.__catchUp() } catch (_) {}
})(typeof window !== 'undefined' ? window : this)
