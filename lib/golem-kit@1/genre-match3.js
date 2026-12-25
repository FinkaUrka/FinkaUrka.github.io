/*
 * genre-match3.js: движок жанра «три в ряд с картой уровней» для бесплатных игр Golem (Дима 26.11.2026:
 * бесплатная игра стартует с готовой основы жанра, агент пишет тему, а не игру с нуля). Просьба с прода: «три в ряд,
 * казуальная, проходить уровни, чтобы герои шли вперёд по дороге, каждый уровень поле три в ряд».
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script><script src="/lib/golem-kit@1/vfx.js"></script>
 *   import { match3 } from '/lib/golem-kit@1/genre-match3.js'
 *   match3({ theme: { title, lang, style, setting, tiles, hero, map, goals, obstacles, shapes, limit, drop, levels, texts, music, sounds } })
 *
 * Тема проверяется genre-match3-theme.js, уровни дороги genre-match3-levels.js (из темы и зерна), поле
 * genre-match3-board.js (без DOM), вид genre-match3-view.js и картинки genre-match3-art.js (Phaser, look2d,
 * juice2d, vfx), экран genre-match3-hud.js, бот genre-match3-bot.js. Здесь: загрузка Phaser и look2d, если их тегов
 * нет; ввод (перетаскивание, два касания, клавиши), ход игры (карта, реплика героя, уровень, итог со звёздами, шаги
 * героя к следующему узлу), прогресс в Golem.store, меню и музыка Golem.flow с накалом к концу ходов, звуки темы с
 * запасным синтезом, Golem.test.state, точки проверки и встроенный Golem.test.autoplay.
 *
 * Свой код игры (genre-match3-hooks.js, общий порядок всех движков жанров): const game = match3({ theme }),
 * game.ready, game.on(name, fn), game.every(fn), game.state(), game.add(obj, { x, y }), game.act.*,
 * game.hud.line(id, text). Всё есть сразу после match3(): до готовности сцены подписки ждут, строки копятся.
 *
 * Приёмы Kenney Starter Kit Match-3 (MIT, (c) 2026 Kenney, полный текст в конце файла): обмен перетаскиванием на
 * половину клетки по большей оси, нажатие и отпускание мыши, поле по центру при смене размера окна.
 */
import { normalizeTheme, fill } from './genre-match3-theme.js'
import { makeLevels } from './genre-match3-levels.js'
import { createBoard } from './genre-match3-board.js'
import { makeBot } from './genre-match3-bot.js'
import { makeView } from './genre-match3-view.js'
import { makeHud } from './genre-match3-hud.js'
import { tileCanvas, itemCanvas, heroCanvas, goalCanvas, pixCanvas } from './genre-match3-art.js'
import { makeHooks } from './genre-match3-hooks.js'

const STEP = { nature: 'step_grass', medieval: 'step_grass', fantasy: 'step_grass', desert: 'step_sand', underwater: 'step_sand', space: 'step_metal', cyberpunk: 'step_metal', retro: 'step_metal', modern: 'step_stone' }
const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['half', 'danger', 'special', 'last', 'map']

// Скрипт набора, если тега нет (запасной путь: «Играть.html» собирает только теги).
function load(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('match3: cannot load ' + src)); document.head.appendChild(s) })
}
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
  if (!G.vfx) await load(here('vfx.js')).catch(() => {})
}

export function match3(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('match3: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Выключатели графики Phaser 4 (look2d-*.js): light, post (эффекты), noise (шум), sprites (листы с 3D-моделей).
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object') for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k] }
  // Главное меню (golem-title.js): theme.menu как есть, проверяет набор.
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object' && raw.menu !== undefined) T.menu = raw.menu }
  if (warnings.length) console.warn('[match3] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  // Свой код подключается сразу (extra(match3({ theme }))), а сцена строится после загрузки: мост io заполняет run;
  // до него строки экрана копятся, действия с полем ничего не делают (поля ещё нет).
  const io = { lines: new Map() }
  const hooks = makeHooks(T, {
    board: () => (io.board ? io.board() : null), info: () => (io.info ? io.info() : { mode: 'menu', level: 0, levels: T.map.levels, progress: 0, stars: 0, busy: false }),
    busy: () => !!(io.busy && io.busy()), say: (t) => io.say && io.say(t), sync: () => io.sync && io.sync(), after: () => io.after && io.after(),
    play: (steps) => io.play && io.play(steps), put: (r) => io.put && io.put(r), drop: (r) => io.drop && io.drop(r),
    line: (id, t) => { if (io.line) io.line(id, t); else if (t) io.lines.set(id, t); else io.lines.delete(id) },
  })
  const api = { theme: T, warnings, ...hooks.game }
  globalThis.__match3 = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && G.vfx && (!RETRO.has(T.style) || G.retro)
  // Свои пиксельные рисунки темы рисует Golem.px (vfx.js): его ядро грузится до сцены; не загрузилось: холст сам.
  const pix = T.tiles.some((t) => t.px) || T.hero.px || T.drop.px
  api.ready = (ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T))
    .then(() => (pix && G.px && !G.px.ready ? G.px.load().catch(() => {}) : null))
    .then(() => run(G, T, warnings, api, hooks, io)).catch((e) => { console.error('[match3]', e) })
  return api
}

function run(G, T, warnings, api, hooks, io) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const levels = makeLevels(T), n = levels.length
  const icons = { hero: heroCanvas(T, look, 128).toDataURL(), item: itemCanvas(T, 64, look).toDataURL(), tiles: T.tiles.map((_, k) => tileCanvas(T, k, 64, look).toDataURL()), goal: {} }
  for (const k of ['ice', 'jelly', 'crate', 'score']) icons.goal[k] = goalCanvas(T, k, 64, look).toDataURL()
  const hud = makeHud(T, look, icons)
  // Строки своего кода: game.hud.line проверяет текст и рисует экраном; накопленные до готовности сцены сразу.
  const drawLine = hud.line
  io.line = (id, t) => drawLine(id, t)
  for (const [id, t] of io.lines) drawLine(id, t)
  io.lines.clear()
  hud.line = hooks.game.hud.line

  // ---------- прогресс ----------
  let h = 7
  for (const ch of T.title + T.lang + n) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'match3-' + h.toString(36)
  const fresh = () => ({ at: 0, stars: [] })
  function loadProg() {
    const v = G.store.get(KEY, null)
    if (!v || typeof v !== 'object' || !Array.isArray(v.stars)) return fresh()
    return { at: Math.max(0, Math.min(n, v.at | 0)), stars: v.stars.slice(0, n).map((s) => Math.max(0, Math.min(3, s | 0))) }
  }
  let prog = loadProg()
  const save = () => G.store.set(KEY, { at: prog.at, stars: prog.stars })
  const total = () => prog.stars.reduce((a, s) => a + (s || 0), 0)
  let pickAt = null

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const eng = { fast: false }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  let cheerAt = -9, clock = 0
  eng.cheer = (k) => { if (eng.fast || clock - cheerAt < 1.6) return; if (k >= 3 || Math.random() < 0.35) { cheerAt = clock; hud.say(T.hero.cheers[Math.floor(Math.random() * T.hero.cheers.length)]) } }
  eng.step = () => eng.sound('step', STEP[T.setting] || 'step_grass', { vol: 0.3 })

  // ---------- Phaser ----------
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  const retro = !!look.retro && G.retro && G.retro.phaser
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.42, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    // Слабое устройство и программная графика (Golem.quality low): холст мельче, кадр ровнее.
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 480 : tier === 'mid' ? 900 : 1080
    const short = Math.round(Math.min(top, Math.max(480, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  let scene = null, view = null, L = null
  let mode = 'menu', cur = 0, board = null, busy = false, gen = 0, sel = -1, cursor = -1, idle = 0, hinted = false, mapSel = 0, ending = false
  class Scene extends Ph.Scene {
    constructor() { super('m3') }
    create() { onCreate(this) }
    update(t, d) { if (view) view.update((d / 1000) * (G.time ? G.time.scale : 1)) }
  }
  const d0 = dims()
  // Программная графика (бот проверки на сервере без видеокарты): рисует Canvas 2D, он там вдвое быстрее WebGL.
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.horizon, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const game = new Ph.Game(cfg)
  function onCreate(sc) {
    scene = sc
    const low = G.quality && G.quality.tier === 'low'
    L = G.look2d(sc, { air: low ? false : T.setting === 'underwater' ? 'bubbles' : T.setting === 'space' ? false : undefined })
    eng.low = low
    view = makeView(sc, L, T, eng)
    if (mode === 'level' && board) { view.board(board); if (!ending) { busy = false; after() } } else view.map(levels, prog)
    if (paused) sc.scene.pause()
  }

  // ---------- ход игры ----------
  function showMap(o = {}) {
    gen++
    mode = 'map'; board = null; sel = cursor = -1; busy = false
    hooks.map({ at: prog.at, levels: n, stars: total() })
    hud.close(); hud.show('map')
    const at = Math.min(prog.at, n - 1)
    mapSel = at
    hud.map(T.title, fill(X.total, { n: total(), m: n * 3 }), prog.at >= n ? '' : '▶ ' + fill(X.level, { n: at + 1 }), () => intro(mapSel))
    if (view) view.map(levels, prog, { from: o.from })
    if (o.from != null && o.from !== prog.at) {
      busy = true
      const g = gen
      const go = view ? view.walk(prog.at, n) : Promise.resolve()
      go.then(() => { if (g !== gen) return; busy = false; if (prog.at >= n) done(); else intro(prog.at) })
    }
  }
  const timeText = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  function intro(i) {
    if (busy || i < 0 || i > Math.min(prog.at, n - 1)) return
    mode = 'intro'; cur = i
    const lv = levels[i]
    SND.play('open', { vol: 0.5 })
    hud.panel({
      title: fill(X.level, { n: i + 1 }), who: { img: icons.hero, name: T.hero.name, text: lv.line }, goals: lv.goals,
      text: lv.time ? X.time + ': ' + timeText(lv.time) : X.moves + ': ' + lv.moves,
      buttons: [{ text: X.play, on: () => startLevel(i) }, { text: X.map, alt: true, on: () => showMap() }],
    })
  }
  function startLevel(i, seed) {
    gen++
    hud.close()
    cur = i; mode = 'level'; busy = false; sel = -1; cursor = -1; idle = 0; hinted = false; ending = false
    board = createBoard(levels[i], { seed: seed || 1 + Math.floor(Math.random() * 1e6) })
    hud.level(levels[i]); hud.show('level')
    if (view) view.board(board)
    SND.music.intensity(0.45, 1)
    if (!eng.fast) hud.say(levels[i].line.length < 60 ? levels[i].line : T.hero.cheers[0], 2.5)
    hooks.level(i, levels[i])
  }
  let shown = null
  async function playSteps(steps) {
    const g = gen, b0 = board
    // Анимацию прервали, а поле то же (поворот телефона перезапустил сцену): события своего кода о шагах, которые
    // поле уже посчитало, всё равно приходят. Ушли с уровня: нет.
    const rest = (k) => { if (board && board === b0 && mode === 'level') for (const st of steps.slice(k)) hooks.step(st) }
    for (let k = 0; k < steps.length; k++) {
      const st = steps[k]
      if (g !== gen || !view) { rest(k); return false }
      hooks.step(st)
      if (g !== gen || !view) { rest(k + 1); return false }
      if (st.kind === 'shuffle') hud.toast(X.noMoves)
      if (st.kind === 'bonus') hud.toast(X.bonus + ' +' + st.pts, 1.2)
      await view.play(st)
      if (st.stat) shown = st.stat
    }
    shown = null
    return g === gen
  }
  const near = (a, b) => board && Math.abs((a % board.w) - (b % board.w)) + Math.abs(Math.floor(a / board.w) - Math.floor(b / board.w)) === 1
  async function tryMove(a, b) {
    if (mode !== 'level' || busy || !board || board.S.won || board.S.lost) return false
    sel = -1; idle = 0; hinted = false
    if (view) view.hint(null)
    const before = board.snapshot()
    const r = board.swap(a, b)
    if (!r.steps.length) return false
    busy = true
    shown = { score: before.score, goals: before.goals, moves: board.S.moves }
    const g = gen
    await playSteps(r.steps)
    // Действия своего кода, ждавшие конца анимации (ход в подарок), до проверки конца уровня.
    if (g === gen) { busy = false; hooks.flush(); after() }
    return r.ok
  }
  function after() {
    if (mode !== 'level' || !board || busy || ending) return
    if (board.S.won) win()
    else if (board.S.lost) fail()
  }
  // Победа и проигрыш доигрываются один раз; ушли с уровня (меню, другой уровень): дальше не идём.
  async function win() {
    ending = true; busy = true
    const b = board, i = cur, left = () => board !== b || mode !== 'level'
    hud.toast(X.cleared, 1.4)
    if (view) view.cheerBoard()
    eng.sound('win', 'fanfare', { vol: 0.8 })
    eng.cheer(9)
    await new Promise((r) => setTimeout(r, eng.fast ? 0 : 650))
    if (left()) return
    await playSteps(b.finale())
    if (left()) return
    const stars = b.S.stars || 1
    prog.stars[i] = Math.max(prog.stars[i] || 0, stars)
    if (i >= prog.at) prog.at = i + 1
    save()
    busy = false; mode = 'result'
    hooks.won({ level: i + 1, stars, score: b.S.score, final: i === n - 1 })
    for (let k = 0; k < stars; k++) setTimeout(() => eng.sound('star', 'score', { vol: 0.6, step: k }), 200 + k * 250)
    hud.panel({
      title: X.cleared, stars, who: { img: icons.hero, name: T.hero.name, text: i === n - 1 ? T.hero.win : T.hero.cheers[i % T.hero.cheers.length] },
      text: X.score + ': ' + b.S.score,
      buttons: [{ text: X.next, on: () => showMap({ from: i }) }, { text: X.replay, alt: true, on: () => startLevel(i) }],
    })
  }
  function fail() {
    ending = true; mode = 'fail'; busy = false
    hooks.lost({ level: cur + 1, why: board.level.time ? 'time' : 'moves', score: board.S.score })
    eng.sound('lose', 'loss', { vol: 0.7 })
    SND.music.intensity(0.35, 1)
    hud.panel({
      title: board.level.time ? X.outTime : X.outMoves, who: { img: icons.hero, name: T.hero.name, text: T.hero.lose }, goals: levels[cur].goals,
      buttons: [{ text: X.retry, on: () => startLevel(cur) }, { text: X.map, alt: true, on: () => showMap() }],
    })
  }
  function done() {
    mode = 'done'
    hud.show('none')
    flow.win({ title: X.win, subtitle: T.hero.win + ' ★ ' + total() + '/' + n * 3, score: total(), best: total(), sound: !T.sounds.win })
  }

  // ---------- ввод: клавиши ----------
  G.input.bind({ go: ['Enter', 'NumpadEnter', 'Space'], hint: ['KeyH'] })
  // Фишки трогают прямо на поле; на телефоне одна кнопка: подсказка хода (под кнопкой паузы).
  const pad = G.touch ? G.touch({ joystick: false, buttons: [{ action: 'hint', label: '💡', size: 44, at: { right: 10, top: 64 } }] }) : null
  function keys() {
    const I = G.input
    if (mode !== 'level' || hud.open) {
      if (I.pressed('go')) hud.primary()
      if (mode === 'map' && !busy && !hud.open) {
        const d = I.pressed('right') || I.pressed('up') ? 1 : I.pressed('left') || I.pressed('down') ? -1 : 0
        if (d) { mapSel = Math.max(0, Math.min(Math.min(prog.at, n - 1), mapSel + d)); hud.map(T.title, fill(X.total, { n: total(), m: n * 3 }), '▶ ' + fill(X.level, { n: mapSel + 1 }), () => intro(mapSel)); SND.play('tap', { vol: 0.4 }) }
      }
      return
    }
    if (!board || busy) return
    if (I.pressed('hint') && view) { idle = 0; hinted = true; view.hint(board.hint()); SND.play('tap', { vol: 0.4 }) }
    for (const [a, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
      if (!I.pressed(a)) continue
      idle = 0
      if (cursor < 0) { cursor = sel >= 0 ? sel : firstCell(); continue }
      let [x, y] = board.xy(cursor), j = -1
      for (let k = 0; k < Math.max(board.w, board.h); k++) { x += dx; y += dy; if (x < 0 || y < 0 || x >= board.w || y >= board.h) break; if (board.cells[y * board.w + x].on) { j = y * board.w + x; break } }
      if (j < 0) continue
      if (sel >= 0) { const s = sel; sel = -1; cursor = j; if (near(s, j)) tryMove(s, j) } else cursor = j
    }
    if (I.pressed('go')) { idle = 0; if (cursor < 0) cursor = firstCell(); else sel = sel === cursor ? -1 : board.movable(cursor) ? cursor : -1 }
  }
  const firstCell = () => { const c = Math.floor(board.h / 2) * board.w + Math.floor(board.w / 2); return board.cells[c].on ? c : board.cells.findIndex((q) => q.on) }

  // ---------- ввод: мышь и пальцы ----------
  const cv = game.canvas
  const toGame = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * game.scale.width) / r.width, y: ((e.clientY - r.top) * game.scale.height) / r.height } }
  const client = (i) => { if (!view || !view.layout) return null; const p = view.at(i), r = cv.getBoundingClientRect(); return { x: r.left + (p.x * r.width) / game.scale.width, y: r.top + (p.y * r.height) / game.scale.height } }
  let drag = null
  cv.addEventListener('contextmenu', (e) => e.preventDefault())
  cv.addEventListener('pointerdown', (e) => {
    if (flow.state !== 'play' || !view) return
    const p = toGame(e)
    if (mode === 'map' && !busy && !hud.open) { const i = view.nodeAt(p.x, p.y); if (i >= 0) intro(i); return }
    if (mode !== 'level' || busy || !board) return
    idle = 0; cursor = -1
    const i = view.cellAt(p.x, p.y)
    if (i < 0) { sel = -1; return }
    if (sel >= 0 && sel !== i && near(sel, i)) { const a = sel; sel = -1; tryMove(a, i); return }
    sel = sel === i ? -1 : board.movable(i) ? i : -1
    drag = { i, x: p.x, y: p.y, id: e.pointerId }
    try { cv.setPointerCapture(e.pointerId) } catch (_) {}
    if (sel >= 0) SND.play('tap', { vol: 0.35 })
  })
  cv.addEventListener('pointermove', (e) => {
    if (mode !== 'level' || !view || !board) return
    const p = toGame(e)
    if (e.pointerType === 'mouse' && !drag) view.hover(view.cellAt(p.x, p.y))
    if (!drag || drag.id !== e.pointerId || !view.layout || busy) return
    const dx = p.x - drag.x, dy = p.y - drag.y
    if (Math.hypot(dx, dy) < view.layout.cs * 0.42) return
    let [x, y] = board.xy(drag.i)
    if (Math.abs(dx) > Math.abs(dy)) x += dx > 0 ? 1 : -1; else y += dy > 0 ? 1 : -1
    const a = drag.i
    drag = null; sel = -1
    if (x >= 0 && y >= 0 && x < board.w && y < board.h) tryMove(a, y * board.w + x)
  })
  const up = (e) => { if (drag && drag.id === e.pointerId) drag = null }
  cv.addEventListener('pointerup', up)
  cv.addEventListener('pointercancel', up)

  // ---------- поворот телефона, окно ----------
  let rsT = 0
  addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(refit, 220) })
  function refit() {
    const d = dims(), w0 = game.scale.width, h0 = game.scale.height
    if ((d.w > d.h) === (w0 > h0) && Math.abs(d.a - w0 / h0) < 0.12) return
    game.scale.setGameSize(d.w, d.h)
    gen++; busy = false
    if (scene) scene.scene.restart()
  }
  let rect = ''
  function placeHud() {
    const r = cv.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join()
    if (k !== rect) { rect = k; hud.place(r) }
  }

  // ---------- цикл, меню ----------
  let musicK = -1, paused = false
  function update(dt) {
    clock += dt
    keys()
    placeHud()
    hud.sync(dt, mode === 'level' ? board : null, busy ? shown : null)
    if (mode === 'level' && board && !busy && !hud.open) {
      if (board.level.time && board.tick(dt)) after()
      idle += dt
      if (idle > 5 && !hinted && view) { hinted = true; view.hint(board.hint()) }
      const s = board.S, lv = board.level
      const k = lv.time ? (s.time <= 10 ? 1 : 0.45 + 0.4 * (1 - s.time / lv.time)) : s.moves <= 3 ? 1 : 0.45 + 0.4 * (1 - s.moves / lv.moves)
      if (Math.abs(k - musicK) > 0.1) { musicK = k; SND.music.intensity(k, 1.5) }
    }
    if (view && mode === 'level') view.marks(cursor, sel)
    // Свой код: отложенные действия и every на кадре игры (тот же dt, бот и виртуальные часы), свои предметы на поле.
    hooks.tick(dt)
    placeAdded()
  }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: false,
    start() {
      hooks.start()
      if (mode === 'level' && board) { startLevel(cur); return }
      if (mode === 'done') prog.at = 0
      showMap()
      // Уровень из главного меню: окно этого уровня поверх карты.
      if (pickAt != null) { const i = pickAt; pickAt = null; intro(i) }
    },
    // Главное меню: карточки уровней со звёздами (открыты до пройденного), фон по умолчанию.
    mainMenu: G.title ? G.title.of(T.menu, {
      levels: n < 2 ? undefined : () => levels.map((lv, i) => ({ stars: i < prog.at ? prog.stars[i] || 0 : null, locked: i > prog.at, cur: i === Math.min(prog.at, n - 1) })),
      pick: (i) => { pickAt = Math.max(0, Math.min(n - 1, i | 0)) },
    }) : undefined,
    menu() { gen++; busy = false; mode = 'menu'; hud.close(); hud.show('none') },
    pause() { paused = true; if (scene) scene.scene.pause(); hooks.pause(true) },
    resume() { paused = false; if (scene) scene.scene.resume(); hooks.pause(false) },
  })

  // ---------- мост своего кода (genre-match3-hooks.js) ----------
  Object.assign(io, {
    board: () => board,
    info: () => ({ mode, level: cur, levels: n, progress: prog.at, stars: total(), busy, ending }),
    busy: () => busy,
    say: (t) => { hud.say(t, 2.6); SND.play('open', { vol: 0.4 }) },
    sync: () => { if (view && board && mode === 'level') view.sync(board.view()) },
    after: () => after(),
    // Шаги действия (перемешать): анимация как у хода, потом проверка конца уровня.
    play: (steps) => {
      if (mode !== 'level' || busy) return
      busy = true
      const g = gen
      playSteps(steps).then(() => { if (g === gen) { busy = false; hooks.flush(); after() } })
    },
    put: () => placeAdded(),
    drop: (r) => {
      const o = r.go || r.obj
      if (o && o.scene) o.destroy()
      const key = 'm3x' + r.id
      if (scene && !r.obj && scene.textures.exists(key)) scene.textures.remove(key)
      r.go = null
    },
  })
  // Свои предметы на клетках поля: картинка из холста или пиксельного рисунка, своя текстура на запись; после
  // перезапуска сцены (поворот телефона) рисуются заново, чужой объект Phaser со старой сценой уходит.
  function placeAdded() {
    const recs = hooks.added()
    if (!recs.length || !scene || !view) return
    const lay = view.layout
    for (const r of recs) {
      if (!r.go || !r.go.scene) {
        if (r.obj) { if (!r.obj.scene) continue; r.go = r.obj } else {
          const key = 'm3x' + r.id
          if (!scene.textures.exists(key)) {
            scene.textures.addCanvas(key, r.canvas || pixCanvas(T, r.px, 128, look, 0.96))
            if (pixStyle || (r.canvas && !r.px)) { try { scene.textures.get(key).setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
          }
          r.go = scene.add.image(0, 0, key).setDepth(26)
        }
      }
      if (!lay || mode === 'map') { r.go.setVisible(false); continue }
      r.go.setVisible(true)
      r.go.setPosition(lay.ox + (r.at.x + 0.5) * lay.cs, lay.oy + (r.at.y + 0.5) * lay.cs)
      if (!r.obj && r.go.width) r.go.setDisplaySize(lay.cs * r.at.size, (lay.cs * r.at.size * r.go.height) / r.go.width)
    }
  }

  // ---------- точки проверки ----------
  // half: середина уровня, danger: мало ходов, special: на поле цветная бомба рядом с полосатой, last: последний
  // уровень, map: карта с половиной пройденной дороги. Ходы до точки делает бот прямо на поле, без анимации.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    eng.fast = true
    try {
      if (name === 'map') { prog = { at: Math.floor(n / 2), stars: Array.from({ length: Math.floor(n / 2) }, (_, i) => 1 + (i % 3)) }; showMap(); return true }
      if (name === 'last') { prog = { at: n - 1, stars: Array.from({ length: n - 1 }, () => 2) }; startLevel(n - 1); return true }
      const i = Math.min(prog.at, n - 1), lv = levels[i]
      for (let t = 0; t < 8; t++) {
        startLevel(i, 101 + t * 17)
        if (name === 'special') { const c = board.cells, a = c.findIndex((q, j) => board.movable(j) && board.movable(j + 1) && (j + 1) % board.w && !q.t.item && !c[j + 1].t.item); if (a >= 0) { c[a].t.s = 'color'; c[a + 1].t.s = 'row' } break }
        const ai = makeBot(t < 4 ? 1 : 0.3, t + 1)
        // Середина: половина ходов (времени) или половина пути к целям, что раньше.
        const part = () => board.goals().reduce((a, [, h, need]) => a + Math.min(1, h / need), 0) / lv.goals.length
        const stop = () => (name === 'half' ? (lv.moves ? board.S.used >= Math.floor(lv.moves / 2) : board.S.time <= lv.time / 2) || part() >= 0.5 : lv.moves ? board.S.moves <= 3 : board.S.time <= 12)
        for (let k = 0; k < 80 && !stop() && !board.S.won && !board.S.lost; k++) { const m = ai.decide(board); if (!m) break; board.swap(m[0], m[1]); if (lv.time) board.tick(2.5) }
        if (!board.S.won && !board.S.lost) break
      }
      return true
    } finally {
      eng.fast = false
      if (view && board && mode === 'level') view.board(board)
      after()
    }
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же касания, что у игрока ----------
  G.test.state(() => {
    const s = board ? board.snapshot() : null
    return {
      mode, level: cur + 1, levels: n, progress: prog.at, stars: prog.stars.slice(), total: total(), busy,
      moves: s && s.moves, time: s && s.time, score: s && s.score, goals: s && s.goals, levelWon: !!(s && s.won), levelLost: !!(s && s.lost),
      danger: !!(s && (s.moves != null ? s.moves <= 3 : s.time <= 15)), grid: s && s.grid, w: s && s.w,
      won: mode === 'done', lost: false, warnings: warnings.slice(0, 4),
    }
  })
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill, 1)
    for (let k = 0; k < 200000; k++) {
      if (mode === 'done') return 'win'
      if (flow.state !== 'play' || busy) { await bot.wait(80); continue }
      if (mode !== 'level' || hud.open) { await bot.press('go', 60); await bot.wait(260); continue }
      if (!board || board.S.won || board.S.lost) { await bot.wait(80); continue }
      const m = ai.decide(board)
      if (!m) { await bot.wait(150); continue }
      const pa = client(m[0]), pb = client(m[1])
      if (bot.tap && pa && pb) { await bot.tap(pa.x, pa.y, 40); await bot.wait(60); await bot.tap(pb.x, pb.y, 40) } else {
        // Без касаний: рамка стрелками, пробел, стрелка обмена.
        cursor = m[0]; await bot.press('go', 50)
        const d = m[1] - m[0]
        await bot.press(d === 1 ? 'right' : d === -1 ? 'left' : d > 0 ? 'down' : 'up', 50)
      }
      await bot.wait(140)
    }
    return mode === 'done' ? 'win' : 'lose'
  })

  // Живые поля (Object.assign скопировал бы значения геттеров один раз).
  Object.assign(api, { levels, hud, flow, loop, game, eng, focus, pad, reset() { prog = fresh(); save() } })
  const live = { board: () => board, mode: () => mode, view: () => view, prog: () => prog, busy: () => busy, scene: () => scene }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default match3

/*
 * Приёмы ввода, поиска рядов, каскада и отклика перенесены из Kenney Starter Kit Match-3
 * (https://github.com/KenneyNL/Starter-Kit-Match-3), лицензия MIT:
 *
 * MIT License
 *
 * Copyright (c) 2026 Kenney
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
