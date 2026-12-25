/*
 * genre-builder-2d.js: 2D-вид движка «стройка» (theme.view: '2d', Дима 26.11.2026: человек выбрал 2D и просит город,
 * часто в пиксельных стилях 8 и 16 бит, которые 3D не рисует). Механика, экран, ввод, бот и свой код те же, что у
 * 3D (genre-builder-sim.js, genre-builder-hud.js, genre-builder-core.js, genre-builder-hooks.js), картинка
 * genre-builder-view2d.js на Phaser и look2d.
 *
 *   head: golem-kit.js, /lib/phaser@4.2.1/phaser.min.js, /lib/golem-kit@1/look2d.js, /lib/golem-kit@1/vfx.js
 *   (ретро-стили 8bit 16bit 32bit: look-retro.js после look2d.js); нет тегов: грузит сам, как «три в ряд».
 *
 * Здесь: загрузка Phaser и look2d, вид look2d.use (экраны в стиле с первого меню), экран, игра Phaser во весь экран
 * (ретро: экран стиля Golem.retro.phaser, слабое устройство и бот без видеокарты: холст мельче и Canvas 2D), сцена
 * заново при повороте телефона (вид строится из игры, ничего не теряется), миниатюры построек для меню, ядро.
 */
import { makeHud } from './genre-builder-hud.js'
import { startCore } from './genre-builder-core.js'
import { makeView2d } from './genre-builder-view2d.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])

// Счётчик кадров в углу только по адресу ?gfps=1 (или #gfps=1): к/с за полсекунды и время кадра, для сравнения
// скорости «было / стало» на телефоне (задание builder-2d-perf). Без параметра ничего не делает.
export function fpsMeter(win = globalThis) {
  try {
    const loc = win.location
    if (!loc || !/[?&#]gfps=1(?![0-9])/.test(loc.search + loc.hash) || win.__gfps) return null
    const d = win.document, el = d.createElement('div')
    el.style.cssText = 'position:fixed;left:6px;top:50%;z-index:2147483600;padding:3px 7px;border-radius:6px;background:rgba(0,0,0,.72);color:#7dff8a;font:700 14px/1.25 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre'
    el.textContent = '… к/с'
    const add = () => (d.body ? d.body.appendChild(el) : setTimeout(add, 50))
    add()
    let n = 0, t0 = win.performance.now(), last = t0, worst = 0
    const tick = (now) => {
      n++; worst = Math.max(worst, now - last); last = now
      if (now - t0 >= 500) { el.textContent = Math.round((n * 1000) / (now - t0)) + ' к/с\n' + ((now - t0) / n).toFixed(1) + ' мс (макс ' + worst.toFixed(0) + ')'; n = 0; t0 = now; worst = 0 }
      win.requestAnimationFrame(tick)
    }
    win.requestAnimationFrame(tick)
    return (win.__gfps = el)
  } catch (_) { return null }
}

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('builder: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
  if (!G.vfx) await load(here('vfx.js')).catch(() => {})
}

export function start2d({ G, T, warnings, sim, hooks, io, api }) {
  fpsMeter()
  // Вид создаётся сразу: свои предметы game.add ждут сцену в нём.
  const V = makeView2d(T, sim)
  Object.assign(io, { model: V.model, pix: V.pix, put: (o, p) => V.put(o, p), drop: (o) => V.drop(o) })
  const ok = G.look2d && globalThis.Phaser && G.juice2d && G.vfx && (!RETRO.has(T.style) || G.retro)
  // Свои пиксели (постройки, налётчики) рисует Golem.px (vfx.js): его ядро грузится до сцены; не загрузилось: холст сам.
  const px = T.defs.some((d) => d.px) || !!T.foe.px
  return (ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T))
    .then(() => (px && G.px && !G.px.ready ? G.px.load().catch(() => {}) : null))
    // Деревья, постройки и машины со спрайтов с 3D (look2d-flora.js, Phaser 4); тема trees2d: false — прежние рисунки.
    .then(() => (G.flora2d && T.trees2d !== false ? G.flora2d.ready({ flora: 'top', town: true, cars: true }).catch(() => false) : null))
    .then(() => run({ G, T, warnings, sim, hooks, io, api, V }))
    .catch((e) => { console.error('[builder]', e) })
}

function run({ G, T, warnings, sim, hooks, io, api, V }) {
  const Ph = globalThis.Phaser, SND = G.sound
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  V.init(look)
  const ctl = {}
  const hud = makeHud(T, { palette: look.palette, look }, G.mech, { tool: (i) => ctl.tool && ctl.tool(i), speed: () => ctl.speed && ctl.speed() })
  io.say = (t) => { hud.banner(t, '', false, 2.4); SND.play('open', { vol: 0.5 }) }
  const drawLine = hud.line
  io.line = (id, t) => drawLine(id, t)
  for (const [id, t] of io.lines) drawLine(id, t)
  io.lines.clear()
  hud.line = hooks.game.hud.line

  // ---------- Phaser ----------
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  const retro = !!look.retro && G.retro && G.retro.phaser
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.42, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 480 : tier === 'mid' ? 640 : 720
    const short = Math.round(Math.min(top, Math.max(400, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  let scene = null, paused = false
  class Scene extends Ph.Scene {
    constructor() { super('builder') }
    create() {
      scene = this
      const L = G.look2d(this, { bg: false, air: false, tilt: true, flora: T.trees2d === false ? false : 'top' })
      V.attach(this, L)
      if (paused) this.scene.pause()
    }
  }
  const d0 = dims()
  // Программная графика (бот проверки на сервере без видеокарты): Canvas 2D, там вдвое быстрее WebGL.
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.ground, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const game = new Ph.Game(cfg)
  V.canvas = game.canvas
  // Поворот телефона и окно: экран заново, сцена строится из игры.
  let rsT = 0
  addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(refit, 220) })
  function refit() {
    const d = dims(), w0 = game.scale.width, h0 = game.scale.height
    if ((d.w > d.h) === (w0 > h0) && Math.abs(d.a - w0 / h0) < 0.12) return
    game.scale.setGameSize(d.w, d.h)
    if (scene) scene.scene.restart()
  }

  // Пауза меню останавливает и сцену Phaser (твины, частицы); после поворота сцена встаёт на паузу сама.
  V.pause = (on) => { paused = !!on; if (scene) { if (paused) scene.scene.pause(); else scene.scene.resume() } }
  Object.assign(ctl, startCore({ G, T, warnings, sim, hooks, hud, V, api }))
  try { hud.setThumbs(V.thumbs(96)) } catch (e) { console.warn('[builder] thumbs', e) }
  Object.assign(api, { view: V, phaser: game, look })
  for (const [k, get] of Object.entries({ scene: () => scene, L: () => V.L, life: () => V.life }))Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}
