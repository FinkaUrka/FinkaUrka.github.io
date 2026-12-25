/*
 * open.js: the open kit, for games of your own code (no genre engine) and for screens without a scene.
 * Tag after look2d.js: <script src="/lib/golem-kit@1/open.js"></script>. Pictures, people, places, counters and menus by words.
 *   Golem.flow({ title, tagline, actions: { move: 'x', jump: 'Прыжок' }, game: Golem.phaser({ scene: Play }) })
 *   in create(): const L = Golem.look2d(this); L.stage('кухня'); L.cast(x, y, 'рыжий кот'); L.thing(x, y, 'рыба'); L.portrait(...)
 *   Golem.hud({...}), Golem.icon('рыба'), Golem.ui({...}), Golem.toast('...').
 * The parts are modules (open-main.js). They load before DOMContentLoaded, so a Phaser scene always has them; a call from the
 * first line of the game script gets a working object too and the picture comes a moment later.
 */
;(function (root) {
  'use strict'
  const G = root.Golem, doc = root.document
  if (!G || G.open) return
  const warn = (where, e) => { try { console.warn('[golem-kit] open ' + where, e) } catch (_) {} }
  let parts = null, ok
  const ready = new Promise((r) => { ok = r })
  G.open = { ready, get parts() { return parts }, take(p) { if (parts) return; parts = p; ok(p) } }
  const src = (() => { try { const me = doc.currentScript; return me && /open\.js(?=[?#]|$)/.test(me.src || '') ? me.src.replace(/open\.js(?=[?#]|$)/, 'open-main.js') : '' } catch (_) { return '' } })()
  try {
    const me = doc.currentScript
    if (src && doc.readyState === 'loading' && me && !me.async && !me.defer) doc.write('<script type="module" src="' + src + '"><\/script>')
    else if (src) { const s = doc.createElement('script'); s.type = 'module'; s.src = src; (doc.head || doc.documentElement).appendChild(s) }
  } catch (e) { warn('open-main.js', e) }

  // Safari before 16 has no rounded rectangles on a canvas.
  const C2 = root.CanvasRenderingContext2D && root.CanvasRenderingContext2D.prototype
  if (C2 && !C2.roundRect) C2.roundRect = function (x, y, w, h, r) { r = Math.max(0, Math.min(+(Array.isArray(r) ? r[0] : r) || 0, w / 2, h / 2)); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath() }

  // ---------- calls that work before the modules ----------
  // A stand-in for a value that comes a moment later: calls and assignments on it wait for the real one, at any depth, so
  // ui.text('0').set('1'), button.disabled = true and await ui.modal() work from the first line. own: { name: (stand-in) => what to answer instead }.
  function ghost(from, fn, name, own) {
    let real, has = false
    const got = from.then((v) => { real = fn(v); has = true; return real })
    return new Proxy(function () {}, {
      get(_, k) {
        if (has) { const v = real == null ? undefined : real[k]; return typeof v === 'function' ? v.bind(real) : v }
        if (k === 'then') return (a, b) => got.then(a, b)
        if (typeof k === 'symbol') return undefined
        const g = ghost(got, (v) => (v != null && typeof v[k] === 'function' ? v[k].bind(v) : v == null ? undefined : v[k]), name + '.' + k)
        return own && own[k] ? own[k](g) : g
      },
      set(_, k, v) { if (has) real[k] = v; else got.then((r) => { r[k] = v }); return true },
      apply(_, me, args) {
        const call = (f) => { if (typeof f !== 'function') throw new TypeError(name + ' is not a function'); return f.apply(null, args) }
        return has ? call(real) : ghost(got, call, name + '()')
      },
    })
  }
  const later = (make, name, own) => (parts ? make(parts) : ghost(ready, make, name, own))
  G.icon = (word, o) => {
    if (parts) return parts.icon(word, o)
    const c = doc.createElement('canvas'), s = (o && o.size) || 64
    c.width = c.height = s * 2; c.style.width = c.style.height = s + 'px'
    c.ready = ready.then((p) => p.icon(word, { size: s }).ready).then((i) => { c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c })
    return c
  }
  G.hud = (spec) => later((p) => p.makeHud(spec), 'hud')
  G.ui = (o) => later((p) => p.makeUi(o), 'ui', {
    icon: () => (w, size) => G.icon(w, { size: size || 64 }), // a real canvas at once: it is given to drawImage
    cards: (make) => (list, q) => { const all = make(list, q); return list.map((_, i) => ghost(all, (a) => a[i], 'card')) }, // a real list: length, forEach, [0]
  })
  G.toast = (text, ms) => { ready.then((p) => p.toast(text, ms)) }

  // ---------- L of a scene ----------
  if (G.look2d) {
    const base = G.look2d
    const look2d = function (scene, opts) {
      const L = base(scene, opts)
      if (L.cast) return L
      if (parts) { try { parts.attach(scene, L) } catch (e) { warn('attach', e) } } else warn('look2d', 'the scene started before the open kit came: start Phaser from the script of the page, not from an async call')
      return L
    }
    Object.getOwnPropertyNames(base).forEach((k) => { if (!['length', 'name', 'prototype', 'arguments', 'caller'].includes(k)) { try { Object.defineProperty(look2d, k, Object.getOwnPropertyDescriptor(base, k)) } catch (_) {} } })
    G.look2d = look2d
  }

  // ---------- the Phaser game as one object ----------
  const SHORT = 720 // the short side of the world; the long one follows the screen, so there are no bars
  function worldSize(o) {
    const W = root.innerWidth || 1280, H = root.innerHeight || 720, a = W / H, k = o.unit || SHORT
    if (o.width && o.height) return [o.width, o.height]
    if (a >= 1) return [Math.round(k * Math.min(2.3, a)), k]
    return [k, Math.round(k * Math.min(2.3, 1 / a))]
  }
  /**
   * Golem.phaser({ scene, width, height, gravity }): the game is made at once, its first frame is the backdrop of the title screen.
   * Give it to Golem.flow({ game }): start restarts the scene, pause and menu stop it. Read the size from this.scale.
   */
  G.phaser = (o) => {
    o = o || {}
    const first = [].concat(o.scene)[0], h = { game: null, key: null, playing: false, _scene: first }
    const boot = () => {
      const [w, hh] = worldSize(o), P = root.Phaser
      h.game = new P.Game(Object.assign({ type: P.AUTO, parent: doc.body, backgroundColor: '#1b1630', scale: { mode: P.Scale.FIT, autoCenter: P.Scale.CENTER_BOTH, width: w, height: hh }, physics: { default: 'arcade', arcade: { gravity: { y: o.gravity || 0 } } } }, o.config, { scene: o.scene }))
      h.game.events.once('ready', () => {
        const sc = h.game.scene.scenes[0]
        if (!sc) return
        h.key = sc.scene.key
        const still = () => { if (!h.playing) setTimeout(() => { if (!h.playing) h.game.scene.pause(h.key) }, 700) }
        if (sc.sys.settings.status >= 5) still(); else sc.events.once('create', still)
      })
      if (!o.width) root.addEventListener('resize', () => { if (!h.game) return; const [a, b] = worldSize(o), s = h.game.scale; if (Math.abs(a / b - s.width / s.height) > 0.02) { s.setGameSize(a, b); if (!h.playing && h.key) h.game.scene.getScene(h.key).scene.restart() } })
    }
    ready.then(() => { const run = () => { try { boot() } catch (e) { setTimeout(() => { throw e }) } }; if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', run); else run() })
    h.start = () => ready.then((p) => { h.playing = true; p.hudClear(); p.hudPlaying(true); const go = () => { const s = h.game && h.key && h.game.scene.getScene(h.key); if (!s) return setTimeout(go, 40); h.game.scene.scenes.forEach((x) => { if (x !== s && x.sys.isActive()) x.scene.stop() }); s.scene.restart() }; go() })
    h.pause = () => { if (h.game && h.key) h.game.scene.scenes.forEach((x) => { if (x.sys.isActive()) x.scene.pause() }) }
    h.resume = () => { if (h.game && h.key) h.game.scene.scenes.forEach((x) => { if (x.sys.isPaused()) x.scene.resume() }) }
    h.menu = () => { h.playing = false; if (parts) parts.hudPlaying(false) }
    Object.defineProperty(h, 'scene', { get: () => (h.game && h.key ? h.game.scene.getScene(h.key) : null) })
    return h
  }

  // ---------- flow: one `actions` field makes the captions and the touch buttons ----------
  const WORDS = {
    ru: { x: 'идти', y: 'вверх и вниз', xy: 'идти', arrows: 'Стрелки или A и D', arrowsY: 'Стрелки или W и S', arrowsXY: 'Стрелки или WASD', space: 'Пробел', tap: 'Тапай или кликай', drag: 'Тяни пальцем или мышью', stick: 'Джойстик слева', buttons: 'Кнопки слева', btn: 'Кнопка' }, // golem-ru-ok: words for the player, en and pt next to them
    en: { x: 'move', y: 'up and down', xy: 'move', arrows: 'Arrows or A and D', arrowsY: 'Arrows or W and S', arrowsXY: 'Arrows or WASD', space: 'Space', tap: 'Tap or click', drag: 'Drag with a finger or the mouse', stick: 'Stick on the left', buttons: 'Buttons on the left', btn: 'Button' },
    pt: { x: 'mover', y: 'subir e descer', xy: 'mover', arrows: 'Setas ou A e D', arrowsY: 'Setas ou W e S', arrowsXY: 'Setas ou WASD', space: 'Espaço', tap: 'Toque ou clique', drag: 'Arraste com o dedo ou o mouse', stick: 'Direcional à esquerda', buttons: 'Botões à esquerda', btn: 'Botão' },
  }
  const KEY = { Space: 'space', Escape: 'Esc', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Enter: 'Enter', Tab: 'Tab' }
  const keyName = (code, T) => (T[KEY[code]] || KEY[code] || String(code).replace(/^(Key|Digit|Arrow)/, ''))
  const ICON = { jump: 'jump', fire: 'fire', action: 'special', dash: 'dash', punch: 'punch', kick: 'kick', block: 'block', reload: 'reload', swap: 'swap' }
  /**
   * actions: { move: 'x' | 'y' | 'xy', jump: 'Прыжок', fire: 'Удар', action: { text, icon, key }, tap: 'Целуй в щёку', drag: 'Тяни корзину' }
   * -> { controls: [...], touch: {...} | null }. The keys are those of Golem.input, a new one comes from key.
   */
  function controlsOf(a, lang, touch) {
    const T = WORDS[String(lang || doc.documentElement.lang || 'ru').slice(0, 2)] || WORDS.en, rows = [], pads = [], map = G.input && G.input.keys ? G.input.keys() : null
    const def = { jump: 'Space', fire: 'KeyX', action: 'KeyE' }
    let stick = false
    for (const k of Object.keys(a || {})) {
      const v = a[k]
      if (!v) continue
      if (k === 'move') {
        const xy = v === true ? 'xy' : typeof v === 'string' && /^(x|y|xy)$/.test(v) ? v : (v && v.axis) || 'xy', text = (v && v.text) || T[xy]
        if (xy === 'xy') stick = true
        else (xy === 'x' ? ['left', 'right'] : ['up', 'down']).forEach((d) => pads.push({ action: d, icon: d, side: 'left' }))
        rows.push((touch ? (xy === 'xy' ? T.stick : T.buttons) : xy === 'x' ? T.arrows : xy === 'y' ? T.arrowsY : T.arrowsXY) + ': ' + text)
      } else if (k === 'tap' || k === 'drag') rows.push(T[k] + ': ' + (v.text || v))
      else {
        const text = v.text || (v === true ? k : v), key = v.key || (map && map[k] && map[k][0]) || def[k]
        if (v.key && G.input && G.input.bind) { try { G.input.bind({ [k]: v.key }) } catch (e) { warn('bind', e) } }
        pads.push({ action: k, icon: v.icon || ICON[k] || 'special', caption: text })
        rows.push((touch ? T.btn : keyName(key || k, T)) + ': ' + text)
      }
    }
    return { controls: rows, touch: stick || pads.length ? { joystick: stick, buttons: pads } : null }
  }
  G.open.controlsOf = controlsOf
  if (G.flow) {
    const flow0 = G.flow
    G.flow = (opts) => {
      const o = Object.assign({}, opts), g = o.game
      if (g && typeof g.start === 'function') for (const n of ['start', 'pause', 'resume', 'menu']) { const own = o[n]; o[n] = function () { const r = g[n].apply(g, arguments); if (typeof own === 'function') own.apply(null, arguments); return r } }
      if (o.actions) {
        const c = controlsOf(o.actions, o.lang, !!G.isTouch)
        if (!o.controls) o.controls = c.controls
        if (o.actions.tap && G.pop && G.pop.taps) G.pop.taps(true)
        if (c.touch && G.touch) { const pad = G.touch(c.touch); c.touch.buttons.forEach((b) => { if (b.caption && pad && pad.set) pad.set(b.action, { label: String(b.caption).split(' ')[0].slice(0, 9) }) }) }
      }
      // The full title screen is the default here; the screens of Golem.ui show only their backdrop under it.
      if (o.mainMenu === undefined) o.mainMenu = Object.assign({ title: o.title, tagline: o.tagline || o.subtitle, scene: g ? false : undefined }, G.looks && G.looks.last && /^(round|clean)$/.test(G.looks.last.ui) ? { layout: 'poster' } : null)
      const cover = (on) => { try { doc.body.classList.toggle('gk-menu', on) } catch (_) {} ; if (parts) parts.hudPlaying(!on); else ready.then((p) => p.hudPlaying(!on)) }
      const start = o.start, menu = o.menu
      o.start = function () { cover(false); return start && start.apply(this, arguments) }
      o.menu = function () { cover(true); return menu && menu.apply(this, arguments) }
      return flow0(o)
    }
  }
})(window)
