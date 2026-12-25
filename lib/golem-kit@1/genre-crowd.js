/*
 * genre-crowd.js: движок жанра «толпа» для бесплатных игр Golem (Дима 26.11.2026: бесплатная игра стартует с
 * готовой основы жанра, агент пишет тему, а не игру с нуля). Crowd Runner как Top Lords, Puzzle Survive, наша
 * витрина Musket Rush: отряд растёт на воротах, толпа на толпу.
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + mech.js + importmap three
 *   import { crowd } from '/lib/golem-kit@1/genre-crowd.js'
 *   crowd({ theme: { mode, title, lang, style, setting, goal, levels, track, gates, obstacles, bonuses, squad, commander, enemies, final, boss, fortress, texts, music, sounds, balance } })
 *
 * Режимы: run (бег по дороге с воротами, препятствиями, врагами и бонусами, финал), defend (держать линию: поток
 * своих через ворота против волн по трём полосам, свои ворота и пушки за монеты), battle (два войска: строй, миг
 * атаки, подкрепления). Тема проверяется genre-crowd-theme.js, уровни genre-crowd-level.js, игра без DOM
 * genre-crowd-sim.js, вид genre-crowd-view.js и genre-crowd-stage.js (look3d, L.crowd), экран genre-crowd-hud.js,
 * бот genre-crowd-bot.js, свой код genre-crowd-extend.js (ядро genre-topdown-hooks.js). Здесь: ввод (стрелки,
 * перетаскивание мышью и пальцем, кнопки телефона Golem.touch), отклик на каждое событие (L.juice, звук, надписи),
 * меню Golem.flow (портрет на телефоне), музыка с накалом в бою, сохранение уровня, Golem.test.state, точки
 * проверки и встроенный Golem.test.autoplay.
 *
 * Свой код агента (js/extra.js: extra(crowd({ theme }))): game.ready, on, every, state, add, act, hud.line.
 */
import { look3d } from './look3d.js'
import './mech.js'
import { normalizeTheme, goalLine } from './genre-crowd-theme.js'
import { createSim } from './genre-crowd-sim.js'
import { RUN, DEF, BAT } from './genre-crowd-level.js'
import { makeView } from './genre-crowd-view.js'
import { makeHud } from './genre-crowd-hud.js'
import { makeBot, keysOf } from './genre-crowd-bot.js'
import { crowdExtend, wireCrowd } from './genre-crowd-extend.js'
import { realStage, realDress } from './look3d-real-stage.js'
import { grassOf } from './look3d-toon-grass.js'

// Выстрел толпы по оружию бойцов (L.juice.shot) и звук набора.
const SHOT = { musket: 'musket', rifle: 'rifle', pistol: 'pistol', bow: 'bow', crossbow: 'bow', blaster: 'laser', spear: 'bow', sword: 'bow', none: 'bow' }
const SHOT_SND = { musket: 'musket', rifle: 'rifle', pistol: 'pistol', bow: 'bow', laser: 'laser' }
const TRAP_SND = { saw: 'hit_metal', pit: 'splash', hammer: 'cannon', wall: 'hit_wood', crate: 'hit_wood' }

export function crowd(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop || !G.mech || !G.mech.gate) throw new Error('crowd: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  if (warnings.length) console.warn('[crowd] theme: ' + warnings.join('; '))
  const rawMenu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню, проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const M = G.mech, SND = G.sound, X = T.texts, MODE = T.mode
  const L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), grass: grassOf(opts && opts.theme !== undefined ? opts.theme : opts) })
  const J = L.juice, P = L.palette
  const sim = createSim(T, M, { touch: G.isTouch })
  // Реализм (style: 'real', look3d-real-stage.js): до вида; дорога и склейки по цвету, туман реже (бег по длинной дороге).
  const RL = realStage(L, T, { far: 2.4 })
  const view = makeView(L, T, sim, M)
  if (RL) realDress(L, L.scene, { top: true, maps: true })
  const hud = makeHud(T, L)
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const ext = wireCrowd(sim, crowdExtend(T, sim, { say: (t) => hud.banner(t, '', false, 2) }), { L, lines: hud.lines })

  // ---------- прогресс: уровень, до которого дошли (продолжить с него) ----------
  let hsh = 7
  for (const ch of T.title + MODE + T.levels) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'crowd-' + hsh.toString(36)
  const readAt = () => { const v = G.store.get(KEY, 0); return Math.max(0, Math.min(T.levels - 1, v | 0)) }
  const saveAt = (i) => G.store.set(KEY, i)
  let pickAt = null // уровень из главного меню

  // ---------- ввод: стрелки, перетаскивание, кнопки ----------
  const bind = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] }
  if (MODE === 'defend') Object.assign(bind, { gate: ['KeyG', 'Digit1'], cannon: ['KeyC', 'Digit2'] })
  if (MODE === 'battle') Object.assign(bind, { attack: ['Space', 'KeyW', 'ArrowUp', 'Enter'], f1: 'Digit1', f2: 'Digit2', f3: 'Digit3' })
  G.input.bind(bind)
  const buttons = MODE === 'defend' ? [{ action: 'gate', label: '×2', size: 80 }, { action: 'cannon', label: '◉' }]
    : MODE === 'battle' ? [{ action: 'attack', icon: 'special', size: 84 }, { action: 'f1', label: '▬' }, { action: 'f2', label: '▲' }, { action: 'f3', label: '■' }]
      : [{ action: 'left', icon: 'left', size: 70 }, { action: 'right', icon: 'right', side: 'right', size: 70 }]
  const pad = G.touch ? G.touch({ joystick: false, buttons }) : null
  // Перетаскивание по холсту: x цели отряда (пушки, войска) от места нажатия.
  const span = MODE === 'run' ? RUN.W * 1.25 : MODE === 'defend' ? (DEF.LANES[2] - DEF.LANES[0]) * 1.3 : BAT.HW * 2 * 0.9
  const drag = { on: false, id: -1, x0: 0, t0: 0, tx: undefined }
  const cv = L.renderer.domElement
  const curX = () => { const s = sim.S; return !s ? 0 : MODE === 'run' ? s.run.x : MODE === 'defend' ? s.def.cx : s.bat.x }
  cv.addEventListener('pointerdown', (e) => { if (e.button > 0) return; drag.on = true; drag.id = e.pointerId; drag.x0 = e.clientX; drag.t0 = curX(); drag.tx = drag.t0 })
  addEventListener('pointermove', (e) => { if (!drag.on || e.pointerId !== drag.id) return; drag.tx = drag.t0 + (e.clientX - drag.x0) / Math.max(320, innerWidth) * span * (G.isTouch ? 1.6 : 1.2) })
  const up = (e) => { if (e.pointerId === drag.id) { drag.on = false; drag.tx = undefined } }
  addEventListener('pointerup', up); addEventListener('pointercancel', up)
  const inp = {}
  function readInput() {
    const I = G.input, a = I.axis()
    inp.steer = Math.abs(a.x) > 0.1 ? a.x : 0
    inp.tx = drag.on && !inp.steer ? drag.tx : undefined
    inp.gate = I.pressed('gate'); inp.cannon = I.pressed('cannon'); inp.attack = I.pressed('attack')
    inp.form = I.pressed('f1') ? 'line' : I.pressed('f2') ? 'wedge' : I.pressed('f3') ? 'square' : undefined
  }

  // ---------- отклик: каждое событие видно, слышно и ощутимо ----------
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const snd = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  const gap = {}
  const every = (k, sec) => { const t = performance.now() / 1000; if (gap[k] && t - gap[k] < sec) return false; gap[k] = t; return true }
  const shotKind = SHOT[T.squad.crowd.weapon] || 'rifle'
  const at = (y) => view.squadAt(y)
  let heat = 0.4, ended = false, best = G.store.get('best', 0)
  const results = []
  let endTimer = 0
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const cancelEnd = () => { clearTimeout(endTimer); endTimer = 0 }
  function targetAt(e) {
    const S = sim.S
    if (MODE === 'run') { const it = e.kind === 'army' || e.kind === 'giant' || e.kind === 'fortress' ? S.run.fin : S.items.find((x) => x.id === e.id); return [it ? it.x || 0 : 0, e.kind === 'giant' ? 2.6 * T.boss.size / 3 : e.kind === 'fortress' ? 2.5 : 0.8, -(it ? it.d : e.d) - (e.kind === 'fortress' ? 3 : 0)] }
    return [e.x || 0, e.kind === 'giant' ? 2.4 : 0.8, -e.d - (e.kind === 'fortress' ? 3 : 0)]
  }
  function feel(e) {
    switch (e.type) {
      case 'levelStart': {
        view.build()
        // Новый уровень: мир проявляется кругом (look3d-world.js; выключатель темы reveal: false).
        if (e.n > 1 && L.reveal) L.reveal()
        hud.banner(X.levelOf.replace('{n}', e.n).replace('{m}', e.of), goalLine(T, e.keep), false, 2.6)
        heat = 0.4; SND.music.intensity(0.4, 1.5)
        break
      }
      case 'gate': {
        if (e.pack) { if (every('pg', 0.25)) { L.fx.text([e.x, 1.6, -e.d], (e.after > e.before ? '+' : '−') + Math.abs(e.after - e.before), { color: e.after >= e.before ? '#7fd0ff' : P.danger, size: 20 }); snd('gate', e.after >= e.before ? 'gate_good' : 'gate_bad', { vol: 0.35 }) } break }
        const o = view.itemObj(e.id)
        if (o) L.fx.burst([e.x, 1.4, -e.d], { count: 18, colors: [e.after >= e.before ? '#7fc0ff' : '#ff7a7a', '#ffffff'], speed: 5 })
        const d = e.after - e.before
        if (d > 0) J.gain(at(), d, { sound: false }); else if (d < 0) J.lose(at(), -d, { sound: false })
        if (d >= 0) snd('gate', 'gate_good'); else snd('bad', 'gate_bad')
        break
      }
      case 'grow': if (e.by !== 'gate' && every('grow', 0.2)) { if (e.by === 'cannon') L.fx.text(at(2), '+' + e.n, { color: '#7fd0ff', size: 22 }); else if (e.by !== 'extra') J.gain(at(), e.n, { sound: false }); snd('grow', 'gain', { vol: 0.45 }) } break
      case 'loss': if (e.by !== 'gate' && e.by !== 'clash' && every('loss', 0.12)) snd('loss', 'loss', { vol: 0.35 }); break
      case 'trap': L.fx.shake(0.18, 0.2); snd('trap', TRAP_SND[e.kind] || 'hit_metal'); if (e.n > 1) L.fx.text(at(2.2), '−' + e.n, { color: P.danger, size: 26 }); break
      case 'clash': L.fx.shake(0.16, 0.2); snd('clash', 'hit_flesh'); hud.toast(X.clash, 0.8); heat = 1; SND.music.intensity(1, 0.8); break
      case 'clashEnd': heat = 0.6; SND.music.intensity(0.6, 2); break
      case 'kill': if (every('kill', 0.18)) SND.play('hit_flesh', { vol: 0.25 }); break
      case 'shot': {
        if (!every('shot', MODE === 'defend' ? 0.2 : 0.09)) break
        const from = at(0.9), to = targetAt(e)
        from[0] += (Math.random() - 0.5) * 1.6
        J.shot(shotKind, { from, to, sound: false })
        if (every('shotSnd', 0.16)) snd('shot', SHOT_SND[shotKind] || 'rifle', { vol: 0.3 })
        break
      }
      case 'break': { const o = view.itemObj(e.id); const p = o ? [o.position.x + (o.children[0] ? o.children[0].position.x : 0), 0.8, o.position.z] : at(0.8); L.fx.boom(p, { shake: e.crash ? 0.25 : 0.12, sound: false }); SND.play('explode', { vol: 0.5 }); break }
      case 'bonus': {
        const name = e.kind === 'weapon' ? X.weapon : e.kind === 'crate' ? '+' + e.n : X[e.kind] || ''
        J.pickup(at(1.6), { text: name, name: 'powerup', sound: !T.sounds.bonus }); file('bonus')
        if (e.kind === 'hero') hud.banner(X.hero, T.commander.name, false, 1.8)
        if (e.kind === 'shield') L.fx.ring(at(0.1), { color: '#7fd8ff', size: 4, life: 0.6 })
        break
      }
      case 'cannonShot': if (every('cn', 0.3)) { L.fx.burst(at(1.2), { count: 6, colors: ['#ffffff', P.gold], speed: 3, life: 0.4, shape: 'spark' }); SND.play('cannon', { vol: 0.35 }) } break
      case 'boss': {
        const big = e.kind === 'giant' || e.kind === 'fortress'
        hud.banner(X.bossNear.replace('{name}', e.name), e.kind === 'army' ? X.army : '', true, 2.6)
        if (!file('boss')) SND.music.cue('boss')
        heat = 1; SND.music.intensity(1, 2); if (big) { J.zoom(0.06); L.fx.shake(0.3, 0.5) }
        break
      }
      case 'stomp': L.fx.shake(0.35, 0.3); J.shockwave([e.x || 0, 0, -(e.d || 0)], { size: 5 }); SND.play('cannon', { vol: 0.6 }); break
      case 'arrows': if (every('arr', 0.4)) SND.play('bow', { vol: 0.35 }); break
      case 'slam': if (MODE === 'run' && Math.abs(e.d - sim.S.run.d) < 25) { J.shockwave([(e.a + e.b) / 2, 0, -e.d], { size: 2.5 }); if (Math.abs(e.d - sim.S.run.d) < 12) SND.play('hit_stone', { vol: 0.4 }) } break
      case 'finalDown': {
        const name = e.kind === 'giant' ? X.bossDown.replace('{name}', T.boss.name) : e.kind === 'fortress' ? X.fortDown : X.armyDown
        hud.banner(name, '', false, 2.4)
        if (e.kind !== 'army') { J.slowmo(0.3, 1); J.explosion(e.kind === 'giant' ? [view.boss.position.x, 1.5, view.boss.position.z] : at(2), 2) }
        SND.play('fanfare')
        break
      }
      case 'wave': hud.banner(e.last ? X.lastWave : X.wave.replace('{n}', e.n).replace('{m}', e.of), '', !!e.last, 2); snd('wave', 'levelup', { vol: 0.6 }); heat = Math.min(1, 0.55 + 0.1 * e.n); SND.music.intensity(heat, 2); break
      case 'stand': hud.banner(X.hold, '', true, 2.2); SND.play('boss'); break
      case 'place': J.pickup([e.x, 1.2, -(e.d || 0)], { text: e.kind === 'gate' ? X.gate : X.cannon, name: 'buy', sound: !T.sounds.place }); file('place'); break
      case 'nocoins': if (every('nc', 0.8)) { hud.toast(e.max || e.full ? '' : X.noCoins, 0.9); SND.play('deny', { vol: 0.5 }) } break
      case 'breach': if (every('br', 0.6)) { hud.toast(X.breach, 0.9); L.fx.shake(0.25, 0.3); SND.play('hurt') } J.lose([e.x || 0, 1.6, 1.2], e.n, { sound: false }); break
      case 'volley': if (every('vl', 0.5)) SND.play('bow', { vol: 0.3 }); break
      case 'fortHit': if (every('fh', 0.35)) { L.fx.burst([e.x || 0, 2, -DEF.LEN - 1], { count: 8, colors: [P.danger, '#ffffff'], speed: 3, shape: 'spark' }); SND.play('hit_stone', { vol: 0.35 }) } break
      case 'form': hud.toast(X['form' + e.form[0].toUpperCase() + e.form.slice(1)], 0.9); SND.play('click'); break
      case 'charge': hud.toast(X.attack, 0.9); SND.play('boost'); heat = 1; SND.music.intensity(1, 0.8); break
      case 'reinforce': if (e.side === 'ours') { hud.banner(X.reinforce, '+' + e.n, false, 1.8); SND.play('levelup') } else { hud.toast(X.foeReinforce, 1.2); SND.play('spawn') } break
      case 'scaled': break
      case 'levelWon': {
        J.levelUp(at(1.8), { text: ' ' })
        if (!e.last) { hud.banner(X.cleared, X.next.replace('{n}', e.n + 1), false, RUN.BETWEEN); saveAt(e.n) }
        heat = 0.3; SND.music.intensity(0.3, 1.5)
        break
      }
      case 'won': saveAt(0); later(() => finish(true), 1200); break
      case 'lost': J.slowmo(0.35, 0.8); later(() => finish(false), 1300); break
    }
  }
  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S, s = sim.snapshot()
    results.push({ won, level: s.level, score: S.score, kills: S.kills, units: s.count, t: Math.round(s.t), balance: s.balance })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false)
    if (won) file('win'); else file('lose')
    const line = X.levelOf.replace('{n}', s.level).replace('{m}', s.levels) + ' · ' + X.units + ' ' + s.count
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, sound: !T.sounds.win })
    else flow.over({ title: s.why === 'few' ? X.tooFew.replace('{n}', s.keep) : X.lose, subtitle: line, score: S.score, best, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  let clock = 0
  const feelSafe = (e) => { try { feel(e) } catch (err) { console.warn('[crowd] ' + e.type, err) } }
  function update(dt) {
    if (ended) return
    readInput()
    ext.step(dt, inp, feelSafe)
    const s = sim.snapshot()
    hud.sync(dt, s)
    if (pad && pad.set && MODE === 'defend') {
      pad.set('gate', { label: '×2 ' + s.costs.gate, ready: s.coins >= s.costs.gate && s.placed < s.maxGates })
      pad.set('cannon', { label: '◉ ' + s.costs.cannon, ready: s.coins >= s.costs.cannon && s.cannons.length < s.maxCannons })
    }
    if (pad && pad.set && MODE === 'battle') for (const [a, f] of [['f1', 'line'], ['f2', 'wedge'], ['f3', 'square']]) pad.set(a, { on: s.form === f })
    // Накал музыки: схватка, финал, угроза линии.
    const want = s.phase !== 'play' ? 0.3 : s.clash || s.engaged || (s.boss && !s.boss.dead && (s.mode !== 'run' || s.boss.dd < 30)) ? 1 : s.danger ? 0.85 : 0.4 + 0.35 * (s.progress || 0)
    if (Math.abs(want - heat) > 0.15) { heat = want; SND.music.intensity(heat, 1.5) }
  }
  function render(dt) {
    clock += dt
    view.sync(dt, clock)
    L.render()
    hud.bubbles(ended || !sim.S || sim.S.phase === 'win' ? [] : view.labels())
  }
  function start() {
    cancelEnd()
    ended = false
    G.time.reset()
    const at = pickAt != null ? pickAt : readAt()
    pickAt = null
    sim.reset(at)
    view.build()
    hud.show(true)
    SND.music.intensity(0.4, 1)
    ext.begin()
  }
  function focus(name) {
    if (!sim.focus(name, readAt())) return false
    cancelEnd()
    ended = false
    view.build(); hud.show(true)
    ext.begin()
    return true
  }
  const loop = G.loop(update, render)
  const controls = G.isTouch ? X['touch' + MODE[0].toUpperCase() + MODE.slice(1)] : X['keys' + MODE[0].toUpperCase() + MODE.slice(1)]
  let flow = null
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls, lang: T.lang, loop, music: T.music, orientation: 'portrait', start,
    menu: () => { cancelEnd(); hud.show(false); ended = true },
    pause: () => { if (flow && flow.state === 'pause') ext.pause(true) },
    resume: () => ext.pause(false),
    // Главное меню: уровни до дошедшего, старт с выбранного, камера облетает толпу.
    mainMenu: G.title ? G.title.of(rawMenu, {
      levels: T.levels < 2 ? undefined : () => Array.from({ length: T.levels }, (_, i) => ({ locked: i > readAt(), cur: i === readAt() })),
      pick: (i) => { pickAt = Math.max(0, Math.min(T.levels - 1, i | 0)) },
      scene: G.title.orbit(L),
    }) : undefined,
  })

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { warnings: warnings.slice(0, 4) }))
  for (const n of ['danger', 'half', 'boss', 'last']) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill), held = {}, t0 = performance.now()
    const set = (a, on) => { if (!!held[a] !== on) { held[a] = on; bot.hold(a, on) } }
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const k = keysOf(ai.decide(s, (performance.now() - t0) / 1000))
      set('left', k.left); set('right', k.right)
      for (const a of ['gate', 'cannon', 'attack', 'f1', 'f2', 'f3']) if (k[a]) bot.press(a, 40)
      await bot.wait(50)
    }
    for (const a of Object.keys(held)) set(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  const api = { theme: T, warnings, L, sim, view, hud, flow, loop, results, focus, real: RL, reset() { saveAt(0) } }
  ext.attach(api)
  globalThis.__crowd = api
  return api
}

export default crowd
