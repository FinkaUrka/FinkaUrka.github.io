/*
 * vfx.js: пиксельные эффекты и рисование кодом в наборе Golem (24.11.2026, решение Димы: берём PixelFX под MIT).
 * Обычный скрипт после golem-kit.js (в ретро-стиле и после look-retro.js): даёт Golem.vfx и Golem.px.
 * Сами эффекты и ядро рисования лежат рядом: ../pixelfx@1/ (MIT, Patch и Hugo Duprez, LICENSE и NOTICE.md там же);
 * набор грузит динамическим импортом только нужный модуль. В «Играть.html» модули собраны в страницу заранее
 * (scripts/golem-play-file.mjs кладёт их в window.__golemPixelfx), импорт с диска там не нужен.
 *
 *   Golem.vfx.play('fire/fireball', { x, y, dir, flip, palette: 'style', scale, follow, seed, scene }) -> ручка
 *     ручка: set({ x, y, dir, flip }), stop() (петля гаснет), done, ready (Promise); имена ниже (fireball...) тоже.
 *   Слой: Phaser { scene: this } (слой поверх сцены в её пиксельной сетке), 3D { camera } (холст поверх окна, точки
 *   мира: at: vector3, follow: mesh), холст Golem.vfx.layer({ w, h }) + layer.update(dt), layer.draw(ctx, x, y, k).
 *   Палитра 'style': рампы эффекта в палитре стиля игры (8 бит мастер-палитра и до 3 цветов на рампу, 16 и 32 бита
 *   15-битный цвет, look-retro.js snapRamp), иначе свои цвета эффекта; [hex...] своя рампа от тёмного к светлому.
 *   Пауза меню, скрытая вкладка и Golem.time (стоп-кадр) останавливают эффекты; предел одновременных (телефон 10).
 *   Эффекты с персонажами (moves, createAct) не подключаются.
 *
 *   await Golem.px.load(); const c = Golem.px.draw(48, 48, (p, k) => { ... })  // их Painter, k.ramp(hex, n) рампа стиля
 *     Golem.px.texture(scene, key, w, h, fn) ключ Phaser; Golem.px.three(THREE, w, h, fn) CanvasTexture без фильтрации.
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  if (G.vfx && G.vfx.play) return
  const doc = root.document
  const said = {}
  const warn = (where, e) => { const k = where + (e && e.message); if (said[k]) return; said[k] = 1; try { console.warn('[golem-kit] vfx ' + where, e) } catch (_) {} }
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  // Папка библиотеки по адресу этого файла: /lib/golem-kit@1/vfx.js -> /lib/pixelfx@1/.
  const BASE = (() => { try { const s = doc && doc.currentScript && doc.currentScript.src; return s && /vfx\.js(?=[?#]|$)/.test(s) ? new URL('../pixelfx@1/', s).href : '' } catch (_) { return '' } })()

  // ---------- имена ----------
  // Каталог эффектов pixelfx@1 (без moves): категория -> имена. tests/golemPixelfx.test.mjs сверяет с папкой.
  const CATALOG = {
    fire: 'brazier campfire candle fire-breath fire-ring fire-tornado fireball flame-pillar flamethrower meteor spirit-flame torch',
    explosions: 'barrel-explosion big-explosion cartoon-pow dirt-explosion firework-burst firework-rocket grenade implosion nuke plasma-explosion small-explosion smoke-bomb',
    water: 'bubbles drip fountain geyser rain-splash ripples splash water-jet water-orb waterfall wave-crash whirlpool',
    ice: 'blizzard-vortex freeze frost-breath frost-nova ice-crystal ice-lance ice-shatter ice-spikes icicle-fall snowflake-burst',
    lightning: 'ball-lightning chain-lightning charge-up electrified lightning-strike plasma-ball spark-arc storm-cloud tesla-coil thunderclap zap-hit',
    scifi: 'emp-blast energy-core force-field glitch hologram jetpack laser-grid scanner teleporter-pad tractor-beam warp-in warp-out',
    melee: 'claw-swipe dagger-flurry double-slash hammer-smash heavy-cleave scythe-reap spear-sweep spin-slash sword-slash thrust uppercut whip-crack',
    impacts: 'blunt-hit bullet-impact crit-hit ground-slam heavy-landing hit-flash hit-spark impact-frame parry ricochet shield-block',
    projectiles: 'arrow bullet-tracer cannonball energy-disc flare homing-missile laser-bolt magic-missile muzzle-pistol muzzle-shotgun muzzle-smg plasma-shot rocket',
    spawn: 'coin-drop disintegrate dissolve-burn egg-hatch poof respawn-beam shatter-death soul-rise spawn-portal summon-rise',
    arcane: 'arcane-beam arcane-missiles arcane-orb blink-in blink-out magic-circle-cast mana-burst portal rune-circle spell-charge star-fall time-stop',
    holy: 'blessing divine-shield feather-burst halo heal-aoe heal holy-pillar resurrection smite sunburst',
    shadow: 'black-hole curse dark-explosion eclipse grasping-hands hex-sigil life-steal necro-skulls shadow-flames shadow-tendrils soul-drain void-orb',
    status: 'bleeding burning charmed confused cursed frozen haste petrified poisoned rage sleep slowed stunned',
    nature: 'acid-splash boulder earth-spike healing-bloom leaf-storm poison-cloud quake root-snare spore-burst thorns tornado toxic-puddle vine-whip',
    weather: 'aurora blizzard cherry-blossoms clouds falling-leaves fireflies fog god-rays rain shooting-stars snow storm',
    ui: 'achievement coin-collect combo-counter confetti countdown crit-number damage-number exclamation health-bar-hit heart-lost level-up quest-complete',
    pickups: 'chest-open coin-spin collect-burst crystal-shard gem-spin heart-pickup key-glint loot-beam potion power-star xp-orb',
    transitions: 'blinds burn-away crt-off diamond-wipe glitch-wipe iris pixel-dissolve shatter-wipe slash-wipe star-iris',
    critters: 'bat bird butterfly eyeball fish-school flying-skull frog ghost jellyfish slime snake wisp',
  }
  const IDS = new Set()
  for (const c of Object.keys(CATALOG)) for (const n of CATALOG[c].split(' ')) IDS.add(c + '/' + n)
  // Короткие имена прежнего набора эффектов: ближайший эффект pixelfx.
  const ALIAS = {
    fireball: 'fire/fireball', explosion: 'explosions/small-explosion', slash: 'melee/sword-slash', sparks: 'impacts/hit-spark',
    magic: 'arcane/mana-burst', coin: 'pickups/coin-spin', pickup: 'pickups/collect-burst', smoke: 'explosions/smoke-bomb',
    dust: 'impacts/heavy-landing', lightning: 'lightning/lightning-strike', ice: 'ice/snowflake-burst', heal: 'holy/heal-aoe',
    portal: 'arcane/portal', spawn: 'spawn/spawn-portal', death: 'spawn/poof', rain: 'weather/rain', snow: 'weather/snow',
  }
  const idOf = (name) => { const id = ALIAS[name] || String(name || ''); return IDS.has(id) ? id : null }

  // ---------- загрузка модулей ----------
  let coreP = null
  const fxP = new Map()
  // «Играть.html»: модули собраны в страницу, window.__golemPixelfx = { core, fx: { id: модуль } } (ready: Promise).
  function bundled(get) {
    const r = root.__golemPixelfx
    if (r) return Promise.resolve(get(r))
    if (root.__golemPixelfxReady) return root.__golemPixelfxReady.then(() => get(root.__golemPixelfx || {}))
    return null
  }
  const must = (what) => (m) => m || Promise.reject(new Error('no module ' + what))
  function viaImport(rel) {
    if (!BASE) return Promise.reject(new Error('kit address unknown: include /lib/golem-kit@1/vfx.js with a script tag'))
    return import(BASE + rel)
  }
  function loadCore() {
    if (!coreP) coreP = (bundled((r) => r.core) || viaImport('core/index.js')).then(must('core'))
    return coreP
  }
  function loadFx(id) {
    if (!fxP.has(id)) fxP.set(id, (bundled((r) => r.fx && r.fx[id]) || viaImport('fx/' + id + '.js')).then(must(id)))
    return fxP.get(id)
  }

  // ---------- палитра стиля ----------
  const RETRO = { '8bit': 1, '16bit': 1, '32bit': 1 }
  const styleOf = (o) => (o && o.style) || (G.looks && G.looks.last && G.looks.last.style) || null
  const isRamp = (v) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c))
  function snap(style, list) { return RETRO[style] && G.retro && G.retro.snapRamp ? G.retro.snapRamp(style, list) : list }
  // Опции палитр эффекта: 'style' — его рампы в палитре стиля; [hex...] — своя рампа (тоже в палитре стиля).
  function paletteOptions(meta, palette, style) {
    const out = {}
    if (isRamp(palette)) { out.palette = snap(style, palette); return out }
    if (!RETRO[style]) return out
    for (const k of Object.keys((meta && meta.options) || {})) if (isRamp(meta.options[k])) out[k] = snap(style, meta.options[k])
    return out
  }
  // Кадр после сложения света: 8 бит — каждый цвет к мастер-палитре (таблица 15 бит), 16 и 32 — 15-битный цвет.
  let lut8 = null
  function lockFrame(style, d) {
    if (!RETRO[style] || !G.retro) return
    if (style === '8bit') {
      const R = G.retro, pal = R.NES.map(R._.rgbOf)
      if (!lut8) { lut8 = new Uint8Array(32768); for (let i = 0; i < 32768; i++) lut8[i] = R._.nearest(pal, ((i >> 10) & 31) * 8.226, ((i >> 5) & 31) * 8.226, (i & 31) * 8.226) }
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue
        const c = pal[lut8[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)]]
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = d[i + 3] >= 96 ? 255 : 0
      }
    } else for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = ((d[i] >> 3) * 255) / 31; d[i + 1] = ((d[i + 1] >> 3) * 255) / 31; d[i + 2] = ((d[i + 2] >> 3) * 255) / 31 }
  }

  // ---------- слой эффектов ----------
  const maxFx = () => (G.quality && G.quality.tier === 'low' ? 6 : G.isTouch ? 10 : 24)
  const paused = () => { try { const d = root.document; return !!(d && (d.hidden || (d.querySelector && d.querySelector('.golem-pause')))) } catch (_) { return false } }
  const timeK = () => (G.time && G.time.scale !== undefined ? G.time.scale : 1)
  // Слой: w x h точек; place(h) -> [x, y] точки эффекта на слое (свои координаты игры переводит вид слоя).
  function makeLayer(w, h, o) {
    const L = {
      w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), style: styleOf(o), list: [], max: num(o && o.max, maxFx()),
      rgba: null, dirty: false,
      toLayer: (x, y) => [x, y],
      posOf: (t) => (t && typeof t.x === 'number' ? L.toLayer(t.x, t.y) : null),
      add(hd) {
        // Предел: уходит самый старый разовый эффект; одни петли — новому места нет.
        if (L.list.length >= L.max) {
          const old = L.list.find((x) => !x.loop)
          if (!old) { hd.kill(); return false }
          old.kill()
        }
        L.list.push(hd)
        return true
      },
      update(dt) {
        dt = clamp(num(dt, 1 / 60), 0, 0.1) * timeK()
        if (paused()) dt = 0
        for (const hd of L.list) if (hd.fx && dt > 0) { try { hd.fx.update(dt) } catch (e) { warn(hd.id, e); hd.kill() } }
        const before = L.list.length
        L.list = L.list.filter((hd) => !hd.dead && !(hd.fx && hd.fx.done()))
        if (before !== L.list.length) L.dirty = true
        return L
      },
      // Кадр слоя RGBA (w x h, прозрачный фон).
      render() {
        if (!L.rgba || L.rgba.length !== L.w * L.h * 4) L.rgba = new Uint8ClampedArray(L.w * L.h * 4)
        const out = L.rgba
        out.fill(0)
        for (const hd of L.list) if (hd.fx) { try { drawOne(L, hd, out) } catch (e) { warn(hd.id, e); hd.kill() } }
        lockFrame(L.style, out)
        L.dirty = L.list.length > 0
        return out
      },
      clear() { for (const hd of L.list.slice()) hd.kill(); L.list = []; return L },
      play: (id, o2) => play(id, Object.assign({}, o2, { layer: L })),
    }
    lastLayer = L
    return L
  }
  // Кадр эффекта: своя рамка вокруг его начала (без поворота — по размеру эффекта, с поворотом — квадрат),
  // сложение цвета и света, перенос на слой с увеличением scale и альфой.
  function frameOf(hd, core) {
    const m = hd.fx.meta || {}, size = m.size || [128, 128], org = m.origin || [size[0] / 2, size[1] / 2], pad = 4
    const rot = !!(hd.fx.options.angle || hd.rot), flip = !!hd.fx.options.flip
    let left, right, top, bottom
    if (rot) { const R = Math.ceil(Math.max(...[[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]].map(([x, y]) => Math.hypot(x - org[0], y - org[1])))) + pad; left = right = top = bottom = R }
    else {
      // Точно по размеру эффекта; отражённый — зеркально вокруг начала.
      left = Math.ceil(flip ? size[0] - org[0] : org[0]) + pad; right = Math.ceil(flip ? org[0] : size[0] - org[0]) + pad
      top = Math.ceil(org[1]) + pad; bottom = Math.ceil(size[1] - org[1]) + pad
    }
    const W = left + right + 1, H = top + bottom + 1
    hd.frame = core.createFrame(W, H, 0, 0)
    hd.box = { W, H, ox: left, oy: top, rot, flip }
    hd.tmp = new Uint8ClampedArray(W * H * 4)
    hd.fx.options.x = left; hd.fx.options.y = top
  }
  function drawOne(L, hd, out) {
    if ((hd.fx.options.angle && !hd.box.rot) || (!hd.box.rot && !!hd.fx.options.flip !== hd.box.flip)) frameOf(hd, hd.core)
    const pos = hd.follow ? L.posOf(hd.follow) : hd.at ? L.posOf(hd.at) : L.toLayer(hd.x, hd.y)
    if (!pos) return
    const k = Math.max(1, Math.round(hd.scale)), b = hd.box, f = hd.frame
    hd.core.clearFrame(f)
    hd.fx.draw(f)
    const src = hd.core.composite(f, hd.tmp, null, num(hd.light, 1))
    const x0 = Math.round(pos[0] + num(hd.dx, 0)) - b.ox * k, y0 = Math.round(pos[1] + num(hd.dy, 0)) - b.oy * k, W = L.w, H = L.h
    for (let j = 0; j < b.H; j++) for (let i = 0; i < b.W; i++) {
      const s = (j * b.W + i) * 4, a = src[s + 3]
      if (!a) continue
      for (let dy = 0; dy < k; dy++) {
        const Y = y0 + j * k + dy
        if (Y < 0 || Y >= H) continue
        for (let dx = 0; dx < k; dx++) {
          const X = x0 + i * k + dx
          if (X < 0 || X >= W) continue
          const d = (Y * W + X) * 4
          if (a === 255 || !out[d + 3]) { out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; out[d + 3] = a }
          else { const t = a / 255; out[d] = src[s] * t + out[d] * (1 - t); out[d + 1] = src[s + 1] * t + out[d + 1] * (1 - t); out[d + 2] = src[s + 2] * t + out[d + 2] * (1 - t); out[d + 3] = Math.max(a, out[d + 3]) }
        }
      }
    }
  }

  // Phaser: слой поверх сцены в её пиксельной сетке (ретро — сетка стиля, иначе около 240 строк), один на сцену.
  const sceneLayers = new WeakMap()
  function phaserLayer(scene, o) {
    o = o || {}
    if (sceneLayers.has(scene)) return sceneLayers.get(scene)
    const style = styleOf(o), sh = scene.scale.height, sw = scene.scale.width
    const k = Math.max(1, Math.round(num(o.pixel, RETRO[style] && G.retro ? Math.ceil(sh / G.retro.spec(style).screen.h - 0.01) : Math.round(sh / 240))))
    const L = makeLayer(Math.ceil(sw / k), Math.ceil(sh / k), o)
    L.k = k
    const key = 'golem:vfx:' + Math.random().toString(36).slice(2)
    const tex = scene.textures.createCanvas(key, L.w, L.h)
    try { const P = root.Phaser; if (tex.setFilter && P && P.Textures) tex.setFilter(P.Textures.FilterMode.NEAREST) } catch (_) {}
    const image = scene.add.image(0, 0, key).setOrigin(0, 0).setScrollFactor(0).setScale(k).setDepth(num(o.depth, 1000))
    const ctx = tex.getContext(), img = ctx.createImageData(L.w, L.h)
    const cam = scene.cameras.main
    L.toLayer = (x, y) => [(x - cam.scrollX) / k, (y - cam.scrollY) / k]
    L.image = image
    const tick = (time, delta) => {
      L.update(num(delta, 16) / 1000)
      if (!L.list.length && !L.dirty) return
      img.data.set(L.render())
      ctx.putImageData(img, 0, 0)
      tex.refresh()
    }
    scene.events.on('update', tick)
    scene.events.once('shutdown', () => { scene.events.off('update', tick); L.clear(); sceneLayers.delete(scene); if (lastLayer === L) lastLayer = null; try { scene.textures.remove(key) } catch (_) {} })
    sceneLayers.set(scene, L)
    return L
  }
  // Холст поверх окна (3D и любые игры): точки мира через камеру three (at: Vector3, follow: Object3D), иначе x, y в CSS px.
  let overlayL = null
  function overlayLayer(o) {
    o = o || {}
    if (overlayL) { if (o.camera) overlayL.camera = o.camera; return overlayL }
    const k = Math.max(1, Math.round(num(o.pixel, (root.innerHeight || 720) / 240)))
    const c = doc.createElement('canvas')
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', pointerEvents: 'none', imageRendering: 'pixelated', zIndex: String(num(o.z, 50)) })
    ;(doc.body || doc.documentElement).appendChild(c)
    const L = makeLayer(Math.ceil((root.innerWidth || 1280) / k), Math.ceil((root.innerHeight || 720) / k), o)
    L.k = k; L.camera = o.camera || null; L.element = c
    let ctx = null, img = null
    const fit = () => { L.w = Math.ceil((root.innerWidth || 1280) / k); L.h = Math.ceil((root.innerHeight || 720) / k); c.width = L.w; c.height = L.h; ctx = c.getContext('2d'); img = ctx.createImageData(L.w, L.h) }
    fit()
    if (root.addEventListener) root.addEventListener('resize', fit)
    L.toLayer = (x, y) => [x / k, y / k]
    const v3 = (t) => {
      if (!L.camera || !t) return null
      let v = null
      if (t.isObject3D && t.getWorldPosition) v = t.getWorldPosition(t.position.clone())
      else if (t.isVector3) v = t.clone()
      if (!v) return null
      v.project(L.camera)
      return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * L.w, (0.5 - v.y * 0.5) * L.h]
    }
    L.posOf = (t) => v3(t) || (t && typeof t.x === 'number' && !t.isVector3 && !t.isObject3D ? L.toLayer(t.x, t.y) : null)
    let raf = 0, last = 0
    const loop = (now) => {
      raf = 0
      L.update(last ? (now - last) / 1000 : 1 / 60)
      last = now
      img.data.set(L.render())
      ctx.putImageData(img, 0, 0)
      if (L.list.length) raf = root.requestAnimationFrame(loop); else last = 0
    }
    L.wake = () => { if (!raf && root.requestAnimationFrame) raf = root.requestAnimationFrame(loop) }
    overlayL = L
    return L
  }
  // Холст игры: слой w x h; каждый кадр layer.update(dt) и layer.draw(ctx, x, y, k).
  function canvasLayer(o) {
    o = o || {}
    const L = makeLayer(num(o.w, 320), num(o.h, 180), o)
    let cv = null, cx = null, img = null
    L.draw = (ctx, x, y, k) => {
      const d = L.render()
      if (!doc || !ctx) return L
      if (!cv || cv.width !== L.w || cv.height !== L.h) { cv = doc.createElement('canvas'); cv.width = L.w; cv.height = L.h; cx = cv.getContext('2d'); img = cx.createImageData(L.w, L.h) }
      img.data.set(d); cx.putImageData(img, 0, 0)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(cv, num(x, 0), num(y, 0), L.w * num(k, 1), L.h * num(k, 1))
      return L
    }
    return L
  }
  let lastLayer = null

  // ---------- play ----------
  // play(id | имя, { x, y, at, follow, dir | angle, flip, palette, scale, seed, light, dx, dy, loop, layer, scene, camera }) -> ручка.
  function play(name, o) {
    o = o || {}
    const id = idOf(name)
    const hd = {
      id, x: num(o.x, 0), y: num(o.y, 0), at: o.at || null, follow: o.follow || null, dx: o.dx, dy: o.dy,
      scale: num(o.scale, 1), light: o.light, fx: null, core: null, dead: false, loop: false, stopping: false, rot: !!(o.angle || o.dir),
      get done() { return hd.dead || !!(hd.fx && hd.fx.done()) },
      set(p) {
        if (!p) return hd
        if (p.x !== undefined) hd.x = p.x
        if (p.y !== undefined) hd.y = p.y
        if (p.follow !== undefined) hd.follow = p.follow
        if (p.at !== undefined) hd.at = p.at
        const a = p.angle !== undefined ? p.angle : p.dir
        if (a !== undefined) { hd.rot = true; if (hd.fx) hd.fx.options.angle = a; else o = Object.assign({}, o, { angle: a }) }
        if (p.flip !== undefined) { if (hd.fx) hd.fx.options.flip = !!p.flip; else o = Object.assign({}, o, { flip: p.flip }) }
        return hd
      },
      stop() { hd.stopping = true; if (hd.fx) hd.fx.stop(); return hd },
      kill() { hd.dead = true },
    }
    if (!id) { warn('play', new Error('no effect «' + name + '»: the name is category/effect (fire/fireball) or ' + Object.keys(ALIAS).join(' '))); hd.dead = true; hd.ready = Promise.resolve(hd); return hd }
    let L = o.layer || null
    try {
      if (!L && o.scene) L = phaserLayer(o.scene, o)
      if (!L && o.camera) L = overlayLayer(o)
      if (!L) L = lastLayer || (doc && doc.body ? overlayLayer(o) : null)
    } catch (e) { warn('layer', e) }
    if (!L) { hd.dead = true; hd.ready = Promise.resolve(hd); return hd }
    if (!L.add(hd)) { hd.ready = Promise.resolve(hd); return hd }
    hd.ready = Promise.all([loadCore(), loadFx(id)]).then(([core, mod]) => {
      if (hd.dead) return hd
      const style = L.style || styleOf(o)
      const opts = Object.assign({ seed: num(o.seed, Math.floor(Math.random() * 1e6)), flip: !!o.flip, angle: num(o.angle, num(o.dir, 0)) }, o.light !== undefined ? { light: o.light } : {}, paletteOptions(mod.meta, o.palette === undefined ? 'style' : o.palette, style))
      hd.core = core
      hd.fx = core.createFx(mod, opts)
      hd.loop = !!(mod.meta && mod.meta.loop) || !!o.loop
      frameOf(hd, core)
      if (hd.stopping) hd.fx.stop()
      if (L.wake) L.wake()
      return hd
    }).catch((e) => { warn(id, e); hd.dead = true; return hd })
    return hd
  }

  // ---------- рисование кодом: Golem.px ----------
  // draw(w, h, fn(p, k), { style }) -> холст (без document: { width, height, data }). p: Painter pixelfx на кадре w x h,
  // k: { core, w, h, ramp(hex, n) рампа стиля числами, hex(c), rng(seed) }. Палитра стиля: одна с эффектами и сервером.
  function pxRamp(hex, n, style) {
    n = Math.max(2, num(n, 6))
    if (RETRO[style] && G.retro && G.retro.ramp) return G.retro.ramp(style, hex, n)
    const mix = (G.looks && G.looks.mix) || ((a) => a)
    return Array.from({ length: n }, (_, i) => { const t = -0.72 + (1.32 * i) / (n - 1); return t < 0 ? mix(hex, '#120a1c', -t) : mix(hex, '#fff8e2', t) })
  }
  let pxCore = null
  const px = {
    load() { return loadCore().then((c) => { pxCore = c; return px }) },
    get ready() { return !!pxCore },
    ramp: (hex, n, o) => pxRamp(hex, n, styleOf(o)),
    draw(w, h, fn, o) {
      if (!pxCore) throw new Error('Golem.px: await Golem.px.load() first')
      const core = pxCore, style = styleOf(o), W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h))
      const frame = core.createFrame(W, H), p = core.painterFor(frame)
      const k = { core, w: W, h: H, style, hex: core.hex, rng: (seed) => core.rng(seed), ramp: (hex, n) => pxRamp(hex, n, style).map(core.hex) }
      fn(p, k)
      const data = core.composite(frame, new Uint8ClampedArray(W * H * 4), null, 1)
      lockFrame(style, data)
      if (!doc || !doc.createElement) return { width: W, height: H, data }
      const c = doc.createElement('canvas')
      c.width = W; c.height = H
      const x = c.getContext('2d'), img = x.createImageData(W, H)
      img.data.set(data); x.putImageData(img, 0, 0)
      return c
    },
    texture(scene, key, w, h, fn, o) {
      if (scene.textures.exists(key)) return key
      scene.textures.addCanvas(key, px.draw(w, h, fn, o))
      try { const P = root.Phaser, t = scene.textures.get(key); if (t.setFilter && P && P.Textures) t.setFilter(P.Textures.FilterMode.NEAREST) } catch (_) {}
      return key
    },
    three(THREE, w, h, fn, o) {
      const t = new THREE.CanvasTexture(px.draw(w, h, fn, o))
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false
      t.colorSpace = THREE.SRGBColorSpace
      return t
    },
  }

  G.vfx = {
    play, layer: canvasLayer, phaser: phaserLayer, overlay: overlayLayer,
    catalog: CATALOG, alias: ALIAS, idOf,
    load: (name) => { const id = idOf(name); return id ? Promise.all([loadCore(), loadFx(id)]).then(() => id) : Promise.reject(new Error('no effect ' + name)) },
    notice: 'pixelfx (MIT): Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez; lib/pixelfx@1/LICENSE, NOTICE.md',
    _: { paletteOptions, lockFrame, makeLayer, get base() { return BASE } },
  }
  G.px = px
})(typeof window !== 'undefined' ? window : this)
