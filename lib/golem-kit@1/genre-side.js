/*
 * genre-side.js: движок жанра «2D, вид сбоку» для бесплатных игр Golem (Дима 26.11.2026: бесплатная игра стартует с
 * готовой основы жанра, агент пишет тему, а не игру с нуля). Пятый движок: платформер уровнями (mode: 'platform'),
 * бегущий раннер ('run') и бег со стрельбой ('gun').
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script><script src="/lib/golem-kit@1/vfx.js"></script>
 *   import { side } from '/lib/golem-kit@1/genre-side.js'
 *   const game = side({ theme: { mode, title, lang, style, setting, goal, world, hero, enemies, boss, item, weapons, levels, texts, music, sounds } })
 *
 * Тема проверяется genre-side-theme.js, уровни из кусков genre-side-level.js, игра без DOM genre-side-sim.js и
 * genre-side-foes.js, ход по уровням и свой код игры genre-side-run.js, бот genre-side-bot.js, вид genre-side-view.js
 * (персонажи genre-side-art.js, клетки и предметы genre-side-tiles.js), экран genre-side-hud.js. Здесь: загрузка
 * Phaser и look2d, если их тегов нет; сцена и раскладка под телефон и компьютер; ввод с клавиш и кнопок Golem.touch;
 * окна перед уровнем и после; прогресс в Golem.store; меню и музыка Golem.flow с накалом у волн и босса; звуки темы с
 * запасным синтезом; Golem.test.state, точки проверки и встроенный Golem.test.autoplay (те же кнопки, что у игрока).
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-side-run.js.
 *
 * Приёмы Kenney Starter Kit 3D Platformer (MIT, (c) 2023 Kenney, полный текст в конце файла): скорость догоняет ввод,
 * гравитация копится, двойной прыжок, сжатие при прыжке и посадке, кирпич бьётся снизу головой, падающая платформа.
 * 2D-набора у Kenney на GitHub нет; картинки Kenney не берём, всё рисует look2d и код.
 */
import { normalizeTheme, fill, goalLine, controlsOf } from './genre-side-theme.js'
import { makeExt, makeApi, createGame } from './genre-side-run.js'
import { makeLevel, tileAt, TILE } from './genre-side-level.js'
import { makeBrain, keysToInput } from './genre-side-bot.js'
import { makeView } from './genre-side-view.js'
import { sceneryFor } from './genre-side-scenery.js'
import { makeHud } from './genre-side-hud.js'
import { heroIcon } from './genre-side-art.js'
import { iconCanvas, coinIcon } from './genre-side-tiles.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['half', 'danger', 'boss', 'last']
const STEP = { nature: 'step_grass', medieval: 'step_stone', fantasy: 'step_grass', desert: 'step_sand', underwater: 'step_sand', space: 'step_metal', cyberpunk: 'step_metal', retro: 'step_metal', modern: 'step_stone', hell: 'step_stone' }

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('side: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
  if (!G.vfx) await load(here('vfx.js')).catch(() => {})
  if (G.px && G.px.load && (T.hero.px || T.enemies.some((f) => f.px) || (T.boss && T.boss.px))) await G.px.load().catch(() => {})
}

export function side(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('side: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Выключатели графики Phaser 4 (look2d-*.js): light, post (эффекты), noise (шум), sprites (листы с 3D-моделей).
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object') for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k] }
  // Главное меню (golem-title.js): theme.menu как есть, проверяет набор.
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object' && raw.menu !== undefined) T.menu = raw.menu }
  if (warnings.length) console.warn('[side] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  const ext = makeExt(console)
  let game = null
  const api = Object.assign(makeApi(ext, () => game), { theme: T, warnings })
  globalThis.__side = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && G.vfx && (!RETRO.has(T.style) || G.retro)
  api.ready = (ok && !(T.hero.px && G.px && !G.px.ready) ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T)).then(() => Promise.all([G.sprites2d && G.sprites2d.ready(T), G.sprites2d && G.sprites2d.useFor(T) && G.sprites2d.props('side').catch(() => false), G.flora2d && T.trees2d !== false && G.flora2d.ready({ flora: 'side' }).catch(() => false)])).then(() => run(G, T, warnings, api, ext, (g) => { game = g })).catch((e) => { console.error('[side]', e) })
  return api
}

function run(G, T, warnings, api, ext, setGame) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, mode = T.mode
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const icons = { hero: heroIcon(T, look, 160).toDataURL(), coin: coinIcon(T, look, 48).toDataURL(), item: iconCanvas(T, look, T.item.kind, 48).toDataURL() }
  const hud = makeHud(T, look, icons)
  ext.bindHud((id, t) => hud.line(id, t))

  // ---------- прогресс ----------
  let hsh = 7
  for (const ch of T.title + T.mode + T.world.levels) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'side-' + hsh.toString(36)
  // top: дальний открытый уровень (после победы открыты все): из главного меню можно начать с любого открытого.
  const readProg = () => { const v = G.store.get(KEY, null); const n = T.world.levels - 1; return v && typeof v === 'object' ? { at: Math.max(0, Math.min(n, v.at | 0)), best: Math.max(0, v.best | 0), top: Math.max(0, Math.min(n, v.top | 0)) } : { at: 0, best: 0, top: 0 } }
  let prog = readProg(), pickAt = null
  const save = () => { prog.top = Math.max(prog.top, prog.at); G.store.set(KEY, { at: prog.at, best: prog.best, top: prog.top }) }

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const eng = { fast: false, low: false }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  eng.banner = (a, b, bad, sec) => { if (!eng.fast) hud.banner(a, b, bad, sec) }
  eng.toast = (t, sec) => { if (!eng.fast && t) hud.toast(t, sec) }
  eng.say = (t) => { if (t) eng.toast(t, 1) }
  let heat = 0.5
  eng.bossStart = () => { heat = 1; hud.bossName(T.boss ? T.boss.name : ''); SND.music.intensity(1, 1); if (SND.music.cue) SND.music.cue('boss') }
  eng.waves = (on) => { heat = on ? 0.85 : 0.55; SND.music.intensity(heat, 1.5) }

  // ---------- игра ----------
  let scene = null, view = null, brain = null, phase = 'menu', paused = false
  const game = createGame(T, ext, {
    seed: 1,
    add: (obj, at) => (view ? view.add(obj, at) : null),
    say: (t) => eng.toast(t, 1.8),
    onLevel: (lv, sim) => { brain = null; if (view) view.build(lv, sim) },
  })
  setGame(game)
  const levelTitle = (i) => fill(X.level, { n: i + 1 }) + (game.lv && game.lv.name ? ': ' + game.lv.name : '')

  // ---------- Phaser ----------
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  const retro = !!look.retro && G.retro && G.retro.phaser
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.42, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    // Слабое устройство и программная графика: холст мельче, кадр ровнее.
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 432 : tier === 'mid' ? 600 : 720
    const short = Math.round(Math.min(top, Math.max(400, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  class Scene extends Ph.Scene {
    constructor() { super('side') }
    create() { onCreate(this) }
    update(t, d) { if (view && game.sim) view.update((d / 1000) * (G.time ? G.time.scale : 1)) }
  }
  const d0 = dims()
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.horizon, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const phaser = new Ph.Game(cfg)
  function onCreate(sc) {
    scene = sc
    eng.low = !!(G.quality && G.quality.tier === 'low')
    const L = G.look2d(sc, { air: eng.low ? false : T.setting === 'underwater' ? 'bubbles' : undefined, layers: sceneryFor(T) ? false : undefined })
    view = makeView(sc, L, T, eng)
    if (game.sim) view.build(game.lv, game.sim)
    if (paused) sc.scene.pause()
  }

  // ---------- окна ----------
  function intro(i) {
    phase = 'intro'
    game.startLevel(i)
    game.phase = 'intro'
    hud.show('level')
    SND.music.intensity(0.35, 1)
    const lv = game.lv
    hud.panel({
      title: levelTitle(i), who: { img: icons.hero, name: T.hero.name, text: goalLine(T, lv.need) },
      list: lv.time ? [X.time + ': ' + lv.time + ' s'] : [], buttons: [{ text: X.play, on: play }],
    })
  }
  function play() { phase = 'play'; game.phase = 'play'; heat = 0.5; SND.music.intensity(0.5, 1); if (!eng.fast) hud.banner(levelTitle(game.cur), goalLine(T, game.lv.need), false, 1.6) }
  function onOver() {
    const S = game.sim.S, i = game.cur, last = i >= T.world.levels - 1
    if (T.goal.type === 'endless') {
      const rec = S.dist > prog.best
      if (rec) { prog.best = S.dist; save() }
      phase = 'fail'
      eng.sound('lose', 'loss', { vol: 0.7 })
      hud.panel({ title: rec ? X.newRecord : X.lose, who: { img: icons.hero, name: T.hero.name, text: S.dist + ' m' }, list: [fill(X.record, { n: prog.best }), X.coins + ': ' + S.coins], buttons: [{ text: X.retry, on: () => intro(0) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
      return
    }
    if (S.won) {
      if (!last) { prog.at = Math.max(prog.at, i + 1); save() }
      if (last) { phase = 'done'; prog.top = T.world.levels - 1; prog.at = 0; save(); hud.show('none'); const tot = game.total; flow.win({ title: X.win, subtitle: T.hero.name + ' · ' + X.score + ': ' + tot.score, score: tot.score, best: tot.score, sound: !T.sounds.win }); return }
      phase = 'result'
      eng.sound('win', 'fanfare', { vol: 0.7 })
      hud.panel({ title: X.cleared, who: { img: icons.hero, name: T.hero.name, text: X.score + ': ' + S.score }, list: [X.coins + ': ' + S.coins + (S.kills ? ' · ' + X.kills + ': ' + S.kills : '')], buttons: [{ text: X.next, on: () => intro(i + 1) }, { text: X.retry, alt: true, on: () => intro(i) }] })
    } else {
      phase = 'fail'
      eng.sound('lose', 'loss', { vol: 0.7 })
      SND.music.intensity(0.3, 1)
      hud.panel({ title: S.why === 'time' ? X.outTime : X.lost, who: { img: icons.hero, name: T.hero.name, text: goalLine(T, game.lv.need) }, buttons: [{ text: X.retry, on: () => intro(i) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
    }
  }

  // ---------- ввод ----------
  if (mode === 'run') G.input.bind({ jump: ['Space', 'ArrowUp', 'KeyW', 'KeyK'], down: ['ArrowDown', 'KeyS'], attack: ['KeyJ', 'KeyX'], go: ['Enter', 'NumpadEnter'] })
  else G.input.bind({ jump: ['Space', 'KeyK', 'KeyZ'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], attack: ['KeyJ', 'KeyX'], fire: ['KeyJ', 'KeyX', 'KeyF'], dash: ['ShiftLeft', 'ShiftRight', 'KeyL', 'KeyC'], go: ['Enter', 'NumpadEnter'], hop: mode === 'platform' ? ['ArrowUp', 'KeyW'] : [] })
  // Кнопки по способностям героя, те же, что в подсказке меню (genre-side-theme.js controlsOf).
  const buttons = controlsOf(T).buttons
  const pad = G.touch ? G.touch({ joystick: mode === 'run' ? false : 'left', buttons, autofire: mode === 'gun' }) : null
  function readInput() {
    const I = G.input, a = I.axis()
    let fire = I.down('fire')
    // Телефон с автоогнём: огонь, когда враг впереди.
    if (mode === 'gun' && !fire && pad && pad.autofire && G.isTouch && game.sim) { const S = game.sim.S, H = S.hero; fire = S.foes.some((f) => f && f.alive && Math.abs(f.y - H.y) < 3 && (f.x - H.x) * H.face > 0 && Math.abs(f.x - H.x) < 12) || !!(S.boss && S.boss.alive) }
    // Платформер: ↑ и W ещё и прыжок, когда рядом нет лестницы (Дима 04.12: «команды не работают», жал стрелку вверх).
    // Отдельное действие hop: бот жмёт up только у лестниц и прыжком его не путает.
    let jump = I.pressed('jump'), jumpHeld = I.down('jump')
    if (!I.down('hop')) hopJ = false
    else if (I.pressed('hop') && game.sim && !nearLadder(game.sim)) hopJ = jump = true
    if (hopJ) jumpHeld = true
    return { x: a.x, up: I.down('up') || a.y < -0.55, down: I.down('down') || a.y > 0.55, jump, jumpHeld, attack: I.pressed('attack'), dash: I.pressed('dash'), fire }
  }
  let hopJ = false
  function nearLadder(sim) {
    const Hs = sim.S.hero, c = Math.floor(Hs.x), lv = sim.lv || game.lv
    return Hs.climb || [Hs.y - 0.1, Hs.y - 0.9, Hs.y + 0.1].some((y) => tileAt(lv, c, Math.floor(y)) === TILE.H)
  }

  // ---------- поворот, окно ----------
  let rsT = 0
  addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(refit, 220) })
  function refit() {
    const d = dims(), w0 = phaser.scale.width, h0 = phaser.scale.height
    if ((d.w > d.h) === (w0 > h0) && Math.abs(d.a - w0 / h0) < 0.12) return
    phaser.scale.setGameSize(d.w, d.h)
    if (scene) scene.scene.restart()
  }
  let rect = ''
  function placeHud() { const r = phaser.canvas.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join(); if (k !== rect) { rect = k; hud.place(r) } }

  // ---------- цикл ----------
  let acc = 0, stepT = 0
  const H = 1 / 60
  function update(dt) {
    placeHud()
    const I = G.input
    if (hud.open && (I.pressed('go') || (I.pressed('jump') && phase !== 'play'))) hud.primary()
    const sim = game.sim
    if (phase === 'play' && sim && !hud.open && view) {
      acc = Math.min(acc + dt, H * 4)
      // Нажатия (прыжок, удар, рывок) ждут ближайшего шага игры: на экране 120 и 144 Гц половина кадров без шага,
      // и нажатие в таком кадре терялось (Дима 04.12: «команды управления не работают»).
      let inp = readInput(), first = true
      for (const k of TAPS) if (inp[k]) tap[k] = true
      while (acc >= H) {
        acc -= H
        const evs = game.step(H, first ? { ...inp, ...tap } : { ...inp, jump: false, attack: false, dash: false })
        if (first) for (const k of TAPS) tap[k] = false
        first = false
        view.feel(evs)
        if (evs.some((e) => e.type === 'jump') && !eng.fast) stepT = 0
        if (game.phase !== 'play') { onOver(); break }
      }
      // Шаги по земле и накал музыки.
      const Hs = sim.S.hero
      if (Hs.ground && Math.abs(Hs.vx) > 2 && (stepT -= dt) <= 0) { stepT = 0.28; eng.sound('step', STEP[T.setting] || 'step_grass', { vol: 0.18 }) }
      const k = sim.S.boss && sim.S.boss.alive ? 1 : sim.S.wave ? 0.85 : 0.5 + Math.min(0.3, sim.S.foes.filter((f) => f && f.alive && Math.abs(f.x - Hs.x) < 10).length * 0.06)
      if (Math.abs(k - heat) > 0.12) { heat = k; SND.music.intensity(k, 1.2) }
      const snap = sim.snapshot(), g = T.weapons[Hs.gun]
      snap.gunName = g ? g.name : ''; snap.reloading = Hs.reload > 0
      hud.sync(dt, snap, game.cur + 1, T.world.levels)
      if (pad && mode !== 'platform') pad.set('dash', { cooldown: Hs.dashCd / 0.5 })
    } else { hud.sync(dt, null); for (const k of TAPS) tap[k] = false }
  }
  const TAPS = ['jump', 'attack', 'dash'], tap = { jump: false, attack: false, dash: false }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? X['touch_' + mode] : X['keys_' + mode], lang: T.lang, loop, music: T.music, orientation: false,
    start() {
      if (phase === 'play' && game.sim) { intro(game.cur); return }
      if (phase === 'done') prog.at = 0
      ext.emit('start', { mode, levels: T.world.levels })
      const at = pickAt != null ? pickAt : prog.at
      pickAt = null
      intro(T.goal.type === 'endless' ? 0 : at)
    },
    // Главное меню: уровни (открытые до дальнего пройденного), старт с выбранного; фон по умолчанию (холст плывёт).
    mainMenu: G.title ? G.title.of(T.menu, {
      levels: T.goal.type === 'endless' || T.world.levels < 2 ? undefined : () => Array.from({ length: T.world.levels }, (_, i) => ({ locked: i > Math.max(prog.at, prog.top), cur: i === prog.at })),
      pick: (i) => { pickAt = Math.max(0, Math.min(T.world.levels - 1, i | 0)) },
    }) : undefined,
    menu() { phase = 'menu'; hud.close(); hud.show('none') },
    pause() { paused = true; ext.emit('pause', { paused: true }); if (scene) scene.scene.pause() },
    resume() { paused = false; ext.emit('pause', { paused: false }); if (scene) scene.scene.resume() },
  })

  // ---------- точки проверки ----------
  // half: середина уровня, danger: одно сердце у середины, boss: у входа на арену босса (в раннере у финиша последнего
  // уровня), last: последний уровень с начала.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    const n = T.world.levels
    const bossAt = (() => { for (let i = n - 1; i >= 0; i--) if (makeLevel(T, i).boss) return i; return -1 })()
    const i = name === 'last' || (name === 'boss' && bossAt < 0) ? n - 1 : name === 'boss' ? bossAt : Math.min(prog.at, n - 1)
    hud.close()
    game.startLevel(i); phase = 'play'; game.phase = 'play'
    const lv = game.lv, sim = game.sim
    if (name === 'half' || name === 'danger') sim.place(lv.endless ? 40 : (lv.finish || lv.w) * 0.5)
    if (name === 'danger') sim.S.lives = 1
    if (name === 'boss') { const a = lv.arenas[lv.boss ? lv.boss.arena : -1]; sim.place(a ? a.x0 - 4 : (lv.finish || lv.w) - 14) }
    if (view) view.build(lv, sim)
    hud.show('level')
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => {
    const s = game.sim ? game.sim.snapshot() : null
    return {
      mode, phase, level: game.cur + 1, levels: T.world.levels, progress: prog.at, best: prog.best,
      lives: s && s.lives, coins: s && s.coins, items: s && s.items, need: s && s.need, kills: s && s.kills, dist: s && s.dist, timeLeft: s && s.timeLeft,
      boss: s && s.boss, x: s && Math.round(s.x * 10) / 10, y: s && Math.round(s.y * 10) / 10, levelWon: !!(s && s.won), levelLost: !!(s && s.lost),
      danger: !!(s && (s.lives <= 1 || s.boss)), won: phase === 'done' || (T.goal.type === 'endless' && !!s && s.dist >= s.need), lost: false, warnings: warnings.slice(0, 4),
    }
  })
  G.test.autoplay(async (bot) => {
    const skill = bot.skill == null ? 1 : bot.skill
    const held = {}
    const hold = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    let lvRef = null
    for (let k = 0; k < 400000; k++) {
      if (phase === 'done') return 'win'
      const sim = game.sim
      if (T.goal.type === 'endless' && sim && sim.S.dist >= sim.lv.need) return 'win'
      if (flow.state !== 'play') { await bot.wait(80); continue }
      if (phase !== 'play' || hud.open || !sim) { for (const a in held) hold(a, false); await bot.press('go', 60); await bot.wait(200); continue }
      if (sim.S.over) { await bot.wait(60); continue }
      if (!brain || lvRef !== sim.lv) { brain = makeBrain(T, sim.lv, skill); lvRef = sim.lv }
      const keys = brain.decide(sim)
      for (const a of ['left', 'right', 'up', 'down', 'fire']) hold(a, keys[a])
      hold('jump', keys.jump)
      if (keys.attack && !held.attackSent) { held.attackSent = true; bot.press('attack', 50) } else if (!keys.attack) held.attackSent = false
      if (keys.dash && !held.dashSent) { held.dashSent = true; bot.press('dash', 50) } else if (!keys.dash) held.dashSent = false
      await bot.wait(16)
    }
    return phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, phaser, eng, focus, pad, game, reset() { prog = { at: 0, best: 0 }; save() } })
  const live = { mode: () => phase, view: () => view, scene: () => scene, sim: () => game.sim, prog: () => prog }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default side

/*
 * Приёмы движения и прыжка, кирпичей и падающих платформ взяты из Kenney Starter Kit 3D Platformer
 * (https://github.com/KenneyNL/Starter-Kit-3D-Platformer), лицензия MIT:
 *
 * MIT License
 *
 * Copyright (c) 2023 Kenney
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
