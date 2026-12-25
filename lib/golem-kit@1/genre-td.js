/*
 * genre-td.js: движок жанра «защита башнями» (tower defense) для бесплатных игр Golem (Дима 28.11.2026: просьбы
 * «tower defense», «защита башнями», «ставь башни и отбивай волны» уходили мимо движков или в оборону толпы).
 *
 *   3D (view: '3d'): <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   2D (view: '2d', графика 2D в настройках): только golem-kit.js, рисует canvas 2D
 *   import { td } from '/lib/golem-kit@1/genre-td.js'
 *   td({ theme: { title, lang, view, camera, style, setting, map, base, gold, lives, waves, endless, perfect, enemies, boss, towers, texts, music, sounds, balance } })
 *
 * Тема проверяется genre-td-theme.js, карта genre-td-map.js, волны genre-td-waves.js, бой genre-td-sim.js (без DOM,
 * одна симуляция на оба вида), бот genre-td-bot.js, экран genre-td-hud.js, ввод, меню и проверка ботом
 * genre-td-core.js, свой код genre-td-extend.js. Вид: 3D genre-td-view3d.js (look3d, бестиарий; башни old и деревья —
 * модели Kenney golem-td@1 через look3d-td-lib.js, земля и дорога genre-td-ground3d.js), 2D genre-td-view2d.js.
 * Без three (нет importmap) 3D-тема идёт 2D-видом с замечанием, игра не падает.
 *
 * Свой код игры: const game = td({ theme }); game.on(name, fn), game.every(fn), game.state(), game.act.*, game.hud.line(id, text).
 */
import { normalizeTheme } from './genre-td-theme.js'
import { createSim } from './genre-td-sim.js'
import { makeHud } from './genre-td-hud.js'
import { makeExtend } from './genre-td-extend.js'
import { startCore } from './genre-td-core.js'
import { makeView2d } from './genre-td-view2d.js'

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
    const [a, b, c, d] = await Promise.all([import('./look3d.js'), import('./genre-td-view3d.js'), import('./look3d-td-lib.js'), import('./genre-td-real.js')])
    K3 = { look3d: a.look3d, makeView3d: b.makeView3d, lib: null, realStage: d.tdRealStage, realDress: d.tdRealDress }
    // Модели башен и деревьев Kenney (golem-td@1): нет папки — null, башни из деталей.
    K3.lib = await c.loadTdLib().catch(() => null)
  } catch (e) { console.warn('[td] 3D view did not load, 2D view used', e) }
}

export function td(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('td: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  if (T.view === '3d' && !K3) { T.view = '2d'; warnings.push('view: 3d needs the three importmap in index.html, 2d used') }
  if (warnings.length) console.warn('[td] theme: ' + warnings.join('; '))
  T.menu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const sim = createSim(T, { seed: 1 })
  const io = { lines: new Map() }
  const hooks = makeExtend(sim, T, {
    say: (t) => io.say && io.say(t),
    line: (id, t) => { if (io.line) io.line(id, t); else if (t) io.lines.set(id, t); else io.lines.delete(id) },
  })
  const g = hooks.game
  const api = { theme: T, warnings, sim, results: [], on: g.on, every: g.every, state: g.state, act: g.act, hud: { line: g.hud.line } }
  globalThis.__td = api
  let V, L = null
  if (T.view === '3d') {
    // Свой цвет земли темы: палитра сеттинга подменяется только на время сборки сцены.
    const S0 = T.map.ground && G.looks.settings ? G.looks.settings[T.setting] : null, keep = S0 && { ...S0 }
    if (S0) Object.assign(S0, { ground: T.map.ground })
    try { L = K3.look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), fov: 40, hills: false, grass: !((r) => r && (r.grass === false || (r.look && r.look.grass === false)))(opts && opts.theme !== undefined ? opts.theme : opts) }) } finally { if (S0) Object.assign(S0, keep) }
    // Реализм (style: 'real', genre-td-real.js): до сборки поля, чтобы склейки взяли его поверхности.
    const RL = K3.realStage(L, T)
    V = K3.makeView3d(L, T, sim, K3.lib)
    if (RL) K3.realDress(L, T)
    api.L = L; api.real = RL
  } else V = makeView2d(G, T, sim)
  const ctl = {}
  const hud = makeHud(T, V.palette || {}, {
    build: (k) => ctl.build && ctl.build(k), upgrade: () => ctl.upgrade && ctl.upgrade(), sell: () => ctl.sell && ctl.sell(), target: () => ctl.target && ctl.target(),
    close: () => ctl.close && ctl.close(), early: () => ctl.early && ctl.early(), speed: () => ctl.speed && ctl.speed(), hover: (k) => ctl.hover && ctl.hover(k),
  })
  io.say = (t) => { hud.banner(t, '', false, 2.4); G.sound.play('open', { vol: 0.5 }) }
  io.line = (id, t) => hud.line(id, t)
  for (const [id, t] of io.lines) hud.line(id, t)
  io.lines.clear()
  hud.show(false)
  Object.assign(ctl, startCore({ G, T, warnings, sim, hooks, hud, V, api }))
  if (L) { try { L.renderer.compile(L.scene, L.camera) } catch (_) {} }
  Object.assign(api, { L, view: V })
  api.ready = Promise.resolve(api)
  return api
}

export default td
