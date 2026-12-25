/*
 * genre-tanks2d.js: движок «танки сверху» для бесплатных игр Golem (задание 2d-engines, движок B, 03.12.2026). Арена
 * клетками строго сверху, рушимые стены (кирпич крошится, сталь держит), корпус и башня поворачиваются отдельно,
 * снаряды (рикошет от стали по теме), враги-танки с укрытиями, волны, подборы, штабы, туман войны по теме, двое на
 * одной клавиатуре по теме. Четыре режима темы: бой волнами (mode: 'battle'), защита штаба ('defend'), штурм
 * вражеского штаба ('assault'), дуэль раундами ('duel': двое или ты против танка-бота).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/phaser@4.2.1/phaser.min.js"></script>
 *   <script src="/lib/golem-kit@1/look2d.js"></script>
 *   import { tanks2d } from '/lib/golem-kit@1/genre-tanks2d.js'
 *   const game = tanks2d({ theme: { mode, title, lang, style, setting, goal, stages, players, arena, fog, ricochet, time, weather, tank, tank2, enemies, pickups, difficulty, texts, music, sounds } })
 *
 * Тема проверяется genre-tanks2d-theme.js, арена genre-tanks2d-map.js, игра без DOM genre-tanks2d-sim.js (враги
 * genre-tanks2d-ai.js), ход по этапам и свой код игры genre-tanks2d-run.js, бот genre-tanks2d-bot.js, вид
 * genre-tanks2d-view.js (рисунки и танки стопкой срезов genre-tanks2d-art.js), экран genre-tanks2d-hud.js. Здесь:
 * загрузка Phaser, look2d и листов (постройки, деревья сверху), если их нет; сцена под телефон и компьютер; ввод
 * (один: WASD или стрелки, мышь наводит башню, щелчок или пробел стреляет; двое: WASD и пробел против стрелок и Enter;
 * телефон: джойстик и кнопка огня, башня наводится сама); окна перед этапом и после, шторка между этапами и раундами;
 * рекорд и открытые этапы в Golem.store; меню и музыка Golem.flow; звук мотора; Golem.test.state, точки проверки и
 * встроенный Golem.test.autoplay (те же кнопки, что у игрока; второго игрока ведёт ИИ).
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-tanks2d-run.js.
 */
import { normalizeTheme, fill, goalLine, controlsOf } from './genre-tanks2d-theme.js'
import { makeExt, makeApi, createGame, makeTicker } from './genre-tanks2d-run.js'
import { makeBrain, keysToInput } from './genre-tanks2d-bot.js'
import { makeView } from './genre-tanks2d-view.js'
import { makeHud } from './genre-tanks2d-hud.js'
import { tankIcon } from './genre-tanks2d-art.js'
import { createSim } from './genre-tanks2d-sim.js'
import { arenaFor } from './genre-tanks2d-map.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['half', 'danger', 'boss', 'last']

function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('tanks2d: cannot load ' + src)); document.head.appendChild(s) }) }
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras()
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
}

export function tanks2d(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('tanks2d: include /lib/golem-kit@1/golem-kit.js first')
  const raw = opts && opts.theme !== undefined ? opts.theme : opts
  const { theme: T, warnings } = normalizeTheme(raw)
  if (raw && typeof raw === 'object') { for (const k of ['light', 'post', 'noise', 'sprites', 'trees2d']) if (typeof raw[k] === 'boolean') T[k] = raw[k]; if (raw.menu !== undefined) T.menu = raw.menu }
  // Телефон вертикально: арена малая, иначе клетка меньше 18 точек.
  T.arena.size = arenaFor(T.arena.size, globalThis.innerWidth, globalThis.innerHeight)
  if (warnings.length) console.warn('[tanks2d] theme: ' + warnings.join('; '))
  document.documentElement.lang = T.lang
  document.title = T.title
  const ext = makeExt(console)
  let game = null
  const api = Object.assign(makeApi(ext, () => game), { theme: T, warnings })
  globalThis.__tanks2d = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && (!RETRO.has(T.style) || G.retro)
  const sheets = () => (G.flora2d && T.trees2d !== false ? G.flora2d.ready({ flora: 'top', town: true }).catch(() => false) : null)
  api.ready = (ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T)).then(sheets).then(() => run(G, T, warnings, api, ext, (g) => { game = g }, opts.seed)).catch((e) => { console.error('[tanks2d]', e) })
  return api
}

function run(G, T, warnings, api, ext, setGame, seed0) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, mode = T.mode, duel = mode === 'duel'
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const icons = { p1: tankIcon(T, look, 96, T.tank.color).toDataURL(), p2: tankIcon(T, look, 96, T.tank2.color).toDataURL(), foe: tankIcon(T, look, 96, T.enemies.color, 'heavy').toDataURL() }
  const hud = makeHud(T, look, icons)
  ext.bindHud((id, t) => hud.line(id, t))
  const C = controlsOf(T)

  // ---------- прогресс ----------
  let hsh = 7
  for (const ch of T.title + T.mode + T.stages + T.players) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'tanks2d-' + hsh.toString(36)
  const readProg = () => { const v = G.store.get(KEY, null), n = T.stages - 1; return v && typeof v === 'object' ? { at: Math.max(0, Math.min(n, v.at | 0)), best: Math.max(0, v.best | 0), top: Math.max(0, Math.min(n, v.top | 0)) } : { at: 0, best: 0, top: 0 } }
  let prog = readProg(), pickAt = null
  const save = () => { prog.top = Math.max(prog.top, prog.at); G.store.set(KEY, { at: prog.at, best: prog.best, top: prog.top }) }

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  if (SND.bank) SND.bank.load('boom hits motor')
  const eng = { fast: false, low: false }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }
  eng.banner = (a, b, bad, sec) => { if (!eng.fast) hud.banner(a, b, bad, sec) }
  eng.toast = (t, sec) => { if (!eng.fast && t) hud.toast(t, sec) }
  let motor = null, heat = 0.5
  const motorSet = (v) => { if (!SND.engine) return; if (!motor) motor = SND.engine({ kind: 'tank', vol: 0.55 }); motor.set(v, false) }

  // ---------- игра ----------
  let scene = null, view = null, Lk = null, brain = null, phase = 'menu', paused = false, auto = false, roundT = 0
  let demo = null, demoBrains = null
  const game = createGame(T, ext, {
    seed: seed0 || T.seed,
    add: (obj, at) => (view ? view.add(obj, at) : null),
    say: (t) => eng.toast(t, 1.8),
    onStage: (sim) => { brain = null; botP2(sim); if (view) view.build(sim) },
  })
  setGame(game)
  const stageTitle = (i) => (T.stages > 1 ? fill(X.stage, { n: i + 1 }) : T.title)
  const P1 = () => game.sim.players[0]
  // Второго игрока ведёт ИИ: под ботом проверки и на телефоне (двое на одном экране не помещаются).
  function botP2(sim) { const p = sim && sim.players[1]; if (p) p.botDrive = auto || !!G.isTouch }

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
    constructor() { super('tanks2d') }
    create() { onCreate(this) }
    update(t, d) { if (view && (game.sim || demo)) view.update((d / 1000) * (G.time ? G.time.scale : 1)) }
  }
  const d0 = dims()
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.ground || look.palette.horizon, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const phaser = new Ph.Game(cfg)
  // Мышь над игрой: башня держит указатель, пока он над холстом (без срока: раньше через 2,5 с без движения мыши
  // башня сама уходила к корпусу, и казалось, что управление меняется на ходу). Ушла с холста: автоприцел.
  let mouseOn = false
  function onCreate(sc) {
    scene = sc
    eng.low = !!(G.quality && G.quality.tier === 'low')
    const air = eng.low ? false : T.weather === 'rain' ? 'rain' : T.weather === 'snow' ? 'snow' : T.weather === 'dust' ? 'dust' : undefined
    const L = G.look2d(sc, { bg: 'floor', flora: T.trees2d === false ? false : 'top', air, time: T.time !== 'day' ? T.time : undefined })
    Lk = L
    if (L.juice && L.juice.side) L.juice.side(false)
    if (T.setting === 'desert' && L.post && L.post.heat && !eng.low) L.post.heat({ amp: 0.0015, strength: 0.4 })
    view = makeView(sc, L, T, eng)
    // У Phaser нет pointerType у мыши (события mousemove): мышь узнаём по wasTouch.
    sc.input.on('pointermove', (p) => { if (!p.wasTouch) mouseOn = true })
    sc.input.on('gameout', () => { mouseOn = false })
    if (!G.isTouch && sc.game.canvas) sc.game.canvas.style.cursor = 'crosshair'
    if (game.sim) view.build(game.sim)
    else demoStart(99)
    if (paused) sc.scene.pause()
  }
  // Меню: за ним бой идёт сам (боты), чтобы фон был живым.
  function demoStart(seed) {
    demo = createSim(T, 0, { seed })
    for (const p of demo.players) p.botDrive = true
    demoBrains = null
    view.build(demo)
  }
  const wipe = (fn) => { if (Lk && Lk.post && Lk.post.wipe && !eng.fast) Lk.post.wipe({ dir: 'right', ms: 360 }, fn); else fn() }

  // ---------- окна ----------
  function intro(i, again) {
    phase = 'intro'
    demo = null
    if (again === 'fresh') { if (!game.sim) game.startStage(i) } else if (again) game.retry(); else game.startStage(i)
    game.phase = 'intro'
    hud.show('level')
    SND.music.intensity(0.35, 1)
    const tips = G.isTouch ? C.touch : C.keys
    hud.panel({
      title: stageTitle(i), who: { img: icons.p1, name: P1().name, text: goalLine(T, i) },
      list: [].concat(prog.best && !duel ? [fill(X.record, { n: prog.best })] : [], i === 0 ? [X.intro] : [], tips.slice(0, 3)),
      buttons: [{ text: X.play, on: play }],
    })
  }
  function play() { phase = 'play'; game.phase = 'play'; heat = 0.5; SND.music.intensity(0.55, 1); eng.sound('start', 'levelup', { vol: 0.45 }); if (!eng.fast) hud.banner(X.go, goalLine(T, game.cur), false, 1.4) }
  function onOver() {
    const S = game.sim.S, i = game.cur, last = i >= T.stages - 1
    if (motor) motor.set(0, false)
    if (duel) {
      const w = game.wins, need = T.goal.rounds
      const name = S.winner === 0 ? P1().name : S.winner === 1 ? (game.sim.players[1] || S.tanks.find((t) => t.team === 1)).name : ''
      if (game.phase === 'round') {
        phase = 'round'; roundT = 2.2
        eng.banner(S.winner < 0 ? X.draw : fill(X.roundWin, { name }), w[0] + ' : ' + w[1], S.winner === 1 && T.players < 2, 1.8)
        eng.sound(S.winner === 0 || T.players === 2 ? 'win' : 'lose', S.winner === 0 || T.players === 2 ? 'gem' : 'deny', { vol: 0.6 })
        return
      }
      phase = 'done'
      const won = w[0] >= need
      if (won || T.players === 2) { hud.show('none'); flow.win({ title: fill(X.duelWin, { name }), subtitle: X.round + ' ' + w[0] + ' : ' + w[1], score: w[0], sound: !T.sounds.win }); return }
      phase = 'fail'
      eng.sound('lose', 'loss', { vol: 0.7 })
      hud.panel({ title: X.lose, who: { img: icons.p2, name, text: w[0] + ' : ' + w[1] }, list: [goalLine(T, 0)], buttons: [{ text: X.retry, on: () => wipe(() => { game.begin(0); intro(0, 'fresh') }) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
      return
    }
    if (S.won) {
      if (!last) { prog.at = Math.max(prog.at, i + 1); save() }
      if (last) {
        phase = 'done'
        const tot = game.total, rec = tot.score > prog.best
        prog.best = Math.max(prog.best, tot.score); prog.top = T.stages - 1; prog.at = 0; save()
        hud.show('none')
        flow.win({ title: X.win, subtitle: (rec ? X.newRecord + ' · ' : '') + X.score + ': ' + tot.score, score: tot.score, best: prog.best, sound: !T.sounds.win })
        return
      }
      phase = 'result'
      eng.sound('win', 'fanfare', { vol: 0.7 })
      hud.panel({ title: S.why === 'hq' ? X.hqDown : X.cleared, who: { img: icons.p1, name: P1().name, text: X.score + ': ' + Math.round(S.score) }, list: [X.enemies + ': ' + S.kills], buttons: [{ text: X.next, on: () => wipe(() => intro(i + 1)) }, { text: X.retry, alt: true, on: () => wipe(() => intro(i)) }] })
    } else {
      phase = 'fail'
      const tot = game.total
      if (tot.score > prog.best) { prog.best = tot.score; save() }
      eng.sound('lose', 'loss', { vol: 0.7 })
      SND.music.intensity(0.3, 1)
      const title = S.why === 'base' ? X.baseLost : S.why === 'act' ? X.lose : X.destroyed
      hud.panel({ title, who: { img: icons.foe, name: P1().name, text: goalLine(T, i) }, list: [X.score + ': ' + tot.score, fill(X.record, { n: prog.best })], buttons: [{ text: X.retry, on: () => wipe(() => intro(i, true)) }, { text: X.menu, alt: true, on: () => flow.menu() }] })
    }
  }

  // ---------- ввод ----------
  // Один: WASD или стрелки, огонь пробел, F, J или щелчок; двое: WASD и пробел против стрелок и Enter (правый Shift).
  G.input.bind({ fire: ['Space', 'KeyF', 'KeyJ', 'Mouse0'], go: ['Enter', 'NumpadEnter'],
    a_l: ['KeyA'], a_r: ['KeyD'], a_u: ['KeyW'], a_d: ['KeyS'], a_f: ['Space', 'KeyF', 'ShiftLeft'],
    b_l: ['ArrowLeft'], b_r: ['ArrowRight'], b_u: ['ArrowUp'], b_d: ['ArrowDown'], b_f: ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0', 'Slash'] })
  const pad = G.touch ? G.touch({ joystick: 'left', buttons: C.buttons }) : null
  const twoKeys = () => T.players === 2 && !auto && !G.isTouch
  function axisOf(p) {
    const I = G.input
    let x = (I.down(p + '_r') ? 1 : 0) - (I.down(p + '_l') ? 1 : 0), y = (I.down(p + '_d') ? 1 : 0) - (I.down(p + '_u') ? 1 : 0)
    const l = Math.hypot(x, y)
    if (l > 1) { x /= l; y /= l }
    return { mx: x, my: y }
  }
  function readInputs() {
    const I = G.input
    if (twoKeys()) return [{ ...axisOf('a'), fire: I.down('a_f') }, { ...axisOf('b'), fire: I.down('b_f') }]
    const a = I.axis(), inp = { mx: a.x, my: a.y, fire: I.down('fire') }
    // Мышь: башня к указателю, пока он над игрой (без мыши башня ищет врага сама).
    const p = scene && scene.input && scene.input.activePointer
    if (p && view && !auto && !G.isTouch && mouseOn) {
      const w = view.toWorld(p.x, p.y), me = P1()
      if (me && me.alive) inp.aim = Math.atan2(w.y - me.y, w.x - me.x)
    }
    return [inp, {}]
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
  // A short tap or click of fire between two steps still shoots (see makeTicker).
  const tapsOf = () => { const I = G.input; return twoKeys() ? [{ fire: I.pressed('a_f') }, { fire: I.pressed('b_f') }] : [{ fire: I.pressed('fire') }, {}] }
  function update(dt) {
    placeHud()
    const I = G.input
    if (hud.open && I.pressed('go')) hud.primary()
    const sim = game.sim
    if (phase === 'round' && (roundT -= dt) <= 0) { phase = 'wipe'; wipe(() => { game.nextRound(); phase = 'play'; game.phase = 'play'; if (!eng.fast) hud.banner(X.round + ' ' + (game.round + 1), game.wins.join(' : '), false, 1.2) }) }
    if (phase === 'play' && sim && !hud.open && view) {
      tick.frame(dt, readInputs(), tapsOf(), (inps) => {
        const evs = game.step(H, inps)
        view.feel(evs)
        if (game.phase !== 'play') { onOver(); return false }
      })
      const S = sim.S, me = sim.players[0]
      motorSet(me && me.alive ? Math.min(1, 0.25 + Math.abs(me.v) / 4) : 0)
      // Музыка громче, когда врагов много или босс.
      const foes = S.tanks.filter((t) => t.alive && t.team === 1).length
      const k = S.boss ? 1 : Math.min(0.95, 0.5 + foes * 0.08)
      if (Math.abs(k - heat) > 0.12) { heat = k; SND.music.intensity(k, 1.2) }
      hud.sync(dt, sim.snapshot(), game.cur + 1, T.stages, game.wins)
      if (pad && pad.set && me) pad.set('fire', { cooldown: me.cd > 0 ? Math.min(1, me.cd / me.reload) : 0 })
    } else {
      hud.sync(dt, null); if (motor) motor.set(0, false); tick.idle()
      if (demo && !game.sim && view && !paused) {
        const evs = demo.step(Math.min(dt, 0.05), [{}, {}]), was = eng.fast
        eng.fast = true; view.feel(evs.filter((e) => e.type === 'wall')); eng.fast = was
        if (demo.S.over || demo.S.t > 90) demoStart(99 + Math.floor(Math.random() * 99))
      }
    }
  }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: G.isTouch ? C.touch.join(' · ') : C.keys.join(' · '), lang: T.lang, loop, music: T.music, orientation: false,
    start() {
      if (phase === 'play' && game.sim) { intro(game.cur); return }
      if (phase === 'done') prog.at = 0
      const at = duel ? 0 : pickAt != null ? pickAt : prog.at
      pickAt = null
      game.begin(at)
      intro(at, 'fresh')
    },
    mainMenu: G.title ? G.title.of(T.menu, {
      levels: duel || T.stages < 2 ? undefined : () => Array.from({ length: T.stages }, (_, i) => ({ locked: i > Math.max(prog.at, prog.top), cur: i === prog.at })),
      pick: (i) => { pickAt = Math.max(0, Math.min(T.stages - 1, i | 0)) },
    }) : undefined,
    menu() { phase = 'menu'; hud.close(); hud.show('none'); if (motor) motor.set(0, false) },
    pause() { paused = true; ext.emit('pause', { paused: true }); if (motor) motor.set(0, false); if (scene) scene.scene.pause() },
    resume() { paused = false; ext.emit('pause', { paused: false }); if (scene) scene.scene.resume() },
  })

  // ---------- точки проверки ----------
  // half: середина этапа (волна посередине), danger: свой танк почти разбит, boss: босс на арене, last: последний этап.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    const n = T.stages, i = name === 'last' ? n - 1 : Math.min(prog.at, n - 1)
    hud.close()
    demo = null
    game.begin(i); phase = 'play'; game.phase = 'play'
    const sim = game.sim, S = sim.S
    if (name === 'half' && S.waves > 1) { S.queue = []; sim.startWave(Math.floor(S.waves / 2)) }
    if (name === 'danger') { const p = sim.players[0]; p.hp = Math.max(1, Math.round(p.max * 0.25)) }
    if (name === 'boss' && !duel) sim.spawnFoe('boss')
    for (let k = 0; k < 90; k++) sim.step(1 / 60, [{}, {}])
    sim.flush()
    if (view) view.build(sim)
    hud.show('level')
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => {
    const s = game.sim ? game.sim.snapshot() : null, p = s && s.players[0]
    return {
      mode, phase, stage: game.cur + 1, stages: T.stages, progress: prog.at, best: prog.best, players: T.players,
      hp: p && p.hp, max: p && p.max, lives: p && p.lives, wave: s && s.wave, waves: s && s.waves, foes: s && s.left, score: s && s.score, kills: s && s.kills,
      hq: s && s.hq ? s.hq.hp : null, foeHq: s && s.foeHq ? s.foeHq.hp : null, wins: game.wins, round: game.round + 1,
      stageWon: !!(s && s.won), stageLost: !!(s && s.lost), danger: !!(p && (p.hp <= p.max * 0.3 || (s.hq && s.hq.hp <= s.hq.max * 0.3))),
      won: phase === 'done', lost: false, warnings: warnings.slice(0, 4),
    }
  })
  G.test.autoplay(async (bot) => {
    const skill = bot.skill == null ? 1 : bot.skill
    auto = true
    if (game.sim) botP2(game.sim)
    const held = {}
    const hold = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    let simRef = null
    for (let k = 0; k < 400000; k++) {
      if (phase === 'done') return 'win'
      const sim = game.sim
      if (flow.state !== 'play') { await bot.wait(80); continue }
      if (phase !== 'play' || hud.open || !sim) { for (const a in held) hold(a, false); if (hud.open) await bot.press('go', 60); await bot.wait(200); continue }
      if (sim.S.over) { await bot.wait(60); continue }
      if (!brain || simRef !== sim) { brain = makeBrain(T, skill, 0); simRef = sim; botP2(sim) }
      const keys = brain.decide(sim)
      for (const a of ['left', 'right', 'up', 'down', 'fire']) hold(a, keys[a])
      await bot.wait(16)
    }
    return phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, phaser, eng, focus, pad, game, keysToInput, reset() { prog = { at: 0, best: 0, top: 0 }; save() } })
  const live = { mode: () => phase, view: () => view, scene: () => scene, sim: () => game.sim, prog: () => prog, demo: () => demo }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default tanks2d
