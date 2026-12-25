/*
 * genre-world.js: движок «3D-мир из-за спины» для бесплатных 3D-игр Golem (Дима 28.11.2026: половина бесплатных 3D-игр
 * не подходила ни под один движок жанра и писалась с нуля из шаров и коробок — «Школьная тайна», «Ragdoll Graveyard»).
 * Агент получает готовый живой мир и пишет только тему.
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   import { world } from '/lib/golem-kit@1/genre-world.js'
 *   world({ theme: { title, lang, world: { kind, size, time, weather, seed }, camera, hero, people, items, zones, goals, timer, lives, alarm, texts, sounds, music } })
 *
 * Тема: genre-world-theme.js; мир по зерну: genre-world-gen.js и genre-world-kinds.js (улица, школьный двор, парк,
 * кладбище, деревня, база, лес); игра без вида: genre-world-sim.js (герой, предметы, цели) и genre-world-ai.js
 * (роли жителей, конус обзора, тревога); бот: genre-world-bot.js; вид: genre-world-view.js и genre-world-scene.js
 * (модели golem-world@1 и golem-city@1, люди и монстры бестиария); экран: genre-world-hud.js; звук: genre-world-sound.js;
 * свой код (js/extra.js): genre-world-extend.js.
 * Управление: WASD — идти (от камеры), мышь — смотреть (щелчок захватывает указатель), стрелки — повернуть камеру,
 * Shift — бег, C — присесть, Пробел — прыжок, E — взять, положить, поговорить, открыть; F или щелчок — удар.
 * Телефон: стик, палец справа — камера, кнопки: действие, удар, присесть, прыжок.
 */
import { normalizeTheme } from './genre-world-theme.js'
import { genWorld } from './genre-world-gen.js'
import { createSim } from './genre-world-sim.js'
import { makeBot } from './genre-world-bot.js'
import { makeExtend } from './genre-world-extend.js'
import { fill, ITEM_PACKS } from './genre-world-data.js'
import { goalText } from './genre-world-theme.js'
import { eyeKeys } from './genre-topdown-city-eye.js'
import { stickToWorld } from './genre-iso.js'
import { worldSolid } from './genre-world-solid.js'

// Небо и свет по времени суток и погоде: палитра сеттинга подменяется на время сборки сцены (как у genre-td).
export const TIME_LOOK = {
  morning: { sky: '#86bfe8', horizon: '#ffe2c4', sun: '#ffdcae' },
  dusk: { sky: '#46568a', horizon: '#f2a273', sun: '#ffb27a', air: 'pollen' },
  night: { sky: '#0a1330', horizon: '#243258', sun: '#a9bcff', night: 1, stars: 1, air: 'pollen' },
}
export const WEATHER_LOOK = {
  cloudy: { sky: '#8a9aab', horizon: '#c9d1d8' }, rain: { sky: '#5e6a78', horizon: '#9aa4ae' },
  fog: { horizon: '#b8c2c8' }, snow: { sky: '#9aa8b8', horizon: '#e4e9ee' },
}
let K3 = null
try {
  const [a, b, c, d, e, f, g] = await Promise.all([import('./look3d.js'), import('./genre-world-view.js'), import('./genre-world-hud.js'), import('./genre-world-sound.js'), import('./look3d-world-lib.js'), import('./look3d-bestiary.js'), import('./look3d-real-stage.js')])
  K3 = { real: g, look3d: a.look3d, makeWorldView: b.makeWorldView, makeHud: c.makeHud, HAND: c.HAND_ICON, CROUCH: c.CROUCH_ICON, makeWorldSound: d.makeWorldSound, loadWorldLib: e.loadWorldLib, bestiaryOf: f.bestiaryOf }
} catch (e) { console.warn('[world] 3D view did not load (three importmap?)', e) }

export function world(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('world: include /lib/golem-kit@1/golem-kit.js first')
  if (!K3) throw new Error('world: add the three importmap to index.html (the engine is 3D)')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  if (warnings.length) console.warn('[world] theme: ' + warnings.join('; '))
  const rawMenu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const W = genWorld(T)
  const sim = createSim(T, W, { seed: 1 })
  const X = T.texts, SND = G.sound, touch = !!G.isTouch
  const io = { lines: new Map() }
  const hooks = makeExtend(sim, T, {
    say: (t) => (io.hud ? io.hud.banner(t, '', false, 2.4) : null),
    line: (id, t) => { if (io.hud) io.hud.line(id, t); else if (t) io.lines.set(id, t); else io.lines.delete(id) },
  })
  const g = hooks.game
  const api = { theme: T, warnings, sim, world: W, results: [], on: g.on, every: g.every, state: g.state, act: g.act, hud: { line: g.hud.line } }
  globalThis.__world = api
  // Сцена: палитра времени суток и погоды на время сборки.
  const S0 = G.looks.settings ? G.looks.settings[T.setting] : null, keep = S0 && { ...S0 }
  if (S0) Object.assign(S0, TIME_LOOK[T.world.time] || {}, WEATHER_LOOK[T.world.weather] || {})
  let L
  try { L = K3.look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), fov: 60, hills: false, grass: !((r) => r && (r.grass === false || (r.look && r.look.grass === false)))(opts && opts.theme !== undefined ? opts.theme : opts), air: T.world.weather !== 'rain' && T.world.weather !== 'snow' && T.world.time !== 'day' }) } finally { if (S0) { for (const k of Object.keys(S0)) if (!(k in keep)) delete S0[k]; Object.assign(S0, keep) } }
  // Трава травинками (look3d-toon-grass.js, мульт днём): только на покрытии «трава» карты мира, не под предметами.
  if (L.grass) L.grass.mask((x, z) => W.surfAt(x, z) === 'grass' && !W.blocked(x, z)).tint(T.kind.ground, 0.72)
  if (L.sun) L.sun.intensity *= { day: 1, morning: 0.9, dusk: 0.62, night: 0.28 }[T.world.time] * (T.world.weather === 'clear' ? 1 : 0.7)
  if (L.hemi) L.hemi.intensity *= { day: 1, morning: 1, dusk: 0.8, night: 0.55 }[T.world.time]
  // Реализм (style: 'real', look3d-real-stage.js): свет по времени суток мира (утро — рассвет), до сборки вида.
  const RL = K3.real.realStage(L, T, { time: { morning: 'dawn' }[T.world.time] || T.world.time, far: 1.6 })
  api.L = L; api.real = RL
  // Настоящая геометрия (genre-world-solid.js): герой запрыгивает на ящик, сено, телегу и стоит на них.
  worldSolid(L, W, sim)
  // Модели мира и жителей — до сборки вида (экран загрузки набора ждёт).
  const models = [...new Set([T.hero.model, ...T.people.map((p) => p.model), ...(T.items.some((i) => i.model === 'body') ? ['Human', 'Woman'] : [])])]
  const beasts = K3.bestiaryOf(L).preload(models)
  const packs = [...new Set([...T.kind.packs, ...T.items.map((i) => ITEM_PACKS[i.model]).filter(Boolean)])]
  const libP = K3.loadWorldLib(packs, T.kind.city)
  let V = null, hud = null, amb = null, flow = null, ended = false
  api.L = L
  api.ready = Promise.all([libP, Promise.resolve(beasts).catch(() => null)]).then(([lib]) => { build(lib); return api })

  // ---------- ввод ----------
  G.input.bind({ act: ['KeyE', 'Enter'], hit: ['KeyF', 'KeyJ', 'Mouse0'], run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'], jump: ['Space'] })
  if (T.camera === 'behind') G.input.bind({ left: ['KeyA'], right: ['KeyD'], camL: ['ArrowLeft'], camR: ['ArrowRight'] })
  const pad = G.touch({
    joystick: 'left', look: T.camera === 'behind',
    buttons: [{ action: 'act', icon: K3.HAND, size: 84 }, { action: 'hit', icon: 'punch', ...(T.camera === 'behind' ? { look: true } : {}) }, { action: 'crouch', icon: K3.CROUCH, mode: 'toggle' }, { action: 'jump', icon: 'jump' }],
  })
  const WV = [0, 0], inp = { mx: 0, mz: 0 }
  function readInput(dt) {
    const a = G.input.axis(), m = Math.hypot(a.x, a.y)
    if (V.rig) {
      const lk = G.input.look
      V.rig.look(lk.dx, lk.dy)
      V.rig.turn((G.input.down('camR') ? 1 : 0) - (G.input.down('camL') ? 1 : 0), dt)
      V.rig.stick(a.x, a.y, WV)
    } else stickToWorld(a.x, a.y, V.yaw(), WV)
    inp.mx = WV[0]; inp.mz = WV[1]
    inp.crouch = G.input.down('crouch')
    inp.run = G.input.down('run') || (touch && m > 0.93 && !inp.crouch)
    inp.jump = G.input.pressed('jump'); inp.act = G.input.pressed('act'); inp.hit = G.input.pressed('hit')
    return inp
  }

  // ---------- отклик ----------
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }
  function feel(e) {
    const it = e.it, nm = it ? it.def.name : ''
    switch (e.type) {
      case 'pick': sound('pick', it.def.kind === 'key' ? 'gem' : 'coin', { vol: 0.55 }); hud.toast('+ ' + nm + (it.def.kind === 'collect' ? ' ' + (sim.S.collected[it.id] || 0) + '/' + it.def.count : '')); break
      case 'carry': sound('pick', 'pop', { vol: 0.5 }); break
      case 'drop': SND.play('pop', { vol: 0.35, pitch: -4 }); break
      case 'deliver': sound('deliver', 'powerup', { vol: 0.55 }); hud.banner(fill(X.delivered, { item: nm }), '', false, 1.4); break
      case 'talk': sound('talk', 'open', { vol: 0.4 }); break
      case 'use': sound('door', 'open', { vol: 0.6 }); SND.play('gem', { vol: 0.4 }); hud.toast(X.opened); break
      case 'locked': SND.play('deny', { vol: 0.5 }); hud.toast(X.door); break
      case 'spotted': sound('spotted', 'boss', { vol: 0.45 }); hud.banner(X.spotted, e.p.def.name, true, 1.6); SND.music.intensity(1, 0.5); break
      case 'lost': SND.play('back', { vol: 0.4 }); hud.toast(X.lost); SND.music.intensity(0.4, 2); break
      case 'caught': sound('caught', 'hurt', { vol: 0.7 }); hud.banner(X.caught, '', true, 1.6); break
      case 'swing': SND.play('swing', { vol: 0.4 }); break
      case 'shot': SND.play('pistol', { vol: 0.45 }); break
      case 'hit': case 'down': sound('hit', 'hit_flesh', { vol: 0.55 }); break
      case 'kill': SND.play('kill', { vol: 0.5 }); break
      case 'hurt': sound('hurt', 'hurt', { vol: 0.6 }); break
      case 'jump': SND.play('jump', { vol: 0.25 }); break
      case 'land': SND.play('land', { vol: 0.2 }); break
      case 'goal': {
        sound('goal', 'levelup', { vol: 0.55 })
        const nx = T.goals[sim.S.gi]
        if (nx) hud.banner(X.stepDone, goalText(T, nx, 0), false, 2)
        break
      }
      case 'sneakFail': SND.play('deny', { vol: 0.5 }); hud.banner(X.sneakFail, '', true, 2); break
      case 'life': hud.banner(e.why === 'hurt' ? X.hurt : X.caught, '♥ ' + Math.max(0, e.lives), true, 1.6); break
      case 'say': hud.banner(e.text, '', false, 2.4); break
      case 'win': ended = true; setTimeout(() => finish(true), 1100); break
      case 'lose': ended = true; setTimeout(() => finish(false), e.why === 'time' ? 300 : 900); if (e.why === 'time') hud.banner(X.timeUp, '', true, 2); break
    }
  }
  let best = G.store.get('worldBest', 0)
  function finish(won) {
    if (flow.state !== 'play') return
    const S = sim.S
    api.results.push({ won, stars: S.stars, score: S.score, goal: S.gi, t: Math.round(S.t) })
    if (S.score > best) { best = S.score; G.store.set('worldBest', best) }
    hud.show(false); if (amb) amb.stop(); unlock()
    file(won ? 'win' : 'lose')
    const stars = won ? '★'.repeat(S.stars) + '☆'.repeat(3 - S.stars) + ' · ' : ''
    const line = stars + S.gi + '/' + T.goals.length + ' · ♥ ' + Math.max(0, S.lives)
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, sound: !T.sounds.win })
    else flow.over({ title: X.lose, subtitle: line, score: S.score, best, sound: !T.sounds.lose })
  }
  const unlock = () => { if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock() }

  // ---------- сборка после загрузки моделей ----------
  function build(lib) {
    V = K3.makeWorldView(L, T, sim, lib, { touch })
    if (RL) K3.real.realDress(L, L.scene, { top: true, maps: true })
    hud = K3.makeHud(T, sim, V, { touch })
    io.hud = hud
    for (const [id, t] of io.lines) hud.line(id, t)
    hud.show(false)
    amb = K3.makeWorldSound(G, T)
    if (V.rig && G.input.lockPointer) G.input.lockPointer(L.renderer.domElement)
    V.reset()
    let botInput = null
    api.setBotInput = (f) => { botInput = f }
    const loop = G.loop((dt) => {
      if (flow.state !== 'play') return
      const i = readInput(dt)
      const evs = sim.step(dt, botInput ? botInput(dt, i) : i)
      for (const e of evs) { try { feel(e); V.feel(e) } catch (err) { console.warn('[world] ' + e.type, err) } }
      hooks.feed(evs)
      hooks.tick(ended ? 0 : dt)
      const H = sim.S.hero
      let near = 0
      for (const p of sim.S.people) if ((p.x - H.x) ** 2 + (p.z - H.z) ** 2 < 64) near++
      amb.update(dt, { surface: W.surfAt(H.x, H.z), moving: H.moving && (sim.solid ? H.ground !== false : H.y <= 0), run: H.run, crouch: H.crouch, near })
    }, (dt) => {
      V.sync(dt, (api.clock = (api.clock || 0) + dt))
      if (hud) hud.sync(dt)
      L.render()
    })
    flow = G.flow({
      title: T.title, subtitle: X.intro, controls: touch ? X.touch : X.keys, lang: T.lang, loop, music: T.music, orientation: 'landscape',
      start() {
        ended = false
        G.time.reset()
        sim.reset(1 + Math.floor(Math.random() * 1e6))
        V.reset(); hud.show(true)
        SND.music.intensity(0.35, 1)
        hooks.start()
      },
      menu: () => { hud.show(false); amb.stop(); unlock() },
      pause: () => { hooks.pause(true); amb.stop(); unlock() },
      resume: () => hooks.pause(false),
      // Главное меню: камера из-за спины облетает героя, свои виды (сверху, изометрия) тоже облёт.
      mainMenu: G.title ? G.title.of(rawMenu, { scene: G.title.orbit(L) }) : undefined,
    })
    Object.assign(api, { L, view: V, hud: { ...api.hud, banner: hud.banner }, flow, loop })
    try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  }

  // ---------- проверка ботом: те же клавиши, что у игрока ----------
  G.test.state(() => (sim.S ? Object.assign(sim.snapshot(), { kind: T.world.kind, camera: T.camera, warnings: warnings.slice(0, 4), ready: !!V }) : null))
  G.test.autoplay(async (bot) => {
    await api.ready
    const ai = makeBot(sim), held = { up: false, down: false, left: false, right: false, crouch: false, run: false }
    let last = performance.now()
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000)
      last = now
      const d = ai.decide(dt)
      const k = eyeKeys(d.mx, d.mz, V.yaw())
      const want = { ...k, crouch: !!d.crouch, run: !!d.run }
      for (const a of Object.keys(held)) if (want[a] !== held[a]) { held[a] = want[a]; bot.hold(a, want[a]) }
      if (d.act) await bot.press('act', 40)
      if (d.hit) await bot.press('hit', 40)
      await bot.wait(40)
    }
    for (const a of Object.keys(held)) if (held[a]) bot.hold(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })
  return api
}

export default world
