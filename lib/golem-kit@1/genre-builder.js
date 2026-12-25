/*
 * genre-builder.js: движок жанра «стройка и управление» (симулятор, тайкун, градострой) для бесплатных игр Golem
 * (Дима 26.11.2026: бесплатная игра стартует с готовой основы жанра, агент пишет тему, а не игру с нуля).
 *
 *   3D: <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   2D (theme.view: '2d'): golem-kit.js, /lib/phaser@4.2.1/phaser.min.js, look2d.js, vfx.js (ретро: look-retro.js)
 *   import { builder } from '/lib/golem-kit@1/genre-builder.js'
 *   builder({ theme: { title, lang, view, camera, style, setting, map, resources, buildings, events, goals, texts, music, sounds } })
 *
 * Тема (данные агента) проверяется genre-builder-theme.js, игра genre-builder-sim.js (без DOM, M.balance.meter из
 * mech.js), экран genre-builder-hud.js, бот genre-builder-bot.js, ввод, отклик, меню, музыка, точки проверки и
 * Golem.test.autoplay общие у обоих видов: genre-builder-core.js. Вид: 3D здесь (look3d, genre-builder-view.js и
 * genre-builder-models.js), 2D genre-builder-2d.js (Phaser, look2d, genre-builder-view2d.js). Механика одна, меняется
 * только картинка (Дима 26.11: 2D-вид стройки вместо подмены выбора графики).
 *
 * look3d и вид 3D грузятся здесь только там, где есть three: importmap игры или «Играть.html» (модули там уже в
 * странице). Без three 3D-тема идёт 2D-видом с замечанием, игра не падает.
 *
 * Свой код игры (genre-builder-hooks.js, общий порядок всех движков жанров): const game = builder({ theme }),
 * game.on(name, fn), game.every(fn), game.state(), game.add(obj, { x, z }), game.act.*, game.hud.line(id, text).
 * Всё есть сразу после builder(); в 2D сцена строится после загрузки (game.ready), строки и свои предметы ждут её.
 *
 * Управление по образцу Kenney Starter Kit City Builder (MIT, (c) 2025 Kenney, полный текст в конце файла).
 */
import './mech.js'
import { normalizeTheme } from './genre-builder-theme.js'
import { createSim } from './genre-builder-sim.js'
import { makeHud } from './genre-builder-hud.js'
import { makeHooks } from './genre-builder-hooks.js'
import { startCore } from './genre-builder-core.js'
import { start2d } from './genre-builder-2d.js'

// Есть ли three: importmap игры с "three" или собранная «Играть.html» (там importmap убран, модули в странице).
function threeHere() {
  try {
    const d = globalThis.document
    if (!d) return false
    if (globalThis.__golemPlayFiles) return true
    for (const s of d.querySelectorAll('script[type="importmap"]')) if (/"three"/.test(s.textContent || '')) return true
  } catch (_) {}
  return false
}
let K3 = null
if (threeHere()) {
  try {
    const [a, b, c] = await Promise.all([import('./look3d.js'), import('./genre-builder-view.js'), import('./look3d-real-stage.js')])
    K3 = { look3d: a.look3d, makeView: b.makeView, real: c }
  } catch (e) { console.warn('[builder] 3D view did not load, 2D view used', e) }
}

export function builder(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('builder: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Выключатели графики Phaser 4 (look2d-*.js): light, post (эффекты), noise (шум), sprites (листы с 3D-моделей).
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object') for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k] }
  if (T.view === '3d' && !K3) { T.view = '2d'; warnings.push('view: 3d needs the three importmap in index.html, 2d used') }
  if (warnings.length) console.warn('[builder] theme: ' + warnings.join('; '))
  // Выключатель темы reveal: false (проявление мира кругом на старте, look3d-world.js); start3d видит только T.
  { const r = opts && opts.theme !== undefined ? opts.theme : opts; if (r && (r.reveal === false || (r.look && r.look.reveal === false))) T.reveal = false }
  T.menu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const sim = createSim(T, G.mech, { seed: 1 })
  // Мост своего кода к виду и экрану: в 2D они появляются после загрузки, строки экрана до того копятся.
  const io = { lines: new Map() }
  const hooks = makeHooks(sim, T, {
    say: (t) => io.say && io.say(t),
    line: (id, t) => { if (io.line) io.line(id, t); else if (t) io.lines.set(id, t); else io.lines.delete(id) },
    model: (parts) => (io.model ? io.model(parts) : { parts }),
    pix: (px) => (io.pix ? io.pix(px) : { px }),
    put: (o, p) => io.put && io.put(o, p),
    drop: (o) => io.drop && io.drop(o),
  })
  const g = hooks.game
  const api = { theme: T, warnings, sim, results: [], on: g.on, every: g.every, state: g.state, add: g.add, act: g.act, hud: { line: g.hud.line } }
  globalThis.__builder = api
  if (T.view === '2d') api.ready = start2d({ G, T, warnings, sim, hooks, io, api }).then(() => api)
  else { start3d({ G, T, warnings, sim, hooks, io, api }); api.ready = Promise.resolve(api) }
  return api
}

// ---------- 3D: look3d, вид genre-builder-view.js, отклик картинкой ----------
function start3d({ G, T, warnings, sim, hooks, io, api }) {
  // Свой цвет земли и неба темы (красный Марс): палитра сеттинга подменяется только на время сборки вида.
  const S0 = (T.map.ground || T.map.sky) && G.looks.settings ? G.looks.settings[T.setting] : null, keep = S0 && { ...S0 }, mx = G.looks.mix
  if (S0 && T.map.ground) Object.assign(S0, { ground: T.map.ground, rock: mx(T.map.ground, '#4a3a3a', 0.35), path: mx(T.map.ground, '#f0d8c0', 0.35) })
  if (S0 && T.map.sky) Object.assign(S0, { sky: T.map.sky, horizon: mx(T.map.sky, S0.ground, 0.55) })
  let L
  try { L = K3.look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: T.reveal !== false, fov: 40, grass: false }) } finally { if (S0) Object.assign(S0, keep) }
  const J = L.juice, SND = G.sound, PL = L.palette
  // Реализм (style: 'real', look3d-real-stage.js): до вида; день по умолчанию (поле time), туман реже (камера высоко).
  // Земля участка газоном (в городе сверху между домами трава, асфальт только на дорогах), а не плиткой асфальта.
  const RL = K3.real.realStage(L, T, { far: 3.4, ...(T.era === 'now' ? { ground: 'dirt' } : {}) })
  // Палитра реализма своя (серая): цвет газона темы или летняя трава, не ярче, чем выгорает под солнцем реализма.
  if (RL && T.era === 'now' && L.ground && RL.surface) { const c = new L.THREE.Color(T.map.ground || '#5f7a45'), h = {}; c.getHSL(h); c.setHSL(h.h, Math.min(h.s, 0.38), Math.min(Math.max(h.l, 0.38), 0.44)); L.ground.material = RL.surface('dirt', '#' + c.getHexString()); L.ground.receiveShadow = true }
  const view = K3.makeView(L, T, sim)
  if (RL) { K3.real.realDress(L, L.scene, { top: true, maps: true }); api.L = L; api.real = RL }
  // Кнопки меню построек и скорости зовут ядро (оно запускается ниже, экран нужен ему готовым).
  const ctl = {}
  const hud = makeHud(T, L, G.mech, { tool: (i) => ctl.tool && ctl.tool(i), speed: () => ctl.speed && ctl.speed() })
  const top = (b) => view.top(b)
  const hallOf = () => sim.S.b.find((b) => b.def.role === 'hall')
  function feel(e, x) {
    view.life.on(e) // жизнь на улицах: кровь, тела, толпа (genre-builder-life.js)
    switch (e.type) {
      case 'placed': L.fx.dust(view.at3(e.b.x + e.b.def.size / 2, e.b.z + e.b.def.size / 2, 0.2)); break
      case 'built': if (e.b.def.role !== 'road') L.fx.burst(top(e.b), { colors: [PL.gold, '#ffffff', PL.accent], count: 12, speed: 3, up: 3, life: 0.7, shape: 'star', gravity: -4 }); break
      case 'income': L.fx.text(top(e.b), x.text, { color: x.money ? PL.gold : '#a8ffb0', size: 20, life: 1, lift: 0.4 }); break
      case 'grow': L.fx.text(top(x.b), x.text, { color: '#ffffff', size: 18, life: 0.8, lift: 0.2 }); break
      case 'demolished': L.fx.dust(view.at3(e.b.x + 0.5, e.b.z + 0.5, 0.3)); L.fx.burst(view.at3(e.b.x + e.b.def.size / 2, e.b.z + e.b.def.size / 2, 0.6), { colors: [PL.wood || '#8a6a4a', '#d8d2c4'], count: 14, speed: 4, up: 3, life: 0.6, gravity: -9 }); break
      case 'repaired': L.fx.ring(top(e.b), { color: '#8dff9a', size: 2, life: 0.4 }); if (x.text) L.fx.text(top(e.b), x.text, { color: '#8dff9a', size: 20 }); break
      case 'orderDone': case 'influx': J.gain(top(hallOf()), x.n, { text: x.text }); break
      case 'warn': view.mark(e.s); break
      case 'strike': view.strike(e.s, e.b, false); L.fx.shake(0.25, 0.3); break
      case 'shield': view.strike(e.s, e.b, true); L.fx.text(top(e.b), x.text, { color: PL.accent, size: 22 }); break
      case 'damaged': L.fx.text(top(e.b), x.text, { color: PL.danger, size: 22 }); J.hurt(0.4, { sound: false }); break
      case 'shot': { const o = view.foeOf(e.f), b = e.b, u = view.life.shooter(b, e.f); if (o) J.shot(view.shot, { from: u ? view.at3(u.x, u.z, 0.8) : view.at3(b.x + b.def.size / 2, b.z + b.def.size / 2, 2.2), to: [o.position.x, 0.9, o.position.z], sound: x.sound }); break }
      case 'foeDown': { const o = view.foeOf(e.f); if (o) J.kill(o, { from: view.at3(e.b.x + 0.5, e.b.z + 0.5, 1), remove: true, mark: false }); break }
      case 'foeHit': L.fx.dust(view.at3(e.f.x, e.f.z, 0.3)); break
      case 'goal': J.beam(top(hallOf()), { color: PL.gold, h: 7, r: 0.6, life: 1.2 }); L.fx.confetti(top(hallOf()), { sound: false }); break
      case 'won': L.fx.confetti(top(hallOf())); view.cam.center(); view.cam.zoomBy(1.15); break
    }
  }
  // Свои предметы (game.add): детали L.model, пиксели картинкой стоя (спрайт к камере), объект three как есть.
  function pix(px) {
    const THREE = L.THREE, c = document.createElement('canvas')
    c.width = px.w; c.height = px.h
    const x = c.getContext('2d')
    px.rows.forEach((r, y) => { for (let i = 0; i < px.w; i++) if (r[i] !== '.') { x.fillStyle = px.pal[r[i]]; x.fillRect(i, y, 1, 1) } })
    const t = new THREE.CanvasTexture(c)
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.5 }))
    const h = 1.6 * Math.max(0.6, px.h / 16)
    s.scale.set((h * px.w) / px.h, h, 1); s.center.set(0.5, 0)
    return s
  }
  Object.assign(io, { say: (t) => { hud.banner(t, '', false, 2.4); SND.play('open', { vol: 0.5 }) }, model: (parts) => L.model(parts), pix, put: (o, p) => view.put(o, p), drop: (o) => view.drop(o) })
  const drawLine = hud.line
  io.line = (id, t) => drawLine(id, t)
  for (const [id, t] of io.lines) drawLine(id, t)
  io.lines.clear()
  hud.line = hooks.game.hud.line
  api.L = L // главное меню облетает поле (genre-builder-core.js)
  const V = Object.assign({}, view, {
    // Реализм: сетка без инструмента почти не видна (не режет газон в клетку).
    canvas: L.renderer.domElement, tool: (t) => { view.grid.material.opacity = t === -1 ? (RL ? 0.03 : 0.1) : 0.28 }, feel, draw: () => L.render(),
  })
  Object.assign(ctl, startCore({ G, T, warnings, sim, hooks, hud, V, api }))
  // Миниатюры построек для меню и прогрев шейдеров под меню: первый кадр игры без заминки.
  try { hud.setThumbs(view.thumbs(96)) } catch (_) {}
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  Object.assign(api, { L, view, life: view.life })
  return api
}

export default builder

/*
 * Приёмы управления, сетки и камеры перенесены из Kenney Starter Kit City Builder
 * (https://github.com/KenneyNL/Starter-Kit-City-Builder), лицензия MIT:
 *
 * Copyright (c) 2025 Kenney
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
 * TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
