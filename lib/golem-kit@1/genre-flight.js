/*
 * genre-flight.js: движок игр про полёты. Реактивные истребители, винтовые самолёты, вертолёты, звёздные
 * истребители и драконы: воздушный бой (пушки с трассерами и сведением, ракеты с захватом, ловушки, бомбы),
 * команды 5 на 5 с возвратом в бой, сопровождение, удар по наземным целям, гонка по кольцам, свободный полёт,
 * посадка на авианосец. Модель пишет ТЕМУ (данные), игру собирает движок.
 *
 *   import { flight } from '/lib/golem-kit@1/genre-flight.js'
 *   flight({ theme: { title: 'Sky Duel', lang: 'en', craft: { kind: 'jet' }, goal: { type: 'dogfight', kills: 5 } } })
 *
 * Части: тема genre-flight-theme.js, мир genre-flight-land.js (высоты, полосы, кольца, цели), расчёт
 * genre-flight-sim.js (+ combat, bot, math), вид genre-flight-view.js (+ world, sky, ground, props, fx, look3d-plane),
 * экран genre-flight-hud.js, звук genre-flight-sound.js, ввод genre-flight-input.js, меню genre-flight-menu.js,
 * свой код игры genre-flight-extend.js.
 */
import { look3d } from './look3d.js'
import { realLook } from './look3d-real.js'
import { skyLook } from './genre-behind-sky.js'
import { normalizeTheme, goalLine, craftLabel } from './genre-flight-theme.js'
import { makeLand } from './genre-flight-land.js'
import { createFlight } from './genre-flight-sim.js'
import { autoPilot } from './genre-flight-bot.js'
import { SPEC, clamp, wrap, len, sub, yawOf, pitchOf, fwdOf } from './genre-flight-math.js'
import { makeFlightView } from './genre-flight-view.js'
import { makeFlightHud } from './genre-flight-hud.js'
import { makeFlightSound } from './genre-flight-sound.js'
import { makeFlightInput, FLIGHT_SENS } from './genre-flight-input.js'
import { flightMenu } from './genre-flight-menu.js'
import { flightExtend } from './genre-flight-extend.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { makeFeedHud } from './team-feed-hud.js'

export { normalizeTheme, checkTheme } from './genre-flight-theme.js'

export function flight(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('flight: include /lib/golem-kit@1/golem-kit.js first')
  const raw = (opts && opts.theme !== undefined ? opts.theme : opts) || {}
  const { theme: T, warnings } = normalizeTheme(raw)
  if (warnings.length) console.warn('[flight] theme: ' + warnings.join('; '))
  return flightGame(raw, T, warnings)
}

function flightGame(raw, T, warnings) {
  const G = globalThis.Golem
  document.documentElement.lang = T.lang
  document.title = T.title
  const X = T.texts, SND = G.sound
  const W = makeLand(T)
  // Огромная сцена: свой туман, своё небо и земля; у look3d берём свет, палитру, рендер и шрифт.
  const sky = skyLook(G, T)
  let L
  try { L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: false, fov: 60, ground: false, hills: false, clouds: false, backdrop: false, light: sky.light }) } finally { sky.restore() }
  // Реализм ставим сразу (как genre-fps): его обёртка L.render ложится под обёртку ангара меню, а свой туман и небо
  // мир полёта кладёт поверх (ночной купол стиля радиусом 10 м прячем: у полёта своё небо).
  if (T.style === 'real') {
    const had = new Set(L.scene.children)
    realLook(L, { time: T.time })
    for (const o of L.scene.children) if (!had.has(o) && o.isMesh && o.renderOrder === 1000) o.visible = false
  }
  const sim = createFlight(T, W, { seed: 1 })
  const view = makeFlightView(L, T, sim, W)
  const hud = makeFlightHud(T, L, view, sim)
  const FS = makeFlightSound(G)
  const feed = makeFeedHud({ font: L.look.font, weight: L.look.weight, night: L.look.night, us: T.teams.us.color, them: T.teams.them.color, accent: L.palette.accent, danger: L.palette.danger }, { top: 'calc(64px + env(safe-area-inset-top,0px))' })
  feed.show(false)
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  if (SND.bank) SND.bank.load('guns boom hits')
  // Звуки темы (sounds.gun, missile, explode...) главнее своих.
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  const ext = wireExtend('flight', sim, flightExtend(T, sim, {
    say: (t) => hud.banner(t, '', false, 2),
    text: (p, t) => hud.toast(t),
  }), { L, lines: hud })
  const IN = makeFlightInput(G, T, L, sim)
  const rig = IN.rig
  const inp = {}

  // ---------- отклик на события ----------
  let ended = false, best = G.store.get('best', 0), engine = false, endTimer = 0, shotT = 0, flakT = 0, escortAlive = -1
  const results = []
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const pl = () => sim.player
  const far = (at) => (at ? len(sub(at, pl().pos)) : 0)
  const nameOf = (u) => (!u ? '' : u === pl() ? T.craft.name || craftLabel(T, u.kind) : u.name || u.sub || '')
  function feel(e) {
    const p = pl(), me = e.a === p
    switch (e.type) {
      case 'count': hud.banner(String(e.n), '', false, 0.9); SND.play('tap', { vol: 0.8, pitch: 0.8 }); break
      case 'go': hud.banner(X.go, goalLine(T), false, 2); SND.play('levelup'); SND.music.intensity(0.55, 1.5); break
      case 'fire':
        if (me && e.weapon === 'missile') { if (!file('missile')) FS.missile(true) }
        else if (me && (e.weapon === 'bomb' || e.weapon === 'rocket')) { if (!file('bomb')) FS.missile(false) }
        else if (!me && e.weapon === 'gun' && shotT <= 0 && far(e.a.pos) < 700) { shotT = 0.12; FS.shot(SPEC[e.a.kind].tracer, far(e.a.pos)) }
        break
      case 'missile': if (!me && e.target === p) FS.missile(false); break
      case 'hit':
        view.hit(e)
        if (e.by === p && !me) { hud.hit(false); if (!file('hit')) FS.hit(0.8) }
        if (me) { hud.hurt(e.dmg / p.maxHp); FS.hurt(clamp(e.dmg / 30, 0.4, 1)); view.shake(clamp(e.dmg / 25, 0.3, 1.4)) }
        break
      case 'kill': {
        view.kill(e)
        const d = far(e.at), big = e.a.role === 'escort' || e.a.type === 'ground'
        if (!file('explode', { vol: clamp(1 - d / 2500, 0.15, 1) })) FS.boom({ big, dist: d })
        if (d < 400) view.shake(clamp(1 - d / 400, 0.2, 1))
        if (e.a.type === 'air') feed.kill({ a: nameOf(e.by) || '·', b: nameOf(e.a), at: e.by ? e.by.team : 1 - e.a.team, bt: e.a.team, how: '', mine: e.by === p || me })
        if (e.by === p && !me) {
          hud.hit(true)
          if (!file('kill')) SND.play('score', { vol: 0.7 })
          if (e.multi > 1) feed.burst(X.kill + ' x' + e.multi, '')
          else if (e.a.type === 'air' && T.goal.type !== 'team') hud.toast(X.kill)
        }
        if (me) { hud.banner(X.destroyed, '', true, 2); view.shake(1.6) }
        else if (e.a.team === p.team && e.a.type === 'air' && e.a.role !== 'escort') hud.toast(X.allyDown)
        break
      }
      case 'crash': if (me) { hud.banner(X.crashed, '', true, 2); view.shake(2); FS.boom({ big: true, dist: 0 }) } break
      case 'landed': if (me) { hud.banner(X.landed, '', false, 2); if (!file('land')) SND.play('powerup', { vol: 0.6 }) } break
      case 'ring': hud.toast(X.ring + ' ' + e.n + '/' + e.of); if (!file('ring')) SND.play('score', { vol: 0.8, pitch: 4 }); break
      case 'lap': hud.banner(X.lap + ' ' + e.lap, '', false, 1.4); break
      case 'target': hud.toast(X.targetDone + ' ' + e.n + '/' + e.of); break
      case 'escort':
        if (escortAlive >= 0 && e.alive < escortAlive) { hud.banner(X.escortLost, '', true, 1.8); SND.play('deny', { vol: 0.7 }) }
        else if (e.hit) hud.toast(X.escortHit)
        escortAlive = e.alive
        break
      case 'reinforce': hud.toast(X.reinforce); break
      case 'last': hud.banner(X.lastEnemy, '', false, 1.6); SND.play('boss', { vol: 0.5 }); SND.music.intensity(1, 1.5); break
      case 'out': if (me) hud.toast(X.outOfArea); break
      case 'overheat': if (me) hud.toast(X.overheat); break
      case 'boost': if (me && !file('boost')) FS.missile(false); break
      case 'flare': if (me) { if (!file('flare')) FS.flare(); hud.toast(X.flaresOut) } break
      case 'respawn': if (me) { IN.reset(); view.reset(); hud.toast(X.go) } break
      case 'impact': {
        view.impact(e)
        const d = far(e.at)
        if (d < 3000 && !file('explode', { vol: clamp(1 - d / 2500, 0.15, 1) })) FS.boom({ big: e.kind === 'bomb' || e.kind === 'wreck', dist: d, water: e.water })
        if (d < 300) view.shake(clamp(1 - d / 300, 0.2, 1) * (e.kind === 'bomb' ? 1.4 : 0.8))
        break
      }
      case 'puff': view.puff(e); break
      case 'flak': view.flak(e.at); if (flakT <= 0 && far(e.at) < 500) { flakT = 0.25; FS.boom({ dist: far(e.at) }) } break
      case 'won': hud.banner(e.why === 'time' ? X.timeUp : X.win, '', false, 2); later(() => finish(true), 1800); break
      case 'lost': later(() => finish(false), 1900); break
    }
  }
  const feelSafe = (e) => { try { feel(e) } catch (err) { console.warn('[flight] ' + e.type, err) } }

  function finish(won) {
    if (ended) return
    ended = true
    const S = sim.S
    stopSound()
    results.push({ won, t: S.t, score: S.score, kills: S.kills, why: S.why })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false); feed.show(false); IN.showSlider(false)
    file(won ? 'win' : 'lose')
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock()
    const tt = Math.floor(S.t / 60) + ':' + String(Math.floor(S.t % 60)).padStart(2, '0')
    const line = (T.goal.type === 'race' ? X.rings + ' ' + sim.snapshot().rings.passed : X.kills + ': ' + S.kills) + ' · ' + X.time + ' ' + tt
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, sound: !T.sounds.win })
    else flow.over({ title: X.lose, subtitle: S.why === 'crash' ? X.crashed : line, score: S.score, best, sound: !T.sounds.lose })
  }
  function stopSound() { if (engine) { FS.pause(); engine = false } }

  // ---------- цикл ----------
  function music() {
    const S = sim.S, p = pl()
    let near = 0
    for (const u of S.air) if (u.alive && u.team !== p.team && len(sub(u.pos, p.pos)) < 2500) near++
    return clamp(0.4 + near * 0.12 + (S.warn ? 0.2 : 0) + (1 - p.hp / p.maxHp) * 0.2, 0.3, 1)
  }
  let musicT = 0
  const playing = () => !!flow && flow.state === 'play' && !ended
  function update(dt) {
    if (ended) return
    shotT -= dt; flakT -= dt
    IN.read(inp, playing())
    ext.step(dt, inp, feelSafe)
    if ((musicT -= dt) <= 0) { musicT = 2; if (sim.S.phase === 'fight') SND.music.intensity(music(), 2) }
  }
  function render(dt) {
    const p = pl(), on = playing()
    view.sync(dt)
    view.camera(dt, rig)
    hud.sync(dt, rig)
    feed.sync(dt)
    if (engine) {
      const sp = SPEC[p.kind]
      FS.update(dt, { thr: p.thr, speed: len(p.vel), max: sp.max, boost: p.boosting, alive: p.alive, on, cloud: view.cloud })
      FS.guns(on && p.alive && p.firing, sp.tracer)
      const lk = p.lock.target && p.missiles > 0 ? (p.lock.locked ? 'locked' : p.lock.p > 0 ? 'locking' : '') : ''
      FS.tones(on && p.alive ? { lock: lk, warn: sim.S.warn || '', stall: p.stall, pullUp: p.pullUp } : { lock: '', warn: '', stall: false, pullUp: false })
    }
    L.render()
  }
  function begin() {
    clearTimeout(endTimer)
    ended = false
    escortAlive = -1
    G.time.reset()
    hud.show(true); feed.show(true); IN.showSlider(true)
    FS.motor(pl().kind)
    engine = true
    IN.reset()
  }
  function start() {
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    view.reset()
    begin()
    SND.music.intensity(0.4, 1)
    ext.begin('')
  }
  function focus(name) {
    if (!sim.focus(name)) return
    view.reset()
    begin()
    ext.begin(name)
  }
  // Выбор машины в ангаре: тема берёт её как свою, расчёт и ввод перестраиваются при старте.
  function pickCraft(c) {
    if (!c) return
    T.craft = c
    sim.setCraft(c)
    IN.setCraft(c.kind)
  }
  const loop = G.loop(update, render)
  const kind0 = T.craft.kind
  const controls = G.isTouch ? (SPEC[kind0].hover ? X.touchHeli || X.touch : X.touch) : SPEC[kind0].hover ? X.keysHeli : X.keys
  let flow = null
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || T.intro || goalLine(T), controls, lang: T.lang, loop, music: T.music, orientation: 'landscape', start,
    menu: () => { clearTimeout(endTimer); hud.show(false); feed.show(false); IN.showSlider(false); ended = true; stopSound() },
    pause: () => { if (flow && flow.state === 'pause') { ext.pause(true); FS.pause(); engine = false } },
    resume: () => { ext.pause(false); FS.motor(pl().kind); engine = true },
    mainMenu: G.title ? G.title.of(T.menu, flightMenu(G, L, T, pickCraft)) : undefined,
  })

  // ---------- проверка ботом: те же кнопки и та же мышь, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { cam: { yaw: Math.round(rig.yaw * 100) / 100, pitch: Math.round(rig.pitch * 100) / 100, cockpit: rig.cockpit, far: rig.far }, warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const held = {}
    const set = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    let last = performance.now()
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const now = performance.now(), dt = clamp((now - last) / 1000, 0.01, 0.2)
      last = now
      const p = pl()
      if (p.alive && sim.S.phase === 'fight') {
        // Тот же пилот, что у ботов: куда смотреть и что жать; ведём кружок мышью, жмём кнопки.
        const o = autoPilot(sim, dt)
        const aim = o.aim || fwdOf(p.q)
        bot.look(-wrap(yawOf(aim) - rig.yaw) / FLIGHT_SENS * 0.7, -(pitchOf(aim) - rig.pitch) / FLIGHT_SENS * 0.7)
        set('fire', !!o.fire)
        set('boost', !!o.boost)
        if (SPEC[p.kind].hover) {
          set('up', o.fwd > 0.2); set('down', o.fwd < -0.2)
          set('lift', o.lift > 0.2); set('sink', o.lift < -0.2)
        } else { set('up', p.thrT < 0.8); set('down', false) }
        if (o.missile) await bot.press('missile', 40)
        if (o.flare) await bot.press('flare', 40)
        if (o.bomb) await bot.press('bomb', 40)
      } else for (const a of Object.keys(held)) set(a, false)
      await bot.wait(40)
    }
    for (const a of Object.keys(held)) set(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню (самолёты, трассеры, вспышки).
  view.sync(0)
  view.camera(0, rig)
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  const api = { theme: T, warnings, L, sim, view, hud, feed, flow, loop, results, focus, land: W, rig, input: IN, sound: FS, SENS: FLIGHT_SENS }
  ext.attach(api)
  globalThis.__flight = api
  return api
}
