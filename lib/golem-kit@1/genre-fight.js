/*
 * genre-fight.js: движок жанра «файтинг один на один, вид сбоку» для бесплатных игр Golem (Дима 26.11.2026:
 * бесплатная игра стартует с готовой основы жанра, агент пишет тему, а не игру с нуля).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script><script src="/lib/golem-kit@1/mech.js"></script>
 *   <script src="/lib/phaser@4.2.1/phaser.min.js"></script><script src="/lib/golem-kit@1/look2d.js"></script>
 *   <script src="/lib/golem-kit@1/vfx.js"></script>
 *   import { fight } from '/lib/golem-kit@1/genre-fight.js'
 *   fight({ theme: { title, lang, style, setting, fighters, boss, arenas, rules, modes, difficulty, texts, music, sounds } })
 *
 * Тема проверяется genre-fight-theme.js, приёмы бойцов genre-fight-moves.js (поверх Golem.mech.fighter), ход игры
 * и бой по кадрам genre-fight-session.js (без DOM: бросок, рывок, оглушение, связки, режимы), вид
 * genre-fight-view.js и картинки genre-fight-art.js (Phaser, look2d, juice2d, vfx), экран genre-fight-hud.js, бот
 * genre-fight-bot.js. Здесь: загрузка Phaser, look2d, mech.js, если их тегов нет; клавиши одного игрока и двоих,
 * Golem.touch на телефоне (джойстик и кнопки ударов), половины экрана двоим на одном телефоне; меню выбора режима и
 * бойца, «VS», итоги, музыка Golem.flow с накалом, звуки темы с запасным синтезом, Golem.test.state, точки
 * проверки и встроенный Golem.test.autoplay (бот жмёт те же действия, что клавиши).
 *
 * Свой код игры (genre-fight-hooks.js, общий порядок всех движков жанров): const game = fight({ theme }),
 * game.ready, game.on(name, fn), game.every(fn), game.state(), game.add(obj, { x, y, size }), game.act.*,
 * game.hud.line(id, text). Всё есть сразу после fight(): до готовности сцены подписки ждут, строки копятся.
 */
import { normalizeTheme, fill } from './genre-fight-theme.js'
import { makeSession, BITS } from './genre-fight-session.js'
import { makeBot } from './genre-fight-bot.js'
import { makeView } from './genre-fight-view.js'
import { makeHud } from './genre-fight-hud.js'
import { portrait } from './genre-fight-art.js'
import { makeExtend } from './genre-fight-hooks.js'
import { pixCanvas } from './genre-match3-art.js'

const RETRO = new Set(['8bit', '16bit', '32bit'])
export const FOCUS = ['half', 'danger', 'boss', 'last']
const ACTIONS = ['left', 'right', 'up', 'down', 'lp', 'lk', 'hp', 'hk', 'sp', 'super', 'block', 'throw', 'dash']
const SOLO = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], lp: 'KeyJ', lk: 'KeyK', hp: 'KeyU', hk: 'KeyI', sp: 'KeyL', super: 'KeyO', block: ['ShiftLeft', 'ShiftRight'], throw: ['KeyH', 'KeyE'], dash: 'Space' }
const DUO = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lp: 'KeyF', lk: 'KeyG', hp: 'KeyR', hk: 'KeyT', sp: 'KeyH', super: 'KeyY', block: 'ShiftLeft', throw: 'KeyQ', dash: [],
  left2: 'ArrowLeft', right2: 'ArrowRight', up2: 'ArrowUp', down2: 'ArrowDown', lp2: ['Comma', 'Numpad1'], lk2: ['Period', 'Numpad2'], hp2: ['KeyL', 'Numpad4'], hk2: ['Semicolon', 'Numpad5'], sp2: ['Slash', 'Numpad3'], super2: ['Quote', 'Numpad6'], block2: 'ShiftRight', throw2: ['KeyM', 'Numpad0'], dash2: [],
}
const TOUCH = [{ action: 'lp', icon: 'punch' }, { action: 'lk', icon: 'kick' }, { action: 'hp', label: '💥' }, { action: 'hk', label: '🦵' }, { action: 'sp', icon: 'special' }, { action: 'super', icon: 'super' }, { action: 'throw', label: '🤼' }]

function load(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('fight: cannot load ' + src)); document.head.appendChild(s) })
}
// Скрипты набора, если тегов нет (запасной путь: «Играть.html» собирает только теги).
async function need(G, T) {
  const here = (f) => new URL(f, import.meta.url).href
  if (!G.mech || !G.mech.fighter) await load(here('mech.js'))
  if (!globalThis.Phaser) await load(here('../phaser@4.2.1/phaser.min.js'))
  if (!G.look2d) await load(here('look2d.js'))
  if (G.look2d.extras) await G.look2d.extras() // Phaser 4: свет, эффекты, шум, листы спрайтов (look2d-*.js)
  if (!G.juice2d) await load(here('juice2d.js'))
  if (RETRO.has(T.style) && !G.retro) await load(here('look-retro.js'))
  if (!G.vfx) await load(here('vfx.js')).catch(() => {})
}

// 3D-вид: не поднялся (нет WebGL2, не дошёл файл) — игра идёт с рисованными бойцами.
// Подключается отдельно и по требованию: ошибка в нём не мешает рисованным играм. Сеть встала: ждём не дольше WAIT_3D.
const WAIT_3D = 30000
function open3d(G, T) {
  const q = G.quality || {}, late = new Promise((_, no) => setTimeout(() => no(new Error('too slow')), WAIT_3D))
  return Promise.race([import('./genre-fight-view3d.js').then((m) => m.load3d(T, { soft: !!q.soft, low: q.tier === 'low' })), late]).catch((e) => { console.warn('[fight] 3d off: ' + (e && e.message)); return null })
}

export function fight(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('fight: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Выключатели графики Phaser 4 (look2d-*.js): light, post (эффекты), noise (шум), sprites (листы с 3D-моделей).
  { const raw = opts && opts.theme !== undefined ? opts.theme : opts; if (raw && typeof raw === 'object') for (const k of ['light', 'post', 'noise', 'sprites']) if (typeof raw[k] === 'boolean') T[k] = raw[k] }
  if (warnings.length) console.warn('[fight] theme: ' + warnings.join('; '))
  T.menu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  // Свой код подключается сразу (extra(fight({ theme }))), сцена строится после загрузки: мост io заполняет run.
  const io = { S: null, mode: () => 'menu', lines: [] }
  const ext = makeExtend(T, {
    session: () => io.S, mode: () => io.mode(), say: (t) => io.say && io.say(t), put: (r) => io.put && io.put(r), drop: (r) => io.drop && io.drop(r), arm: (i, w, s) => io.armed && io.armed(i, w, s),
    lines: (list) => { io.lines = list; if (io.draw) io.draw(list) },
  })
  const api = { theme: T, warnings }
  ext.attach(api)
  globalThis.__fight = api
  const ok = G.look2d && globalThis.Phaser && G.juice2d && G.mech && G.mech.fighter && G.vfx && (!RETRO.has(T.style) || G.retro)
  const pix = T.fighters.some((f) => f.px) || T.boss.px
  // Рисованный вид: тема просит (flat: true) или у бойцов свои рисунки; в остальном арена и бойцы в 3D.
  const flat = !!((opts && opts.theme !== undefined ? opts.theme : opts) || {}).flat
  api.ready = (ok ? Promise.resolve() : G.loading ? G.loading(need(G, T)) : need(G, T))
    .then(() => (pix && G.px && !G.px.ready ? G.px.load().catch(() => {}) : null))
    .then(() => (flat || pix ? null : G.loading ? G.loading(open3d(G, T)) : open3d(G, T)))
    .then((E) => run(G, T, warnings, api, ext, io, opts, E)).then(() => api).catch((e) => { console.error('[fight]', e) })
  return api
}

function run(G, T, warnings, api, ext, io, opts, E) {
  const Ph = globalThis.Phaser, SND = G.sound, X = T.texts, M = G.mech, B = M.fighter.bits
  const look = G.look2d.use({ style: T.style, setting: T.setting, light: T.light, post: T.post, noise: T.noise })
  const shot = (f) => { if (E && !E.lost) { try { return E.face(f, 160).toDataURL() } catch (e) { E.fail(e) } } return portrait(T, f, 160).toDataURL() }, faces = T.fighters.map(shot), bossFace = shot(T.boss)
  const faceOf = (k) => (k === 'boss' ? bossFace : faces[k])
  const hud = makeHud(T, look, {})
  io.draw = (list) => hud.lines(list)
  hud.lines(io.lines)
  hud.touch(G.isTouch)

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const S = makeSession(M, T, { seed: T.seed })
  const eng = { fast: false, touch: !!G.isTouch, session: () => S, pixCanvas: (px, size) => pixCanvas(T, px, size, look), arms: () => ext.arms() }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  eng.sound = (k, name, o) => { if (eng.fast) return; if (!file(k, o)) SND.play(name, o) }

  // ---------- Phaser ----------
  const retro = RETRO.has(T.style) && G.retro && G.retro.phaser
  const pixStyle = look.style2d === 'pixel' || !!look.retro
  function dims() {
    const w = innerWidth || 960, hh = innerHeight || 540, a = Math.max(0.45, Math.min(2.4, w / hh))
    if (retro && G.retro.size) { const s = G.retro.size(T.style, a); return { w: s.w, h: s.h, a } }
    const tier = G.quality ? G.quality.tier : 'high', top = tier === 'low' ? 480 : tier === 'mid' ? 900 : 1080
    const short = Math.round(Math.min(top, Math.max(480, Math.min(w, hh) * Math.min(2, devicePixelRatio || 1))))
    return a >= 1 ? { w: Math.round(short * a), h: short, a } : { w: short, h: Math.round(short / a), a }
  }
  let scene = null, view = null, L = null, mode = 'menu', duo = false, paused = false, gen = 0
  io.mode = () => mode
  class Scene extends Ph.Scene {
    constructor() { super('fight') }
    create() { onCreate(this) }
    update(t, d) { if (view) view.update((d / 1000) * (G.time ? G.time.scale : 1), S) }
  }
  const d0 = dims()
  const soft = !!(G.quality && G.quality.soft) && !retro
  let cfg = { type: soft ? Ph.CANVAS : Ph.AUTO, backgroundColor: look.palette.horizon, banner: false, audio: { noAudio: true }, scale: { mode: Ph.Scale.FIT, autoCenter: Ph.Scale.CENTER_BOTH, width: d0.w, height: d0.h }, render: { antialias: !pixStyle, pixelArt: pixStyle, roundPixels: pixStyle }, scene: [Scene] }
  if (retro) cfg = G.retro.phaser(T.style, cfg, { aspect: d0.a })
  const game = new Ph.Game(cfg)
  if (E) E.onFail = () => { if (scene) scene.scene.restart() }
  function onCreate(sc) {
    scene = sc
    const low = G.quality && G.quality.tier === 'low'
    L = G.look2d(sc, { air: low ? false : undefined })
    eng.low = low
    view = makeView(sc, L, T, eng, E && !E.lost ? E : null)
    io.armed = (i, w, s) => view && mode !== 'menu' && mode !== 'select' && view.arm(i, w, s)
    io.put = (r) => view && view.put(r)
    io.drop = (r) => view && view.drop(r)
    if (S.fight && mode !== 'menu' && mode !== 'select') { view.match(S); for (const r of ext.added()) view.put(r) }
    if (paused) sc.scene.pause()
  }

  // ---------- ввод ----------
  const bind = (two) => { duo = two; const map = Object.assign({ go: ['Enter', 'NumpadEnter', 'Space'] }, two ? DUO : SOLO); if (!two) for (const a of ACTIONS) map[a + '2'] = []; G.input.bind(map) }
  bind(false)
  const pad = G.touch ? G.touch({ joystick: 'left', buttons: TOUCH }) : null
  const padState = [{}, {}]
  const showPad = (on) => { if (!pad) return; if (on && !duo) pad.show(); else pad.hide(); hud.pads(on && duo && G.isTouch, padState) }
  showPad(false)
  const BIT = { left: B.left, right: B.right, up: B.up, down: B.down, lp: B.lp, lk: B.lk, hp: B.hp, hk: B.hk, sp: B.sp, super: B.super, block: B.block, throw: BITS.throw, dash: BITS.dash }
  function readMask(i) {
    const I = G.input, s = i ? '2' : ''
    let v = 0
    for (const a of ACTIONS) if (I.down(a + s)) v |= BIT[a]
    const ps = padState[i]
    if (duo && ps) {
      for (const a of ['left', 'right', 'up', 'down', 'lp', 'hp', 'lk']) if (ps[a]) v |= BIT[a]
      if (ps.sp) v |= S.fight && S.fight.p[i].meter >= 100 ? B.super : B.sp
    }
    return v
  }
  function keysMenu() {
    const I = G.input, pr = (a) => I.pressed(a) || I.pressed(a + '2')
    if (hud.selecting) {
      const dx = pr('right') ? 1 : pr('left') ? -1 : 0, dy = pr('down') ? 1 : pr('up') ? -1 : 0
      if (dx || dy) { hud.nav(dx, dy); SND.play('tap', { vol: 0.4 }) }
      if (I.pressed('go')) { hud.primary(); SND.play('open', { vol: 0.4 }) }
    } else if (hud.open && I.pressed('go')) hud.primary()
  }

  // ---------- ход игры: меню, «VS», бой, итог ----------
  const timers = []
  let clock = 0
  const later = (sec, fn) => { const g = gen; timers.push({ at: clock + sec, fn: () => { if (g === gen) fn() } }) }
  function openSelect(m) {
    gen++
    mode = 'select'; showPad(false); hud.show('none')
    if (S.fight) S.menu()
    io.S = null
    const first = m && T.modes.includes(m) ? m : opts.mode && T.modes.includes(opts.mode) ? opts.mode : T.modes[0]
    bind(first === 'versus')
    hud.select({ modes: T.modes, mode: first, faces, touch: !!G.isTouch, onMode: (x) => bind(x === 'versus'), onDone: (x, picks) => begin(x, picks) })
    SND.music.intensity(0.35, 1)
  }
  function begin(m, picks) {
    gen++
    bind(m === 'versus')
    ext.level()
    S.begin(m, picks)
    io.S = S
    ext.flush(feel)
    showVs()
  }
  function showVs() {
    mode = 'vs'
    const P = S.plan[S.at], A = T.fighters[S.picks[0]], Bf = P.foe === 'boss' ? T.boss : T.fighters[P.foe]
    if (view) { view.match(S); for (const r of ext.added()) view.put(r) }
    hud.match([A.name, Bf.name], [faces[S.picks[0]], faceOf(P.foe)], P.rounds)
    const ladder = S.game === 'ladder' ? S.plan.map((p, i) => ({ face: faceOf(p.foe), done: i < S.at, cur: i === S.at })) : null
    const sub = S.game === 'versus' ? (T.arenas[P.arena] || T.arenas[0]).name : P.boss ? X.boss + ': ' + (T.arenas[P.arena] || T.arenas[0]).name : info()
    hud.vs({ face: faces[S.picks[0]], name: A.name }, { face: faceOf(P.foe), name: Bf.name, line: Bf.line }, sub, ladder)
    if (P.boss && SND.music.cue) SND.music.cue('boss')
    later(eng.fast ? 0 : 1.7, () => { hud.close(); mode = 'fight'; hud.show('fight'); showPad(true) })
  }
  function info() {
    if (!S.game || S.game === 'versus') return ''
    if (S.game === 'survival') return fill(X.beaten, { n: S.beaten, m: S.plan.length })
    return S.plan[S.at] && S.plan[S.at].boss ? X.boss : fill(X.foe, { n: S.at + 1, m: S.plan.length })
  }
  function afterStep() {
    if (S.phase === 'result' && mode === 'fight') {
      mode = 'result'
      if (S.winner === 0) later(eng.fast ? 0 : 2.6, () => { next() })
      else later(eng.fast ? 0 : 2, () => { showPad(false); hud.panel({ title: X.youLose, text: T.fighters[S.picks[0]].name, buttons: [{ text: X.retry, on: () => next() }, { text: X.menu, alt: true, on: () => openSelect(S.game) }] }) })
    }
    if (S.phase === 'done' && mode !== 'done') {
      mode = 'done'
      later(eng.fast ? 0 : 2.4, () => finish())
    }
  }
  function next() { gen++; ext.level(); if (!S.next()) return; ext.flush(feel); showPad(false); hud.show('none'); showVs() }
  function finish() {
    showPad(false); hud.show('none')
    if (S.game === 'versus') { const w = S.winner >= 0 ? T.fighters[S.picks[S.winner]].name : X.draw; flow.win({ title: S.winner >= 0 ? fill(X.wins, { name: w }) : X.draw, subtitle: T.title, score: S.score, sound: !T.sounds.win }) }
    else if (S.won) flow.win({ title: S.game === 'survival' ? X.winSurvival : X.winLadder, subtitle: T.fighters[S.picks[0]].name + ': ' + (T.fighters[S.picks[0]].win || X.youWin), score: S.score, best: S.score, sound: !T.sounds.win })
    else flow.over({ title: X.youLose, subtitle: fill(X.loseSurvival, { n: S.beaten }), score: S.score, sound: !T.sounds.lose })
    if (T.sounds[S.won ? 'win' : 'lose']) file(S.won ? 'win' : 'lose')
  }
  // События сессии: отклик сцены и крупные надписи экрана.
  function feel(e) {
    if (view) view.feel(e)
    if (eng.fast) return
    const nm = (i) => (S.F[i] ? S.F[i].name : '')
    if (e.type === 'round') hud.banner(e.final ? X.final : fill(X.round, { n: e.n }), '#ffe45c', 0.85)
    else if (e.type === 'fight') hud.banner(X.fight, '#ff6b3d', 0.6)
    else if (e.type === 'ko') { hud.banner(e.winner < 0 ? X.draw : e.by === 'time' ? X.timeup : X.ko, '#ff3b30', 1.5); if (e.perfect) hud.toast(X.perfect, 1.6) }
    else if (e.type === 'over') hud.banner(S.game === 'versus' ? (e.winner >= 0 ? fill(X.wins, { name: nm(e.winner) }) : X.draw) : e.winner === 0 ? X.youWin : X.youLose, e.winner === 0 ? '#ffe45c' : '#ff6b6b', 2.2)
    else if (e.type === 'combo' && e.signature) hud.toast(e.name + ' +' + e.bonus, 1.4)
  }
  io.say = (t) => hud.toast(t, 2)

  // ---------- кадр ----------
  let acc = 0, musicK = -1, botDrive = null
  function frame() {
    if (botDrive) botDrive()
    const a = readMask(0), b = duo ? readMask(1) : 0
    ext.step(a, b, feel)
    afterStep()
  }
  function update(dt) {
    clock += dt
    for (let i = timers.length - 1; i >= 0; i--) if (clock >= timers[i].at) { const t = timers.splice(i, 1)[0]; t.fn() }
    keysMenu()
    placeHud()
    if ((mode === 'fight' || mode === 'result' || mode === 'done') && S.fight && !hud.open) {
      acc += dt
      for (let n = 0; acc >= 1 / 60 && n < 8; n++) { acc -= 1 / 60; frame() }
      if (acc > 1 / 60) acc = 0
    } else ext.flush(feel)
    const st = S.fight ? S.state() : null
    hud.sync(dt, st, info())
    if (pad && st && st.p1) pad.set('super', { ready: st.p1.energy >= 100 })
    if (st && st.p1 && mode === 'fight') {
      const lo = Math.min(st.p1.hp / st.p1.maxHp, st.p2.hp / st.p2.maxHp), k = st.boss || lo < 0.3 || (st.p1.wins && st.p2.wins) ? 1 : 0.55 + 0.3 * (1 - lo)
      if (Math.abs(k - musicK) > 0.1) { musicK = k; SND.music.intensity(k, 1.5) }
    }
  }
  const loop = G.loop(update, () => {})
  const flow = G.flow({
    title: T.title, subtitle: T.subtitle, controls: G.isTouch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: 'landscape',
    start() { ext.start(); openSelect() },
    menu() { gen++; mode = 'menu'; hud.close(); hud.show('off'); showPad(false); ext.menu(); if (S.fight) S.menu(); io.S = null },
    pause() { paused = true; if (scene) scene.scene.pause(); ext.pause(true) },
    resume() { paused = false; if (scene) scene.scene.resume(); ext.pause(false) },
    // Главное меню: арена медленно плывёт.
    mainMenu: G.title ? G.title.of(T.menu) : undefined,
  })

  // ---------- поворот телефона, окно ----------
  let rsT = 0
  addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(refit, 220) })
  function refit() {
    const d = dims(), w0 = game.scale.width, h0 = game.scale.height
    if ((d.w > d.h) === (w0 > h0) && Math.abs(d.a - w0 / h0) < 0.12) return
    game.scale.setGameSize(d.w, d.h)
    if (scene) scene.scene.restart()
  }
  let rect = ''
  function placeHud() {
    const r = game.canvas.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join()
    if (k !== rect) { rect = k; hud.place(r) }
  }

  // ---------- точки проверки ----------
  // half: середина турнира; boss: бой с боссом; last: решающий раунд с боссом; danger: у игрока мало здоровья.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    hud.close()
    if (!S.game || S.game !== 'ladder') { ext.level(); S.begin('ladder', [0, 1]); io.S = S; ext.flush(feel) }
    const n = S.plan.length
    ext.level()
    if (name === 'half') S.jump(Math.floor(n / 2))
    if (name === 'boss' || name === 'last') S.jump(n - 1)
    if (name !== 'danger') ext.flush(feel)
    const f = S.fight
    if (name === 'last') { f.p.forEach((p) => { p.wins = f.rounds - 1 }); f.round = f.rounds * 2 - 1 }
    if (name === 'danger') f.p[0].hp = Math.round(f.p[0].maxHp * 0.2)
    gen++
    if (view) { view.match(S); for (const r of ext.added()) view.put(r) }
    const P = S.plan[S.at]
    hud.match([S.F[0].name, S.F[1].name], [faces[S.picks[0]], faceOf(P.foe)], P.rounds)
    mode = 'fight'; hud.show('fight'); showPad(true)
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же действия, что клавиши ----------
  G.test.state(() => {
    const st = S.state()
    return {
      mode, game: st.game, level: st.level, levels: st.levels, round: st.round, timer: st.timer, phase: st.phase, score: st.score, beaten: st.beaten, boss: st.boss,
      p1: st.p1 && { name: st.p1.name, hp: st.p1.hp, energy: st.p1.energy, wins: st.p1.wins, st: st.p1.st }, p2: st.p2 && { name: st.p2.name, hp: st.p2.hp, energy: st.p2.energy, wins: st.p2.wins, st: st.p2.st },
      danger: !!(st.p1 && st.p1.hp < st.p1.maxHp * 0.3), half: st.levels ? st.level / st.levels >= 0.5 : false,
      won: S.won, lost: S.lost, warnings: warnings.slice(0, 4),
      balance: { levelTime: S.fight ? Math.round((S.fight.frame / 60) * 10) / 10 : 0, deaths: S.tries, win: S.won },
    }
  })
  G.test.autoplay(async (bot) => {
    const ai = makeBot(B, { skill: bot.skill == null ? 1 : bot.skill, seed: 3 })
    let held = 0
    botDrive = () => {
      const want = mode === 'fight' && S.fight ? ai.decide(S, 0) : 0
      for (const a of ACTIONS) { const on = !!(want & BIT[a]); if (on !== !!(held & BIT[a])) bot.hold(a, on) }
      held = want
    }
    try {
      for (let k = 0; k < 100000; k++) {
        if (S.won || (mode === 'done' && S.won)) return 'win'
        if (S.lost) return 'lose'
        if (flow.state !== 'play') { await bot.wait(100); continue }
        if (mode === 'select' || hud.open) { await bot.press('go', 60); await bot.wait(320); continue }
        await bot.wait(120)
      }
      return S.won ? 'win' : 'lose'
    } finally { botDrive = null; for (const a of ACTIONS) bot.hold(a, false) }
  })

  // Живые поля (Object.assign скопировал бы значения геттеров один раз).
  Object.assign(api, { hud: Object.assign(hud, { line: api.hud.line }), flow, loop, game, eng, focus, pad, session: S })
  const live = { mode: () => mode, view: () => view, scene: () => scene, duo: () => duo }
  for (const [k, get] of Object.entries(live)) Object.defineProperty(api, k, { get, enumerable: true, configurable: true })
  return api
}

export default fight
