/*
 * genre-lane2d.js: движок «дорога сверху» для бесплатных игр Golem (задание 2d-engines, движок A, 03.12.2026). Дорога
 * строго сверху, своя машина, полосы, попутный и встречный трафик; три режима темы: гонка на время по этапам
 * (mode: 'race'), уворачивайся и уезжай как можно дальше ('dodge', рекорд), погоня ('chase': полиция таранит и ставит
 * заслоны, угон машин на ходу, уйти до укрытия, продержаться или угнать N машин).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script>
 *   import { lane2d } from '/lib/golem-kit@1/genre-lane2d.js'
 *   const game = lane2d({ theme: { mode, title, lang, style, setting, goal, stages, road, time, weather, car, traffic, police, steal, pickups, obstacles, texts, music, sounds } })
 *
 * Тема проверяется genre-lane2d-theme.js, игра без DOM genre-lane2d-sim.js, ход по этапам и свой код игры
 * genre-lane2d-run.js, бот genre-lane2d-bot.js, вид genre-lane2d-view.js (рисунки genre-lane2d-art.js), экран
 * genre-lane2d-hud.js. Здесь: загрузка Phaser, look2d и листов (машины, деревья сверху, дома), если их нет; сцена под
 * телефон и компьютер; ввод с клавиш, мыши (зажми и веди) и Golem.touch (джойстик, нитро, угон); окна перед этапом и
 * после; рекорд и открытые этапы в Golem.store; меню и музыка Golem.flow; звук мотора и сирены; Golem.test.state,
 * точки проверки и встроенный Golem.test.autoplay (те же кнопки, что у игрока).
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-lane2d-run.js.
 */
import { normalizeTheme, fill, goalLine, stageGoal } from './genre-lane2d-theme.js'
import { makeExt, makeApi, createGame, makeTicker } from './genre-lane2d-run.js'
import { makeBrain, keysToInput } from './genre-lane2d-bot.js'
import { makeView } from './genre-lane2d-view.js'
import { makeHud } from './genre-lane2d-hud.js'
import { carIcon } from './genre-lane2d-art.js'
import { BASE, createSim } from './genre-lane2d-sim.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['half', 'danger', 'cops', 'last']

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('lane2d: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
}

export function lane2d(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('lane2d: include /lib/golem-kit@1/golem-kit.js first')
  const raw = opts && opts.theme !== undefined ? opts.theme : opts
  const { theme: T, warnings } = normalizeTheme(raw)
  // Выключатели графики Phaser 4 (look2d-*.js) и главное меню (golem-title.js) как есть.
  if (raw && typeof raw === 'object') { for (const k of ['light', 'post', 'noise', 'sprites', 'trees2d']) if (typeof raw[k] === 'boolean') T[k] = raw[k]; if (raw.menu !== undefined) T.menu = raw.menu }
  if (warnings.length) console.warn('[lane2d] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  const ext = makeExt(console)
  let game = null
  const api = Object.assign(makeApi(ext, () => game), { theme: T, warnings })
  globalThis.__lane2d = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && (!RETRO.has(T.style) || G.retro)
  const sheets = () => (G.flora2d && T.trees2d !== false ? G.flora2d.ready({ flora: 'top', town: true, cars: true }).catch(() => false) : null)
  api.ready = (ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T)).then(sheets).then(() => run(G, T, warnings, api, ext, (g) => { game = g }, opts.seed)).catch((e) => { console.error('[lane2d]', e) })
  return api
}

function run(G, T, warnings, api, ext, setGame, seed0) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, mode = T.mode
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const icons = { car: carIcon(T, look, 96).toDataURL() }
  const hud = makeHud(T, look, icons)
  ext.bindHud((id, t) => hud.line(id, t))
  const endless = T.goal.type === 'endless'

  // ---------- прогресс ----------
  let hsh = 7
  for (const ch of T.title + T.mode + T.stages + T.goal.type) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'lane2d-' + hsh.toString(36)
  const readProg = () => { const v = G.store.get(KEY, null), n = T.stages - 1; return v && typeof v === 'object' ? { at: Math.max(0, Math.min(n, v.at | 0)), best: Math.max(0, v.best | 0), top: Math.max(0, Math.min(n, v.top | 0)) } : { at: 0, best: 0, top: 0 } }
  let prog = readProg(), pickAt = null
  const save = () => { prog.top = Math.max(prog.top, prog.at); G.store.set(KEY, { at: prog.at, best: prog.best, top: prog.top }) }

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const eng = { fast: false, low: false }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  eng.banner = (a, b, bad, sec) => { if (!eng.fast) hud.banner(a, b, bad, sec) }
  eng.toast = (t, sec) => { if (!eng.fast && t) hud.toast(t, sec) }
  let motor = null, heat = 0.5
  const motorSet = (v, boost) => { if (!SND.engine) return; if (!motor) motor = SND.engine({ kind: 'car', vol: 0.8 }); motor.set(v, boost) }

  // ---------- игра ----------
  let scene = null, view = null, brain = null, phase = 'menu', paused = false
  // Меню: за ним машина едет сама (бот), чтобы фон был живым.
  let demo = null, demoBrain = null
  const game = createGame(T, ext, {
    seed: seed0 || T.seed,
    add: (obj, at) => (view ? view.add(obj, at) : null),
    say: (t) => eng.toast(t, 1.8),
    onStage: (sim) => { brain = null; if (view) view.build(sim) },
  })
  setGame(game)
  const stageTitle = (i) => (T.stages > 1 ? fill(X.stage, { n: i + 1 }) : T.title)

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
    constructor() { super('lane2d') }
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
    const air = eng.low ? false : T.weather === 'rain' ? 'rain' : T.weather === 'snow' ? 'snow' : T.setting === 'desert' ? 'dust' : undefined
    const L = G.look2d(sc, { bg: 'floor', flora: T.trees2d === false ? false : 'top', air })
    if (L.juice && L.juice.side) L.juice.side(false)
    view = makeView(sc, L, T, eng)
    // Туман: светлая дымка сверху экрана (дорога впереди хуже видна).
    // С запасом по краям: камера на скорости отъезжает.
    if (T.weather === 'fog') { const g = sc.add.graphics().setScrollFactor(0).setDepth(885), q = view.pad; for (let i = 0; i < 12; i++) { g.fillStyle(0xdfe6ee, 0.07); g.fillRect(-q.x, -q.y, sc.scale.width + q.x * 2, q.y + sc.scale.height * (0.62 - i * 0.04)) } }
    if (game.sim) view.build(game.sim)
    else { demo = createSim(T, 0, { seed: 99 }); demoBrain = makeBrain(T, 1); view.build(demo) }
    if (paused) sc.scene.pause()
  }

  // ---------- окна ----------
  function intro(i, again) {
    phase = 'intro'
    if (again) game.retry(); else game.startStage(i)
    game.phase = 'intro'
    hud.show('level')
    SND.music.intensity(0.35, 1)
    const n = stageGoal(T, i)
    hud.panel({
      title: stageTitle(i), who: { img: icons.car, name: game.sim.S.P.name, text: goalLine(T, i) },
      list: [].concat(endless && prog.best ? [fill(X.record, { n: prog.best })] : [], i === 0 ? [X.intro] : [], n.type === 'time' ? [X.time + ': ' + n.time + ' s'] : []),
      buttons: [{ text: X.play, on: play }],
    })
  }
  function play() { phase = 'play'; game.phase = 'play'; heat = 0.5; SND.music.intensity(0.55, 1); eng.sound('start', 'horn', { vol: 0.4 }); if (!eng.fast) hud.banner(X.go, goalLine(T, game.cur), false, 1.4) }
  function onOver() {
    const S = game.sim.S, i = game.cur, last = i >= T.stages - 1
    if (motor) motor.set(0, false)
    if (endless) {
      const rec = S.dist > prog.best
      if (rec) { prog.best = S.dist; save() }
      phase = 'fail'
      eng.sound('lose', 'loss', { vol: 0.7 })
      hud.panel({ title: rec ? X.newRecord : X.wrecked, who: { img: icons.car, name: S.P.name, text: S.dist + ' ' + X.meters }, list: [fill(X.record, { n: prog.best }), X.score + ': ' + Math.round(S.score)], buttons: [{ text: X.retry, on: () => intro(0) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
      return
    }
    if (S.won) {
      if (!last) { prog.at = Math.max(prog.at, i + 1); save() }
      if (last) { phase = 'done'; const tot = game.total; prog.best = Math.max(prog.best, tot.score); prog.top = T.stages - 1; prog.at = 0; save(); hud.show('none'); flow.win({ title: X.win, subtitle: (S.why === 'safe' ? X.safe + ' · ' : '') + X.score + ': ' + tot.score, score: tot.score, best: prog.best, sound: !T.sounds.win }); return }
      phase = 'result'
      eng.sound('win', 'fanfare', { vol: 0.7 })
      hud.panel({ title: S.why === 'safe' ? X.safe : X.cleared, who: { img: icons.car, name: S.P.name, text: X.score + ': ' + Math.round(S.score) }, list: [S.dist + ' ' + X.meters + (S.stolen ? ' · 🔑 ' + S.stolen : '') + (S.cash ? ' · ' + X.cash + ': ' + S.cash : '')], buttons: [{ text: X.next, on: () => intro(i + 1) }, { text: X.retry, alt: true, on: () => intro(i) }] })
    } else {
      phase = 'fail'
      eng.sound(S.why === 'busted' ? 'busted' : 'lose', S.why === 'busted' ? 'siren' : 'loss', { vol: 0.7 })
      SND.music.intensity(0.3, 1)
      const title = S.why === 'time' ? X.outTime : S.why === 'busted' ? X.busted : S.why === 'fuel' ? X.outFuel : S.why === 'act' ? X.lose : X.wrecked
      hud.panel({ title, who: { img: icons.car, name: S.P.name, text: goalLine(T, i) }, list: [S.dist + ' ' + X.meters], buttons: [{ text: X.retry, on: () => intro(i, true) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
    }
  }

  // ---------- ввод ----------
  G.input.bind({ nitro: ['ShiftLeft', 'ShiftRight', 'Space'], steal: ['KeyE', 'KeyF', 'KeyQ'], go: ['Enter', 'NumpadEnter'] })
  const pad = G.touch ? G.touch({ joystick: 'left', buttons: [].concat(T.pickups.includes('nitro') ? [{ action: 'nitro', icon: 'dash', size: 88 }] : [], T.steal ? [{ action: 'steal', icon: 'swap', size: 76 }] : []) }) : null
  function readInput() {
    const I = G.input, a = I.axis()
    const inp = { steer: Math.abs(a.x) > 0.15 ? a.x : 0, gas: a.y < -0.3 ? 1 : a.y > 0.3 ? -1 : 0, nitro: I.pressed('nitro'), steal: I.pressed('steal') }
    // Мышь: зажал и ведёшь, машина едет к точке.
    const p = scene && scene.input && scene.input.activePointer
    // У Phaser нет pointerType у мыши (событие mousemove), поэтому раньше мышь не работала вовсе: мышь узнаём по wasTouch.
    if (p && p.isDown && !inp.steer && !p.wasTouch && !G.isTouch && view) inp.aimX = view.toRoadX(p.x)
    return inp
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
  const H = 1 / 60, tick = makeTicker(H)
  function update(dt) {
    placeHud()
    const I = G.input
    if (hud.open && (I.pressed('go') || (I.pressed('nitro') && phase !== 'play'))) hud.primary()
    const sim = game.sim
    if (phase === 'play' && sim && !hud.open && view) {
      // Nitro and steal are taps: they wait for the nearest step (see makeTicker).
      const { nitro, steal, ...hold } = readInput()
      tick.frame(dt, [{ ...hold, nitro: false, steal: false }], [{ nitro, steal }], ([inp]) => {
        const evs = game.step(H, inp)
        view.feel(evs)
        if (game.phase !== 'play') { onOver(); return false }
      })
      const S = sim.S, P = S.P
      motorSet(Math.min(1.2, P.v / BASE.nitro), P.boost > 0)
      // Музыка громче, когда полиция рядом или время на исходе.
      const k = S.cops.some((c) => c.state === 'chase' && Math.abs(c.y - P.y) < 8) ? 1 : S.goal.type === 'time' && S.timeLeft < 15 ? 0.9 : 0.55 + Math.min(0.3, P.v / 70)
      if (Math.abs(k - heat) > 0.12) { heat = k; SND.music.intensity(k, 1.2) }
      hud.sync(dt, sim.snapshot(), game.cur + 1, T.stages, endless ? prog.best : 0)
      if (pad && pad.set) { if (T.pickups.includes('nitro')) pad.set('nitro', { cooldown: P.nitro > 0 ? 0 : 1 }); if (T.steal) pad.set('steal', { cooldown: sim.stealable() ? 0 : 1 }) }
    } else {
      hud.sync(dt, null); if (motor) motor.set(0, false); tick.idle()
      if (demo && !game.sim && view && !paused) { demo.step(Math.min(dt, 0.05), keysToInput(demoBrain.decide(demo), {})); if (demo.S.over) { demo = createSim(T, 0, { seed: 99 + Math.floor(Math.random() * 99) }); demoBrain = makeBrain(T, 1); view.build(demo) } }
    }
  }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: false,
    start() {
      if (phase === 'play' && game.sim) { intro(game.cur); return }
      if (phase === 'done') prog.at = 0
      ext.emit('start', { mode, stages: T.stages })
      const at = pickAt != null ? pickAt : prog.at
      pickAt = null
      intro(endless ? 0 : at)
    },
    // Главное меню: этапы (открытые до дальнего пройденного), старт с выбранного.
    mainMenu: G.title ? G.title.of(T.menu, {
      levels: endless || T.stages < 2 ? undefined : () => Array.from({ length: T.stages }, (_, i) => ({ locked: i > Math.max(prog.at, prog.top), cur: i === prog.at })),
      pick: (i) => { pickAt = Math.max(0, Math.min(T.stages - 1, i | 0)) },
    }) : undefined,
    menu() { phase = 'menu'; hud.close(); hud.show('none'); if (motor) motor.set(0, false) },
    pause() { paused = true; ext.emit('pause', { paused: true }); if (motor) motor.set(0, false); if (scene) scene.scene.pause() },
    resume() { paused = false; ext.emit('pause', { paused: false }); if (scene) scene.scene.resume() },
  })

  // ---------- точки проверки ----------
  // half: середина этапа, danger: машина почти разбита, cops: розыск 3 и полиция рядом (без полиции как danger),
  // last: последний этап с начала.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    const n = T.stages, i = name === 'last' ? n - 1 : Math.min(prog.at, n - 1)
    hud.close()
    game.startStage(i); phase = 'play'; game.phase = 'play'
    const sim = game.sim, g = sim.goal
    if (name === 'half' || name === 'danger' || name === 'cops') sim.place(g.distance ? g.distance * 0.5 : 600)
    if (name === 'half' && g.type === 'time') sim.S.timeLeft = g.time * 0.55
    if (name === 'danger' || (name === 'cops' && !T.police.on)) sim.S.P.hp = Math.max(1, Math.round(sim.S.P.max * 0.25))
    if (name === 'cops' && T.police.on) { sim.S.heat = 3; for (let k = 0; k < 2; k++) sim.spawnCop() }
    if (view) view.build(sim)
    hud.show('level')
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => {
    const s = game.sim ? game.sim.snapshot() : null
    return {
      mode, phase, stage: game.cur + 1, stages: T.stages, progress: prog.at, best: prog.best,
      hp: s && s.hp, max: s && s.max, fuel: s && s.fuel, nitro: s && s.nitro, speed: s && s.speed, dist: s && s.dist, need: s && s.need, timeLeft: s && s.timeLeft,
      score: s && s.score, stolen: s && s.stolen, heat: s && s.heat, cops: s && s.cops, lane: s && s.lane, x: s && Math.round(s.x * 10) / 10,
      stageWon: !!(s && s.won), stageLost: !!(s && s.lost), danger: !!(s && (s.hp < s.max * 0.3 || s.cops > 0)),
      won: phase === 'done' || (endless && !!s && s.dist >= 1500), lost: false, warnings: warnings.slice(0, 4),
    }
  })
  G.test.autoplay(async (bot) => {
    const skill = bot.skill == null ? 1 : bot.skill
    const held = {}
    const hold = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    let simRef = null
    for (let k = 0; k < 400000; k++) {
      if (phase === 'done') return 'win'
      const sim = game.sim
      if (endless && sim && sim.S.dist >= 1500) return 'win'
      if (flow.state !== 'play') { await bot.wait(80); continue }
      if (phase !== 'play' || hud.open || !sim) { for (const a in held) hold(a, false); await bot.press('go', 60); await bot.wait(200); continue }
      if (sim.S.over) { await bot.wait(60); continue }
      if (!brain || simRef !== sim) { brain = makeBrain(T, skill); simRef = sim }
      const keys = brain.decide(sim)
      for (const a of ['left', 'right', 'up', 'down']) hold(a, keys[a])
      if (keys.nitro && !held.nitroSent) { held.nitroSent = true; bot.press('nitro', 50) } else if (!keys.nitro) held.nitroSent = false
      if (keys.steal && !held.stealSent) { held.stealSent = true; bot.press('steal', 50) } else if (!keys.steal) held.stealSent = false
      await bot.wait(16)
    }
    return phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, phaser, eng, focus, pad, game, keysToInput, reset() { prog = { at: 0, best: 0, top: 0 }; save() } })
  const live = { mode: () => phase, view: () => view, scene: () => scene, sim: () => game.sim, prog: () => prog }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default lane2d
