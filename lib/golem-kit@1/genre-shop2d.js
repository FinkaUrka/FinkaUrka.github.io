/*
 * genre-shop2d.js: движок «мастерская, магазин, кухня, кафе» для бесплатных игр Golem (задание 2d-engines, движок C,
 * 03.12.2026). Гости входят и встают у прилавка с заказом и терпением; ящики дают детали, станции превращают их (гриль,
 * печь, кофемашина, пресс, котёл...) и могут передержать; на подносах собирается заказ по рецепту; готовое отдаётся
 * гостю за деньги и чаевые, серия без недовольных множит выручку. Режимы темы: дни с целью по выручке и улучшениями
 * между днями (mode: 'days') или бесконечная смена на рекорд с сердцами (mode: 'rush'). Набор лавки (kind): burger
 * coffee pizza robots potions flowers, свои рецепты темы из деталей набора.
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script>
 *   import { shop2d } from '/lib/golem-kit@1/genre-shop2d.js'
 *   const game = shop2d({ theme: { kind, mode, title, lang, style, days, recipes, customers, currency, upgrades, time, difficulty, shop, texts, music, sounds } })
 *
 * Тема и тексты genre-shop2d-theme.js (наборы genre-shop2d-data.js), день без DOM genre-shop2d-sim.js, ход по дням и
 * свой код игры genre-shop2d-run.js, бот genre-shop2d-bot.js, вид genre-shop2d-view.js (рисунки деталей
 * genre-shop2d-art.js, лавки genre-shop2d-room.js), экран genre-shop2d-hud.js. Здесь: загрузка Phaser, look2d и juice2d,
 * если их нет; сцена под телефон и компьютер; ввод (мышь и палец по ящикам, станциям, подносам и гостям; клавиши 1-7,
 * A S D F, Q W E R, X; в окне улучшений 1-5 покупают, Enter дальше); окна дня, улучшения, шторка между днями; день,
 * касса, улучшения и рекорд в Golem.store; меню и музыка Golem.flow; Golem.test.state, точки проверки и встроенный
 * Golem.test.autoplay (те же клавиши, что у игрока).
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-shop2d-run.js.
 */
import { loadShopSheets, setSheetKind } from './genre-shop2d-sheet.js'
import { normalizeTheme, fill, money, controlsOf, UPGRADES } from './genre-shop2d-theme.js'
import { makeExt, makeApi, createGame, upCost } from './genre-shop2d-run.js'
import { makeBrain, ACTIONS, KEYS, actionCmd } from './genre-shop2d-bot.js'
import { makeView } from './genre-shop2d-view.js'
import { makeHud } from './genre-shop2d-hud.js'
import { drawProduct } from './genre-shop2d-art.js'
import { createSim } from './genre-shop2d-sim.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['busy', 'hurry', 'shop', 'last']
// Что бот покупает первым.
const BOT_UPS = ['speed', 'patience', 'plates', 'tips', 'slots']

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('shop2d: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras()
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
}

export function shop2d(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('shop2d: include /lib/golem-kit@1/golem-kit.js first')
  const raw = opts && opts.theme !== undefined ? opts.theme : opts
  const { theme: T, warnings } = normalizeTheme(raw)
  if (raw && typeof raw === 'object') { for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k]; if (raw.menu !== undefined) T.menu = raw.menu }
  if (warnings.length) console.warn('[shop2d] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  const ext = makeExt(console)
  let game = null
  const api = Object.assign(makeApi(ext, () => game), { theme: T, warnings })
  globalThis.__shop2d = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && (!RETRO.has(T.style) || G.retro)
  // Листы лавки со снятых 3D-моделей (genre-shop2d-sheet.js); нет их: рисунки кодом.
  setSheetKind(T.kind)
  const sheets = G.loading ? G.loading(loadShopSheets()) : loadShopSheets()
  api.ready = Promise.all([ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T), sheets]).then(() => run(G, T, warnings, api, ext, (g) => { game = g }, opts.seed)).catch((e) => { console.error('[shop2d]', e) })
  return api
}

function run(G, T, warnings, api, ext, setGame, seed0) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, rush = T.mode === 'rush', n = T.days
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const first = T.recipes.find((r) => !r.side) || T.recipes[0]
  const icon = drawProduct(first.parts, 96, look).toDataURL()
  const hud = makeHud(T, look, icon)
  ext.bindHud((id, t) => hud.line(id, t))
  const C = controlsOf(T)

  // ---------- прогресс: день, касса, улучшения, рекорд ----------
  let hsh = 7
  for (const ch of T.title + T.kind + T.mode + n) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'shop2d-' + hsh.toString(36)
  const readProg = () => {
    const v = G.store.get(KEY, null)
    if (!v || typeof v !== 'object') return { at: 0, top: 0, best: 0, wallet: 0, total: 0, ups: {} }
    const ups = {}
    if (v.ups && typeof v.ups === 'object') for (const k of UPGRADES) ups[k] = Math.max(0, Math.min(5, v.ups[k] | 0))
    return { at: Math.max(0, Math.min(n - 1, v.at | 0)), top: Math.max(0, Math.min(n - 1, v.top | 0)), best: Math.max(0, v.best | 0), wallet: Math.max(0, v.wallet | 0), total: Math.max(0, v.total | 0), ups }
  }
  let prog = readProg(), pickAt = null
  const save = () => { prog.top = Math.max(prog.top, prog.at); G.store.set(KEY, prog) }
  const keep = () => (prog.at > 0 ? { wallet: prog.wallet, ups: prog.ups, total: prog.total } : null)

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const eng = { fast: false, low: false, hints: !G.isTouch }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  eng.banner = (a, b, bad, sec) => { if (!eng.fast) hud.banner(a, b, bad, sec) }
  eng.toast = (t, sec) => { if (!eng.fast && t) hud.toast(t, sec) }

  // ---------- игра ----------
  let scene = null, view = null, Lk = null, phase = 'menu', paused = false, auto = false, heat = 0.4
  let demo = null, demoBrain = null, demoT = 0
  const game = createGame(T, ext, {
    seed: seed0 || T.seed,
    add: (obj, at) => (view ? view.add(obj, at) : null),
    say: (t) => eng.toast(t, 1.8),
    onDay: (sim) => { if (view) view.build(sim) },
  })
  setGame(game)
  const goalLine = () => (rush ? X.goalRush : fill(X.goalDay, { n: money(T, game.sim ? game.sim.S.goal : 0) }))
  const dayTitle = (i) => (rush || n < 2 ? T.title : fill(X.day, { n: i + 1 }))

  // ---------- Phaser ----------
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  const retro = !!look.retro && G.retro && G.retro.phaser
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.42, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 432 : tier === 'mid' ? 600 : 720
    const short = Math.round(Math.min(top, Math.max(400, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  class Scene extends Ph.Scene {
    constructor() { super('shop2d') }
    create() { onCreate(this) }
    update(t, d) { if (view && (game.sim || demo)) view.update((d / 1000) * (G.time ? G.time.scale : 1)) }
  }
  const d0 = dims()
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.ground || look.palette.horizon, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const phaser = new Ph.Game(cfg)
  function onCreate(sc) {
    scene = sc
    eng.low = !!(G.quality && G.quality.tier === 'low')
    const L = G.look2d(sc, { bg: false, flora: false, time: T.time === 'evening' ? 'dusk' : T.time === 'night' ? 'night' : undefined })
    Lk = L
    if (L.juice && L.juice.side) L.juice.side(false)
    view = makeView(sc, L, T, eng)
    view.onCmd(command)
    if (game.sim) view.build(game.sim)
    else demoStart(99)
    if (paused) sc.scene.pause()
  }
  // Меню: за ним лавка работает сама (бот), чтобы фон был живым.
  function demoStart(seed) {
    demo = createSim(T, Math.min(1, n - 1), { seed })
    demoBrain = makeBrain(T, 1)
    view.build(demo)
  }
  const wipe = (fn) => { if (Lk && Lk.post && Lk.post.wipe && !eng.fast) Lk.post.wipe({ dir: 'right', ms: 380 }, fn); else fn() }
  function command(c) {
    if (phase !== 'play' || hud.open || paused || !c) return false
    return game.command(c)
  }

  // ---------- окна ----------
  const hudNow = () => hud.sync(1, game.sim ? game.sim.snapshot() : null, game.cur + 1, n)
  function intro(i) {
    phase = 'intro'
    demo = null
    hud.show('level')
    hudNow()
    SND.music.intensity(0.35, 1)
    const tips = G.isTouch ? C.touch : C.keys
    hud.panel({
      title: dayTitle(i), who: { img: icon, name: T.title, text: goalLine() },
      list: [].concat(prog.best ? [fill(X.record, { n: money(T, prog.best) })] : [], i === 0 ? [X.intro] : [], tips.slice(0, 3)),
      buttons: [{ text: X.play, on: play }],
    })
  }
  function play() { phase = 'play'; heat = 0.5; SND.music.intensity(0.5, 1); eng.sound('start', 'levelup', { vol: 0.45 }); if (!eng.fast) hud.banner(X.go, goalLine(), false, 1.4) }
  function begin(at) {
    const k = at === prog.at ? keep() : null
    game.begin(at, k)
    intro(at)
  }
  function next() { wipe(() => { game.next(); intro(game.cur) }) }
  function shop() {
    phase = 'shop'
    hudNow()
    const w = game.wallet, ups = game.ups
    hud.panel({
      title: X.shop, list: [X.wallet + ': ' + money(T, w)],
      rows: UPGRADES.map((k, i) => {
        const cost = upCost(T, ups, k), lv = ups[k] | 0
        return { key: G.isTouch ? '' : String(i + 1), text: X['up_' + k], sub: fill(X.level, { n: lv }), btn: cost == null ? X.maxed : money(T, cost), off: cost == null || w < cost, on: () => buy(k) }
      }),
      buttons: [{ text: X.next, on: next }],
    })
  }
  function buy(k) {
    if (!game.buy(k)) { eng.sound('nope', 'deny', { vol: 0.4 }); return }
    prog.wallet = game.wallet; prog.ups = game.ups; save()
    eng.sound('upgrade', 'buy', { vol: 0.6 })
    shop()
  }
  function onOver() {
    const S = game.sim.S, i = game.cur
    SND.music.intensity(0.3, 1)
    if (game.phase === 'result') {
      phase = 'result'
      prog.at = i + 1; prog.wallet = game.wallet; prog.ups = game.ups; prog.total = game.total; save()
      eng.sound('win', 'fanfare', { vol: 0.7 })
      if (Lk && Lk.juice && Lk.juice.levelUp && !eng.fast) Lk.juice.levelUp(scene.scale.width / 2, scene.scale.height * 0.4, { text: X.dayDone, sound: false })
      hud.panel({
        title: X.dayDone, stars: S.stars,
        list: [fill(X.earned, { n: money(T, S.earned) }) + ' / ' + money(T, S.goal), fill(X.served, { n: S.served }), X.wallet + ': ' + money(T, game.wallet)],
        buttons: T.upgrades ? [{ text: X.shop, on: shop }, { text: X.next, alt: true, on: next }] : [{ text: X.next, on: next }],
      })
      return
    }
    if (game.phase === 'done') {
      phase = 'done'
      const tot = game.total, rec = tot > prog.best
      prog.best = Math.max(prog.best, tot); prog.top = n - 1; prog.at = 0; prog.wallet = 0; prog.ups = {}; prog.total = 0; save()
      hud.show('none')
      flow.win({ title: X.win, subtitle: (rec ? X.newRecord + ' · ' : '') + X.money + ': ' + money(T, tot), score: tot, best: prog.best, sound: !T.sounds.win })
      return
    }
    phase = 'fail'
    eng.sound('lose', 'loss', { vol: 0.7 })
    if (rush) {
      const rec = S.earned > prog.best
      prog.best = Math.max(prog.best, S.earned); save()
      hud.panel({ title: X.lose, who: { img: icon, name: T.title, text: fill(X.served, { n: S.served }) }, list: [fill(X.earned, { n: money(T, S.earned) }), rec ? X.newRecord : fill(X.record, { n: money(T, prog.best) })], buttons: [{ text: X.retry, on: () => wipe(() => begin(0)) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
      return
    }
    hud.panel({ title: X.dayFail, who: { img: icon, name: dayTitle(i), text: fill(X.earned, { n: money(T, S.earned) }) + ' / ' + money(T, S.goal) }, list: [fill(X.served, { n: S.served })], buttons: [{ text: X.retry, on: () => wipe(() => { game.retry(); intro(game.cur) }) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
  }

  // ---------- ввод ----------
  // Мышь и палец: по предметам на экране (вид зовёт command). Клавиши: 1-7 ящики, A S D F станции, Q W E R подносы,
  // X мусор; Enter или пробел жмёт главную кнопку окна, 1-5 в окне улучшений покупают.
  G.input.bind({ go: ['Enter', 'NumpadEnter', 'Space'], ...KEYS })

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
  let acc = 0
  const H = 1 / 60
  function update(dt) {
    placeHud()
    const I = G.input
    if (hud.open) {
      if (I.pressed('go')) hud.primary()
      else for (let k = 0; k < 5; k++) if (I.pressed('s' + k)) { hud.row(k); break }
    }
    const sim = game.sim
    if (phase === 'play' && sim && !hud.open && view) {
      for (const a of ACTIONS) if (I.pressed(a)) command(actionCmd(a))
      acc = Math.min(acc + dt, H * 4)
      while (acc >= H) {
        acc -= H
        const evs = game.step(H)
        view.feel(evs)
        if (game.phase !== 'play') { onOver(); break }
      }
      // Музыка громче, когда гостей много и они торопят.
      const S = sim.S, w = S.custs.filter((c) => c.state === 'wait'), low = w.some((c) => c.pat / c.max < 0.3)
      const k = low ? 0.95 : Math.min(0.85, 0.45 + w.length * 0.12)
      if (Math.abs(k - heat) > 0.12) { heat = k; SND.music.intensity(k, 1.2) }
      hud.sync(dt, sim.snapshot(), game.cur + 1, n)
    } else {
      hud.sync(dt, null)
      if (demo && !game.sim && view && !paused) {
        const was = eng.fast
        eng.fast = true
        if ((demoT -= dt) <= 0) { demoT = 0.42; const a = demoBrain.decide(demo); if (a) { demo.command(actionCmd(a)); view.feel(demo.flush()) } }
        view.feel(demo.step(Math.min(dt, 0.05)))
        eng.fast = was
        if (demo.S.over || demo.S.t > 120) demoStart(99 + Math.floor(Math.random() * 99))
      }
    }
  }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? C.touch.join(' · ') : C.keys.join(' · '), lang: T.lang, loop, music: T.music, orientation: false,
    start() {
      if (phase === 'play' && game.sim) { intro(game.cur); return }
      const at = rush ? 0 : pickAt != null ? pickAt : prog.at
      pickAt = null
      begin(at)
    },
    mainMenu: G.title ? G.title.of(T.menu, {
      levels: rush || n < 2 ? undefined : () => Array.from({ length: n }, (_, i) => ({ locked: i > Math.max(prog.at, prog.top), cur: i === prog.at })),
      pick: (i) => { pickAt = Math.max(0, Math.min(n - 1, i | 0)) },
    }) : undefined,
    menu() { phase = 'menu'; hud.close(); hud.show('none') },
    pause() { paused = true; ext.emit('pause', { paused: true }); if (scene) scene.scene.pause() },
    resume() { paused = false; ext.emit('pause', { paused: false }); if (scene) scene.scene.resume() },
  })

  // ---------- точки проверки ----------
  // busy: полный прилавок, станции заняты; hurry: гости вот-вот уйдут; shop: окно улучшений с деньгами; last: последний день.
  function warm(sim, sec) {
    const b = makeBrain(T, 1)
    for (let k = 0, t = 0; k < sec * 60; k++) { sim.step(1 / 60); if ((t -= 1 / 60) <= 0) { t = 0.5; const a = b.decide(sim); if (a) sim.command(actionCmd(a)) } }
    let guard = 0
    while (sim.S.custs.filter((c) => c.state !== 'out').length < 3 && guard++ < 6) sim.spawn(true)
    for (let k = 0; k < 100; k++) sim.step(1 / 60)
    sim.flush()
  }
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    hud.close()
    demo = null
    if (name === 'shop' && T.upgrades) {
      game.begin(Math.min(1, n - 1), { wallet: 400 * (rush ? 1 : createSim(T, 0, {}).K), ups: { speed: 1 } })
      hud.show('level')
      shop()
      return true
    }
    const i = name === 'last' ? n - 1 : Math.min(prog.at, n - 1)
    if (name === 'shop') name = 'busy'
    game.begin(i, keep())
    phase = 'play'
    const sim = game.sim
    warm(sim, name === 'last' ? 12 : 8)
    if (name === 'hurry') for (const c of sim.S.custs) if (c.state === 'wait') c.pat = c.max * 0.22
    if (view) view.build(sim)
    hud.show('level')
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же клавиши, что у игрока ----------
  G.test.state(() => {
    const s = game.sim ? game.sim.snapshot() : null
    return {
      mode: T.mode, kind: T.kind, phase, day: game.cur + 1, days: n, progress: prog.at, best: prog.best, wallet: game.wallet, ups: game.ups,
      earned: s && s.earned, goal: s && s.goal, served: s && s.served, angry: game.sim ? game.sim.S.angry : 0, combo: s && s.combo, lives: s && s.lives,
      waiting: game.sim ? game.sim.S.custs.filter((c) => c.state === 'wait').length : 0, left: s && s.left,
      danger: !!(game.sim && game.sim.S.custs.some((c) => c.state === 'wait' && c.pat / c.max < 0.3)),
      won: phase === 'done', lost: false, warnings: warnings.slice(0, 4),
    }
  })
  function botUp() {
    const ups = game.ups, w = game.wallet
    for (const k of BOT_UPS) { const c = upCost(T, ups, k); if (c != null && c <= w) return UPGRADES.indexOf(k) }
    return -1
  }
  G.test.autoplay(async (bot) => {
    const skill = bot.skill == null ? 1 : bot.skill
    auto = true
    let brain = null, ref = null
    for (let k = 0; k < 400000; k++) {
      if (phase === 'done') return 'win'
      if (flow.state !== 'play') { await bot.wait(80); continue }
      if (hud.open) {
        if (phase === 'shop') { const i = botUp(); if (i >= 0) { await bot.press('s' + i, 60); await bot.wait(160); continue } }
        await bot.press('go', 60); await bot.wait(220); continue
      }
      const sim = game.sim
      if (phase !== 'play' || !sim) { await bot.wait(120); continue }
      if (sim.S.over) { await bot.wait(60); continue }
      if (!brain || ref !== sim) { brain = makeBrain(T, skill); ref = sim }
      const a = brain.decide(sim)
      if (a) await bot.press(a, 50)
      await bot.wait(a ? 110 : 140)
    }
    return phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, phaser, eng, focus, game, reset() { prog = { at: 0, top: 0, best: 0, wallet: 0, total: 0, ups: {} }; save() } })
  const live = { mode: () => phase, view: () => view, scene: () => scene, sim: () => game.sim, prog: () => prog, demo: () => demo, auto: () => auto }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default shop2d
