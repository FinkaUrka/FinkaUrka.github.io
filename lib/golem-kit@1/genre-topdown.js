/*
 * genre-topdown.js: движок жанра «экшен и шутер с видом сверху» для бесплатных игр Golem (Дима 26.11.2026:
 * бесплатная игра стартует с готовой основы жанра, агент пишет тему, а не игру с нуля).
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script> + importmap three
 *   import { topdown } from '/lib/golem-kit@1/genre-topdown.js'
 *   topdown({ theme: { title, lang, style, setting, camera, objective, arena, hero, weapons, melee, enemies, mix, boss, bosses, waves, texts, music, sounds } })
 *
 * Тема (данные агента) проверяется genre-topdown-theme.js, бой genre-topdown-sim.js (M.guns и M.waves из blocks.js,
 * M.balance.meter из mech.js), план арены genre-topdown-arena.js, цель уровня genre-topdown-goal.js, вид
 * genre-topdown-view.js и genre-topdown-stage.js (look3d), экран боя genre-topdown-hud.js, бот genre-topdown-bot.js.
 * Здесь: ввод (клавиши, мышь, телефон), отклик на каждое событие боя (L.juice, звук, надписи), меню Golem.flow,
 * музыка по накалу, Golem.test.state, точки проверки и встроенный Golem.test.autoplay.
 *
 * Свой код агента (js/extra.js: extra(topdown({ theme }))): game.ready, on, every, state, add, act, hud.line,
 * ядро в genre-topdown-hooks.js, события и действия боя в genre-topdown-extend.js. Бот играет сам и с ним.
 *
 * Сеть: тема с online: { max: 2..4 } и net.js на странице (Golem.net). Меню получает «Играть по сети» (лобби
 * набора), бой совместный: хозяин комнаты считает мир за всех, гости шлют ввод и рисуют снимки
 * (genre-topdown-net.js). Своё (js/extra.js) у хозяина: события, every и act там; строки game.hud.line и
 * детали game.add видят все. Без комнаты, одному и боту всё как раньше.
 *
 * Город с машинами: тема с arena 'city' (genre-topdown-city*.js). Здесь его ввод (E сесть и выйти, пробел тормоз,
 * на телефоне кнопки машины и тормоза) и отклик событий города (genre-topdown-city-feel.js).
 *
 * Камера темы (camera: three4 | top | iso, genre-camera.js): вид ставит genre-topdown-view.js, здесь стик и WASD
 * поворачиваются вместе с камерой («вверх» это вверх по экрану), бот жмёт клавиши экрана. Бой считает в осях мира.
 * Город с камерой behind (из-за спины, genre-topdown-city-eye.js): мышь крутит камеру (щелчок захватывает указатель,
 * без захвата перетаскивание), стрелки влево и вправо тоже; WASD и стик от камеры. За рулём как у машины
 * (genre-topdown-city-drive.js): W и стик вверх газ, S и вниз тормоз, а встав — задний ход прямо, A D и стрелки руль,
 * пробел ручник; на телефоне ещё педали газа и тормоза. Камеры сверху: «куда показываю, туда еду». Правая
 * кнопка или огонь: прицел по взгляду (кольцо в середине экрана) с доводкой на врага; на телефоне правая половина
 * экрана и кнопка огня крутят камеру, прицел автоматический. Бот жмёт те же клавиши (eyeKeys, eyeDrive).
 */
import { look3d } from './look3d.js'
import './mech.js'
import './blocks.js'
import { normalizeTheme, goalLine } from './genre-topdown-theme.js'
import { createSim } from './genre-topdown-sim.js'
import { makeView } from './genre-topdown-view.js'
import { makeHud, goalText } from './genre-topdown-hud.js'
import { makeBot, keysOf } from './genre-topdown-bot.js'
import { wireExtend } from './genre-topdown-hooks.js'
import { topdownExtend } from './genre-topdown-extend.js'
import { beastModels, beastMode } from './genre-bestiary.js'
import { castMode, foeCode } from './genre-humans.js'
import { bestiaryOf } from './look3d-bestiary.js'
import { makeSession, flowOnline, netText, seatColor } from './genre-topdown-net.js'
import { makeCityFeel, CAR_ICON, BRAKE_ICON, GAS_ICON, REV_ICON } from './genre-topdown-city-feel.js'
import { withLumina } from './genre-topdown-city-lumina.js'
import { carPedals } from './genre-topdown-city-drive.js'
import { cityArcade } from './genre-topdown-city-ramps.js'
import { camAngle, stickWorld, stickKeys } from './genre-camera.js'
import { eyeKeys, eyeDrive } from './genre-topdown-city-eye.js'
import { topdownRealStage, topdownRealDress } from './genre-topdown-real.js'
import { topdownBreak } from './genre-topdown-break.js'

const SHOT_SOUND = { arrow: 'bow', orb: 'laser', fire: 'laser', spit: 'splash', bullet: 'pistol' }

export function topdown(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('topdown: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T0, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  // Город на звуках Lumina для сравнения (?gsfx=lumina или sfx: 'lumina' в теме, genre-topdown-city-lumina.js); иначе та же тема.
  const T = withLumina(T0, opts && opts.theme !== undefined ? opts.theme : opts)
  if (warnings.length) console.warn('[topdown] theme: ' + warnings.join('; '))
  const rawMenu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  // Узкий угол обзора издалека: вид сверху почти без перспективы, сверху и снизу от героя видно поровну.
  const L = look3d({ style: T.style, setting: T.setting, seed: T.seed, folio: true, reveal: !((r) => r && (r.reveal === false || (r.look && r.look.reveal === false)))(opts && opts.theme !== undefined ? opts.theme : opts), fov: 32, grass: false })
  // Реализм (style: 'real', genre-topdown-real.js): до вида, чтобы склейки и фонари взяли его поверхности и свет.
  const RL = topdownRealStage(L, T)
  const THREE = L.THREE, J = L.juice, SND = G.sound, P = L.palette, X = T.texts
  const sim = createSim(T, G.mech, { touch: G.isTouch, seed: 1 })
  // Сеть: тема с online и net.js (Golem.net) на странице. Вид и экран берут состояние из src: у хозяина и
  // одному это бой, у гостя зеркало снимков хозяина. Без online src и есть бой, сессии нет.
  const ONLINE = flowOnline(T, G.net), NET = ONLINE ? G.net : null
  if (T.online && !NET) console.warn('[topdown] theme.online: add <script src="/lib/golem-kit@1/net.js"></script> right after golem-kit.js; the game stays solo')
  let flow = null
  const ses = NET ? makeSession({ T, sim, net: NET, again: () => netAgain() }) : null
  const src = ses ? { T, layout: sim.layout, nav: sim.nav, defOf: sim.defOf, get S() { return ses.S }, get goal() { return ses.goal }, get guns() { return ses.guns } } : sim
  const view = makeView(L, T, src)
  // Куски и следы по форме (genre-topdown-break.js): бочки, гарь и кровь на стенах, дыры и стекло машин города.
  const BRK = topdownBreak(L, T, src, view)
  // Аркадная езда в городе (city.arcade или ?gball=1): подскок, занос, трамплины (genre-topdown-city-ramps.js).
  if (sim.layout.city) cityArcade(L, T, sim)
  if (RL) topdownRealDress(L, T)
  // Модели бестиария темы грузятся до старта боя: экран загрузки набора ждёт их (Golem.loading).
  // Враги, которых рисует код (genre-humans.js foeCode), модель не грузят.
  const drawn = castMode(T, sim.layout.city ? 'city' : 'arena'), byModel = [...Object.values(T.enemies), ...T.bosses].filter((d) => d && !foeCode(d, drawn))
  const beasts = bestiaryOf(L).preload(beastModels(byModel, beastMode()))
  const hud = makeHud(T, L)
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds))
  // Свой код: подписки, снимок, действия, добавленное в сцену, строки экрана.
  const ext = wireExtend('topdown', sim, topdownExtend(T, sim, {
    say: (t) => hud.banner(t, '', false, 2.2),
    text: (p, t, kind) => L.fx.text(p, t, { color: kind === 'heal' ? '#69ff7e' : P.gold, size: 22 }),
  }), { L, lines: hud })

  // ---------- ввод ----------
  G.input.bind({ fire: ['Mouse0', 'KeyJ'], dash: ['Space', 'ShiftLeft', 'ShiftRight'], next: ['KeyQ'], reload: ['KeyR'], melee: ['KeyF', 'KeyK'], s1: 'Digit1', s2: 'Digit2', s3: 'Digit3', autoaim: [], use: ['KeyE'], brake: ['Space', 'KeyX'] })
  // Камера из-за спины: стрелки влево и вправо крутят камеру (шаг вбок: A и D), правая кнопка мыши: прицел.
  const EYE = view.eye
  // Карта города рисует конус взгляда камеры (genre-topdown-city-hud.js).
  if (EYE) sim.eye = EYE.rig
  if (EYE) G.input.bind({ left: ['KeyA'], right: ['KeyD'], camL: ['ArrowLeft'], camR: ['ArrowRight'], aim: ['Mouse2'] })
  const buttons = [{ action: 'fire', icon: 'fire', size: 84, ...(EYE ? { look: true } : {}) }, { action: 'dash', icon: 'dash' }]
  if (T.weapons.length > 1) buttons.push({ action: 'next', icon: 'swap' })
  if (T.melee && T.weapons.length) buttons.push({ action: 'melee', icon: 'punch' })
  if (T.weapons.some((g) => g.mag > 1)) buttons.push({ action: 'reload', icon: 'reload' })
  if (T.city) buttons.push({ action: 'use', icon: CAR_ICON }, { action: 'brake', icon: BRAKE_ICON, size: 84 })
  // Из-за спины за рулём: педали газа и тормоза (стик — руль; стик вверх и вниз тоже газ и тормоз). Свои места в
  // правом нижнем углу, где пешком огонь и рывок (за рулём их нет): дуга кнопок та же, что без педалей.
  if (T.city && EYE) buttons.push({ action: 'gas', icon: GAS_ICON, size: 84, at: { right: 18, bottom: 18 } }, { action: 'rev', icon: REV_ICON, size: 64, at: { right: 116, bottom: 12 } })
  const pad = G.touch({ joystick: 'left', buttons, autofire: true, ...(EYE ? { look: true } : {}) })
  if (EYE && G.input.lockPointer) G.input.lockPointer(L.renderer.domElement)
  const mouse = { x: 0, y: 0, moved: false }
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.isTrusted === false) return; if (Math.abs(e.clientX - mouse.x) + Math.abs(e.clientY - mouse.y) > 1) mouse.moved = true; mouse.x = e.clientX; mouse.y = e.clientY })
  let wheel = 0, wheelAt = 0
  addEventListener('wheel', (e) => { const t = performance.now(); if (t - wheelAt < 150 || !e.deltaY) return; wheelAt = t; wheel = e.deltaY > 0 ? 1 : -1 }, { passive: true })
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9), aimPt = new THREE.Vector3()
  const inp = {}, WV = [0, 0], CAM_A = camAngle(T.camera)
  let aimShown = null, aimT = 0
  function readInput(dt) {
    // Стик и WASD в осях экрана, бой в осях мира: поворот на угол камеры (у камеры с юга угол 0).
    const a = G.input.axis()
    if (EYE) {
      const lk = G.input.look
      EYE.rig.look(lk.dx, lk.dy)
      // За рулём (город): стрелки влево и вправо — руль, как A и D; педали и руль вместо направления (carPedals).
      const inCar = !!(src.S.city && src.S.city.car), kt = (G.input.down('camR') ? 1 : 0) - (G.input.down('camL') ? 1 : 0)
      EYE.rig.turn(inCar ? 0 : kt, dt || 0)
      EYE.rig.stick(a.x, a.y, WV)
      inp.pedal = inCar ? carPedals(a.x, a.y, { gas: G.input.down('gas'), back: G.input.down('rev'), turn: kt }) : null
    } else stickWorld(a.x, a.y, T.camera, WV)
    inp.mx = WV[0]; inp.mz = WV[1]
    inp.dash = G.input.pressed('dash'); inp.melee = G.input.pressed('melee'); inp.reload = G.input.pressed('reload')
    inp.next = G.input.pressed('next') ? 1 : wheel; wheel = 0
    inp.slot = G.input.pressed('s1') ? 0 : G.input.pressed('s2') ? 1 : G.input.pressed('s3') ? 2 : undefined
    inp.use = G.input.pressed('use'); inp.brake = G.input.down('brake')
    const auto = G.input.down('autoaim') || G.isTouch || !mouse.moved
    aimShown = null
    if (EYE) {
      // Прицел по взгляду камеры, пока держат правую кнопку или стреляют (и ещё секунду после выстрела).
      if (G.input.down('aim') || G.input.down('fire')) aimT = 1
      aimT -= dt || 0
      const pt = EYE.aim(src.S, !G.isTouch && !G.input.down('autoaim'))
      const on = aimT > 0 && !G.isTouch && !G.input.down('autoaim')
      inp.auto = !on; inp.aimX = on ? pt.x : undefined; inp.aimZ = on ? pt.z : undefined
      // Прохожие видят наведённый ствол (genre-topdown-city-life.js: aimed).
      src.S.hero.aimAt = on && T.weapons.length ? 1 : 0
      inp.fire = G.input.down('fire') || (G.isTouch && pad && pad.autofire && !!src.S.target)
      return
    }
    if (!auto) {
      const r = L.renderer.domElement.getBoundingClientRect()
      ndc.set((mouse.x - r.left) / r.width * 2 - 1, -((mouse.y - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, L.camera)
      if (ray.ray.intersectPlane(plane, aimPt)) aimShown = aimPt
    }
    inp.auto = !aimShown
    inp.aimX = aimShown ? aimShown.x : undefined; inp.aimZ = aimShown ? aimShown.z : undefined
    inp.fire = G.input.down('fire') || (G.isTouch && pad && pad.autofire && !!src.S.target)
  }

  // ---------- отклик: каждое событие боя видно, слышно и ощутимо ----------
  const own = (k) => (T.sounds[k] ? { sound: false } : {})
  // Выстрел своим звуком темы: тип оружия выбирает запись таблицы sounds.shot, auto (от 5 выстрелов в секунду)
  // играет выстрелы «очереди» из файла по кругу, одиночное оружие берёт из неё один выстрел.
  const shotOf = (e) => { const g = gunOf(e.gun); return g ? { weapon: g.type, auto: g.rate >= 5 } : {} }
  // Звук из точки арены: тише и глуше вдали от своего героя, панорама по кадру; dist (метры) даёт сведению
  // срез верхов и предел дальности (audio-voices.js).
  const v3 = new THREE.Vector3()
  const at2 = (x, z, vol = 1) => {
    const H = src.S.hero, d = Math.hypot(x - H.x, z - H.z)
    v3.set(x, 1, z).project(L.camera)
    return { vol: vol * Math.max(0.3, Math.min(1, 10 / (4 + d * 0.6))), pan: v3.z < 1 ? Math.max(-0.6, Math.min(0.6, v3.x * 0.5)) : 0, dist: d }
  }
  const file = (k, o) => { if (!T.sounds[k] || !SND.playFile) return false; SND.playFile(T.sounds[k], { event: k, ...o }); return true }
  const cityFeel = T.city ? makeCityFeel({ T, L, G, hud, view, src, file, at2, pad }) : null
  const metal = (e) => { const k = sim.defOf(e); return k && !k.model && (k.look.kind === 'robot' || k.look.kind === 'armored') }
  const blood = (e) => { const k = sim.defOf(e); return (k && k.blood) || (metal(e) ? '#ffb347' : k && k.look.shape === 'blob' ? k.look.color || P.danger : '#b3202a') }
  // Событие своего героя (одному всегда): у других героев сети отклик тише и без тряски экрана.
  const mine = (e) => e.h === undefined || e.h === src.S.hero
  const nameOf = (n) => { const p = NET && NET.players.find((q) => (q.n | 0) === (n | 0)); return p ? p.name : '' }
  // Событие героя другого игрока (сеть): его фигура, звук тише; true, если отклик дан здесь.
  function mate(e) {
    const h = e.h, o = h && view.figOf(h)
    if (!h) return true
    switch (e.type) {
      case 'shot': {
        const c = Math.cos(e.aim), s = Math.sin(e.aim)
        J.shot(e.kind, { from: [h.x + c * 0.75, 1.05, h.z + s * 0.75], to: [e.to[0], 0.95, e.to[1]], snd: { vol: 0.45 }, ...own('shot') })
        file('shot', { ...at2(h.x, h.z, 0.3), ...shotOf(e) })
        return true
      }
      case 'swing': if (o) o.play('attack'); if (!file('melee', { vol: 0.4 })) SND.play('swing', { vol: 0.4 }); return true
      case 'hurt': if (o) L.fx.flash(o, P.danger, 0.12); return true
      case 'dash': L.fx.dust([e.x, 0.2, e.z]); return true
      case 'swap': case 'reload': case 'empty': return true
      case 'down': L.fx.burst([h.x, 1, h.z], { colors: [seatColor(h.n), '#ffffff'], count: 16, speed: 4, up: 2, life: 0.6, shape: 'spark' }); hud.banner(netText(T.lang, 'mate').replace('{name}', nameOf(h.n)), '', true, 1.6); return true
      case 'revive': L.fx.ring([h.x, 0.1, h.z], { color: seatColor(h.n), size: 3, life: 0.5 }); return true
    }
    return false
  }
  const GT = T.objective.type, at = (x, z, y = 1.2) => [x, y, z]
  const gunOf = (id) => T.weapons.find((g) => g.id === id)
  // results: итоги забегов этой страницы (стенд и проверки читают их: __topdown.results).
  let ended = false, best = G.store.get('best', 0)
  const results = []
  // Экран итога через паузу; новый забег (start, focus, меню) отменяет ждущий итог прошлого.
  let endTimer = 0
  const later = (fn, ms) => { clearTimeout(endTimer); endTimer = setTimeout(fn, ms) }
  const cancelEnd = () => { clearTimeout(endTimer); endTimer = 0 }
  function feel(e) {
    const H = src.S.hero
    if (!mine(e) && mate(e)) return
    if (cityFeel && cityFeel.on(e)) return
    switch (e.type) {
      case 'shot': {
        const c = Math.cos(e.aim), s = Math.sin(e.aim), from = [H.x + c * 0.75, 1.05, H.z + s * 0.75]
        J.shot(e.kind, { from, to: [e.to[0], 0.95, e.to[1]], ...own('shot') })
        if (view.recoil) view.recoil()
        file('shot', { vol: 0.7, ...shotOf(e) })
        if (e.kind !== 'bow' && e.kind !== 'laser') J.shell(from, [-s, 0, c], { sound: false })
        L.fx.shake(e.kind === 'shotgun' || e.kind === 'blunderbuss' ? 0.13 : 0.035, 0.08)
        break
      }
      case 'swing': view.hero.play('attack'); if (!file('melee')) SND.play('swing'); if (e.n) J.hitstop(35); break
      case 'hit': {
        const o = view.actorOf(e.e)
        if (!o) break
        const big = e.e.boss || e.e.role === 'tank' || e.melee, heavy = e.e.boss || e.e.role === 'tank'
        if (big || e.dmg >= 30) J.damage(o, Math.round(e.dmg), { crit: e.dmg >= 60 })
        // Очередь по одной цели: полный отклик (вспышка, стоп-кадр, отброс) не чаще раза в 0,12 с, по боссу и
        // громиле в 0,25 с, иначе вспышки сливаются и цель всё время белая. Между ними искры и звук.
        if (clock - (o.userData.hitAt || -1) < (heavy ? 0.25 : 0.12)) {
          L.fx.burst([e.e.x, 0.9 * e.e.size, e.e.z], { colors: [blood(e.e), '#ffffff'], count: 5, speed: 4, life: 0.3, size: 0.22, shape: 'spark' })
          if (!file('hit', { vol: 0.4 })) SND.play(metal(e.e) ? 'hit_metal' : 'hit_flesh', { vol: 0.35 })
          break
        }
        o.userData.hitAt = clock
        if (o.userData.beast) o.play('hit')
        J.hit(o, [e.dx, 0, e.dz], big ? 1 : 0.45, { stop: big ? 45 : false, material: metal(e.e) ? 'metal' : 'flesh', color: blood(e.e), stain: big ? 'paint' : false, ...own('hit') })
        file('hit', { vol: 0.6 })
        break
      }
      case 'kill': {
        const p = [e.e.x, 0.8 * e.e.size, e.e.z], col = blood(e.e), dark = G.looks.mix ? G.looks.mix(col, '#000000', 0.35) : col
        L.fx.burst(p, { colors: [col, '#ffffff', col], count: e.e.boss ? 40 : 14, speed: 5.5, up: 2.5, life: 0.7, size: 0.28, shape: 'confetti', gravity: -12 })
        // След темнее живого (Xeno Purge): к концу уровня ковёр следов не прячет врагов и подборы.
        J.stain([e.e.x, 0, e.e.z], 'paint', { color: dark, size: 0.75 * e.e.size })
        if (!e.quiet) { if (!file('kill', { vol: 0.7 })) SND.play('kill', { vol: 0.55 }); L.fx.shake(0.05, 0.1) }
        if (!e.quiet && e.e.role !== 'melee') L.fx.text(p, '+' + e.e.score, { color: P.gold, size: 24 })
        break
      }
      case 'combo': J.combo(e.n, [e.x, 1.6, e.z]); break
      case 'hurt': J.hurt(Math.min(2, e.dmg / 10), own('hurt')); file('hurt'); hud.hurt(); view.hero.play('hit'); break
      case 'dash': L.fx.dust([e.x, 0.2, e.z]); if (!file('dash')) SND.play('dash'); J.zoom(0.02); break
      case 'pickup': {
        const p = e.p, text = p.kind === 'heal' ? X.heal : p.kind === 'ammo' ? X.ammo : p.kind === 'cash' ? '' : (gunOf(p.gun) || {}).name
        J.pickup([p.x, 1, p.z], { text: p.kind === 'gun' ? '' : text, color: p.kind === 'heal' ? P.danger : P.gold, ...own('pickup'), name: p.kind === 'heal' ? 'heal' : 'powerup' })
        file('pickup')
        if (p.kind === 'gun') hud.banner(X.newGun, text, false, 1.8)
        break
      }
      case 'explode': J.explosion([e.x, 0.6, e.z], Math.max(0.6, e.r / 2.6), own('explode')); file('explode', at2(e.x, e.z)); break
      case 'telegraph': {
        const o = view.actorOf(e.e)
        if (o) L.fx.flash(o, P.danger, 0.18)
        if (e.kind !== 'aim' && e.kind !== 'swing') view.mark(e.e, e.kind, e.r || 1, e.time)
        if (e.kind === 'charge') SND.play('boost', { vol: 0.6 }); else if (e.kind === 'fuse') SND.play('click', { vol: 0.8 }); else if (e.kind === 'volley') SND.play('magic', { vol: 0.7 }); else if (e.kind === 'rain') SND.play('click', { vol: 0.5 })
        break
      }
      case 'enemyShot': if (!file('enemyShot', at2(e.s.x, e.s.z, 0.5))) SND.play(SHOT_SOUND[e.s.look] || 'laser', at2(e.s.x, e.s.z, 0.35)); break
      case 'volley': L.fx.ring([e.e.x, 0.1, e.e.z], { color: P.danger, size: 4, life: 0.4 }); break
      case 'slam': J.shockwave([e.x, 0, e.z], { size: e.r * 2 }); J.stain([e.x, 0, e.z], 'dent', { size: 2 }); L.fx.shake(0.45, 0.35); SND.play('cannon'); break
      case 'stun': L.fx.burst([e.e.x, 1.8 * e.e.size, e.e.z], { colors: [P.gold, '#ffffff'], count: 10, speed: 2, life: 0.8, shape: 'star', gravity: 0 }); SND.play('hit_metal', { vol: 0.6 }); break
      case 'blocked': L.fx.burst([e.s.x, 0.9, e.s.z], { colors: ['#ffffff', P.gold], count: 6, speed: 3, life: 0.3, shape: 'spark' }); break
      case 'spawn': L.fx.dust([e.e.x, 0.2, e.e.z]); break
      case 'boss': hud.banner(sim.defOf(e.e).name, e.m > 1 ? X.bossOf.replace('{n}', e.n).replace('{m}', e.m) : X.boss, true, 3); if (!file('boss')) SND.music.cue('boss'); SND.music.intensity(1, 2); J.zoom(0.06); L.fx.shake(0.3, 0.5); break
      case 'bossPhase': hud.banner(X.phase, sim.defOf(e.e).name, true, 2); J.shockwave([e.e.x, 0, e.e.z], { size: 7 }); L.fx.shake(0.4, 0.4); SND.play('boss'); break
      case 'summon': L.fx.ring([e.e.x, 0.1, e.e.z], { color: P.danger, size: 5, life: 0.5 }); SND.play('spawn'); break
      case 'bossDead': J.slowmo(0.25, 1.2); J.explosion([e.e.x, 1, e.e.z], 2.2); L.fx.confetti([e.e.x, 2, e.e.z], { sound: false }); hud.banner(X.bossDown, sim.defOf(e.e).name, false, 3); SND.play('fanfare'); break
      case 'wave':
        // Боссы подряд: заставку даёт сам босс; у волн номер и вступление темы.
        if (GT !== 'bossrush') hud.banner(X.wave.replace('{n}', e.n) + ' ' + X.of.replace('{m}', e.m), e.boss ? T.boss.name : e.n === 1 ? X.intro : '', !!e.boss, 2.4)
        if (!file('wave')) SND.play(e.boss ? 'boss' : 'levelup')
        SND.music.intensity(Math.min(0.9, 0.4 + 0.1 * e.n), 2)
        break
      // Цель уровня: засада, элита, громила, зона, ключ и дверь, груз и объект.
      case 'event': hud.banner(X[e.kind], '', e.kind !== 'elite', 2.2); SND.play(e.kind === 'brute' ? 'boss' : e.kind === 'elite' ? 'magic' : 'spawn'); L.fx.shake(0.15, 0.3); break
      case 'zone': hud.banner(X.zone.replace('{n}', e.n).replace('{m}', e.m), src.S.key ? X.toExit : X.find.replace('{name}', T.objective.name), false, 2.2); SND.play('levelup'); SND.music.intensity(Math.min(0.9, 0.4 + 0.15 * e.n), 2); break
      case 'keyDrop': L.fx.burst(at(e.x, e.z), { colors: [P.gold, '#ffffff'], count: 18, speed: 4, up: 3, life: 0.8, shape: 'star' }); SND.play('coin'); break
      case 'key': J.pickup(at(e.x, e.z), { text: T.objective.name, color: P.gold, name: 'powerup' }); hud.banner(X.opened, X.toExit, false, 2.4); SND.play('fanfare'); break
      case 'lever': hud.banner(T.objective.name, '', false, 2); SND.play('open'); break
      case 'door': L.fx.burst(at(e.x, e.z), { colors: [P.danger, '#ffffff'], count: 24, speed: 5, up: 3, life: 0.8, shape: 'spark' }); L.fx.shake(0.2, 0.3); SND.play('open'); break
      case 'locked': hud.banner(X.locked.replace('{name}', T.objective.name), '', true, 1.6); SND.play('empty'); break
      case 'rush': hud.banner(X.rush, '', true, 2.4); SND.play('boss'); SND.music.intensity(1, 2); break
      case 'objHit': view.goal.hit(); if (src.S.obj && src.S.obj.hp < src.S.obj.max * 0.3) hud.hurt(); break
      case 'objLost': J.explosion(at(e.x, e.z, 0.8), 2); L.fx.shake(0.5, 0.5); hud.banner(X.objLost, T.objective.name, true, 2); break
      case 'cargo': if (!e.moving && e.foes) L.fx.text(at(e.x, e.z, 2.6), X.stopped, { color: P.danger, size: 20 }); break
      case 'rest': hud.banner(X.cleared, X.rest, false, 2.4); SND.play('fanfare'); SND.music.intensity(0.3, 2); break
      case 'supply': SND.play('open', { vol: 0.6 }); break
      case 'swap': { const g = gunOf(e.gun); if (g) { view.arm(g.held); if (!e.auto) L.fx.text([H.x, 2.2, H.z], g.name, { color: '#ffffff', size: 22 }) } SND.play('reload', { vol: 0.5 }); break }
      case 'reload': SND.play('reload', { vol: 0.7 }); break
      case 'empty': SND.play('empty'); break
      case 'won': later(() => finish(true), 1600); break
      case 'lost': view.hero.play('die'); J.slowmo(0.3, 0.8); later(() => finish(false), 1400); break
      // Сеть: свой герой выбыл и вернулся.
      case 'down': J.hurt(2, own('hurt')); hud.hurt(); hud.banner(netText(T.lang, 'down'), netText(T.lang, 'back').replace('{t}', Math.ceil(e.time || 5)), true, 2.2); break
      case 'revive': L.fx.ring([H.x, 0.1, H.z], { color: seatColor(ses ? ses.seat : 0), size: 3, life: 0.5 }); hud.banner(netText(T.lang, 'revive'), '', false, 1.6); SND.play('levelup', { vol: 0.6 }); break
    }
  }
  // Захват указателя (камера из-за спины) отпускается, когда открывается экран: иначе кнопки не нажать мышью.
  const unlock = () => { if (EYE && typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock() }
  function finish(won) {
    if (ended) return
    ended = true
    unlock()
    if (EYE) EYE.hide()
    if (ses) ses.finished()
    const S = src.S
    results.push({ won, t: Math.round(S.t), score: S.score, kills: S.kills, hp: Math.round(S.hero.hp), wave: S.wave, balance: sim.meter.state() })
    if (S.score > best) { best = S.score; G.store.set('best', best) }
    hud.show(false)
    if (cityFeel) cityFeel.stop()
    if (won) file('win'); else file('lose')
    const line = X.kills + ' ' + S.kills + ' · ' + goalText(T, S, src.goal.snap())
    if (won) flow.win({ title: X.win, subtitle: line, score: S.score, best, sound: !T.sounds.win })
    else flow.over({ title: X.lose, subtitle: line, score: S.score, best, sound: !T.sounds.lose })
  }

  // ---------- цикл и меню ----------
  let clock = 0
  const feelSafe = (e) => { try { feel(e); BRK.feel(e) } catch (err) { console.warn('[topdown] ' + e.type, err) } }
  function update(dt) {
    if (ses && ses.online) return netUpdate(dt)
    if (ended) return
    readInput(dt)
    // Шаг боя, отклик на каждое событие, события и every своего кода.
    ext.step(dt, inp, feelSafe)
    hud.sync(dt, sim)
    if (cityFeel) cityFeel.update(dt)
    if (pad && pad.set && T.weapons.length) {
      pad.set('reload', { cooldown: src.guns.cooldown })
      if (T.weapons.length > 1) pad.set('next', { hidden: src.guns.list.length < 2 || !!(src.S.city && src.S.city.car) })
    }
  }
  // ---------- сеть ----------
  // Хозяин шагает бой за всех и шлёт снимок; гость шлёт ввод, рисует снимки хозяина и проигрывает его события.
  let inStep = false, shownLn = {}, tagsOn = false
  function netUpdate(dt) {
    // Итог открыт: у гостя хозяин уже начал новый бой, итог закрывается сам.
    if (ended) { if (ses.fresh()) netAgain(); return }
    readInput()
    const r0 = ses.round, was = ses.host
    const evs = ses.before(dt, inp)
    if (ses.host !== was || ses.round !== r0 || evs === 'adopt') { view.reset(); if (!ses.host && ses.round !== r0 && r0) cancelEnd() }
    if (ses.host) {
      inStep = true
      const list = ext.step(dt, inp, feelSafe)
      inStep = false
      ses.after(list, hud.lines)
    } else {
      for (const e of evs || []) { if (e.type === 'add') ext.adder.add(e.m, e.at); else feelSafe(e) }
      if (src.S.hero.held) view.arm(src.S.hero.held)
      netLines(ses.lines)
      if (ses.waiting) hud.banner(netText(T.lang, 'wait'), '', false, 0.3)
      // Итог по состоянию хозяина, если его событие won или lost сюда не дошло.
      const S = src.S
      if ((S.won || S.lost) && !endTimer && !ended) later(() => finish(S.won), S.won ? 1600 : 1400)
    }
    hud.sync(dt, src)
    hud.team(src.S.heroes.map((h) => ({ name: nameOf(h.n), color: seatColor(h.n), hp: h.hp, max: h.max, down: h.down > 0 ? h.down : 0, me: h === src.S.hero })))
    if (pad && pad.set && T.weapons.length) {
      pad.set('reload', { cooldown: src.guns.cooldown })
      if (T.weapons.length > 1) pad.set('next', { hidden: src.guns.list.length < 2 })
    }
  }
  // Строки своего кода хозяина у гостя (game.hud.line).
  function netLines(ln) {
    ln = ln || {}
    for (const k of Object.keys(shownLn)) if (!(k in ln)) hud.line(k, '')
    for (const [k, v] of Object.entries(ln)) if (shownLn[k] !== v) hud.line(k, v)
    shownLn = { ...ln }
  }
  // Новый бой по сети: гость попросил (у хозяина) или хозяин начал (у гостя). Открыт итог: он закрывается, и
  // flow сам зовёт start({ online }); итог ещё не показан: сразу новый бой.
  function netAgain() {
    if (!ses || !ses.online) return
    if (!(ended || src.S.won || src.S.lost)) return
    if (flow && (flow.state === 'win' || flow.state === 'over')) G.screens.close()
    else { cancelEnd(); start({ online: true }) }
  }
  // Имена над героями.
  function netTags() {
    tagsOn = !!(ses.online && flow && flow.state !== 'menu')
    hud.tags(!tagsOn ? [] : src.S.heroes.map((h) => { const p = view.screenOf(h.x, 2.75, h.z); const text = nameOf(h.n); return p && text ? { x: p[0], y: p[1], text, color: seatColor(h.n), dim: h.down > 0 } : null }).filter(Boolean))
  }
  if (NET) {
    const note = (k) => (p) => { if (ses.online && flow && flow.state === 'play' && p) hud.banner(netText(T.lang, k).replace('{name}', p.name), '', false, 1.8) }
    NET.on('join', note('join'))
    NET.on('leave', note('leave'))
  }
  function render(dt) {
    clock += dt
    BRK.update(dt)
    view.sync(dt, clock, aimShown)
    if (ses && (ses.online || tagsOn)) netTags()
    L.render()
  }
  function start(o) {
    cancelEnd()
    ended = false; mouse.moved = false; wheel = 0
    G.time.reset()
    if (ses) { ses.start(!!(o && o.online)); view.seat(ses.online ? ses.seat : -1); netLines({}) }
    sim.reset(1 + Math.floor(Math.random() * 1e6))
    view.reset()
    // Прогрев ещё раз на старте боя: реализм и модели приходят после меню, их шейдеры собираются сейчас, не в игре.
    try { if (L.warm) L.warm() } catch (_) {}
    if (T.weapons[0]) view.arm(T.weapons[0].held)
    hud.show(true)
    SND.music.intensity(0.35, 1)
    // Заставка цели (у волн её даёт первая волна).
    if (GT !== 'waves') hud.banner(goalLine(T), T.subtitle || '', false, 3)
    ext.begin('')
  }
  function focus(name) {
    if (!sim.focus(name)) return
    cancelEnd()
    ended = false
    view.reset(); hud.show(true)
    const g = T.weapons.find((w) => w.id === sim.guns.cur)
    if (g) view.arm(g.held)
    ext.begin(name)
  }
  const loop = G.loop(update, render)
  const controls = G.isTouch ? X.touch : X.keys.concat(T.melee && T.weapons.length ? [X.melee] : [])
  // Меню паузы: событие pause своему коду ({ on: true }, по «Продолжить» { on: false }). flow через let: меню
  // зовёт pause ещё внутри G.flow. Сеть: online даёт в меню «Играть по сети» (лобби набора).
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls, lang: T.lang, loop, music: T.music, orientation: 'landscape', start,
    menu: () => { cancelEnd(); hud.show(false); ended = true; unlock(); if (EYE) EYE.hide(); if (cityFeel) cityFeel.stop(); if (ses) { ses.stop(); netTags() } },
    pause: () => { unlock(); if (EYE) EYE.hide(); if (flow && flow.state === 'pause') ext.pause(true) },
    resume: () => ext.pause(false),
    ...(ONLINE ? { online: ONLINE } : {}),
    // Главное меню: камера облетает героя.
    mainMenu: G.title ? G.title.of(rawMenu, { scene: G.title.orbit(L) }) : undefined,
  })

  // ---------- проверка ботом ----------
  G.test.state(() => Object.assign(sim.snapshot(), { warnings: warnings.slice(0, 4) }))
  for (const n of sim.focusNames) G.test.focus(n, () => focus(n))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill), held = {}, t0 = performance.now(), drive = eyeDrive(), NONE = { left: false, right: false, up: false, down: false }
    const set = (a, on) => { if (!!held[a] !== on) { held[a] = on; bot.hold(a, on) } }
    bot.hold('autoaim', true)
    for (let s = bot.state(); s && !s.won && !s.lost; s = bot.state()) {
      const d = ai.decide(s, (performance.now() - t0) / 1000), car = EYE && s.city && s.city.car
      // Из-за спины: пешком клавиши от камеры, в машине газ и руль с чередованием (eyeDrive); тормоз бота за рулём —
      // педаль «вниз» на ходу (ручник с рулём заносит машину), встал — педали отпущены.
      const pedalBrake = EYE && car && d.brake
      let k = EYE ? (car ? (d.mx || d.mz ? drive(Math.atan2(d.mz, d.mx), { a: car[2], v: car[3] }) : NONE) : eyeKeys(d.mx || 0, d.mz || 0, EYE.rig.base())) : CAM_A ? stickKeys(d.mx, d.mz, CAM_A) : keysOf(d)
      if (pedalBrake) k = { ...k, up: false, down: car[3] > 0.8 }
      for (const a of ['left', 'right', 'up', 'down']) set(a, k[a])
      set('fire', d.fire)
      if (d.melee) bot.press('melee', 40)
      if (d.dash) bot.press('dash', 40)
      if (d.use) bot.press('use', 40)
      set('brake', !!d.brake && !pedalBrake)
      await bot.wait(50)
    }
    for (const a of Object.keys(held)) set(a, false)
    bot.hold('autoaim', false)
    const end = bot.state()
    return end && end.won ? 'win' : 'lose'
  })

  // Прогрев шейдеров под меню: первый выстрел и первый взрыв без заминки (L.warm: и пулы выстрелов, взрывов, следов).
  try { if (L.warm) L.warm(); else L.renderer.compile(L.scene, L.camera) } catch (_) {}
  const api = { theme: T, warnings, L, sim, view, hud, flow, loop, results, focus, beasts, real: RL, brk: BRK }
  ext.attach(api)
  // Сеть: детали game.add, что свой код хозяина ставит в бою, видят и гости.
  if (ses) {
    api.net = ses
    const add = api.add
    api.add = (obj, at) => {
      const o = add(obj, at)
      if (o && inStep && Array.isArray(obj) && ses.online && ses.host) ses.share(obj, at && typeof at === 'object' ? (Array.isArray(at) ? at.slice(0, 3) : { x: at.x, z: at.z, ...(Number.isFinite(at.y) ? { y: at.y } : {}) }) : undefined)
      return o
    }
  }
  globalThis.__topdown = api
  return api
}

export default topdown
