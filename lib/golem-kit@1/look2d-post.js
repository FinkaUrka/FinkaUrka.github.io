/*
 * look2d-post.js: эффекты по стилю для 2D-игр look2d (задание 2d-quality, 30.11.2026). Обычный скрипт, look2d.js ставит
 * его сам рядом с собой. Только Phaser 4 (фильтры камеры и предметов); в Phaser 3.90 прежний вид.
 *
 *   Golem.look2d(this, { post: false })  без эффектов; { tilt: true } миниатюра, { time: 'dusk' } время суток с начала
 *   L.post.shadow(obj, { w, h, alpha })  мягкая тень под предметом, идёт за ним; L.post.halo(obj, { color }) свечение
 *   03.12.2026, встроенные фильтры Phaser 4: L.post.wipe({ dir, ms, color }, () => scene.restart()) шторка между уровнями
 *   (новая сцена открывается сама), L.post.daytime('dawn' | 'dusk' | 'night' | 'storm' | 'day'), L.post.heat(true) марево,
 *   L.post.ripple(obj) рябь по предмету (вода look2d рябит сама), L.post.tilt(true) миниатюра. Стенд demo-post2d.html.
 *   03.12.2026, задание 2D-1 (стенд demo-life2d.html): тени одним слоем — L.post.shadow(obj, { cast | drop }),
 *   L.post.lift(obj, h), L.post.sun({ angle, len, alpha }); свои фильтры — L.post.outline(obj, { thickness, color }),
 *   L.post.dissolve(obj, { ms, back }), L.post.shine(obj), L.post.shockwave(x, y, { size }) (у монет блик сам).
 *
 * По стилю: цветокоррекция (насыщенность и контраст), виньетка, у neon и anime мягкое свечение ярких мест (на ПК),
 * ореолы у монет, кристаллов и звёзд, тени под персонажами
 * и предметами. Ретро-стили: в Phaser 4 нет прохода камеры Phaser 3 (look-retro.js), поэтому тот же проход фильтром:
 * сетка стиля и честная палитра (8 бит: своя палитра и дизеринг, 16 и 32 бита: 5 бит на канал с дизерингом Байера).
 * На телефоне (и слабом) только палитра ретро, остальное выключено (post: true включает).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.post2d) return
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-post ' + where, e) } catch (_) {} }
  const P0 = () => root.Phaser || {}
  const v4 = () => !!(G.light2d && G.light2d.v4 && G.light2d.v4())
  const hexOf = (c) => (typeof c === 'number' ? c : parseInt(String(c || '#ffffff').replace('#', '').slice(0, 6), 16) || 0xffffff)

  // Стили: s насыщенность, c контраст (смещения ColorMatrix, 0 без изменений), v виньетка [радиус, сила], bloom.
  const LOOK = {
    toon: { s: 0.12, c: 0.06, v: [0.92, 0.32] },
    anime: { s: 0.1, c: 0.04, v: [0.95, 0.25], bloom: 0.35 },
    minimal: { s: 0.03, c: 0.03, v: [1.05, 0.15] },
    neon: { s: 0.15, c: 0.1, v: [0.8, 0.5], bloom: 0.8 },
    pixel: { s: 0.06, c: 0.05, v: [0.95, 0.25] },
    retro: { s: 0, c: 0, v: null },
  }

  // ---------- ретро-проход фильтром Phaser 4 (тот же шейдер, что PostFX look-retro.js в Phaser 3) ----------
  const FRAG = [
    '#pragma phaserTemplate(shaderName)',
    'precision mediump float;',
    'uniform sampler2D uMainSampler;',
    'uniform vec2 uRes;', 'uniform float uCell;', 'uniform float uMode;', 'uniform float uDither;', 'uniform float uLevels;',
    'uniform vec3 uPal[25];', 'uniform float uPalN;',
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
  let RetroCtl = null
  function retroClasses(scene) {
    const P = root.Phaser
    if (!P.Filters || !P.Filters.Controller || !P.Renderer.WebGL.RenderNodes || !P.Renderer.WebGL.RenderNodes.BaseFilterShader) return null
    const RN = scene.sys.game.renderer.renderNodes
    if (!RN.hasNode('FilterGolemRetro')) {
      class FilterGolemRetro extends P.Renderer.WebGL.RenderNodes.BaseFilterShader {
        constructor(manager) { super('FilterGolemRetro', manager, null, FRAG) }
        setupUniforms(ctl, dc) {
          const pm = this.programManager, r = ctl.retro
          pm.setUniform('uRes', [dc.width, dc.height])
          pm.setUniform('uCell', r.cell); pm.setUniform('uMode', r.mode); pm.setUniform('uDither', r.dither); pm.setUniform('uLevels', r.levels)
          pm.setUniform('uPal[0]', r.pal); pm.setUniform('uPalN', r.n)
        }
      }
      RN.addNodeConstructor('FilterGolemRetro', FilterGolemRetro)
    }
    if (!RetroCtl) RetroCtl = class extends P.Filters.Controller { constructor(cam) { super(cam, 'FilterGolemRetro'); this.retro = { cell: 1, mode: 1, dither: 0, levels: 31, pal: new Float32Array(75), n: 1 } } }
    return RetroCtl
  }
  // Ретро в Phaser 4: проход look-retro.js не встал (нет PostFXPipeline) — ставим фильтр, палитру берём из L.retro.
  function retroPass(scene, L, opts) {
    const R = G.retro, cam = scene.cameras.main
    if (!R || !L.retro || L.retro.pass || opts.pass === false || !cam.filters) return null
    const Ctl = retroClasses(scene)
    if (!Ctl) return null
    const f = cam.filters.external.add(new Ctl(cam))
    const refresh = () => { try { f.retro = R._.passOf(L.retro.spec, scene.scale.height, L.retro.palette, opts.dither) } catch (e) { warn('retro', e) } }
    refresh()
    // Палитра 8 бит растёт, пока игра рисует спрайты (L.retro.limit): сверяем раз в секунду.
    let acc = 0
    const tick = (t, d) => { acc += d || 16; if (acc > 1000) { acc = 0; refresh() } }
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => scene.events.off('update', tick))
    L.retro.pass = f
    return f
  }

  function attach(scene, L, opts) {
    opts = opts || {}
    if (!v4() || !scene || !scene.cameras || !scene.sys.game.renderer || scene.sys.game.renderer.type !== P0().WEBGL) return null
    const lk = L.look, cam = scene.cameras.main, P = root.Phaser
    const retro = !!lk.retro
    if (retro) retroPass(scene, L, opts)
    const tier = G.quality && G.quality.tier
    const phone = tier === 'mid' || (root.matchMedia && root.matchMedia('(pointer: coarse)').matches)
    // Телефон: только палитра ретро (замер 30.11: проход фильтра камеры стоил кадров больше 15 %), post: true включает.
    if (opts.post === false || tier === 'low' || !cam.filters) return null
    // Телефон: шторка между уровнями есть (фильтр живёт полсекунды перехода), рябь, марево и окраска по просьбе.
    if (phone && opts.post !== true) return Object.assign({}, OFF, builtins(scene, L, opts, cam, true))
    const st = retro ? 'retro' : lk.style2d, S = LOOK[st] || LOOK.toon, fx = {}
    try {
      // До ретро-прохода (internal идёт раньше external): цвет правится, потом палитра.
      if (S.s || S.c) { const cm = cam.filters.internal.addColorMatrix(); cm.colorMatrix.saturate(lk.night ? S.s * 0.5 : S.s); cm.colorMatrix.contrast(S.c, true); fx.grade = cm }
      if (S.v && !phone) fx.vignette = cam.filters.internal.addVignette(0.5, 0.5, S.v[0], S.v[1] * (lk.setting === 'hell' ? 0.6 : lk.night ? 1.3 : 0.45))
      if (S.bloom && !phone && P.Actions && P.Actions.AddEffectBloom) fx.bloom = P.Actions.AddEffectBloom(cam, { threshold: 0.72, blurRadius: 2, blurSteps: 3, blendAmount: S.bloom, useInternal: true })
      // Миниатюра (opts.tilt): во внутреннем списке камеры кадр пропадает, поэтому она во внешнем (builtins, tilt).
    } catch (e) { warn('filters', e) }

    // Ореолы: картинка за предметом, идёт за ним каждый кадр, уходит вместе с ним (тени — общим слоем, shades ниже).
    const followers = []
    const haloKey = 'golem:post:halo'
    if (!scene.textures.exists(haloKey)) {
      const h = root.document.createElement('canvas'); h.width = h.height = 64
      const y = h.getContext('2d'), r = y.createRadialGradient(32, 32, 0, 32, 32, 32)
      r.addColorStop(0, 'rgba(255,255,255,0.7)'); r.addColorStop(0.4, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0)')
      y.fillStyle = r; y.fillRect(0, 0, 64, 64)
      scene.textures.addCanvas(haloKey, h)
    }
    function halo(obj, o) {
      o = o || {}
      if (!obj || !obj.scene) return null
      const s = o.size || (obj.displayWidth || 24) * 2.2
      const img = scene.add.image(obj.x, obj.y, haloKey).setBlendMode(P.BlendModes.ADD).setTint(hexOf(o.color || (L.palette && L.palette.gold) || '#ffd860')).setDepth((obj.depth || 0) - 0.1).setDisplaySize(s, s).setAlpha(o.alpha === undefined ? 0.55 : o.alpha)
      followers.push({ obj, img, ph: Math.random() * 6, kind: 'halo', a: img.alpha })
      return img
    }
    let tt = 0
    const tick = (t, d) => {
      tt += (d || 16) / 1000
      for (let i = followers.length - 1; i >= 0; i--) {
        const f = followers[i], o = f.obj
        if (!o.scene || !o.active) { f.img.destroy(); followers.splice(i, 1); continue }
        f.img.setVisible(o.visible !== false && o.alpha > 0.05)
        f.img.setPosition(o.x, o.y).setAlpha(f.a * (0.75 + Math.sin(tt * 3 + f.ph) * 0.25))
      }
    }
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => scene.events.off('update', tick))
    // Сами: ореолы у монет, кристаллов и звёзд look2d (кроме ретро: там свечение не по правилам стиля).
    const SHINY = /^golem:[^:]+-[^:]+(-u\d+)?:(coin|gem|star):/
    if (!retro && opts.halo !== false) {
      const seen = new WeakSet()
      // 03.12.2026: и блик пробегает по ним (фильтр GolemShine, до 30 штук; ?gshine=0 без него).
      const shineOn = opts.shine !== false && !/[?&]gshine=0/.test((root.location && root.location.search) || '')
      let shined = 0
      const onAdd = (go) => { try { if (go && go.texture && SHINY.test(go.texture.key) && !seen.has(go) && go.scrollFactorX !== 0 && followers.length < 60) { seen.add(go); scene.time.delayedCall(0, () => { halo(go); if (shineOn && shined < 30 && more.shine && more.shine(go)) shined++ }) } } catch (_) {} }
      scene.sys.events.on('addedtoscene', onAdd)
      scene.events.once('shutdown', () => scene.sys.events.off('addedtoscene', onAdd))
    }
    const more = builtins(scene, L, opts, cam, phone)
    return Object.assign({}, OFF, { on: true, fx, halo }, more)
  }

  // ---------- встроенные фильтры Phaser 4 (03.12.2026): шторка, рябь и марево, время суток ----------
  // Шторка: направление -> [direction, axis] фильтра Wipe (right = слева направо).
  const WIPE_DIR = { right: [0, 0], left: [1, 0], down: [1, 1], up: [0, 1] }
  // Время суток: тёмный и светлый конец градиента по яркости и сила подмеса.
  const DAYTIME = {
    dawn: { from: 0x2a1840, to: 0xffd6a8, a: 0.22 },
    dusk: { from: 0x1c1040, to: 0xff9a5c, a: 0.3 },
    night: { from: 0x040818, to: 0x8eb2ff, a: 0.55 },
    storm: { from: 0x10161c, to: 0xb8c4cc, a: 0.3 },
  }
  // Переход между сценами: шторка закрыла старую, новая сцена открывается сама.
  let pendingReveal = null
  const solidTex = (scene, color) => {
    const key = 'golem:post:solid:' + (color >>> 0).toString(16)
    if (!scene.textures.exists(key)) {
      const c = root.document.createElement('canvas'); c.width = c.height = 4
      const x = c.getContext('2d'); x.fillStyle = '#' + ('000000' + (color >>> 0).toString(16)).slice(-6); x.fillRect(0, 0, 4, 4)
      scene.textures.addCanvas(key, c)
    }
    return key
  }
  // Бесшовный шум для ряби: сдвигается каждый кадр (вода течёт, воздух дрожит), один на сцену.
  function flowNoise(scene) {
    const key = 'golem:post:flow', S = 64
    if (scene.textures.exists(key)) return scene.textures.get(key)
    const base = root.document.createElement('canvas'); base.width = base.height = S
    const bx = base.getContext('2d'), img = bx.createImageData(S, S)
    const wave = (x, y, k) => Math.sin((x * 2 + y) * Math.PI * 2 / S * k) + Math.sin((y * 3 - x) * Math.PI * 2 / S * (k + 1))
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4
      img.data[i] = 128 + wave(x, y, 1) * 60; img.data[i + 1] = 128 + wave(y, x, 2) * 60; img.data[i + 2] = 128; img.data[i + 3] = 255
    }
    bx.putImageData(img, 0, 0)
    const tex = scene.textures.createCanvas(key, S, S)
    let t = 0
    const draw = (d) => {
      t += (d || 16) / 1000
      const ox = Math.floor((t * 9) % S), oy = Math.floor((t * 5) % S), c = tex.context
      for (const dx of [-S, 0]) for (const dy of [-S, 0]) c.drawImage(base, ox + dx, oy + dy)
      // Нейтральная рамка: у края кадра и предмета сдвига нет (иначе чёрные штрихи и рваный край воды).
      c.strokeStyle = 'rgb(128,128,128)'; c.lineWidth = 4; c.strokeRect(0, 0, S, S)
      tex.refresh()
    }
    draw(0)
    const tick = (tm, d) => draw(d)
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => scene.events.off('update', tick))
    return tex
  }
  function builtins(scene, L, opts, cam, phone) {
    const P = root.Phaser
    const tweenTo = (from, to, ms, set, done) => {
      if (!(ms > 0)) { set(to); if (done) done(); return }
      scene.tweens.addCounter({ from, to, duration: ms, ease: 'Sine.easeInOut', onUpdate: (tw) => set(tw.getValue()), onComplete: () => { if (done) done() } })
    }
    // Открыть кадр шторкой (reveal), потом убрать фильтр.
    function reveal(o) {
      o = o || {}
      const ext = cam.filters && cam.filters.external
      if (!ext || !ext.addWipe) return Promise.resolve()
      return new Promise((done) => {
        try {
          const [dir, axis] = WIPE_DIR[o.dir] || WIPE_DIR.right
          const f = ext.addWipe(o.width === undefined ? 0.12 : o.width, dir, axis, 1, solidTex(scene, o.color === undefined ? 0x000000 : hexOf(o.color)))
          tweenTo(0, 1, o.ms === undefined ? 420 : o.ms, (v) => { f.progress = v }, () => { try { ext.remove(f) } catch (_) {} done() })
        } catch (e) { warn('wipe', e); done() }
      })
    }
    // wipe({ dir, ms, color, width }, mid) или wipe(mid): шторка закрывает кадр, mid() (смена уровня, scene.restart),
    // открывает. Если mid перезапустил сцену, новая открывается сама.
    function wipe(o, mid) {
      if (typeof o === 'function') { mid = o; o = {} }
      o = o || {}
      mid = mid || o.mid
      const ext = cam.filters && cam.filters.external
      const callMid = () => { try { if (mid) return mid() } catch (e) { warn('wipe mid', e) } }
      if (!ext || !ext.addWipe) { callMid(); return Promise.resolve() }
      return new Promise((done) => {
        let f = null
        try {
          const [dir, axis] = WIPE_DIR[o.dir] || WIPE_DIR.right
          f = ext.addWipe(o.width === undefined ? 0.12 : o.width, dir, axis, 0, solidTex(scene, o.color === undefined ? 0x000000 : hexOf(o.color)))
        } catch (e) { warn('wipe', e); callMid(); done(); return }
        let gone = false
        scene.events.once('shutdown', () => { gone = true })
        tweenTo(0, 1, o.ms === undefined ? 420 : o.ms, (v) => { if (f) f.progress = v }, () => {
          // mid() мог перезапустить сцену (scene.restart, scene.start): новая откроется сама (pendingReveal).
          pendingReveal = Object.assign({}, o)
          const r = callMid()
          Promise.resolve(r).then(() => {
            // Перезапуск идёт на следующем шаге игры: ждём два кадра и смотрим, жива ли сцена.
            const raf = root.requestAnimationFrame || ((fn) => root.setTimeout(fn, 16))
            raf(() => raf(() => {
              if (gone) { done(); return }
              pendingReveal = null
              try { ext.remove(f) } catch (_) {}
              reveal(o).then(done)
            }))
          })
        })
      })
    }
    // ripple(obj, { amp }): рябь по предмету (вода, стекло, жар над костром). Только Phaser 4, на телефоне нет.
    const ripples = []
    function ripple(obj, o) {
      o = o || {}
      if (!obj || !obj.scene || typeof obj.enableFilters !== 'function' || (phone && o.phone !== true)) return null
      try {
        obj.enableFilters()
        const amp = o.amp === undefined ? 0.006 : o.amp
        const fl = obj.filters.internal.addDisplacement(flowNoise(scene).key, amp, amp)
        ripples.push(fl)
        return fl
      } catch (e) { warn('ripple', e); return null }
    }
    // heat(true | { amp }) марево на весь кадр (пустыня, лава, пожар); heat(false) убрать.
    let heatF = null
    function heat(on) {
      const ext = cam.filters && cam.filters.internal
      if (!ext || !ext.addDisplacement) return null
      if (on === false) { if (heatF) { try { ext.remove(heatF) } catch (_) {} heatF = null } return null }
      if (phone && !(on && on.phone)) return null
      const amp = on && on.amp !== undefined ? on.amp : 0.0025
      if (!heatF) {
        heatF = ext.addDisplacement(flowNoise(scene).key, amp, amp)
      }
      else { heatF.x = amp; heatF.y = amp }
      return heatF
    }
    // daytime('dawn' | 'dusk' | 'night' | 'storm' | 'day', { ms }): окраска кадра по яркости, плавно.
    let dayF = null
    function daytime(name, o) {
      o = o || {}
      const ext = cam.filters && cam.filters.internal
      if (!ext || !ext.addGradientMap) return null
      const D = DAYTIME[name], ms = o.ms === undefined ? 600 : o.ms
      if (!D) {
        if (dayF) { const f = dayF; dayF = null; tweenTo(f.alpha, 0, ms, (v) => { f.alpha = v }, () => { try { ext.remove(f) } catch (_) {} }) }
        return null
      }
      try {
        if (dayF) { try { ext.remove(dayF) } catch (_) {} }
        dayF = ext.addGradientMap({ ramp: { colorStart: D.from, colorEnd: D.to }, alpha: 0 })
        const f = dayF, a = o.alpha === undefined ? D.a : o.alpha
        tweenTo(0, a, ms, (v) => { f.alpha = v })
        return f
      } catch (e) { warn('daytime', e); return null }
    }
    // tilt(true | { band, strength }) миниатюра «игрушечный город»: резкая полоса посередине, верх и низ в размытии.
    // Контраст в шейдере Bokeh возводит цвет в квадрат: днём сочнее, а ночные сеттинги уходили в черноту (14.12.2026), там он 0.
    // Только во внешнем списке камеры: во внутреннем кадр пропадает (проверено 30.11 и 03.12); на телефоне нет.
    let tiltF = null
    function tilt(on) {
      const ext = cam.filters && cam.filters.external
      if (!ext || !ext.addTiltShift) return null
      if (on === false) { if (tiltF) { try { ext.remove(tiltF) } catch (_) {} tiltF = null } return null }
      if (phone && !(on && on.phone)) return null
      const o = on && typeof on === 'object' ? on : {}
      if (!tiltF) tiltF = ext.addTiltShift(o.band === undefined ? 0.3 : o.band, 1, lk.night ? 0 : 0.2, 0, 1, o.strength === undefined ? 0.9 : o.strength)
      return tiltF
    }
    // Сами: вода look2d рябит (кроме телефона и ретро), время суток из opts.time, новая сцена после wipe открывается.
    if (!(L.look && L.look.retro) && opts.ripple !== false && !phone) {
      const onAdd = (go) => { try { if (go && go.texture && /^golem:water:/.test(go.texture.key) && ripples.length < 24) scene.time.delayedCall(0, () => ripple(go, { amp: 0.004 })) } catch (_) {} }
      scene.sys.events.on('addedtoscene', onAdd)
      scene.events.once('shutdown', () => scene.sys.events.off('addedtoscene', onAdd))
    }
    if (opts.time && DAYTIME[opts.time]) daytime(opts.time, { ms: 0 })
    if (opts.tilt) tilt(opts.tilt)
    if (pendingReveal) { const o = pendingReveal; pendingReveal = null; scene.time.delayedCall(0, () => reveal(o)) }
    // 03.12.2026, задание 2D-1: тени одним слоем (и на телефоне), свои фильтры (обводка, растворение, блик, волна).
    let sh = null, fl = null
    const qoff = (k) => new RegExp('[?&]' + k + '=0').test((root.location && root.location.search) || '')
    try { if (!qoff('gshade')) sh = shades(scene, L, phone) } catch (e) { warn('shades', e) }
    try { if (!qoff('gfilt')) fl = filters(scene, L, cam, phone) } catch (e) { warn('filters2', e) }
    return Object.assign({ wipe, reveal, ripple, heat, daytime, tilt }, sh || {}, fl || {})
  }
  // ---------- свои фильтры (задание 2D-1, 03.12.2026): обводка, растворение, блик, ударная волна ----------
  // Приём фильтров rexrainbow под Phaser 4, шейдеры свои. Каждый — узел BaseFilterShader и контроллер с полями u.
  const HEAD = ['#pragma phaserTemplate(shaderName)', 'precision mediump float;', 'uniform sampler2D uMainSampler;', 'uniform vec2 uRes;', 'varying vec2 outTexCoord;']
  const NOISE = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }'
  const SHADERS = {
    // Обводка: самая плотная точка в кольце радиуса uThick; цвет за спрайтом (кадр Phaser с умноженной прозрачностью).
    GolemOutline: HEAD.concat(['uniform float uThick;', 'uniform vec3 uColor;', 'void main() {', '  vec4 src = texture2D(uMainSampler, outTexCoord);', '  vec2 px = uThick / uRes; float a = 0.0;',
      '  for (int i = 0; i < 16; i++) { float t = float(i) * 0.3927; a = max(a, texture2D(uMainSampler, outTexCoord + vec2(cos(t), sin(t)) * px).a); }',
      '  for (int i = 0; i < 8; i++) { float t = float(i) * 0.7854 + 0.39; a = max(a, texture2D(uMainSampler, outTexCoord + vec2(cos(t), sin(t)) * px * 0.55).a); }',
      '  a = smoothstep(0.1, 0.55, a);', '  gl_FragColor = src + vec4(uColor * a, a) * (1.0 - src.a);', '}']).join('\n'),
    // Растворение: шум против порога uProg, у края горящая кайма uEdge.
    GolemDissolve: HEAD.concat(['uniform float uProg;', 'uniform float uScale;', 'uniform vec3 uEdge;', NOISE, 'void main() {', '  vec4 src = texture2D(uMainSampler, outTexCoord);',
      '  vec2 p = outTexCoord * uRes / uScale; float n = vnoise(p) * 0.65 + vnoise(p * 2.3 + 7.0) * 0.35;', '  float cut = uProg * 1.2 - 0.1;',
      '  if (n < cut) { gl_FragColor = vec4(0.0); return; }', '  float e = (1.0 - smoothstep(0.0, 0.09, n - cut)) * step(0.001, uProg);',
      '  gl_FragColor = vec4(mix(src.rgb, uEdge * src.a, e) + uEdge * e * 0.5 * src.a, src.a);', '}']).join('\n'),
    // Блик: светлая косая полоса по непрозрачному, бежит слева направо (uPos).
    GolemShine: HEAD.concat(['uniform float uPos;', 'uniform float uWidth;', 'uniform vec3 uColor;', 'void main() {', '  vec4 src = texture2D(uMainSampler, outTexCoord);',
      '  float d = outTexCoord.x + outTexCoord.y * 0.55 - uPos;', '  float b = 1.0 - smoothstep(0.0, uWidth, abs(d));',
      '  gl_FragColor = vec4(src.rgb + uColor * b * 0.75 * src.a, src.a);', '}']).join('\n'),
    // Ударная волна: кадр сдвигается от середины кольца радиуса uR, кольцо чуть светлее.
    GolemWave: HEAD.concat(['uniform vec2 uC;', 'uniform float uR;', 'uniform float uW;', 'uniform float uAmp;', 'void main() {', '  vec2 p = outTexCoord * uRes; vec2 d = p - uC; float r = length(d);',
      '  float x = (r - uR) / uW; float k = abs(x) < 1.0 ? sin(x * 3.14159) * (1.0 - x * x) : 0.0;', '  vec2 off = r > 0.5 ? d / r * k * uAmp : vec2(0.0);',
      '  vec4 c = texture2D(uMainSampler, (p - off) / uRes);', '  gl_FragColor = vec4(c.rgb * (1.0 + abs(k) * 0.12), c.a);', '}']).join('\n'),
  }
  const CTL = {}
  function filterOf(scene, name) {
    const P = root.Phaser
    if (!P.Filters || !P.Filters.Controller || !P.Renderer.WebGL.RenderNodes || !P.Renderer.WebGL.RenderNodes.BaseFilterShader) return null
    const RN = scene.sys.game.renderer.renderNodes
    if (!RN.hasNode(name)) {
      class Node extends P.Renderer.WebGL.RenderNodes.BaseFilterShader {
        constructor(manager) { super(name, manager, null, SHADERS[name]) }
        setupUniforms(ctl, dc) { const pm = this.programManager; pm.setUniform('uRes', [dc.width, dc.height]); for (const k in ctl.u) pm.setUniform(k, ctl.u[k]) }
      }
      RN.addNodeConstructor(name, Node)
    }
    if (!CTL[name]) {
      CTL[name] = class extends P.Filters.Controller {
        constructor(cam, u, pad) { super(cam, name); this.u = u; this.pad = pad || 0 }
        getPadding() { if (this.pad && !this.paddingOverride) this.currentPadding.setTo(-this.pad, -this.pad, this.pad * 2, this.pad * 2); return this.paddingOverride || this.currentPadding }
      }
    }
    return CTL[name]
  }
  const rgb = (c) => { const n = hexOf(c); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }
  function filters(scene, L, cam, phone) {
    const ink = (L.palette && L.palette.ink) || '#1a1428'
    const objFilter = (obj, name, u, pad) => {
      if (!obj || !obj.scene || typeof obj.enableFilters !== 'function') return null
      const C = filterOf(scene, name)
      if (!C) return null
      obj.enableFilters()
      if (!obj.filters) return null
      return obj.filters.internal.add(new C(obj.filters.internal.camera, u, pad))
    }
    const drop = (obj, f) => { try { if (obj && obj.filters && f) obj.filters.internal.remove(f) } catch (_) {} }
    // outline(obj, { thickness, color }): толстая общая обводка мульта (один силуэт, части внутри без линий). Не на телефоне.
    function outline(obj, o) {
      o = o || {}
      if (phone && o.phone !== true) return null
      try { const th = o.thickness || 3; return objFilter(obj, 'GolemOutline', { uThick: th, uColor: rgb(o.color || ink) }, th + 1) } catch (e) { warn('outline', e); return null }
    }
    // dissolve(obj, { ms, color, back, keep }): растворение с горящим краем; back — появление; в конце destroy (keep — остаётся невидимым).
    function dissolve(obj, o) {
      o = o || {}
      return new Promise((done) => {
        let f = null
        try { f = objFilter(obj, 'GolemDissolve', { uProg: o.back ? 1 : 0, uScale: o.scale || (L.unit > 1 ? L.unit * 3 : 7), uEdge: rgb(o.color || '#ffb347') }) } catch (e) { warn('dissolve', e) }
        if (!f) { if (!o.back && !o.keep && obj && obj.scene) obj.destroy(); done(); return }
        scene.tweens.addCounter({ from: o.back ? 1 : 0, to: o.back ? 0 : 1, duration: o.ms || 520, ease: 'Linear', onUpdate: (tw) => { f.u.uProg = tw.getValue() },
          onComplete: () => { if (o.back) drop(obj, f); else if (!o.keep && obj && obj.scene) obj.destroy(); done() } })
      })
    }
    // shine(obj, { every, color, width }): блик пробегает по монете, товару, кнопке раз в every мс. Не на телефоне.
    const shines = []
    function shine(obj, o) {
      o = o || {}
      if (phone && o.phone !== true) return null
      try {
        const f = objFilter(obj, 'GolemShine', { uPos: -1, uWidth: o.width || 0.13, uColor: rgb(o.color || '#ffffff') })
        if (f) shines.push({ obj, f, every: (o.every || 2600) / 1000, t: Math.random() * 2 })
        return f
      } catch (e) { warn('shine', e); return null }
    }
    // shockwave(x, y, { size, ms, amp }): кольцо искажения кадра от точки мира (взрыв, удар о землю). Не на телефоне.
    const waves = []
    function shockwave(x, y, o) {
      o = o || {}
      if ((phone && o.phone !== true) || waves.length >= 3 || !cam.filters) return null
      try {
        const C = filterOf(scene, 'GolemWave')
        if (!C) return null
        const f = cam.filters.internal.add(new C(cam, { uC: [0, 0], uR: 0, uW: 1, uAmp: 0 }))
        waves.push({ f, x, y, t: 0, life: (o.ms || 520) / 1000, size: o.size || 200, amp: o.amp === undefined ? 14 : o.amp })
        return f
      } catch (e) { warn('shockwave', e); return null }
    }
    const tick = (tm, delta) => {
      const dt = (delta || 16) / 1000
      for (let i = shines.length - 1; i >= 0; i--) {
        const s = shines[i]
        if (!s.obj.scene || !s.obj.active) { shines.splice(i, 1); continue }
        s.t = (s.t + dt) % s.every
        s.f.u.uPos = -0.4 + Math.min(1, s.t / 0.6) * 2.2
      }
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i]
        w.t += dt
        const u = w.t / w.life, v = cam.worldView, z = cam.zoom || 1
        if (u >= 1) { try { cam.filters.internal.remove(w.f) } catch (_) {} waves.splice(i, 1); continue }
        // Кадр фильтра камеры: в точках экрана, ось y снизу вверх.
        const sx = (w.x - v.x) * z, sy = (w.y - v.y) * z
        w.f.u.uC = [sx, cam.height - sy]; w.f.u.uR = w.size * z * (0.1 + 0.9 * (1 - (1 - u) * (1 - u))); w.f.u.uW = (24 + w.size * 0.18) * z; w.f.u.uAmp = w.amp * z * (1 - u)
      }
    }
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => scene.events.off('update', tick))
    return { outline, dissolve, shine, shockwave }
  }

  // ---------- тени одним слоем (задание 2D-1, 03.12.2026; приём Tiny Yurts) ----------
  // Все тени рисуются в одну текстуру непрозрачными, прозрачность у слоя целиком: наложенные тени не темнеют.
  // shadow(obj) пятно под ногами; { cast: true } силуэт, отброшенный солнцем (стоящие: люди, деревья, дома в 3/4);
  // { drop: true } силуэт со сдвигом (плоское сверху: машины, предметы на полу). lift(obj, h) поднять: предмет растёт,
  // тень отходит и длиннее; lift(obj, 0) положить. sun({ angle, len, alpha }) солнце и сила теней.
  function shades(scene, L, phone) {
    const cam = scene.cameras.main, list = [], lk = L.look || {}
    // Сила теней 0.4 днём (04.12: при 0.3 тени были видны только у длинных фигур, ниндзя и собаки).
    const sun = { angle: -0.6, len: 0.5, off: 5, alpha: lk.night ? 0.24 : 0.4 }
    const K = phone ? 0.4 : 0.5
    let dt = null, img = null, n = 0
    const blobKey = 'golem:post:blob'
    if (!scene.textures.exists(blobKey)) {
      const c = root.document.createElement('canvas'); c.width = 64; c.height = 32
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 16, 0, 32, 16, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      x.setTransform(1, 0, 0, 0.5, 0, 8); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
      scene.textures.addCanvas(blobKey, c)
    }
    function ensure() {
      const w = Math.max(8, Math.ceil(cam.width * K)), h = Math.max(8, Math.ceil(cam.height * K))
      if (dt && dt.width === w && dt.height === h) return true
      if (!scene.textures.addDynamicTexture) return false
      if (img) img.destroy()
      const key = 'golem:post:shade:' + (++n) + ':' + Math.random().toString(36).slice(2, 7)
      dt = scene.textures.addDynamicTexture(key, w, h)
      if (!dt) return false
      img = scene.add.image(0, 0, key).setOrigin(0, 0).setAlpha(sun.alpha)
      img.setData('noLight', true)
      return true
    }
    // Где на кадре ноги (04.12): нижняя непрозрачная строка и середина опоры по ней, доли кадра; ширина опоры. Тень
    // крепится к ногам, а не к краю кадра (у листов персонажей под ногами пустая полоса, тень висела в стороне).
    // Деревья листа flora: основание из листа. Холст-картинки (look2d-props, заглушка, потом лист) пересчитываются.
    const feet = new Map()
    let scratch = null
    function scanFoot(fr) {
      const fw = fr.cutWidth | 0, fh = fr.cutHeight | 0, img = fr.source && fr.source.image
      if (!img || fw < 2 || fh < 2 || fw * fh > 1024 * 1024) return null
      if (!scratch) scratch = root.document.createElement('canvas')
      scratch.width = fw; scratch.height = fh
      const x = scratch.getContext('2d', { willReadFrequently: true })
      x.clearRect(0, 0, fw, fh); x.drawImage(img, fr.cutX, fr.cutY, fw, fh, 0, 0, fw, fh)
      const d = x.getImageData(0, 0, fw, fh).data
      let bot = -1, top = -1
      for (let j = fh - 1; j >= 0 && bot < 0; j--) for (let i = 0; i < fw; i++) if (d[(j * fw + i) * 4 + 3] > 110) { bot = j; break }
      if (bot < 0) return null
      for (let j = 0; j <= bot && top < 0; j++) for (let i = 0; i < fw; i++) if (d[(j * fw + i) * 4 + 3] > 110) { top = j; break }
      // Опора: полоса внизу силуэта (8 % роста): середина и ширина.
      const band = Math.max(1, Math.round((bot - top + 1) * 0.08))
      let l = fw, r = -1
      for (let j = bot; j > bot - band && j >= 0; j--) for (let i = 0; i < fw; i++) if (d[(j * fw + i) * 4 + 3] > 110) { if (i < l) l = i; if (i > r) r = i }
      return { x: (l + r + 1) / 2 / fw, y: (bot + 1) / fh, w: (r - l + 1) / fw }
    }
    function footOf(o) {
      const fr = o.frame, tex = o.texture
      if (!fr || !tex) return null
      const key = tex.key + '|' + fr.name, now = scene.time.now
      let f = feet.get(key)
      const live = !!(tex.context || tex.canvas) // холст-текстура перерисовывается (заглушка -> лист)
      if (f && !(live && f.n < 4 && now - f.t > 1500)) return f.v
      let v = null
      try { v = scanFoot(fr) } catch (_) { v = null }
      const fo = G.flora2d && G.flora2d._ && G.flora2d._.origin && G.flora2d._.origin.get(tex.key)
      if (fo) v = { x: fo[0], y: fo[1], w: 0.14, baked: true } // у деревьев листа тень уже в картинке
      if (feet.size > 2000) feet.clear()
      feet.set(key, { v, t: now, n: f ? f.n + 1 : 1 })
      return v
    }
    function shadow(obj, o) {
      o = o || {}
      if (!obj || !obj.scene) return null
      const s = { obj, mode: o.cast ? 'cast' : o.drop ? 'drop' : 'blob', w: o.w, h: o.h, dy: o.dy || 0, a: o.alpha === undefined ? 1 : Math.min(1, o.alpha / 0.6), len: o.len, contact: o.contact }
      list.push(s)
      if (!ensure()) return null
      return { remove() { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1) }, set(v) { Object.assign(s, v) } }
    }
    const lifted = new Map()
    function lift(obj, h, o) {
      o = o || {}
      if (!obj || !obj.scene) return obj
      const st = lifted.get(obj) || { z: 0, k: 1 }
      lifted.set(obj, st)
      scene.tweens.addCounter({ from: st.z, to: h || 0, duration: o.ms || (h ? 200 : 260), ease: h ? 'Back.out' : 'Bounce.out', onUpdate: (tw) => {
        if (!obj.scene) return
        const z = tw.getValue(), k = 1 + Math.min(1, z / 30) * 0.1
        obj.y -= z - st.z; obj.scaleX *= k / st.k; obj.scaleY *= k / st.k; st.z = z; st.k = k
        obj.golemZ = z
      }, onComplete: () => { if (!h) { lifted.delete(obj); obj.golemZ = 0 } } })
      return obj
    }
    const tick = () => {
      if (!list.length) { if (img) img.setVisible(false); return }
      if (!ensure()) return
      const v = cam.worldView, sx = dt.width / v.width, sy = dt.height / v.height
      dt.clear()
      let dmin = Infinity
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i], o = s.obj
        if (!o.scene || !o.active) { list.splice(i, 1); continue }
        if (o.visible === false || o.alpha < 0.05) continue
        const z = (o.golemZ || 0) + (o.golemHop || 0), oy = o.originY === undefined ? 0.5 : o.originY
        const foot = o.y + z + (1 - oy) * (o.displayHeight || 0) + s.dy, X = (o.x - v.x) * sx, Y = (foot - v.y) * sy
        if (X < -200 || Y < -200 || X > dt.width + 200 || Y > dt.height + 300) continue
        dmin = Math.min(dmin, o.depth || 0)
        const ca = Math.cos(sun.angle), sa = Math.sin(sun.angle)
        if (s.mode === 'blob') {
          const w = s.w || (o.displayWidth || 32) * 0.8, k = 1 / (1 + z / 50)
          dt.stamp(blobKey, null, X + ca * z * 0.4 * sx, Y, { scaleX: (w * k * sx) / 64, scaleY: ((s.h || w * 0.32) * k * sy) / 32 * 2, alpha: s.a * Math.max(0.35, k), tint: 0 })
        } else if (s.mode === 'drop') {
          const off = sun.off + z * 0.7
          dt.stamp(o.texture.key, o.frame.name, (o.x - v.x + ca * off) * sx, (o.y - v.y + z + sa * off) * sy, { scaleX: o.scaleX * (o.flipX ? -1 : 1) * sx, scaleY: o.scaleY * (o.flipY ? -1 : 1) * sy, rotation: o.rotation, originX: o.originX, originY: oy, alpha: s.a, tint: 0 })
        } else {
          // Стоящий: силуэт кладётся от ног в сторону солнца, короче на len; поднятый — тень отходит и длиннее.
          // Ноги по картинке (footOf), под ними плотное пятно опоры: фигура стоит на земле, а не висит над тенью.
          const len = (s.len || sun.len) * (1 + z / 40), f = footOf(o), dw = o.displayWidth || 0, dh = o.displayHeight || 0
          const fx = f ? f.x : o.originX, fy = f ? f.y : 1, ox = o.originX === undefined ? 0.5 : o.originX
          const wx = o.x - ox * dw + (o.flipX ? 1 - fx : fx) * dw, wy = o.y + z + (fy - oy) * dh + s.dy
          const FX = (wx - v.x) * sx, FY = (wy - v.y) * sy
          if (!(f && f.baked)) dt.stamp(o.texture.key, o.frame.name, FX + ca * z * 0.5 * sx, FY + sa * z * 0.5 * sy, { scaleX: Math.abs(o.scaleX) * (o.flipX ? -1 : 1) * sx, scaleY: Math.abs(o.scaleY) * len * sy, rotation: sun.angle + Math.PI / 2, originX: fx, originY: fy, alpha: s.a, tint: 0 })
          if (s.contact !== false) {
            const cw = Math.max(10, Math.min(dw * 0.9, (f ? f.w : 0.4) * dw * 1.25 + 6)), k = 1 / (1 + z / 50)
            dt.stamp(blobKey, null, FX + ca * z * 0.4 * sx, FY, { scaleX: (cw * k * sx) / 64, scaleY: (cw * 0.34 * k * sy) / 32, alpha: s.a * Math.max(0.35, k), tint: 0 })
          }
        }
      }
      dt.render()
      img.setVisible(true).setPosition(v.x, v.y).setDisplaySize(v.width, v.height).setAlpha(sun.alpha)
      if (dmin < Infinity) img.setDepth(Math.max(-900, dmin - 0.5))
    }
    scene.events.on('postupdate', tick)
    scene.events.once('shutdown', () => { scene.events.off('postupdate', tick); list.length = 0 })
    const setSun = (o) => { Object.assign(sun, o || {}); return sun }
    return { shadow, lift, sun: setSun }
  }

  const OFF = {
    outline: () => null, dissolve: (obj, o) => { if (obj && obj.scene && !(o && (o.back || o.keep))) obj.destroy(); return Promise.resolve() }, shine: () => null, shockwave: () => null, lift: (obj) => obj, sun: () => ({}),
    on: false, fx: {}, shadow: () => null, halo: () => null,
    wipe: (o, mid) => { const m = typeof o === 'function' ? o : mid || (o && o.mid); try { if (m) m() } catch (e) { warn('wipe mid', e) } return Promise.resolve() },
    reveal: () => Promise.resolve(), ripple: () => null, heat: () => null, daytime: () => null, tilt: () => null,
  }
  G.post2d = { attach, LOOK, FRAG, OFF, DAYTIME }
  // Сцена создана раньше, чем пришёл этот файл (движок грузит набор сам): догоняем её.
  try { if (G.look2d && G.look2d.__catchUp) G.look2d.__catchUp() } catch (_) {}
})(typeof window !== 'undefined' ? window : this)
