/*
 * genre-behind.js: движок жанра «камера за спиной» для бесплатных игр Golem (Дима 26.11.2026: бесплатная игра
 * стартует с готовой основы жанра, агент пишет тему, а не игру с нуля). Два режима: гонка (mode: 'race') и
 * 3D-платформер (mode: 'platform').
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   import { behind } from '/lib/golem-kit@1/genre-behind.js'
 *   behind({ theme: { mode, camera, title, lang, style, setting, time, weather, goal, vehicle, track, rivals, chaser,
 *                     hero, level, enemies, items, lives, texts, music, sounds } })
 *
 * Тема (данные агента) проверяется genre-behind-theme.js. Гонка: трасса genre-behind-track.js, игра
 * genre-behind-race.js, вид genre-behind-view-race.js. Платформер: уровень genre-behind-level.js, игра
 * genre-behind-plat.js, вид genre-behind-view-plat.js. Общие: время суток и погода genre-behind-sky.js, модели
 * genre-behind-models.js, экран genre-behind-hud.js, боты genre-behind-bot.js. Здесь: ввод (клавиши, пальцы),
 * отклик на каждое событие (L.juice, звук, надписи), двигатель, меню Golem.flow, музыка по накалу,
 * Golem.test.state, точки проверки и встроенный Golem.test.autoplay (те же кнопки, что у игрока).
 *
 * Сетевая гонка (тема online: { max: 2..4 } и net.js на странице): genre-behind-net.js, в меню «Играть по
 * сети» (Golem.flow({ online })). Без поля online всё как в одиночной игре; бот проверки играет один.
 *
 * Камера темы (camera: behind | iso | top, genre-camera.js). За спиной всё как раньше. Сверху и в изометрии угол
 * камеры постоянный: в гонке стик или WASD задают, куда ехать на экране (машина доворачивает сама, как в городе
 * вида сверху), тормоз X или кнопка; в платформере ход от того же угла, Q и E камеру не крутят.
 *
 * Боевая гонка (тема weapons: true | список видов, genre-behind-war-theme.js): ящики с оружием на трассе, ракета,
 * мина, пулемёт и щит, огонь на F или кнопке; попадание даёт занос, а не гибель. Игра genre-behind-war.js, вид
 * genre-behind-view-war.js. Без поля weapons гонка прежняя. В сетевом заезде оружие выключено.
 *
 * Бой на технике (mode: 'battle', алиасы combat, tanks, arena, deathmatch): танки и машины с оружием, камера за спиной
 * облетает мышью, башня наводится за взглядом; всё в genre-behind-battle-game.js и его частях, ветка сразу после
 * проверки темы.
 *
 * Свой код агента (js/extra.js: extra(behind({ theme }))): game.ready, on, every, state, add, act, hud.line,
 * ядро в genre-topdown-hooks.js (общее с genre-topdown.js), события и действия в genre-behind-extend.js.
 * Свой вид из деталей (model) у героя и врагов платформера, машины игрока и водителя, соперников и погони.
 *
 * Приёмы по образцу Kenney Starter Kit Racing и Starter Kit 3D Platformer (MIT, (c) 2023 Kenney, полный
 * текст в конце файла): физика машины и камера гонки, бег, прыжок и двойной прыжок, падающие платформы, камера
 * платформера. Модели Kenney не берём: всё из деталей look3d.
 */
import { look3d } from './look3d.js'
import { normalizeTheme, goalLine } from './genre-behind-theme.js'
import { skyLook, makeWeather } from './genre-behind-sky.js'
import { makeTrack } from './genre-behind-track.js'
import { createRace } from './genre-behind-race.js'
import { makeLevel } from './genre-behind-level.js'
import { createPlat } from './genre-behind-plat.js'
import { makeRaceView } from './genre-behind-view-race.js'
import { makePlatView } from './genre-behind-view-plat.js'
import { makeHud } from './genre-behind-hud.js'
import { raceBot, platBot, keysToRace, keysToPlat } from './genre-behind-bot.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { behindExtend } from './genre-behind-extend.js'
import { beastModels, beastMode } from './genre-bestiary.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { createNetRace, makeNetView, onlineFlow, seatColor } from './genre-behind-net.js'
import { makeWarView } from './genre-behind-view-war.js'
import { behindRealStage, behindRealDress } from './genre-behind-real.js'
import { grassOf } from './look3d-toon-grass.js'
import { battleGame } from './genre-behind-battle-game.js'

const FALL_SOUND = { lava: 'explode', water: 'splash', poison: 'splash', clouds: 'loss', abyss: 'loss' }

export function behind(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('behind: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  if (warnings.length) console.warn('[behind] theme: ' + warnings.join('; '))
  // Бой на технике (mode: 'battle'): своя игра, вид и экран (genre-behind-battle-game.js); гонка и платформер ниже как были.
  if (T.mode === 'battle') return battleGame(opts, T, warnings)
  const rawMenu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const race = T.mode === 'race', boat = race && T.track.surface === 'water'
  // Время суток и погода: палитра сеттинга на время сборки вида, свет и туман в look3d.
  const sky = skyLook(G, T)
  let L
  try { L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), fov: 58, grass: grassOf(opts && opts.theme !== undefined ? opts.theme : opts) && race && !boat && T.setting !== 'modern', ground: race && !boat, hills: race && !boat ? undefined : false, light: sky.light }) } finally { sky.restore() }
  const J = L.juice, SND = G.sound, PL = L.palette, X = T.texts
  // Реализм (style: 'real', genre-behind-real.js): ставится до вида, чтобы склейки взяли его поверхности.
  const RL = behindRealStage(L, T)
  const weather = makeWeather(L, T)
  const track = race ? makeTrack(T) : null, level = race ? null : makeLevel(T)
  // ?ghop=1: подскок на заносе в гонке без поля темы (track.hop), ?ghop=0 выключает.
  const hopQ = typeof location !== 'undefined' ? (/[?&]ghop=([01])\b/.exec(location.search || '') || [])[1] : undefined
  if (race && hopQ === '0') T.track.hop = false
  const sim = race ? createRace(T, track, { seed: 1, hop: hopQ === '1' }) : createPlat(T, level, { seed: 1 })
  const view = race ? makeRaceView(L, T, sim, track) : makePlatView(L, T, sim, level)
  if (RL) behindRealDress(L, T, track, view)
  // Модели бестиария врагов платформера грузятся до старта: экран загрузки набора ждёт их (Golem.loading).
  const beasts = race ? null : bestiaryOf(L).preload(beastModels((T.foes || []).map((d) => ({ name: d.name, look: d.look, model: d.model })), beastMode()))
  // Сетевая гонка (genre-behind-net.js): поле темы online и net.js на странице. NET заводится ниже.
  const online = race ? onlineFlow(T, G.net) : undefined
  if (race && T.online && !online) { warnings.push('online: include /lib/golem-kit@1/net.js after golem-kit.js'); console.warn('[behind] theme: ' + warnings[warnings.length - 1]) }
  let NET = null, netView = null
  const hud = makeHud(T, L, { track, level, dots: () => (NET && NET.live ? NET.dots() : null) })
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  // Свой код: подписки, снимок, действия, добавленное в сцену, строки экрана.
  const ext = wireExtend('behind', sim, behindExtend(T, sim, {
    say: (t) => hud.banner(t, '', false, 2),
    text: (p, t) => L.fx.text(p, t, { color: '#69ff7e', size: 22 }),
  }), { L, lines: hud })
  const sound = (k, name, o) => { if (!file(k, o)) SND.play(name, o) }

  // ---------- ввод ----------
  // FIXED: камера темы с постоянным углом (сверху, изометрия). У героя платформера ход от угла камеры. Машина при любой
  // камере рулится от себя, как за спиной (Дима 28.11.2026: «вперёд всегда вперёд, а не от камеры»): вверх газ,
  // вниз тормоз и задний ход, влево и вправо руль; те же кнопки телефона.
  const FIXED = T.camera !== 'behind'
  // WAR: боевая гонка, огонь на F, J или Enter; на телефоне кнопка огня первой, в углу под большим пальцем.
  const WAR = race && !!T.weapons, fireBtn = WAR ? [{ action: 'fire', icon: 'fire', size: 80 }] : []
  if (race) G.input.bind({ boost: ['ShiftLeft', 'ShiftRight', 'KeyN', 'KeyL'], drift: ['Space', 'KeyK'], ...(WAR ? { fire: ['KeyF', 'KeyJ', 'Enter'] } : {}) })
  else G.input.bind({ jump: ['Space', 'KeyJ', 'KeyK'], camL: 'KeyQ', camR: 'KeyE' })
  const pad = race
    ? G.touch({ joystick: false, buttons: [{ action: 'left', icon: 'left', side: 'left', size: 78 }, { action: 'right', icon: 'right', side: 'left', size: 78 }, ...fireBtn, { action: 'boost', icon: 'dash', size: 80 }, { action: 'drift', icon: 'special' }, { action: 'down', icon: 'down' }] })
    : G.touch({ joystick: 'left', buttons: [{ action: 'jump', icon: 'jump', size: 88 }] })
  const warView = WAR ? makeWarView(L, T, sim, track, view, { hud, sound, pad }) : null
  const inp = {}
  function readInput() {
    const I = G.input, a = I.axis()
    if (race) {
      // Руль и газ по кнопкам отдельно: у оси диагональ нормирована, газ в повороте падал бы до 0.7.
      const kx = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0), ky = (I.down('up') ? 1 : 0) - (I.down('down') ? 1 : 0)
      inp.steer = kx || a.x
      // Телефон: газ сам, кнопка вниз тормозит.
      inp.gas = G.isTouch ? (I.down('down') ? -1 : 1) : ky || -a.y
      inp.drift = I.down('drift'); inp.boost = I.pressed('boost'); inp.fire = WAR && I.pressed('fire')
    } else {
      inp.x = a.x; inp.y = a.y; inp.jump = I.pressed('jump')
      inp.turn = (I.down('camR') ? 1 : 0) - (I.down('camL') ? 1 : 0)
    }
  }

  // ---------- отклик: каждое событие видно, слышно и ощутимо ----------
  let ended = false, best = G.store.get('best', 0), clock = 0, engine = null, hoofT = 0
  const results = []
  let endTimer = 0
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const carObj = (c) => view.cars[sim.S.cars.indexOf(c)]
  const label = { boost: X.nitro, coin: '+10', repair: X.repair }
  function feelRace(e) {
    const pl = sim.S.cars[0], me = e.c === pl, o = e.c ? carObj(e.c) : null
    switch (e.type) {
      case 'count': hud.banner(String(e.n), '', false, 0.9); SND.play('tap', { vol: 0.8, pitch: 0.8 }); break
      case 'go': hud.banner(X.go, goalLine(T), false, 1.4); sound('go', 'levelup'); SND.music.intensity(0.55, 1.5); break
      case 'boost':
        if (!me || !o) break
        L.fx.boost(o, e.by === 'nitro' ? 1.7 : e.by === 'pad' ? 1.1 : 0.7, { sound: false })
        sound('boost', 'boost', { vol: e.by === 'drift' ? 0.5 : 0.8 })
        if (e.by === 'drift') L.fx.text(o, X.boost, { color: PL.accent, size: 22, lift: 1.5 })
        if (e.by === 'pad') L.fx.burst(o.position.clone().setY(o.position.y + 0.3), { colors: [PL.accent, '#ffffff'], count: 14, speed: 4, life: 0.4, shape: 'spark' })
        break
      case 'rivalBoost': if (o) L.fx.boost(o, 1.1, { sound: false }); break
      case 'drift': if (me) sound('drift', 'swing', { vol: 0.4 }); break
      case 'land': if (me && e.hit > 6) { L.fx.shake(Math.min(0.3, e.hit * 0.02), 0.25); L.fx.dust(o.position.clone()); sound('land', 'land', { vol: 0.6 }) } break
      case 'jump': if (me && e.hop) { L.fx.dust(o.position.clone()); sound('jump', 'jump', { vol: 0.5 }) } break
      case 'wall': {
        const p = o.position.clone().setY(o.position.y + 0.6)
        L.fx.burst(p, { colors: ['#fff6c0', '#ffd34d', '#ffffff'], count: 14, speed: 6, life: 0.35, gravity: -10, shape: 'spark' })
        L.fx.shake(Math.min(0.35, e.hit * 0.025), 0.25)
        sound('crash', 'hit_metal', { vol: Math.min(1, 0.3 + e.hit * 0.05) })
        if (e.hit > 9) hud.toast(X.crash)
        break
      }
      case 'bump': if (o) { L.fx.burst(o.position.clone().setY(o.position.y + 0.8), { colors: ['#ffffff', PL.accent], count: 8, speed: 4, life: 0.3, shape: 'spark' }); SND.play('hit_metal', { vol: 0.4 }) } break
      case 'smash': L.fx.burst(e.at, { colors: [PL.wood || '#9a6438', '#ff7a1a', '#ffffff'], count: 16, speed: 6, up: 4, life: 0.7, gravity: -12, shape: 'confetti' }); J.hitstop(40); L.fx.shake(0.15, 0.2); sound('crash', T.era === 'old' ? 'hit_wood' : 'debris', { vol: 0.7 }); break
      case 'pickup': J.pickup(e.at, { text: label[e.kind] || '', color: e.kind === 'boost' ? PL.accent : e.kind === 'repair' ? PL.danger : PL.gold, sound: false }); sound('pickup', e.kind === 'boost' ? 'powerup' : e.kind === 'repair' ? 'heal' : 'coin', { vol: 0.7 }); break
      case 'lap': hud.banner(e.final ? X.finalLap : X.lap + ' ' + e.n + '/' + e.m, '', false, 1.8); sound('lap', 'levelup'); SND.music.intensity(e.final ? 0.95 : 0.7, 2); break
      case 'gate': hud.banner(X.checkpoint, X.bonus.replace('{n}', e.bonus), false, 1.2); sound('checkpoint', 'gem'); { const g = view.gates[(e.n - 1) % Math.max(1, view.gates.length)]; if (g) L.fx.ring(g.position.clone().setY(g.position.y + 1.5), { color: PL.accent, size: 5, life: 0.5 }) } break
      case 'place': if (sim.S.t - sim.S.raceT0 > 2) hud.toast((e.up ? '▲ ' : '▼ ') + X.placeN.replace('{n}', e.n)); if (e.up) SND.play('score', { vol: 0.6 }); break
      case 'wrong': hud.banner(X.wrong, '', true, 1.3); SND.play('deny'); break
      case 'chase': hud.banner(X.chase, '', true, 1.6); SND.play('boss', { vol: 0.6 }); SND.music.intensity(1, 1.5); break
      case 'caughtHit': J.hurt(1.2, { sound: false }); sound('hurt', 'hurt'); hud.banner(X.hit, '❤'.repeat(Math.max(0, e.hp)), true, 1.4); L.fx.shake(0.4, 0.35); break
      case 'rivalFinish': break
      case 'finish': if (o) { L.fx.confetti(o.position.clone().setY(o.position.y + 2), { sound: false }); J.slowmo(0.35, 0.8) } break
      case 'won': hud.banner(sim.S.place === 1 || T.goal.type !== 'race' ? (T.goal.type === 'escape' ? X.escaped : X.win) : X.placeN.replace('{n}', sim.S.place), '', false, 2); later(() => finish(true), 1700); break
      case 'lost': hud.banner(e.why === 'caught' ? X.caught : e.why === 'time' || (NET && NET.live && NET.out) ? X.timeUp : X.placeN.replace('{n}', sim.S.place), '', true, 2); later(() => finish(false), 1500); break
    }
  }
  const H = () => sim.S.hero, hero = race ? null : view.hero
  const squash = (x, y) => { if (hero) { hero.userData.sq = [x, y] } }
  function feelPlat(e) {
    switch (e.type) {
      case 'jump': L.fx.dust(e.at); squash(0.78, 1.28); sound('jump', 'jump', { vol: 0.6, pitch: e.double ? 1.35 : 1 }); if (e.double) L.fx.ring([e.at[0], e.at[1] + 0.4, e.at[2]], { color: '#ffffff', size: 1.2, life: 0.3 }); break
      case 'land': if (e.hit > 7) { L.fx.dust(e.at); squash(1.25, 0.75); sound('land', 'land', { vol: 0.45 }) } break
      case 'bounce': { const g = view.own.get(e.id); if (g) g.children[0].scale.y = 0.4; L.fx.ring([e.at[0], e.at[1] + 0.1, e.at[2]], { color: PL.accent, size: 2, life: 0.4 }); squash(0.7, 1.35); SND.play('bounce'); break }
      case 'item': J.pickup(e.at, { text: e.n + (T.goal.type === 'collect' ? '/' + T.goal.count : ''), color: PL.gold, sound: false }); sound('pickup', 'gem', { vol: 0.8 }); if (T.goal.type === 'collect' && T.goal.count - e.n === 3) hud.toast('+3'); break
      case 'coin': L.fx.pickup(e.at, { sound: false }); SND.play('coin', { vol: 0.5 }); break
      case 'heart': J.pickup(e.at, { text: '❤', color: PL.danger, sound: false }); SND.play('heal'); break
      case 'stomp': { const o = view.foeOf(e.i); if (o) J.kill(o, { from: [H().x, H().y, H().z], remove: false }); J.hitstop(50); L.fx.text(e.at, '+50', { color: PL.gold, size: 22 }); sound('stomp', 'pop'); break }
      case 'hurt': J.hurt(1, { sound: false }); if (hero) hero.play('hit'); sound('hurt', 'hurt'); hud.toast(X.hurt); break
      case 'fall': {
        const f = T.level.floor
        if (f === 'lava') L.fx.burst(e.at, { colors: ['#ffb347', '#ff5a1f', '#fff3b0'], count: 30, speed: 5, up: 6, life: 0.9, gravity: -8, shape: 'spark' })
        else if (f === 'water' || f === 'poison') L.fx.burst(e.at, { colors: f === 'water' ? ['#ffffff', '#9fd4ff'] : ['#c8ff8a', '#5fdc3a'], count: 26, speed: 4, up: 6, life: 0.8, gravity: -12 })
        hud.banner(X.fell, '❤'.repeat(Math.max(0, e.hp)), true, 1.4); sound('fall', FALL_SOUND[f] || 'loss', { vol: 0.7 }); L.fx.shake(0.2, 0.25)
        break
      }
      case 'respawn': L.fx.ring([e.at[0], e.at[1] + 0.1, e.at[2]], { color: PL.accent, size: 2.5, life: 0.5 }); J.beam(e.at, { color: PL.accent, h: 5, r: 0.6, life: 0.6 }); break
      case 'check': { hud.banner(X.save, '', false, 1.6); sound('checkpoint', 'levelup'); L.fx.confetti([e.at[0], e.at[1] + 1.5, e.at[2]], { sound: false }); const f = view.flags.get(e.n); if (f) { J.pop(f); f.traverse((m) => { if (m.isMesh && !m.userData.hull && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.set(PL.accent) } }) } break }
      case 'platShake': SND.play('click', { vol: 0.4 }); break
      case 'platFall': SND.play('debris', { vol: 0.35 }); break
      case 'exit': case 'allItems': J.beam([H().x, H().y, H().z], { color: PL.gold, h: 8, r: 0.8, life: 1.2 }); L.fx.confetti([H().x, H().y + 2, H().z], { sound: false }); if (hero) hero.play('cheer'); hud.banner(e.type === 'exit' ? (T.level.layout === 'spiral' ? X.top : X.exit) : X.allItems, '', false, 2); break
      case 'won': later(() => finish(true), 1500); break
      case 'lost': if (hero) hero.play('die'); hud.banner(e.why === 'time' ? X.timeUp : X.lose, '', true, 2); later(() => finish(false), 1400); break
    }
  }
  // События боя (war...) берёт вид боевой гонки, остальные идут прежним путём.
  const feel = warView ? (e) => { if (!warView.feel(e)) feelRace(e) } : race ? feelRace : feelPlat
  function finish(won) {
    if (ended) return
    // В сети пауза цикл не держит: заезд кончился под меню паузы, итоги после «Продолжить» (экран итогов поверх
    // паузы закрыл бы её, и набор вернул бы игру в play под итогами).
    if (NET && NET.live && flow && flow.state === 'pause') { later(() => finish(won), 400); return }
    // В сети исход по таблице хозяина (фотофиниш правит место и исход, genre-behind-net.js).
    if (NET && NET.live && race && sim.S.over) won = sim.S.won
    ended = true
    const S = sim.S
    if (engine) { engine.stop(); engine = null }
    const snap = sim.snapshot()
    results.push({ won, t: snap.balance.levelTime, score: S.score, place: race ? S.place : 0, items: race ? S.coins : S.got, balance: snap.balance })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false)
    file(won ? 'win' : 'lose')
    // В сети время заезда по часам сервера от общего старта, как в таблице итогов.
    const t = NET && NET.live && NET.time > 0 ? NET.time : snap.balance.levelTime, tt = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
    const line = race ? (T.goal.type === 'race' ? X.place + ': ' + S.place + ' · ' : '') + X.time + ' ' + tt : T.items.icon + ' ' + S.got + ' · ' + X.time + ' ' + tt
    // Сетевая гонка: на экране итогов живая таблица заезда (её ведёт хозяин комнаты).
    const card = NET && NET.live ? (el) => NET.card(el) : undefined
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, sound: !T.sounds.win, content: card })
    else flow.over({ title: X.lose, subtitle: line, score: S.score, best, sound: !T.sounds.lose, content: card })
  }

  // ---------- сетевая гонка ----------
  if (online) {
    NET = createNetRace(T, sim, G.net, {
      say: (t, sub) => hud.banner(t, sub, false, 1.3),
      dnf: () => sim.ext.lose(),
      restart: () => start({ online: true }),
      // Новый заезд у всех: экран итогов закрывается (набор зовёт start); без экрана сразу в заезд.
      pull: () => { if (!ended) return; G.screens.close(); setTimeout(() => { if (ended && NET.live) start({ online: true }) }, 60) },
      ended: () => ended,
    })
    netView = makeNetView(L, T, track)
  }
  const paintOwn = () => { if (NET && view.paint) view.paint(NET.live ? seatColor(NET.seat) : T.vehicle.color) }

  // ---------- цикл и меню ----------
  function music() {
    if (race) { if (T.goal.type === 'escape' && sim.S.danger) return 1; return 0.5 + 0.4 * Math.min(1, Math.max(0, sim.S.cars[0].p) / (T.goal.laps * track.L)) }
    return 0.4 + 0.5 * (sim.S.ri / Math.max(1, level.route.length - 1))
  }
  let musicT = 0
  const feelSafe = (e) => { try { feel(e) } catch (err) { console.warn('[behind] ' + e.type, err) } }
  function update(dt) {
    // Сетевая гонка: заезд, отсчёт по часам сервера, своё положение другим, у хозяина таблица; и после финиша
    // (цикл в сети не стоит): машина катится, хозяин ведёт заезд дальше.
    if (NET && NET.live) {
      NET.tick(dt)
      if (ended) { if (NET.live) sim.step(dt, {}); return }
      if (NET.holding) { hud.sync(dt, sim); return }
    }
    if (ended) return
    readInput()
    // Шаг игры, отклик на каждое событие, события и every своего кода.
    ext.step(dt, inp, feelSafe)
    hud.sync(dt, sim)
    if ((musicT -= dt) <= 0) { musicT = 2; if (!(race && sim.S.phase === 'count')) SND.music.intensity(music(), 2) }
  }
  function render(dt) {
    clock += dt
    view.sync(dt)
    if (warView) warView.sync(dt, !!flow && flow.state === 'play' && !ended)
    if (netView) netView.sync(dt, NET.live ? NET.remotes() : null)
    // Сжатие героя при прыжке и посадке (как у Kenney: масштаб к 1 за delta * 10).
    if (hero) {
      const q = hero.userData.sq
      if (q) { hero.scale.set(q[0], q[1], q[0]); hero.userData.sq = null }
      const s = hero.scale, k = Math.min(1, dt * 10)
      s.set(s.x + (1 - s.x) * k, s.y + (1 - s.y) * k, s.z + (1 - s.z) * k)
    }
    // Двигатель: скорость и ускорение игрока; вне игры тише.
    if (race) {
      const pl = sim.S.cars[0], on = flow && flow.state === 'play' && !ended
      if (engine) engine.set(on ? Math.min(1.2, Math.abs(pl.speed) / 30 + (sim.S.phase === 'count' ? 0.1 : 0)) : 0, on && pl.boostT > 0)
      if (T.vehicle.kind === 'wagon' && on && Math.abs(pl.speed) > 4 && (hoofT -= dt) <= 0) { hoofT = 18 / Math.max(8, Math.abs(pl.speed)) * 0.2; SND.play('step_stone', { vol: 0.25 }) }
    }
    weather.update(dt, FIXED ? (race ? view.player().position : hero.position) : undefined)
    L.render()
  }
  function begin() {
    clearTimeout(endTimer)
    ended = false
    G.time.reset()
    hud.show(true)
    if (race && T.vehicle.kind !== 'wagon') { if (engine) engine.stop(); engine = SND.engine({ kind: T.vehicle.kind === 'hover' || boat ? 'jet' : 'car', vol: 0.8 }) }
    if (hero) { hero.play('idle'); hero.scale.setScalar(1) }
  }
  // o.online: начало из лобби набора (Golem.flow({ online })): сетевой заезд без компьютерных соперников.
  function start(o) {
    const net = NET ? NET.begin(!!(o && o.online)) : undefined
    sim.reset(1 + Math.floor(Math.random() * 1e6), net)
    paintOwn()
    view.reset()
    if (warView) warView.reset()
    begin()
    SND.music.intensity(race ? 0.35 : 0.4, 1)
    if (!race) hud.banner(goalLine(T), T.subtitle || '', false, 2.6)
    ext.begin('')
  }
  function focus(name) {
    if (NET) { NET.stop(); paintOwn() }
    const ok = race ? sim.focus(name, (s) => keysToRace(fbot.decide(s, s.t))) : sim.focus(name)
    if (!ok) return
    view.reset()
    if (warView) warView.reset()
    begin()
    ext.begin(name)
  }
  const fbot = race ? raceBot(T, track, 1) : null
  const loop = G.loop(update, render)
  const controls0 = G.isTouch ? (race ? X.touchRace : X.touchPlat) : race ? X.keysRace : FIXED ? X.keysPlat.slice(0, 2) : X.keysPlat
  // Боевая гонка: на телефоне вторая строка с оружием, на клавиатуре третья строка про огонь.
  const controls = !WAR ? controls0 : G.isTouch ? [controls0[0], X.touchWar] : [...controls0, X.keysFire]
  // Меню паузы: событие pause своему коду ({ on: true }, по «Продолжить» { on: false }). flow через let: меню
  // зовёт pause ещё внутри G.flow.
  let flow = null
  // Спокойная музыка гонки (music2-moods.js: race-3 Coast Road, неоновая race-4 Neon Drift), Дима 28.11.2026: «музыка
  // громкая и неприятная»; 28.11 Дима выбрал её на странице listen-race-music.html — играет по умолчанию, прежняя
  // по выключателю globalThis.GOLEM_RACE_MUSIC = 'old' до запуска игры (стенд: demo-genre-behind.html?music=old). Своя музыка темы
  // файлом (assets/music/...) не меняется.
  const neonRace = T.setting === 'cyberpunk' || T.setting === 'retro' || T.style === 'neon'
  const flowMusic = race && globalThis.GOLEM_RACE_MUSIC !== 'old' &&!/^assets\//.test(String(T.music)) ? { mood: 'race', variant: neonRace ? 4 : 3 } : T.music
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || T.intro || goalLine(T), controls, lang: T.lang, loop, music: flowMusic, orientation: 'landscape', start, online,
    menu: () => { clearTimeout(endTimer); hud.show(false); ended = true; if (engine) { engine.stop(); engine = null } if (NET) NET.stop() },
    pause: () => { if (flow && flow.state === 'pause') ext.pause(true) },
    resume: () => ext.pause(false),
    // Главное меню: камера облетает героя или машину на старте.
    mainMenu: G.title ? G.title.of(rawMenu, { scene: G.title.orbit(L) }) : undefined,
  })

  // ---------- проверка ботом: те же кнопки, что у игрока ----------
  G.test.state(() => Object.assign(sim.snapshot(), { warnings: warnings.slice(0, 4) }, NET && NET.live ? { net: NET.probe() } : null))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const skill = bot.skill == null ? 1 : bot.skill
    const ai = race ? raceBot(T, track, skill) : platBot(T, level, skill)
    const held = {}, t0 = performance.now()
    const set = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const k = ai.decide(s, (performance.now() - t0) / 1000)
      // Бот жмёт те же кнопки, что игрок: при любой камере гонки руль и газ от машины.
      for (const a of ['left', 'right', 'up', 'down']) set(a, k[a])
      if (race) { set('drift', k.drift); if (k.boost) await bot.press('boost', 40); if (WAR && k.fire) await bot.press('fire', 40) }
      else if (k.jump) { await bot.press('jump', 50); continue }
      await bot.wait(40)
    }
    for (const a of Object.keys(held)) set(a, false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню: первый кадр игры без заминки.
  view.reset()
  if (warView) { warView.reset(); warView.warm(true) }
  try { L.renderer.compile(L.scene, L.camera) } catch (_) {}
  if (warView) warView.warm(false)
  const api = { theme: T, warnings, L, sim, view, hud, flow, loop, results, focus, track, level, keysToRace, keysToPlat, net: NET, beasts, war: warView, real: RL }
  ext.attach(api)
  globalThis.__behind = api
  return api
}

export default behind

/*
 * Приёмы физики машины, камеры гонки, бега, прыжка, двойного прыжка, падающих платформ и камеры платформера
 * перенесены из Kenney Starter Kit Racing (https://github.com/KenneyNL/Starter-Kit-Racing) и Kenney Starter Kit
 * 3D Platformer (https://github.com/KenneyNL/Starter-Kit-3D-Platformer), лицензия MIT у обоих:
 *
 * Copyright (c) 2023 Kenney
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
 * TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
